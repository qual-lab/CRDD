/**
 * 面の質感（Material）の登録と値の形。
 *
 * @responsibility UI が登録する質感の、受け取る値・Shader・描く手順・描けないときの基本面の形を確かめ、Token の値を登録と照らす。質感の名前ごとの処理を持たず、GPU を使わない。
 * @trace ARCH-000003
 */
import type { Attribute } from "./attributes.ts";
import { isRecord } from "./must.ts";

/** Token の値。kind は登録した名前で、none は質感なし。 */
export type MaterialValue = {
  kind: string;
  parameters?: Readonly<Record<string, number>>;
};
/** 受け取る値。省けるものは、標準の値（default）を書く。 */
export type Parameter = {
  type: "number";
  required?: true;
  default?: number;
  min?: number;
  max?: number;
};
/** 描く側が渡せる形状の値 → Shader での型。大きさと角丸は CSS の px、rasterSize は描く画素数。 */
const geometry = {
  "geometry.rasterSize": "vec2",
  "geometry.logicalSize": "vec2",
  "geometry.radius": "float",
} as const;
export type Uniform = keyof typeof geometry | `parameters.${string}`;
export type Shader = {
  target: "webgl";
  profile: "glsl-es-100";
  stage: "fragment";
  /** 登録した UI のフォルダーから見た、Shaders/ の中のファイル。 */
  source: string;
  /** Shader の uniform → 渡す値。 */
  uniforms: Readonly<Record<string, Uniform>>;
};
/** Shader を描けることのほかに、手順が環境に求めること。 */
const abilities = ["backdropBlur"] as const;
export type Ability = (typeof abilities)[number];
type Sides = { width: number; height: number };
/** 面の大きさへの合わせ方。Exact は面の大きさで描く。省いたときもこれになる。
 *  NineSlice は、referenceSize で一度だけ描いた層を九つに分け、四隅を保って辺と中央を伸ばす。
 *  四隅の一辺は、角丸に offset を足した長さ。面が minimumSize より小さいとき、四隅が収まらないとき、面が自身の線を描くときは、Exact で描く。 */
export type Resize =
  | { mode: "Exact" }
  | {
      mode: "NineSlice";
      referenceSize: Sides;
      inset: { from: "geometry.radius"; offset: number };
      minimumSize?: Sides;
    };
/** 描く手順。上から順に、環境が満たす最初のものを使う。Overlay は、塗りの上、子の下に一度だけ重ねる。 */
export type Technique = {
  requires?: readonly Ability[];
  passes: readonly { shader: string; output: "Overlay"; resize?: Resize }[];
};
/** UI が登録する質感。 */
export type MaterialDefinition = {
  parameters?: Readonly<Record<string, Parameter>>;
  shaders: Readonly<Record<string, Shader>>;
  techniques: readonly Technique[];
  /** 描けないときと、利用者が透けない表示を選んだときの面。背後のぼかしを止め、ここに書いた不透明な塗りと、内側の細い線で描く。 */
  fallback: { output: "BaseSurface"; tokens: readonly Attribute[] };
};
/** 継承の範囲で解いた登録。text は Shader の本文。 */
export type Material = Omit<MaterialDefinition, "shaders"> & {
  owner: string;
  shaders: Readonly<Record<string, Shader & { text: string }>>;
};
export type Materials = Readonly<Record<string, Material>>;

/** 反射層を一枚描くたびに、画面へ知らせる。描き過ぎを確かめるためのもので、中身は登録の場所。 */
export const drawnEvent = "material-drawn";
const named = /^[A-Z][A-Za-z0-9]*$/,
  worded = /^[a-z][A-Za-z0-9]*$/,
  faces = ["Background.Fill", "Border.Fill"];
/** 参照先の共通の役割の名前（Base. の後）。 */
export const roleAt = (source: unknown): string | undefined =>
  typeof source === "string"
    ? /^(?:Solid\(Base\.([\w.]+)\)|Base\.([\w.]+))$/
        .exec(source)
        ?.slice(1)
        .find(Boolean)
    : undefined;
/** 登録の中の場所。全体を指すときは、内側の名前を空にする。 */
const within = (outer: string, inner: string): string =>
  [outer, inner].filter(Boolean).join(".");
/** 登録の形。wrong は、場所と理由を受けて止める。 */
export function checkMaterials(
  value: unknown,
  wrong: (why: string) => never,
): void {
  if (!isRecord(value)) wrong("materials");
  for (const [name, m] of Object.entries(value)) {
    const at = `materials.${name}`,
      no = (where: string, why: string): never =>
        wrong(`${within(at, where)} ${why}`);
    const record = (v: unknown, where: string): Record<string, unknown> =>
      isRecord(v) ? v : no(where, "がないか、形が違う");
    const only = (
      v: Record<string, unknown>,
      where: string,
      keys: readonly string[],
    ) => {
      const extra = Object.keys(v).filter((k) => !keys.includes(k));
      if (extra.length) no(where, `定義にない項目 ${extra.join("・")}`);
    };
    const list = (v: unknown, where: string): readonly unknown[] =>
      Array.isArray(v) && v.length ? v : no(where, "は一つ以上の並び");
    if (!named.test(name)) no("", "名前は大文字で始まる英数字");
    const own = record(m, "");
    only(own, "", ["parameters", "shaders", "techniques", "fallback"]);
    const parameters = record(own.parameters ?? {}, "parameters"),
      shaders = record(own.shaders, "shaders");
    for (const [k, p] of Object.entries(parameters)) {
      const where = `parameters.${k}`,
        x = record(p, where);
      only(x, where, ["type", "required", "default", "min", "max"]);
      if (!worded.test(k)) no(where, "名前は小文字で始まる英数字");
      if (x.type !== "number") no(where, "type は number だけ");
      for (const n of ["default", "min", "max"])
        if (x[n] !== undefined && !Number.isFinite(x[n]))
          no(where, `${n} が有限の数ではない`);
      if (x.required !== undefined && x.required !== true)
        no(where, "required は true だけを書く");
      if (!!x.required === (x.default !== undefined))
        no(where, "required と default は、どちらか一つだけを書く");
      if ((x.min as number) > (x.max as number))
        no(where, "min が max より大きい");
      const why =
        x.default !== undefined && ranged(x as Parameter, x.default as number);
      if (why) no(where, `default が${why}`);
    }
    for (const [k, s] of Object.entries(shaders)) {
      const where = `shaders.${k}`,
        x = record(s, where);
      only(x, where, ["target", "profile", "stage", "source", "uniforms"]);
      for (const [n, v] of [
        ["target", "webgl"],
        ["profile", "glsl-es-100"],
        ["stage", "fragment"],
      ] as const)
        if (x[n] !== v) no(where, `対応しない ${n} ${String(x[n])}（${v}）`);
      if (typeof x.source !== "string") no(where, "source がない");
      for (const [u, v] of Object.entries(
        record(x.uniforms, within(where, "uniforms")),
      ))
        if (
          typeof v !== "string" ||
          (!Object.hasOwn(geometry, v) &&
            !(
              v.startsWith("parameters.") &&
              Object.hasOwn(parameters, v.slice(11))
            ))
        )
          no(within(where, `uniforms.${u}`), `渡せない値 ${String(v)}`);
    }
    const used = new Set<string>();
    for (const [i, t] of list(own.techniques, "techniques").entries()) {
      const where = `techniques[${i}]`,
        x = record(t, where);
      only(x, where, ["requires", "passes"]);
      if (x.requires !== undefined)
        for (const r of list(x.requires, within(where, "requires")))
          if (!(abilities as readonly unknown[]).includes(r))
            no(where, `対応しない条件 ${String(r)}`);
      const passes = list(x.passes, within(where, "passes"));
      if (passes.length > 1) no(where, "描けるのは一回だけ（passes は一つ）");
      for (const p of passes) {
        const pass = record(p, within(where, "passes"));
        only(pass, within(where, "passes"), ["shader", "output", "resize"]);
        if (!Object.hasOwn(shaders, String(pass.shader)))
          no(where, `登録のない Shader ${String(pass.shader)}`);
        if (pass.output !== "Overlay")
          no(where, `対応しない output ${String(pass.output)}（Overlay）`);
        if (pass.resize !== undefined) {
          const why = wrongResize(pass.resize);
          if (why) no(within(where, "passes.resize"), why);
        }
        used.add(String(pass.shader));
      }
    }
    for (const k of Object.keys(shaders))
      if (!used.has(k)) no(`shaders.${k}`, "どの手順も使わない");
    const given = new Set(
      Object.values(shaders).flatMap((s) =>
        Object.values((s as Shader).uniforms),
      ),
    );
    for (const k of Object.keys(parameters))
      if (!given.has(`parameters.${k}`))
        no(`parameters.${k}`, "どの Shader にも渡していない");
    const base = record(own.fallback, "fallback");
    only(base, "fallback", ["output", "tokens"]);
    if (base.output !== "BaseSurface")
      no("fallback", `対応しない output ${String(base.output)}（BaseSurface）`);
    const seen = new Set<string>();
    for (const t of list(
      base.tokens,
      within("fallback", "tokens"),
    ) as Attribute[]) {
      const path = `${t?.part}.${t?.property}`;
      if (!faces.includes(path))
        no("fallback", `決められない属性 ${path}（${faces.join("・")}）`);
      if (seen.has(path)) no("fallback", `属性の重複 ${path}`);
      seen.add(path);
      if (!roleAt(t.source))
        no("fallback", `値は共通の役割の参照で書く ${path}`);
    }
    if (!seen.has("Background.Fill")) no("fallback", "Background.Fill がない");
  }
}
/** 合わせ方の書き方の誤り。 */
function wrongResize(v: unknown): string | undefined {
  const mode = isRecord(v) ? v.mode : undefined;
  if (!isRecord(v) || (mode !== "Exact" && mode !== "NineSlice"))
    return `対応しない mode ${String(mode)}（Exact・NineSlice）`;
  const keys =
      mode === "Exact"
        ? ["mode"]
        : ["mode", "referenceSize", "inset", "minimumSize"],
    extra = Object.keys(v).filter((k) => !keys.includes(k));
  if (extra.length) return `定義にない項目 ${extra.join("・")}`;
  if (mode === "Exact") return;
  const { referenceSize, inset, minimumSize } = v,
    sides = (x: unknown): x is Sides =>
      isRecord(x) &&
      Object.keys(x).sort().join() === "height,width" &&
      Object.values(x).every((n) => Number.isFinite(n) && (n as number) > 0);
  if (!sides(referenceSize))
    return "referenceSize は、正の width と height で書く";
  if (minimumSize !== undefined && !sides(minimumSize))
    return "minimumSize は、正の width と height で書く";
  if (
    !isRecord(inset) ||
    Object.keys(inset).sort().join() !== "from,offset" ||
    inset.from !== "geometry.radius"
  )
    return "inset は、from（geometry.radius）と offset で書く";
  const offset = inset.offset as number;
  if (!Number.isFinite(offset) || offset < 0)
    return `inset.offset は 0 以上の数 ${String(inset.offset)}`;
  return offset * 2 >= Math.min(referenceSize.width, referenceSize.height)
    ? "inset.offset の両側の合計が、referenceSize に収まらない"
    : undefined;
}
const ranged = ({ min, max }: Parameter, v: number): string | undefined =>
  (min !== undefined && v < min) || (max !== undefined && v > max)
    ? `範囲外 ${v}（${min ?? ""}〜${max ?? ""}）`
    : undefined;
/** 質感の値の形の誤り。登録との照合は unfit が行う。 */
export function wrongMaterial(v: unknown): string | undefined {
  if (!isRecord(v) || typeof v.kind !== "string")
    return "{kind, parameters} の形ではない";
  const extra = Object.keys(v).find((k) => k !== "kind" && k !== "parameters");
  if (extra) return `対応外の項目 ${extra}`;
  if (v.kind === "none")
    return v.parameters === undefined ? undefined : "none は値を受けない";
  if (!named.test(v.kind)) return `名前の書き方が不正 ${v.kind}`;
  if (v.parameters === undefined) return;
  if (!isRecord(v.parameters)) return "parameters の形ではない";
  for (const [k, x] of Object.entries(v.parameters))
    if (!Number.isFinite(x)) return `${k} が有限の数ではない`;
  return;
}
/** 解いた値が、登録に合わない理由。 */
export function unfit(
  value: MaterialValue,
  materials: Materials,
): string | undefined {
  const { kind, parameters: given = {} } = value;
  if (kind === "none") return;
  if (!Object.hasOwn(materials, kind)) return `登録のない質感 ${kind}`;
  const wanted = materials[kind]?.parameters ?? {};
  for (const k of Object.keys(given))
    if (!Object.hasOwn(wanted, k)) return `${kind} が受けない値 ${k}`;
  for (const [k, p] of Object.entries(wanted)) {
    const v = given[k];
    if (v === undefined) {
      if (p.required) return `${kind} の ${k} がない`;
      continue;
    }
    const why = ranged(p, v);
    if (why) return `${kind} の ${k} が${why}`;
  }
  return;
}
/** Shader の本文の誤り。コンパイルは、画面で初めて使うときに行う。 */
export function wrongShader(text: string, { uniforms }: Shader) {
  const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " "),
    directive = /^\s*#\s*(version|extension)\b/m.exec(code)?.[1];
  if (directive) return `使えない指定 #${directive}`;
  if (!/\bvoid\s+main\s*\(\s*(?:void)?\s*\)/.test(code)) return "main がない";
  const found = new Map<string, string>();
  for (const [, type = "", names = ""] of code.matchAll(
    /\buniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g,
  ))
    for (const name of names.split(",")) found.set(name.trim(), type);
  for (const [name, type] of found) {
    const from = Object.hasOwn(uniforms, name) ? uniforms[name] : undefined;
    if (!from) return `値を渡していない uniform ${name}`;
    const wanted = Object.hasOwn(geometry, from)
      ? geometry[from as keyof typeof geometry]
      : "float";
    if (type !== wanted)
      return `uniform ${name} の型が違う（${type}。${from} は ${wanted}）`;
  }
  const missing = Object.keys(uniforms).find((k) => !found.has(k));
  return missing && `本文にない uniform ${missing}`;
}
