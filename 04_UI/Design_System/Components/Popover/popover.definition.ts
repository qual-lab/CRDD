import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Popover',
 contract:"起点、端回避、外側、Esc、フォーカス復帰。スマホの全面表示は別に確認",
 attributes:[
  bind(".options","Plane","Blur","--blur","Base.Structural.Backdrop.Blur"),
  bind(".options","Plane","Shadow","boxShadow","Base.Structural.Floating.Shadow"),
  bind(".options", "Background", "Color", "backgroundColor", "Base.Structural.Floating.Color"),
  bind(".options", "Text", "Color", "color", "Base.Structural.Foreground.Color"),
  bind(".options", "Border", "Color", "borderColor", "Base.Structural.Outline.Color"),
  bind(".options", "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind(".options", "Border", "Style", "borderStyle", "line.solid"),
  bind(".options", "Container", "Radius", "borderRadius", "Base.Structural.Floating.Radius"),
  bind(".options", "Container", "PaddingInline", "paddingInline", "space.popover-x"),
  bind(".options", "Container", "PaddingBlock", "paddingBlock", "space.popover-y"),
  // 浮遊面の幅の下限・上限と、画面の端に残す間隔。固定表示ではボタンとの間を空ける。
  bind(".options","Container","MinWidth","--options-min","size.popover-min"),
  bind(".options","Container","MaxWidth","--options-max","size.popover-max"),
  bind(".options","Edge","MarginInline","--options-edge","Base.Spacing.L3.Size"),
  bind(".options[data-pinned]","Pinned","MarginBlock","marginTop","Base.Spacing.L2.Size")
 ]
} satisfies Definition
