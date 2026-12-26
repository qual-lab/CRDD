import {bind,type Definition} from '../../Contracts/attributes.ts'
// 4つの Variant に共通する寸法・角丸・線・焦点・無効は、先頭の Primary に値を置き、他は別名で参照する。
// 文字の書式は Text の BodyMedium（Primary だけ太さ Semibold）を使い、Button では文字の大きさを持たない。
const all=['Primary','Secondary','Danger','Toggle'] as const
const select={Primary:'.action.primary',Secondary:'.action.secondary',Danger:'.action.danger',Toggle:'.action.toggle:not(.bulk>*)'} as const
// 共通の属性は一つの対象で全 Variant に効かせる（状態の接尾辞が全体に掛かるよう :is でまとめる）。
const every=':is(.action.primary,.action.secondary,.action.danger,.action.toggle):not(.bulk>*)'
export default {
 kind:'Components',owner:'Button',
 contract:"Primary／Secondary／Danger は一回の操作、Toggle は選択を保持する切替。高さは標準操作高、左右の余白は Button が持つ。文字は Text の BodyMedium。リンク風・密度の切替は持たない",
 variants:{"Primary":".action.primary","Secondary":".action.secondary","Danger":".action.danger","Toggle":".action.toggle"},
 attributes:[
  bind(every,"Container","Height","height","Base.Interactive.Control.Height",all),
  bind(every,"Container","PaddingInline","paddingInline","space.button",all),
  bind(every,"Container","Radius","borderRadius","Base.Interactive.Control.Radius",all),
  bind(every,"Container","Opacity","opacity",{"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"},all),
  bind(every,"Border","Width","borderWidth","Base.Structural.Divider.Width",all),
  bind(every,"Border","Style","borderStyle","line.solid",all),
  bind(every,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color",all),
  bind(every,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",all),
  bind(select.Primary,"Background","Color","backgroundColor",{"Default":"color.primary","Hover":"color.strong","Pressed":"@Hover","Disabled":"color.clear"},"Primary"),
  bind(select.Primary,"Border","Color","borderColor",{"Default":"color.clear","Disabled":"Base.Structural.Outline.Color"},"Primary"),
  bind(select.Primary,"Text","Color","color",{"Default":"color.canvas","Disabled":"Base.Interactive.Disabled.Color"},"Primary"),
  bind(select.Secondary,"Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"@Hover","Disabled":"@Default"},"Secondary"),
  bind(select.Secondary,"Border","Color","borderColor","Base.Structural.Outline.Color","Secondary"),
  bind(select.Secondary,"Text","Color","color","Base.Structural.Foreground.Color","Secondary"),
  bind(select.Danger,"Background","Color","backgroundColor",{"Default":"color.clear","Hover":"color.danger-hover","Pressed":"@Hover","Disabled":"@Default"},"Danger"),
  bind(select.Danger,"Border","Color","borderColor","Base.Functional.Danger.Color","Danger"),
  bind(select.Danger,"Text","Color","color","Base.Functional.Danger.Color","Danger"),
  bind(select.Toggle,"Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"@Hover","Disabled":"@Default","Selected":"Base.Interactive.Selected.Color","SelectedHover":"Base.Interactive.SelectedHover.Color","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"},"Toggle"),
  bind(select.Toggle,"Border","Color","borderColor",{"Default":"Base.Structural.Outline.Color","Selected":"Base.Interactive.OnSelected.Color"},"Toggle"),
  bind(select.Toggle,"Text","Color","color",{"Default":"Base.Structural.Foreground.Color","Selected":"Base.Interactive.OnSelected.Color"},"Toggle"),
  // Primary の焦点の線は面の外側に離して描く（塗りと重ねない）。
  bind(".action.primary","FocusRing","Offset","outlineOffset","Base.Interactive.Focus.Offset","Primary")
 ]
} satisfies Definition
