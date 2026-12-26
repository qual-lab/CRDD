import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Tooltip',
 contract:"Hover／Focus、遅延・端回避・Esc。アイコンの読み上げ名を別に保持",
 attributes:[
  bind(".hint", "Background", "Color", "backgroundColor", "Base.Structural.Floating.Color"),
  bind(".hint", "Text", "Color", "color", "Base.Structural.Strong.Color"),
  bind(".hint", "Border", "Color", "borderColor", "Base.Structural.Outline.Color"),
  bind(".hint", "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind(".hint", "Border", "Style", "borderStyle", "line.solid"),
  bind(".hint", "Container", "Radius", "borderRadius", "Base.Structural.Floating.Radius"),
  bind(".hint", "Container", "PaddingInline", "paddingInline", "space.button-x"),
  bind(".hint", "Container", "PaddingBlock", "paddingBlock", "space.hunk-y"),
  bind(".hint", "Text", "FontSize", "fontSize", "text.nav"),
  bind(".hint", "Text", "LineHeight", "lineHeight", "text.leading-title"),
  bind(".hint", "Text", "FontFamily", "fontFamily", "Base.Typography.Sans.FontFamily"),
  bind(".hint","Container","MaxWidth","--hint-max","size.tooltip-max"),
  bind(".hint","Text","FontWeight","fontWeight","Base.Typography.Regular.FontWeight")
 ]
} satisfies Definition
