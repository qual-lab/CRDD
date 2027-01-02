import type {ListMethods as Methods} from '@ui/Standard/List'
import {all,attr,bind,choose,type Definition,equals,event,not,type Placed,present,solid,str,style} from '@crdd/design'
const open=not(equals('section.expanded',false))
const named=(part:string,at:string)=>({part,...(at?{id:at+part}:{})})
const band={Direction:'Horizontal',Align:'Stretch',WidthMode:'Fill',Fill:style('HeaderBackground.Fill')} as const
/** 見出しの中身。押せる見出しだけが、開閉の図柄を持つ。 */
const heading=(at:string):readonly Placed[]=>[
 {...named('HeaderIndent',at),of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fixed'}},
 {...named('HeaderLine',at),of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Fill',Gap:style('Header.Gap')},children:[
  ...(at?[]:[{part:'Disclosure',of:'ExpansionControl.Item',omit:[{parts:['Trigger','Icon'],reason:'開閉は見出しが受け、図柄は飾りとして置く'}],props:{expanded:open}}]),
  {...named('Names',at),of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Fill',Gap:style('Header.Gap')},children:[
   {...named('Heading',at),of:'Text.BodyMedium',props:{lines:'Anywhere'},children:[{value:choose(present('section.label'),bind('section.label'),bind('section.name'))}]},
   {...named('Count',at),of:'Text.BodySmall',when:present('section.count'),children:[{value:choose(equals('section.count.shown',bind('section.count.total')),str('Standard.Count.Total',{total:bind('section.count.total')}),str('Standard.Count.Shown',{shown:bind('section.count.shown'),total:bind('section.count.total')}))}]}
  ]},
  // 見出しに添える補足（読み取り専用の表示など）は、右の端に置く。
  {...named('Extra',at),of:'@Region',when:present('section.extra'),appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Hug'},children:[{value:bind('section.extra')}]}
 ]}
]
export default {
 kind:'Components',owner:'List',
 types:{
  ListCount:{shown:'number',total:'number'},
  ListSection:{id:'text',name:'text',label:{type:'slot?',note:'見出しの文字。省くと name を示す'},count:'ListCount?',extra:'slot?',expanded:'boolean?',onToggle:'event?',empty:'slot?',children:'slot?'}
 },
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  children:'slot?',
  empty:'slot?',
  sections:'ListSection[]?'
 },
 methods:{
  focus:{public:true,args:['number?'],returns:'boolean',note:'見えている選べる行の順で指定した行へ焦点を移す。省くと選択中の行、なければ先頭の行。移せる行がなければ false を返す',run:({children}:Methods,index?:number)=>children.Container.pick(index)}
 },
 styles:{
  'Primary, Section':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Foreground.Color"))
  ]},
  Section:{tokens:[
   attr("Items","PaddingInline","Value.24px"),
   attr("HeaderBackground","Fill",{"Default":solid("Base.Structural.Raised.Color"),"Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":"@Hover"}),
   // 見出しの左は、項目の選択の印の幅を足して、Primary の項目の文字の先頭とそろえる。
   attr("Header","PaddingBlock","Base.Interactive.Item.PaddingBlock"),
   attr("Header","PaddingInline","Base.Interactive.Item.PaddingInline"),
   attr("HeaderIndent","Width","Base.Interactive.Marker.Width"),
   attr("Header","Gap","Base.Structural.Tight.Gap"),
   attr("Count","Fill",solid("Base.Structural.Secondary.Color")),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr('Heading.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]}
 },
 // Primary は一つの並び、Section は見出し付きのグループの並び。どの行を選んだかと選択の方式は利用側が持ち、一覧が空のときに出すものも利用側が渡す。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},children:[
  {value:choose(present('children'),bind('children'),bind('empty')),when:equals('variant','Primary')},
  {part:'Section',of:'@Region',when:all(equals('variant','Section'),present('sections')),each:{of:bind('sections'),as:'section',key:bind('section.id')},props:{role:'Section',label:bind('section.name')},children:[
   // 畳めるグループは見出しで開閉する。畳んだグループは空ではないため、0件の表示をしない。
   {part:'Header',of:'@Region',when:present('section.onToggle'),props:{role:'Button',expanded:open,onPress:event('section.onToggle')},appearance:{...band,FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}},children:heading('')},
   {part:'Header',id:'PlainHeader',of:'@Region',when:not(present('section.onToggle')),appearance:band,children:heading('Plain')},
   {part:'Items',of:'@Region',when:open,props:{role:'Group',label:bind('section.name')},appearance:{Indent:style('Items.PaddingInline')},children:[{value:choose(present('section.children'),bind('section.children'),bind('section.empty'))}]}
  ]},
  {value:bind('empty'),when:all(equals('variant','Section'),not(present('sections')))}
 ]},
 contrast:[
  {front:'Count',back:'HeaderBackground'}
 ]
} satisfies Definition
