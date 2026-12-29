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
 *  opaque は混ぜた後の成分を保ち、不透明度だけを 100% にする。 */
export type Formula = {
  mix: readonly [Operand, number, Operand | null];
  opaque?: true;
};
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
/** 式を解く。途中で 8 ビットへ丸めず、解決済みの成分をそのまま渡す。 */
export function evaluate(f: Formula, get: (id: string) => RGBA): RGBA {
  const [a, n, b] = f.mix,
    at = (x: Operand) => ("ref" in x ? get(x.ref) : x.color);
  const out = mix(at(a), b ? at(b) : none, n);
  return f.opaque ? { ...out, alpha: 1 } : out;
}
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
/** テーマ・ブランドのファイルに書いた色。型付きの色、{Semantic.〜} か {brand.mark}（識別色と意図して連動するとき）の参照、{"mix":[左,割合,右]}、{"opacity":[元,割合]} のどれか。 */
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
  const v = value as { mix?: unknown[]; opacity?: unknown[]; opaque?: unknown };
  if (!v || typeof v !== "object" || !("mix" in v || "opacity" in v))
    return color(value);
  const list = v.mix ?? v.opacity,
    size = v.mix ? 3 : 2;
  if (
    !Array.isArray(list) ||
    list.length !== size ||
    Object.keys(v).some(
      (k) => !["opaque", v.mix ? "mix" : "opacity"].includes(k),
    ) ||
    ("opaque" in v && (v.opaque !== true || !v.mix))
  )
    return wrong("式の形");
  const n = list[1];
  if (typeof n !== "number" || !(n > 0 && n < 100))
    return wrong(`混色の比率 ${n}`);
  return {
    mix: [operand(list[0]), n, v.mix ? operand(list[2]) : null],
    ...(v.opaque ? { opaque: true as const } : {}),
  };
}
