import type {ExpansionControlScope as Scope} from '@ui/Standard/ExpansionControl'
import {all,attr,bind,choose,type Definition,equals,not,present,event,solid,str} from '@crdd/design'
// Primary は組としての間隔だけを持つ。Item は図柄（Icon）だけで、その色だけを持つ。ボタンの寸法・状態・焦点は Icon Button（Primary）の Token をそのまま使い、ここで上書きしない。
/** それ自体が開閉の操作になる条件。 */
const operates=all(equals('variant','Item'),present('label'),present('onToggle'))
export default {
 kind:'Components',owner:'ExpansionControl',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text?',
  canExpand:{type:'boolean',default:true,variants:['Primary']},
  canCollapse:{type:'boolean',default:true,variants:['Primary']},
  expanded:{type:'boolean',variants:['Item']},
  disabled:{type:'boolean?',variants:['Item']},
  glyph:{type:'IconKey',get:({expanded}:Scope)=>expanded?'down':'right'}
 },
 events:{
  onExpand:{variants:['Primary']},
  onCollapse:{variants:['Primary']},
  onToggle:{optional:true,variants:['Item'],note:'名前と一緒に渡すと、それ自体が開閉の操作になる'}
 },
 styles:{
  Primary:{tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap")
  ]},
  // 開閉は、行や見出しの主な情報を妨げない補足の操作。
  Item:{tokens:[
   attr("Trigger","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true}),
   attr("Glyph","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true})
  ]},
  'Item, Primary':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}}
 },
 // Primary は、すべての開閉の組。Item は行ごとの図柄で、名前と処理を渡したときだけ、それ自体が開閉の操作になる。
 composition:{part:'Container',of:'@Region',props:{role:choose(equals('variant','Primary'),'Group','None'),label:choose(equals('variant','Primary'),bind('label')),decorative:all(equals('variant','Item'),not(operates))},
  appearance:{Direction:'Horizontal',Align:'Center',Flow:'Inline',WidthMode:'Hug'},
  children:[
   {group:[
    {part:'Button',id:'Expand',of:'IconButton.Primary',props:{label:str('Standard.Action.ExpandAll'),disabled:not('canExpand'),onClick:event('onExpand')},children:[{part:'Icon',id:'ExpandIcon',of:'Icon.Small',props:{icon:'expand-all'}}]},
    {part:'Button',id:'Collapse',of:'IconButton.Primary',props:{label:str('Standard.Action.CollapseAll'),disabled:not('canCollapse'),onClick:event('onCollapse')},children:[{part:'Icon',id:'CollapseIcon',of:'Icon.Small',props:{icon:'collapse-all'}}]}
   ],when:equals('variant','Primary')},
   {part:'Trigger',of:'IconButton.Primary',when:operates,omit:[{parts:['@Frame.Base'],reason:'大きさ・位置・変形・透明度は、部品自身の属性で指定する'}],props:{label:bind('label'),expanded:bind('expanded'),disabled:bind('disabled'),onClick:event('onToggle')},children:[{part:'Icon',id:'TriggerIcon',of:'Icon.Small',props:{icon:bind('glyph')}}]},
   {part:'Glyph',of:'Icon.Small',when:all(equals('variant','Item'),not(operates)),props:{icon:bind('glyph')}}
  ]}
} satisfies Definition
