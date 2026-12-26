import {bind,type Definition} from '../../Contracts/attributes.ts'
// 項目の面・余白・無効・焦点は Radio Button が持つ。Radio Group は外枠・余白・見出しとエラーの色だけを持つ。
export default {
 kind:'Components',owner:'RadioGroup',
 contract:"候補再取得、現在版、選択変更、グループ単位の操作。親の責任は排他制御（name の範囲）、候補消失の通知と再選択、グループのエラー",
 attributes:[
  bind(".radio", "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","Invalid":"Base.Functional.Invalid.Color"}),
  bind(".radio", "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind(".radio", "Border", "Style", "borderStyle", "line.solid"),
  bind(".radio", "Container", "Radius", "borderRadius", "Base.Structural.Surface.Radius"),
  bind(".radio", "Container", "PaddingInline", "paddingInline", "space.cell-x"),
  bind(".radio", "Container", "PaddingBlock", "paddingBlock", "space.cell-x"),
  bind(".radio", "Container", "Gap", "gap", "space.tight-gap"),
  bind(".radio>small:not([role=alert])", "Description", "Color", "color", "Base.Structural.Muted.Color"),
  bind(".radio>[role=alert]", "Message", "Color", "color", "Base.Functional.Invalid.Color")
 ]
} satisfies Definition
