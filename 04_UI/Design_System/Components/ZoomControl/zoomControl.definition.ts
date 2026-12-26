import {bind,type Definition} from '../../Contracts/attributes.ts'
// 組としての間隔だけを持つ。ボタンと選択欄の寸法・状態・焦点は Icon Button（Primary）と Select（Compact）の Token をそのまま使い、ここで上書きしない。
export default {
 kind:'Components',owner:'ZoomControl',
 contract:"縮小・倍率の選択・拡大・全体表示の組。対象・倍率・許容範囲・イベントは利用側が渡し、下限・上限では該当する操作だけを実際の無効にする",
 attributes:[
  bind(".zoom-control","Container","Gap","gap","space.tight-gap")
 ]
} satisfies Definition
