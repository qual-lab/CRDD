import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Dialog',
 contract:"見出し・内容・任意操作、Esc・復帰・未保存保護",
 attributes:[
  bind("dialog","Plane","Blur","--blur","Base.Structural.Backdrop.Blur"),
  bind("dialog","Plane","Shadow","boxShadow","Base.Structural.Floating.Shadow"),
  bind("dialog", "Background", "Color", "backgroundColor", "Base.Structural.Floating.Color"),
  bind("dialog", "Text", "Color", "color", "Base.Structural.Foreground.Color"),
  bind("dialog>strong[data-text]", "Title", "LineHeight", "lineHeight", "text.leading"),
  bind("dialog", "Border", "Color", "borderColor", "Base.Structural.Outline.Color"),
  bind("dialog", "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind("dialog", "Border", "Style", "borderStyle", "line.solid"),
  bind("dialog", "Container", "Radius", "borderRadius", "Base.Structural.Surface.Radius"),
  bind("dialog", "Container", "PaddingInline", "paddingInline", "space.dialog-x"),
  bind("dialog", "Container", "PaddingBlock", "paddingBlock", "space.panel-y")
 ]
} satisfies Definition
