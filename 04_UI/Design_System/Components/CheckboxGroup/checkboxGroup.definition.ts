import {bind,type Definition} from '../../Contracts/attributes.ts'
// 項目の面・余白・無効・焦点は Checkbox が持つ。Checkbox Group は外枠・余白・件数とエラーの色だけを持つ。
export default {
 kind:'Components',owner:'CheckboxGroup',
 contract:"複数の項目の選択。0・一部・全件、項目単位の無効、変更できない選択済みを含む件数、グループのエラー",
 attributes:[
  bind(".checks", "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","Invalid":"Base.Functional.Invalid.Color"}),
  bind(".checks", "Border", "Width", "borderWidth", "Base.Structural.Divider.Width"),
  bind(".checks", "Border", "Style", "borderStyle", "line.solid"),
  bind(".checks", "Container", "Radius", "borderRadius", "Base.Structural.Surface.Radius"),
  bind(".checks", "Container", "PaddingInline", "paddingInline", "space.cell-x"),
  bind(".checks", "Container", "PaddingBlock", "paddingBlock", "space.cell-x"),
  bind(".checks", "Container", "Gap", "gap", "space.tight-gap"),
  bind(".checks>small:not([role=alert])", "Count", "Color", "color", "Base.Structural.Muted.Color"),
  bind(".checks>[role=alert]", "Message", "Color", "color", "Base.Functional.Invalid.Color")
 ]
} satisfies Definition
