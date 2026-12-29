import {attr,bind,concat,event,style,type Definition,solid} from '@crdd/design'
import type {CommitHistoryItemScope as Scope} from '@ui/Workbench/CommitHistoryItem'
// List Item の Primary との差（先頭の縦線と節）だけを持つ。行の余白は List Item の値のまま。
export default {
 kind:'Components',owner:'CommitHistoryItem',
 properties:{
  title:{type:'text',note:'コミットの件名'},
  author:'text',
  when:'text',
  id:'text',
  selected:'boolean',
  disabled:'boolean?',
  round:{type:'number',get:({styles}:Scope)=>styles.Node.Width,note:'節の高さ。幅と同じにして円にする'},
  start:{type:'number',get:({styles}:Scope)=>(styles.Lane.Width-styles.Line.Width)/2,note:'縦線を列の中央に置く位置'}
 },
 events:{
  onSelect:{args:['Press']}
 },
 styles:{
  Primary:{extends:{from:'ListItem.Primary',parts:['@Frame.Base'],reason:'外枠は部位 Row が引き受ける'},tokens:[
   attr("Line","Width","Base.Structural.Divider.Width"),
   attr("Line","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"}),
   attr("Lane","Width","Value.14px"),
   attr("Node","Width","Value.8px"),
   attr("Node","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"})
  ]}
 },
 composition:{
  part:'Row',of:'ListItem.Primary',root:true,omit:[{parts:["Chevron"],reason:"別の画面へ移る行ではない"}],
  props:{
   title:bind('title'),supporting:concat(bind('author'),'　',bind('when')),leadingAlign:'Stretch',
   selected:bind('selected'),onSelect:event('onSelect'),disabled:bind('disabled')
  },
  slots:{
   // 履歴の縦線は行の全高、節は上下の中央。
   leading:[{part:'Lane',of:'@Region',props:{decorative:true},appearance:{HeightMode:'Fill',Align:'Center',Justify:'Center'},children:[
    {part:'Line',of:'@Region',appearance:{Position:'Absolute',Left:{value:bind('start'),unit:'px'},Top:0,Bottom:0,Width:style('Line.Width')}},
    {part:'Node',of:'@Region',appearance:{Height:{value:bind('round'),unit:'px'},Radius:{value:50,unit:'%'}}}
   ]}],
   trailing:[{part:'Identifier',of:'Identifier.Primary',props:{value:bind('id')}}]
  }
 }
} satisfies Definition
