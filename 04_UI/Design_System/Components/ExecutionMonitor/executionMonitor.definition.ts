import {bind,type Definition} from '../../Contracts/attributes.ts'
// 入口は帯の上に置き、置いた場所の文字色（currentColor）を受け継ぐ。Hover・Pressed・開いた状態の面は、受け継いだ色に掛ける割合（Overlay）で描く。
// 件数の色は帯の上（入口）と面の上（一覧）で役割が違うため、別の部位に分ける。置き場所（Title Bar など）の要素は参照しない。
const trigger='.execution-monitor-trigger'
export default {
 kind:'Components',owner:'ExecutionMonitor',
 contract:"Primary のみ。実行中・判断待ちの件数を帯に示す入口と、作業領域ごとの実行の一覧。PC は Popover、狭い幅は全面の Dialog で開き、閉じると入口へ焦点を戻す。行は List Item で組み、作業領域・Task・試行を区別して利用側へ渡す。取得中・取得不能・閲覧範囲外を 0 件にしない。一覧の取得・権限・行き先の決定は注入",
 attributes:[
  bind(trigger,"Overlay","Opacity","--execution-monitor-overlay",{"Default":"effect.none","Hover":"effect.current-hover","Pressed":"effect.current-press","Expanded":"@Hover"}),
  bind(trigger,"Border","Color","borderColor","color.chrome-edge"),
  bind(trigger,"Border","Width","borderWidth","Base.Structural.Divider.Width"),
  bind(trigger,"Border","Style","borderStyle","line.solid"),
  bind(trigger,"Container","Radius","borderRadius","Base.Interactive.Control.Radius"),
  bind(trigger,"Container","Height","minHeight","Base.Interactive.Control.Height"),
  bind(trigger,"FocusRing","Color","outlineColor","Base.Interactive.FocusOnBand.Color"),
  bind(trigger,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width"),
  bind(trigger+" .execution-monitor-count[data-state=Running]","Running","Color","color","color.chrome-good"),
  bind(trigger+" .execution-monitor-count[data-state=Waiting]","Waiting","Color","color","color.chrome-warn"),
  bind(".execution-monitor-panel","Container","Gap","rowGap","Base.Spacing.L4.Size"),
  bind(".execution-monitor-summary","Summary","Gap","columnGap","Base.Spacing.L4.Size"),
  bind(".execution-monitor-value[data-state=Running],.execution-monitor-state[data-state=Running]","RunState","Color","color","Base.Functional.Success.Color"),
  bind(".execution-monitor-value[data-state=Waiting],.execution-monitor-state[data-state=Waiting]","WaitState","Color","color","Base.Functional.Warning.Color"),
  bind(".execution-monitor-detail","Detail","Gap","columnGap","Base.Spacing.L3.Size"),
  bind(".execution-monitor-note","Note","Color","color","Base.Structural.Muted.Color"),
  bind(".execution-monitor-trigger","FocusRing","Offset","outlineOffset","Base.Interactive.FocusInset.Offset"),
  bind(":is(.execution-monitor-ids,.execution-monitor-elapsed)","Meta","Gap","gap","Base.Spacing.L1.Size")
 ]
} satisfies Definition
