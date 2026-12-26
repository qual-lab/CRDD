import {bind,type Definition} from '../../Contracts/attributes.ts'
const area='textarea.text-area'
export default {
 kind:'Components',owner:'TextArea',
 contract:"単独利用・Form Field内、未保存、読取専用、選択位置復帰。高さは rows・最小高・利用者の伸縮で決め、単行の操作高を当てない。書体は Text（本文または等幅）。下書き管理は外側",
 attributes:[
  bind(area, "Background", "Color", "backgroundColor", "Base.Structural.Surface.Color"),
  bind(area, "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","ReadOnly":"@Default","Invalid":"Base.Functional.Invalid.Color"}),
  bind(area, "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind(area, "Border", "Style", "borderStyle", "line.solid"),
  bind(area, "Container", "Radius", "borderRadius", "Base.Interactive.Control.Radius"),
  bind(area, "Container", "PaddingInline", "paddingInline", "space.field-x"),
  bind(area, "Container", "PaddingBlock", "paddingBlock", "space.cell-y"),
  bind(area, "Container", "MinHeight", "minHeight", "size.long-input"),
  bind(area, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}),
  bind(area, "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color"),
  bind(area, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width")
 ]
} satisfies Definition
