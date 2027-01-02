import type {DependencyNodeMethods as Methods} from '@ui/Standard/DependencyNode'
import {all,attr,bind,type Definition,not,present,event,raised,solid} from '@crdd/design'
export default {
 kind:'Components',owner:'DependencyNode',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  meta:'slot?',
  selected:'boolean?',
  downstream:'boolean?',
  focused:{type:'boolean',default:false,note:'Tab で入る項目か'},
  description:'text?',
  disabled:'boolean?'
 },
 events:{
  onSelect:{optional:true},
  onKey:{optional:true,args:['text','boolean','boolean'],returns:'boolean?'}
 },
 methods:{
  focus:{public:true,note:'項目へ焦点を移す',run:({children}:Methods)=>{children.Card?.focus();children.Container.reveal()}}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Meta","Fill",solid("Base.Structural.Secondary.Color")),
   // 未選択の後続の枠。Card の強調の枠（Emphasis）へ渡す。選択中は Card の選択の表示を優先する。
   attr('Meta','FontSize','Base.Typography.XXSmall.FontSize'),
   attr('Meta','LineHeight','Base.Typography.XXSmall.LineHeight'),
   attr("Meta","Gap","Base.Spacing.L3.Size"),
   attr('Card.Container','HeightMode','Value.Fill'),
   attr('Card.Content.Container','PaddingInline','Value.12px'),
   attr('Card.Content.Container','PaddingBlock','Value.7px'),
   attr('Card.Content.Container','Gap','Value.3px'),
   attr('Card.Emphasis','Fill',solid("Opacity(Base.Interactive.Indicator.Color,65%)")),
   attr('Name','Fill',solid("Base.Structural.Foreground.Color")),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 // 置いた大きさいっぱいの Card。選択・無効・焦点は Card が描き、名前は2行までで、全文は触れたときに示す。
 composition:{part:'Container',of:'@Region',appearance:{WidthMode:'Fill',HeightMode:'Fill'},children:[
  {part:'Full',of:'Tooltip.Primary',props:{label:bind('label')},children:[{part:'Card',of:'Container.Card',omit:[{parts:["Header","HeaderDivider","Footer","FooterDivider","VerticalBar","HorizontalBar","Content.Container.Scroll","Content.Container.Scrollbar"],reason:"選べる Card は本文だけを持ち、スクロールしない"}],
   props:{selectable:true,selected:bind('selected'),disabled:bind('disabled'),emphasized:all('downstream',not('selected')),tabStop:bind('focused'),description:bind('description'),onSelect:event('onSelect'),onKey:event('onKey',raised(0),raised(1),raised(2))},
   children:[
    {part:'Meta',of:'@Region',when:present('meta'),appearance:{Direction:'Horizontal',Align:'Stretch',Justify:'SpaceBetween'},children:[{value:bind('meta')}]},
    {part:'Label',of:'Text.BodyLarge',props:{lines:'Two',role:'Strong'},children:[{part:'Name',of:'@Text',children:[{value:bind('label')}]}]}
   ]}]}
 ]},
 contrast:[
  // 選択中は、選択中の面に合わせた別の色で描く。
  {front:'Meta',back:'Card.Background',without:'Selected'}
 ]
} satisfies Definition
