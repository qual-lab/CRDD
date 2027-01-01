/**
 * 公開入力の型の書き方。
 *
 * @responsibility 型の名前を読み、値の型と受け側の型が明らかに食い違うときだけ知らせる。言語の型の細かな検査は、生成したコードの型検査に任せる。
 * @trace ARCH-000003
 */
import type { Str } from "./composition.ts";
/** 型の名前。基本の型は text・number・boolean・str（文言か、そのままの文字）・slot（差し込む中身）・empty（値がないこと）。それ以外は types の名前か、「部品.型」。
 *  末尾の [] は並び、? は省略できること、| はどれかを表す。 */
export type TypeName = string;
/** 名前付きの型。文字列か数の並びは選択肢、項目の表は記録、項目の表の並びは、そのどれか。記録の項目が中身（slot）のときは、中身への要求も書ける。 */
export type TypeSpec =
  | readonly string[]
  | readonly number[]
  | Readonly<Record<string, TypeName | InputSpec>>
  | readonly Readonly<Record<string, TypeName | readonly string[]>>[];
export type Types = Readonly<Record<string, TypeSpec>>;
/** 公開する処理の約束。名前は、持つ側の表のキー。 */
export type Contract = {
  args?: readonly TypeName[];
  returns?: TypeName;
  note?: string;
};
/** 中身から受ける通知・要求。optional のないものは、中身が必ず接続する。 */
export type Heard = {
  args?: readonly TypeName[];
  returns?: TypeName;
  optional?: true;
  note?: string;
};
/** 中身が一組として対応してもよい契約。対応するかは、中身の公開の処理と、接続した通知から決まる。 */
export type Pact = {
  methods?: Readonly<Record<string, Contract>>;
  events?: Readonly<Record<string, Heard>>;
  note?: string;
};
/** 公開入力の一つ。event の args は渡す値の型。
 *  slot は、中身へ渡す値（properties）・中身から受ける通知（events）・中身が必ず公開する処理（methods）・中身が対応してもよい契約（supports）・必要な数（count）を要求できる。
 *  何も書かない slot には、中身の制約がない。 */
/** 通知が起きるきっかけ。Key はキー、Follow は操作に伴う変化（焦点・送り・触れる）、Drawing は描画と配置、Time は時間、Response は頼んだことの答え。 */
export type Cause = "Key" | "Follow" | "Drawing" | "Time" | "Response";
export type InputSpec = {
  type: TypeName;
  /** 選べる値。 */
  of?: readonly string[];
  note?: string;
  default?: string | number | boolean | null | readonly never[] | Str;
  args?: readonly TypeName[];
  /** event が呼び出し元へ返す値の型。 */
  returns?: TypeName;
  /** 通知が起きるきっかけ。省くと、利用者が直に行う操作。組み込みの描画要素だけが書く。 */
  cause?: Cause;
  properties?: Readonly<Record<string, TypeName | InputSpec>>;
  events?: Readonly<Record<string, Heard>>;
  methods?: Readonly<Record<string, Contract>>;
  supports?: Readonly<Record<string, Pact>>;
  count?: number;
  /** この値を渡すときに、一緒に要る公開入力・通知。利用側が持つ値と、その変更の通知を組にする。 */
  requires?: readonly string[];
  /** この値を渡すときには、渡せない公開入力。 */
  excludes?: readonly string[];
  /** この Variant だけが受ける。省くと、どの Variant も受ける。 */
  variants?: readonly string[];
};
export type Inputs = Readonly<Record<string, TypeName | InputSpec>>;
export const basics = [
  "text",
  "str",
  "number",
  "boolean",
  "slot",
  "event",
  "empty",
] as const;
/** 中身を見ずに、部品どうしが受け渡すだけの型。 */
export const opaque = [
  "Press",
  "unknown",
  "IconKey",
  "Color",
  "Amounts",
] as const;
export const isBasic = (name: string): boolean =>
  [...basics, ...opaque].includes(name as (typeof basics)[number]);
export type Shape = {
  /** どれかの型。空なら不明。 */
  any: readonly { name: string; list: boolean }[];
  optional: boolean;
  /** 選択肢として知られている値。 */
  choices?: readonly (string | number)[];
};
export const unknown: Shape = { any: [], optional: false };
export function shapeOf(name: TypeName): Shape {
  const optional = name.endsWith("?"),
    any = (optional ? name.slice(0, -1) : name).split("|").map((x) => {
      const list = x.endsWith("[]");
      return { name: list ? x.slice(0, -2) : x, list };
    });
  for (const x of any)
    if (!/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)?$/.test(x.name))
      throw Error(`型の書き方が不正 ${name}`);
  return { any, optional };
}
export const specOf = (x: TypeName | InputSpec): InputSpec =>
  typeof x === "string" ? { type: x } : x;
/** 公開入力の型。選べる値があれば、その一覧も持つ。 */
export const inputShape = (x: InputSpec, types: Types): Shape => {
  const s = opened(shapeOf(x.type), types);
  return x.of ? { ...s, choices: x.of } : s;
};
/** 名前付きの型まで開いた形。選択肢は text か number と、その値の一覧になる。 */
export function opened(s: Shape, types: Types): Shape {
  const [only] = s.any,
    spec = s.any.length === 1 && only && !only.list && types[only.name];
  if (!Array.isArray(spec)) return s;
  const kind = ["string", "number"].find((k) =>
    (spec as readonly unknown[]).every((x) => typeof x === k),
  );
  return kind
    ? {
        any: [{ name: kind === "string" ? "text" : "number", list: false }],
        optional: s.optional,
        choices: spec as readonly (string | number)[],
      }
    : s;
}
/** 型の名前から、その中身を引く。field は、記録の中の差し込み先・通知を比べる。 */
export type Look = ((name: string) => TypeSpec | undefined) & {
  field?: (from: InputSpec, to: InputSpec) => string | undefined;
};
const left = "省略できる値を、省略できない入力へ渡している";
/** 文言（str）は、表示する文字（text）として渡せ、文字も文言として受け取れる。 */
const same = (a: string, b: string): boolean =>
  a === b || (a === "str" && b === "text") || (a === "text" && b === "str");
/** 文言を含み得る型か。記録は項目まで開く。 */
export function speaks(
  s: Shape,
  look: Look,
  seen: readonly string[] = [],
): boolean {
  return s.any.some(({ name }) => {
    if (name === "str") return true;
    if (isBasic(name) || seen.includes(name)) return false;
    const t = look(name);
    return (
      !!t &&
      [t].flat().some(
        (r: unknown) =>
          !!r &&
          typeof r === "object" &&
          Object.values(r).some((x: unknown) => {
            const type = typeof x === "string" ? x : (x as InputSpec).type;
            return (
              typeof type === "string" &&
              speaks(shapeOf(type), look, [...seen, name])
            );
          }),
      )
    );
  });
}
const plain = (s: Shape) =>
  s.any.length > 0 &&
  s.any.every((x) => !x.list && (basics as readonly string[]).includes(x.name));
/** 値の型 from を、受け側の型 to へ渡せない理由。渡せるか、型の名前だけでは決まらなければ undefined。
 *  look を渡すと、名前付きの型も、記録の項目・選択肢まで開いて比べる。 */
export function mismatch(
  from: Shape,
  to: Shape,
  look?: Look,
): string | undefined {
  return outer(from, to) ?? (look && deep(from, to, look, []));
}
/** 名前付きの型まで開いて比べる。seen は、比べている途中の組（自身を含む記録で止まるため）。 */
function deep(
  from: Shape,
  to: Shape,
  look: Look,
  seen: readonly string[],
): string | undefined {
  if (!from.any.length || !to.any.length) return;
  if (from.optional && !to.optional) return left;
  let why: string | undefined;
  for (const x of from.any) {
    const reasons = to.any.map((t) =>
      one(x, t, from.choices, to.choices, look, seen),
    );
    if (reasons.some((r) => r === undefined)) continue;
    why ??= to.any.length === 1 ? reasons[0] : undefined;
    return (
      why ??
      `型違い ${x.name}${x.list ? "[]" : ""} → ${to.any.map((t) => t.name + (t.list ? "[]" : "")).join("|")}`
    );
  }
  return;
}
type One = Shape["any"][number];
/** 一つの型どうし。 */
function one(
  from: One,
  to: One,
  fromOf: Shape["choices"],
  toOf: Shape["choices"],
  look: Look,
  seen: readonly string[],
): string | undefined {
  const said = `${from.name}${from.list ? "[]" : ""} → ${to.name}${to.list ? "[]" : ""}`;
  if (
    [from.name, to.name].some((n) => (opaque as readonly string[]).includes(n))
  )
    return;
  // 差し込み先は、並びも、続けて置く中身として受け取れる。
  if (to.name === "slot" && !to.list)
    return ["text", "str", "number", "empty", "slot"].includes(from.name)
      ? undefined
      : look(from.name)
        ? inner(from, to, fromOf, toOf, look, seen)
        : `型違い ${said}`;
  if (from.list !== to.list) return `並びかどうかが違う ${said}`;
  if (same(from.name, to.name) && !fromOf && !toOf) return;
  return inner(from, to, fromOf, toOf, look, seen);
}
type Opened = {
  base?: string;
  choices?: readonly (string | number)[] | undefined;
  records?: readonly Readonly<Record<string, unknown>>[];
};
/** 型の中身。定義にない型は、ここでは決めない（ない型は、別の検査が知らせる）。 */
function openedOf(x: One, look: Look): Opened | undefined {
  if ((basics as readonly string[]).includes(x.name))
    return { base: x.name === "str" ? "text" : x.name };
  const t = look(x.name);
  if (!t) return;
  if (!Array.isArray(t))
    return { records: [t as Readonly<Record<string, unknown>>] };
  const list = t as readonly unknown[];
  return list.every((v) => typeof v === "string" || typeof v === "number")
    ? {
        base: typeof list[0] === "number" ? "number" : "text",
        choices: list as readonly (string | number)[],
      }
    : { records: list as readonly Readonly<Record<string, unknown>>[] };
}
function inner(
  from: One,
  to: One,
  fromOf: Shape["choices"],
  toOf: Shape["choices"],
  look: Look,
  seen: readonly string[],
): string | undefined {
  const pair = `${from.name}>${to.name}`,
    a = openedOf(from, look),
    b = openedOf(to, look);
  if (!a || !b || (from.name !== to.name && seen.includes(pair))) return;
  if (a.records && b.records) {
    if (from.name === to.name) return;
    const bs = b.records;
    for (const x of a.records) {
      const reasons = bs.map((y) => record(x, y, look, [...seen, pair]));
      if (reasons.some((r) => r === undefined)) continue;
      return `${from.name} → ${to.name}：${reasons.find(Boolean)}`;
    }
    return;
  }
  if (a.records || b.records || a.base !== b.base)
    return `型違い ${from.name} → ${to.name}`;
  const gives = fromOf ?? a.choices,
    takes = toOf ?? b.choices;
  if (!takes) return;
  if (!gives) return `選択肢（${takes.join("・")}）に限らない値を渡している`;
  const out = gives.filter((c) => !takes.includes(c));
  return out.length ? `受けられない値 ${out.join("・")}` : undefined;
}
/** 差し込み先か通知の項目。 */
const special = (x: unknown): InputSpec | undefined => {
  const s =
    typeof x === "string"
      ? { type: x }
      : x && !Array.isArray(x)
        ? (x as InputSpec)
        : undefined;
  return s && (isSlot(s.type) || isEventType(s.type)) ? s : undefined;
};
/** 項目の値の型。候補の一覧は、選択肢を持つ形にする。 */
const fieldShape = (x: unknown): Shape =>
  Array.isArray(x)
    ? {
        any: [
          { name: typeof x[0] === "number" ? "number" : "text", list: false },
        ],
        optional: false,
        choices: x as readonly (string | number)[],
      }
    : typeof x === "string"
      ? shapeOf(x)
      : {
          ...shapeOf((x as InputSpec).type),
          ...((x as InputSpec).of ? { choices: (x as InputSpec).of } : {}),
        };
function record(
  from: Readonly<Record<string, unknown>>,
  to: Readonly<Record<string, unknown>>,
  look: Look,
  seen: readonly string[],
): string | undefined {
  for (const [k, x] of Object.entries(to)) {
    const wanted = fieldShape(x);
    if (!Object.hasOwn(from, k)) {
      if (wanted.optional) continue;
      return `項目がない ${k}`;
    }
    const [a, b] = [special(from[k]), special(x)];
    if (a && b && look.field) {
      const off = look.field(a, b);
      if (off) return `${k}：${off}`;
      continue;
    }
    const why = deep(fieldShape(from[k]), wanted, look, seen);
    if (why) return `${k}：${why}`;
  }
  return;
}
/** 名前だけで分かる食い違い。 */
function outer(from: Shape, to: Shape): string | undefined {
  if (!to.any.length) return;
  if (from.optional && !to.optional) return left;
  if (!from.any.length) return;
  const takes = (n: string) => to.any.some((t) => t.name === n && !t.list),
    fits = (x: { name: string; list: boolean }) =>
      to.any.some((t) => same(t.name, x.name) && t.list === x.list) ||
      (takes("slot") &&
        !x.list &&
        ["text", "str", "number", "empty"].includes(x.name));
  if (from.choices && to.choices) {
    const out = from.choices.filter((c) => !to.choices?.includes(c));
    if (out.length) return `受けられない値 ${out.join("・")}`;
  }
  if (plain(from) && plain(to) && !from.any.every(fits))
    return `型違い ${from.any.map((x) => x.name).join("|")} → ${to.any.map((x) => x.name).join("|")}`;
  if (plain(from) && to.any.every((t) => t.list) && !from.any.every(fits))
    return "並びの入力へ、一つの値を渡している";
  if (
    from.any.every((x) => x.list) &&
    plain(to) &&
    !takes("slot") &&
    !from.any.every(fits)
  )
    return "一つの値の入力へ、並びを渡している";
  return;
}
/** 所有者の名前を付けた型。所有者の外で、その所有者の types の名前を指すために使う。 */
export const ownedType = (
  name: TypeName,
  owner: string,
  types: Types,
): TypeName =>
  name.replace(/[A-Za-z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)?/g, (x) =>
    Object.hasOwn(types, x) ? `${owner}.${x}` : x,
  );
const owned = new WeakMap<Types, Map<string, Types>>();
/** 所有者の外から読む types。項目の型にも、所有者の名前を付ける。同じ定義からは同じ物を返す。 */
export const ownedTypes = (owner: string, types: Types): Types => {
  const all = owned.get(types) ?? new Map<string, Types>(),
    made = all.get(owner) ?? outsideTypes(owner, types);
  owned.set(types, all.set(owner, made));
  return made;
};
const outsideTypes = (owner: string, types: Types): Types => {
  const field = (x: unknown): unknown =>
    typeof x === "string"
      ? ownedType(x, owner, types)
      : x && typeof x === "object" && !Array.isArray(x)
        ? ownedInput(x as InputSpec, owner, types)
        : x;
  const record = (x: object) =>
    Object.fromEntries(Object.entries(x).map(([k, v]) => [k, field(v)]));
  return Object.fromEntries(
    Object.entries(types).map(([k, t]) => [
      `${owner}.${k}`,
      (Array.isArray(t)
        ? (t as readonly unknown[]).map((x) =>
            x && typeof x === "object" ? record(x) : x,
          )
        : record(t)) as Types[string],
    ]),
  );
};
/** 所有者の外から読む、公開する処理の約束。 */
export const ownedContract = (
  { args, returns, note }: Contract,
  owner: string,
  types: Types,
): Contract => ({
  ...(args ? { args: args.map((t) => ownedType(t, owner, types)) } : {}),
  ...(returns === undefined
    ? {}
    : { returns: ownedType(returns, owner, types) }),
  ...(note === undefined ? {} : { note }),
});
/** 所有者の外から読む入力。 */
export const ownedInput = (
  x: TypeName | InputSpec,
  owner: string,
  types: Types,
): InputSpec => {
  const s = specOf(x),
    heard = (e: Heard): Heard => ({ ...e, ...ownedContract(e, owner, types) });
  return {
    ...s,
    type: ownedType(s.type, owner, types),
    ...ownedContract(s, owner, types),
    ...(s.properties
      ? { properties: each(s.properties, (x) => ownedInput(x, owner, types)) }
      : {}),
    ...(s.events ? { events: each(s.events, heard) } : {}),
    ...(s.methods
      ? { methods: each(s.methods, (m) => ownedContract(m, owner, types)) }
      : {}),
    ...(s.supports
      ? {
          supports: each(s.supports, (p) => ({
            ...p,
            ...(p.methods
              ? {
                  methods: each(p.methods, (m) =>
                    ownedContract(m, owner, types),
                  ),
                }
              : {}),
            ...(p.events ? { events: each(p.events, heard) } : {}),
          })),
        }
      : {}),
  };
};
/** 並びの差し込み先か。 */
export const isSlots = (type: TypeName): boolean => /^slot\[\]\??$/.test(type);
/** 並びの差し込み先の、要素一つ分の要求。数は並び全体のもので、要素には掛からない。 */
export const elementOf = ({ count: _, ...s }: InputSpec): InputSpec => ({
  ...s,
  type: "slot",
});
const each = <T, R>(
  list: Readonly<Record<string, T>>,
  to: (x: T) => R,
): Record<string, R> =>
  Object.fromEntries(Object.entries(list).map(([k, x]) => [k, to(x)]));
/** 通知の約束を、公開入力と同じ形で書いたもの。 */
export const eventSpec = (
  e: Heard & Pick<InputSpec, "variants">,
): InputSpec => ({
  type: e.optional ? "event?" : "event",
  ...(e.args ? { args: e.args } : {}),
  ...(e.returns === undefined ? {} : { returns: e.returns }),
  ...(e.variants ? { variants: e.variants } : {}),
  ...(e.note === undefined ? {} : { note: e.note }),
});
export const isSlot = (type: TypeName): boolean =>
  /^slot(?:\[\])?\??$/.test(type);
export const isEventType = (type: TypeName): boolean => /^event\??$/.test(type);
/** 中身へ渡すものの一覧。値と通知を、中身が読む名前で引く。通知の optional は中身が接続しなくてよいことを表し、置く側は必ず渡す。 */
export const passed = (s: InputSpec): Readonly<Record<string, InputSpec>> => ({
  ...each(s.properties ?? {}, specOf),
  ...each(
    Object.assign(
      {},
      s.events,
      ...Object.values(s.supports ?? {}).map((p) => p.events),
    ) as Readonly<Record<string, Heard>>,
    ({ optional: _, ...e }) => eventSpec(e),
  ),
});
/** 中身から呼べる処理。必ず公開するものと、契約に対応する中身だけが公開するもの。 */
export const callable = (
  s: InputSpec,
): Readonly<Record<string, Contract & { sure: boolean }>> => ({
  ...each(s.methods ?? {}, (m) => ({ ...m, sure: true })),
  ...Object.assign(
    {},
    ...Object.values(s.supports ?? {}).map((p) =>
      each(p.methods ?? {}, (m) => ({
        ...m,
        // 契約が一つだけなら、入口があることが対応していることを表す。
        sure: !s.methods && Object.keys(s.supports ?? {}).length === 1,
      })),
    ),
  ),
});
/** 値を渡す・処理を求める差し込み先か。中身は、受け取るものを名前で読む関数になる。 */
export const demands = (s: InputSpec): boolean =>
  !!(s.properties || s.events || s.methods || s.supports);
