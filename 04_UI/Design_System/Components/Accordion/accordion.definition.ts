import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Accordion',
 contract:"Primary。Single（一つずつ）・Multiple（複数同時）。開いている集合を安定した ID で取得・外部から設定・復元し、個別と全体を開閉する（Single は全展開なし）。一括の操作のボタンは利用側の Tool Bar に置く。見出しの選択と開閉を分ける",
 attributes:[
  bind(".accordion","Text","Color","color","Base.Structural.Foreground.Color")
 ]
} satisfies Definition
