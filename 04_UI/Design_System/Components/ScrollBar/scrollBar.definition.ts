import {bind,type Definition} from '../../Contracts/attributes.ts'
// 製品の領域（.system）の中のスクロールバー。独自の DOM・ドラッグを持たず、ブラウザー標準のスクロールに見た目だけを与える。
const bar='*::-webkit-scrollbar',track='*::-webkit-scrollbar-track',thumb='*::-webkit-scrollbar-thumb'
export default {
 kind:'Components',owner:'ScrollBar',
 contract:"Vertical・Horizontal。Track は太さと色、Thumb は Default・Hover・Pressed の色と角丸。標準のスクロールを使い、独自の DOM・ドラッグを持たない。焦点はスクロールする本文が持ち、無効の状態は持たない。表示（Auto・Always・Hidden）と方向は Container が決める",
 attributes:[
  bind(bar,"Track","Width","width","size.scroll-bar","Vertical"),
  bind(bar,"Track","Height","height","size.scroll-bar","Horizontal"),
  bind(track+":vertical","Track","Color","backgroundColor","color.clear","Vertical"),
  bind(track+":horizontal","Track","Color","backgroundColor","color.clear","Horizontal"),
  bind(thumb+":vertical","Thumb","Color","backgroundColor",{"Default":"color.thumb","Hover":"color.thumb-over","Pressed":"color.thumb-press"},"Vertical"),
  bind(thumb+":horizontal","Thumb","Color","backgroundColor",{"Default":"color.thumb","Hover":"color.thumb-over","Pressed":"color.thumb-press"},"Horizontal"),
  // つまみだけの角丸。操作の角丸とは独立に変えられる。
  bind(thumb+":vertical","Thumb","Radius","borderRadius","radius.thumb","Vertical"),
  bind(thumb+":horizontal","Thumb","Radius","borderRadius","radius.thumb","Horizontal")
 ]
} satisfies Definition
