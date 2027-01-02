import {any,attr,bind,choose,equals,present,type Definition,solid} from '@crdd/design'
export default {
 kind:'Components',owner:'StateView',
 types:{StateKind:['Empty','NoResults','Unselected','Loading','Failure','Denied','Offline']},
 properties:{
  kind:{type:'StateKind',note:'どの状態で出すかは利用側が決める'},
  message:{type:'slot',note:'必須の文言。状態の名前を見出しにして重複させない'},
  description:'slot?',
  icon:'slot?',
  action:{type:'slot?',note:'再試行・条件の解除など。必要なときだけ置く'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Container","PaddingInline","Value.16px"),
   attr("Container","PaddingBlock","Value.16px"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Container","MinHeight","Value.100%")
  ]}
 },
 // 領域の中央に寄せ、高さの決まった場所では領域を埋める。Loading は読み込み中であることを支援技術に伝え、Failure は失敗を通知する。操作の焦点は中の操作が持つ。
 composition:{part:'Container',of:'@Region',
  props:{role:choose(equals('kind','Failure'),'Alert',choose(any(equals('kind','Loading'),equals('kind','NoResults')),'Status')),kind:bind('kind'),busy:equals('kind','Loading')},
  appearance:{Align:'Center',Justify:'Center',TextAlign:'Center'},
  children:[
   {part:'Icon',of:'@Region',when:present('icon'),props:{decorative:true},appearance:{Direction:'Horizontal',Flow:'Inline',Align:'Center'},children:[{value:bind('icon')}]},
   {part:'Message',of:'Text.BodyMedium',props:{role:'Paragraph',lines:'Anywhere'},children:[{value:bind('message')}]},
   {part:'Description',of:'Text.BodyMedium',when:present('description'),props:{role:'Paragraph',lines:'Anywhere'},children:[{value:bind('description')}]},
   {part:'Action',of:'@Region',when:present('action'),appearance:{Direction:'Horizontal',Flow:'Inline',Align:'Center'},children:[{value:bind('action')}]}
  ]
 }
} satisfies Definition
