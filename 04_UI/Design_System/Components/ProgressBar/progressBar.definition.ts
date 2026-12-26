import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'ProgressBar',
 contract:"一つの値の進み具合（Primary）。色の Default／Success／Warning／Error は利用側が決め、100％でも自動で Success にしない。分母がある 0％と算出できない場合を区別する。見出しは既定で棒の左に出し、置き場所から分かるときは隠して読み上げの名前だけに使える。棒は置き場所の幅に伸び、置き場所が棒の長さ（--progress-track）・値の枠の幅（--progress-value）を渡したときはその長さにする。推移や状態の内訳は Line Chart・Bar Chart",
 attributes:[
  bind(".progress-bar-track","Track","Color","backgroundColor","color.track"),
  bind(".progress-bar-track","Track","Height","height","size.progress"),
  bind(".progress-bar-track","Track","Radius","borderRadius","size.period-radius"),
  bind(".progress-bar& .progress-bar-fill","Fill","Color","backgroundColor",{"Default":"Base.Accent.Default.Color","Success":"Base.Functional.Success.Color","Warning":"Base.Functional.Warning.Color","Error":"Base.Functional.Error.Color"}),
  bind(".progress-bar-unavailable","UnavailableText","Color","color","Base.Structural.Muted.Color"),
  bind(".progress-bar","Container","Gap","gap","Base.Spacing.L4.Size"),
  // 利用側が公開入力 trackWidth を渡さないときの棒の最小の長さ。
  bind(".progress-bar-track","Track","MinWidth","--progress-track-min","size.progress-track")
 ]
} satisfies Definition
