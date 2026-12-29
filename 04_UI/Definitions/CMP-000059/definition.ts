import {attr,bind,choose,type Definition,equals} from '@crdd/design'
export default {
 kind:'Components',owner:'Legend',
 types:{SeriesColor:{id:'text',label:'text',color:'Color'}},
 properties:{
  label:'text',
  children:'slot'
 },
 styles:{
  'Primary, Vertical, Spread':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap")
  ]}
 },
 // 項目は Legend Item を子に置く。並べ方の違い（横・縦・両端）は Variant が持つ。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},
  appearance:choose(equals('variant','Vertical'),{Align:'Start'},{Direction:'Horizontal',Wrap:true,Align:'Center',Justify:choose(equals('variant','Spread'),'SpaceBetween')}),children:[{slot:'children',id:'Content'}]}
} satisfies Definition
