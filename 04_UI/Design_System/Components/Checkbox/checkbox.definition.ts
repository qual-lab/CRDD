import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Checkbox',
 contract:"未選択／選択と無効の組合せ、項目の Invalid、Focus。選択はネイティブの checked で示し、選択の Variant を作らない。中間状態は該当時のみ",
 attributes:[
  bind(".check .choice", "Background", "Color", "backgroundColor", {"Default":"color.clear","Hover":"Base.Interactive.ItemHover.Color"}),
  bind(".check .choice", "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}),
  // 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）。長いラベルや説明は行を伸ばし、固定高で切らない。Tabs・Menu Item の行の高さとは別に持つ。
  bind(".check .choice", "Container", "MinHeight", "minHeight", "Base.Interactive.Control.Height"),
  bind(".check .choice", "Container", "PaddingInline", "paddingInline", "space.cell-x"),
  bind(".check .choice", "Container", "PaddingBlock", "paddingBlock", "space.cell-y"),
  bind(".check .choice", "Container", "Gap", "gap", "space.control-gap"),
  bind(".check .choice", "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color"),
  bind(".check .choice", "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width"),
  bind(".check .choice input", "Indicator", "Color", "accentColor", "Base.Interactive.Indicator.Color"),
  bind(".check .choice input", "Indicator", "Width", "width", "size.check"),
  bind(".check .choice input", "Indicator", "Height", "height", "size.check"),
  bind(".check>[role=alert]", "Message", "Color", "color", "Base.Functional.Invalid.Color")
 ]
} satisfies Definition
