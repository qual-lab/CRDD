import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'WorkCard',
 contract:"Board の作業カード（Primary のみ）。Container（Card・Selectable）・Identifier・Text を使い、Identifier・名称・担当と期限・必要なときだけの注意を並べる。文言と注意の判定は利用側が渡す。カードの中で別の操作を持たない",
 attributes:[
  bind(".work-card","Content","RowGap","rowGap","space.tight-gap"),
  bind(".work-card-name","Name","Color","color","Base.Structural.Strong.Color"),
  bind(".work-card-meta","Meta","Color","color","Base.Structural.Muted.Color"),
  bind(".work-card-attention","Attention","Color","color","Base.Functional.Warning.Color")
 ]
} satisfies Definition
