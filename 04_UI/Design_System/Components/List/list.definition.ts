import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'List',
 contract:"Primary／Section。集合・順序・グループ・選択の方式を持つ。選択なし・単一・複数は利用側が指定する振る舞いで Variant ではない。範囲選択・グループ内の一括選択・絞り込み外の選択の区別を共通に持つ。Section はグループの見出し（名前・件数・補足・開閉）とグループ内の字下げを持ち、件数は絞り込み中に表示件数と総数を示す。0件の表示（State View）は利用側が渡し、畳んだグループを0件と扱わない",
 variants:{"Primary":".list-body[data-variant=Primary]","Section":".list-body[data-variant=Section]"},
 attributes:[
  bind(".list-body","Text","Color","color","Base.Structural.Foreground.Color",['Primary','Section']),
  bind(".list-body[data-variant=Section] .list-section-items","Items","PaddingInline","--list-indent","space.section-indent","Section"),
  bind(".list-section-header","HeaderBackground","Color","backgroundColor",{"Default":"Base.Structural.Raised.Color","Hover":"Base.Interactive.ItemHover.Color","Pressed":"@Hover"},"Section"),
  // 見出しの左は、項目の選択の印の幅を足して、Primary の項目の文字の先頭とそろえる。
  bind(".list-section-header","Header","PaddingBlock","paddingBlock","space.item-y","Section"),
  bind(".list-section-header","Header","PaddingInline","--list-header-x","space.item-x","Section"),
  bind(".list-section-header","HeaderIndent","Width","--list-header-mark","size.marker","Section"),
  bind(".list-section-header","Header","Gap","columnGap","space.tight-gap","Section"),
  bind(".list-section-count","Count","Color","color","Base.Structural.Muted.Color","Section"),
  bind(".list-section-header","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Section"),
  bind(".list-section-header","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width","Section")
 ]
} satisfies Definition
