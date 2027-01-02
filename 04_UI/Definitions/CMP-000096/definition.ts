import {attr,bind,choose,type Definition,equals,event,raised,solid,str,style} from '@crdd/design'
// 同じスクロール領域の節へ移る操作。切り替える本文を持つ Tabs とは、役割も Token も分ける。
import type {SectionNavigationMethods as Methods,SectionNavigationScope as Scope} from '@ui/Standard/SectionNavigation'
export default {
 kind:'Components',owner:'SectionNavigation',
 types:{Section:{id:'text',title:'text',content:'slot'},
  // 押した節と、そのとき本文を送った位置。
  SectionPin:{id:'text',top:'number'}
 },
 properties:{
  label:{type:'text',note:'節へ移る操作の名前'},
  sections:'Section[]',
  defaultValue:{type:'text?',note:'最初に現在地とする節。本文の位置は動かさない。省くと先頭の節'},
  active:{type:'text',state:true,initial:({defaultValue}:Pick<Scope,'defaultValue'>)=>defaultValue??'',note:'スクロールの位置か、押した操作で決めた現在の節'},
  pinned:{type:'SectionPin?',state:true,note:'押した節。着いた位置から手で送るまで、末尾が短く先頭まで送れない節も現在地に保つ'},
  scrolled:{type:'number',state:true,default:0,note:'本文を送った位置'},
  length:{type:'number',state:true,default:0,note:'本文全体の高さ'},
  shown:{type:'text?',get:({sections,active}:Scope)=>sections.some(x=>x.id===active)?active:sections[0]?.id}
 },
 methods:{
  /** 本文の中の、節の見出しの上端。 */
  topOf:{args:['text','number'],returns:'number',run:({children}:Methods,id:string,scrolled:number)=>(children.Heading(id)?.measure()[1]??0)-children.Content.measure()[1]!+scrolled},
  extend:{args:['number'],run:({setLength}:Methods,height:number)=>setLength(height)},
  follow:{args:['number'],note:'送った位置から現在の節を決める。最後まで送ったら、短い末尾の節を現在地にする',run:({sections,pinned,length,topOf,setPinned,setActive,setScrolled,children}:Methods,top:number)=>{
   setScrolled(top)
   if(pinned&&Math.abs(top-pinned.top)<1){setActive(pinned.id);return}
   if(pinned)setPinned(undefined)
   const last=top>0&&top+children.Content.measure()[3]!>=length-1
   setActive((last?sections.at(-1):sections.findLast(x=>topOf(x.id,top)<=top+8))?.id??'')
  }},
  visit:{public:true,args:['text'],note:'節の見出しへ送り、焦点を移す。利用側は、別の画面から節を指して開いたときに使う',run:({length,scrolled,topOf,setPinned,setActive,children}:Methods,id:string)=>{
   const top=topOf(id,scrolled)
   setPinned({id,top:Math.min(top,Math.max(0,length-children.Content.measure()[3]!))})
   setActive(id)
   children.Content.scrollTo(0,top)
   children.Heading(id)?.focus()
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 現在地は背景を塗らず、文字の色と下線で示す。現在地でない項目は弱い文字色。Hover の変化はない。
   attr("Background","Fill","Value.None"),
   attr("Text","Fill",{"Default":solid("Base.Structural.Secondary.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Container","MinHeight","Value.38px"),
   // 節の外枠と、見出しの並びの下の線。
   attr("Border","Fill",solid("Base.Structural.Divider.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Surface.Radius"),
   // 節を送る領域の高さと、節・見出しの余白。
   attr("Content","Height","Value.180px"),
   // Fixed は Height の高さ、Fill は置いた面の残りの高さ。
   attr("Content","HeightMode","Value.Fixed"),
   attr("Section","PaddingInline","Value.12px"),
   attr("Section","PaddingBlock","Value.12px",{side:"BlockEnd"}),
   attr("Heading","PaddingBlock","Value.8px"),
   attr("Heading","FontWeight","Base.Typography.Bold.FontWeight"),
   attr("Divider","Fill",solid("Base.Structural.Divider.Color"),{role:"Line",side:"BlockEnd"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{role:"Line",side:"BlockEnd"}),
   attr("List","Gap","Value.12px"),
   attr("Indicator","Fill",{"Default":"Value.None","Selected":solid("Base.Interactive.Indicator.Color")},{role:"Line",side:"BlockEnd"}),
   attr("Indicator","Width","Value.2px",{role:"Line",side:"BlockEnd"}),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('Label.Text','FontSize','Base.Typography.Control.FontSize')
  ]}
 },
 composition:{part:'Container',of:'@Region',appearance:{Overflow:'Clip',PaddingInline:0,PaddingBlock:0,MinHeight:0},children:[
  {part:'List',of:'@Region',props:{role:'Navigation',label:bind('label')},appearance:{Direction:'Horizontal',Wrap:true,Gap:style('List.Gap')},children:[
   {part:'Item',of:'@Region',each:{of:bind('sections'),as:'section',key:bind('section.id')},
    props:{role:'Button',current:choose(equals('shown',bind('section.id')),'location'),controls:'Content',onPress:event('visit',bind('section.id'))},
    appearance:{MinHeight:style('Container.MinHeight'),Background:{Fill:style('Background.Fill')},Text:{Fill:style('Text.Fill')}},children:[
     {part:'Name',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',HeightMode:'Fill',PaddingInline:style('Container.PaddingInline'),PaddingBlock:style('Container.PaddingBlock')},children:[
      {part:'Label',of:'Text.BodyMedium',children:[{value:bind('section.title')}]}
     ]},
     {part:'Indicator',of:'@Region',props:{decorative:true}}
    ]}
  ]},
  {part:'Divider',of:'@Region',props:{decorative:true}},
  {part:'Content',of:'@Region',props:{label:str('Standard.Layout.Contents',{name:bind('label')}),onScroll:event('follow',raised(1)),onContent:event('extend',raised(1))},appearance:{Scroll:'Both',Overscroll:'Contain'},children:[
   {part:'Section',of:'@Region',each:{of:bind('sections'),as:'section',key:bind('section.id')},props:{role:'Section'},appearance:{Flow:'Text'},children:[
    {part:'Heading',of:'@Region',props:{role:'Heading4'},children:[{value:bind('section.title')}]},
    {value:bind('section.content')}
   ]}
  ]}
 ]}
} satisfies Definition
