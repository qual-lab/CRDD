import {bind,type Definition} from '../../Contracts/attributes.ts'
// Primary は組としての間隔だけを持つ。Item は図柄（Icon）だけで、色は置き場所の行の文字色を受け継ぐため Token を持たない。ボタンの寸法・状態・焦点は Icon Button（Primary）の Token をそのまま使い、ここで上書きしない。
export default {
 kind:'Components',owner:'ExpansionControl',
 contract:"Primary：すべて展開・すべて折り畳みの Icon Button の組。可否とイベントは利用側が渡し、押せないときは実際の無効にする。Item：行ごとの開閉の図柄（閉じて右・開いて下）。開閉の状態と処理は行が持ち、label と toggle を渡すと開閉の Icon Button になる",
 attributes:[
  bind(".expansion-control[data-variant=Primary]","Container","Gap","gap","space.tight-gap","Primary")
 ]
} satisfies Definition
