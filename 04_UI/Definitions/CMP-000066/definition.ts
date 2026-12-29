import {attr,bind,event,raised,type Definition,solid} from '@crdd/design'
import type {AccordionMethods as Methods,AccordionScope as Scope} from '@ui/Standard/Accordion'
export default {
 kind:'Components',owner:'Accordion',
 types:{
  AccordionMode:['Single','Multiple'],
  AccordionEntry:{id:'text',title:'slot',supplement:'slot?',count:'slot?',actions:'slot?',disabled:'boolean?',body:'slot'}
 },
 properties:{
  items:'AccordionEntry[]',
  mode:{type:'AccordionMode',default:'Multiple',note:'Single は一つずつ、Multiple は複数を同時に開く'},
  trigger:{type:'AccordionItem.AccordionTrigger',default:'Header'},
  expanded:{type:'text[]?',requires:['onExpandedChange'],excludes:['defaultExpanded'],note:'開いている項目の ID。渡すと、利用側が集合を持つ'},
  defaultExpanded:{type:'text[]?',note:'部品が集合を持つときの初期値'},
  own:{type:'text[]',state:true,initial:({mode,defaultExpanded=[]}:Pick<Scope,'mode'|'defaultExpanded'>)=>mode==='Single'?defaultExpanded.slice(0,1):defaultExpanded},
  open:{type:'text[]',get:({expanded,own}:Scope)=>expanded??own,note:'いま開いている項目の ID'},
  rows:{get:({items,open}:Scope)=>items.map(item=>({item,expanded:open.includes(item.id)}))},
  // 無効の項目は、一括でも開閉しない。
  enabled:{type:'text[]',get:({items}:Scope)=>items.filter(i=>!i.disabled).map(i=>i.id)},
  fixed:{type:'text[]',get:({open,enabled}:Scope)=>open.filter(id=>!enabled.includes(id)),note:'開いたままにする無効の項目'}
 },
 events:{
  onExpandedChange:{optional:true,args:['text[]']}
 },
 methods:{
  get:{public:true,returns:'text[]',note:'開いている項目の ID',run:({open}:Methods)=>open},
  set:{public:true,args:['text[]'],note:'開く項目を ID で決める。Single は最後の ID だけを残す',run({mode,expanded,setOwn,onExpandedChange}:Methods,ids:readonly string[]){
   const next=mode==='Single'?ids.slice(-1):[...ids]
   if(!expanded)setOwn(next)
   onExpandedChange?.(next)
  }},
  expandAll:{public:true,note:'無効でない項目をすべて開く。Single は一度に一つだけ開くため、何もしない',run({mode,fixed,enabled,set}:Methods){if(mode==='Multiple')set([...new Set([...fixed,...enabled])])}},
  collapseAll:{public:true,note:'無効でない項目をすべて閉じる',run({fixed,set}:Methods){set(fixed)}},
  turn:{args:['text','boolean'],note:'一つの項目の開閉',run({open,set}:Methods,id:string,opened:boolean){const rest=open.filter(x=>x!==id);set(opened?[...rest,id]:rest)}}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Foreground.Color"))
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{kind:bind('mode')},children:[{
  part:'Item',of:'AccordionItem.Primary',omit:[{parts:['Region.Footer','Region.FooterDivider'],reason:'項目は下部を受けない'}],
  each:{of:bind('rows'),as:'row',key:bind('row.item.id')},
  props:{
   title:bind('row.item.title'),supplement:bind('row.item.supplement'),count:bind('row.item.count'),actions:bind('row.item.actions'),
   trigger:bind('trigger'),disabled:bind('row.item.disabled'),expanded:bind('row.expanded'),onExpandedChange:event('turn',bind('row.item.id'),raised(0))
  },
  children:[{value:bind('row.item.body')}]
 }]}
} satisfies Definition
