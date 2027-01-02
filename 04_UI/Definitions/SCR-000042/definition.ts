import {all,any,bind,choose,concat,equals,event,nodes,not,present,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {ProjectComparisonMethods as Methods,ProjectComparisonScope as Scope} from '@ui/Workbench/screens/SCR-000042'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
const line={...row,WidthMode:'Fill',Justify:'SpaceBetween'}
const stack={WidthMode:'Fill',Gap:'L4'}
const when=(test:Test,placed:Placed):Placed=>({...placed,when:test})
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const paragraph=(id:string,value:Value):Placed=>text(id,'BodyMedium',value,{role:'Paragraph',lines:'Written'})
const secondary=(id:string,value:Value):Placed=>text(id,'BodySmall',value,{tone:'Secondary'})
const button=(id:string,label:Value,onClick:Value,props?:Box,variant='Secondary'):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...props},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const badge=(id:string,label:Value,tone:Value,variant='Dot'):Placed=>({part:id,of:'Badge.'+variant,props:{tone},children:[words(label)]})
const pair=(id:string,label:Value,value:Value):Placed=>frame(id,{Gap:'L1'},[secondary(id+'Label',label),text(id+'Value','BodyMedium',value,{weight:'Medium'})])
const pairs=(id:string,...children:readonly Placed[]):Placed=>frame(id,{Direction:'Horizontal',Align:'Start',Wrap:true,Gap:'L9'},children)
const field=(id:string,label:Value,of:string,props:Box,required=false):Placed=>{
 const {error,description,...rest}=props
 return {part:id+'Field',of:'FormField.Primary',props:{label,required,...(error===undefined?{}:{error}),...(description===undefined?{}:{description})},children:[{part:id,of,props:{label,...(required?{required:true}:{}),...rest}}]}
}
const listOf=(id:string,label:Value,of:string,empty:Value,item:Box,trailing?:readonly Placed[]):Placed=>({part:id,of:'List.Primary',props:{label},slots:{
 empty:[state(id+'Empty','Empty',empty)],
 children:[{part:id+'Item',of:'ListItem.Primary',each:{of:bind(of),as:'x',key:bind('x.id')},props:item,...(trailing?{slots:{trailing}}:{})}]
}})
const sections=(id:string,label:Value,identity:Value,list:readonly Readonly<{id:string;title:Str;content:readonly Placed[]}>[]):Placed=>({part:id,of:'SectionNavigation.Primary',identity,appearance:{Container:{HeightMode:'Fill'},Content:{HeightMode:'Fill'}},props:{label,sections:list.map(x=>({id:x.id,title:x.title,content:nodes(frame(id+x.id,{Gap:'L6',WidthMode:'Fill'},x.content))}))}})
const bare={Content:{Container:{Scroll:'None',PaddingBlock:'None',PaddingInline:'None',Gap:'None'}}}
const back:Placed=when(present('origin'),button('Back',bind('origin'),event('goBack')))
const refresh:Placed=iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('update'))
const unread=(name:Str):Placed=>{
 const loading=equals('model.status','Loading'),failure=equals('model.status','Failure')
 return when(not(equals('model.status','Ready')),state('Unread',choose(loading,'Loading',choose(failure,'Failure','Denied')),
  choose(loading,str('Workbench.Shared.Loading',{name}),choose(failure,str('Workbench.Shared.Failure',{name}),str('Workbench.Shared.NoPermission',{name}))),
  choose(loading,undefined,str('Workbench.Shared.UnreadAdvice'))))
}
const failure:Placed=when(present('failure'),{...text('Failure','BodyMedium',bind('failure'),{role:'Alert'})})
const outcome:Placed=when(present('notice'),{...paragraph('Notice',bind('notice')),props:{role:'Status'}})
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const name=str('Workbench.Function.Comparison'),ready=equals('model.status','Ready')
const table:Placed={part:'Table',of:'Table.Primary',props:{label:str('Workbench.ProjectComparison.Table'),
 headers:repeat({of:bind('heads'),as:'h',key:bind('h.id')},nodes(frame('Head',{Gap:'L1'},[text('HeadName','BodyMedium',bind('h.label'),{weight:'Bold',tone:'Strong'}),when(present('h.at'),secondary('HeadAt',bind('h.at'))),when(bind('h.base'),badge('HeadBase',str('Workbench.ProjectComparison.Base'),'Accent','Outlined'))]))),
 rows:repeat({of:bind('lines'),as:'l',key:bind('l.id')},{id:bind('l.id'),cells:repeat({of:bind('l.cells'),as:'c',key:bind('c.id')},nodes(
  when(not(present('c.key')),text('MetricName','BodyMedium',bind('c.label'),{weight:'Medium',lines:'Keep'})),
  {...frame('Cell',{Gap:'L1'},[
   {part:'Pick',of:'Button.Toggle',props:{label:bind('c.name'),pressed:bind('c.chosen'),onPressedChange:event('choose',bind('c.key'))},children:[words(bind('c.label'))]},
   when(present('c.note'),secondary('CellNote',bind('c.note')))
  ]),when:present('c.key')}
 ))})
}}
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.ProjectComparison.List'),memoryId:concat(bind('memoryId'),' Listing')},appearance:{Content:{Container:{Scroll:'Both'}}},children:[
 frame('Choices',stack,[
  frame('ChoiceRow',{...row,Align:'End'},[
   field('Point',str('Workbench.ProjectComparison.Point'),'Select.Primary',{value:bind('pointId'),options:bind('model.points'),onChange:event('choosePoint')}),
   field('BaseProject',str('Workbench.ProjectComparison.BaseProject'),'Select.Primary',{value:bind('baseId'),options:bind('compared'),onChange:event('chooseBase')})
  ]),
  {part:'Projects',of:'CheckboxGroup.Primary',props:{label:str('Workbench.ProjectComparison.Projects'),options:bind('model.projects'),value:bind('set'),onChange:event('chooseSet'),description:str('Workbench.ProjectComparison.Projects.Note')}},
  when(any(equals('compared.length',0),equals('compared.length',1)),paragraph('TooFew',str('Workbench.ProjectComparison.TooFew'))),
  when(not(any(equals('compared.length',0),equals('compared.length',1))),table)
 ])
]}
const detail:Placed={part:'Detail',of:'Container.Panel',props:{label:str('Workbench.ProjectComparison.Detail'),memoryId:concat(bind('memoryId'),' Detail ',bind('selectedKey'))},appearance:bare,slots:{header:[frame('DetailHead',{WidthMode:'Fill',Gap:'L3'},[
 frame('DetailTop',line,[text('DetailTitle','HeadingSmall',choose(present('value'),bind('value.title'),str('Workbench.ProjectComparison.Detail')),{role:'Heading2',tone:'Strong'})])
])]},children:[
 when(not(present('value')),state('NoValue','Unselected',str('Workbench.ProjectComparison.NoValue'))),
 {...sections('ValueSections',str('Workbench.ProjectComparison.Sections'),bind('selectedKey'),[
  {id:'value',title:str('Workbench.ProjectComparison.Section.Value'),content:[
   pairs('ValuePairs',pair('Value',str('Workbench.ProjectComparison.Value'),bind('value.label')),pair('ValueAt',str('Workbench.ProjectComparison.ValueAt'),bind('value.at')),{...pair('ValueDiff',str('Workbench.ProjectComparison.Diff'),bind('value.diff')),when:present('value.diff')}),
   when(present('value.lack'),paragraph('Lack',bind('value.lack'))),
   listOf('Parts',str('Workbench.ProjectComparison.Parts'),'value.parts',str('Workbench.ProjectComparison.NoParts'),{title:bind('x.label'),supporting:bind('x.value')})
  ]},
  {id:'source',title:str('Workbench.ProjectComparison.Section.Source'),content:[
   listOf('Sources',str('Workbench.ProjectComparison.Sources'),'value.sources',str('Workbench.ProjectComparison.NoSources'),{title:bind('x.label'),overline:bind('x.id'),supporting:bind('x.detail')}),
   secondary('ReadOnlyNote',str('Workbench.ProjectComparison.ReadOnly')),
   frame('SourceActs',row,[
    button('ToCell',str('Workbench.ProjectComparison.ToCell'),event('returnToTable')),
    {...button('OpenRecord',str('Workbench.ProjectComparison.OpenRecord'),event('openRecord')),when:all('value.current',present('value.link'))},
    {...button('ChangeTarget',str('Workbench.ProjectComparison.ChangeTarget'),event('changeTarget',bind('value.project'))),when:not('value.current')}
   ])
  ]}
 ]),when:present('value')}
]}
export default {
 id:'SCR-000042',
 name:'ProjectComparison',
 types:{
  Status:['Ready','Loading','Failure','Denied'],
  Option:{id:'text',label:'text'},
  Project:{id:'text',label:'text',current:'boolean'},
  Part:{id:'text',label:'text',value:'text'},
  Source:{id:'text',label:'text',detail:'text'},
  // number は、差を求められる値にだけ入れる。lack は、値がないか、そのまま比べられない理由。link は、開ける元の記録。
  Value:{point:'text',project:'text',label:'text',at:'text',number:'number?',lack:'text?',parts:'Part[]',sources:'Source[]',link:'text?'},
  Metric:{id:'text',label:'text',values:'Value[]'},
  Model:{status:'Status',points:'Option[]',projects:'Project[]',metrics:'Metric[]'},
  Head:{id:'text',label:'text',at:'text?',base:'boolean'},
  Cell:{id:'text',label:'text',key:'text?',name:'text?',note:'text?',chosen:'boolean'},
  Line:{id:'text',cells:'Cell[]'},
  Chosen:{title:'text',label:'text',at:'text',diff:'text?',lack:'text?',parts:'Part[]',sources:'Source[]',project:'text',current:'boolean',link:'text?'}
 },
 properties:{
  model:{type:'Model',note:'本人が読める案件の、時点ごとの値。読めない案件は、存在も件数も渡さない'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'選択・位置を覚える名前'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  point:{type:'text?',state:true,remember:'memoryId',note:'選んだ時点'},
  base:{type:'text?',state:true,remember:'memoryId',note:'選んだ基準の案件'},
  picked:{type:'text[]?',state:true,remember:'memoryId',note:'選んだ比較集合。省くと、読める案件のすべて'},
  chosen:{type:'text?',state:true,remember:'memoryId',note:'選んだ値（指標と案件）'},
  step:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅で見せる段。0 は表、1 は根拠'},
  notice:{type:'str?',state:true,note:'最後の操作の結果'},
  pointId:{type:'text',get:({model,point}:Scope)=>model.points.find(x=>x.id===point)?.id??model.points[0]?.id??''},
  set:{type:'text[]',get:({model,picked}:Scope)=>model.projects.filter(x=>!picked||picked.includes(x.id)).map(x=>x.id)},
  compared:{type:'Project[]',get:({model,set}:Scope)=>model.projects.filter(x=>set.includes(x.id))},
  baseId:{type:'text',note:'基準の案件。比較から外したら、使用中の案件か先頭にする',get:({compared,base}:Scope)=>(compared.find(x=>x.id===base)??compared.find(x=>x.current)??compared[0])?.id??''},
  heads:{type:'Head[]',get:({compared,baseId}:Scope):Scope['heads']=>[{id:'metric',label:' ',base:false},...compared.map(x=>({id:x.id,label:x.label,base:x.id===baseId}))]},
  lines:{type:'Line[]',note:'指標を行、案件を列にした表。値がないことを、0や問題なしにしない',get:({model,compared,pointId,baseId,selectedKey}:Scope):Scope['lines']=>model.metrics.map(m=>{
   const at=(project:string)=>m.values.find(v=>v.project===project&&v.point===pointId),own=at(baseId)?.number
   return {id:m.id,cells:[{id:'metric',label:m.label,chosen:false},...compared.map(p=>{
    const v=at(p.id),key=m.id+' '+p.id,far=p.id!==baseId&&v?.number!==undefined&&own!==undefined?v.number-own:undefined
    return {id:p.id,key,label:v?.label??'—',name:m.label+'　'+p.label+'　'+(v?.label??'—'),chosen:key===selectedKey,...(v?.lack?{note:v.lack}:far===undefined?{}:{note:(far>0?'+':far<0?'−':'±')+Math.abs(far)})}
   })]}
  })},
  selectedKey:{type:'text',get:({chosen}:Scope)=>chosen??''},
  value:{type:'Chosen?',note:'選んだ値の根拠。同じ時点・同じ列のものを示す',get:({model,compared,lines,pointId,selectedKey}:Scope):Scope['value']=>{
   const [metric,project]=selectedKey.split(' '),m=model.metrics.find(x=>x.id===metric),p=compared.find(x=>x.id===project),v=m?.values.find(x=>x.project===project&&x.point===pointId)
   if(!m||!p||!v)return undefined
   const diff=v.lack?undefined:lines.find(x=>x.id===metric)?.cells.find(x=>x.id===project)?.note
   return {title:m.label+'　'+p.label,label:v.label,at:v.at,parts:v.parts,sources:v.sources,project:p.id,current:p.current,...(diff?{diff}:{}),...(v.lack?{lack:v.lack}:{}),...(v.link?{link:v.link}:{})}
  }}
 },
 events:{
  refresh:{returns:'boolean',note:'最新の値を取り直す要求。取り直せたら true'},
  open:{args:['text'],note:'使用中の案件の、元の記録を開く要求'},
  changeTarget:{args:['text'],note:'案件を使用先にする要求。使用先が確定するまで、案件の内容は変えない'},
  goBack:{note:'元の画面へ戻る要求'}
 },
 methods:{
  show:{args:['SplitSwitcher.SplitShown'],run:({setDisplay}:Methods,to:Methods['display'])=>setDisplay(to)},
  choosePoint:{args:['text'],run:({setPoint}:Methods,to:string)=>setPoint(to)},
  chooseBase:{args:['text'],run:({setBase}:Methods,to:string)=>setBase(to)},
  chooseSet:{args:['text[]'],run:({setPicked}:Methods,to:readonly string[])=>setPicked([...to])},
  choose:{args:['text'],run:({setChosen,setStep}:Methods,key:string)=>{setChosen(key);setStep(1)}},
  turnStep:{args:['number'],run:({setStep,returnToTable}:Methods,to:number)=>{if(to>0)setStep(1);else returnToTable()}},
  returnToTable:{note:'表へ戻る。時点・基準・選んだ値と、表の位置は、そのまま残す',run:({value,selectedKey,setStep,setDisplay,narrow,display,afterUpdate,children}:Methods)=>{
   setStep(0);if(!narrow&&display==='Second')setDisplay('Both')
   afterUpdate(()=>{const [metric='',project='']=selectedKey.split(' '),cell=value&&children.Pick(metric,project);if(cell)cell.focus();else children.Listing?.focus()})
  }},
  openRecord:{run:({value,open}:Methods)=>{if(value?.link)open(value.link)}},
  update:{run:({refresh:again,setNotice}:Methods)=>{const ok=again();setNotice(ok?str('Workbench.Shared.Refreshed'):str('Workbench.Shared.RefreshFailed'))}},
  focus:{public:true,note:'内容へ焦点を移す',run:({narrow,step,children,display}:Methods)=>((narrow?step:display==='Second')?children.Detail:children.Listing)?.focus()}
 },
 composition:{part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
  title:[text('Title','HeadingLarge',name,{lines:'Keep'})],
  actions:[frame('Tools',{...row,Gap:'L3'},[back,refresh,
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.ProjectComparison.List'),second:str('Workbench.ProjectComparison.Detail'),value:bind('display'),onChange:event('show')}})
   ])],
  children:[
   // 左右のどちらを隠しても、狭い幅でどちらの段にいても見えるように、結果は分けた領域の外に置く。
   {...frame('Notices',{...stack,PaddingBlock:'L4',PaddingInline:'L6'},[outcome]),when:all(ready,present('notice'))},
   {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.ProjectComparison.List'),min:30,visibility:choose(all(not('narrow'),equals('display','Second')),'Collapsed','Visible')},
     {name:str('Workbench.ProjectComparison.Detail'),min:30,visibility:choose(all(not('narrow'),equals('display','First')),'Collapsed','Visible')}
    ]},children:[listing,detail]},
   unread(name)
  ]
 }}
} satisfies ScreenDefinition
