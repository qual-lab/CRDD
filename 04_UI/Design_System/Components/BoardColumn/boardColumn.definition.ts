import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'BoardColumn',
 contract:"Board の一列。見出し・件数・開閉（狭い幅だけ）・中身の縦スクロール。列ごとに独立してスクロールし、カードの本文はスクロールしない。0件でも見出しと 0 を残し、中身は State View。列の開閉とカードの選択は別の操作",
 attributes:[
  bind(".board-column","Container","Color","backgroundColor","Base.Structural.Raised.Color"),
  bind(".board-column","Border","Color","borderColor","Base.Structural.Divider.Color"),
  bind(".board-column","Border","Width","borderWidth","Base.Structural.Divider.Width"),
  bind(".board-column","Container","Radius","borderRadius","Base.Interactive.Control.Radius"),
  bind(".board-column-header","Header","PaddingInline","paddingInline","space.card-compact-x"),
  bind(".board-column-header","Header","PaddingBlock","paddingBlock","space.card-y"),
  bind(".board-column-header","Divider","Color","borderBottomColor","Base.Structural.Divider.Color"),
  bind(".board-column-header","Divider","Width","borderBottomWidth","Base.Structural.Divider.Width"),
  bind(".board-column-count","Count","Color","color","Base.Structural.Muted.Color"),
  bind(".board-column-stack","Stack","Gap","rowGap","space.control-gap"),
  bind(".board-column-stack","Stack","PaddingInline","paddingInline","space.control-gap"),
  bind(".board-column-stack","Stack","PaddingBlock","paddingBlock","space.control-gap"),
  bind(".board-column-header","Header","Gap","gap","Base.Spacing.L4.Size")
 ]
} satisfies Definition
