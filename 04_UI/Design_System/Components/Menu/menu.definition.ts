import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Menu',
 contract:"項目の並び・間隔・キーボードでの移動。開閉・外枠・Esc・押した操作への戻りは押す側（Popover）が持つ。浮く面で開いたときの最初の焦点は現在値、なければ最初の有効な項目。上下・Home・End は無効な項目を飛ばす",
 attributes:[
  bind(".cmd-menu","Container","Gap","gap","space.tight-gap")
 ]
} satisfies Definition
