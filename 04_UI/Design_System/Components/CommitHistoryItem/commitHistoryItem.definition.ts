import {bind,type Definition} from '../../Contracts/attributes.ts'
// List Item の Primary との差（先頭の縦線と節）だけを持つ。行の余白は List Item の値のまま。
export default {
 kind:'Components',owner:'CommitHistoryItem',
 contract:"コミット履歴の行。List Item の Primary に、先頭（Stretch）の縦線と節、表題の件名、補足の作成者と日時、末尾の ID を置く。縦線は行の全高に描いて行間で切れず、可変の行高でも保ち、選択・Hover で動かない。節は上下の中央。線と節は飾りで読み上げない。分岐・合流の図は持たない",
 attributes:[
  bind(".commit-lane","Line","Width","--commit-line","Base.Structural.Divider.Width","Primary"),
  bind(".commit-lane","Line","Color","--commit-line-color","Base.Accent.Default.Color","Primary"),
  bind(".commit-lane","Lane","Width","--commit-lane","size.commit-lane","Primary"),
  bind(".commit-node","Node","Width","--commit-node","size.commit-node","Primary"),
  bind(".commit-node","Node","Color","backgroundColor","Base.Accent.Default.Color","Primary")
 ]
} satisfies Definition
