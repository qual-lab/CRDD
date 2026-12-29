import {attr,bind,choose,equals,not,present,type Definition} from '@crdd/design'
/** 折り返す横の並び。 */
const row={Direction:'Horizontal',Align:'Center',Wrap:true} as const
export default {
 kind:'Components',owner:'ToolBar',
 properties:{
  label:{type:'text?',note:'群全体の読み上げ名'},
  groups:{type:'slot[]',note:'操作の意味・可否と、どの操作をどの群に置くかは利用側が決める'},
  end:{type:'slot?',note:'帯の右端へ寄せる群'}
 },
 // 操作群の区切り線は一行の高さに固定する。
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   // 群の中の操作の間隔。
   attr("Group","Gap","Base.Interactive.Control.Gap"),
   attr('Separator.Container','HeightMode','Value.Fixed')
  ]}
 },
 // 操作群を Divider で区切り、末尾の群は右端へ寄せる。幅が足りないときは群ごとに折り返す。
 composition:{part:'Container',of:'@Region',props:{role:choose(present('label'),'Group','None'),label:bind('label')},appearance:row,children:[
  {group:[
   {part:'Separator',of:'Divider.Vertical',when:not(equals('at',0))},
   {part:'Group',of:'@Region',appearance:row,children:[{value:bind('item')}]}
  ],each:{of:bind('groups'),as:'item',index:'at',key:bind('at')}},
  {group:[
   {part:'Spacer',of:'@Region',appearance:{WidthMode:'Fill'}},
   {part:'Group',id:'End',of:'@Region',appearance:row,children:[{value:bind('end')}]}
  ],when:present('end')}
 ]}
} satisfies Definition
