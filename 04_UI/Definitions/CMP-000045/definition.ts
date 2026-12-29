import type {BreadcrumbMethods as Methods,BreadcrumbScope as Scope} from '@ui/Standard/Breadcrumb'
import {any,attr,bind,choose,concat,type Definition,equals,event,not,raised,sequence,solid,str,style} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const segmentInset='Value.2px'
// 祖先が Link のときの状態は Link が持つ。URL を持たない階層の切替（Step）だけをここで持ち、値は Link と同じ役割から取る。
// 現在地と区切りは色・間隔を別に変えられるよう別の部位にする。
/** 畳む順。中間（2番目から直前の1つ前まで）、直前の階層、先頭の階層の順。 */
const order=(n:number)=>n<2?[...Array(n).keys()].reverse():[...Array.from({length:n-2},(_,i)=>i+1),n-1,0]
export default {
 kind:'Components',owner:'Breadcrumb',
 types:{
  // href は移る先（リンクになる）、onSelect は移る先を持たない、表示中の階層の切替。どちらか一方を書く。
  Crumb:{label:'text',href:'text?',onSelect:'event?'},
  CrumbStage:{key:'text',index:'number',label:'text',href:'text',step:'boolean',more:'boolean'},
  CrumbWidth:{key:'text',width:'number'}
 },
 properties:{
  label:{type:'text',default:str('Standard.Breadcrumb.Label')},
  parents:'Crumb[]',
  current:'text',
  widths:{type:'CrumbWidth[]',state:true,default:[],note:'畳む前の幅。一度測ったものは、畳んだ後も使う'},
  stepped:{type:'boolean',state:true,default:false,note:'階層を切り替えた後の、現在地が替わる前か'},
  page:{type:'boolean',get:({parents}:Scope)=>parents.length>0&&parents.every(p=>p.href!==undefined)},
  crumbs:{type:'CrumbStage[]',get:({parents}:Scope)=>parents.map((p,index)=>({key:index+p.label,index,label:p.label,href:p.href??'',step:p.href===undefined,more:false}))},
  // 収まるまで、順に畳む。まだ測っていない階層があるうちは畳まず、すべてを置いて測る。
  folding:{type:'number[]',get:({crumbs,widths,current}:Scope)=>{
   const at=(key:string)=>widths.find(w=>w.key===key)?.width,room=at('room'),here=at('here '+current),each=crumbs.map(c=>at(c.key)),list=order(crumbs.length)
   if(room===undefined||here===undefined||each.includes(undefined))return []
   let need=each.reduce<number>((sum,w)=>sum+w!,here),count=0
   while(need>room+1&&count<list.length){need-=each[list[count]!]!;if(!count)need+=at('more')??0;count++}
   return list.slice(0,count)
  }},
  cut:{type:'boolean',get:({crumbs,folding,widths,current}:Scope)=>{
   const at=(key:string)=>widths.find(w=>w.key===key)?.width
   return folding.length===crumbs.length&&(at('here '+current)??0)+(crumbs.length?at('more')??0:0)>(at('room')??Infinity)+1
  },note:'現在地の名前まで省略しているか'},
  stages:{type:'CrumbStage[]',get:({crumbs,folding,cut}:Scope)=>{
   const more={key:'more',index:-1,label:'',href:'',step:false,more:true},first=Math.min(...folding)
   return [...(cut&&!folding.length?[more]:[]),...crumbs.flatMap(c=>c.index===first?[more]:folding.includes(c.index)?[]:[c])]
  },note:'並べる階層。畳んだ先頭の位置に「…」を置く'},
  listed:{type:'CrumbStage[]',get:({crumbs,folding,cut,current}:Scope)=>[...crumbs.filter(c=>cut||folding.includes(c.index)),...(cut?[{key:'here',index:-1,label:current,href:'',step:false,more:false}]:[])],note:'「…」のメニューの項目'}
 },
 methods:{
  // 現在地の幅は、省略していない間だけ測る。
  gauge:{args:['text','number'],run:({cut,current,setWidths}:Methods,key:string,width:number)=>{if(!cut||key!=='here '+current)setWidths(old=>[...old.filter(w=>w.key!==key),{key,width}])}},
  step:{args:['number'],run:({parents,setStepped,children}:Methods,index:number)=>{const to=parents[index];if(to?.href!==undefined)children.Trail.visit(to.href);else if(to?.onSelect){setStepped(true);to.onSelect()}}},
  // 押した階層が消えたときは、焦点を新しい現在地へ移す。
  settle:{run:({stepped,setStepped,children}:Methods)=>{if(stepped){setStepped(false);children.Here?.recover()}}}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",{"Default":solid("Base.Interactive.Link.Color"),"Hover":"@Default","Pressed":"@Default"}),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":"@Hover"}),
   attr("Container","PaddingInline",segmentInset),
   attr("Container","PaddingBlock",segmentInset),
   attr("Container","MinHeight","Base.Interactive.Row.MinHeight"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Separator","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Separator","FontSize","Base.Typography.Control.FontSize"),
   attr("Separator","PaddingInline","Base.Structural.Tight.Gap"),
   attr("Current","Fill",solid("Base.Structural.Foreground.Color")),
   attr('Current.Text','FontWeight','Base.Typography.Regular.FontWeight'),
   attr('Current.Text','FontSize','Base.Typography.Control.FontSize'),
   attr('Step.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 // 常に一行で示し、高さを変えない。幅が足りないときは中間の階層から「…」へ畳み、現在地を最後まで残す。畳んだ階層は「…」のメニューから選べる。
 // すべて畳んでも収まらないときだけ現在地の名前を省略し、全文を、ポインターの説明とメニューの項目で示す。区切りは読み上げない。
 composition:{part:'Trail',of:'@Region',props:{role:'Navigation',label:bind('label')},appearance:{MinWidth:0,MaxWidth:{value:100,unit:'%'}},children:[
  {part:'List',of:'@Region',props:{role:'List',onMeasure:event('gauge','room',raised(0))},appearance:{Direction:'Horizontal',Align:'Center',MinWidth:0},children:[
   {part:'Stage',of:'@Region',each:{of:bind('stages'),as:'x',key:bind('x.key')},props:{role:'ListItem',onMeasure:event('gauge',bind('x.key'),raised(0))},appearance:{Direction:'Horizontal',Align:'Center',Flow:'Inline',WidthMode:'Hug'},children:[
    {part:'Popover',of:'Popover.Primary',when:bind('x.more'),props:{label:str('Standard.Breadcrumb.Omitted')},slots:{
     trigger:[{part:'More',of:'@Region',props:{role:'Button',label:str('Standard.Breadcrumb.ShowOmitted'),expanded:bind('open'),onPress:event('toggle')},appearance:{Direction:'Horizontal',Align:'Center',Flow:'Inline',TextAlign:'Start',PaddingInline:style('Container.PaddingInline'),PaddingBlock:style('Container.PaddingBlock'),MinHeight:style('Container.MinHeight'),Radius:style('Container.Radius'),Fill:style('Background.Fill'),Text:{Fill:style('Text.Fill')},FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}},children:[{part:'Step',id:'MoreText',of:'Text.BodyMedium',children:[{value:'…'}]}]}],
     children:[{part:'Menu',of:'Menu.Primary',children:[
      {part:'MenuItem',of:'MenuItem.Primary',omit:[{parts:["Icon"],reason:"項目に図柄を置かない"}],each:{of:bind('listed'),as:'y',key:bind('y.key')},props:{unavailable:equals('y.index',-1),onClick:sequence(event('close'),event('step',bind('y.index')))},children:[{value:bind('y.label')}]}
     ]}]
    }},
    {part:'Link',of:'Link.Primary',when:not(any('x.step','x.more')),omit:[{parts:["Icon"],reason:"リンクに図柄を置かない"}],props:{href:bind('x.href')},children:[{value:bind('x.label')}]},
    {part:'StepButton',of:'@Region',when:bind('x.step'),props:{role:'Button',onPress:event('step',bind('x.index'))},appearance:{Direction:'Horizontal',Align:'Center',Flow:'Inline',TextAlign:'Start',PaddingInline:style('Container.PaddingInline'),PaddingBlock:style('Container.PaddingBlock'),MinHeight:style('Container.MinHeight'),Radius:style('Container.Radius'),Fill:style('Background.Fill'),Text:{Fill:style('Text.Fill')},FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}},children:[{part:'Step',of:'Text.BodyMedium',props:{lines:'Keep'},children:[{value:bind('x.label')}]}]},
    {part:'Separator',of:'@Text',props:{decorative:true,lines:'Keep'},children:[{value:'/'}]}
   ]},
   {part:'Here',of:'@Region',identity:bind('current'),props:{role:'ListItem',tabStop:false,current:choose('page','page','location'),watch:bind('current'),onSettled:event('settle'),onMeasure:event('gauge',concat('here ',bind('current')),raised(0))},
    appearance:choose('cut',{Direction:'Horizontal',WidthMode:'Fill',MinWidth:0},{Direction:'Horizontal',WidthMode:'Hug'}),children:[
    {part:'Tooltip',of:'Tooltip.Primary',props:{label:bind('current'),show:bind('cut')},children:[
     {part:'Current',of:'Text.BodyMedium',props:{lines:'One'},children:[{value:bind('current')}]}
    ]}
   ]}
  ]}
 ]},
 contrast:[
  {front:['Separator','Current'],outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
