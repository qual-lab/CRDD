import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Table',
 contract:"静的な表（Markdown の表を含む）。見出し（Header）・行（Row）・セル（Cell）を持ち、並べ替え・選択・編集・列の固定は持たない（データグリッドではない）。Markdown から描画する表も、見た目は Table が持つ。行が0件のときは見出しを残し、本文の位置に利用側が渡す State View を置く",
 attributes:[
  bind(".data-table :is(th,td)","Cell","PaddingInline","paddingInline","space.cell-x"),
  bind(".data-table :is(th,td)","Cell","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".data-table :is(th,td)","RowDivider","Color","borderBlockEndColor","Base.Structural.Divider.Color"),
  bind(".data-table th","HeaderBackground","Color","backgroundColor","Base.Structural.Surface.Color")
 ]
} satisfies Definition
