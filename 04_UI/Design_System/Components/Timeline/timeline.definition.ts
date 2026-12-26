import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Timeline',
 contract:"Tree を時間の軸へ広げる。行は Tree と同じ可視行で、名称の領域と時間の領域が同じ ID・高さ・順序で並び、どちらを押しても選択する。日・週・全期間、今日、前後の移動、名称の幅 S／M／L、すべて展開。見出し（月・日・曜日、今日の印、週の境）は上に、名称は左に残す。期間・期限・節目・未設定・範囲外を区別する",
 attributes:[
  bind(".timeline-tools","Tools","Gap","--timeline-gap","space.control-gap"),
  bind(".timeline-tools","Tools","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".timeline-axis","Axis","MinHeight","minHeight","size.timeline-axis"),
  // 見出しは上と左に残るため、半透明の Raised を不透明な Canvas に重ねて下の行や日付を透かさない。
  bind(".timeline-axis","Axis","Color","--timeline-axis-color","Base.Structural.Raised.Color"),
  bind(".timeline-axis","AxisBase","Color","--timeline-axis-base","Base.Structural.Canvas.Color"),
  bind(".timeline-axis","TickLabel","Color","color","Base.Structural.Muted.Color"),
  bind(".timeline-axis","Divider","Color","borderBottomColor","Base.Structural.Divider.Color"),
  bind(".timeline-corner","Corner","Color","borderInlineEndColor","Base.Structural.Outline.Color"),
  bind(".timeline-corner","Corner","Width","borderInlineEndWidth","Base.Structural.Divider.Width"),
  bind(".timeline-date[data-today=true]","Today","Color","backgroundColor","Base.Accent.Default.Color"),
  bind(".timeline-date[data-today=true]","TodayText","Color","color","Base.Structural.Canvas.Color"),
  bind(".timeline-today","TodayLine","Color","borderInlineStartColor","Base.Functional.Warning.Color"),
  bind(".timeline-today","TodayLine","Style","borderInlineStartStyle","line.dashed"),
  bind(".timeline-today","TodayLine","Width","borderInlineStartWidth","Base.Structural.Divider.Width"),
  bind(".timeline-canvas","GridLine","Color","--timeline-grid","Base.Structural.Divider.Color"),
  bind(".timeline-canvas","Weekend","Color","--timeline-weekend","color.muted-tint"),
  bind(".timeline-canvas","WeekLine","Color","--timeline-week-line","Base.Structural.Outline.Color"),
  bind(".timeline-canvas","GridLine","Width","--timeline-grid-width","Base.Structural.Divider.Width"),
  bind(".timeline-date","WeekLine","Width","borderInlineStartWidth","Base.Structural.Divider.Width"),
  bind(".timeline-axis","Divider","Width","borderBottomWidth","Base.Structural.Divider.Width"),
  bind(".timeline-unset","UnsetText","Color","color","Base.Structural.Muted.Color"),
  // 週の表示の1日の幅と、日の目盛りの最小幅。部品は描画の前にこの値を読んで目盛りを計算する。
  bind(".timeline-scroll","WeekDay","Width","--timeline-week-day","size.timeline-week"),
  bind(".timeline-scroll","Tick","MinWidth","--timeline-tick-min","size.timeline-tick-min"),
  bind(".timeline-period","Period","Gap","gap","Base.Spacing.L2.Size"),
  bind(".timeline-corner","Corner","Gap","gap","Base.Spacing.L2.Size"),
  bind(".timeline-corner","Corner","PaddingInline","paddingInline","space.cell-x"),
  bind(".timeline-month","Month","ColumnGap","columnGap","Base.Spacing.L4.Size"),
  bind(".timeline-date","Date","LineHeight","lineHeight","text.date-line"),
  bind(".timeline-canvas[data-unit=week] .timeline-date","WeekDate","PaddingInline","paddingInline","Base.Spacing.L2.Size"),
  bind(".timeline-all","All","PaddingInline","paddingInline","space.cell-x"),
  bind(".timeline-unset","Unset","PaddingInline","paddingInline","Base.Spacing.L3.Size")
 ]
} satisfies Definition
