import {bind,type Definition} from '../../Contracts/attributes.ts'
const card='.container[data-variant=Card]',cardContent='.container-content[data-variant=Card]'
const panel='.container[data-variant=Panel]',panelContent='.container-content[data-variant=Panel]'
const header=panel+'>.container-header',footer=panel+'>.container-footer'
export default {
 kind:'Components',owner:'Container',
 contract:"Primary（素の配置）・Card（情報のまとまり、選べるかは任意）・Panel（作業領域）。見出し・本文・下部の三領域で、与えない領域は余白・線を描かない。上下の境界は Divider、外枠は Container が持つ。見出し・下部は固定し、本文だけがスクロールする。向き・揃え・間隔・余白・大きさを指定し、間隔と余白の既定は Variant・領域ごとに持つ",
 attributes:[
  // Primary は枠・背景・余白を持たず、並べる間隔だけを持つ。
  bind(".container-content[data-variant=Primary]","Content","Gap","--cc-gap","Base.Spacing.L4.Size","Primary"),
  // Card の外枠と面。選べる Card だけが状態を持つ。表示だけの Card の Hover は既定に戻す（container.css）。
  bind(card,"Border","Color","borderColor",{"Default":"color.card-line","Hover":"color.card-over-line"},"Card"),
  // 選択中の枠は通常の枠の色のまま太さだけを変える。外寸を変えないため、通常の太さとの差を内側（::after）に描く（container.css）。
  bind(card,"Border","Width","--card-border",{"Default":"Base.Structural.Divider.Width","Selected":"size.card-selected-line"},"Card"),
  bind(card,"Container","Radius","borderRadius","Base.Interactive.Control.Radius","Card"),
  bind(card,"Plane","Shadow","boxShadow",{"Default":"Base.Structural.Surface.Shadow","Hover":"shadow.card-hover"},"Card"),
  bind(card,"Background","Color","backgroundColor",{"Default":"color.card","Hover":"color.card-over","Pressed":"color.card-over","Selected":"Base.Interactive.Selected.Color","SelectedHover":"Base.Interactive.SelectedHover.Color","SelectedPressed":"@SelectedHover"},"Card"),
  bind(card,"Plane","Opacity","opacity",{"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"},"Card"),
  bind(card,"Text","Color","color","Base.Structural.Foreground.Color","Card"),
  bind(card,"Indicator","Width","--card-marker","size.card-marker","Card"),
  bind(card,"Indicator","Color","--card-mark","Base.Interactive.Indicator.Color","Card"),
  bind(card,"Indicator","Offset","--card-marker-offset","size.card-marker-offset","Card"),
  // 選べる Card の強調の枠（利用側が emphasis で渡す色。Dependency Node の後続など）。選択中は選択の表示を優先する。
  bind(card,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Card"),
  bind(card,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width","Card"),
  bind(cardContent,"Content","Gap","--cc-gap","Base.Spacing.L2.Size","Card"),
  bind(cardContent,"Content","PaddingInline","--cc-x","Base.Spacing.L5.Size","Card"),
  bind(cardContent,"Content","PaddingBlock","--cc-y","Base.Spacing.L5.Size","Card"),
  // Panel の外枠・面と、見出し・下部の帯。選定案の面は見出しに別の地色を敷かない。
  bind(panel,"Background","Color","backgroundColor","color.surface","Panel"),
  bind(panel,"Border","Color","borderColor","Base.Structural.Outline.Color","Panel"),
  bind(panel,"Border","Width","borderWidth","Base.Structural.Divider.Width","Panel"),
  bind(panel,"Container","Radius","borderRadius","Base.Structural.Surface.Radius","Panel"),
  bind(panel,"Plane","Blur","--blur","Base.Structural.Backdrop.Blur","Panel"),
  bind(panel,"Plane","Shadow","boxShadow","Base.Structural.Surface.Shadow","Panel"),
  bind(panel,"Text","Color","color","Base.Structural.Foreground.Color","Panel"),
  bind(header,"HeaderBackground","Color","--ch-bg","color.clear","Panel"),
  bind(header,"Header","Gap","--ch-gap","Base.Spacing.L4.Size","Panel"),
  bind(header,"Header","PaddingInline","--ch-x","space.panel-x","Panel"),
  bind(header,"Header","PaddingBlock","--ch-y","space.strip-y","Panel"),
  // 見出しの選択件数（旧 Panel の SelectionCount を移した）。見出しの名前と行の高さをそろえる。
  bind(header+" .count.selection","SelectionCount","Color","color","Base.Structural.Muted.Color","Panel"),
  bind(header+" .count.selection[data-text]","SelectionCount","LineHeight","lineHeight","text.leading-title","Panel"),
  bind(footer,"FooterBackground","Color","backgroundColor","color.clear","Panel"),
  bind(footer,"Footer","Gap","--cf-gap","Base.Spacing.L4.Size","Panel"),
  bind(footer,"Footer","PaddingInline","--cf-x","space.panel-x","Panel"),
  bind(footer,"Footer","PaddingBlock","--cf-y","space.strip-y","Panel"),
  // 下部との境界は操作枠と同じ強さ（選定案）。見出しとの境界は Divider の既定のまま。
  bind(panel+">.rule:has(+.container-footer)","FooterDivider","Color","backgroundColor","Base.Structural.Outline.Color","Panel"),
  bind(panelContent,"Content","Gap","--cc-gap","Base.Spacing.L4.Size","Panel"),
  bind(panelContent,"Content","PaddingInline","--cc-x","space.panel-x","Panel"),
  bind(panelContent,"Content","PaddingBlock","--cc-y","Base.Spacing.L9.Size","Panel"),
  bind(panelContent,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Panel")
 ]
} satisfies Definition
