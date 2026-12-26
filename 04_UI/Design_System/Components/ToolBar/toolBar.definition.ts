import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'ToolBar',
 contract:"操作群・区切り・折返しの配置。群は Divider で区切り、末尾の群は右端へ寄せる。操作の意味と処理は利用側",
 attributes:[
  bind(".command-row","Container","Gap","gap","space.control-gap")
 ]
} satisfies Definition
