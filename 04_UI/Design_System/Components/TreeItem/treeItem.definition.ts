import {bind,type Definition} from '../../Contracts/attributes.ts'
// 4つの Variant に共通の属性は Primary の値を他が別名で参照する。行の高さは Variant ごとに持つ。
// Base は選択の面・状態・焦点の輪を行の部分（.tree-item-line）に描き、行の下の内容には描かない。
const all=['Primary','Grid','Timeline','Base'] as const
const surface=':is(.tree-item:not([data-variant=Base]),.tree-item[data-variant=Base]>.tree-item-line)'
export default {
 kind:'Components',owner:'TreeItem',
 contract:"Primary／Grid／Timeline／Base。階層の一行の深さ・開閉・選択（未選択・選択中 × Default・Hover、焦点は重ねる）。Indent・Disclosure・Content（Grid は Cell、Timeline は NameArea と時間の領域）。開閉は選択しない。葉は開閉を出さず名称の開始位置を揃える。選択は背景と左端の印で示し、文字の色・太さは変えない。名称・状態などの内容は利用側が渡す。Base は行の中の配置と、開いたときに行の下に出す内容を利用側が渡す",
 variants:{"Base":".tree-item[data-variant=Base]","Primary":".tree-item[data-variant=Primary]","Grid":".tree-item[data-variant=Grid]","Timeline":".tree-item[data-variant=Timeline]"},
 attributes:[
  bind(".tree-item[data-variant=Primary]","Container","MinHeight","minHeight","size.row-min","Primary"),
  bind(".tree-item[data-variant=Grid]","Container","MinHeight","minHeight","size.tree-row","Grid"),
  bind(".tree-item[data-variant=Timeline]","Container","MinHeight","minHeight","size.timeline-row","Timeline"),
  bind(".tree-item[data-variant=Base]>.tree-item-line","Container","MinHeight","minHeight","size.row-min","Base"),
  bind(".tree-item[data-variant=Base]>.tree-item-line","Container","PaddingInline","paddingInline","space.cell-x","Base"),
  bind(".tree-item[data-variant=Base]>.tree-item-line","Container","PaddingBlock","paddingBlock","space.cell-y","Base"),
  bind(".tree-item:not([data-variant=Timeline],[data-variant=Base])","Container","PaddingInline","paddingInline","space.cell-x",['Primary','Grid']),
  bind(".tree-item:not([data-variant=Timeline],[data-variant=Base])","Container","PaddingBlock","paddingBlock","space.cell-y",['Primary','Grid']),
  bind(".tree-item[data-variant=Grid]","Container","ColumnGap","columnGap","space.tight-gap","Grid"),
  // Grid の名称の領域は押せる範囲として上下に余白を持つ（選定版の名称ボタンの上下余白と同じ値）。
  bind(".tree-item[data-variant=Grid] .tree-item-content","Content","PaddingBlock","paddingBlock","space.cell-y","Grid"),
  bind(".tree-item","Indent","Width","--tree-indent","size.tree-indent",all),
  bind(".tree-item","Disclosure","Width","--tree-toggle","size.tree-toggle",all),
  bind(".tree-item-toggle","Disclosure","Color","color","Base.Structural.Muted.Color",all),
  bind(surface,"Background","Color","--tree-bg",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Selected":"Base.Interactive.Selected.Color","SelectedHover":"Base.Interactive.SelectedHover.Color"},all),
  bind(".tree-item","Text","Color","color","Base.Structural.Foreground.Color",all),
  bind(surface,"Indicator","Width","--tree-marker","size.marker",all),
  bind(surface,"Indicator","Color","--tree-mark","Base.Interactive.Indicator.Color",all),
  bind(surface,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color",all),
  bind(surface,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",all),
  // Timeline の名称の領域は横に移動しても読めるよう、背景を不透明にし、時間の領域との境に線を置く。
  bind(".tree-item[data-variant=Timeline]","NameArea","Color","--tree-name-base","Base.Structural.Canvas.Color","Timeline"),
  bind(".tree-item[data-variant=Timeline]","NameArea","PaddingInline","--tree-name-x","space.cell-x","Timeline"),
  bind(".tree-item[data-variant=Timeline]","Divider","Color","--tree-divider","Base.Structural.Outline.Color","Timeline"),
  bind(".tree-item-toggle","Disclosure","MinHeight","minHeight","size.tree-toggle-hit",['Base','Primary','Grid','Timeline']),
  bind(".tree-item[data-variant=Timeline]","Divider","Width","--tree-divider-width","Base.Structural.Divider.Width","Timeline"),
  // Base の焦点の線は行の内側に描く（行の境界と重ねない）。
  bind(".tree-item[data-variant=Base]","FocusRing","Offset","--tree-focus-inset","size.tree-focus-inset","Base"),
  bind(".tree-item[data-variant=Timeline]","RowDivider","Color","borderBottomColor","Base.Structural.Divider.Color","Timeline"),
  bind(".tree-item[data-variant=Timeline]","RowDivider","Width","borderBottomWidth","Base.Structural.Divider.Width","Timeline")
 ]
} satisfies Definition
