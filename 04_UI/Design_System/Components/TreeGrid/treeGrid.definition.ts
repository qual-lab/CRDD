import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'TreeGrid',
 contract:"Tree に列の定義・幅・揃え・固定の見出しを加える。行は Tree と同じ可視行で、DOM を後から合わせない。列の名前と内容は利用側が渡し、業務の列（名称・状態など）を既定で持たない。狭い幅では列ごとの hideBelow で隠す",
 attributes:[
  // 見出しは1行の行と同じ最小高にそろえる（選定版の見出し行と同じ）。
  bind(".tree-grid-header","Header","MinHeight","minHeight","size.tree-row"),
  // 見出しは上に残るため、半透明の Raised を不透明な Canvas に重ねて下の行を透かさない。
  bind(".tree-grid-header","Header","Color","--tree-grid-header-color","Base.Structural.Raised.Color"),
  bind(".tree-grid-header","HeaderBase","Color","--tree-grid-header-base","Base.Structural.Canvas.Color"),
  bind(".tree-grid-header","HeaderText","Color","color","Base.Structural.Muted.Color"),
  bind(".tree-grid-header","Header","PaddingInline","paddingInline","space.cell-x"),
  bind(".tree-grid-header","Header","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".tree-grid-header","Header","ColumnGap","columnGap","space.tight-gap"),
  bind(".tree-grid-header","Divider","Color","borderBottomColor","Base.Structural.Divider.Color"),
  bind(".tree-grid-header","Divider","Width","borderBottomWidth","Base.Structural.Divider.Width")
 ]
} satisfies Definition
