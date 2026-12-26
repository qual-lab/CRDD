import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Board',
 contract:"列の並びと横スクロール。列の幅は見える列の数（列の最小幅から算出）で等分し、各列は独立して縦にスクロールする。狭い幅では列を縦に積み、列の開閉で読み、選択中のカードへ戻る。列の名前・順序・カードは利用側が渡す。ドラッグ操作を持たない",
 attributes:[
  bind(".board","Container","Gap","--board-gap","space.control-gap"),
  bind(".board-tools","Tools","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".board","Column","MinWidth","--board-column","size.board-column")
 ]
} satisfies Definition
