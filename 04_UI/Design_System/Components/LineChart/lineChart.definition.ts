import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'LineChart',
 contract:"折れ線の図。複数の系列（計画は破線、実績は実線）、観測日、目盛・単位・終点の値の文字（直接の名前）。欠測は 0 で結ばず、実績を観測日より先へ延ばさない。文字は図の幅で拡大縮小しない。系列の色は自動配色か意味色。0件・取得失敗は State View",
 attributes:[
  bind(".line-chart","Line","Width","--line-width","size.chart-line-highlight"),
  bind(".line-chart","DashedLine","Width","--line-dashed-width","size.chart-line"),
  bind(".line-chart","Point","Width","--line-point","size.chart-point"),
  bind(".line-chart","Point","Color","--line-point-ring","Base.Structural.Surface.Color"),
  bind(".line-chart-gridline","GridLine","Color","stroke","Base.Structural.Divider.Color"),
  bind(".line-chart-axis","Axis","Color","stroke","Base.Structural.Divider.Color"),
  bind(".line-chart-observed","ObservedLine","Color","stroke","Base.Structural.Muted.Color"),
  bind(".line-chart text","TickLabel","Color","fill","Base.Structural.Muted.Color"),
  bind(".line-chart","TickLabel","FontSize","--line-text","Base.Typography.XXSmall.FontSize"),
  bind(".line-chart-datalabel","DataLabel","Color","fill","Base.Structural.Foreground.Color"),
  bind(".line-chart","Container","Gap","gap","Base.Spacing.L4.Size")
 ]
} satisfies Definition
