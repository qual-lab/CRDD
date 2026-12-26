import {bind,type Definition} from '../../Contracts/attributes.ts'
// 状態は意味上の種別（data-meaning）。操作状態は持たない（印は操作を受けない）。対象の操作状態・焦点は対象の部品が持つ。
// 印の外周（Ring）は置いた場所の面との境目を作る。帯の上でも面の色を親から指定せず、通常の面の色を使う。
const M='.indicator-mark'
export default {
 kind:'Components',owner:'Indicator',
 contract:"他の要素の角（既定は左上）に重ねる印。操作を奪わず、対象の大きさと位置を変えない。色だけに頼らず、意味を対象の説明として読み上げる。常設の帯で本文を上下に動かさない",
 attributes:[
  bind(M,"Mark","Color","backgroundColor",{"Accent":"Base.Accent.Default.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color"}),
  bind(M,"Mark","Width","width","size.indicator-mark"),
  bind(M,"Mark","Height","height","size.indicator-mark"),
  bind(M,"Mark","Radius","borderRadius","size.indicator-mark-radius"),
  bind(M,"Ring","Color","borderColor","Base.Structural.Surface.Color"),
  bind(M,"Ring","Width","borderWidth","size.stroke")
 ]
} satisfies Definition
