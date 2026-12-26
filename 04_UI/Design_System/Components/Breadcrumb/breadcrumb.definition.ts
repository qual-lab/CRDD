import {bind,type Definition} from '../../Contracts/attributes.ts'
// 祖先が Link のときの状態は Link が持つ。URL を持たない階層の切替（Step）だけをここで持ち、値は Link と同じ役割から取る。
// 現在地と区切りは色・間隔を別に変えられるよう別の部位にする。
export default {
 kind:'Components',owner:'Breadcrumb',
 contract:"祖先への移動と、末尾の現在地。祖先は URL への遷移なら Link、URL を持たない表示中の階層の切替なら操作。現在地は操作できない文字で、区切りは読み上げない。常に1行で高さを変えない。幅が足りないときは中間の祖先から「…」のメニューへ畳み、現在地を優先して残す。名称を省略したときは全文を説明とメニューで読める。閲覧履歴・ID の列と区別",
 attributes:[
  bind(".crumb-step","Text","Color","color",{"Default":"color.focus","Hover":"@Default","Pressed":"@Default"}),
  bind(".crumb-step","Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ItemHover.Color","Pressed":"@Hover"}),
  bind(".crumb-step","Container","PaddingInline","paddingInline","space.segment-inset"),
  bind(".crumb-step","Container","PaddingBlock","paddingBlock","space.segment-inset"),
  bind(".crumb-step","Container","MinHeight","minHeight","size.row-min"),
  bind(".crumb-step","Container","Radius","borderRadius","Base.Interactive.Control.Radius"),
  bind(".crumb-step","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color"),
  bind(".crumb-step","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width"),
  bind(".crumb-separator","Separator","Color","color","Base.Structural.Foreground.Color"),
  bind(".crumb-separator","Separator","FontSize","fontSize","text.nav"),
  bind(".crumb-separator","Separator","PaddingInline","paddingInline","space.tight-gap"),
  bind(".crumb-current","Current","Color","color","Base.Structural.Foreground.Color"),
  bind(".crumb-current","Current","FontSize","fontSize","text.nav")
 ]
} satisfies Definition
