import type {AccordionItemMethods as Methods,AccordionItemScope as Scope} from '@ui/Standard/AccordionItem'
import {all,any,attr,bind,choose,type Definition,equals,event,not,present,solid,str} from '@crdd/design'
/** 見出しの名前の範囲の並べ方。間隔は見出しの帯に合わせる。 */
const line={Position:'Static',Direction:'Horizontal',Align:'Baseline',Gap:'Inherit',WidthMode:'Fill',KeepContent:true} as const
/** 図柄の大きさだけを占める。 */
const glyph={WidthMode:'Hug',Flow:'Inline'} as const
/** 名前・補足・件数。 */
const names=(id:string)=>[
 {part:'Title',...(id?{id:id+'Title'}:{}),of:'@Text' as const,props:{lines:'One'},children:[{value:bind('title')}]},
 {part:'Supplement',...(id?{id:id+'Supplement'}:{}),of:'@Text' as const,when:present('supplement'),children:[{value:bind('supplement')}]},
 {part:'Count',...(id?{id:id+'Count'}:{}),of:'@Text' as const,when:present('count'),props:{lines:'Keep'},children:[{value:bind('count')}]}
]
/** 開閉の図柄。帯の始まりか終わりの、どちらか一方に置く。 */
const mark=(at:'Start'|'End')=>{
 const id=(name:string)=>at==='End'?name:at+name,named=(part:string)=>({part,...(at==='End'?{}:{id:at+part})})
 return [
  {...named('Icon'),of:'@Region' as const,when:all(equals('trigger','Header'),equals('disclosure',at)),props:{role:'Hit',decorative:true,disabled:bind('disabled'),onPress:event('toggle')},appearance:glyph,children:[{...named('Disclosure'),of:'ExpansionControl.Item',props:{expanded:bind('opened')}}]},
  {part:'Icon',id:id('IconTrigger'),of:'@Region' as const,when:all(equals('trigger','Icon'),equals('disclosure',at)),props:{role:'Target',controls:'Body'},children:[
   {part:'Disclosure',id:id('Toggle'),of:'ExpansionControl.Item',props:{expanded:bind('opened'),label:choose('opened',str('Standard.Action.Close'),str('Standard.Action.Open')),disabled:bind('disabled'),onToggle:event('toggle')}}]}
 ]
}
export default {
 kind:'Components',owner:'AccordionItem',
 types:{AccordionTrigger:['Header','Icon','None'],AccordionDisclosure:['Start','End']},
 properties:{
  title:'slot',
  supplement:'slot?',
  count:'slot?',
  actions:'slot?',
  footer:'slot?',
  children:'slot',
  trigger:{type:'AccordionTrigger',default:'Header',note:'開閉を受け付ける場所。Header は見出しの名前の範囲全体、Icon は図柄だけ。None は受け付けず、見出しだけを示す'},
  disclosure:{type:'AccordionDisclosure',default:'End',note:'開閉の図柄の位置。Start は名前の前に置き、見出しに操作を並べても、開閉の位置を動かさない'},
  disabled:{type:'boolean?',note:'開閉だけを止める。見出しの操作と、中身の読み取りは止めない'},
  expanded:'boolean?',
  defaultExpanded:{type:'boolean?',note:'部品が開閉を持つときの初期値'},
  memoryId:'text?',
  own:{type:'boolean',state:true,initial:({defaultExpanded}:Pick<Scope,'defaultExpanded'>)=>!!defaultExpanded},
  opened:{type:'boolean',get:({expanded,own}:Scope)=>expanded??own}
 },
 events:{
  onExpandedChange:{optional:true,args:['boolean']}
 },
 methods:{
  focus:{public:true,note:'開閉の操作へ焦点を移す。受け付けないときは、本文へ移す',run:({trigger,children}:Methods)=>{if(trigger==='None')children.Region.focus();else (children.HeaderText??children.IconTrigger??children.StartIconTrigger)?.focus()}},
  reveal:{public:true,note:'見出しが、縦に送る領域の上端へ来るまで送る',run:({children}:Methods)=>children.Container.reveal(0)},
  toggle({disabled,expanded,opened,setOwn,onExpandedChange}:Methods){if(disabled)return;if(expanded===undefined)setOwn(!opened);onExpandedChange?.(!opened)}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 見出しの面・文字の大きさ・間隔・余白は Container の見出し（Region.Header）が持つ。開閉の範囲（TriggerBackground）は見出しの帯の全体を覆う。
   // 開閉の範囲（Header）を指したときの面。見出しの操作の上には重ねない。
   attr("TriggerBackground","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":solid("Base.Interactive.ItemHover.Color")}),
   // 高さ・本文のスクロールも Container の同じ属性へ渡す。スクロールは開いているときだけ効く。
   attr("Container","MinHeight","Value.0"),
   attr("HeaderText","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Disabled":solid("Base.Interactive.Disabled.Color")}),
   attr("HeaderText","FontWeight","Base.Typography.Semibold.FontWeight"),
   attr("Supplement","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Count","Fill",solid("Base.Structural.Secondary.Color")),
   // 件数の行の高さを見出しの名前にそろえる。
   attr("Count","LineHeight","Base.Typography.Heading.LineHeight"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   // 開閉の面を、見出しの面と文字の間に置く。
   attr('Region.Header.Container','ZIndex','Value.0'),
   attr('Region.Header.Background','Fill',solid("Base.Structural.SubtleSurface.Color")),
   attr('Region.Header.Container','Gap','Base.Spacing.L3.Size'),
   attr('Region.Header.Container','PaddingInline','Base.Structural.Panel.PaddingInline'),
   attr('Region.Header.Container','PaddingBlock','Base.Spacing.L3.Size')
  ]}
 },
 // 見出し・本文・下部は Container の領域に置く。閉じている間も、本文は作ったまま見せない。
 // 置き場所が高さを決めたときは、中の枠を同じ高さに収めて、本文だけを送る。
 composition:{part:'Container',of:'@Region',props:{labelledBy:choose(equals('trigger','Header'),'Title','PlainTitle')},appearance:{Tracks:['Fill'],RowTracks:['Fill']},children:[
  {part:'Region',of:'Container.Base',
   appearance:choose(not('opened'),{Content:{Container:{Visibility:'Collapsed'}}}),
   props:{memoryId:bind('memoryId')},
   slots:{
    header:[
     ...mark('Start'),
     // 操作は名前の範囲だが、受ける範囲と面は見出しの帯の全体へ広げる。
     {part:'HeaderText',of:'@Region',when:equals('trigger','Header'),props:{role:'Button',expanded:bind('opened'),controls:'Body',disabled:bind('disabled'),tabStop:true,onPress:event('toggle')},appearance:line,children:[
      {part:'TriggerBackground',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,ZIndex:-1}},
      ...names('')
     ]},
     {part:'HeaderText',id:'PlainHeader',of:'@Region',when:any(equals('trigger','Icon'),equals('trigger','None')),props:{role:'Group',disabled:bind('disabled')},appearance:line,children:names('Plain')},
     {part:'Actions',of:'@Region',when:present('actions'),appearance:{Direction:'Horizontal',Wrap:true,Align:'Center',Gap:'Inherit',WidthMode:'Hug',MaxWidth:{value:100,unit:'%'}},children:[{value:bind('actions')}]},
     ...mark('End')
    ],
    footer:[{value:bind('footer'),when:all('opened',present('footer'))}]
   },
   children:[{part:'Body',of:'@Region',props:{role:'Region',labelledBy:choose(equals('trigger','Header'),'Title','PlainTitle')},children:[{value:bind('children')}]}]}
 ]},
 contrast:[
  {front:['HeaderText','Supplement','Count','Disclosure.Glyph'],back:'TriggerBackground'}
 ]
} satisfies Definition
