import type {ListItemMethods as Methods,ListItemScope as Scope} from '@ui/Standard/ListItem'
import {all,any,attr,bind,choose,type Definition,equals,event,not,present,solid,style,type Test} from '@crdd/design'
/** 行の余白の始まり（一覧の字下げと、選択の印の幅）は、間隔と別に空ける。上下の余白は中身が持ち、伸ばす先頭だけは行の端まで届く。 */
const row={Direction:'Horizontal',Align:'Stretch',WidthMode:'Fill'} as const,
 inset=style('Container.PaddingBlock')
/** 押せる行。選択を持つか、押したことを受け取る側がある。 */
const operable=any('choosable',present('onSelect'))
const named=(part:string,at:string)=>({part,...(at?{id:part+at}:{})})
const line=(part:string,at:string,format:string,value:string,when:Test)=>
 ({...named(part,at),of:'Text.'+format,when,props:{lines:'Anywhere'},appearance:choose(equals('lineSpacing','Tight'),{Text:{LineHeight:style('Content.LineHeight')}}),children:[{value:bind(value)}]}) as const
const inside=(at:string)=>[
 {...named('Indent',at),of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fixed',Width:'Indent'}},
 {...named('Room',at),of:'@Region',when:not(equals('variant','Compact')),props:{decorative:true},appearance:{WidthMode:'Fixed',Width:style('Indicator.Width')}},
 {...named('Body',at),of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Fill',Gap:style('Container.Gap')},children:[
  {...named('Leading',at),of:'@Region',when:present('leading'),appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',WidthMode:'Hug',HeightMode:choose(equals('leadingAlign','Stretch'),'Fill','Auto')},children:[{value:bind('leading')}]},
  {...named('Content',at),of:'@Region',appearance:{WidthMode:'Fill',PaddingBlock:inset},children:[
   {value:bind('children')},
   {...named('OverlineText',at),of:'@Region',when:present('overline'),children:[{...named('Overline',at),of:'Text.BodyMedium',props:{lines:'Anywhere'},children:[{value:bind('overline')}]}]},
   line('Title',at,'BodyLarge','title',all(present('title'),not(equals('variant','Compact')))),
   line('Title','Dense'+at,'BodyMedium','title',all(present('title'),equals('variant','Compact'))),
   line('SupportingText',at,'BodySmall','supporting',all(present('supporting'),not(equals('variant','Detailed')))),
   line('SupportingText','Detailed'+at,'BodyMedium','supporting',all(present('supporting'),equals('variant','Detailed')))
  ]},
  {...named('Trailing',at),of:'@Region',when:present('trailing'),appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Hug',PaddingBlock:inset},children:[{value:bind('trailing')}]},
  {...named('Chevron',at),of:'Icon.Small',when:bind('chevron'),props:{icon:'right'}}
 ]}
] as const
// 4つの Variant で同じ値を使う属性は、Primary の値を他が別名で参照する。
export default {
 kind:'Components',owner:'ListItem',
 // 公開入力。Web の型と照合する。
 properties:{
  leading:'slot?',
  leadingAlign:{type:'text?',of:['Center','Stretch']},
  trailing:'slot?',
  chevron:'boolean?',
  selected:'boolean?',
  disabled:'boolean?',
  tabStop:{type:'boolean?',note:'Tab で入れるか。並びの中の一つだけに入れるときに使う'},
  label:'text?',
  lineSpacing:{type:'text?',of:['Standard','Tight']},
  children:'slot?',
  title:'slot?',
  overline:'slot?',
  supporting:'slot?',
  choosable:{type:'boolean',get:({selected}:Scope)=>selected!==undefined},
  chosen:{type:'boolean',get:({selected}:Scope)=>!!selected}
 },
 events:{
  onSelect:{optional:true,args:['Press']}
 },
 methods:{
  focus:{public:true,note:'押せる行へ焦点を移す',run:({children}:Methods)=>children.Choice?.focus()}
 },
 styles:{
  Base:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}},
  Primary:{select:{},tokens:[
   attr('Title.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]},
  Compact:{},
  Detailed:{tokens:[
   // Detailed：上の補足・表題・下の補足を間隔を空けて読む。
   attr("Container","PaddingBlock","Value.7px"),
   attr("Container","PaddingInline","Value.6px"),
   attr("Content","RowGap","Value.3px"),
   attr("OverlineText","Fill",solid("Base.Structural.Muted.Color")),
   attr('Title.Text','FontWeight','Base.Typography.Semibold.FontWeight')
  ]},
  'Primary, Compact, Detailed, Base':{tokens:[
   attr("Container","MinHeight","Base.Interactive.Row.MinHeight"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color"),"SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"}),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Chevron","Fill",solid("Base.Structural.Muted.Color"),{graphic:true})
  ]},
  'Primary, Compact, Base':{tokens:[
   attr("Container","PaddingInline","Base.Interactive.Item.PaddingInline"),
   attr("Container","PaddingBlock","Base.Interactive.Item.PaddingBlock")
  ]},
  'Primary, Detailed, Base':{tokens:[
   // 選択の印。Compact は背景だけで示し、印を持たない。
   attr("Indicator","Width","Base.Interactive.Marker.Width"),
   attr("Indicator","Fill",solid("Base.Interactive.Indicator.Color"),{role:"Surface"})
  ]},
  'Primary, Detailed':{tokens:[
   // 補足は弱い文字色。
   attr("SupportingText","Fill",solid("Base.Structural.Muted.Color"))
  ]},
  'Primary, Compact, Detailed':{extends:{from:'Base',parts:['Container','@Frame.Base'],reason:'枠の属性は Base と同じ'},tokens:[
   // 行間の Tight（公開入力 lineSpacing）。表題・補足の行の高さを詰める。Standard は Text の標準の行間のまま。
   attr("Content","LineHeight","Value.1.45")
  ]}
 },
 // 先頭・本文・末尾・右端の図柄の順に並べる。操作できる行は行全体を押せる面にし、表示だけの行は同じ並びの領域にする。
 composition:{group:[
  {part:'Container',id:'Choice',of:'@Region',root:true,when:operable,props:{role:'Button',label:bind('label'),pressed:bind('chosen'),disabled:bind('disabled'),tabStop:bind('tabStop'),onPress:event('onSelect')},appearance:row,children:[
   // 選択の印は、行の始まりの辺に沿って上から下まで引く。
   {part:'Indicator',of:'@Region',when:all('chosen',not(equals('variant','Compact'))),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Top:0,Bottom:0,Width:style('Indicator.Width')}},
   ...inside('')
  ]},
  {part:'Container',of:'@Region',root:true,when:not(operable),props:{role:'Group',label:bind('label'),disabled:bind('disabled')},appearance:row,children:inside('Plain')}
 ]},
 // 先頭・本文（上の補足・表題・下の補足）・末尾・右端の図柄の順に並べる。
 layout:[{part:'Leading',optional:true},{part:'Overline',variant:'Detailed',optional:true},{part:'Title',variant:['Primary','Compact','Detailed']},{part:'SupportingText',variant:['Primary','Detailed'],optional:true},{part:'Content',variant:'Base'},{part:'Trailing',optional:true},{part:'Chevron',optional:true}]
} satisfies Definition
