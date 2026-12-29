import type {FunctionBarScope as Scope} from '@ui/Standard/FunctionBar'
import {any,attr,bind,type Definition,event,present,solid,str,style} from '@crdd/design'
// 帯の面・文字・右端の境界と幅・上下の余白は Function Bar 自身が持つ。Application は配置だけを持ち、帯の外観を親から指定しない。
// 現在地の印・面は各項目の Icon Button（Navigation）が持ち、ここでは上書きしない。
export default {
 kind:'Components',owner:'FunctionBar',
 types:{FunctionItem:{id:'text',label:'text',icon:'IconKey',current:'boolean?',disabled:'boolean?'}},
 properties:{
  label:{type:'text',default:str('Standard.Navigation.Functions')},
  logo:'slot?',
  items:'FunctionItem[]',
  secondary:{type:'FunctionItem[]',default:[]},
  profile:'slot?',
  lower:{type:'boolean',get:({secondary}:Scope)=>secondary.length>0,note:'下部の機能があるか'}
 },
 events:{
  onSelect:{args:['text']}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 左上のロゴの表示枠だけの角丸。画像素材・プロフィールの Avatar・現在地の印には広げない。
   attr("Logo","Radius","Value.6px"),
   attr("Plane","Blur","Base.Structural.Backdrop.Blur"),
   attr("Background","Fill",solid("Base.Structural.PanelSurface.Color")),
   attr("Text","Fill",solid("Base.Structural.OnBand.Color")),
   attr("Border","Fill",solid("Base.Structural.BandDivider.Color"),{side:"InlineEnd"}),
   attr("Border","Width","Base.Structural.Divider.Width",{side:"InlineEnd"}),
   attr("Container","Width","Value.56px"),
   attr("Container","PaddingBlock","Value.8px"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Signature","MinHeight","Value.32px")
  ]}
 },
 // 上からロゴ、主要な機能、下部の機能、プロフィール。下部は、余りの高さで下端へ寄せる。
 composition:{part:'Container',of:'@Region',props:{role:'Navigation',label:bind('label')},appearance:{Direction:'Vertical',Align:'Center',MinHeight:0},children:[
  {part:'Signature',of:'@Region',when:present('logo'),appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Overflow:'Clip',Radius:style('Logo.Radius')},children:[{value:bind('logo')}]},
  {part:'Item',of:'IconButton.Navigation',each:{of:bind('items'),as:'x',key:bind('x.id')},
   props:{label:bind('x.label'),current:bind('x.current'),disabled:bind('x.disabled'),onClick:event('onSelect',bind('x.id'))},children:[{part:'Icon',of:'Icon.Small',props:{icon:bind('x.icon')}}]},
  {part:'Spacer',of:'@Region',when:any('lower',present('profile')),props:{decorative:true},appearance:{HeightMode:'Fill'}},
  {part:'Item',id:'LowerItem',of:'IconButton.Navigation',when:bind('lower'),each:{of:bind('secondary'),as:'y',key:bind('y.id')},
   props:{label:bind('y.label'),current:bind('y.current'),disabled:bind('y.disabled'),onClick:event('onSelect',bind('y.id'))},children:[{part:'Icon',id:'LowerIcon',of:'Icon.Small',props:{icon:bind('y.icon')}}]},
  {value:bind('profile')}
 ]},
 contrast:[
  {role:'Base.Structural.OnBand.Color',back:'Background',name:'帯の文字',kind:'text'},
  {role:'Base.Interactive.FocusOnBand.Color',back:'Background',name:'帯の上の焦点の線',kind:'graphic'}
 ]
} satisfies Definition
