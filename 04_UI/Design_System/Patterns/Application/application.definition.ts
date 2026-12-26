import {bind,type Definition} from '../../Contracts/attributes.ts'
// 配置だけを持つ。帯の面・境界・幅・高さは各バー（Title Bar・Function Bar）が持ち、ここから子の外観を指定しない。
// Variant：Base は上・横の帯と主領域の配置、Workbench は Base の配置を使い Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる。主領域の余白は Base の値を Workbench が別名で参照する（配置と値を複製しない）。
export default {
 kind:'Patterns',owner:'Application',
 contract:"Base：横の帯は左端の全高、上の帯は残りの幅、主領域は残りの全体。画面全体は送らず、狭い幅では横の帯を外す。Workbench：利用側は Title Bar の中身（leading・trailing）と機能の一覧（items・secondary・profile・select）を渡し、Application が Base の上の帯に Title Bar、横の帯に Function Bar と現在のブランドのロゴを組み立てる。狭い幅では Function Bar とロゴを外し、同じ一覧（管理・本人の入口を含む）を Title Bar のメニューから選ぶ。画面名・権限・業務データ・遷移の判定・幅の閾値と、各バーの外観は持たない",
 variants:{"Base":".workspace[data-variant=Base]","Workbench":".workspace[data-variant=Workbench]"},
 attributes:[
  bind(".workspace>.zone-main","Main","PaddingBlock","paddingBottom","space.frame-y",["Base","Workbench"]),
  bind(".workspace>.zone-main", "Main", "PaddingInline", "paddingInline", "space.frame-x",["Base","Workbench"])
 ]
} satisfies Definition
