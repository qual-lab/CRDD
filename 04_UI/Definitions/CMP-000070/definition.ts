import {attr,bind,event,present,str,type Definition} from '@crdd/design'
export default {
 kind:'Components',owner:'FilterBar',
 properties:{
  value:'text',
  shown:'number',
  total:'number',
  label:'text',
  actions:{type:'slot?',note:'区切りの後に置く、一覧への操作群'},
  children:{type:'slot?',note:'追加の条件'},
  keepClear:{type:'boolean?',note:'上に重ねる共通の表示（通知など）に、この帯を覆わせない。送らずに固定した所へ置くときに渡す'}
 },
 events:{
  onChange:{args:['text']},
  reset:{optional:true,note:'検索語と他の条件をまとめて戻す操作。戻す条件がないときは渡さない'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 並びの中で折り返すかを決める、帯の目安の幅。残りの幅まで広がる。
   attr("Bar","WidthBasis","Value.230px"),
   // 検索欄・条件・件数・操作の間隔。
   attr("Bar","Gap","Base.Interactive.Control.Gap"),
   attr('Separator.Container','HeightMode','Value.Fixed')
  ]}
 },
 // 検索語の消去は検索欄の Search 自身が持つ。まとめて戻す操作は、戻す条件があるときだけ利用側が渡す。
 composition:{part:'Bar',of:'@Region',props:{keepClear:bind('keepClear')},appearance:{Direction:'Horizontal',Align:'Center',Wrap:true,WidthMode:'Fill'},children:[
  {part:'Search',of:'TextField.Search',props:{label:bind('label'),value:bind('value'),onChange:event('onChange')}},
  {value:bind('children')},
  {part:'Reset',of:'Button.Secondary',when:present('reset'),props:{onClick:event('reset')},children:[{value:str('Standard.Action.ClearFilter')}]},
  {part:'Count',of:'Count.Primary',props:{value:bind('shown'),total:bind('total')}},
  {group:[{part:'Separator',of:'Divider.Vertical'},{value:bind('actions')}],when:present('actions')}
 ]}
} satisfies Definition
