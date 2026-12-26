import {bind,type Definition} from '../../Contracts/attributes.ts'
// Variant：Base は共通の決まり、SinglePane・SplitPane・ThreePane は Base を受け継いだ配置の構造の違い。
// 狭い幅の間隔は Base の値を受け継ぎ、領域の間の境界は SplitPane の値を ThreePane が受け継ぐ。
export default {
 kind:'Patterns',owner:'MainContent',
 contract:"Base：見出し（Page Header）・画面全体の条件（任意、Filter Bar）・本文の3つの領域、見出しと条件はスクロールしない、領域ごとのスクロール、幅を変えても状態を保つ、狭い幅の方法（Tabs・DrillDown・Stack）。Breakpoint の値は利用側が決める。SinglePane：一つの領域、全幅／幅制限。SplitPane：二つの領域、分割・主のみ・副のみ、独立位置と幅の復元、領域内の上下の分割は別の境界。ThreePane：三つの領域、最小幅を適用、狭い幅は DrillDown を二段重ねる",
 variants:{"Base":".main-content","SinglePane":".single-pane","SplitPane":".division:not(.three)","ThreePane":".three-frame"},
 attributes:[
  bind(".main-content-filter", "Filter", "Gap", "--main-content-filter-gap", "space.section-y",["Base","SinglePane","SplitPane","ThreePane"]),
  bind(".division[data-narrow]", "Gutter", "Gap", "--main-content-gap", "space.panel-gap-x",["Base","SplitPane","ThreePane"]),
  bind(".main-content-switch", "Switch", "Gap", "--main-content-switch-gap", "space.section-y",["Base","SplitPane","ThreePane"]),
  bind(".division", "Boundary", "Gap", "--between", "space.panel-gap-x",["SplitPane","ThreePane"])
 ]
} satisfies Definition
