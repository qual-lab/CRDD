import {bind,type Definition} from '../../Contracts/attributes.ts'
// Date と DateTime は外観を共有する。2番目の Variant は先頭の値を参照する。
const both=['Date','DateTime'] as const
const input='input.date-field'
export default {
 kind:'Components',owner:'DateField',
 contract:"Date／DateTime（地域を明示）。未設定、min・max、読取専用、無効、Invalid、Focus。カレンダーと入力形式はブラウザ標準で、開いたカレンダーはブラウザーが描くため開閉状態を持たない。月日入力と日時を無理に同じ形式にしない",
 variants:{"Date":":is(.calendar:has(>input.date-field[data-variant=Date]),input.date-field[data-variant=Date],input.date-field[data-variant=Date]+small)","DateTime":":is(.calendar:has(>input.date-field[data-variant=DateTime]),input.date-field[data-variant=DateTime],input.date-field[data-variant=DateTime]+small)"},
 attributes:[
  bind(input, "Background", "Color", "backgroundColor", "Base.Structural.Surface.Color", both),
  bind(input, "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","ReadOnly":"@Default","Invalid":"Base.Functional.Invalid.Color"}, both),
  bind(input, "Border", "Width", "borderWidth", "Base.Structural.Divider.Width", both),
  bind(input, "Border", "Style", "borderStyle", "line.solid", both),
  bind(input, "Container", "Radius", "borderRadius", "Base.Interactive.Control.Radius", both),
  bind(input, "Container", "PaddingInline", "paddingInline", "space.field-x", both),
  bind(input, "Container", "Height", "height", "Base.Interactive.Control.Height", both),
  bind(input, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}, both),
  bind(input, "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color", both),
  bind(input, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width", both),
  bind(".calendar", "Container", "Gap", "gap", "space.tight-gap", both),
  bind(".calendar>[role=alert]", "Message", "Color", "color", "Base.Functional.Invalid.Color", both),
  // Form Field の中で入力欄の下に示す地域の文。置き場所に依らず Date Field が色を持ち、エラーの文には当てない。
  bind(input+"+small:not([role=alert])", "Region", "Color", "color", "Base.Structural.Muted.Color", both)
 ]
} satisfies Definition
