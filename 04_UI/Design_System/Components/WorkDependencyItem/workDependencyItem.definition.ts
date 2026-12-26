import {bind,pass,type Definition} from '../../Contracts/attributes.ts'
// 進み具合は Progress Bar をそのまま置き、棒の長さと数値の幅だけを Progress Bar の公開入力（trackWidth・valueWidth）で渡す。Progress Bar の中の要素は指定しない。
export default {
 kind:'Components',owner:'WorkDependencyItem',
 contract:"Milestone・Objective。依存関係の表示のまとまりの見出し。Tree Item の Base の中で Identifier・名称・状態（Badge の Dot）・進み具合（Progress Bar）・件数・判断待ちの印の順に並べる。Group の Variant と Accordion は使わない。見出しの選択と開閉は Tree Item が分け、開いたときの依存の図は利用側が行の下に置く。進み具合の値・文言と状態の意味は利用側が渡し、算出できない値を 0% にしない。遷移・判定を持たない",
 attributes:[
  bind(".work-dependency-item","Container","Gap","columnGap","Base.Spacing.L6.Size"),
  bind(".work-dependency-item-meta","Meta","Gap","columnGap","Base.Spacing.L6.Size"),
  // 名称は幅 0 から伸び、この幅までは省略して右の並びを同じ行に保つ。
  bind(".work-dependency-item-name","Name","MinWidth","minWidth","size.work-name-min"),
  // 状態・進み具合の値・判断待ちの枠の幅。行をまたいで列を揃えるため、状態名（一時停止中）・値（10 / 10 タスク）・判断待ち（判断待ち 99）の最長に合わせる。
  bind(".work-dependency-item-status","Status","MinWidth","minWidth","size.work-status"),
  pass("ProgressBar.valueWidth","ProgressValue","Width","size.work-value"),
  bind(".work-dependency-item-attention","Attention","MinWidth","minWidth","size.work-attention"),
  pass("ProgressBar.trackWidth","ProgressTrack","Width","size.work-progress"),
  bind(".work-dependency-item-count","Count","Color","color","Base.Structural.Muted.Color"),
  bind(".work-dependency-item-attention","Attention","Color","color","Base.Functional.Warning.Color"),
  bind(".work-dependency-item[data-level=Milestone] .work-dependency-item-name","Name","Color","color","Base.Structural.Strong.Color")
 ]
} satisfies Definition
