/**
 * 色の値と式。
 *
 * @responsibility 定義（文字列）とテーマのファイル（JSON）のどちらの書き方も同じ形へ読み、評価まで行う。画面（CSS・DOM・React）と、値の出どころ（ファイル）を知らない。
 * @trace ARCH-000003
 */
import { must } from "./must.ts";
/** 実行時に受け渡す色。共通の色の ID、計算で作った色（#RRGGBB）、置いた場所の文字の色（Current）。 */
export type Color = `Semantic.${string}` | `#${string}` | "Current";
export type RGBA = { colorSpace: "srgb"; components: number[]; alpha: number };
/** 色の式の材料。ref は Semantic の ID、color は式の中だけで使う型付きの色。 */
export type Operand = { ref: string } | { color: RGBA };
/** 派生色。mix は [左, 左の割合（%）, 右] を sRGB の成分で、不透明度で重み付けして混ぜる。右の null は塗りなしで、左の色の不透明度に割合を掛けるのと同じ。
 *  opaque は混ぜた後の成分を保ち、不透明度だけを 100% にする。
 *  against は、面との対比が least に届くまで、左の割合を必要な分だけ上げる。on は下から順に重ねる面で、一番下は透けない面とし、その上の透けた面は下の面と合わせて見る。 */
export type Formula = {
  mix: readonly [Operand, number, Operand | null];
  opaque?: true;
  against?: { on: readonly Operand[]; least: number };
};
/** 式が使う色。混ぜる左右と、対比を確かめる面。 */
export const materialsOf = (f: Formula): Operand[] =>
  [f.mix[0], f.mix[2], ...(f.against?.on ?? [])].filter((x) => x !== null);
export const none: RGBA = {
  colorSpace: "srgb",
  components: [0, 0, 0],
  alpha: 0,
};
export const isColor = (v: unknown): v is RGBA =>
  !!v && typeof v === "object" && "components" in v && "alpha" in v;
export const isFormula = (v: unknown): v is Formula =>
  !!v && typeof v === "object" && "mix" in v;
/** 0〜255 の成分。sRGB の範囲外は受けない。 */
export function rgb(c: RGBA) {
  if (
    c?.colorSpace !== "srgb" ||
    !Array.isArray(c.components) ||
    c.components.length !== 3 ||
    ![...c.components, c.alpha].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    )
  )
    throw Error("sRGBの範囲外");
  return c.components.map((v) => +(v * 255).toFixed(8));
}
function mix(a: RGBA, b: RGBA, pct: number): RGBA {
  const u = (a.alpha * pct) / 100,
    v = (b.alpha * (100 - pct)) / 100,
    alpha = u + v;
  return {
    colorSpace: "srgb",
    components: a.components.map((x, i) =>
      alpha ? (x * u + must(b.components[i]) * v) / alpha : 0,
    ),
    alpha,
  };
}
/** sRGB の成分（0〜1）を、明るさに比例する値へ直す。 */
export const linear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
/** 前景を下地に重ねた色。sRGB の成分のまま重ねる（ブラウザーの通常の重ね方と同じ）。 */
export const over = (top: RGBA, under: RGBA): RGBA => {
  const alpha = top.alpha + under.alpha * (1 - top.alpha);
  return {
    colorSpace: "srgb",
    components: top.components.map((v, i) =>
      alpha
        ? (v * top.alpha +
            must(under.components[i]) * under.alpha * (1 - top.alpha)) /
          alpha
        : 0,
    ),
    alpha,
  };
};
/** WCAG 2.2 のコントラスト比。どちらも不透明な色で渡す。 */
export function contrast(a: RGBA, b: RGBA) {
  const [x, y] = [a, b]
    .map((c) => {
      const [r, g, bl] = c.components.map(linear) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    })
    .sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
/** 画面に出る 8 ビットの成分へ丸めた色。 */
const shown = (c: RGBA): RGBA => ({
  ...c,
  components: c.components.map((v) => Math.round(v * 255) / 255),
});
/** 対比で決めた割合の説明。対比で決めない式では空。 */
export const reached = (f: Formula, s: Settled): string =>
  !f.against || s.ratio === undefined
    ? ""
    : s.short
      ? `面との対比 ${f.against.least} に届かない（最も高い ${+s.share.toFixed(1)}% で ${s.ratio.toFixed(2)}）：左の色を面から離す`
      : `面との対比 ${f.against.least} を確かめ、左を ${+s.share.toFixed(1)}% とした（${s.ratio.toFixed(2)}）`;
/** 式を解いた結果。share は使った左の割合（%）、ratio は against の面との対比で、least に届かなければ short が付く。 */
export type Settled = {
  color: RGBA;
  share: number;
  ratio?: number;
  short?: true;
};
/** 割合を上げる刻み（%）。100% までの回数は、最大でも 200 回に収まる。 */
const step = 0.5;
/** 式を解き、使った割合と対比も返す。届く割合がなければ、最も対比の高い割合を使う。 */
export function settle(f: Formula, get: (id: string) => RGBA): Settled {
  const [a, n, b] = f.mix,
    at = (x: Operand) => ("ref" in x ? get(x.ref) : x.color),
    left = at(a),
    right = b ? at(b) : none,
    made = (share: number) => {
      const out = mix(left, right, share);
      return f.opaque ? { ...out, alpha: 1 } : out;
    };
  if (!f.against) return { color: made(n), share: n };
  const faces = f.against.on.map(at);
  if (must(faces[0]).alpha < 1)
    throw Error(
      "against の on は、透けない面から書く（一番下の面が透けると、対比が決まらない）",
    );
  const ground = shown(faces.reduce((u, top) => over(top, u)));
  let best: Required<Omit<Settled, "short">> | undefined;
  for (let share = n; ; share = Math.min(100, share + step)) {
    const color = made(share),
      ratio = contrast(shown(over(color, ground)), ground);
    if (ratio >= f.against.least) return { color, share, ratio };
    if (!best || ratio > best.ratio) best = { color, share, ratio };
    if (share === 100) return { ...best, short: true };
  }
}
/** 式を解く。途中で 8 ビットへ丸めず、解決済みの成分をそのまま渡す。 */
export const evaluate = (f: Formula, get: (id: string) => RGBA): RGBA =>
  settle(f, get).color;
const percent = (n: unknown, where: string) => {
  if (typeof n !== "number" || !(n > 0 && n < 100))
    throw Error(`混色の比率 ${where} ${n}`);
  return n;
};
/** 定義に書いた式。材料は共通の役割（Base.〜）だけで、実色はテーマが持つ。
 *  Opacity(Base.Accent.Default.Color,10%) は不透明度に割合を掛け、Mix(左,82%,右) は二つを混ぜる。式でなければ undefined。 */
export function formula(source: string): Formula | undefined {
  if (!/^(Mix|Opacity)\(/.test(source)) return;
  const role = "(Base(?:\\.\\w+)+)",
    size = "(\\d+(?:\\.\\d+)?)%";
  const m =
    RegExp(`^Mix\\(${role},${size},${role}\\)$`).exec(source) ??
    RegExp(`^Opacity\\(${role},${size}\\)$`).exec(source);
  if (!m) throw Error(`色の式が不正 ${source}`);
  return {
    mix: [
      { ref: `Semantic.${m[1]}` },
      percent(Number(m[2]), source),
      m[3] ? { ref: `Semantic.${m[3]}` } : null,
    ],
  };
}
export const aliasOf = (v: unknown) =>
  typeof v === "string" ? /^\{([\w.-]+)\}$/.exec(v)?.[1] : undefined;
/** テーマ・ブランドのファイルに書いた色。型付きの色、{Semantic.〜} か {brand.mark}（識別色と意図して連動するとき）の参照、{"mix":[左,割合,右]}、{"opacity":[元,割合]} のどれか。
 *  混色には "opaque":true と、"against":{"on":[下から重ねる面],"least":対比}（面との対比が届くまで左の割合を上げる）を足せる。 */
export function authored(
  value: unknown,
  where: string,
): RGBA | string | Formula {
  const wrong = (reason: string): never => {
    throw Error(`色の指定が不正 ${where}：${reason}`);
  };
  const color = (v: unknown): RGBA => {
    const c = v as RGBA;
    if (
      !c ||
      typeof c !== "object" ||
      Object.keys(c).some(
        (k) => !["colorSpace", "components", "alpha"].includes(k),
      )
    )
      return wrong("型付きの色・Semantic の参照・式のどれかで書く");
    try {
      rgb(c);
    } catch {
      return wrong("sRGB の範囲外か、成分が足りない");
    }
    return c;
  };
  const ref = (v: string) => {
    const id = aliasOf(v);
    return id && (id.startsWith("Semantic.") || id === "brand.mark")
      ? id
      : wrong(`参照は Semantic の ID か brand.mark だけ ${v}`);
  };
  if (typeof value === "string") return `{${ref(value)}}`;
  const operand = (v: unknown): Operand =>
    typeof v === "string" ? { ref: ref(v) } : { color: color(v) };
  const v = value as {
    mix?: unknown[];
    opacity?: unknown[];
    opaque?: unknown;
    against?: { on?: unknown; least?: unknown };
  };
  if (!v || typeof v !== "object" || !("mix" in v || "opacity" in v))
    return color(value);
  const list = v.mix ?? v.opacity,
    size = v.mix ? 3 : 2;
  if (
    !Array.isArray(list) ||
    list.length !== size ||
    Object.keys(v).some(
      (k) => !["opaque", "against", v.mix ? "mix" : "opacity"].includes(k),
    ) ||
    ("opaque" in v && (v.opaque !== true || !v.mix))
  )
    return wrong("式の形");
  const { on, least } = v.against ?? {};
  if (
    "against" in v &&
    (!v.mix ||
      !Array.isArray(on) ||
      !on.length ||
      typeof least !== "number" ||
      !(least > 1 && least <= 21) ||
      Object.keys(v.against ?? {}).some((k) => !["on", "least"].includes(k)))
  )
    return wrong(
      "against は、下から重ねる面 on と、1 を超え 21 以下の対比 least",
    );
  const n = list[1];
  if (typeof n !== "number" || !(n > 0 && n < 100))
    return wrong(`混色の比率 ${n}`);
  return {
    mix: [operand(list[0]), n, v.mix ? operand(list[2]) : null],
    ...(v.opaque ? { opaque: true as const } : {}),
    ...(v.against
      ? {
          against: {
            on: (on as unknown[]).map(operand),
            least: least as number,
          },
        }
      : {}),
  };
}
