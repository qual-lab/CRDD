import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Divider',
 contract:"Horizontal（水平）・Vertical（垂直）、Default のみ。長さは Fill・Fixed。色と太さは共通の区切り線を別名で参照し、前後の間隔は親の gap が持つ。装飾の線で、操作用の境界（Splitter）と区別する",
 variants:{"Horizontal":".rule[data-orientation=Horizontal]","Vertical":".rule[data-orientation=Vertical]"},
 attributes:[
  bind(".rule","Line","Color","backgroundColor","Base.Structural.Divider.Color",["Horizontal","Vertical"]),
  bind(".rule","Line","Width","--rule-width","Base.Structural.Divider.Width",["Horizontal","Vertical"])
 ]
} satisfies Definition
