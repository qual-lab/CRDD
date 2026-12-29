import type {MenuMethods as Methods} from '@ui/Standard/Menu'
import {attr,bind,event,type Definition} from '@crdd/design'
// 開閉・外枠・Esc・押した操作への戻りは、置く側（Popover など）が持つ。
const ways:Readonly<Record<string,string>>={ArrowDown:'Next',ArrowUp:'Previous',Home:'First',End:'Last'}
export default {
 kind:'Components',owner:'Menu',
 properties:{
  children:'slot',
  floating:{type:'boolean',condition:'Layer'}
 },
 methods:{
  move:{args:['text'],returns:'boolean?',run:({children}:Methods,key:string)=>{
   const way=ways[key]
   return !!way&&children.Container.enter(way)
  }},
  arrive({floating,children}:Methods){if(floating)children.Container.enter('Current')}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap")
  ]}
 },
 // 項目の間は上下・Home・End で移る。無効な項目は飛ばし、端の次は反対の端へ回る。重ねて開いたときだけ、いまの項目（なければ最初の使える項目）へ焦点を置く。
 composition:{part:'Container',of:'@Region',props:{onKey:event('move'),watch:bind('floating'),onSettled:event('arrive')},children:[{value:bind('children')}]}
} satisfies Definition
