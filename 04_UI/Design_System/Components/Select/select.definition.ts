import {bind,type Definition} from '../../Contracts/attributes.ts'
// Variant と描き方の対応は Select.tsx の selectVariants。Primary・Compact は入力欄の枠、Plain は枠なしで前景色を受け継ぐ。開いた一覧はどれも独自のメニュー。
// Compact は外枠を Primary と共有し、内側の余白だけを持つ。文字は Text（Primary は BodyLarge、Compact は BodyMedium）が持つ。
const native=['Primary','Compact'] as const
const field='.field:has(>.select-trigger)',compact='.field[data-variant=Compact]:has(>.select-trigger)'
const plain='.select-plain'
export default {
 kind:'Components',owner:'Select',
 contract:"Primary（標準の入力）／Compact（条件・表示方向など狭い場所）／Plain（枠なし・背景透明・前景色を継承し、帯の上や本文中に置く）。開いた一覧はどれも独自のメニュー（開閉・現在値・無効候補。Plain は管理への移動も持つ）。図柄・種別の Badge は外側で組む。管理コマンドと値変更を分け、権限・並び順を再現",
 variants:{"Primary":".field:has(>.select-trigger)[data-variant=Primary]","Compact":".field:has(>.select-trigger)[data-variant=Compact]","Plain":".select-plain"},
 attributes:[
  bind(field, "Background", "Color", "backgroundColor", {"Default":"Base.Structural.Surface.Color","Hover":"Base.Interactive.ItemHover.Color"}, native),
  bind(field, "Border", "Color", "borderColor", {"Default":"Base.Structural.Outline.Color","Invalid":"Base.Functional.Invalid.Color"}, native),
  bind(field, "Border", "Width", "borderWidth", "Base.Structural.Divider.Width", native),
  bind(field, "Border", "Style", "borderStyle", "line.solid", native),
  bind(field, "Container", "Radius", "borderRadius", "Base.Interactive.Control.Radius", native),
  bind(field, "Container", "Height", "height", "Base.Interactive.Control.Height", native),
  bind(field, "Container", "PaddingInline", "paddingInline", "space.field-x", "Primary"),
  bind(compact, "Container", "PaddingInline", "paddingInline", "space.compact-field-x", "Compact"),
  bind(field, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}, native),
  bind(field, "FocusRing", "Color", "outlineColor", "Base.Interactive.Focus.Color", native),
  bind(field, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width", native),
  // Plain。枠と通常の背景を持たず、前景色を受け継ぐ。面（Overlay）と焦点の枠（FocusRing）は受け継いだ色に掛ける割合で、色そのものは置いた場所が決める。
  bind(plain, "Overlay", "Opacity", "--select-plain-overlay", {"Default":"effect.none","Hover":"effect.current-hover","Pressed":"effect.current-press","Disabled":"@Default","Expanded":"@Hover"}, "Plain"),
  bind(plain, "Container", "Radius", "borderRadius", "Base.Interactive.Control.Radius", "Plain"),
  bind(plain, "Container", "MinHeight", "minHeight", "Base.Interactive.Control.Height", "Plain"),
  bind(plain, "Container", "PaddingInline", "paddingInline", "space.cell-x", "Plain"),
  bind(plain, "Container", "PaddingBlock", "paddingBlock", "space.cell-y", "Plain"),
  bind(plain, "Container", "Gap", "gap", "space.tight-gap", "Plain"),
  bind(plain, "Container", "Opacity", "opacity", {"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"}, "Plain"),
  bind(plain, "FocusRing", "Opacity", "--select-plain-ring", "effect.visible", "Plain"),
  bind(plain, "FocusRing", "Width", "outlineWidth", "Base.Interactive.Focus.Width", "Plain"),
  bind(".select-plain","FocusRing","Offset","outlineOffset","Base.Interactive.FocusInset.Offset","Plain")
 ]
} satisfies Definition
