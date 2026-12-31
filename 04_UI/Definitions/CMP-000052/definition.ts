import type {BoardColumnMethods as Methods,BoardColumnScope as Scope} from '@ui/Standard/BoardColumn'
import {attr,bind,choose,type Definition,equals,event,not,solid,style} from '@crdd/design'
const band={Direction:'Horizontal',Align:'Center',BlockEnd:{Fill:style('Divider.Fill'),Width:style('Divider.Width')}} as const
const named=(part:string,at:string)=>({part,...(at?{id:part+at}:{})})
const words=(at:string)=>[
 {...named('Title',at),of:'Text.BodyLarge',props:{lines:'Anywhere'},appearance:{Container:{WidthMode:'Fill'}},children:[{value:bind('title')}]},
 {...named('Count',at),of:'Text.BodyMedium',children:[{value:bind('count')}]}
] as const
export default {
 // Board の一列。見出し・件数・開閉・中身の縦の送りを持つ。列ごとに独立して送り、カードの本文は送らない。
 // 0件でも見出しと 0 を残し、中身は利用側の empty（State View など）を示す。
 kind:'Components',owner:'BoardColumn',
 // 公開入力。Web の型と照合する。
 properties:{
  title:'text',
  count:'number',
  children:'slot?',
  empty:'slot?',
  collapsible:{type:'boolean',default:false,note:'狭い幅で、見出しを開閉の操作にする'},
  expanded:{type:'boolean',default:true},
  level:{type:'number',default:3,note:'見出しの階層。2〜4'},
  open:{type:'boolean',get:({collapsible,expanded}:Scope)=>!collapsible||expanded}
 },
 events:{
  onToggle:{optional:true}
 },
 methods:{
  showPicked:{public:true,args:['boolean'],note:'選ばれているカードを見える位置へ送る。true で、列の中央に置く',run:({children}:Methods,center:boolean)=>children.Stack.showPicked(center?'Center':undefined)}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Fill",solid("Base.Structural.Raised.Color"),{role:"Surface"}),
   attr("Border","Fill",solid("Base.Structural.Divider.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Header","PaddingInline","Value.10px"),
   attr("Header","PaddingBlock","Value.10px"),
   attr("Divider","Fill",solid("Base.Structural.Divider.Color"),{side:"BlockEnd"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{side:"BlockEnd"}),
   // 見出しの文字の色。開閉の操作になる狭い幅では、強い色で示す。
   attr("Title","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Heading","Fill",solid("Base.Structural.Strong.Color")),
   attr("Count","Fill",solid("Base.Structural.Muted.Color")),
   attr("Stack","Gap","Base.Interactive.Control.Gap"),
   attr("Stack","PaddingInline","Value.8px"),
   attr("Stack","PaddingBlock","Value.8px"),
   attr("Header","Gap","Base.Spacing.L4.Size"),
   attr('Title.Text','FontWeight','Base.Typography.Semibold.FontWeight')
  ]}
 },
 // 見出しは上に残し、中身だけを縦に送る。列の開閉は、カードの選択と別の操作。
 composition:{part:'Container',of:'@Region',props:{role:'Section',label:bind('title')},
  // 開閉するときは縦に積む。高さを分け合わず、中身の高さのまま並べて、積んだ側が送る。
  appearance:choose('collapsible',{Direction:'Vertical'},{Direction:'Vertical',MinHeight:0,MaxHeight:{value:100,unit:'%'}}),children:[
  // 狭い幅で開閉の操作になっても、見出しとして残す。
  {part:'Heading',of:'@Region',props:{role:choose(equals('level',2),'Heading2',choose(equals('level',4),'Heading4','Heading3'))},children:[
   {part:'Header',of:'@Region',when:not('collapsible'),appearance:{...band,Text:{Fill:style('Title.Fill')}},children:words('')},
   {part:'Header',id:'Switch',of:'@Region',when:bind('collapsible'),props:{role:'Button',expanded:bind('open'),onPress:event('onToggle')},appearance:{...band,Text:{Fill:style('Heading.Fill')}},children:[
    {part:'Disclosure',of:'ExpansionControl.Item',omit:[{parts:["Toggle"],reason:"開閉は行・見出しが受け、図柄は飾りとして置く"}],props:{expanded:bind('open')}},
    ...words('Closing')
   ]}
  ]},
  {part:'Stack',of:'@Region',props:{role:'Group',label:bind('title'),tabStop:true},appearance:choose('collapsible',{Direction:'Vertical',HeightMode:'Hug',Visibility:choose(bind('open'),'Visible','Collapsed')},{Direction:'Vertical',Scroll:'Vertical',HeightMode:'Fill',Overscroll:'Contain',Visibility:choose(bind('open'),'Visible','Collapsed')}),children:[
   {value:choose(bind('count'),bind('children'),bind('empty'))}
  ]}
 ]},
 contrast:[
  {front:'Count',back:'Container'}
 ]
} satisfies Definition
