/**
 * 試験がページの中で動かす処理の型。
 *
 * @responsibility 生成した束が置く名前と、選択子で得た要素を、画面の要素として扱うための宣言だけを持つ。
 * @trace ERB-ST-052
 */
// biome-ignore lint/suspicious/noExplicitAny: 束の公開する名前は、製品の範囲ごとに中身が決まるため
declare const Design: any;
interface Window {
  // biome-ignore lint/suspicious/noExplicitAny: 試験がページに置く値は、試験ごとに違うため
  [name: string]: any;
}
/** 選択子で得た要素は、種類を確かめずに読む。種類が違えば、試験が失敗して分かる。 */
interface Node {
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  blur: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  checked: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  click: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  data: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  dataset: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  disabled: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  focus: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  hash: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  hidden: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  href: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  innerText: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  offsetHeight: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  offsetParent: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  offsetWidth: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  open: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  options: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  src: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  style: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  tabIndex: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  text: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  title: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  value: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  append: any;
  // biome-ignore lint/suspicious/noExplicitAny: 要素の種類によって型が違うため
  remove: any;
}
