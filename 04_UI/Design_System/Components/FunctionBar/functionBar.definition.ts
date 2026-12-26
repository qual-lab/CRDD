import {bind,type Definition} from '../../Contracts/attributes.ts'
// 帯の面・文字・右端の境界と幅・上下の余白は Function Bar 自身が持つ。Application は配置だけを持ち、帯の外観を親から指定しない。
// 現在地の印・面は各項目の Icon Button（Navigation）が持ち、ここでは上書きしない。
export default {
 kind:'Components',owner:'FunctionBar',
 contract:"PC の左端に全高で置く機能の帯。ロゴ・主要な機能・下部の機能とプロフィール。現在地は各項目の Icon Button が示す。狭い幅では同じ機能群を Title Bar のメニューから選ぶ。下部ナビゲーションは作らない",
 attributes:[
  // 左上のロゴの表示枠だけの角丸。画像素材・プロフィールの Avatar・現在地の印には広げない。
  bind(".function-bar .signature","Logo","Radius","borderRadius","radius.logo"),
  bind(".function-bar","Plane","Blur","--blur","Base.Structural.Backdrop.Blur"),
  bind(".function-bar","Background","Color","backgroundColor","color.chrome"),
  bind(".function-bar","Text","Color","color","Base.Structural.OnBand.Color"),
  bind(".function-bar","Border","Color","borderRightColor","color.chrome-seam"),
  bind(".function-bar","Border","Width","borderRightWidth","size.stroke"),
  bind(".function-bar","Container","Width","width","size.rail-width"),
  bind(".function-bar","Container","PaddingBlock","paddingBlock","space.rail-y"),
  bind(".function-bar .signature","Signature","MinHeight","minHeight","size.signature")
 ]
} satisfies Definition
