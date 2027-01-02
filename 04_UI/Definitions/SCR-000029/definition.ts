import {all,any,bind,choose,concat,equals,event,not,present,raised,repeat,str,type Placed,type ScreenDefinition,type Test,type Value} from '@crdd/design'
import type {Doc,Entry,EntryRow,FilesMethods as Methods,FilesScope as Scope,Glance,Kind,Model,Unreadable} from '@ui/Workbench/screens/SCR-000029'
import type {FollowResult,Reference} from '@ui/Standard/MarkdownViewer'
type Box=Readonly<Record<string,Value>>
const words=(value:Value):Placed=>({value})
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})})
const text=(id:string,variant:string,value:Value,props?:Box):Placed=>({part:id,of:'Text.'+variant,children:[words(value)],...(props?{props}:{})})
const button=(id:string,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'Button.Secondary',props:{onClick,...props},children:[words(label)]})
const toggle=(id:string,label:Value,pressed:Value,change:string):Placed=>({part:id,of:'Button.Toggle',props:{pressed,onPressedChange:event(change,raised())},children:[words(label)]})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,props?:Box):Placed=>({part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}]})
const state=(id:string,kind:Value,message:Value,description?:Value):Placed=>({part:id,of:'StateView.Primary',props:{kind,message,...(description===undefined?{}:{description})}})
const when=(test:Test,placed:Placed):Placed=>({...placed,when:test})
const nameOf=(path:string)=>path.slice(path.lastIndexOf('/')+1)
/** 所属するフォルダー。根に近い順。 */
const above=(path:string)=>path.split('/').slice(0,-1).map((_,i,all)=>all.slice(0,i+1).join('/'))
/** 続きを読み込む行の番号。パスに使えない文字で、ファイルと分ける。 */
const rest=':rest'
const kindOf=(path:string):Kind=>/\.md$/i.test(path)?'Markdown':/\.(svg|png|jpe?g|gif|webp)$/i.test(path)?'Image':'Code'
const has=(path:string,query:string)=>path.toLowerCase().includes(query.trim().toLowerCase())
const glance:Glance={toc:[],matches:0,current:0}
/** 画像の表示に使う所在。取得した内容が SVG の原文なら、所在へ直す。 */
const sourceOf=(doc:Doc|undefined)=>doc?.status!=='Ready'||doc.text===undefined?null:doc.path.toLowerCase().endsWith('.svg')?'data:image/svg+xml,'+encodeURIComponent(doc.text):doc.text
const marks={
 Staged:{label:str('Workbench.Files.Mark.Staged'),tone:'Success'},
 Changed:{label:str('Workbench.Files.Mark.Changed'),tone:'Warning'},
 Both:{label:str('Workbench.Files.Mark.Both'),tone:'Warning'},
 Untracked:{label:str('Workbench.Files.Mark.Untracked'),tone:'Quiet'}
} as const
/** ツリーの一段。取得済みのパスから、フォルダーとファイルを組む。 */
const branch=(paths:readonly string[],prefix:string,rests:Model['rest']):Scope['tree']=>{
 const names=[...new Set(paths.filter(p=>p.startsWith(prefix)).map(p=>p.slice(prefix.length).split('/')[0]!))],
  isFile=(name:string)=>paths.includes(prefix+name),
  list=names.sort((a,b)=>Number(isFile(a))-Number(isFile(b))||a.localeCompare(b)),here=prefix.slice(0,-1)
 return [...list.map(name=>isFile(name)?{id:prefix+name,label:name}:{id:prefix+name,label:name,children:branch(paths,prefix+name+'/',rests)}),
  ...rests.filter(x=>x.folder===here).map(x=>({id:here+rest,label:x.loaded+' / '+x.total}))]
}
const wide=not('narrow'),ready=equals('model.status','Ready'),opened=equals('doc.status','Ready'),markdown=equals('kind','Markdown')
const listing:Placed={part:'Listing',of:'Container.Panel',props:{label:str('Workbench.Files.TreeRegion'),memoryId:concat(bind('memoryId'),' Listing')},
 appearance:{Content:{Container:{Scroll:'Vertical',PaddingInline:'None',PaddingBlock:'None'}}},children:[
 {part:'Tree',of:'Tree.Primary',props:{label:str('Workbench.Files.TreeRegion'),items:bind('tree'),selected:bind('path'),expanded:bind('openFolders'),onExpandedChange:event('expand'),onSelect:event('choose')},slots:{
  render:[{part:'RowBody',of:'Frame.Primary',each:{of:bind('rows'),as:'n',key:bind('n.id'),only:bind('row.node.id')},appearance:{Container:{...row,Wrap:false,WidthMode:'Fill',Justify:'SpaceBetween'}},children:[
   {part:'RowName',of:'Text.BodyMedium',when:not(equals('n.kind','Rest')),children:[words(bind('n.name'))]},
   {part:'RowRest',of:'Text.BodySmall',when:equals('n.kind','Rest'),props:{weight:'Medium'},children:[words(str('Workbench.Files.LoadRest',{loaded:bind('n.loaded'),total:bind('n.total')}))]},
   when(present('n.mark'),{part:'RowMark',of:'Badge.Dot',props:{tone:bind('n.tone')},children:[words(bind('n.mark'))]})
  ]}],
  empty:[state('NoMatch','Empty',choose('query',str('Workbench.Files.NoMatch'),str('Workbench.Files.NoFile')))]
 }}
]}
/** 低い画面：見出しは面の高さの 65% までとし、超えた分は見出しの中を送る。本文は、一覧と詳細に最小の高さを残したまま、全体を送る。 */
const lowPage={Area:{Header:{Container:{MaxHeight:{value:65,unit:'%'},Scroll:'Vertical'}}},Body:{Container:{Scroll:'Vertical'}}}
/** 低い画面で、一覧と詳細に残す高さ。 */
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const reader:Placed={part:'Reader',of:'Container.Panel',props:{label:str('Workbench.Files.ReaderRegion')},
 appearance:{Content:{Container:{Scroll:'None',PaddingInline:'None',PaddingBlock:'None',Gap:'None'}}},slots:{
 header:[frame('ReaderHead',{WidthMode:'Fill',Gap:'L3'},[
  frame('Where',{...row,Wrap:false,WidthMode:'Fill'},[
   iconButton('Previous','back',str('Workbench.Files.Previous'),event('travel',-1),{disabled:not(present('before'))}),
   iconButton('Next','right',str('Workbench.Files.Next'),event('travel',1),{disabled:not(present('after'))}),
   when(present('path'),{...frame('Trail',{WidthMode:'Fill'},[{part:'Crumbs',of:'Breadcrumb.Primary',props:{
    parents:repeat({of:bind('folders'),as:'f',key:bind('f.id')},{label:bind('f.label'),onSelect:event('reveal',bind('f.id'))}),current:bind('name')}}])}),
   when(all(present('path'),wide),{part:'PathCopy',of:'Identifier.Copyable',props:{value:bind('name'),copyValue:bind('path')}})
  ]),
  when(opened,frame('ReaderTools',{...row,Gap:'L3',WidthMode:'Fill'},[
   when(markdown,toggle('Raw',str('Workbench.Files.Raw'),bind('raw'),'showRaw')),
   when(all(not('rendered'),not(equals('kind','Image'))),toggle('Wrap',str('Workbench.Files.Wrap'),bind('wrap'),'showWrapped')),
   when(all(markdown,not('raw'),present('seen.toc')),toggle('Contents',str('Workbench.Files.Contents'),bind('contentsOpen'),'showContents')),
   when(not(equals('kind','Image')),frame('Finder',{...row,Gap:'L2',WidthMode:'Fill',Justify:'End'},[
    {part:'Find',of:'TextField.Search',props:{label:str('Workbench.Files.Find'),placeholder:str('Workbench.Files.Find'),value:bind('find'),onChange:event('seek')}},
    when(present('find'),text('Matches','BodySmall',choose('seen.matches',str('Workbench.Files.Matches',{current:bind('seen.current'),total:bind('seen.matches')}),str('Workbench.Files.NoMatches')),{role:'Status'})),
    when(bind('seen.matches'),iconButton('FindPrevious','previous-column',str('Workbench.Files.FindPrevious'),event('findNext',-1))),
    when(bind('seen.matches'),iconButton('FindNext','next-column',str('Workbench.Files.FindNext'),event('findNext',1)))
   ])),
   when(present('entry.state'),button('ToChange',str('Workbench.Files.ToChange'),event('showChange')))
  ])),
  when(all(opened,present('path')),{...frame('Version',{...row,Gap:'L3'},[
   text('VersionText','BodySmall',choose(present('entry.state'),str('Workbench.Files.VersionWithChange',{branch:bind('model.branch'),head:bind('model.head')}),str('Workbench.Files.Version',{branch:bind('model.branch'),head:bind('model.head')})),{tone:'Secondary'}),
   when(present('older'),text('Older','BodySmall',str('Workbench.Files.Older',{version:bind('older')}),{role:'Status',weight:'Semibold'}))
  ])}),
  when(all(opened,markdown,not('raw'),'contentsOpen',present('seen.toc')),frame('ContentsArea',{WidthMode:'Fill',MaxHeight:{value:16,unit:'em'},Scroll:'Vertical'},[
   {part:'ContentsList',of:'List.Primary',props:{label:str('Workbench.Files.Contents')},children:[{part:'ContentsItem',of:'ListItem.Compact',each:{of:bind('seen.toc'),as:'h',key:bind('h.id')},props:{title:bind('h.text'),onSelect:event('jump',bind('h.id'))}}]}
  ],{label:str('Workbench.Files.Contents')}))
 ])],
 children:[
  when(all(opened,'rendered'),{part:'Document',of:'MarkdownViewer.Primary',props:{source:bind('body'),path:bind('path'),query:bind('find'),memoryId:concat(bind('memoryId'),' ',bind('path')),label:bind('name'),follow:event('follow'),image:event('picture'),onStatusChange:event('watch')}}),
  when(all(opened,not('rendered'),not(equals('kind','Image'))),{part:'Code',of:'CodeViewer.Primary',props:{code:bind('body'),path:bind('path'),wrap:bind('wrap'),label:bind('name'),query:bind('find'),memoryId:concat(bind('memoryId'),' code ',bind('path')),onStatusChange:event('count')}}),
  when(all(opened,equals('kind','Image')),{part:'Picture',of:'ImageViewer.Primary',props:{src:bind('pictureSource'),alt:bind('name'),checker:true}}),
  when(not(present('path')),state('Unselected','Unselected',str('Workbench.Files.Unselected'))),
  when(all(present('path'),not(opened)),state('Unreadable',choose(present('unreadable'),bind('unreadable.kind'),'Loading'),choose(present('unreadable'),bind('unreadable.message'),str('Workbench.Files.Read.Loading')),bind('unreadable.advice'))),
  when(bind('unfetched'),frame('FetchActs',{...row,Justify:'Center'},[button('Fetch',str('Workbench.Files.Read.Fetch'),event('load',bind('path')))]))
 ]
}}
export default {
 id:'SCR-000029',
 name:'Files',
 types:{
  ModelStatus:['Loading','Failure','Denied','Ready'],
  EntryState:['Staged','Changed','Both','Untracked'],
  Entry:{path:'text',state:'EntryState?'},
  // 一つのフォルダーの、まだ取得していない残り。根は空の文字。
  Rest:{folder:'text',loaded:'number',total:'number'},
  // Unfetched は、内容をまだ取得していないこと。ファイルがないこと（Missing）とは区別する。
  DocStatus:['Ready','Loading','Failure','Denied','Missing','TooLarge','Binary','Unfetched'],
  Doc:{path:'text',status:'DocStatus',text:'text?'},
  Model:{status:'ModelStatus',branch:'text',head:'text',entries:'Entry[]',rest:'Rest[]',documents:'Doc[]'},
  Arrival:{turn:'number',item:'text',part:'text?'},
  Kind:['Markdown','Image','Code'],
  RowKind:['Folder','File','Rest'],
  EntryRow:{id:'text',name:'text',kind:'RowKind',mark:'str?',tone:'Badge.BadgeTone?',loaded:'number',total:'number'},
  Glance:{toc:'MarkdownViewer.TocEntry[]',matches:'number',current:'number'},
  Folder:{id:'text',label:'text'},
  Unreadable:{kind:'StateView.StateKind',message:'str',advice:'str?'},
  LinkTo:['change'],
  Link:{to:'LinkTo',item:'text',part:'text?'},
  Detail:{key:'text',value:'text'}
 },
 properties:{
  model:{type:'Model',note:'表示する対象。取得中・取得できない・権限なしも、この値の状態で渡す。documents には、読込みを頼んだファイルの内容と、読めなかった理由を入れる。頼まれた時点で、取得中（Loading）として加える。ファイルがないこと（Missing）は、確かめてから入れる'},
  arrival:{type:'Arrival?',note:'別の画面から渡されたファイル。turn が変わったときだけ開き直す。part は、見出し（#見出し）か、根拠が指す版（at:版）'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  narrow:{type:'boolean',default:false},
  memoryId:{type:'text',note:'開いたファイル・順路・見せ方を覚える名前。本人と使用先が同じ間だけ、同じ名前を渡す'},
  chosenPath:{type:'text?',state:true,remember:'memoryId',note:'利用者が開いたファイル'},
  display:{type:'SplitSwitcher.SplitShown',state:true,default:'Both',remember:'memoryId',note:'広い幅で、左右のどちらを見せるか'},
  chosenStep:{type:'number',state:true,default:0,remember:'memoryId'},
  taken:{type:'number?',state:true,remember:'memoryId',note:'利用者が動いたときに着いていた対象の番号。新しい対象が着くまで、利用者の選択を使う'},
  earlier:{type:'text[]',state:true,default:[],remember:'memoryId',note:'前に開いたファイル。古い順'},
  later:{type:'text[]',state:true,default:[],remember:'memoryId',note:'戻る前に開いていたファイル。近い順'},
  expanded:{type:'text[]',state:true,default:[],remember:'memoryId',note:'開いたフォルダー'},
  query:{type:'text',state:true,default:'',remember:'memoryId'},
  raw:{type:'boolean',state:true,default:false,remember:'memoryId'},
  wrap:{type:'boolean',state:true,default:false,remember:'memoryId'},
  contentsOpen:{type:'boolean',state:true,default:false,remember:'memoryId'},
  find:{type:'text',state:true,default:'',resets:['memoryId']},
  seen:{type:'Glance',state:true,initial:()=>glance,resets:['memoryId'],note:'本文の見出しと、検索の一致'},
  heading:{type:'text?',state:true,resets:['memoryId'],note:'内容を読み終えたら移る見出し'},
  result:{type:'str?',state:true,resets:['memoryId'],note:'更新の結果'},
  fresh:{type:'boolean',note:'まだ動いていない、新しい対象が着いているか',get:({arrival,taken}:Scope)=>!!arrival&&taken!==arrival.turn},
  path:{type:'text',note:'開いているファイル。空の文字は未選択',get:({arrival,fresh,chosenPath}:Scope)=>fresh&&arrival?arrival.item:chosenPath??''},
  step:{type:'number',note:'狭い幅で見せる段。0 はツリー、1 は本文',get:({fresh,chosenStep}:Scope)=>fresh?1:chosenStep},
  sides:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。ツリーだけにしていても、別の画面から着いたファイルは本文も並べて見せる',get:({fresh,display}:Scope)=>fresh&&display==='First'?'Both':display},
  before:{type:'text?',get:({fresh,chosenPath,arrival,earlier}:Scope)=>fresh&&chosenPath&&chosenPath!==arrival?.item?chosenPath:earlier.at(-1)},
  after:{type:'text?',get:({fresh,later}:Scope)=>fresh?undefined:later[0]},
  name:{type:'text',get:({path}:Scope)=>nameOf(path)},
  folders:{type:'Folder[]',get:({path}:Scope)=>above(path).map(id=>({id,label:nameOf(id)}))},
  doc:{type:'Doc?',get:({model,path}:Scope)=>path?model.documents.find(x=>x.path===path)??{path,status:'Unfetched'}:undefined},
  unfetched:{type:'boolean',get:({doc}:Scope)=>doc?.status==='Unfetched'},
  body:{type:'text',note:'本文の文字',get:({doc}:Scope)=>doc?.text??''},
  entry:{type:'Entry?',get:({model,path}:Scope)=>model.entries.find(x=>x.path===path)},
  kind:{type:'Kind',get:({path}:Scope)=>kindOf(path)},
  rendered:{type:'boolean',note:'Markdown を整えて見せているか',get:({kind,raw}:Scope)=>kind==='Markdown'&&!raw},
  pictureSource:{type:'text|empty',get:({doc}:Scope)=>sourceOf(doc)},
  older:{type:'text?',note:'根拠が指す版。読んでいる版と違うときだけ',get:({arrival,path,model}:Scope)=>{
   const version=arrival?.item===path&&arrival.part?.startsWith('at:')?arrival.part.slice(3):undefined
   return version===model.head?undefined:version
  }},
  unreadable:{type:'Unreadable?',get:({doc}:Scope):Unreadable|undefined=>{
   switch(doc?.status){
    case 'Unfetched':return {kind:'Unselected',message:str('Workbench.Files.Read.Unfetched')}
    case 'Loading':return {kind:'Loading',message:str('Workbench.Files.Read.Loading')}
    case 'Failure':return {kind:'Failure',message:str('Workbench.Files.Read.Failure'),advice:str('Workbench.Files.Read.FailureAdvice')}
    case 'Denied':return {kind:'Denied',message:str('Workbench.Files.Read.Denied'),advice:str('Workbench.Files.Read.DeniedAdvice')}
    case 'Missing':return {kind:'Failure',message:str('Workbench.Files.Read.Missing'),advice:str('Workbench.Files.Read.MissingAdvice')}
    case 'TooLarge':return {kind:'Empty',message:str('Workbench.Files.Read.TooLarge'),advice:str('Workbench.Files.Read.TooLargeAdvice')}
    case 'Binary':return {kind:'Empty',message:str('Workbench.Files.Read.Binary'),advice:str('Workbench.Files.Read.TooLargeAdvice')}
    default:return undefined
   }
  }},
  shown:{type:'Entry[]',note:'絞り込みに当たったファイル。取得済みの範囲だけを見る',get:({model,query}:Scope)=>model.entries.filter(x=>has(x.path,query))},
  tree:{type:'Tree.TreeNode[]',get:({shown,model,query}:Scope)=>branch(shown.map(x=>x.path),'',query.trim()?[]:model.rest)},
  rows:{type:'EntryRow[]',note:'ツリーの行の内容',get:({model}:Scope):readonly EntryRow[]=>[
   ...[...new Set(model.entries.flatMap(x=>above(x.path)))].map(id=>({id,name:nameOf(id),kind:'Folder' as const,loaded:0,total:0})),
   ...model.entries.map((x:Entry)=>({id:x.path,name:nameOf(x.path),kind:'File' as const,loaded:0,total:0,...(x.state?{mark:marks[x.state].label,tone:marks[x.state].tone}:{})})),
   ...model.rest.map(x=>({id:x.folder+rest,name:x.folder,kind:'Rest' as const,loaded:x.loaded,total:x.total}))
  ]},
  openFolders:{type:'text[]',note:'開いているフォルダー。絞り込み中は、当たったファイルの所属をすべて開く',get:({query,shown,expanded,fresh,path}:Scope)=>query.trim()?[...new Set(shown.flatMap(x=>above(x.path)))]:fresh?[...new Set([...expanded,...above(path)])]:expanded}
 },
 events:{
  read:{args:['text'],note:'ファイルの内容の取得を頼む。答えは model.documents で渡す'},
  readRest:{args:['text'],note:'フォルダーの残りの項目の取得を頼む'},
  refresh:{returns:'boolean',note:'最新の一覧と内容を取り直す要求。取り直せたら true'},
  open:{args:['Link'],note:'変更を、ソース管理で確かめる要求'},
  openExternal:{args:['text'],returns:'boolean',note:'作業領域の外の所在を、別に開く要求。開けたら true'},
  goBack:{note:'元の画面へ戻る要求'},
  detach:{args:['Detail[]'],note:'開いているファイルを添えて、同じ画面を別に開くよう求める'}
 },
 methods:{
  settleArrival:{note:'着いた対象を、利用者の選択として覚える',run:({arrival,fresh,path,before,earlier,openFolders,setTaken,setChosenPath,setChosenStep,setEarlier,setLater,setExpanded,sides,setDisplay}:Methods)=>{
   if(!fresh)return
   setDisplay(sides)
   setTaken(arrival?.turn);setChosenPath(path);setChosenStep(1);setLater([]);setExpanded(openFolders)
   if(before&&before!==earlier.at(-1))setEarlier([...earlier,before])
  }},
  arrange:{args:['SplitSwitcher.SplitShown'],note:'広い幅の見せ方を替える',run:({settleArrival,setDisplay}:Methods,to:Methods['display'])=>{settleArrival();setDisplay(to)}},
  load:{args:['text'],run:({model,read}:Methods,to:string)=>{if(to&&!model.documents.some(x=>x.path===to&&x.status!=='Unfetched'))read(to)}},
  show:{args:['text'],note:'ファイルを本文に示し、所属を開く',run:({sides,setDisplay,arrival,expanded,openFolders,setHeading,setTaken,setChosenPath,setChosenStep,setExpanded,setFind,load}:Methods,to:string)=>{
   setDisplay(sides);setTaken(arrival?.turn);setChosenPath(to);setChosenStep(1);setFind('');setHeading(undefined);setExpanded([...new Set([...expanded,...openFolders,...above(to)])]);load(to)
  }},
  visit:{args:['text'],note:'別のファイルを開き、いまのファイルを順路に残す',run:({path,before,fresh,earlier,setEarlier,setLater,show}:Methods,to:string)=>{
   if(to!==path&&path){setEarlier([...earlier,...(fresh&&before&&before!==earlier.at(-1)?[before]:[]),path]);setLater([])}
   show(to)
  }},
  choose:{args:['text'],note:'ツリーの行を選んだ。フォルダーは開閉し、続きの行は残りを読む',run:({rows,openFolders,expand,visit,readRest,children}:Methods,id:string)=>{
   const x=rows.find(r=>r.id===id)
   if(x?.kind==='Folder')expand(openFolders.includes(id)?openFolders.filter(f=>f!==id):[...openFolders,id])
   // 読み終えると、この行はなくなる。焦点は、一覧へ先に移す。
   if(x?.kind==='Rest'){readRest(x.name);children.Listing?.focus()}
   if(x?.kind==='File')visit(id)
  }},
  expand:{args:['text[]'],run:({settleArrival,setExpanded}:Methods,to:readonly string[])=>{settleArrival();setExpanded(to)}},
  travel:{args:['number'],note:'順路の前か次のファイルへ移る',run:({before,after,path,fresh,earlier,later,setEarlier,setLater,show,afterUpdate,children}:Methods,way:number)=>{
   const to=way<0?before:after
   if(!to)return
   if(way<0){if(!fresh||to===earlier.at(-1))setEarlier(earlier.slice(0,-1));setLater([path,...(fresh?[]:later)])}
   else{setLater(later.slice(1));setEarlier([...earlier,path])}
   show(to)
   // 移った先に続きがないと、押したボタンが使えなくなり、焦点を失う。
   afterUpdate(()=>children.Reader?.focus())
  }},
  reveal:{args:['text'],note:'所属のフォルダーを、ツリーで示す',run:({settleArrival,narrow,sides,setDisplay,openFolders,setExpanded,setQuery,setChosenStep,afterUpdate,children}:Methods,id:string)=>{
   settleArrival();if(!narrow&&sides==='Second')setDisplay('Both')
   setQuery('');setExpanded([...new Set([...openFolders,...above(id),id])]);setChosenStep(0);afterUpdate(()=>children.Listing?.focus())
  }},
  turnStep:{args:['number'],note:'一覧へ戻ったときは、開いていた行へ焦点を戻す',run:({settleArrival,setChosenStep,afterUpdate,children}:Methods,to:number)=>{settleArrival();setChosenStep(to>0?1:0);if(to<=0)afterUpdate(()=>(children.Tree??children.Listing)?.focus())}},
  search:{args:['text'],run:({setQuery}:Methods,to:string)=>setQuery(to)},
  clearSearch:{run:({setQuery}:Methods)=>setQuery('')},
  showRaw:{args:['boolean'],run:({setRaw}:Methods,on:boolean)=>setRaw(on)},
  showWrapped:{args:['boolean'],run:({setWrap}:Methods,on:boolean)=>setWrap(on)},
  showContents:{args:['boolean'],run:({setContentsOpen}:Methods,on:boolean)=>setContentsOpen(on)},
  seek:{args:['text'],run:({setFind}:Methods,to:string)=>setFind(to)},
  findNext:{args:['number'],note:'前か次の一致へ移る',run:({children}:Methods,way:number)=>(children.Document??children.Code)?.find(way<0?-1:1)},
  jump:{args:['text'],run:({children}:Methods,id:string)=>children.Document?.jump(id)},
  watch:{args:['MarkdownViewer.MarkdownViewerSummary'],note:'本文の見出しと一致を覚える。読み終えるのを待っていた見出しがあれば、そこへ移る',run:({heading,setHeading,setSeen,afterUpdate,children}:Methods,now:Glance)=>{
   setSeen({toc:now.toc,matches:now.matches,current:now.current})
   if(!heading||!now.toc.length)return
   const to=heading;setHeading(undefined);afterUpdate(()=>children.Document?.jump(to))
  }},
  count:{args:['CodeViewer.CodeMatches'],run:({setSeen}:Methods,now:Omit<Glance,'toc'>)=>setSeen(old=>({...old,matches:now.matches,current:now.current}))},
  follow:{args:['MarkdownViewer.Reference'],returns:'MarkdownViewer.FollowResult',note:'文書の中の参照を開く。開けないときは、いまの文書を残して理由を返す',run:({model,visit,openExternal,setHeading,afterUpdate,children}:Methods,to:Reference):FollowResult=>{
   if(to.kind==='external')return to.href&&openExternal(to.href)?'opened':'missing'
   if(to.kind!=='file'||!to.path)return 'outside'
   const {path,anchor}=to
   if(model.documents.some(x=>x.path===path&&x.status==='Denied'))return 'denied'
   // 一覧にまだ出ていないフォルダーの中なら、ないとは言えない。開いて、内容を取得する。
   if(!model.entries.some(x=>x.path===path)&&!model.rest.some(r=>!r.folder||path.startsWith(r.folder+'/')))return 'missing'
   const read=model.documents.some(x=>x.path===path&&x.status==='Ready')
   visit(path)
   if(anchor&&read)afterUpdate(()=>children.Document?.jump(anchor))
   else if(anchor)setHeading(anchor)
   return 'opened'
  }},
  picture:{args:['MarkdownViewer.Reference','text'],returns:'text|empty',run:({model}:Methods,to:Reference)=>sourceOf(model.documents.find(x=>x.path===to.path))},
  showChange:{run:({entry,settleArrival,open}:Methods)=>{if(!entry?.state)return;settleArrival();open({to:'change',item:entry.path,part:entry.state==='Staged'?'file:index':'file:changes'})}},
  update:{run:({refresh,setResult}:Methods)=>setResult(refresh()?str('Workbench.Files.Refreshed'):str('Workbench.Files.RefreshFailed'))},
  detachView:{run:({path,detach}:Methods)=>detach(path?[{key:'path',value:path}]:[])},
  focus:{public:true,note:'内容へ焦点を移す。見出しを指して着いたときは、その見出しへ移す',run:({arrival,fresh,path,narrow,sides,setHeading,children}:Methods)=>{
   const part=fresh?arrival?.part:undefined
   if(part?.startsWith('#')){if(children.Document){children.Document.jump(part.slice(1));return}setHeading(part.slice(1))}
   if(path&&(narrow||sides!=='First'))children.Reader?.focus();else children.Listing?.focus()
  }}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',appearance:lowPage,props:{heading:true,narrow:bind('narrow')},slots:{
   title:[text('Title','HeadingLarge',str('Workbench.Function.Files'),{lines:'Keep'})],
   actions:[frame('Tools',{...row,Gap:'L3'},[
    when(present('result'),text('Result','BodySmall',bind('result'),{role:'Status'})),
    when(present('origin'),button('Back',bind('origin'),event('goBack'))),
    iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('update')),
    when(all(ready,wide),iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'))),
    when(all(ready,not('narrow')),{part:'Shown',of:'SplitSwitcher.Primary',props:{first:str('Workbench.Files.TreeRegion'),second:str('Workbench.Files.ReaderRegion'),value:bind('sides'),onChange:event('arrange')}})
   ])],
   filter:[when(all(ready,any(wide,equals('step',0))),{part:'Filter',of:'FilterBar.Primary',props:{label:str('Workbench.Files.Search'),value:bind('query'),onChange:event('search'),reset:choose('query',event('clearSearch')),shown:bind('shown.length'),total:bind('model.entries.length'),keepClear:true}})],
   children:[
    {part:'Sides',of:'SplitView.Primary',appearance:lowRegion,when:ready,props:{memoryId:concat(bind('memoryId'),' Sides'),narrow:choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('turnStep')}),regions:[
     {name:str('Workbench.Files.TreeRegion'),min:20,visibility:choose(all(not('narrow'),equals('sides','Second')),'Collapsed','Visible')},
     {name:str('Workbench.Files.ReaderRegion'),min:30,visibility:choose(all(not('narrow'),equals('sides','First')),'Collapsed','Visible')}
    ]},children:[listing,reader]},
    when(not(ready),state('Unread',choose(equals('model.status','Loading'),'Loading',choose(equals('model.status','Failure'),'Failure','Denied')),
     choose(equals('model.status','Loading'),str('Workbench.Files.Loading'),choose(equals('model.status','Failure'),str('Workbench.Files.Failure'),str('Workbench.Files.NoPermission'))),
     choose(equals('model.status','Loading'),undefined,str('Workbench.Files.UnreadAdvice'))))
   ]
  }}
 ]}
} satisfies ScreenDefinition
