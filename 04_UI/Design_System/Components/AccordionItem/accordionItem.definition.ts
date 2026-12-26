import {bind,pass,type Definition} from '../../Contracts/attributes.ts'
const trigger='.accordion-item .accordion-trigger'
export default {
 kind:'Components',owner:'AccordionItem',
 contract:"Primary。Expanded（開く）OFF・ON と Default・Hover・Pressed・Disabled、焦点は重ねる。見出し・本文・下部は Container、境界は Divider。図柄は右端で、閉じて右・開いて下。開閉の操作は Header（名前の範囲）か Icon（図柄だけ）で、名前・補足・件数・見出しの操作は開閉と別。無効は開閉だけを止める。単独でも使える",
 attributes:[
  // 見出しの面・間隔・余白は Container の公開入力（headerBackground・headerGap・headerPadding）へ渡す。利用側の差分は appearance で受ける。
  pass("Container.headerBackground","HeaderBackground","Color","Base.Interactive.ItemHover.Color"),
  // 開閉の範囲（Header）を指したときの面。見出しの操作の上には重ねない。
  bind("button.accordion-trigger&::before","TriggerBackground","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"Base.Interactive.ActionHover.Color"}),
  pass("Container.headerGap","Header","Gap","Base.Spacing.L3.Size"),
  pass("Container.headerPadding","Header","PaddingInline","space.panel-x"),
  pass("Container.headerPadding","Header","PaddingBlock","Base.Spacing.L3.Size"),
  bind(trigger,"HeaderText","Color","color",{"Default":"Base.Structural.Strong.Color","Disabled":"Base.Interactive.Disabled.Color"}),
  bind(trigger,"HeaderText","FontWeight","fontWeight","Base.Typography.Semibold.FontWeight"),
  bind(".accordion-item .accordion-supplement","Supplement","Color","color","Base.Structural.Muted.Color"),
  bind(".accordion-item .accordion-count","Count","Color","color","Base.Structural.Muted.Color"),
  // 件数の行の高さを見出しの名前にそろえる（旧 Panel の見出しに置いていた選択件数の指定を移した）。
  bind(".accordion-item .accordion-count [data-text]","Count","LineHeight","lineHeight","text.leading-title"),
  bind(".accordion-item .accordion-icon","Icon","Color","color","Base.Structural.Muted.Color"),
  bind(trigger,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color"),
  bind(trigger,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width")
 ]
} satisfies Definition
