import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'TimelineBar',
 contract:"開始と終了がある期間の帯。範囲内・同じ日（最小幅）・片側へ続く・両側へ続く・全体が前／後ろの外（向きと元の日付の文字）を区別し、幅を負にしない。選択と焦点は行（Tree Item の Timeline）が持つ",
 attributes:[
  bind(".timeline-bar","Bar","Color","backgroundColor","Base.Accent.Default.Color"),
  bind(".timeline-bar","Bar","Height","height","size.period"),
  bind(".timeline-bar","Bar","MinWidth","minWidth","size.timeline-bar-min"),
  bind(".timeline-bar","Bar","Radius","borderRadius","size.period-radius"),
  bind(".timeline-outside","OutsideText","Color","color","Base.Structural.Foreground.Color"),
  // 期間の外へ続く端の切り欠きの深さ。
  bind(".timeline-bar","Notch","Width","--timeline-notch","size.timeline-notch"),
  bind(".timeline-outside","Outside","PaddingInline","paddingInline","Base.Spacing.L2.Size")
 ]
} satisfies Definition
