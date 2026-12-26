import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Tree',
 contract:"階層の基本。安定した行 ID・親子・深さ・可視の順序・開いている枝・選択・焦点・祖先の展開・キーボード操作（上下・左右・Home・End・Enter・Space）。Tree Grid と Timeline は同じ可視行を直接使う。行の見た目は Tree Item、内容は利用側、0件は State View",
 attributes:[
  bind(".tree","Text","Color","color","Base.Structural.Foreground.Color")
 ]
} satisfies Definition
