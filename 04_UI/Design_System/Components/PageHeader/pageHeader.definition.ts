import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'PageHeader',
 contract:"タイトル・表示の切替・右側の操作の3つの領域。中身は差し替え可能で、更新→詳細の開閉→別タブ表示などの並びは利用側が組む。詳細の全幅化は詳細側の操作",
 attributes:[
  bind(".zone-header", "Header", "MinHeight", "minHeight", "size.header-height")
 ]
} satisfies Definition
