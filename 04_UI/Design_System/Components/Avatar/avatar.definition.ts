import {bind,type Definition} from '../../Contracts/attributes.ts'
const all=['Small','Medium','Large','XLarge'] as const
// 円は寸法と同じ値の角丸で作り、寸法に追従させる。色と枠は全 Variant で共通にする。
// 面は不透明（強調面を内容の面に混ぜた色）にし、帯の上など置いた面の色に頼らずに頭文字を読めるようにする。置き場所から色を変えない。
export default {
 kind:'Components',owner:'Avatar',
 contract:"Small 24・Medium 32・Large 40・XLarge 48。円形で枠付き（Outlined、全サイズ 2px）。面は不透明で、置いた面の色に頼らずに読める。画像（Image）、頭文字（Text、最大2文字、太さは Regular）、人物の図柄（Icon）の順に表示する。操作を持たない",
 variants:{"Small":".avatar[data-variant=Small]","Medium":".avatar[data-variant=Medium]","Large":".avatar[data-variant=Large]","XLarge":".avatar[data-variant=XLarge]"},
 attributes:[
  ...all.flatMap(v=>(['Width','Height'] as const).map(p=>bind(".avatar[data-variant="+v+"]","Container",p,p.toLowerCase(),"size.avatar-"+v.toLowerCase(),v))),
  ...all.map(v=>bind(".avatar[data-variant="+v+"]","Container","Radius","borderRadius","size.avatar-"+v.toLowerCase(),v)),
  bind(".avatar","Background","Color","backgroundColor","color.fill-solid",all),
  bind(".avatar","Border","Color","borderColor","color.accent-line",all),
  bind(".avatar","Border","Width","borderWidth","size.avatar-border",all),
  bind(".avatar","Text","Color","color","Base.Accent.Default.Color",all)
 ]
} satisfies Definition
