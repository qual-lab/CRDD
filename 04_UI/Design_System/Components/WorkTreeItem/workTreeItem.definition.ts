import {bind,type Definition} from '../../Contracts/attributes.ts'
// Primary／Grid／Timeline は自身の Variant（data-variant）。置き場所の Tree Item・Tree Grid の要素は参照しない。
// 共通の値は Primary に置き、Grid・Timeline は別名で参照する。Grid だけの値（名称と Identifier の間、Identifier の行の高さ）は Grid にだけ置く。
const all=['Primary','Grid','Timeline'] as const
export default {
 kind:'Components',owner:'WorkTreeItem',
 contract:"Primary／Grid／Timeline。計画と作業の一行の内容。Tree Item の中で名称・Identifier・状態（Badge の Dot）・補足を組み立てる。Variant は利用側が置く行に合わせて明示し（既定 Primary）、行の中の表現だけを変える。絞り込みで親が見えないときは親の表示を前に置く。状態の名前と意味、補足の文言は利用側が渡し、遷移・判定を持たない",
 variants:{"Primary":".work-tree-item[data-variant=Primary]","Grid":".work-tree-item[data-variant=Grid]","Timeline":".work-tree-item[data-variant=Timeline]"},
 attributes:[
  bind(".work-tree-item-meta","Meta","Color","color","Base.Structural.Muted.Color",all),
  bind(".work-tree-item[data-level=Milestone] .work-tree-item-name","Name","Color","color","Base.Structural.Strong.Color",all),
  // 列を持つ行（Grid）では、選定版と同じく名称と Identifier の間を空け、Identifier の行の高さを確保する。
  // 書体（MonoSmall）の共通の行の高さは変えず、この部品の中だけで持つ。
  bind(".work-tree-item[data-variant=Grid]","Container","RowGap","rowGap","space.work-meta-gap","Grid"),
  bind(".work-tree-item[data-variant=Grid] .work-tree-item-meta","Meta","MinHeight","minHeight","size.work-meta-line","Grid"),
  bind(".work-tree-item-meta","Meta","ColumnGap","columnGap","Base.Spacing.L3.Size",['Primary','Grid','Timeline'])
 ]
} satisfies Definition
