import {attr,bind,choose,concat,equals,event,not,style,type Definition,solid} from '@crdd/design'
import type {CommitHistoryItemScope as Scope} from '@ui/Workbench/CommitHistoryItem'
/** 一段の表示か。 */
const single=equals('variant','Compact'),double=not(single)
/** 一段の末尾に並べる欄。幅を決め、どの行でも同じ位置にそろえる。長い値を省いたときも、次の欄との間を空ける。 */
const column=(part:string,value:string,width:number)=>({part,of:'@Region',when:single,appearance:{WidthMode:'Fixed',Width:{value:width,unit:'em'},PaddingInlineEnd:style('Author.PaddingInlineEnd')},children:[{part:`${part}Text`,of:'Text.BodySmall',props:{tone:'Secondary',lines:'One'},children:[{value:bind(value)}]}]})
// Primary は二段（件名・作成者と日時）、Compact は一段（件名・作成者・日時・ハッシュ）。どちらを使うかは、一覧の実際の幅から置く側が選ぶ。
// 一段では幅に入らない文字を省くため、件名・作成者・日時の全体をツールチップで示す。
// List Item との差（先頭の縦線と節）だけを持つ。行の余白は、二段では List Item の値のまま使い、一段では詰める。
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
  Primary:{extends:{from:'ListItem.Primary',parts:['@Frame.Base'],reason:'外枠は部位 Row が引き受ける'}},
  Compact:{extends:{from:'ListItem.Primary',parts:['@Frame.Base'],reason:'外枠は部位 Row が引き受ける'},tokens:[
   attr('Row.Container','PaddingBlock','Base.Structural.Cell.PaddingBlock'),
   // 作成者・日時の欄の、次の欄との間。
   attr('Author','PaddingInlineEnd','Value.8px')
  ]},
  'Primary, Compact':{tokens:[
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
   leadingAlign:'Stretch',lineSpacing:choose(single,'Tight'),divided:single,
   selected:bind('selected'),onSelect:event('onSelect'),disabled:bind('disabled')
  },
  slots:{
   // 履歴の縦線は行の全高、節は上下の中央。
   leading:[{part:'Lane',of:'@Region',props:{decorative:true},appearance:{HeightMode:'Fill',Align:'Center',Justify:'Center'},children:[
    {part:'Line',of:'@Region',appearance:{Position:'Absolute',Left:{value:bind('start'),unit:'px'},Top:0,Bottom:0,Width:style('Line.Width')}},
    {part:'Node',of:'@Region',appearance:{Height:{value:bind('round'),unit:'px'},Radius:{value:50,unit:'%'}}}
   ]}],
   title:[{part:'TitleTip',of:'Tooltip.Primary',when:double,props:{label:bind('title')},children:[{part:'Subject',of:'@Text',props:{lines:'One'},children:[{value:bind('title')}]}]}],
   children:[{part:'LineTip',of:'Tooltip.Primary',when:single,props:{label:concat(bind('title'),'　',bind('author'),'　',bind('when'))},children:[{part:'Subject',id:'SubjectLine',of:'Text.BodyMedium',props:{lines:'One',weight:'Medium'},children:[{value:bind('title')}]}]}],
   supporting:[{part:'Origin',of:'@Text',when:double,props:{lines:'One'},children:[{value:concat(bind('author'),'　',bind('when'))}]}],
   trailing:[
    column('Author','author',7),column('When','when',10),
    {part:'Identifier',of:'Identifier.Primary',props:{value:bind('id'),essential:true}}
   ]
  }
 }
} satisfies Definition
