import {bind,type Definition} from '../../Contracts/attributes.ts'
// 状態は意味上の種別（data-meaning）。外観（Variant）ごとに部位を分ける。
// Neutral は意味の色を持たず、置いた場所の文字色（currentColor）を受け継ぐ（badge.css）。帯の上でも親から色を指定しない。意味の色（Accent など）は Token のまま保つ。
const O='.tag[data-badge=Outlined]',F='.tag[data-badge=Filled]',D='.tag[data-badge=Dot]',P='.tag[data-badge=Plain]'
export default {
 kind:'Components',owner:'Badge',
 contract:"状態を短く示す表示専用。Outlined・Filled・Dot・Plain × Neutral・Accent・Success・Warning・Error・Muted。Neutral は置いた場所の文字色を受け継ぐ。操作状態は持たない。業務状態から意味への変換は利用側",
 attributes:[
  bind(O,"Text","Color","color",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Outlined"),
  bind(O,"Border","Color","borderColor",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Outlined"),
  bind(O,"Border","Width","borderWidth","Base.Structural.Divider.Width","Outlined"),
  bind(O,"Container","Radius","borderRadius","size.badge-radius","Outlined"),
  bind(O,"Container","PaddingBlock","paddingBlock","space.badge-y","Outlined"),
  bind(O,"Container","PaddingInline","paddingInline","space.badge-x","Outlined"),
  bind(O+"[data-text]","Text","LineHeight","lineHeight","text.leading","Outlined"),
  bind(F,"Text","Color","color",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Filled"),
  bind(F,"Background","Color","backgroundColor",{"Accent":"color.accent-tint","Success":"color.success-tint","Warning":"color.warning-tint","Error":"color.error-tint","Muted":"color.muted-tint"},"Filled"),
  bind(F,"Container","Radius","borderRadius","size.badge-radius","Filled"),
  bind(F,"Container","PaddingBlock","paddingBlock","space.badge-filled-y","Filled"),
  bind(F,"Container","PaddingInline","paddingInline","space.badge-filled-x","Filled"),
  bind(D,"Text","Color","color",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Dot"),
  bind(D+"&>.tag-mark","Mark","Color","backgroundColor",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Dot"),
  bind(D+">.tag-mark","Mark","Width","width","size.badge-mark","Dot"),
  bind(D+">.tag-mark","Mark","Height","height","size.badge-mark","Dot"),
  bind(D+">.tag-mark","Mark","Radius","borderRadius","size.badge-mark-radius","Dot"),
  bind(D,"Container","Gap","gap","space.badge-gap","Dot"),
  bind(P,"Text","Color","color",{"Accent":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color","Muted":"Base.Structural.Muted.Color"},"Plain")
 ]
} satisfies Definition
