import {attr,bind,concat,equals,event,not,all,present,str,style,type Definition,type Str,solid} from '@crdd/design'
import type {AttentionItemProps as Props,Due} from '@ui/Workbench/AttentionItem'
const dueNames:Readonly<Record<Due,Str>>={Overdue:str('Workbench.Attention.Overdue'),Today:str('Workbench.Attention.DueToday'),Later:str('Workbench.Attention.DueLater')}
// List Item の Detailed との差（期限の3段階の色）だけを持つ。
export default {
 kind:'Components',owner:'AttentionItem',
 types:{Due:['Overdue','Today','Later']},
 properties:{
  due:{type:'Due',note:'期限の段階。判断は利用側が持つ'},
  deadline:{type:'text',note:'期限の表示'},
  references:{type:'text[]',default:[],note:'参照 ID（表示用）。先頭が行の対象、続く ID がその元（例：宿題 ID、元議題 ID）'},
  title:'text',
  supporting:'text?',
  requester:{type:'text?',note:'依頼元。宿題など、誰から依頼されたかを示すときだけ渡す'},
  chevron:{type:'boolean',default:false,note:'押すと別の画面へ移る行だけ true'},
  selected:'boolean?',
  disabled:'boolean?',
  dueName:{type:'str',get:({due}:Pick<Props,'due'>)=>dueNames[due],note:'期限の段階の名前。色だけに頼らず、読み上げでも伝える'}
 },
 events:{
  onSelect:{optional:true,args:['Press']}
 },
 styles:{
  Primary:{extends:{from:'ListItem.Detailed',parts:['@Frame.Base'],reason:'外枠は部位 Row が引き受ける'},tokens:[
   attr("Due","Fill",{"Overdue":solid("Base.Functional.Error.Color"),"Today":solid("Base.Functional.Warning.Color"),"Later":solid("Base.Structural.Secondary.Color")},{kinds:true}),
   attr('OverdueLabel.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
   attr('Due.Text','FontWeight','Base.Typography.Regular.FontWeight')
  ]}
 },
 composition:{
  part:'Row',of:'ListItem.Detailed',root:true,
  props:{
   title:bind('title'),chevron:bind('chevron'),selected:bind('selected'),onSelect:event('onSelect'),
   disabled:bind('disabled')
  },
  slots:{
   overline:[
    // 期限切れは太字。
    {part:'Deadline',of:'@Text',props:{kind:{Due:bind('due')}},appearance:{Fill:style('Due.Fill')},children:[
     {part:'Stage',of:'@Text',props:{spoken:true},children:[{value:concat(bind('dueName'),'　')}]},
     {part:'OverdueLabel',of:'Text.BodyMedium',when:equals('due','Overdue'),children:[{value:bind('deadline')}]},
     {part:'Due',of:'Text.BodyMedium',when:not(equals('due','Overdue')),children:[{value:bind('deadline')}]}
    ]},
    {part:'References',of:'@Text',when:present('references'),children:[
     {part:'Dot',of:'@Text',props:{decorative:true},children:[{value:' · '}]},
     {group:[
      {group:[
       {part:'Arrow',of:'@Text',props:{decorative:true},children:[{value:' ← '}]},
       {part:'Origin',of:'@Text',props:{spoken:true},children:[{value:concat(str('Workbench.Attention.Origin'),' ')}]}
      ],when:not(equals('index',0))},
      {part:'Item',of:'@Text',props:{lines:'Keep'},children:[{part:'Reference',of:'Identifier.Primary',props:{value:bind('id')}}]}
     ],each:{of:bind('references'),as:'id',index:'index',key:concat(bind('id'),bind('index'))}}
    ]}
   ],
   supporting:[
    {value:str('Workbench.Attention.Requester',{requester:bind('requester')}),when:present('requester')},
    {value:'　',when:all(present('requester'),present('supporting'))},
    {value:bind('supporting'),when:present('supporting')}
   ]
  }
 },
 contrast:[
  {front:['Due','Reference.Text'],back:'Row.Background'}
 ]
} satisfies Definition
