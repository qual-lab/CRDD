import {bind,type Definition} from '../../Contracts/attributes.ts'
// 帯の面・文字・下端の境界と高さ・余白は Title Bar 自身が持つ。Application は配置だけを持ち、帯の外観を親から指定しない。
// 狭い幅は Variant ではなく表示の条件。横の余白を詰める値は title_bar.css で Base の段階（--band-gap）から取る。
export default {
 kind:'Components',owner:'TitleBar',
 contract:"上部の帯。左右の領域と、狭い幅での機能メニューの入口を配置し、幅が足りないときは左の領域を省略する。中身（リポジトリ・作業先・テーマ・実行モニター）の値と処理は利用側が渡す。ブランドロゴは置かない",
 attributes:[
  bind(".title-bar","Plane","Blur","--blur","Base.Structural.Backdrop.Blur"),
  bind(".title-bar","Background","Color","backgroundColor","color.topbar"),
  bind(".title-bar","Text","Color","color","Base.Structural.OnBand.Color"),
  bind(".title-bar","Text","FontSize","fontSize","text.nav"),
  bind(".title-bar","Border","Color","borderBottomColor","color.chrome-seam"),
  bind(".title-bar","Border","Width","borderBottomWidth","size.stroke"),
  bind(".title-bar","Container","MinHeight","minHeight","size.bar-height"),
  bind(".title-bar","Container","PaddingInline","paddingInline","space.frame-x")
 ]
} satisfies Definition
