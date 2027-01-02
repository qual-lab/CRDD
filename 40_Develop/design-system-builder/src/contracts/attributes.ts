/**
 * 部品の属性・継承・利用・評価の宣言の契約と、その展開。
 *
 * @responsibility CMP・UDC の定義を一つの論理構造へ展開し、誤りを所有者と経路付きで止める。部品の名前・React・DOM・CSS は持たない。
 * @trace ARCH-000003
 */

import { aliasOf } from "./color.ts";
import type { Composed } from "./composition.ts";
import { must } from "./must.ts";
import { warn } from "./notice.ts";
import { type Measure, measures } from "./policy.ts";
import { prefix, type Roles } from "./roles.ts";
import { phases, planePart, rootPart } from "./root.ts";
import {
  isProperty,
  declared as open,
  type Property,
  supplied,
  typeOf,
} from "./style-properties.ts";
import { flatColor, references, type TokenType } from "./token-types.ts";

export type { Property };
export { rootPart };
export const kinds = ["Components"] as const;
/** 状態は操作状態・表示状態・意味上の種別に使う。意味上の種別は Neutral を基準にする。 */
export const states = [
  "Default",
  "Hover",
  "Pressed",
  "Disabled",
  "Selected",
  "SelectedHover",
  "SelectedPressed",
  "SelectedDisabled",
  "ReadOnly",
  "Invalid",
  "Focus",
  "Highlighted",
  "Expanded",
  "Neutral",
  "Accent",
  "Success",
  "Warning",
  "Error",
  "Quiet",
  "Distinct",
  "Enter",
  "Exit",
] as const;
export const meanings = [
  "Neutral",
  "Accent",
  "Success",
  "Warning",
  "Error",
  "Quiet",
  "Distinct",
] as const;
/** Part 名に入れない語（状態・意味と、種類や状態の区別に当たる語）。Part 名を単語に分けて照合する。 */
export const reservedPartWords = [
  ...states,
  "Compact",
  "Plus",
  "Minus",
  "Hunk",
  "Open",
  "Toggle",
  "Good",
  "Warn",
  "Bad",
  "Ink",
] as const;
/** 語を含んでも部位そのものの名前として扱う Part（焦点線）。扱いは人の判断待ち。 */
export const partExceptions = ["FocusRing"] as const;
type State = (typeof states)[number];
/** 継承。同じ所有者の Base から Variant への派生と、別の CMP の Variant からの派生に使う。派生先は継承元の部品そのものを土台にする。
 *  parts は受け継ぐ部位（Part）・部位と属性（Part.Property）・構成部位（Header 等）。省くと継承元が公開する属性をすべて受け継ぐ。
 *  受け継いだ属性の初期値を変えるときは、自身の属性として同じ部位・属性を書く。 */
export type Inheritance = {
  variant: string;
  from: string;
  fromVariant: string;
  parts?: readonly string[];
  reason?: string;
};
/** 構成部位。part は所有者の中で変わらない名前、of は「部品.Variant」。利用先が公開する属性は、入れ子の構成部位と状態を含めてすべて「自身の ID ＋ part ＋ 利用先の部位・属性」として展開する。
 *  標準から変える初期値は、所有者の属性へ「part.利用先の部位」の経路で書く（入れ子はそのまま続ける）。同じ部品を複数の部位で使っても、part が違えば別の Token になる。
 *  parts の @部品.Variant は、その Variant が持つ属性の範囲を表す（extends の parts も同じ）。
 *  omit は、この部品が決して描かない部位・属性、または部品自身の Container と重なる寸法（利用先から見た経路）と理由。ID・型・テーマの差のどこにも現れず、指定すると誤りとして知らせる。条件によって描くものは書かない。
 *  part が空のものは、名前のない根の配置。利用先の部位・属性を、所有者自身の経路へそのまま開く。
 *  assigned は、配置の appearance が値を決める経路（利用先から見た、属性か状態まで）。利用先へは渡すが、所有者は公開しない。
 *  root は、この部位が部品そのものの大きさを引き受ける指定（別の部品を包むだけの部品）。寸法は部品自身の Container だけを公開し、その寸法は利用先から受け継ぐ。 */
export type Use = {
  part: string;
  of: string;
  variant?: string | readonly string[];
  omit?: readonly { parts: readonly string[]; reason?: string }[];
  assigned?: readonly string[];
  root?: true;
  /** この部位を置く配置の名前。同じ部位に、Variant ごとに別の部品を置くときに見分ける。 */
  places?: readonly string[];
};
/** 検査と生成が使う、部品の定義の正規形。definition.ts は authoring.ts の5概念で書き、normalize.ts がこの形へ直す。 */
export type Definition = {
  kind: (typeof kinds)[number];
  owner: string;
  attributes: Attribute[];
  variants?: readonly string[];
  inherits?: readonly Inheritance[];
  uses?: readonly Use[];
  layout?: readonly Region[];
  contrast?: readonly Contrast[];
  /** Variant ごとに、それを選ぶ公開入力の値。省くと、variant の入力へ Variant の名前を渡す。 */
  selects?: Readonly<
    Record<string, Readonly<Record<string, string | boolean>>>
  >;
  /** 選ぶ入力を省いたときの Variant（select が空のもの）。書かないときは先頭。 */
  standard?: string;
} & Composed;
/** 前景と、それが載る面の関係。見た目の読み取りやすさの評価だけに使い、Token・公開入力を増やさない。
 *  何も書かない前景は、同じ部位の並びにある Background に載る。並びに Background がなく、根を引き受ける部位（root）があれば、その部位の Background に載る。それ以外だけを、組み立てを所有する部品が書く。
 *  使う部品の中で決まる関係は使う部品が書き、置き場所を親が変えたときだけ親が書く（外側の指定が優先する）。
 *  部位は、入れ子をそのまま続けた経路で書く。variant を省くと、その前景を持つすべての Variant に効く。
 *  - back は載る面。同じ前景を別の面にも置くときは、並べて書く。without は、その前景が現れない状態（Selected と書くと SelectedHover なども含む）。
 *  - outside は、部品の面の外に出て、置いた場所の面で決まる前景。値は未評価の理由。
 *  - under は、面が塗りなし・透けているときに、その下にある同じ部品の面。
 *  - role は、部品の面の上に中身として置く共通の役割の色（帯の上の文字など）。 */
export type Contrast = { variant?: string | readonly string[] } & (
  | {
      front: string | readonly string[];
      back: string | readonly string[];
      without?: State;
    }
  | { front: string | readonly string[]; outside: string }
  | { face: string; under: string }
  | { role: string; back: string; name: string; kind: Measure }
);
/** 解決した下地。outside があれば、部品の外で決まる。 */
export type Ground =
  | { back: readonly string[]; without?: State }
  | { outside: string };
/** 部品の中の領域。並び順に書く。部品が並びと省略を決める領域だけを書き、利用側が中身として渡すだけの部品は書かない。
 *  token の名前と同じ部位は、その部位の属性・利用先を持つ。同じ名前がない領域は中身を置く場所で、自身の属性を持たない。
 *  optional は中身を渡したときだけ現れる領域、with はその領域が現れるときだけ現れるもの（境界線など）。when は現れる条件で、Expanded は開いている間、Wide は狭い幅でないとき、Narrow は狭い幅のとき。どれも現れない間は余白も取らない。
 *  at は、領域の名前と属性を持つ部位の名前が違うときの、その部位（例：Region.Content）。
 *  note は、名前と条件だけでは分からない振る舞い。
 *  同じ部位を二か所に置く部品（二つの境界など）は、並びにも二度書く。 */
export type Region = {
  part: string;
  variant?: string | readonly string[];
  optional?: true;
  with?: string;
  at?: string;
  note?: string;
  when?: "Expanded" | "Wide" | "Narrow";
};
/** 属性の用途。色・幅・線の種類を、部品のどの層に使うか。
 *  Text は文字と図柄、Surface は面、Line は境界線・罫線・線画、Ring は焦点など外側に重ねる輪郭（寸法に含めない）、Size は部位そのものの大きさ。 */
export type Role = "Text" | "Surface" | "Line" | "Ring" | "Size";
/** 一辺だけの線・余白が指す辺。省くとその軸・四辺のすべて。 */
export type Side = "InlineStart" | "InlineEnd" | "BlockStart" | "BlockEnd";
/** 用途を書かない属性の標準。部位の名前から決まるものだけを扱い、異なるときは定義に role を書く。 */
export function roleOf(part: string, property: Property): Role | undefined {
  const line = /(^|[a-z])(Border|Divider|Line)$/.test(part);
  if (property === "Fill")
    return part === "FocusRing"
      ? "Ring"
      : line
        ? "Line"
        : /(Background|^Plane|Track)$/.test(part)
          ? "Surface"
          : "Text";
  if (property === "Width")
    return part === "FocusRing" ? "Ring" : line ? "Line" : "Size";
  return property === "Style"
    ? part === "FocusRing"
      ? "Ring"
      : "Line"
    : undefined;
}
/** 部品が持つ一つの属性。どう描くか（選択子・CSS の性質・変数）は構成から求め、ここには書かない。
 *  graphic は、文字ではなく図柄として描く前景（評価の基準が文字と違う）。描画の層を示す role とは別の区分。
 *  kinds を渡した属性だけは、部品固有の種別名（例：変更の種別 Added）を状態として持てる。
 *  part は、自身の部位か、受け継いだ部位・置いた部品の部位までの経路（例：Label.Text、Header.Container）。受け継いだ属性・置いた部品の属性と同じ経路なら、その属性の初期値になる。
 *  状態を持つ属性は、書いた状態だけを置き換え、書かない状態は元の参照と追従のまま残る。受け継いだ属性にない状態や、違う用途を書いたときだけ、この部品が描く別の属性として定義し直す。 */
/** 条件（幅・入力方式）。 */
export const choices = ["narrow", "coarse"] as const;
export type Choice = (typeof choices)[number];
/** 条件で値が変わる指定。書いた条件だけが、テーマより前の標準の値を置き換える。両方の条件が一致したときは coarse（入力方式）の値を使う。 */
export type Conditional = { value: string } & Partial<Record<Choice, string>>;
export type Given = string | Conditional;
export const conditional = (
  value: string,
  by: Partial<Record<Choice, string>>,
): Conditional => ({ value, ...by });
/** 状態の表ではなく、一つの値の指定か。 */
const single = (v: unknown): v is Given =>
  typeof v === "string" || (!!v && typeof v === "object" && "value" in v);
export type Attribute = {
  part: string;
  property: Property;
  variant?: string | readonly string[];
  role?: Role;
  side?: Side;
  kinds?: true;
  graphic?: true;
  source:
    | Given
    | Partial<Record<State, Given>>
    | Readonly<Record<string, Given>>;
};
/** 属性の一件。どの Variant の属性かは、書いた場所（styles のキー）が決める。同じ部位へ複数の属性を書くときも、一件ずつ書く。 */
export const attr = (
  part: string,
  property: Property,
  source: Attribute["source"],
  more?: { role?: Role; side?: Side; kinds?: true; graphic?: true },
): Attribute => ({ part, property, source, ...more });
/** 参照の追従。状態は同じ属性の別の状態、属性は同じ部位の別の属性（Gap → RowGap など）。同じ場所で追従先だけを変えたとき、明示していない側も一緒に変わる。 */
export type Follow = { state: string } | { property: Property };
/** 一つの状態の値。source は定義がこの場所に書いた値、alias は参照する論理 ID。source があれば参照はそこで止まる。 */
export type Cell = {
  source?: string;
  alias: string;
  /** 単色の塗りが使う色の論理 ID。塗り全体の参照（alias）ではない。 */
  color?: string;
  follow?: Follow;
  /** 条件が一致したときに置き換える指定。 */
  when?: Partial<Record<Choice, string>>;
};
/** 属性を宣言した所有者と Variant。継承・利用で受け取った先でも変わらない。 */
export type Declared = { owner: string; variant: string };
/** 属性を宣言した場所の論理 ID。path は宣言した部品での経路。 */
export const declaredAt = (
  s: Pick<Structure, "nodes">,
  { owner, variant }: Declared,
  path: string,
  state: string,
) => idOf(must(s.nodes.get(`${owner}.${variant}`)), path, state);
/** 同じ場所の宣言か。 */
const declares = (a: Declared, b: Declared) =>
  a.owner === b.owner && a.variant === b.variant;
/** 論理 Token の一群（一つの属性の全状態）。
 *  path は所有者・Variant の後の「部位（入れ子を含む）.属性」。 */
export type Slot = {
  path: string;
  property: Property;
  type: TokenType;
  role?: Role;
  side?: Side;
  graphic?: true;
  cells: Readonly<Record<string, Cell>>;
  origin: Origin;
  from: string;
  /** 受け継いだ同じ経路の属性。 */
  over?: string;
  /** over の属性の初期値だけを変えたもの。描く場所を自身で持たなければ、over の場所が描く。 */
  initial?: true;
  recipe: Readonly<Record<string, string>>;
  by: Declared;
};
/** omits は構成部位ごとの、公開しない経路（描かないものと、配置が値を決めるもの）。
 *  assigned は、そのうち配置が値を決めるもの（名前のない根は空の名前）。 */
export type Node = {
  kind: string;
  owner: string;
  variant: string;
  slots: ReadonlyMap<string, Slot>;
  uses: ReadonlyMap<string, string>;
  /** 名前のない根に置いた部品（部品.Variant）。 */
  whole?: string;
  root?: string;
  omits: ReadonlyMap<string, readonly string[]>;
  assigned: ReadonlyMap<string, readonly string[]>;
  bases: readonly { of: string; parts?: readonly string[] | undefined }[];
  /** 前景の部位 → 載る面、面 → その下の面、面の上に置く共通の役割。 */
  grounds: ReadonlyMap<string, Ground>;
  unders: ReadonlyMap<string, string>;
  placed: readonly {
    role: string;
    back: string;
    name: string;
    kind: Measure;
  }[];
};
/** 定義に書いた属性の一件。list は宣言した Variant、states は状態（状態がなければ ['']）。 */
export type Declaration = {
  owner: string;
  path: string;
  property: Property;
  list: readonly string[];
  states: readonly string[];
  kinds?: true;
  role?: Role;
  side?: Side;
};
export type Structure = {
  nodes: ReadonlyMap<string, Node>;
  declared: readonly Declaration[];
  definitions: readonly Definition[];
  custom: ReadonlySet<string>;
};
const covers = (parts: readonly string[] | undefined, path: string) =>
  !parts || parts.some((k) => path === k || path.startsWith(`${k}.`));
/** 公開しない状態を除いた属性。残る状態がなければ undefined。 */
const without = (s: Slot, hidden: readonly string[]): Slot | undefined => {
  if (covers(hidden, s.path)) return;
  const kept = Object.keys(s.cells).filter(
    (k) => !hidden.includes(`${s.path}.${k}`),
  );
  if (kept.length === Object.keys(s.cells).length) return s;
  if (!kept.length) return;
  const only = <T>(x: Readonly<Record<string, T>>) =>
    Object.fromEntries(kept.map((k) => [k, must(x[k])]));
  return { ...s, cells: only(s.cells), recipe: only(s.recipe) };
};
/** 定義の誤り。owner は、誤りを書いた部品の技術名。 */
export class Misfit extends Error {
  readonly owner: string;
  constructor(message: string, owner: string, options?: ErrorOptions) {
    super(message, options);
    this.owner = owner;
  }
}
/** 論理 ID。部位の入れ子は path の中に続く。 */
export const idOf = (
  n: { kind: string; owner: string; variant: string },
  path: string,
  state = "",
) =>
  [
    "Semantic",
    n.kind,
    n.owner,
    n.variant,
    path,
    ...(state ? [state] : []),
  ].join(".");
/** 定義から、継承と構成部位を含むすべての論理 Token を作る。出力先（CSS など）を知らず、選択子や変数の名前を必要としない。 */
export function structure(
  definitions: readonly Definition[],
  registered: Map<string, string>,
  roles: Roles,
  custom: ReadonlySet<string> = new Set(),
): Structure {
  const ids = new Set<string>(),
    byOwner = new Map(definitions.map((d) => [d.owner, d])),
    declared: Declaration[] = [];
  const purpose = (a: Attribute) => {
    const role = a.role ?? roleOf(a.part, a.property);
    return {
      ...(role ? { role } : {}),
      ...(a.side ? { side: a.side } : {}),
      ...(a.graphic ? { graphic: true as const } : {}),
    };
  };
  const purposeOf = ({ role, side, graphic }: Slot) => ({
    ...(role ? { role } : {}),
    ...(side ? { side } : {}),
    ...(graphic ? { graphic } : {}),
  });
  const statesOf = (
    family: string,
    source: Attribute["source"],
    special?: true,
    loose?: true,
  ) => {
    const map = single(source)
      ? null
      : (source as Readonly<Record<string, Given>>);
    const named = states as readonly string[],
      kind = (k: string) =>
        !!special && !named.includes(k) && /^[A-Z][A-Za-z]*$/.test(k);
    if (
      map &&
      ((!loose &&
        !map.Default &&
        !Object.keys(map).every(
          (k) => (meanings as readonly string[]).includes(k) || kind(k),
        ) &&
        !(
          Object.keys(map).length === phases.length &&
          phases.every((k) => map[k] !== undefined)
        )) ||
        Object.keys(map).some((k) => !named.includes(k) && !kind(k)))
    )
      throw Error(`状態不足 ${family}`);
    return {
      map,
      list: map
        ? [
            ...states.filter((s) => map[s] !== undefined),
            ...Object.keys(map).filter(kind),
          ]
        : [""],
    };
  };
  /** 値の書き方から参照を作る。@状態・~属性は同じ場所の別の Token、Base. は共通の役割、それ以外は値の出どころ。 */
  const read = (
    n: { kind: string; owner: string; variant: string },
    path: string,
    state: string,
    given: Given,
    has: (path: string, state: string) => boolean,
  ): Cell => {
    const at = path.lastIndexOf("."),
      property = path.slice(at + 1) as Property;
    if (typeof given !== "string") {
      const { value: normal, ...when } = given,
        unknown = Object.keys(when).filter(
          (k) => !(choices as readonly string[]).includes(k),
        );
      if (unknown.length || !Object.keys(when).length)
        throw Error(
          `条件の指定が不正 ${idOf(n, path, state)} ${unknown.join("・")}`,
        );
      for (const v of [normal, ...Object.values(when)])
        if (/^[@~]/.test(v))
          throw Error(
            `条件の値は同じ場所の参照にできない ${idOf(n, path, state)} ${v}`,
          );
        else if (v === supplied)
          throw Error(
            `テーマが決める値は条件で変えられない ${idOf(n, path, state)}（部品の ID では、テーマの値が条件に優先する）`,
          );
      for (const v of Object.values(when)) read(n, path, state, v, has);
      return { ...read(n, path, state, normal, has), when };
    }
    const value = given;
    const to: readonly [string, string] | undefined = value.startsWith("@")
      ? [path, value.slice(1)]
      : value.startsWith("~")
        ? [path.slice(0, at + 1) + value.slice(1), state]
        : undefined;
    if (to) {
      if (!has(to[0], to[1]) || (to[0] === path && to[1] === state))
        throw Error(`継承先不足 ${idOf(n, path, state)}`);
      return {
        source: value,
        alias: idOf(n, to[0], to[1]),
        follow: value.startsWith("@")
          ? { state: value.slice(1) }
          : { property: value.slice(1) as Property },
      };
    }
    if (value === supplied) return { source: value, alias: "" };
    // 値は、共通の役割・型付きの直接値・この型の式のどれか。それ以外の書き方は受けない。
    const type = typeOf(property),
      made = open(property, value);
    if (made === undefined)
      throw Error(`値の書き方が不正 ${idOf(n, path, state)} ${value}`);
    for (const to of references(type, made)) {
      const role = roles[to.id.slice(prefix.length)];
      if (!role)
        throw Error(`共通の役割なし ${idOf(n, path, state)} → ${to.id}`);
      if (role.type !== to.type)
        throw Error(
          `共通の役割の型が違う ${idOf(n, path, state)}（${to.type}） → ${value}（${role.type}）`,
        );
    }
    const tint = type === "fill" ? aliasOf(flatColor(made)) : undefined;
    return {
      source: value,
      alias: aliasOf(made) ?? "",
      ...(tint ? { color: tint } : {}),
    };
  };
  for (const d of definitions) {
    const { kind, owner, attributes, variants } = d;
    if (
      !kinds.includes(kind) ||
      registered.get(owner) !== kind ||
      ids.has(owner)
    )
      throw Error(
        "部品の定義が不正（kind・owner のどれかがないか、技術キーと違う） " +
          owner,
      );
    ids.add(owner);
    const named = new Set(
      [...attributes, ...(d.uses ?? [])].flatMap((a) =>
        a.variant ? [a.variant].flat() : [],
      ),
    );
    for (const a of [...attributes, ...(d.uses ?? [])]) {
      // Variant は必須。名前付きの Variant を持つ所有者では Primary も明示する。持たない所有者だけ省略を Primary とする。
      if (!a.variant && named.size)
        throw Error(`Variant 未指定 ${owner}:${a.part}`);
      const list = a.variant ? [a.variant].flat() : ["Primary"];
      if (
        !list.length ||
        new Set(list).size !== list.length ||
        list.some((v) => !/^[A-Z]\w*$/.test(v))
      )
        throw Error(`Variant 未指定・重複 ${owner}:${a.part}`);
      if (
        !("of" in a ? /^([A-Z]\w*)?$/ : /^[A-Z]\w*(\.[A-Z]\w*)*$/).test(a.part)
      )
        throw Error(`属性不正 ${owner}:${a.part}`);
      if (
        "property" in a &&
        a.property === "Material" &&
        a.part.split(".").at(-1) !== planePart
      )
        throw Error(
          `質感（Material）は、面（${planePart}）だけが持てる ${owner}:${a.part}`,
        );
    }
    if (new Set(variants).size !== (variants?.length ?? 0))
      throw Error(`Variant の重複 ${owner}`);
    for (const v of variants ?? []) {
      const list = (d.layout ?? []).filter(
          (r) => !r.variant || [r.variant].flat().includes(v),
        ),
        names = list.map((r) => r.part);
      for (const r of list)
        if (r.with && (r.with === r.part || !names.includes(r.with)))
          throw Error(`伴う領域がない ${owner}.${v}:${r.part}`);
    }
    for (const r of d.layout ?? [])
      for (const v of [r.variant ?? []].flat())
        if (!variants?.includes(v))
          throw Error(`領域の Variant がない ${owner}:${v}`);
    for (const v of named.size
      ? named
      : attributes.length || d.uses?.length
        ? ["Primary"]
        : [])
      if (!variants?.includes(v))
        throw Error(`定義にない Variant ${owner}:${v}`);
  }
  if (ids.size !== registered.size) throw Error("所有者不足");
  const nodes = new Map<string, Node>(),
    stack: string[] = [],
    /** 部品.Variant → 受け継いだ部位・置いた部品の初期値として使った経路。自身の属性には数えない。 */
    initials = new Map<string, ReadonlySet<string>>();
  /** 継承をたどった先に、その論理 ID（状態を除く）があるか。 */
  const reaches = (s: Slot, id: string): boolean => {
    for (let at: Slot | undefined = s; at?.from; ) {
      if (at.from === id) return true;
      const [, , owner, variant, ...path]: string[] = at.from.split(".");
      at = nodes.get(`${owner}.${variant}`)?.slots.get(path.join("."));
    }
    return false;
  };
  function visit(ref: string, wanted: string): Node {
    const known = nodes.get(ref);
    if (known) return known;
    if (stack.includes(ref))
      throw Error(
        `継承の循環 ${[...stack.slice(stack.indexOf(ref)), ref].join(" → ")}`,
      );
    const [owner, variant] = ref.split(".") as [string, string],
      d = byOwner.get(owner);
    if (!d?.variants?.includes(variant)) throw Error(`${wanted} ${ref}`);
    stack.push(ref);
    const at = { kind: d.kind, owner, variant };
    const slots = new Map<string, Slot>(),
      uses = new Map<string, string>(),
      omits = new Map<string, readonly string[]>(),
      assigned = new Map<string, readonly string[]>(),
      bases: { of: string; parts?: readonly string[] | undefined }[] = [];
    const put = (s: Slot) => {
      if (slots.has(s.path)) throw Error(`重複する経路 ${idOf(at, s.path)}`);
      slots.set(s.path, s);
    };
    /** @部品.Variant は、その Variant が持つ属性の範囲を表す。範囲の基準に属性が増えれば、書いた場所にも届く。 */
    const spread = (parts: readonly string[], of: Node) =>
      parts.flatMap((k) =>
        k.startsWith("@")
          ? [...visit(k.slice(1), "範囲の基準がない").slots.keys()].filter(
              (p) => of.slots.has(p),
            )
          : [k],
      );
    const mine = <T extends { variant?: string | readonly string[] }>(
      list: readonly T[] | undefined,
    ) =>
      (list ?? []).filter((a) =>
        (a.variant ? [a.variant].flat() : ["Primary"]).includes(variant),
      );
    // 共通の値の持ち主。Base を含めば Base、含まなければ先頭の Variant（Base が他の Variant を参照する逆向きを作らない）。
    const headOf = (a: { variant?: string | readonly string[] }) => {
      const list = a.variant ? [a.variant].flat() : ["Primary"];
      return list.includes("Base") ? "Base" : must(list[0]);
    };
    /** この Variant が書いた、受け継ぐ部位・置いた部品の属性の初期値。経路から引く。 */
    const givens = new Map<string, { a: Attribute; head: string }>(),
      met = new Set<string>(),
      given = new Set<string>(),
      written = new Map<string, Attribute>(),
      later: (() => void)[] = [];
    for (const a of mine(d.attributes)) {
      const { part, property, source } = a,
        path = `${part}.${property}`,
        head = headOf(a);
      if (!isProperty(property)) throw Error(`属性不正 ${owner}:${part}`);
      if (part.includes(".")) {
        if (givens.has(path))
          throw Error(`同じ初期値を二か所に書いている ${idOf(at, path)}`);
        if (a.role || a.side || a.kinds || a.graphic)
          throw Error(
            `用途は、属性を持つ部品が決める ${idOf(at, path)}（初期値には値だけを書く）`,
          );
        givens.set(path, { a, head });
        continue;
      }
      written.set(path, a);
      const { map, list } = statesOf(`${owner}:${part}`, source, a.kinds, true);
      const cells: Record<string, Cell> = {},
        recipe: Record<string, string> = {};
      for (const s of list) {
        const value = s ? must(must(map)[s]) : (source as Given);
        if (!value) throw Error(`継承先不足 ${idOf(at, path, s)}`);
        const cell = read(at, path, s, value, (p, t) => {
          // 受け継いだ状態・属性への追従は、受け取った後に確かめる。
          later.push(() => {
            if (!slots.get(p)?.cells[t])
              throw Error(`継承先不足 ${idOf(at, path, s)}`);
          });
          return true;
        });
        recipe[s] = typeof value === "string" ? value : value.value;
        cells[s] =
          variant !== head
            ? {
                alias: idOf({ ...at, variant: head }, path, s),
                ...(cell.follow ? { follow: cell.follow } : {}),
              }
            : cell;
      }
      put({
        path,
        property,
        type: typeOf(property),
        ...purpose(a),
        cells,
        recipe,
        origin: variant !== head ? "variant" : "own",
        from: variant !== head ? idOf({ ...at, variant: head }, path) : "",
        by: { owner, variant },
      });
    }
    const own = new Set(slots.keys());
    const lacking = (path: string, list: readonly string[]) => {
      if (
        list.some(Boolean) &&
        !list.includes("Default") &&
        !list.every(
          (k) =>
            (meanings as readonly string[]).includes(k) ||
            !(states as readonly string[]).includes(k),
        ) &&
        !(
          list.length === phases.length && phases.every((k) => list.includes(k))
        )
      )
        throw Error(`状態不足 ${idOf(at, path)}`);
    };
    /** 受け継いだ属性と同じ経路に書いた属性。状態と用途が同じなら初期値だけを変え、違うなら自身の属性として定義し直す。 */
    const meet = (s: Slot, path: string, from: Node) => {
      const one = must(slots.get(path)),
        a = must(written.get(path)),
        over = idOf(from, path),
        listed = Object.keys(s.cells),
        list = Object.keys(one.cells);
      if (one.type !== s.type)
        throw Error(`継承の型が合わない ${idOf(at, path)}`);
      if (one.over)
        throw Error(
          `同じ属性を二つの継承元から受け継いでいる ${idOf(at, path)}（${one.over}・${over}）`,
        );
      met.add(path);
      const differs =
        (a.role !== undefined && a.role !== s.role) ||
        (a.side !== undefined && a.side !== s.side) ||
        (a.graphic !== undefined && a.graphic !== s.graphic);
      if (!differs && list.every((k) => listed.includes(k))) {
        const kept = take(s, path, from, path, one.origin, undefined);
        slots.set(path, {
          ...one,
          ...purposeOf(s),
          cells: Object.fromEntries(
            listed.map((k) => [k, one.cells[k] ?? must(kept.cells[k])]),
          ),
          recipe: Object.fromEntries(
            listed.map((k) => [k, one.recipe[k] ?? must(kept.recipe[k])]),
          ),
          over,
          initial: true,
        });
        return;
      }
      if (listed.some(Boolean) && !list.some(Boolean))
        throw Error(`状態のある属性は状態ごとに書く ${idOf(at, path)}`);
      const lost = listed.filter((k) => k && !list.includes(k));
      if (lost.length)
        throw Error(
          `受け継いだ状態が抜けている ${idOf(at, path)}：${lost.join("・")}（受け継いだ属性にない状態・用途を書くと、この部品の属性として定義し直す。すべての状態を書く）`,
        );
      slots.set(path, { ...one, over });
    };
    /** この場所に書いた初期値。共通の値の持ち主でない Variant は、持ち主の同じ場所を参照する。 */
    const givenAt = (path: string) => {
      const g = givens.get(path);
      if (g) met.add(path);
      return g;
    };
    /** 継承元・利用先の一群を、この場所の ID で受け取る。given はこの場所で変える値。 */
    const take = (
      s: Slot,
      path: string,
      from: Node,
      fromPath: string,
      origin: Origin,
      set: { a: Attribute; head: string } | undefined,
    ): Slot => {
      const cells: Record<string, Cell> = {},
        recipe: Record<string, string> = {},
        listed = Object.keys(s.cells),
        stated = listed.some(Boolean),
        given = set?.a.source;
      if (single(given) && stated)
        throw Error(`状態のある属性は状態ごとに書く ${idOf(at, path)}`);
      if (given !== undefined && !single(given))
        for (const k of Object.keys(given))
          if (!stated || !listed.includes(k))
            throw Error(
              `属性にない状態 ${idOf(at, path, k)}（${from.owner}.${from.variant} の ${fromPath} の状態：${listed.filter(Boolean).join("・") || "なし"}）`,
            );
      for (const state of listed) {
        const value =
          given === undefined
            ? undefined
            : single(given)
              ? given
              : (given as Record<string, Given>)[state];
        const follow = must(s.cells[state]).follow;
        cells[state] =
          value === undefined
            ? {
                alias: idOf(from, fromPath, state),
                ...(follow ? { follow } : {}),
              }
            : read(at, path, state, value, (p, t) => {
                later.push(() => {
                  if (!slots.get(p)?.cells[t])
                    throw Error(`継承先不足 ${idOf(at, path, state)}`);
                });
                return true;
              });
        // 複数の Variant に書いた初期値は、自身の属性と同じく、先頭の Variant が持つ。
        if (value !== undefined && set && set.head !== variant) {
          const cell = must(cells[state]);
          cells[state] = {
            alias: idOf({ ...at, variant: set.head }, path, state),
            ...(cell.follow ? { follow: cell.follow } : {}),
          };
        }
        recipe[state] =
          value === undefined
            ? must(s.recipe[state])
            : typeof value === "string"
              ? value
              : value.value;
      }
      // 継承元が何を上書きしたかは、継承元だけの事実なので写さない。
      const { over: _, initial: _initial, ...rest } = s;
      return {
        ...rest,
        path,
        cells,
        recipe,
        origin,
        from: idOf(from, fromPath),
      };
    };
    const inherits = (d.inherits ?? []).filter((i) => i.variant === variant);
    const follow = (links: readonly Inheritance[]) => {
      for (const i of links) {
        const p = byOwner.get(i.from);
        if (!p) throw Error(`継承元なし ${owner} → ${i.from}`);
        // 継承元は汎用の CMP（Components）。PAT・UI・SCR へ依存せず、汎用の CMP は Custom を継承しない。派生先から Base への向きだけを許す。
        if (
          i.from === owner
            ? variant === "Base" || i.fromVariant === variant
            : p.kind !== "Components" ||
              (!custom.has(owner) && custom.has(i.from))
        )
          throw Error(`継承の向きが不正 ${ref} → ${i.from}.${i.fromVariant}`);
        if (!p.variants?.includes(i.fromVariant))
          throw Error(
            "継承元の Variant がない " +
              ref +
              " → " +
              i.from +
              "." +
              i.fromVariant,
          );
        const from = visit(`${i.from}.${i.fromVariant}`, "継承元なし"),
          parts = i.parts && spread(i.parts, from),
          used = new Set<string>(),
          origin: Origin = i.from === owner ? "variant" : "inherit";
        const link = `${i.from}.${i.fromVariant}`,
          same = bases.findIndex((b) => b.of === link);
        if (same < 0) bases.push({ of: link, ...(parts ? { parts } : {}) });
        else if (must(bases[same]).parts && parts)
          bases[same] = {
            of: link,
            parts: [...must(must(bases[same]).parts), ...parts],
          };
        for (const [path, s] of from.slots) {
          if (!covers(parts, path)) continue;
          for (const k of parts ?? [])
            if (path === k || path.startsWith(`${k}.`)) used.add(k);
          if (own.has(path)) {
            meet(s, path, from);
            continue;
          }
          put(take(s, path, from, path, origin, givenAt(path)));
        }
        for (const [part, of] of from.uses)
          if (
            covers(parts, part) ||
            parts?.some((k) => k.startsWith(`${part}.`))
          ) {
            uses.set(part, of);
            // 部位の一部だけを受け継いだときは、残りを公開しない。
            const off = [
              ...(from.omits.get(part) ?? []),
              ...[...from.slots.keys()]
                .filter((k) => k.startsWith(`${part}.`) && !covers(parts, k))
                .map((k) => k.slice(part.length + 1)),
            ];
            if (off.length) omits.set(part, off);
          }
        for (const k of parts ?? [])
          if (!used.has(k))
            throw Error(
              "継承する属性がない " +
                owner +
                " → " +
                i.from +
                ":" +
                i.fromVariant +
                ":" +
                k,
            );
      }
    };
    for (const i of inherits)
      if (!i.reason)
        warn(
          "reason",
          owner,
          "styles の extends",
          `${i.from}.${i.fromVariant}`,
          "継承する理由",
          variant,
        );
    follow(inherits);
    const wholes = mine(d.uses).filter((u) => !u.part);
    if (wholes.length > 1) throw Error(`名前のない根の配置は一つ ${ref}`);
    if (mine(d.uses).filter((u) => u.root).length > 1)
      throw Error(`大きさを引き受ける部位が複数ある ${ref}`);
    for (const u of mine(d.uses)) {
      const [to] = u.of.split(".") as [string],
        child = byOwner.get(to),
        head = headOf(u);
      // 構成部品は CMP。汎用の CMP は Custom を使わず、PAT から PAT への利用も認めない（UI・SCR は定義に現れない）。
      if (
        child?.kind !== "Components" ||
        to === owner ||
        (!custom.has(owner) && d.kind === "Components" && custom.has(to))
      )
        throw Error(`利用の向きが不正 ${ref}:${u.part} → ${u.of}`);
      // 派生元から受け継いだ構成部位は、置き直さずに、属性の初期値だけを書く。
      if (u.part) {
        // 自身の別の Variant から受け継いだ部位は、その値を初めから持っている。
        if (
          uses.get(u.part) === u.of &&
          inherits.some(
            (i) =>
              i.from === owner &&
              nodes.get(`${owner}.${i.fromVariant}`)?.uses.get(u.part) === u.of,
          )
        )
          continue;
        if (uses.has(u.part)) throw Error(`重複する経路 ${idOf(at, u.part)}`);
        uses.set(u.part, u.of);
      }
      // 描かない経路は展開しない。書いた経路がすべて利用先にあり、理由があることを確かめる。
      const whole = visit(u.of, "利用先なし");
      const hidden = [
        ...(u.omit ?? []).flatMap((o) => {
          if (!o.parts.length)
            throw Error(`省く部位の指定が空 ${ref}:${u.part}`);
          if (!o.reason)
            warn(
              "reason",
              owner,
              `composition の ${u.part || "根"} の omit`,
              o.parts.join("・"),
              "描かない理由",
              variant,
            );
          return spread(o.parts, whole);
        }),
      ];
      if (new Set(hidden).size !== hidden.length)
        throw Error(`重複する省略 ${ref}:${u.part}`);
      // 配置が値を決める経路は、この部品と、この部品を使う側の公開から外す。
      if (u.assigned?.length) {
        const place = u.part || "根",
          inner = (k: string) => (u.part ? `${u.part}.${k}` : k);
        for (const k of u.assigned) {
          const cut = k.lastIndexOf("."),
            state = whole.slots.get(k) ? "" : k.slice(cut + 1),
            path = state ? k.slice(0, cut) : k,
            to = whole.slots.get(path);
          if (!to || (state && !to.cells[state]))
            throw Error(
              !k || [...whole.slots.keys()].some((p) => p.startsWith(`${k}.`))
                ? `配置の appearance は、代入する属性まで書く ${ref}（配置 ${place} の ${k || "全体"} は、どの属性へ渡すかが定義から決まらない）`
                : `置いた部品の公開属性がない ${ref}（配置 ${place} の appearance の ${k}。${u.of} にない）`,
            );
          if (covers(hidden, k))
            throw Error(
              `描かない部位へ代入している ${ref}（配置 ${place} の appearance の ${k} と omit）`,
            );
          const a =
              givens.get(inner(path))?.a ??
              (u.part || slots.get(path)?.over ? undefined : written.get(path)),
            source = a?.source;
          if (
            a &&
            (!state || single(source as Given) || state in (source as object))
          )
            throw Error(
              `初期値と配置の代入が重なる ${idOf(at, inner(path), state)}（配置 ${place} の appearance が値を決めるため、styles の初期値は使われない。どちらか一方に書く）`,
            );
          if (!u.part && slots.has(path))
            throw Error(
              `根に置いた部品と属性が重なる ${idOf(at, path)}（受け継いだ ${slots.get(path)?.over ?? slots.get(path)?.from} と、根の配置の appearance の代入）。受け継ぐ部位は、extends の parts で絞る`,
            );
          // 大きさを引き受ける部位へ代入した寸法は、部品自身の経路からも指定させない。
          if (u.root && slots.has(path)) {
            if (written.has(path))
              throw Error(
                `初期値と配置の代入が重なる ${idOf(at, path)}（大きさを引き受ける配置 ${place} の appearance）`,
              );
            slots.delete(path);
          }
        }
        assigned.set(u.part, u.assigned);
        hidden.push(...u.assigned);
      }
      // 根を共有する部位では、その部位から受け継いだ属性を自身の経路だけで公開し、部位の側には重ねない。
      if (u.root)
        for (const [path, s] of whole.slots) {
          const mine = slots.get(path);
          if (!mine) continue;
          if (reaches(mine, idOf(whole, path))) hidden.push(path);
          // 宣言が同じ属性が別の経路で届くと、同じ要素に二度効くか、片方が黙って消える。
          else if (declares(mine.by, s.by))
            throw Error(
              `根を共有する部位と同じ属性を、別の相手から受け継いでいる ${idOf(at, path)}（部位 ${u.part}・${mine.from}）。継承元を ${u.of} にする`,
            );
        }
      for (const k of spread(
        (u.omit ?? []).flatMap((o) => o.parts),
        whole,
      ))
        if (![...whole.slots.keys()].some((p) => covers([k], p)))
          throw Error(
            "省く部位が利用先にない " +
              ref +
              ":" +
              u.part +
              " → " +
              u.of +
              "." +
              k,
          );
      if (!u.part) {
        // 置いた部品の部位と属性を、自身の経路へ開く。自身の属性・ほかの配置と同じ経路は、どちらを使うかを決めずに知らせる。
        if (u.root)
          throw Error(`名前のない根の配置には root を書けない ${ref}`);
        for (const [part, of] of whole.uses) {
          if (hidden.includes(part)) continue;
          if (uses.has(part))
            throw Error(
              `根に置いた部品と配置の名前が重なる ${idOf(at, part)}（配置 ${uses.get(part)}・${u.of} の ${part}）`,
            );
          uses.set(part, of);
          // 部位の中の一部だけを省くときは、その部位から見た経路で残す。
          const off = [
            ...(whole.omits.get(part) ?? []),
            ...hidden
              .filter((k) => k.startsWith(`${part}.`))
              .map((k) => k.slice(part.length + 1)),
          ];
          if (off.length) omits.set(part, off);
        }
        for (const [path, all] of whole.slots) {
          const s = without(all, hidden);
          if (!s) continue;
          const a = written.get(path);
          // 根に置いた部品の属性と同じ経路に書いた値は、その属性の初期値になる。
          if (a && !slots.get(path)?.over) {
            if (a.role || a.side || a.kinds || a.graphic)
              throw Error(
                `用途は、属性を持つ部品が決める ${idOf(at, path)}（根に置いた ${u.of} の属性。別の属性なら、部位の名前を変える）`,
              );
            slots.delete(path);
            given.add(path);
            met.add(path);
            put(take(s, path, whole, path, "use", { a, head: headOf(a) }));
            continue;
          }
          if (slots.has(path))
            throw Error(
              `根に置いた部品と属性が重なる ${idOf(at, path)}（受け継いだ ${slots.get(path)?.over ?? slots.get(path)?.from} と、根に置いた ${u.of} の ${path}）。受け継ぐ部位は、extends の parts で絞る`,
            );
          put(take(s, path, whole, path, "use", givenAt(path)));
        }
        continue;
      }
      if (hidden.length) omits.set(u.part, hidden);
      const from =
        variant !== head
          ? visit(`${owner}.${head}`, "利用先なし")
          : visit(u.of, "利用先なし");
      for (const [p, all] of variant !== head
        ? [...from.slots].filter(
            ([p]) => within(from, p) && p.startsWith(`${u.part}.`),
          )
        : from.slots) {
        const inner = variant !== head ? p.slice(u.part.length + 1) : p,
          path = `${u.part}.${inner}`;
        // 先頭の Variant だけに書いた初期値は、ほかの Variant へ渡さず、置いた部品の標準へ戻す。
        const plain =
          variant !== head &&
          !givens.has(path) &&
          initials.get(`${owner}.${head}`)?.has(path)
            ? whole.slots.get(inner)
            : undefined;
        if (plain) {
          put(take(plain, path, whole, inner, "use", undefined));
          continue;
        }
        const s = variant !== head ? all : without(all, hidden);
        if (!s || covers(hidden, inner)) continue;
        put(
          take(
            s,
            path,
            from,
            p,
            variant !== head ? "variant" : "use",
            givenAt(path),
          ),
        );
      }
    }
    for (const path of givens.keys())
      if (!met.has(path)) {
        const part = must(path.split(".")[0]),
          of = uses.get(part),
          inner = path.slice(part.length + 1);
        throw Error(
          of
            ? `置いた部品の公開属性がない ${idOf(at, path)}（配置 ${part} の ${of} に ${inner} がない${covers(omits.get(part) ?? [], inner) ? "。omit で省いている" : ""}）`
            : `置いた部品も受け継いだ部位もない ${idOf(at, path)}（${part} という配置がない）`,
        );
      }
    for (const [path, one] of slots)
      if (written.has(path)) lacking(path, Object.keys(one.cells));
    for (const check of later) check();
    initials.set(ref, new Set([...givens.keys(), ...given]));
    // 自身の固定寸法（根の部位の Width・Height）を持つ部品の標準は Fixed。方式を変えたときだけ、その寸法が外れる。
    for (const side of ["Width", "Height"] as const) {
      const own = slots.get(`${rootPart}.${side}`),
        mode = slots.get(`${rootPart}.${side}Mode`);
      if (
        !own ||
        own.origin === "use" ||
        !mode ||
        // 寸法と方式を同じ場所が宣言した標準は、方式がすでに寸法の使い方を決めている。
        declares(own.by, mode.by) ||
        must(mode.cells[""]).source !== undefined ||
        written.has(mode.path) ||
        // 寸法と方式を同じ相手から受け取ったときは、相手が決めた組のまま使う。
        mode.from === `${own.from}Mode`
      )
        continue;
      const head = own.origin === "own";
      slots.set(mode.path, {
        ...mode,
        origin: head ? "own" : "variant",
        from: head ? mode.from : `${own.from}Mode`,
        recipe: { "": "Value.Fixed" },
        cells: {
          "": head
            ? { source: "Value.Fixed", alias: "" }
            : { alias: `${own.from}Mode` },
        },
      });
    }
    // 同じ場所で追従先だけを変えた Token は、継承元ではなくこの場所の追従先を参照する。
    for (const [path, s] of slots) {
      const next: Record<string, Cell> = { ...s.cells };
      let changed = false;
      for (const [state, c] of Object.entries(s.cells)) {
        if (c.source !== undefined || !c.follow) continue;
        const to = target(slots, path, state, c.follow);
        if (to && settled(slots, to[0], to[1])) {
          next[state] = { ...c, alias: idOf(at, to[0], to[1]) };
          changed = true;
        }
      }
      if (changed) slots.set(path, { ...s, cells: next });
    }
    const node: Node = {
      ...at,
      slots,
      uses,
      ...((r) => (r ? { root: r.part } : {}))(mine(d.uses).find((u) => u.root)),
      ...(wholes[0] ? { whole: wholes[0].of } : {}),
      omits,
      assigned,
      bases,
      ...surfaces(
        d,
        variant,
        slots,
        [...bases, ...wholes.map((u) => ({ of: u.of, parts: undefined }))].map(
          (b) => ({ ...must(nodes.get(b.of)), parts: b.parts }),
        ),
        (names) => {
          let node: Pick<Node, "uses"> & Partial<Node> = { uses };
          for (const name of names) {
            const of = node.uses.get(name);
            if (of === undefined) return undefined;
            node = must(nodes.get(of));
          }
          return node.unders;
        },
        roles,
      ),
    };
    for (const r of d.layout ?? [])
      if (
        r.at &&
        (!r.variant || [r.variant].flat().includes(variant)) &&
        ![...slots.keys()].some((p) => p.startsWith(`${r.at}.`))
      )
        throw Error(`領域の部位がない ${ref}:${r.at}`);
    stack.pop();
    nodes.set(ref, node);
    return node;
  }
  for (const d of definitions)
    for (const v of d.variants ?? []) {
      const ref = `${d.owner}.${v}`;
      // 誤りは、それを書いた所有者（たどっている経路の最後）と、そこまでの経路とともに知らせる。
      try {
        visit(ref, "定義にない Variant");
      } catch (e) {
        throw new Misfit(
          `${(e as Error).message}（${stack.join(" → ") || ref}）`,
          must((stack.at(-1) ?? ref).split(".")[0]),
          { cause: e },
        );
      }
    }
  for (const d of definitions)
    for (const part of absent.get(d) ?? [])
      if (
        !must(d.variants).some((v) =>
          must(nodes.get(`${d.owner}.${v}`)).slots.has(`${part}.Fill`),
        )
      )
        throw Error(`評価の宣言の部位がない ${d.owner} ${part}`);
  /** 初期値を除いた、部品が自身で定義する属性。 */
  const defined = definitions.map((d) => {
    const attributes = d.attributes.flatMap((a) => {
      const path = `${a.part}.${a.property}`,
        list = a.variant ? [a.variant].flat() : ["Primary"],
        kept = list.filter((v) => !initials.get(`${d.owner}.${v}`)?.has(path));
      return kept.length === list.length
        ? [a]
        : kept.length
          ? [{ ...a, variant: kept }]
          : [];
    });
    return attributes.length === d.attributes.length &&
      attributes.every((a, i) => a === d.attributes[i])
      ? d
      : { ...d, attributes };
  });
  for (const d of defined)
    for (const a of d.attributes) {
      const list = a.variant ? [a.variant].flat() : ["Primary"];
      declared.push({
        owner: d.owner,
        path: `${a.part}.${a.property}`,
        property: a.property,
        list,
        states: Object.keys(
          must(
            nodes
              .get(`${d.owner}.${must(list[0])}`)
              ?.slots.get(`${a.part}.${a.property}`),
          ).cells,
        ),
        ...(a.kinds ? { kinds: true } : {}),
        ...purposeOf(
          must(
            nodes
              .get(`${d.owner}.${must(list[0])}`)
              ?.slots.get(`${a.part}.${a.property}`),
          ),
        ),
      });
    }
  return { nodes, declared, definitions: defined, custom };
}
type Surfaces = Pick<Node, "grounds" | "unders" | "placed">;
const selectedOf = (state: string, base: string) =>
  state === base || state.startsWith(base);
/** 下地の宣言を、一つの Variant について確かめて表にする。継承元の宣言は、受け継いだ前景にだけ、自身の宣言がなければ効く。 */
function surfaces(
  d: Definition,
  variant: string,
  slots: ReadonlyMap<string, Slot>,
  bases: readonly (Surfaces & { parts: readonly string[] | undefined })[],
  inner: (names: readonly string[]) => Node["unders"] | undefined,
  roles: Roles,
): Surfaces {
  const grounds = new Map<string, Ground>(),
    unders = new Map<string, string>(),
    placed: Surfaces["placed"][number][] = [],
    where = `${d.owner}.${variant}`,
    all = d.variants ?? [];
  for (const c of d.contrast ?? []) {
    const allowed = contrastFields.find((f) => must(f[0]) in c),
      wrong = Object.keys(c).filter(
        (k) => k !== "variant" && !allowed?.includes(k),
      );
    if (!allowed || wrong.length)
      throw Error(`評価の宣言の書き方が不正 ${where} ${JSON.stringify(c)}`);
    if ("role" in c && !(c.name && c.back))
      throw Error(
        `評価の宣言の書き方が不正 ${where} ${JSON.stringify(c)}：name と back が必要`,
      );
    if ("role" in c && !measures.includes(c.kind))
      throw Error(`評価の種別が不正 ${where} ${c.name} → ${c.kind}`);
  }
  const colored = (part: string) => slots.get(`${part}.Fill`)?.type === "fill";
  const need = (part: string, of: string) => {
    if (!colored(part))
      throw Error(`評価の宣言の参照先がない ${where} ${of} → ${part}`);
  };
  for (const c of d.contrast ?? []) {
    const only = c.variant ? [c.variant].flat() : undefined,
      subject =
        "front" in c ? [c.front].flat() : "face" in c ? [c.face] : [c.back];
    for (const v of only ?? [])
      if (!all.includes(v))
        throw Error(
          "評価の宣言の Variant がない " +
            d.owner +
            "." +
            v +
            " " +
            subject.join("・"),
        );
    if (only && !only.includes(variant)) continue;
    for (const part of subject) {
      if (!colored(part)) {
        if (only) need(part, "contrast");
        missing(d, part);
        continue;
      }
      if ("face" in c) {
        need(c.under, part);
        if (unders.has(part)) throw Error(`評価の宣言の重複 ${where} ${part}`);
        unders.set(part, c.under);
      } else if ("role" in c)
        placed.push({
          role: c.role.startsWith("Base.")
            ? colorRole(where, c.role, roles)
            : wrongRole(where, c.role),
          back: part,
          name: c.name,
          kind: c.kind,
        });
      else {
        if (grounds.has(part)) throw Error(`評価の宣言の重複 ${where} ${part}`);
        if ("outside" in c) {
          for (const k of ["back", "without"])
            if (k in c)
              throw Error(`評価の宣言が矛盾 ${where} ${part}：${k} と outside`);
          if (typeof c.outside !== "string")
            throw Error(`評価の宣言の書き方が不正 ${where} ${part}：outside`);
          if (!c.outside)
            warn(
              "reason",
              d.owner,
              "contrast の outside",
              part,
              "部品の面の外に出る理由（評価は範囲外のまま）",
              variant,
            );
          grounds.set(part, { outside: c.outside });
          continue;
        }
        const back = [c.back].flat();
        for (const b of back) {
          need(b, part);
          if (b === part)
            throw Error(`評価の宣言の循環 ${where} ${part} → ${part}`);
        }
        if (!back.length || new Set(back).size !== back.length)
          throw Error(`載る面の書き方が不正 ${where} ${part}`);
        grounds.set(part, {
          back,
          ...(c.without ? { without: c.without } : {}),
        });
      }
    }
  }
  for (const b of bases) {
    // 一部の属性だけを受け継ぐときは、宣言の両端をともに受け継いだものだけが効く。
    const taken = (part: string) =>
      colored(part) && covers(b.parts, `${part}.Fill`);
    for (const [part, g] of b.grounds)
      if (
        !grounds.has(part) &&
        taken(part) &&
        ("outside" in g || g.back.every(taken))
      )
        grounds.set(part, g);
    for (const [part, under] of b.unders)
      if (!unders.has(part) && taken(part) && taken(under))
        unders.set(part, under);
    for (const c of b.placed)
      if (
        taken(c.back) &&
        !placed.some(
          (x) => x.role === c.role && x.back === c.back && x.kind === c.kind,
        )
      )
        placed.push(c);
  }
  /** 面の下にある面。評価と同じ順に、外側の部品の宣言から探す。 */
  const below = (face: string): string | undefined => {
    const names = face.split(".");
    for (let i = 0; i < names.length; i++) {
      const own = (i ? inner(names.slice(0, i)) : unders)?.get(
        names.slice(i).join("."),
      );
      if (own) return [...names.slice(0, i), own].join(".");
    }
    return undefined;
  };
  // 現れない状態は、載る面か、その下の面が持つものだけを書ける。下の面は、すべての宣言を読んだ後に決まる。
  for (const c of d.contrast ?? []) {
    if (!("front" in c) || !("back" in c) || !c.without) continue;
    if (c.variant && ![c.variant].flat().includes(variant)) continue;
    for (const back of [c.back].flat()) {
      const under = below(back),
        states = [back, ...(under ? [under] : [])].flatMap((x) =>
          Object.keys(slots.get(`${x}.Fill`)?.cells ?? {}),
        );
      for (const part of [c.front].flat())
        if (
          colored(part) &&
          !states.some((s) => selectedOf(s, must(c.without)))
        )
          throw Error(
            `評価の宣言の状態が面にない ${where} ${part} → ${back}.${c.without}`,
          );
    }
  }
  // 下の面どうし、前景と面どうしが、互いを指して一回りしないこと。
  for (const next of [
    (at: string): readonly string[] => [unders.get(at) ?? []].flat(),
    (at: string): readonly string[] => {
      const g = grounds.get(at);
      return g && "back" in g ? g.back : [];
    },
  ]) {
    const follow = (seen: readonly string[]): void => {
      for (const at of next(must(seen.at(-1)))) {
        if (seen.includes(at))
          throw Error(`評価の宣言の循環 ${where} ${[...seen, at].join(" → ")}`);
        follow([...seen, at]);
      }
    };
    for (const start of slots.keys())
      follow([start.slice(0, start.lastIndexOf("."))]);
  }
  return { grounds, unders, placed };
}
const contrastFields: readonly (readonly string[])[] = [
  ["front", "back", "without", "outside"],
  ["face", "under"],
  ["role", "back", "name", "kind"],
];
const colorRole = (where: string, role: string, roles: Roles): string => {
  const id = `Semantic.${role}`;
  if (roles[id.slice(prefix.length)]?.type !== "color")
    throw Error(`評価の宣言の役割が色ではないか、登録がない ${where} ${role}`);
  return id;
};
const wrongRole = (where: string, role: string): never => {
  throw Error(`評価の宣言の役割は Base. から書く ${where} ${role}`);
};
/** Variant を絞らない宣言は、一部の Variant だけが持つ部位も受ける。どの Variant も持たない部位は、すべてを展開した後に知らせる。 */
const absent = new WeakMap<Definition, Set<string>>();
const missing = (d: Definition, part: string) => {
  absent.set(d, (absent.get(d) ?? new Set()).add(part));
};
/** 追従先の場所。 */
export function target(
  slots: ReadonlyMap<string, Slot>,
  path: string,
  state: string,
  follow: Follow,
): readonly [string, string] | undefined {
  if ("state" in follow)
    return slots.get(path)?.cells[follow.state]
      ? [path, follow.state]
      : undefined;
  const to = path.slice(0, path.lastIndexOf(".") + 1) + follow.property;
  return slots.get(to)?.cells[state] ? [to, state] : undefined;
}
/** その場所で値が決められているか（追従の連なりを含む）。 */
function settled(
  slots: ReadonlyMap<string, Slot>,
  path: string,
  state: string,
): boolean {
  const c = slots.get(path)?.cells[state];
  if (!c) return false;
  if (c.source !== undefined)
    return (
      !/^[@~]/.test(c.source) ||
      (() => {
        const to = c.follow && target(slots, path, state, c.follow);
        return !!to && settled(slots, to[0], to[1]);
      })()
    );
  const to = c.follow && target(slots, path, state, c.follow);
  return !!to && settled(slots, to[0], to[1]);
}
/** 論理 ID（状態を除く）の属性。 */
export const slotAt = (s: Pick<Structure, "nodes">, id: string): Slot => {
  const [, , owner, variant, ...path] = id.split(".");
  return must(s.nodes.get(`${owner}.${variant}`)?.slots.get(path.join(".")));
};
/** 論理 ID を所有者・Variant・属性・状態へ分ける。 */
export function locate(
  s: Structure,
  id: string,
): { node: Node; slot: Slot; state: string } | undefined {
  const p = id.split(".");
  if (p[0] !== "Semantic" || p.length < 6) return;
  const node = s.nodes.get(`${p[2]}.${p[3]}`);
  if (!node || node.kind !== p[1]) return;
  const whole = p.slice(4).join("."),
    plain = node.slots.get(whole);
  if (plain)
    return plain.cells[""] ? { node, slot: plain, state: "" } : undefined;
  const slot = node.slots.get(p.slice(4, -1).join(".")),
    state = must(p.at(-1));
  return slot?.cells[state] ? { node, slot, state } : undefined;
}
/** 値を自身で持つ場所の一件。alias は値を持つ最も近い参照先、from は論理上の直接の参照元（状態を除く）。input は構成部位の利用先の属性（部品.Variant.部位.属性）。
 *  出力先は、この一覧へ自身の描き方を足す。 */
export type Origin = "own" | "variant" | "inherit" | "use";
export type Held = {
  key: string;
  owner: string;
  variant: string;
  part: string;
  property: Property;
  state: string;
  alias: string;
  recipe: string;
  /** 条件が一致したときに置き換える指定。 */
  when?: Cell["when"];
  type: TokenType;
  role?: Role;
  side?: Side;
  origin: Origin;
  from?: string;
  input?: string;
  inherited?: string;
  by: Declared;
};
/** 値を自身で持つ場所を選ぶ。
 *  持つかどうかは、属性と状態ごとに、値の決まり方だけで決まる。定義かテーマが値・式・参照先を決めた場所と、そこに追従する場所だけが持ち、継承・利用のまま参照するだけの場所は、参照先と同じ値として論理 ID だけを持つ。
 *  near は、その論理 ID と同じ値を持つ最も近い場所。直接の参照（cells の alias・from）は変えない。 */
export function project(
  s: Structure,
  overridden: ReadonlySet<string> = new Set(),
): { entries: Held[]; near: (id: string) => string } {
  const chosen = new Map<string, boolean>();
  const nodeOf = (id: string) => {
    const p = id.split(".");
    return must(s.nodes.get(`${p[2]}.${p[3]}`));
  };
  const holds = (id: string): boolean => {
    const seen = chosen.get(id);
    if (seen !== undefined) return seen;
    chosen.set(id, false);
    const at = locate(s, id);
    if (!at) return true;
    const { node, slot, state } = at,
      c = must(slot.cells[state]);
    let yes =
      c.source !== undefined ||
      overridden.has(id) ||
      (!!c.alias && nodeOf(c.alias) === node);
    // 追従先がこの場所で変わるときは、自身の値も持つ。
    if (!yes && c.follow) {
      const to = target(node.slots, slot.path, state, c.follow);
      yes =
        !!to &&
        (overridden.has(idOf(node, to[0], to[1])) ||
          holds(idOf(node, to[0], to[1])));
    }
    chosen.set(id, yes);
    return yes;
  };
  const near = (id: string): string => {
    for (let at = id; ; ) {
      if (
        !at.startsWith("Semantic.") ||
        at.startsWith("Semantic.Base.") ||
        holds(at)
      )
        return at;
      const f = must(locate(s, at));
      at = must(f.slot.cells[f.state]).alias;
    }
  };
  const entries: Held[] = [];
  for (const d of s.definitions)
    for (const v of d.variants ?? []) {
      const node = must(s.nodes.get(`${d.owner}.${v}`));
      for (const slot of node.slots.values())
        for (const [state, c] of Object.entries(slot.cells)) {
          const key = idOf(node, slot.path, state);
          if (!holds(key)) continue;
          const at = slot.path.lastIndexOf("."),
            nested = slot.origin === "use" || within(node, slot.path);
          entries.push({
            key,
            owner: d.owner,
            variant: v,
            part: slot.path.slice(0, at),
            property: slot.property,
            state,
            alias: c.alias ? near(c.alias) : "",
            recipe: c.source ?? must(slot.recipe[state]),
            ...(c.when ? { when: c.when } : {}),
            type: slot.type,
            ...(slot.role ? { role: slot.role } : {}),
            ...(slot.side ? { side: slot.side } : {}),
            origin: slot.origin,
            by: slot.by,
            ...(slot.from ? { from: slot.from } : {}),
            ...(nested ? { input: inputOf(node, slot.path) } : {}),
            ...((slot.over ??
            (slot.origin === "inherit" ? slot.from : undefined))
              ? {
                  inherited:
                    (slot.over ?? slot.from) +
                    (state && !slot.over ? `.${state}` : ""),
                }
              : {}),
          });
        }
    }
  return { entries, near };
}
/** 構成部位の中の属性か。 */
export const within = (node: Node, path: string) =>
  node.uses.has(path.slice(0, path.indexOf("."))) && path.split(".").length > 2;
/** 構成部位の属性が渡る先（部品.Variant.部位.属性）。 */
function inputOf(node: Node, path: string) {
  const at = path.indexOf(".");
  // 名前のない根に置いた部品の属性は、同じ経路のまま渡る。
  if (node.whole && !within(node, path)) return `${node.whole}.${path}`;
  return `${node.uses.get(path.slice(0, at))}.${path.slice(at + 1)}`;
}
