/**
 * CMP・UDC・UI・SCR に共通の構成の契約。
 *
 * @responsibility 部品をどこに置き、何を渡し、どの条件で見せ、どの操作を外へ伝えるかを、描画の技術に依存しないデータとして表す。React・DOM・CSS・ブラウザーの処理は持たない。
 * @trace ARCH-000003
 */
import type { Asking } from "./asking.ts";
import type { MessageSpec } from "./messages.ts";
import type {
  Contract,
  InputSpec,
  Inputs,
  Pact,
  TypeName,
  Types,
} from "./shape.ts";
import type { Str } from "./strings.ts";

export { isStr, type Str, str } from "./strings.ts";
/** 値の接続。先頭の名前は、公開入力・状態・算出値・処理・表示条件・繰り返しの項目・差し込み先が渡す値のどれか。 */
export type Bind = { $: "bind"; path: string };
/** 操作を外へ伝える接続。args を省くと、起きた操作の値をそのまま渡す。 */
export type Event = { $: "event"; path: string; args?: readonly Value[] };
/** 置いた部品の公開の処理を、直に呼ぶ接続。path は「配置の名前.処理」。渡す値は、すべて args に書く。置かれていなければ何もしない。 */
export type Call = { $: "call"; path: string; args?: readonly Value[] };
/** 起きた操作で行うこと。 */
export type Act = Event | Call;
/** 起きた操作が渡す値。at は何番目の値か。event の args の中だけで使う。 */
export type Raised = { $: "raised"; at: number };
/** 続けて行う操作。 */
export type Sequence = { $: "sequence"; events: readonly Act[] };
export type Choose = { $: "choose"; when: Test; to: Value; other: Value };
export type Concat = { $: "concat"; of: readonly Value[] };
/** 並びの各項目から作る値。 */
export type Repeat = { $: "repeat"; each: Each; item: Value };
/** この部品自身の属性。path は「部位.属性」。組み込みの要素の appearance と、置いた部品の appearance の中だけで使う。
 *  この属性の状態・テーマ・置いた側の指定をすべて含む、いまの値を指す。 */
export type Own = { $: "style"; path: string };
/** 値として渡す中身（一覧の節の「空のとき」など）。 */
export type Filled = { $: "nodes"; nodes: readonly Placed[] };
export type Test =
  | { $: "present"; of: Value }
  | { $: "equals"; of: Value; to: Value }
  | { $: "not"; of: Test }
  | { $: "all"; of: readonly Test[] }
  | { $: "any"; of: readonly Test[] }
  | { $: "given"; path: string }
  | Bind;
export type Marker =
  | Bind
  | Event
  | Call
  | Raised
  | Sequence
  | Choose
  | Concat
  | Repeat
  | Str
  | Own
  | Filled
  | Exclude<Test, Bind>;
export type Value =
  | string
  | number
  | boolean
  | null
  | undefined
  | Marker
  | readonly Value[]
  | { readonly [key: string]: Value };
/** 繰り返し。of の並びの各項目を as の名前で受け、key で並びの中の一つを決める。only を書くと、key がその値の項目だけを置く（ほかの並びの行に対応する一つを引く）。 */
export type Each = {
  of: Value;
  as: string;
  index?: string;
  key: Value;
  only?: Value;
};
export type Common = {
  /** 配置の ID。省くと部位の名前。同じ部位を二か所に置くときは、二つ目から必ず書く。 */
  id?: string;
  when?: Test;
  each?: Each;
  /** 名前と条件だけでは分からない意図。 */
  note?: string;
};
/** 部品・画面・UI を置く。of は「部品.Variant」か、画面・UI の ID。部品では normalize.ts が部位の表（uses）へ移すため、ここには残らない。part が空のものは、名前のない根の配置。
 *  slots は、差し込み先の名前ごとの中身。children は既定の差し込み先。 */
export type PartNode = Common & {
  part: string;
  of?: string;
  props?: Readonly<Record<string, Value>>;
  /** 状態を保ったまま Variant を切り替えるときの、その値。候補がすべて決まる値だけを書ける。UI・画面で使う。 */
  variant?: Value;
  /** 同じ中身とみなす範囲。値が変わると、部品の内部の状態を引き継がずに作り直す。 */
  identity?: Value;
  appearance?: Value;
  slots?: Readonly<Record<string, readonly Placed[]>>;
  children?: readonly Placed[];
  /** 部品の大きさ（幅・高さ）の公開入力を受ける所。根の要素が一つに決まらない構成の組み込みの描画か、部品の根として置いた部品で利用先の寸法の標準も引き継ぐときに書く。 */
  root?: true;
  /** 置いたときに、公開の処理 focus で焦点を移すか。条件は、置いたときに調べる。 */
  initialFocus?: true | Test;
  /** 置いたものが対応してもよい契約。 */
  supports?: Readonly<Record<string, Pact>>;
};
/** One は一行に収めて末尾を省く、OneEnd は末尾を残して先頭を省く、Keep は途中で折り返さない、Anywhere はどこでも折り返す、
 *  Natural は、どこでも折り返しつつ、行末のそろいと日本語の禁則を整える。Written は、値の中の改行をそのまま見せる。
 *  Source は、原文の一行を、空白とタブを詰めずに折り返さず見せる。SourceWrapped は、同じ原文を収まる幅で折り返す。どちらも、空の行も一行の高さを保つ。 */
export type Lines =
  | "One"
  | "OneEnd"
  | "Keep"
  | "Anywhere"
  | "Natural"
  | "Two"
  | "Written"
  | "Source"
  | "SourceWrapped";
/** 文字だけを置く。newline は改行。 */
export type TextNode = Common & ({ value: Value } | { newline: true });
/** 囲む繰り返しの中身を、その場所で、別の並びへもう一度使う。again は囲む繰り返しの項目の名前（as）、of は同じ型の項目の並び。
 *  入れ子の文書や木のように、項目が自身と同じ型の並びを持つときに使う。中の配置は、同じ名前と、項目のキーで見分けるため、キーは入れ子の全体で重ならない値にする。 */
export type AgainNode = Pick<Common, "when" | "note"> & {
  again: string;
  of: Value;
};
/** 条件や繰り返しを共有する、続きの配置。要素を作らない。 */
export type GroupNode = Common & { group: readonly Placed[] };
/** 差し込まれた中身を置く。slot は差し込む入力の名前、props は中身へ渡す値と、中身から受ける通知の行き先。型は、差し込む入力の宣言から決まる。
 *  中身の公開の処理は、置いた部品と同じく children.<id> か call で呼ぶ。 */
export type SlotNode = Pick<Common, "when" | "note"> & {
  slot: string;
  id: string;
  props?: Readonly<Record<string, Value>>;
};
export type Placed = PartNode | TextNode | AgainNode | GroupNode | SlotNode;
/** 計算・初期値の関数。値をまとめて受け取る。 */
export type Computed = Readonly<Record<string, (scope: never) => unknown>>;
/** 部品を置いた場所ごとに持つ状態。initial は初期値を求める関数、resets は、替わったときに初期値へ戻す値（「値.項目」とも書ける）。 */
export type StateSpec = InputSpec & {
  initial?: Computed[string];
  resets?: readonly string[];
  /** 覚える名前を受け取る入力。渡した間は、部品を置き直しても値を続ける。 */
  remember?: string;
};
/** 処理。run は、値・更新関数・通知・ほかの処理をまとめて一つ目の引数で受け取る。public のものだけを、置いた側から呼べる。 */
export type Run = (scope: never, ...args: never[]) => unknown;
export type MethodSpec = Contract & {
  public?: true;
  run: Run;
};
/** 処理だけが受け取る、決まった名前。children は置いた部品の公開の処理、supporters は契約に対応する配置の一覧、afterUpdate は表示が確定した後に行う処理の予約。 */
export const reserved = ["children", "supporters", "afterUpdate"] as const;
/** 置いた場所の条件と、受け取る値の型。 */
export const placeConditions = {
  Narrow: "boolean",
  Field: "boolean",
  Layer: "boolean",
  ModalBlocked: "boolean",
  Pressable: "boolean",
  Locale: "text",
  Brand: "BrandAsset",
} as const;
export type Condition = keyof typeof placeConditions;
/** 描画が渡す値の型。どの定義も、宣言せずに使える。 */
export const suppliedTypes = {
  BrandAsset: { name: "text", logo: "text", image: "text" },
} as const;
/** 構成を持つ定義に共通の項目。definition.ts の5概念を、検査と生成が使う形へ直したもの（normalize.ts）。 */
export type Composed = {
  types?: Types;
  /** 公開入力と、外へ伝える通知（type が event のもの）。 */
  inputs?: Inputs;
  states?: Readonly<Record<string, StateSpec>>;
  /** 値の名前 → 置いた場所の条件。 */
  conditions?: Readonly<Record<string, Condition>>;
  /** 関数で求める算出値。 */
  computed?: Computed;
  /** 算出値のうち、型を書いたもの。ほかの算出値と処理からも読める。 */
  typed?: Readonly<Record<string, TypeName>>;
  /** 宣言式（条件・比較・組み合わせ）だけで求める算出値。 */
  values?: Readonly<Record<string, Value>>;
  methods?: Readonly<Record<string, MethodSpec>>;
  /** UI と画面が書いた、確認と通知。型と構成への展開は messages.ts が行う。 */
  messages?: Readonly<Record<string, MessageSpec & { composition: Placed }>>;
  /** この定義の契約（interfaces）。配置の対応の漏れと、契約ごとの一覧に使う。 */
  pacts?: Readonly<Record<string, Pact>>;
  /** 確認と、離れる前の確認の宣言。実行時の共通の処理へつなぐ。 */
  asking?: Asking;
  composition: Placed;
};
/** 状態の更新関数の名前。 */
export const setterOf = (state: string): string =>
  `set${state.slice(0, 1).toUpperCase()}${state.slice(1)}`;
const asValue = (x: string | Value): Value =>
  typeof x === "string" ? bind(x) : x;
/** 値の接続。 */
export const bind = (path: string): Bind => ({ $: "bind", path });
export const event = (path: string, ...args: readonly Value[]): Event => ({
  $: "event",
  path,
  ...(args.length ? { args } : {}),
});
/** 置いた部品の公開の処理を呼ぶ。path は「配置の名前.処理」。 */
export const call = (path: string, ...args: readonly Value[]): Call => ({
  $: "call",
  path,
  ...(args.length ? { args } : {}),
});
/** 起きた操作が渡す、at 番目の値。 */
export const raised = (at = 0): Raised => ({ $: "raised", at });
export const sequence = (...events: readonly Act[]): Sequence => ({
  $: "sequence",
  events,
});
/** 値があるか（空の文字・空の中身は、ないものとして扱う）。文字列は接続の名前。 */
export const present = (of: string | Value): Test => ({
  $: "present",
  of: asValue(of),
});
/** 一つ目の文字列は接続の名前、二つ目は比べる値。 */
export const equals = (of: string | Value, to: Value): Test => ({
  $: "equals",
  of: asValue(of),
  to,
});
const testOf = (x: string | Test): Test =>
  typeof x === "string" ? bind(x) : x;
export const not = (of: string | Test): Test => ({ $: "not", of: testOf(of) });
export const all = (...of: readonly (string | Test)[]): Test => ({
  $: "all",
  of: of.map(testOf),
});
export const any = (...of: readonly (string | Test)[]): Test => ({
  $: "any",
  of: of.map(testOf),
});
export const choose = (
  when: string | Test,
  to: Value,
  other?: Value,
): Choose => ({ $: "choose", when: testOf(when), to, other });
export const concat = (...of: readonly Value[]): Concat => ({
  $: "concat",
  of,
});
export const repeat = (each: Each, item: Value): Repeat => ({
  $: "repeat",
  each,
  item,
});
/** この部品自身の属性の値。 */
export const style = (path: string): Own => ({ $: "style", path });
/** 置いた側が、この部品の属性を指定したか。 */
export const given = (path: string): Test => ({ $: "given", path });
export const nodes = (...list: readonly Placed[]): Filled => ({
  $: "nodes",
  nodes: list,
});
export const isMarker = (x: unknown): x is Marker =>
  !!x && typeof x === "object" && "$" in x;
const said = (v: Value): string =>
  v === undefined
    ? "なし"
    : isMarker(v)
      ? v.$ === "bind"
        ? v.path
        : /^(?:present|equals|not|all|any|given)$/.test(v.$)
          ? conditionText(v as Test)
          : valueText(v)
      : JSON.stringify(v);
/** 接続した値の説明。閲覧画面が、配置でどう接続したかの表示に使う。 */
export function valueText(v: Value): string {
  if (Array.isArray(v)) return `[${v.map(valueText).join("、")}]`;
  if (!isMarker(v))
    return v && typeof v === "object"
      ? `{${Object.entries(v)
          .filter(([, x]) => x !== undefined)
          .map(([k, x]) => `${k}: ${valueText(x)}`)
          .join("、")}}`
      : said(v);
  switch (v.$) {
    case "event":
    case "call":
      return v.path + (v.args ? `(${v.args.map(valueText).join("、")})` : "");
    case "raised":
      return `起きた値${v.at + 1}`;
    case "sequence":
      return v.events.map(valueText).join(" → ");
    case "choose":
      return `${conditionText(v.when)} なら ${valueText(v.to)}、ほかは ${valueText(v.other)}`;
    case "concat":
      return v.of.map(valueText).join(" ＋ ");
    case "repeat":
      return `${valueText(v.each.of)} の各項目 ${v.each.as} から ${valueText(v.item)}`;
    case "str":
      return `文言 ${v.id}${
        v.params
          ? `（${Object.entries(v.params)
              .map(([k, x]) => `${k}: ${valueText(x)}`)
              .join("、")}）`
          : ""
      }`;
    case "style":
      return `自身の ${v.path}`;
    case "nodes":
      return "中身";
    default:
      return said(v);
  }
}
/** 配置の appearance が値を決める経路。どの値になるかは問わず、書いてある経路だけを数える（条件で分けたものは、すべての分岐）。
 *  部位・属性・状態の名前は大文字で始まり、値（寸法・塗り）の項目は小文字で始まる。名前まで書いていない値は、その手前の経路で返す。 */
export function assignedOf(v: Value | undefined): readonly string[] {
  const list = new Set<string>();
  const walk = (x: Value | undefined, path: string): void => {
    if (x === undefined) return;
    if (isMarker(x) && x.$ === "choose") {
      walk(x.to, path);
      walk(x.other, path);
    } else if (
      typeof x === "object" &&
      x !== null &&
      !isMarker(x) &&
      !Array.isArray(x) &&
      Object.keys(x).every((k) => /^[A-Z]/.test(k))
    )
      for (const [k, to] of Object.entries(x as Record<string, Value>))
        walk(to, path ? `${path}.${k}` : k);
    else list.add(path);
  };
  walk(v, "");
  return [...list];
}
/** 条件の説明。閲覧画面の構造の表示が使う。 */
export function conditionText(t: Test): string {
  switch (t.$) {
    case "present":
      return `${said(t.of)} がある`;
    case "equals":
      return `${said(t.of)} が ${said(t.to)}`;
    case "not":
      return `「${conditionText(t.of)}」でない`;
    case "all":
      return t.of.map(conditionText).join(" かつ ");
    case "any":
      return t.of.map(conditionText).join(" または ");
    case "given":
      return `${t.path} の指定がある`;
    default:
      return said(t);
  }
}
