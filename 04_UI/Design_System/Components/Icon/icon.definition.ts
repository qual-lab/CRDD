import {bind,type Definition} from '../../Contracts/attributes.ts'
const iconVariants=['XXSmall','XSmall','Small','Medium','Large','XLarge','XXLarge'] as const
// 幅と高さは Variant ごとに一つの寸法から作る。寸法は Icon が持ち、Base へ上げない。
export default {
 kind:'Components',owner:'Icon',
 contract:"寸法は XXSmall 12〜XXLarge 48 の7段の Variant だけで決め、数値や文字の大きさから決めない。縦横比を保つ。登録図柄・ブランドの差替え・呼出し側の path・画像を描き、単色は文字色を継承し、原色の図柄は自身の色を保つ。状態を持たない。名前がなければ装飾として読み上げから外す",
 attributes:iconVariants.flatMap(v=>(['Width','Height'] as const).map(p=>bind(".ds-icon[data-variant="+v+"]","Container",p,p.toLowerCase(),"size.icon-"+v.toLowerCase(),v)))
} satisfies Definition
