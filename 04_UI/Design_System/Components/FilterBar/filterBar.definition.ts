import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'FilterBar',
 contract:"通常はパネル外、列ごとに絞り込む場合は列内。検索欄・条件・まとめて戻す操作・件数・区切りの後の操作群を並べて折り返す。検索語の消去は検索欄の×、条件をまとめて戻すのはフィルター解除（利用側が渡す）。条件の意味と適用処理は外",
 attributes:[
  bind(".filters>.count", "Count", "Color", "color", "Base.Structural.Muted.Color"),
  bind(".zone-filter", "Filter", "MarginBlock", "marginBottom", "space.section-y")
 ]
} satisfies Definition
