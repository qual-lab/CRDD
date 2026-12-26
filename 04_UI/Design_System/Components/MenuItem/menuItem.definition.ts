import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'MenuItem',
 contract:"項目自身の状態（Hover・Pressed・Disabled・選択中）と並び（先頭の印・図柄、本文、補足、末尾の印）。選択中は現在値で、焦点とは別。Primary／Next。Next は別画面へ進むコマンドで、選択中を持たず、強調色・14px の文字と末尾の印（›）、下の区切り線を持ち、選択肢の前に置く。本文は省略せず折り返す。子の名称を業務依存にしない",
 attributes:[
  bind(".action.menu","Container","MinHeight","minHeight","size.row-action","Primary"),
  bind(".action.menu","Container","PaddingInline","paddingInline","space.button-x","Primary"),
  bind(".action.menu","Container","Opacity","opacity",{Default:"effect.visible",Disabled:"Base.Interactive.Disabled.Opacity"},"Primary"),
  bind(".action.menu","Background","Color","backgroundColor",{Default:"color.clear",Hover:"Base.Interactive.ItemHover.Color",Pressed:"@Hover",Disabled:"@Default",Selected:"Base.Interactive.Selected.Color",SelectedHover:"@Selected",SelectedPressed:"@Selected",SelectedDisabled:"@Selected"},"Primary"),
  bind(".action.menu","Text","Color","color",{Default:"Base.Structural.Foreground.Color",Selected:"Base.Structural.Strong.Color"},"Primary"),
  // Next：別画面へ進むコマンド。Primary との差（強調色・14px の文字、末尾の印は文字と同じ色、下の区切り線）だけを持つ。
  bind(".action.menu[data-next]","Text","Color","color","Base.Accent.Default.Color","Next"),
  bind(".action.menu[data-next]","Text","FontSize","fontSize","text.body","Next"),
  bind(".action.menu[data-next]","Divider","Color","borderBlockEndColor","Base.Structural.Outline.Color","Next"),
  bind(".action.menu[data-next]","Divider","Width","borderBlockEndWidth","Base.Structural.Divider.Width","Next"),
  bind(".action.menu","Text","FontSize","fontSize","text.nav","Primary"),
  // 先頭の印・図柄、本文、補足、末尾の印の間隔。
  bind(".action.menu","Container","Gap","columnGap","space.control-gap","Primary"),
  bind(".action.menu","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width","Primary"),
  bind(".action.menu","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Primary")
 ]
} satisfies Definition
