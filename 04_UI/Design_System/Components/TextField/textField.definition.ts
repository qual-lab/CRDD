import {bind,type Definition} from '../../Contracts/attributes.ts'
// Primary と Search は外枠を共有する。Search は検索の図柄の色と、図柄の分の文字開始位置だけを持つ。
const both=['Primary','Search'] as const
const field='.field:has(>input)',search='.field[data-variant=Search]:has(>input)'
export default {
 kind:'Components',owner:'TextField',
 contract:"Primary／Search。読取専用はフォーカス・選択でき、無効とは分ける。Invalid は境界の色、Focus は外周一重。Search はブラウザ標準の消去だけを使い、独自の消去を重ねない",
 variants:{"Primary":".field:has(>input)[data-variant=Primary]","Search":".field:has(>input)[data-variant=Search]"},
 attributes:[
  bind(field, "Background", "Color", "backgroundColor", "Base.Structural.Surface.Color", both),
  bind(field, "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","ReadOnly":"@Default","Invalid":"Base.Functional.Invalid.Color"}, both),
  bind(field, "Border", "Width", "borderWidth", "Base.Structural.Divider.Width", both),
  bind(field, "Border", "Style", "borderStyle", "line.solid", both),
  bind(field, "Container", "Radius", "borderRadius", "Base.Interactive.Control.Radius", both),
  bind(field, "Container", "PaddingInline", "paddingInline", "space.field-x", both),
  bind(field, "Container", "Gap", "gap", "space.control-gap", both),
  bind(field, "Container", "Height", "height", "Base.Interactive.Control.Height", both),
  bind(field, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}, both),
  bind(field, "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color", both),
  bind(field, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width", both),
  bind(search+">svg", "SearchIcon", "Color", "color", "Base.Structural.Muted.Color", "Search")
 ]
} satisfies Definition
