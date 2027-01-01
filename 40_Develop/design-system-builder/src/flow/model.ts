/**
 * 画面遷移の形。
 *
 * @responsibility 定義から読み取った場面・移動・共通の規則を、図と試験が読む形で表す。求め方は持たない。
 * @trace ARCH-000003
 */
import type { Cause } from "../contracts/shape.ts";
export type Width = "wide" | "narrow";
export type SceneKind =
  /** UI・画面そのもの。 */
  | "view"
  /** 項目で切り替える主表示。 */
  | "main"
  /** 一つずつ見せる領域。 */
  | "stage"
  /** 独立した内容を持つ、重ねた表示。 */
  | "overlay"
  /** 応答を待つ確認。 */
  | "message"
  /** 同じ本文の中の節。 */
  | "section"
  /** 入口だけがあり、置かれる画面をこの定義から確かめられない行き先。 */
  | "entry"
  /** 定義の外への要求。 */
  | "outside"
  /** 読めなかった操作の続き。 */
  | "unknown";
/** 元の場面に重ねる場面か。 */
export const overlaid = (kind: SceneKind | undefined): boolean =>
  kind === "overlay" || kind === "message";
/** 続きを置く側が決める先か。画面の中には置かない。 */
export const beyond = (kind: SceneKind | undefined): boolean =>
  kind === "outside" || kind === "entry";
export type Scene = {
  id: string;
  kind: SceneKind;
  /** 含む側の場面。 */
  up?: string;
  label: string;
  /** 配置の場所。 */
  at: string;
  widths: readonly Width[];
  /** 場面とした根拠。 */
  basis: string;
};
/** 分かり方の区分。 */
export type Grade =
  /** 定義だけで決まる。 */
  | "certain"
  /** 示した条件が成り立つとき。 */
  | "conditional"
  /** 値を一つに決められず、あり得る行き先の一つ。 */
  | "candidate"
  /** 続きを、組み込む側か、要求の答えが決める。 */
  | "outside"
  /** 書き方を読めなかった。 */
  | "unresolved";
export type MoveKind =
  | "go"
  | "switch"
  | "advance"
  | "back"
  | "open"
  | "issue"
  | "answer"
  | "cancel"
  | "close"
  | "section"
  | "ask"
  /** 確かめるために待たせた処理を続ける。 */
  | "resume";
/** 操作の結果の一つ。 */
export type Outcome = {
  /** 行き先。元の場面へ戻るときは origin。 */
  to: string;
  kind: MoveKind;
  grade: Grade;
  /** 行き先が分かれる条件。どれか一組が成り立つとき。 */
  when: readonly (readonly string[])[];
  /** 渡す値。 */
  args?: readonly string[];
  /** 移った先で最初に見える、内側の場面。 */
  lands: readonly string[];
  /** 移った後の焦点。 */
  focus: readonly string[];
  /** 通った共通の規則。 */
  via: readonly string[];
  /** 離れる前の確認を通ってから起きるか。 */
  guarded: boolean;
  widths: readonly Width[];
};
/** 同じ移動を起こす、別の操作の仕方。 */
export type Means = {
  at: string;
  event: string;
  label: string;
  cause?: Cause;
  /** 押したキーなど、起きた値。 */
  value?: string;
  /** その仕方だけに要る条件（押したキーなど）。 */
  when: readonly (readonly string[])[];
};
export type Move = Outcome & {
  from: string;
  /** 起こす要素。cause を省いたものは、利用者が直に行う操作。 */
  by: {
    at: string;
    event: string;
    label: string;
    cause?: Cause;
    /** 押したキーなど、起きた値で結果が分かれるときの値。 */
    value?: string;
  };
  /** 同じ結果になる、ほかの操作の仕方。 */
  also?: readonly Means[];
  /** 経由する入口（メニュー・選択の一覧）。 */
  through?: { at: string; label: string };
  /** 操作できる条件。 */
  need: readonly string[];
  /** 選んだ応答。 */
  answer?: string;
  /** 確認に同意した後の続きが、出した操作で違うときの、その操作。 */
  asked?: string;
  /** 外への要求の、置いた UI での続き。 */
  relay?: readonly (Outcome & { ui: string })[];
};
/** いくつもの操作が使う、共通の処理。行き先の組み合わせごとではなく、一度だけ示す。 */
export type Rule = {
  id: string;
  name: string;
  note?: string;
  params: readonly string[];
  /** 離れる前の確認。 */
  guard?: {
    pact: string;
    asks: readonly {
      view: string;
      message: string;
      when: readonly string[];
    }[];
  };
  outcomes: readonly Outcome[];
};
type Unresolved = { at: string; reason: string };
export type Flow = {
  id: string;
  kind: "ui" | "screen";
  scenes: readonly Scene[];
  moves: readonly Move[];
  rules: readonly Rule[];
  /** 入口として折りたたんだ表示。 */
  folded: readonly { at: string; label: string; widths: readonly Width[] }[];
  /** 一つの場面として扱った、幅ごとの表示。 */
  merged: readonly { scene: string; at: readonly string[]; reason: string }[];
  /** 状態の値だけで替わり、場面には分けていない中身。on は、替わる元の値。 */
  swaps: readonly {
    at: string;
    on: string;
    parts: readonly string[];
    widths: readonly Width[];
  }[];
  unresolved: readonly Unresolved[];
};
/** 文の中で、長い部分の代わりに置く名前。 */
export const partName = /〔式(\d+)〕/g;
