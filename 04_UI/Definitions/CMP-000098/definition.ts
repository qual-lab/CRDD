import {attr,bind,choose,equals,str,type Definition,solid} from '@crdd/design'
// 件数。文の形は製品の文言、書式は Text、色は自身の Token が持つ。
export default {
 kind:'Components',owner:'Count',
 properties:{
  mode:{type:'text',of:['Shown','Selected'],default:'Shown',note:'何を数えるか。Shown は総数のうち表示中、Selected は総数のうち選択中'},
  value:{type:'number',note:'数えた件数。0件も示す'},
  total:{type:'number',note:'総数'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Secondary.Color"))
  ]}
 },
 // 件数が変わったことは、操作を妨げずに読み上げる。
 composition:{part:'Container',of:'@Region',props:{role:'Status'},appearance:{Direction:'Horizontal',Flow:'Inline'},children:[
  {part:'Label',of:'Text.BodySmall',children:[{value:choose(equals('mode','Selected'),str('Standard.Selection.Count',{selected:bind('value'),total:bind('total')}),str('Standard.Count.Shown',{shown:bind('value'),total:bind('total')}))}]}
 ]}
} satisfies Definition
