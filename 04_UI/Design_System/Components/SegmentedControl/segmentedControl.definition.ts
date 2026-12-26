import {bind,type Definition} from '../../Contracts/attributes.ts'
// Primary と Compact は外寸と項目の余白だけが違う。色・境界・角丸・内側の余白は Primary の値を Compact が参照する。
const both=['Primary','Compact'] as const
const compact='.segments[data-variant=Compact]'
export default {
 kind:'Components',owner:'SegmentedControl',
 contract:"Primary（日／週など標準の操作高）／Compact（名称列の幅など小さい寸法）。排他選択、選択した面の塗りと太字、無効候補の除外、Focus は対象の項目に一重",
 variants:{"Primary":".segments[data-variant=Primary]","Compact":".segments[data-variant=Compact]"},
 attributes:[
  bind(".segments","Container","Height","height","Base.Interactive.Control.Height","Primary"),
  bind(compact,"Container","Height","height","size.segment-compact","Compact"),
  // 外枠の面（Track）と項目の面（Background）は部位を分け、項目の状態ごとの値を外枠の値で隠さない。
  bind(".segments","Track","Color","backgroundColor","Base.Structural.Raised.Color",both),
  bind(".segments","Border","Width","borderWidth","Base.Structural.Divider.Width",both),
  bind(".segments","Border","Style","borderStyle","line.solid",both),
  bind(".segments","Border","Color","borderColor","Base.Structural.Outline.Color",both),
  bind(".segments","Container","Radius","borderRadius","Base.Interactive.Control.Radius",both),
  bind(".segments","Container","PaddingInline","paddingInline","space.segment-inset",both),
  bind(".segments","Container","PaddingBlock","paddingBlock","space.segment-inset",both),
  bind(".segments","Container","Gap","gap","space.segment-gap",both),
  bind(".segments span","Option","PaddingInline","paddingInline","space.segment-x","Primary"),
  bind(compact+" span","Option","PaddingInline","paddingInline","space.segment-compact-x","Compact"),
  bind(".segments span","Option","Radius","borderRadius","size.segment-radius",both),
  bind(".segments label& span","Option","Opacity","opacity",{Default:"effect.visible",Disabled:"effect.option-disabled"},both),
  bind(".segments label& span","Background","Color","backgroundColor",{Default:"color.clear",Hover:"Base.Interactive.ItemHover.Color",Pressed:"@Hover",Disabled:"@Default",Selected:"Base.Accent.Default.Color",SelectedHover:"@Selected",SelectedPressed:"@Selected",SelectedDisabled:"@Selected"},both),
  bind(".segments label& span","Text","Color","color",{Default:"Base.Structural.Foreground.Color",Selected:"Base.Structural.Canvas.Color"},both),
  bind(".segments span","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",both),
  bind(".segments span","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color",both),
  bind(".segments span","FocusRing","Offset","outlineOffset","Base.Interactive.Focus.Offset",['Primary','Compact'])
 ]
} satisfies Definition
