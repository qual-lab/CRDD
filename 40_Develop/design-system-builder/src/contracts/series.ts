/**
 * 系列の自動配色。
 *
 * @responsibility 定義の計算が使う。受け取った元の色から系列と構文の色を決まった手順で作る。固定値の一覧と Token は持たない。
 * @trace ARCH-000003
 */
/**
 * 系列の自動配色（Auto）。キー色 1 色から、系列の色を決まった手順で作る。
 * チャートと凡例と Viewer は、この関数だけを使って同じ色を得る（別々に採色しない）。
 * 色はデータに応じた動的な値であり、Token にはしない（Token はキー色だけで、呼び出す部品の定義が持つ）。
 * 系列ごとの色を固定の Token にしない。意味色を明示した系列は上書きしない。
 *
 * 調整後 D3（seriesColors）：キー色と描画面から作る。旧来の10色（seriesPalette）を基礎に、描画面の明暗で明度・彩度を整え、
 * D3 の色相差で回し、全体の明度・彩度の平均へ寄せる。各段で sRGB の色域へ収め（彩度×0.97）、8bit に丸め、描画面との対比を確保する。
 */
const hueShift = [0, 155, -77, 92, -142, 46, -36, 126, -111, 180];
const lightShift = [
  0, 0.065, -0.072, -0.125, 0.024, 0.107, -0.11, -0.046, 0.104, -0.105,
];
const darkShift = [
  0, 0.096, 0.131, -0.034, 0.025, 0.135, 0.04, 0.113, -0.042, -0.056,
];
const chromaFactor = [1, 1.15, 1, 1.1, 1.1, 0.78, 1.23, 1, 0.84, 1.13];

/** 表で決まる系列の数。これを超える系列は、表を一周するごとに色相を 360/表の数/2 ずつずらして作る（識別の限界は記録を参照）。 */
import type { Color } from "./color.ts";
import { must } from "./must.ts";
export const seriesTableSize = hueShift.length;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim(),
    full = h.length === 3 ? [...h].map((x) => x + x).join("") : h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full))
    throw new Error(`キー色は #RRGGBB で指定してください: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}
function rgbToOklch([r, g, b]: [number, number, number]): [
  number,
  number,
  number,
] {
  const [lr, lg, lb] = [r, g, b].map(toLinear) as [number, number, number];
  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
  );
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    L,
    Math.hypot(A, B),
    ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  ];
}
function oklchToLinear(
  L: number,
  C: number,
  H: number,
): [number, number, number] {
  const a = C * Math.cos((H * Math.PI) / 180),
    b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const inGamut = (c: number[]) => c.every((v) => v >= -1e-6 && v <= 1 + 1e-6);
const hex = (c: number[]) =>
  "#" +
  c
    .map((v) =>
      Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();

/** 旧来の手順（キー色だけから作る10色の基礎）。調整後 D3 の配色（seriesColors）の入力に使う。先頭はキー色そのもの。 */
export function seriesPalette(key: string, count: number): string[] {
  const rgb = hexToRgb(key),
    [L, C, H] = rgbToOklch(rgb),
    light = L > 0.65;
  const baseL = light ? clamp(L, 0.72, 0.82) : clamp(L, 0.46, 0.55),
    baseC = clamp(C * 1.15, 0.095, 0.2);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      out.push(hex(rgb.map(toLinear)));
      continue;
    }
    const k = i % seriesTableSize,
      lap = Math.floor(i / seriesTableSize);
    const l = clamp(baseL + must((light ? lightShift : darkShift)[k]), 0, 1),
      h = (H + must(hueShift[k]) + (lap * 180) / seriesTableSize + 360) % 360;
    let c = baseC * must(chromaFactor[k]),
      lin = oklchToLinear(l, c, h);
    while (!inGamut(lin) && c > 0.001) {
      c *= 0.97;
      lin = oklchToLinear(l, c, h);
    }
    out.push(hex(lin));
  }
  return out;
}

const luminance = (c: number[]) =>
  0.2126 * must(c[0]) + 0.7152 * must(c[1]) + 0.0722 * must(c[2]);
const contrast = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
type Lch = { L: number; C: number; H: number; hex: string };
/** 色域へ収め（彩度×0.97）、8bit に丸め、描画面との対比が min 未満なら明度を 0.003 ずつ動かして解き直す。結果は丸めた色の OKLCH。 */
function resolve(
  L: number,
  C: number,
  H: number,
  surface: number,
  dark: boolean,
  min: number,
): Lch {
  for (let n = 0; n < 2000; n++) {
    let c = C,
      lin = oklchToLinear(L, c, H);
    while (!inGamut(lin) && c > 0.001) {
      c *= 0.97;
      lin = oklchToLinear(L, c, H);
    }
    const code = hex(lin),
      rgb = hexToRgb(code);
    if (contrast(luminance(rgb.map(toLinear)), surface) >= min) {
      const [l, ch, h] = rgbToOklch(rgb);
      return { L: l, C: ch, H: h, hex: code };
    }
    L += dark ? 0.003 : -0.003;
  }
  throw new Error("描画面との対比を確保できません");
}
/** D3 の色相差（キー色の色相を基準）。 */
const d3Hue = [0, -75, 105, 165, -115, 35, -155, -38, 135, 70];
/** 調整後 D3 の系列の色。先頭の色は系列の数で変わらず、系列が増えても前の色は変わらない。11色目からは10色ごとに色相を 18 度ずつずらす。 */
export function seriesColors(
  key: string,
  surface: string,
  count: number,
): string[] {
  const keyRgb = hexToRgb(key),
    keyHue = rgbToOklch(keyRgb)[2],
    ground = luminance(hexToRgb(surface).map(toLinear)),
    dark = ground < 0.4,
    sign = dark ? -1 : 1,
    min = 3;
  const base = seriesPalette(key, seriesTableSize).map((c) =>
    rgbToOklch(hexToRgb(c)),
  );
  const cols = base.map(
    ([L, C, H]) =>
      [L + sign * 0.1325, C * 0.755, H] as [number, number, number],
  );
  const first = resolve(...must(cols[0]), ground, dark, min),
    h0 = first.H;
  const fix = (i: number, L: number, H: number) => {
    const r = resolve(L, must(cols[i])[1], H, ground, dark, min);
    cols[i] = [r.L, r.C, r.H];
  };
  cols[0] = [first.L, first.C, first.H];
  fix(1, first.L + sign * 0.02, 294 + (h0 - 235) * 0.25);
  fix(3, must(cols[3])[0], 73 + (h0 - 235) * 0.25);
  for (const i of [2, 4, 5, 6, 7, 8, 9]) {
    const r = resolve(...must(cols[i]), ground, dark, min);
    cols[i] = [r.L, r.C, r.H];
  }
  const hue = (i: number, lap = 0) =>
    (keyHue + must(d3Hue[i]) + (lap * 180) / seriesTableSize + 360) % 360;
  const once = cols.map((c, i) =>
    i === 0 ? first : resolve(c[0], c[1], hue(i), ground, dark, min),
  );
  const mL = once.reduce((a, r) => a + r.L, 0) / once.length,
    mC = once.reduce((a, r) => a + r.C, 0) / once.length;
  const tone = once.map((r, i) =>
    i === 0
      ? r
      : resolve(
          r.L + (mL - r.L) * 0.35,
          r.C + (mC - r.C) * 0.35,
          hue(i),
          ground,
          dark,
          min,
        ),
  );
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const k = i % seriesTableSize,
      lap = Math.floor(i / seriesTableSize),
      t = must(tone[k]);
    out.push(
      lap === 0 ? t.hex : resolve(t.L, t.C, hue(k, lap), ground, dark, min).hex,
    );
  }
  return out;
}
/** 構文の色の順（キーワード・関数・型・数値・文字列）。コメントは Muted を使う。 */
export const syntaxRoles = [
  "keyword",
  "function",
  "type",
  "number",
  "string",
] as const;
/** 構文の色。キー色の色相に D3 の差を加え、描画面の明暗で基準の明度を決め、対比 4.5 を確保する。同じ色と面からは同じ結果になるので、最後の結果を使い回す。 */
export function syntaxColors(
  key: string,
  surface: string,
): Record<(typeof syntaxRoles)[number], Color> {
  if (last?.key === key && last.surface === surface) return last.colors;
  const keyHue = rgbToOklch(hexToRgb(key))[2],
    ground = luminance(hexToRgb(surface).map(toLinear)),
    dark = ground < 0.4;
  const hueShift = [105, 0, -75, 165, -115],
    levelFix = [0, 0.015, 0.025, -0.015, 0],
    baseL = dark ? 0.76 : 0.49;
  const colors = Object.fromEntries(
    syntaxRoles.map((role, i) => [
      role,
      resolve(
        baseL + must(levelFix[i]),
        0.125,
        (keyHue + must(hueShift[i]) + 360) % 360,
        ground,
        dark,
        4.5,
      ).hex,
    ]),
  ) as Record<(typeof syntaxRoles)[number], Color>;
  last = { key, surface, colors };
  return colors;
}
let last:
  | {
      key: string;
      surface: string;
      colors: Record<(typeof syntaxRoles)[number], Color>;
    }
  | undefined;

/** 系列の定義。id は色の割当の鍵（表示名や並び順ではない）。color を指定した系列は Semantic の意味色等をそのまま使う。 */
export type Series = { id: string; label: string; color?: Color | undefined };
/** 描いた系列の順の、色の対応。 */
export const legendOf = (
  series: readonly Series[],
  colors: Readonly<Record<string, Color>>,
): { id: string; label: string; color: Color }[] =>
  series.map(({ id, label }) => ({
    id,
    label,
    color: colors[id] ?? "Current",
  }));
/**
 * 系列 ID と色の対応を、元の系列集合（domain）に対して決める。
 * 並べ替え・絞り込み・0件・再表示で同じ系列の色がずれないよう、可視の添字・表示名・乱数を鍵にしない。
 * domain に無い系列が後から来たら、domain の後ろへ追加した位置で色を割り当てる。
 * 元の色が塗りなし（None）のときは、指定した色か、置いた場所の文字の色で描く。
 */
export function assignSeriesColors(
  key: string,
  surface: string,
  domain: readonly string[],
  series: readonly Series[],
): Record<string, Color> {
  if (key === "None" || surface === "None")
    return Object.fromEntries(series.map((s) => [s.id, s.color ?? "Current"]));
  const order = [...domain];
  for (const s of series) if (!order.includes(s.id)) order.push(s.id);
  const auto = seriesColors(key, surface, order.length);
  return Object.fromEntries(
    series.map((s) => [
      s.id,
      s.color ?? (must(auto[order.indexOf(s.id)]) as Color),
    ]),
  );
}
