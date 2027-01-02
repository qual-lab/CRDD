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
 * 色相はキー色からの差、彩度はキー色の鮮やかさ、明度は描く形（線か面か）と描画面の明暗で決め、
 * sRGB の色域へ収め（彩度×0.97）、8bit に丸め、描画面との対比を確保する。
 */
import type { Color } from "./color.ts";
import { must } from "./must.ts";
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

const luminance = (c: number[]) =>
  0.2126 * must(c[0]) + 0.7152 * must(c[1]) + 0.0722 * must(c[2]);
const contrast = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** 描画面を暗いとみなすか。白と黒のどちらでも対比を取れる境目で分ける。 */
const isDark = (ground: number) => ground < 0.179;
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
/** 描く形。Line は細い線と点、Bar は棒のように広い面。 */
export type SeriesShape = "Line" | "Bar";
/** キー色の色相からの差。隣り合う系列の色相が近づかない順に並べる。 */
const hueStep = [0, -62, 84, 179, -123, 42, -152, -31, 131, -92];
/** 系列ごとの明度。線は描画面との差を、面は落ち着いた濃さと隣との差を優先する。 */
const lightness: Readonly<
  Record<SeriesShape, Readonly<Record<"dark" | "light", readonly number[]>>>
> = {
  Line: {
    dark: [0.68, 0.77, 0.7, 0.73, 0.76, 0.74, 0.67, 0.79, 0.69, 0.72],
    light: [0.53, 0.51, 0.56, 0.54, 0.54, 0.49, 0.57, 0.5, 0.55, 0.52],
  },
  Bar: {
    dark: [0.57, 0.72, 0.61, 0.75, 0.68, 0.6, 0.72, 0.56, 0.7, 0.62],
    light: [0.56, 0.65, 0.54, 0.68, 0.6, 0.52, 0.66, 0.57, 0.64, 0.55],
  },
};
/** 一周した後の系列の、色相と明度のずらし。 */
const lapHue = 13;
const lapLight = 0.05;
/** 色味のない元の色（白・灰・黒）に使う色相。色相を決められないためで、先頭の系列は色味のないままにする。 */
const neutralHue = 250;
/** 系列の色。先頭の色は系列の数で変わらず、系列が増えても前の色は変わらない。表の数を超えた系列は、色相と明度をずらして作る。 */
export function seriesColors(
  key: string,
  surface: string,
  count: number,
  shape: SeriesShape,
): string[] {
  const [, chroma, hue] = rgbToOklch(hexToRgb(key)),
    ground = luminance(hexToRgb(surface).map(toLinear)),
    dark = isDark(ground),
    levels = lightness[shape][dark ? "dark" : "light"],
    vivid = clamp(0.088 + chroma * 0.12, 0.088, 0.115),
    from = chroma < 0.02 ? neutralHue : hue;
  return Array.from({ length: count }, (_, i) => {
    const k = i % hueStep.length,
      lap = Math.floor(i / hueStep.length);
    return resolve(
      must(levels[k]) + (lap % 2 ? (dark ? lapLight : -lapLight) : 0),
      i ? vivid : Math.min(chroma, vivid) * 0.9,
      (from + must(hueStep[k]) + lap * lapHue + 360) % 360,
      ground,
      dark,
      3,
    ).hex;
  });
}
/** 構文の色の順（キーワード・関数・型・数値・文字列）。コメントは補足の文字色を使う。 */
const syntaxRoles = [
  "keyword",
  "function",
  "type",
  "number",
  "string",
] as const;
/** 構文の色。キー色の色相に下の表の差を加え、描画面の明暗で基準の明度を決め、対比 4.5 を確保する。同じ色と面からは同じ結果になるので、最後の結果を使い回す。 */
export function syntaxColors(
  key: string,
  surface: string,
): Record<(typeof syntaxRoles)[number], Color> {
  if (last?.key === key && last.surface === surface) return last.colors;
  const keyHue = rgbToOklch(hexToRgb(key))[2],
    ground = luminance(hexToRgb(surface).map(toLinear)),
    dark = isDark(ground);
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
  shape: SeriesShape,
): Record<string, Color> {
  if (key === "None" || surface === "None")
    return Object.fromEntries(series.map((s) => [s.id, s.color ?? "Current"]));
  const order = [...domain];
  for (const s of series) if (!order.includes(s.id)) order.push(s.id);
  const auto = seriesColors(key, surface, order.length, shape);
  return Object.fromEntries(
    series.map((s) => [
      s.id,
      s.color ?? (must(auto[order.indexOf(s.id)]) as Color),
    ]),
  );
}
