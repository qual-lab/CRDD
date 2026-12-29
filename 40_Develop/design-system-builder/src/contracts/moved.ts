/**
 * 以前の書き方の項目と、移した先。
 *
 * @responsibility 定義に古い項目が残っていたときに示す案内だけを持つ。古い書き方を読み替えない。
 * @trace ARCH-000003
 */
export const moved: Readonly<Record<string, string>> = {
  contract:
    "定義書（component_definition.md）の「概要と責務」「適用条件・保証」",
  inputs: "properties（値・差し込み先）と events（通知）",
  computed: "properties の get",
  values: "properties の get",
  behavior: "properties の state・methods",
  web: "子の公開 methods・by・condition",
  attributes: "styles の tokens",
  variants: "styles のキー",
  inherits: "styles の extends",
  sizing: "styles の extends（parts で絞る）",
  sizes: "styles の extends（parts で絞る）",
  selects: "styles の select",
  uses: "composition の配置",
  override: "styles の tokens（受け継いだ部位の経路で attr を書く）",
  set: "styles の tokens（attr('配置の名前.部位', …)）。状態や入力で変わる値は、composition の appearance",
  drawing: "composition の配置（組み込みの要素と部品）",
  draw: "composition の配置（組み込みの要素と部品）",
  box: "part と of: '@Region'",
  format: "文字の部品の配置（part・of・children）",
  as: "@Region・@Text の props の role",
  shares: "不要（ほかの部品は composition に置く。計算は自身の定義に書く）",
  by: "通常の properties・events",
  fromScreen: "不要（UI が、置いた画面へ公開入力と通知を props で渡す）",
  frame:
    "UI の定義の直下（name・surface・5概念）。画面は frame を持たず、UI の composition に ID で置く",
  gives:
    "差し込み先の宣言では properties（値）と events（通知）、配置では props",
  offers: "差し込み先の methods と supports（名前の付いた契約は interfaces）",
  attach: "公開の properties・events（自身の領域の操作は @Region の props）",
  passes: "必要な入力だけを properties・events に書く",
};
/** 項目の名前と、移した先。 */
export const movedText = (key: string): string =>
  key + (Object.hasOwn(moved, key) ? `（→ ${moved[key]}）` : "");
