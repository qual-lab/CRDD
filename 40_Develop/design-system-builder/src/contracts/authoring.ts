/**
 * 定義（definition.ts）の書き方。CMP・UDC・UI・SCR が、同じ5つの概念で書く。
 *
 * @responsibility 値（properties）・見た目（styles）・配置（composition）・処理（methods）・通知（events）の形を決める。検査と生成が使う形への変換は normalize.ts が持つ。React・DOM・CSS は含まない。
 * @trace ARCH-000003
 */

import type {
  Attribute,
  Inheritance,
  Definition as Normal,
  Use,
} from "./attributes.ts";
import {
  type AgainNode,
  type Common,
  type Condition,
  type Filled,
  nodes as filled,
  type GroupNode,
  type Marker,
  type PartNode,
  type placeConditions,
  type SlotNode,
  type TextNode,
} from "./composition.ts";
import type { Declared, Through } from "./asking.ts";
import type { MessageSpec, MessagesNode } from "./messages.ts";
import type { ScreenDefinition as NormalScreen } from "./screen.ts";
import type { Contract, InputSpec, Pact, TypeName, Types } from "./shape.ts";
import type { UIDefinition as NormalUI } from "./ui.ts";

/** 算出・初期値・処理の関数。引数の型は、生成した「名前＋Scope」（値だけ）・「名前＋Methods」（更新関数と通知を含む）から選んで書く。 */
type Rule = (scope: never, ...args: never[]) => unknown;
/** 公開入力。中身を差し込む入力（slot）を含む。型だけのときは、型の名前を直に書く。
 *  slot は、中身への要求を properties・events・methods・count に書く。supports には、中身が対応してもよい契約（interfaces）の名前を書く。 */
export type Input = Omit<InputSpec, "args" | "returns" | "supports"> & {
  supports?: readonly string[];
};
/** 部品を置いた場所ごとに持つ、内部の状態。公開入力には現れない。更新関数は set＋名前で、methods だけが受け取る。
 *  初期値は default か、公開入力から求める initial で決め、最初の一度だけ使う。resets の値が替わったときは、初期値へ戻す（「値.項目」とも書ける）。
 *  remember には、覚える名前を受け取る公開入力（省ける文字）を書く。名前を渡した間は、部品を外してから置き直しても、同じ画面の中の同じ名前の値から続ける。resets とは一緒に書けない。 */
export type State = {
  type: TypeName;
  state: true;
  default?: InputSpec["default"];
  initial?: Rule;
  resets?: readonly string[];
  remember?: string;
  note?: string;
};
/** 読み取り専用の算出値。関数か、宣言式（条件・比較・組み合わせ）で書く。ほかの算出値と methods から読むものは type を書く。 */
export type Getter = {
  get: Rule | Marker;
  type?: TypeName;
  note?: string;
};
/** 置いた場所の条件に、いま当たるか。Narrow は UI の定義（conditions）が決める狭い幅で、画面や部品ごとの閾値は持たない。Field は、外側の領域（役割 Field）が入力の名前と説明を示す中。Layer は、最前面に重ねて開いた領域（起点に合わせて浮かせた面・対話）の中。Pressable は、外側の領域が押せる中（別の操作を置けない）。
 *  Locale は、いまの文言のロケールで、日付や曜日の書き方を選ぶ算出値が読む。Brand は、いまのブランドとテーマの名前（name）と、ロゴ（logo）・シンボル（image）の素材の所在。 */
export type Conditional = {
  [K in Condition]: {
    type: (typeof placeConditions)[K];
    condition: K;
    note?: string;
  };
}[Condition];
export type Property = TypeName | Input | State | Getter | Conditional;
/** 外へ伝える通知。引数・戻り値・省略できるか・意味を書く。 */
export type Notice = {
  args?: readonly TypeName[];
  returns?: TypeName;
  optional?: true;
  /** この Variant だけが伝える。省くと、どの Variant も伝える。 */
  variants?: readonly string[];
  note?: string;
};
/** 処理。一つ目の引数で、値・更新関数・通知・ほかの処理を受け取る。起きた操作の値を受け取るものは args を書く。
 *  public を書いたものだけを、置いた側から children.<配置>.<処理> で呼べる。
 *  through を書いた処理は、離れる前の確認をすべて通してから行う。UI と画面だけが使う。 */
export type Method =
  | Rule
  | (Contract & { run: Rule; public?: true; through?: Through });
/** 属性の初期値。受け継いだ属性や、置いた部品の属性と同じ経路に書くと、その初期値を変える（書かない状態は元の値に従う）。 */
export type Token = Omit<Attribute, "variant">;
/** 見た目の継承。from は「部品.Variant」か、同じ部品の Variant の名前。入力・構成・処理・通知は受け継がない。 */
export type Extend = Omit<Inheritance, "variant" | "fromVariant">;
export type Style = {
  extends?: Extend | readonly Extend[];
  /** この Variant を選ぶ公開入力の値。省くと、variant の入力へ Variant の名前を渡す。 */
  select?: Readonly<Record<string, string | boolean>>;
  tokens?: readonly Token[];
};
/** Variant → 見た目。名前を「, 」で並べると、その Variant に同じ内容を当てる（共通の値は Base、なければ先頭が持ち、残りは別名で参照する）。Variant の順は、最初に現れた順。 */
export type Styles = Readonly<Record<string, Style>>;
/** 部品を置く場所に書く、使う部品と、描かない部位。置いた部品の初期値は styles の tokens に、配置の名前から始まる経路で書く。
 *  この部品が値を決めて渡す属性は appearance に書く。書いた属性だけは、この部品の公開入力に現れない。 */
export type Placing = Omit<Use, "part" | "variant" | "assigned">;
type Below = {
  slots?: Readonly<Record<string, readonly Placed[]>>;
  children?: readonly Placed[];
};
/** 部品を置く。part は配置の名前で、部品の中で一つだけ。論理 Token と公開 Props の経路になる。
 *  根に置くときだけ part を省ける。そのとき、置いた部品の属性は、この部品自身の経路へそのまま開く。 */
export type Part = Omit<
  PartNode,
  "part" | "of" | "slots" | "children" | "supports"
> &
  Partial<Placing> &
  Below & {
    part?: string;
    /** 置いたものが対応する契約（interfaces）の名前。契約の処理と通知がすべてそろうことを確かめ、処理が受け取る supporters.<契約> の一覧へ加える。
     *  契約の処理か通知を持つものを置いて、ここに書かなければ、書き忘れとして止める。 */
    supports?: readonly string[];
  };
/** 名前のある配置。 */
export type Named = { part: string } & Placing;
type Group = Omit<GroupNode, "group"> & { group: readonly Placed[] };
export type Placed =
  | Part
  | TextNode
  | AgainNode
  | Group
  | SlotNode
  | (Common & MessagesNode);
/** 部品の入力へ、中身として渡す配置。 */
export const nodes = filled as unknown as (
  ...list: readonly Placed[]
) => Filled;
/** 離れる前の確認の契約。対応する画面は guards で条件を書き、頼む側は、処理の through で契約を選ぶ。purpose は、確認に示す目的の型。 */
export type Guarding = { guard: { purpose: TypeName }; note?: string };
export type Concepts = {
  types?: Types;
  /** 名前を付けて共有する、中身の契約。slot の supports から名前で参照する。 */
  interfaces?: Readonly<Record<string, Pact | Guarding>>;
  properties?: Readonly<Record<string, Property>>;
  events?: Readonly<Record<string, Notice>>;
  methods?: Readonly<Record<string, Method>>;
  composition?: Placed;
};
/** CMP・UDC の定義。 */
export type Definition = Pick<
  Normal,
  "kind" | "owner" | "layout" | "contrast"
> &
  Omit<Concepts, "composition"> & {
    styles: Styles;
    composition: Placed;
  };
/** UI と画面が書く、確認と通知。名前は項目の名前で、種類（kind）は所有者の名前を付けて作る。 */
export type Messages = Readonly<
  Record<string, MessageSpec & { composition: Placed }>
>;
/** UI。composition を書いた UI は、部品・画面・ほかの UI を置いて描く。name は生成する描画の名前、surface は外観を適用する範囲。共通の標準のように描かない UI は、どれも書かない。 */
export type UIDefinition = Omit<NormalUI, "view"> &
  Concepts &
  Partial<Pick<NonNullable<NormalUI["view"]>, "name" | "surface">> &
  Declared & {
    messages?: Messages;
  };
/** 画面。画面の全体か一部を表し、UI がほかの部品と同じように置く。置く側は、ここには書かない。 */
export type ScreenDefinition = Concepts &
  Pick<NormalScreen, "id" | "name"> &
  Declared & {
    messages?: Messages;
    composition: Placed;
  };
export type { Common, Filled };
