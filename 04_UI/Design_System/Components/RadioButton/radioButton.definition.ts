import {bind,type Definition} from '../../Contracts/attributes.ts'
// 項目の面・余白・無効・焦点は Radio Button が持つ。親の Radio Group の有無で見た目を変えない。
const item='.radio-choice'
export default {
 kind:'Components',owner:'RadioButton',
 contract:"単一項目の選択・非選択、無効、Focus。説明文の有無。選択はネイティブの checked で示す",
 attributes:[
  bind(item, "Background", "Color", "backgroundColor", {"Default":"color.clear","Hover":"Base.Interactive.ItemHover.Color"}),
  bind(item, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}),
  // 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）。長いラベルや説明は行を伸ばし、固定高で切らない。
  bind(item, "Container", "MinHeight", "minHeight", "Base.Interactive.Control.Height"),
  bind(item, "Container", "PaddingInline", "paddingInline", "space.cell-x"),
  bind(item, "Container", "PaddingBlock", "paddingBlock", "space.cell-y"),
  bind(item, "Container", "Gap", "gap", "space.control-gap"),
  bind(item, "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color"),
  bind(item, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width"),
  bind(item+" input", "Indicator", "Color", "accentColor", {"Default":"Base.Interactive.Indicator.Color","Disabled":"@Default"}),
  bind(item+" input", "Indicator", "Width", "width", "size.check"),
  bind(item+" input", "Indicator", "Height", "height", "size.check")
 ]
} satisfies Definition
