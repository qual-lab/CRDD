import {bind,type Definition} from '../../Contracts/attributes.ts'
// 4つの Variant に共通の属性は Primary の値を他が別名で参照する。
const all=['Primary','Grouped','Stacked','PercentStacked'] as const
export default {
 kind:'Components',owner:'BarChart',
 contract:"棒の図（旧 Distribution Bar を一般化）。Primary／Grouped／Stacked／PercentStacked、横・縦の向き。系列の色は元の系列集合に対する ID の位置で自動配色（Semantic/Base/Data/Primary/Color から生成）し、意味色は系列ごとに指定できる。欠測は 0 と区別して描かない。軸（Axis・GridLine・TickLabel）・値の文字（DataLabel）・溝（Track）は指定。凡例とは独立。0件・取得失敗は State View、すべて 0 は溝だけを描く。円グラフは持たない",
 variants:{"Primary":".bar-chart[data-variant=Primary]","Grouped":".bar-chart[data-variant=Grouped]","Stacked":".bar-chart[data-variant=Stacked]","PercentStacked":".bar-chart[data-variant=PercentStacked]"},
 attributes:[
  bind(".bar-chart","Container","Gap","--bar-gap","space.control-gap",all),
  bind(".bar-chart","Bar","Height","--bar-thickness","size.bar",all),
  bind(".bar-chart","ThinBar","Height","--bar-thin","size.bar-thin",all),
  bind(".bar-chart-band","Bar","Radius","borderRadius","size.bar-radius",all),
  bind(".bar-chart","Track","Color","--bar-track","Base.Structural.Divider.Color",all),
  bind(".bar-chart","GridLine","Color","--bar-grid","Base.Structural.Divider.Color",all),
  bind(".bar-chart","GridLine","Width","--bar-grid-width","Base.Structural.Divider.Width",all),
  bind(".bar-chart-ticklabel","TickLabel","Color","color","Base.Structural.Muted.Color",all),
  bind(".bar-chart-label","AxisLabel","Color","color","Base.Structural.Foreground.Color",all),
  bind(".bar-chart-datalabel","DataLabel","Color","color","Base.Structural.Muted.Color",all),
  // 横向きの名前・値と棒の間、縦軸の目盛りの文字の場所、横軸の目盛りの文字の高さ、縦向きの描画の高さ。
  bind(".bar-chart","Label","ColumnGap","--bar-label-gap","Base.Spacing.L6.Size",['Primary','Grouped','Stacked','PercentStacked']),
  bind(".bar-chart","Axis","Width","--bar-axis","size.bar-axis",['Primary','Grouped','Stacked','PercentStacked']),
  bind(".bar-chart","Tick","Height","--bar-tick","size.bar-tick",['Primary','Grouped','Stacked','PercentStacked']),
  bind(".bar-chart","Plot","Height","--bar-chart-height","size.bar-chart-height",['Primary','Grouped','Stacked','PercentStacked']),
  bind(".bar-chart[data-orientation=vertical] .bar-chart-ticklabel","TickLabel","PaddingInline","paddingInlineEnd","Base.Spacing.L2.Size",['Primary','Grouped','Stacked','PercentStacked'])
 ]
} satisfies Definition
