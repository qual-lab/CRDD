import {all,any,bind,call,choose,concat,equals,event,messages,nodes,not,present,raised,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Asked,Arranged,Child,ChildState,Command,CopyScope,Density,Destination,DiffPane,Exchange,FileAction,FileChange,FoldPart,Group,Kind,Listing,Model,Operation,Origin,RowList,Rule,RulePart,Selection,SourceControlMethods as Methods,SourceControlScope as Scope,TermPart} from '@ui/Workbench/screens/SCR-000021'
import type {DiffViewerSummary} from '@ui/Standard/DiffViewer'
import type {Press} from '@crdd/design/parts'
/** 表示の並びと名前。切替の項目と、見本で選ぶ状態が、同じものを使う。 */
export const views=[
 {id:'tree',label:str('Workbench.SourceControl.View.Tree')},
 {id:'review',label:str('Workbench.SourceControl.View.Review')},
 {id:'log',label:str('Workbench.SourceControl.View.History')},
 {id:'subs',label:str('Workbench.SourceControl.View.Submodules')},
 {id:'ignore',label:str('Workbench.SourceControl.View.Ignore')}
] as const
type View=typeof views[number]['id']
/** 左右の見せ方。 */
type Shown=Methods['view']
const on=(...ids:readonly View[]):Test=>any(...ids.map(id=>equals('page',id)))
/** Git の変更記号と Changed File Item の変更の種別の対応。意味の対応は画面が持ち、印と色は Changed File Item が持つ。 */
const kinds={A:'Added',M:'Modified',D:'Deleted',R:'Renamed','?':'Untracked','!':'Conflicted',S:'Submodule'} as const satisfies Record<Kind,string>
/** 追加・削除した行数。 */
const changedLines=(files:readonly FileChange[])=>{
 let added=0,removed=0
 for(const f of files)for(const l of f.lines){
  if(l.after!==null)added++
  if(l.before!==null)removed++
 }
 return {added,removed}
}
/** 並びにある名前か。多くの行を調べる間、並びを探し直さない。 */
const among=(list:readonly string[])=>{
 const known=new Set(list)
 return (x:string)=>known.has(x)
}
/** 一覧の行。選択は、検索で隠れていない行だけに示す。 */
const rowsOf=({files,active}:Listing)=>{
 const chosen=among(active)
 return files.map(f=>({path:f.path,kind:kinds[f.kind],lines:changedLines([f]),selected:chosen(f.path)}))
}
/** 上下に並べた、相手の一覧。 */
const beside={index:'changes',changes:'index',commits:'history',history:'commits'} as const satisfies Record<FoldPart,FoldPart>
/** 行を一段で示せる、一覧の幅（px）。履歴は、作成者・日時・ハッシュの欄の分だけ広く要る。 */
const densityOf=(width:number):Density=>({files:width>=420,commits:width>=520})
/** 子の状態。取得の要否を先に見て、版は親の記録と比べる。 */
const stateOf=(c:Child):ChildState=>c.missing?'FetchRequired':!c.head?'NotExpanded':c.head!==c.record?'VersionDiffers':'Expanded'
const stateNames:Readonly<Record<ChildState,Str>>={FetchRequired:str('Workbench.SourceControl.Submodule.FetchRequired'),NotExpanded:str('Workbench.SourceControl.Submodule.NotExpanded'),VersionDiffers:str('Workbench.SourceControl.Submodule.VersionDiffers'),Expanded:str('Workbench.SourceControl.Submodule.Expanded')}
const matches=(word:string,query:string)=>word.toLowerCase().includes(query.toLowerCase())
const pathsOf=(files:readonly FileChange[])=>files.map(f=>f.path)
/** 一覧の選択。どの行を選んだかは画面が持ち、検索で隠れた選択は残す。 */
const scope=(picked:Selection,group:string,visible:readonly string[])=>{
 const ids=picked.group===group?picked.ids:[],active=ids.filter(among(visible))
 return {active,hidden:ids.length-active.length}
}
const pick=(was:Selection,group:string,id:string,multi:boolean):Selection=>{
 const ids=was.group===group&&multi?was.ids:[]
 return {group,ids:ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]}
}
const bulk=(was:Selection,group:string,visible:readonly string[],all:boolean):Selection=>{
 const shown=among(visible),hidden=was.group===group?was.ids.filter(x=>!shown(x)):[]
 return {group,ids:all?[...hidden,...visible]:hidden}
}
/** 起点（from）から to までの範囲選択。keep は、範囲の外にある今の選択を残すか。 */
const rangeSelection=(was:Selection,group:string,ids:readonly string[],from:number,to:number,keep:boolean):Selection=>{
 const listed=among(ids),retained=was.group===group?was.ids.filter(id=>keep||!listed(id)):[]
 return {group,ids:[...new Set([...retained,...ids.slice(Math.min(from,to),Math.max(from,to)+1)])]}
}
/** 一覧の一つ分。検索で隠れた選択は保ったまま、操作の対象（active）から外す。 */
const listed=(files:readonly FileChange[],query:string,group:string,picked:Selection,multi:boolean):Listing=>{
 const shown=files.filter(f=>matches(f.path,query)),{active,hidden}=scope(picked,group,pathsOf(shown))
 return {files:shown,shown:shown.length,total:files.length,active,hidden,multi}
}
/** 表示を初めて開いたときの選択。 */
const firstPick=(view:View,changes:readonly FileChange[],history:readonly FileChange[]):Selection=>
 view==='log'?{group:'history',ids:pathsOf(history.slice(0,3))}:{group:'changes',ids:pathsOf(changes.slice(0,1))}
/** 初期値を求めるときに読める公開入力。 */
type Start=Pick<Scope,'model'|'workspace'|'initialView'|'initialPosition'>
const failed=str('Workbench.SourceControl.Result.Failed')
/** 失う内容のある操作と、その確認の種類。 */
const losses={discard:'DiscardChanges',unstage:'UnstageWithLoss',stage:'ReplaceStagedChanges'} as const
/** 対象を読めていない間の値。取得中・取得できない・読む権限がないを分ける。 */
const byStatus=(loading:Value,failure:Value,denied:Value):Value=>choose(equals('model.status','loading'),loading,choose(equals('model.status','failure'),failure,denied))
const unread=byStatus(str('Workbench.SourceControl.Status.Loading'),str('Workbench.SourceControl.Status.Failure'),str('Workbench.SourceControl.Status.Denied'))
/** 確認に共通の構成。取り消すと、対象・入力・選択を保つ。able は、対象を読めていて、確認を出したときから変わっていない間だけ確定できるもの。 */
const confirm=({title,loss,action,tone='Danger',able,notices=[]}:{title:Value;loss:Value;action:Value;tone?:'Danger'|'Primary';able?:Test;notices?:readonly Placed[]}):Placed=>({
 part:'Dialog',of:'Dialog.Primary',props:{title,cancel:event('cancel')},children:[
  sentence('Loss',words(loss)),
  ...notices,
  frame('Actions',row,[
   button('Cancel','Secondary',str('Standard.Action.Cancel'),event('cancel')),
   button('Run',tone,action,event('confirm'),able?{props:{disabled:not(able)}}:{})
  ])
 ]
})
/** 元に戻せない操作の確認。対象を読めなくなったときと、対象が変わったときは、その場で伝えて確定を止める。 */
const lose=(title:Str,loss:Str,action:Str):Placed=>confirm({title,loss,action,able:all('ready',not('lapsed')),notices:[
 notice('Unread','Alert',not('ready'),words(unread)),
 notice('Lapsed','Alert',all('ready','lapsed'),words(str('Workbench.SourceControl.Message.TargetChanged')))
]})
/** 確認を出したときの版のまま、操作できる状態か。 */
const sameRevision=({model}:Scope,{revision}:{revision:number})=>revision===model.revision,isReady=({ready}:Scope)=>ready
const asked={confirm:{note:'確定'},cancel:{note:'取消。閉じる・Esc も同じ'}}
const aimed={paths:'text[]',partial:'text[]',revision:'number'} as const
const stagedLoss=str('Workbench.SourceControl.Message.StagedLoss',{count:bind('args.paths.length'),paths:bind('args.paths'),partial:bind('args.partial')})
/** 規則の出どころの名前。一覧の見出しと、選んだ規則の出どころで共有する。 */
const ruleSources={Own:str('Workbench.SourceControl.Ignore.Own'),Standard:str('Workbench.SourceControl.Ignore.Standard')}
/** 規則を指す名前。前後に足し引きされても同じ規則を指せるよう、行の順ではなく本文で決める。same は、前にある同じ本文の数。 */
const ruleKey=(raw:string,group:0|1=0,same=0)=>group+':'+same+':'+raw
const numbered=(list:readonly string[],group:0|1,first:number):Rule[]=>
 list.map((raw,n)=>({key:ruleKey(raw,group,list.slice(0,n).filter(x=>x===raw).length),source:group?'Standard':'Own',raw,line:first+n,locked:group===1}))
/** 除外の規則。利用者設定の後に CRDD の標準を並べる。行番号は、それぞれの見出しの行を含めて数える。 */
export const rulesOf=({ignore,standard}:Pick<Model,'ignore'|'standard'>):Rule[]=>[...numbered(ignore,0,2),...numbered(standard,1,ignore.length+6)]
// 五つの表示が共有する配置。見た目と配置は、すべて部品の公開入力（appearance）で渡し、画面は CSS を持たない。
type Box=Readonly<Record<string,Value>>
/** 操作や文字の横並び。入りきらないときは折り返す。 */
const row={Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}
/** 一行を占める横並び。左右の端へ寄せる。 */
const line={...row,WidthMode:'Fixed',Width:{value:100,unit:'%'},Justify:'SpaceBetween'}
/** 一覧の見出しの行。名前と件数、操作の間を詰める。 */
const heading={...line,Gap:'L3'}
/** 詳細の見出しの行。名前のすぐ後に操作を置く。 */
const caption={...row,Gap:'L8'}
const cluster={...row,Gap:'L3'}
const tight={...row,Gap:'L2'}
/** 縦積み。置いた場所の幅いっぱいに広げる。 */
const stack={WidthMode:'Fill'}
/** 文章の欄。段落と見出しの間を一行の文字の大きさだけあける。 */
const prose={Gap:'L7',PaddingBlock:'L7'}
// 下部は面の 55%、コミット詳細を含む差分の見出しは 65% までとし、超えた分はその領域だけを送る。割合の基準は面の高さ。
const limited=(value:number)=>({Container:{MaxHeight:{value,unit:'%'},Scroll:'Vertical'}})
const footerLimit={Footer:limited(55)},headerLimit={Header:limited(65)}
/** 低い画面：領域の最小の高さを保ち、足りない高さは本文の全体を送る。 */
const lowRegion={Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}}
const words=(value:Value):Placed=>({value})
/** 見出しの文字。太さだけを決め、大きさと色は置いた場所の文字に合わせる。 */
const strong=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'@Text',props:{role:'Strong'},appearance:{Text:{FontWeight:'Semantic.Base.Typography.Semibold.FontWeight'}},children})
/** 閲覧・操作している対象の名前。見出しより強い色で示す。 */
const subject=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'@Text',props:{role:'Strong'},appearance:{Text:{Fill:'Semantic.Base.Structural.Strong.Color',FontWeight:'Semantic.Base.Typography.Semibold.FontWeight'}},children})
/** 文章の一段落。前後を一行の文字の大きさだけあける。 */
const sentence=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'@Text',props:{role:'Paragraph'},appearance:{MarginBlock:{value:1,unit:'em'}},children})
/** 結果や注意の一段落。現れたことを読み上げる。 */
const notice=(id:string,role:'Status'|'Alert',when:Test,...children:readonly Placed[]):Placed=>({part:id,of:'@Region',when,props:{role},appearance:{Flow:'Text',MarginBlock:{value:1,unit:'em'}},children})
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({
 part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})
})
/** 離れると失う入力の文。両方・下書き・除外パターンの順に渡す。 */
const losing=(both:Value,draft:Value,pattern:Value):Value=>choose(all('args.draft','args.pattern'),both,choose('args.draft',draft,pattern))
/** 送らずに固定した操作の行。共通の知らせに覆わせない。 */
const fixed:Box={keepClear:true}
const text=(id:string,variant:string,children:Value|readonly Placed[],props?:Box):Placed=>({
 part:id,of:'Text.'+variant,children:Array.isArray(children)?children as readonly Placed[]:[words(children as Value)],...(props?{props}:{})
})
const paragraph=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'Frame.Primary',props:{role:'Paragraph'},children:[text(id+'Text','BodyLarge',children)]})
type More={props?:Box;when?:Test}
const button=(id:string,variant:'Primary'|'Secondary'|'Danger',label:Value|readonly Placed[],onClick:Value,{props,...more}:More={}):Placed=>({
 part:id,of:'Button.'+variant,props:{onClick,...props},children:Array.isArray(label)?label as readonly Placed[]:[words(label as Value)],...more
})
const toggle=(id:string,label:Value,pressed:Value,onPressedChange:Value,when?:Test):Placed=>({
 part:id,of:'Button.Toggle',props:{pressed,onPressedChange},children:[words(label)],...(when?{when}:{})
})
const iconButton=(id:string,icon:Value,label:Value,onClick:Value,{props,...more}:More={}):Placed=>({
 part:id,of:'IconButton.Primary',props:{label,onClick,...props},children:[{part:id+'Icon',of:'Icon.Small',props:{icon}}],...more
})
const state=(id:string,kind:Value,message:Value,more?:{description?:Value;when?:Test}):Placed=>({
 part:id,of:'StateView',props:{kind,message,...(more?.description===undefined?{}:{description:more.description})},...(more?.when?{when:more.when}:{})
})
/** 取り込み・送信の前に、相手と双方の版を示す。いまの幅の中で確かめ、書きかけの入力を残す。 */
const exchange:Placed={...frame('Exchange',{WidthMode:'Fill',Gap:'L4',PaddingBlock:'L4'},[
 strong('ExchangeTitle',words(choose(equals('exchanging','pull'),str('Workbench.SourceControl.Exchange.Pull'),str('Workbench.SourceControl.Exchange.Push')))),
 frame('ExchangeVersions',{...row,Gap:'L8'},[
  text('ExchangeRemote','BodyMedium',str('Workbench.SourceControl.Exchange.Remote',{tracking:bind('trackingName'),head:choose(present('model.source.remote'),bind('model.source.remote'),str('Standard.State.Unset'))})),
  text('ExchangeLocal','BodyMedium',str('Workbench.SourceControl.Exchange.Local',{branch:bind('model.source.branch'),head:bind('model.source.head')}))
 ]),
 text('ExchangeCount','BodyMedium',choose(equals('exchanging','pull'),str('Workbench.SourceControl.Exchange.Behind',{count:bind('behind')}),str('Workbench.SourceControl.Exchange.Ahead',{count:bind('ahead')}))),
 {...text('ExchangeBarrier','BodyMedium',bind('barrier'),{role:'Alert'}),when:present('barrier')},
 {...text('ExchangeNote','BodySmall',str('Workbench.SourceControl.Exchange.PullNote'),{tone:'Secondary'}),when:all(equals('exchanging','pull'),not(present('barrier')))},
 frame('ExchangeActions',row,[
  button('ExchangeCancel','Secondary',str('Standard.Action.Cancel'),event('closeExchange')),
  button('ExchangeRun','Primary',choose(equals('exchanging','pull'),str('Workbench.SourceControl.Operation.Pull'),str('Workbench.SourceControl.Operation.Push')),event('runExchange'),{props:{disabled:present('barrier')}})
 ])
],{...fixed,role:'Group',label:choose(equals('exchanging','pull'),str('Workbench.SourceControl.Exchange.Pull'),str('Workbench.SourceControl.Exchange.Push'))}),when:all('shown',on('tree','log','subs'),present('exchanging'),present('model.source'))}
/** 受け付けたが、結果が分からない依頼。もう一度頼まず、結果を照会する。 */
const unsettled:Placed={...frame('Pending',{WidthMode:'Fill',Gap:'L4'},[
 {part:'PendingItem',of:'Container.Card',each:{of:bind('model.requests'),as:'q',key:bind('q.id')},children:[frame('PendingBody',line,[
  frame('PendingWords',{Gap:'L1'},[text('PendingTitle','BodyMedium',str('Workbench.Shared.Pending',{label:bind('q.label')}),{weight:'Bold'}),text('PendingNote','BodySmall',str('Workbench.Shared.PendingNote',{id:bind('q.id')}),{tone:'Secondary'})]),
  button('Inquire','Secondary',str('Workbench.Shared.Inquire'),event('inquireRequest',bind('q.id')))
 ])]}
],{role:'Status'}),when:all('ready',present('model.requests'))}
/** 取り込みの途中。外で直した内容を取り直し、ステージして、競合がなくなったら完了する。 */
const merging:Placed={part:'Merging',of:'Container.Card',when:all('shown',present('model.merging')),children:[frame('MergingBody',{WidthMode:'Fill',Gap:'L4'},[
 frame('MergingHead',line,[
  frame('MergingWords',{Gap:'L1'},[
   strong('MergingTitle',words(str('Workbench.SourceControl.Merging.Title',{from:bind('model.merging.from')}))),
   text('MergingState','BodyMedium',choose(equals('conflicts',0),str('Workbench.SourceControl.Merging.Ready',{message:bind('model.merging.message')}),str('Workbench.SourceControl.Merging.Left',{count:bind('conflicts'),marked:bind('marked')})))
  ]),
  button('MergingRun','Primary',str('Workbench.SourceControl.Merging.Complete'),event('completeMerge'),{props:{disabled:any(not('model.edit'),'completing',not(equals('conflicts',0)))}})
 ]),
 {...text('MergingNote','BodySmall',str('Workbench.SourceControl.Merging.Note'),{tone:'Secondary'}),when:not(equals('conflicts',0))}
])]}
/** 表示を切り替えて戻ったときに、一覧・詳細のスクロール位置を復元する。name は、表示の中で位置を分ける名前。 */
const kept=(...name:readonly Value[]):Box=>({memoryId:concat(bind('page'),' ',...name)})
/** 作業の面。見出し・下部は固定し、本文だけをスクロールする。一覧の面は本文の余白を持たない。 */
const pane=(id:string,label:Value,slots:Readonly<Record<string,readonly Placed[]>>,{detail=false}:{detail?:boolean}={}):Placed=>({
 part:id,of:'Container.Panel',props:{label,...kept(id)},
 appearance:{...(detail?footerLimit:{}),Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',Gap:'None',...(detail?{}:{PaddingInline:'None'})}}},
 slots
})
/** 狭い幅では、並びの順に一段ずつ進み戻る。戻る操作と見せる領域は Split View が受け持つ。 */
const drill=choose('narrow',{method:'DrillDown',active:bind('step'),onChange:event('switchStep',raised())})
/** 広い幅で見せる条件。狭い幅では Split View が段で決めるため、ここでは絞らない。両方で絞ると、見える領域がなくなる。 */
const wide=(when:Test):Value=>choose('narrow','Visible',choose(when,'Visible','Collapsed'))
/** 一覧に割り当てた幅を、領域ごとに一度だけ測る。行は測らない。 */
const measured=(id:string,...children:readonly Placed[]):Placed=>({part:id+'Room',of:'@Region',props:{onMeasure:event('fitLists',raised(0))},appearance:{WidthMode:'Fill',HeightMode:'Fill'},children})
/** 一覧の幅から選ぶ、行の表示。同じ一覧の行は、いつも同じ高さになる。 */
const rows=(of:'files'|'commits')=>choose('dense.'+of,'Compact','Primary')
/** 一覧と詳細を左右に分ける表示。配分は、Split View が表示ごとに覚える。見せる側だけを画面が選び、隠した側の実体は保つ。 */
const split=(id:string,when:Test,first:Placed,...rest:readonly Placed[]):Placed=>({
 part:id,of:'SplitView',when,appearance:lowRegion,props:{memoryId:id,narrow:drill,regions:[
  {name:str('Workbench.SourceControl.View.List'),weight:45,min:30,visibility:wide(not(equals('view','Second')))},
  {name:str('Workbench.SourceControl.View.Detail'),weight:55,min:30,visibility:wide(not(equals('view','First')))}
 ]},children:[measured(id,first),...rest]
})
/** 選択を変えずに次の段へ進む操作。複数選択のときは、行を選んでも進まない。 */
const onward=(id:string,label:Value,props:Box={}):Placed=>button(id,'Secondary',label,event('advance',{from:'onward'}),{props,when:bind('narrow')})
const filter=(id:string,part:string,label:Value,shown:Value,total:Value,props?:Box):Placed=>({
 part:id,of:'FilterBar',props:{...fixed,label,value:bind('terms.'+part),onChange:event('search',part,raised()),shown,total,...props}
})
const selectedFiles=(id:string,shown:Value,total:Value):Placed=>({part:id,of:'Count',props:{mode:'Selected',value:shown,total},appearance:{Label:{Text:{LineHeight:'Semantic.Base.Typography.Heading.LineHeight'}}}})
const move=(side:string,id:string,label:Value,icon:string,able:string,kind:'file'|'change',step:1|-1)=>
 iconButton(side+id,icon,label,call(side+'Diff.move',kind,step),{props:{disabled:not('diff.'+able)}})
/** 差分の操作帯。Diff Viewer の外に置き、可否は Diff Viewer の状態の通知から決める。 */
const band=(side:string,title:Value):Placed=>frame(side+'Band',{...stack,Gap:'L2'},[
 frame(side+'BandTitle',line,[strong(side+'BandName',words(title)),frame(side+'BandView',row,[
  toggle(side+'Compare',str('Workbench.SourceControl.Diff.Compare'),bind('split'),event('compareSides')),
  toggle(side+'Wrap',str('Workbench.SourceControl.Diff.Wrap'),bind('wrap'),event('wrapLines')),
  ...(side==='Review'?[]:[iconButton(side+'ReadFile','files',str('Workbench.SourceControl.Diff.ReadFile'),event('readFile'),{props:{disabled:not(present('readable'))}})])
 ])]),
 frame(side+'BandFiles',line,[text(side+'BandCount','BodySmall',str('Workbench.SourceControl.Diff.FileCount',{count:bind('diff.files')})),frame(side+'BandMoves',tight,[
  iconButton(side+'Seek','search',str('Workbench.SourceControl.Diff.Find'),event('seekDiff',side),{props:{expanded:bind('seeking'),disabled:not(any('diff.files','seeking'))}}),
  iconButton(side+'Copy','copy-diff',str('Workbench.SourceControl.Diff.Copy'),event('copyDiff',side,'All'),{props:{disabled:not('diff.files')}}),
  // 一つだけを示しているときは、全体の写しと同じになる。
  iconButton(side+'CopyFile','copy-file',choose(present('diff.path'),str('Workbench.SourceControl.Diff.CopyFile',{path:bind('diff.path')}),str('Workbench.SourceControl.Diff.CopyCurrent')),event('copyDiff',side,'File'),{props:{disabled:not(present('diff.path'))},when:not(equals('diff.files',1))}),
  {part:side+'Expansion',of:'ExpansionControl.Primary',props:{label:str('Workbench.SourceControl.Diff.Expansion'),onExpand:call(side+'Diff.expandAll'),onCollapse:call(side+'Diff.collapseAll'),canExpand:bind('diff.canExpand'),canCollapse:bind('diff.canCollapse')}},
  move(side,'PreviousFile',str('Workbench.SourceControl.Diff.PreviousFile'),'previous-file','previousFile','file',-1),
  move(side,'NextFile',str('Workbench.SourceControl.Diff.NextFile'),'next-file','nextFile','file',1),
  move(side,'PreviousChange',str('Workbench.SourceControl.Diff.PreviousChange'),'previous-change','previousChange','change',-1),
  move(side,'NextChange',str('Workbench.SourceControl.Diff.NextChange'),'next-change','nextChange','change',1)
 ])]),
 // 差分の本文の検索。一覧のファイル名の絞り込みとは別に働く。
 {part:side+'Finder',of:'@Region',when:bind('seeking'),props:{role:'Group',label:str('Workbench.SourceControl.Diff.Find'),onKey:event('leaveSeek',side,raised(0))},appearance:{Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'Semantic.Base.Spacing.L2.Size',WidthMode:'Fill'},children:[
  {part:side+'Term',of:'TextField.Search',props:{label:str('Workbench.SourceControl.Diff.Find'),value:bind('term'),onChange:event('seekTerm'),onKey:event('stepSeek',side,raised(0),raised(1))}},
  // 件数は部品が数えた後に届く。いまの語の件数が届くまでは、前の語の件数も「一致なし」も示さない。
  // 読み上げの知らせは、先に置いた欄の文が替わったときに届く。語がない間も、欄は残す。
  text(side+'Found','BodySmall',choose(all(present('sought'),equals('diff.query',bind('sought'))),choose('diff.matches',choose('diff.current',str('Workbench.Files.Matches',{current:bind('diff.current'),total:bind('diff.matches')}),str('Workbench.SourceControl.Diff.Found',{total:bind('diff.matches')})),str('Workbench.Files.NoMatches')),''),{role:'Status'}),
  ...([['Previous','previous-column',str('Workbench.Files.FindPrevious'),-1],['Next','next-column',str('Workbench.Files.FindNext'),1]] as const).map(([id,icon,label,step])=>iconButton(side+'Find'+id,icon,label,call(side+'Diff.find',step),{props:{disabled:not('diff.matches')}})),
  iconButton(side+'ToFound','go',str('Workbench.SourceControl.Diff.ToFound'),call(side+'Diff.focusMatch'),{props:{disabled:not('diff.current')}}),
  iconButton(side+'EndSeek','close',str('Workbench.SourceControl.Diff.EndFind'),event('endSeek',side))
 ]}
],fixed)
/** 差分。header は操作帯の前に置く中身。 */
const difference=(side:string,title:Value,props:Box,{header,footer,limits=footerLimit,identity}:{header?:readonly Placed[];footer?:readonly Placed[];limits?:Value;identity?:Value}={}):Placed=>({
 part:side+'Diff',of:'DiffViewer.Primary',variant:choose('split','Split','Primary'),...(identity===undefined?{}:{identity}),
 appearance:{Panel:limits},props:{wrap:bind('wrap'),query:bind('sought'),onStatusChange:event('reportDiff'),onCopied:event('tellCopied'),...props},
 slots:{header:header?[frame(side+'DiffHeader',stack,[...header,band(side,title)])]:[band(side,title)],...(footer?{footer}:{})}
})
// 作業ツリー（tree）とコミット履歴（log）。どちらも、変更ファイルの一覧で選んだ差分を見る。
const sideOf={index:'Staged',changes:'Unstaged',history:'Committed'} as const
/** 検索で隠れているファイルがあるか。 */
const hiding=(g:Group)=>not(equals(g+'.shown',bind(g+'.total')))
const unselected=not(present('current'))
const listing=(g:Group,title:Value):readonly Placed[]=>{
 const side=sideOf[g],when=(first:Value,second:Value,third:Value)=>{
  const rest=choose(hiding(g),second,third)
  return g==='history'?choose(unselected,first,rest):rest
 }
 return [
  {...frame(side+'Hidden',{PaddingInline:'L8',PaddingBlock:'L2'},[text(side+'HiddenText','BodySmall',
   str('Workbench.SourceControl.Change.HiddenFiles',{shown:bind(g+'.shown'),total:bind(g+'.total'),hidden:bind(g+'.hidden')}),{tone:'Secondary'})]),when:hiding(g)},
  {part:side+'List',of:'List.Primary',props:{label:title},slots:{
   empty:[state(side+'Empty',when('Unselected','NoResults','Empty'),when(str('Workbench.SourceControl.Change.NoCommitSelected'),str('Workbench.SourceControl.Change.NoMatches'),str('Workbench.SourceControl.Change.NoFiles')))],
   children:[{part:side+'File',of:'ChangedFileItem.Primary',variant:rows('files'),each:{of:bind(g+'Rows'),as:'f',key:bind('f.path')},props:{
    kind:bind('f.kind'),path:bind('f.path'),lines:bind('f.lines'),selected:bind('f.selected'),
    onSelect:event('chooseFile',g,bind('f.path'),raised())
   }}]
  }}
 ]
}
const selection=(g:Group):Placed=>({part:sideOf[g]+'Selection',of:'MultiSelectionControl',props:{
 count:bind(g+'.shown'),selectedCount:bind(g+'.active.length'),pressed:bind(g+'.multi'),
 onPressedChange:event('selectMany',g,raised()),apply:event('selectAll',g,raised())
}})
const none=(g:Group|'review')=>not(present(bind(g+'.active')))
/** 上下に並べた一覧の一つ。見出しで開閉し、開閉の図柄は左端に置く。本文だけを送る。 */
const fold=(id:string,part:'index'|'changes'|'commits'|'history',title:Value,{count,actions,children}:{count:readonly Placed[];actions:readonly Placed[];children:readonly Placed[]},props:Box={}):Placed=>({
 part:id,of:'AccordionItem.Primary',appearance:{Container:{HeightMode:'Fill'},Region:{Content:{Container:{Scroll:'Vertical'}}}},
 props:{...kept(id),disclosure:'Start',expanded:not('folded.'+part),onExpandedChange:event('foldList',part,raised()),...props},
 slots:{title:[text(id+'Title','BodyMedium',title,{weight:'Bold'})],count,actions:[frame(id+'Actions',{...cluster,WidthMode:'Hug'},actions,fixed)],children}
})
/** ステージ済み・未ステージ。同じ面の中で、独立に開閉する。 */
const section=(g:'index'|'changes',title:Value,...actions:readonly Placed[]):Placed=>fold(sideOf[g],g,title,{
 count:[selectedFiles(sideOf[g]+'Count',bind(g+'.active.length'),bind(g+'.shown'))],actions:[selection(g),...actions],children:listing(g,title)
})
/** 見出しの行に置く検索。件数は見出しが示す。 */
const finder=(id:string,part:TermPart,label:Value,placeholder?:Value):Placed=>frame(id,{WidthMode:'Fixed',Width:{value:14,unit:'em'},MaxWidth:{value:100,unit:'%'}},[
 {part:id+'Input',of:'TextField.Search',props:{label,...(placeholder===undefined?{}:{placeholder}),value:bind('terms.'+part),onChange:event('search',part,raised())}}
])
/** lines は、追加・削除した行数の計算の名前。 */
const totals=(side:string,lines:string,format:string):readonly [Placed,Placed]=>[
 text(side+'Added',format,concat('+',bind(lines+'.added')),{tone:'Increase'}),
 text(side+'Removed',format,concat('−',bind(lines+'.removed')),{tone:'Decrease'})
]
/** コミットの入力。対象が変わったときは、確定の前に再確認する。 */
const committing=():readonly Placed[]=>{
 const [plus,minus]=totals('Staged','stagedLines','BodySmall')
 return [
  frame('CommitBar',line,[
   text('CommitTotals','BodySmall',[words(str('Workbench.SourceControl.Commit.Totals',{count:bind('model.index.length')})),words('　'),plus,words('　'),minus],{tone:'Secondary'}),
   frame('CommitOpen',row,[
    {...text('CommitChanged','BodySmall',str('Workbench.SourceControl.Commit.Moved'),{tone:'Secondary'}),when:all('commit.moved',present('commit.draft'),'commit.open')},
    button('CommitToggle','Primary',[
     words(choose('commit.open',str('Workbench.SourceControl.Commit.CloseInput'),choose(present('commit.draft'),str('Workbench.SourceControl.Commit.OpenDraft'),str('Workbench.SourceControl.Commit.Open')))),words(' '),
     {part:'CommitMark',of:'@Text',props:{decorative:true},children:[words(choose('commit.open','⌄','⌃'))]}
    ],event('openCommit',not('commit.open')),{props:{expanded:bind('commit.open'),disabled:any(not('model.edit'),present('model.merging'),all(not('commit.open'),not(present(bind('model.index'))),not(present('commit.draft'))))}})
   ])
  ]),
  {group:[
   {part:'CommitMessage',of:'TextArea',props:{label:str('Workbench.SourceControl.Commit.Message'),placeholder:str('Workbench.SourceControl.Commit.Message'),value:bind('commit.draft'),onChange:event('writeMessage')}},
   frame('CommitActions',{...line,Justify:choose(present('commit.draft'),'SpaceBetween','End')},[
    button('DraftDiscard','Danger',str('Workbench.SourceControl.Commit.DiscardDraft'),event('discardDraft'),{when:present('commit.draft')}),
    button('CommitRun','Primary',choose('commit.moved',str('Workbench.SourceControl.Commit.Recheck'),str('Workbench.SourceControl.Commit.Run')),event('requestCommit'),{props:{disabled:not('commit.ready')}})
   ])
  ],when:bind('commit.open')}
 ]
}
/** 作業ツリー。上下の開閉は画面が持ち、高さの配分と記憶は Split View が持つ。
 狭い幅では操作が折り返すため、領域の最小の高さを残し、入りきらない分は上下をまとめて送る。 */
const tree:readonly [Placed,...Placed[]]=[
 {part:'WorkingTree',of:'Container.Panel',props:{label:str('Workbench.SourceControl.Change.TreeRegion')},appearance:{Content:{Container:{PaddingInline:'None',PaddingBlock:'None',Gap:'None'}}},slots:{
  header:[filter('TreeFilter','tree',str('Workbench.SourceControl.Change.FilterTree'),bind('treeCount.shown'),bind('treeCount.total'))],
  children:[{part:'TreeSplit',of:'SplitView',props:{direction:'Vertical',memoryId:'TreeSplit',regions:[
   {name:str('Workbench.SourceControl.Change.Staged'),min:25,keep:bind('narrow'),folded:bind('folded.index')},
   {name:str('Workbench.SourceControl.Change.Unstaged'),min:25,keep:bind('narrow'),folded:bind('folded.changes')}
  ]},children:[
   section('index',str('Workbench.SourceControl.Change.Staged'),button('Unstage','Primary',concat('− ',str('Workbench.SourceControl.Stage.Remove')),event('handleFiles','index','unstage'),{props:{disabled:any(not('model.edit'),none('index'))}})),
   section('changes',str('Workbench.SourceControl.Change.Unstaged'),
    button('DiscardFiles','Danger',str('Workbench.SourceControl.Stage.Discard'),event('handleFiles','changes','discard'),{props:{disabled:any(not('model.edit'),none('changes'),'conflicted')}}),
    button('Stage','Primary',concat('＋ ',str('Workbench.SourceControl.Stage.Add')),event('handleFiles','changes','stage'),{props:{disabled:any(not('model.edit'),none('changes'),'unready')}}))
  ]}],
  // ファイルを選んでいなくても、コミットの入力へ進める。
  footer:[onward('TreeOnward',str('Workbench.SourceControl.View.ToCommit'))]
 }},
 difference('Tree',choose(equals('group','index'),str('Workbench.SourceControl.Change.HeadToStage'),str('Workbench.SourceControl.Change.StageToTree')),
  {...kept('Diff'),files:bind('selectedFiles'),group:bind('group'),reveal:event('reveal')},{identity:'tree',header:[],footer:committing()})
]
const commitTotals=totals('Commit','commitLines','BodyLarge')
/** 選んだコミットの説明。差分の見出しの中で、それだけを送る。 */
const about:Placed={part:'CommitAbout',of:'Frame.Primary',props:{tabStop:false},appearance:{Container:{WidthMode:'Fill',MaxHeight:{value:20,unit:'dvh'},Scroll:'Vertical'}},children:[{
 part:'CommitDetail',of:'AccordionItem.Primary',appearance:{Region:{Header:{Container:{PaddingInline:'None'}}}},
 props:{title:str('Workbench.SourceControl.History.Detail'),supplement:concat(bind('current.id'),'　',choose(present('current.author'),bind('current.author'),''),'　',choose(present('current.when'),bind('current.when'),'')),expanded:bind('detailOpen'),onExpandedChange:event('openDetail')},
 children:[frame('CommitText',{Gap:'L3'},[
  frame('CommitTitle',line,[subject('CommitName',words(bind('current.title'))),frame('CommitIdRow',row,[{part:'CommitId',of:'Identifier.Copyable',props:{value:bind('current.id')}}])]),
  {...frame('CommitBody',{PaddingBlock:'L3'},[words(bind('current.body'))],{role:'Paragraph'}),when:present('current.body')},
  frame('CommitFoot',{...line,Justify:choose(present('current.reference'),'SpaceBetween','End')},[
   button('CommitReference','Secondary',bind('current.reference'),event('leaveFor',{to:'reference',reference:bind('current.reference')}),{when:present('current.reference')}),
   {...iconButton('CommitReferenceApart','detach',str('Workbench.SourceControl.History.OpenApart',{reference:bind('current.reference')}),event('openApart',bind('current.reference'))),when:all(present('current.reference'),not('narrow'))},
   frame('CommitCounts',row,[text('CommitFiles','BodyLarge',str('Workbench.SourceControl.History.FileCount',{count:bind('current.files.length')})),...commitTotals])
  ])
 ])]
}],when:present('current')}
/** コミット履歴。左は履歴と変更ファイルを上下に並べ、右は差分。狭い幅では、履歴から変更、変更から差分へ一段ずつ進む。 */
const single={trigger:choose('narrow','None','Header')}
const log:Placed={
 part:'History',of:'SplitView',appearance:lowRegion,
 props:{memoryId:'LogSides',narrow:choose('narrow',{method:'DrillDown',active:choose(equals('step',2),1,0),onChange:event('switchStep',1)}),regions:[
  // 狭い幅では、差分から戻る先の名前になる。
  {name:choose('narrow',str('Workbench.SourceControl.Change.Files'),str('Workbench.SourceControl.View.List')),weight:45,min:30,visibility:wide(not(equals('view','Second')))},
  {name:str('Workbench.SourceControl.History.StepDiff'),weight:55,min:30,visibility:wide(not(equals('view','First')))}
 ]},
 children:[
  measured('Log',{part:'LogLists',of:'Container.Panel',props:{label:str('Workbench.SourceControl.View.List')},appearance:{Content:{Container:{PaddingInline:'None',PaddingBlock:'None',Gap:'None'}}},slots:{
   children:[{part:'LogSplit',of:'SplitView',props:{direction:'Vertical',memoryId:'LogLists',narrow:choose('narrow',{method:'DrillDown',active:choose(equals('step',0),0,1),onChange:event('switchStep',raised())}),regions:[
    {name:str('Workbench.SourceControl.History.StepCommits'),min:25,folded:all(not('narrow'),'folded.commits')},
    {name:str('Workbench.SourceControl.Change.Files'),min:25,folded:all(not('narrow'),'folded.history')}
   ]},children:[
    fold('Commits','commits',str('Workbench.SourceControl.View.History'),{
     count:[{part:'CommitsCount',of:'Count.Primary',props:{value:bind('commits.length'),total:bind('model.history.length')}}],
     actions:[finder('CommitFilter','commits',str('Workbench.SourceControl.History.Filter'))],
     children:[{part:'CommitList',of:'List.Primary',props:{label:str('Workbench.SourceControl.History.Commits')},slots:{
      empty:[state('NoCommits',choose(present('model.history'),'NoResults','Empty'),choose(present('model.history'),str('Workbench.SourceControl.History.NoMatches'),str('Workbench.SourceControl.History.Empty')))],
      children:[{part:'Commit',of:'CommitHistoryItem.Primary',variant:rows('commits'),each:{of:bind('commits'),as:'c',key:bind('c.id')},props:{
       title:bind('c.title'),author:choose(present('c.author'),bind('c.author'),''),when:choose(present('c.when'),bind('c.when'),''),id:bind('c.id'),
       selected:equals('c.id',bind('commitId')),onSelect:event('chooseCommit',bind('c.id'))
      }}]
     }}]
    },{...single,expanded:any('narrow',not('folded.commits'))}),
    fold('CommittedFiles','history',str('Workbench.SourceControl.Change.Files'),{
     count:[selectedFiles('FilesCount',bind('history.active.length'),bind('history.shown'))],
     actions:[finder('FileFilter','files',str('Workbench.SourceControl.Change.FilterCommitFiles'),str('Workbench.SourceControl.Change.FilterReview')),selection('history')],
     children:listing('history',str('Workbench.SourceControl.Change.Files'))
    },{...single,expanded:any('narrow',not('folded.history'))})
   ]}],
   // ファイルを選んでいなくても、コミットの説明を読みに進める。
   footer:[{...onward('LogOnward',str('Workbench.SourceControl.View.ToCommitDetail'),{disabled:unselected}),when:all('narrow',equals('step',1))}]
  }}),
  difference('Log',choose(present('current.parent'),concat(bind('current.parent'),' → ',bind('current.id')),str('Workbench.SourceControl.Change.Contents')),
   // 位置は、コミットごとに分けて保つ。別のコミットへ持ち越さず、戻ると元の位置から続く。
   {...kept('Diff ',bind('commitId')),files:bind('selectedFiles'),group:bind('group'),reveal:event('reveal')},
   {identity:bind('commitId'),header:[about],limits:choose(present('current'),{...footerLimit,...headerLimit},footerLimit)})
 ]
}
// 変更レビュー（review）・サブモジュール（subs）・除外パターン（ignore）。
const some=present(bind('model.review'))
/** 変更レビュー。共通祖先からの、コミット済みの変更だけを見る。 */
const review:readonly [Placed,...Placed[]]=[
 pane('ReviewFiles',str('Workbench.SourceControl.Change.Files'),{
  header:[
   filter('ReviewFilter','review',str('Workbench.SourceControl.Change.FilterReview'),bind('review.shown'),bind('review.total')),
   frame('ReviewHeading',heading,[
    frame('ReviewName',cluster,[strong('ReviewTitle',words(str('Workbench.SourceControl.Change.Files'))),selectedFiles('ReviewCount',bind('review.active.length'),bind('review.shown'))]),
    frame('ReviewActions',cluster,[
     {part:'ReviewSelection',of:'MultiSelectionControl',props:{count:bind('review.shown'),selectedCount:bind('review.active.length'),pressed:bind('review.multi'),onPressedChange:event('selectManyReviews'),apply:event('selectAllReviews')}},
     {value:str('Workbench.SourceControl.Change.HiddenSelection',{hidden:bind('review.hidden')}),when:not(equals('review.hidden',0))}
    ])
   ])
  ],
  children:[{part:'ReviewList',of:'List.Primary',props:{label:str('Workbench.SourceControl.Change.Files')},slots:{
   empty:[state('NoReviews',choose(some,'NoResults','Empty'),choose(some,str('Workbench.SourceControl.Change.NoMatches'),str('Workbench.SourceControl.Change.NoReviewFiles')))],
   children:[{part:'ReviewFile',of:'ChangedFileItem.Primary',variant:rows('files'),each:{of:bind('reviewRows'),as:'f',key:bind('f.path')},props:{
    kind:bind('f.kind'),path:bind('f.path'),lines:bind('f.lines'),selected:bind('f.selected'),onSelect:event('chooseReview',bind('f.path'))
   }}]
  }}],
  footer:[onward('ReviewOnward',str('Workbench.SourceControl.View.ShowSelected'),{disabled:none('review')})]
 }),
 difference('Review',str('Workbench.SourceControl.Change.Contents'),{...kept('Diff'),files:bind('reviewFiles'),group:'review'},{limits:{}})
]
const ruleSection=(id:'0'|'1',name:Value,from:'ownRules'|'standardRules',extra:readonly Placed[]):Value=>({
 id,name,count:{shown:bind(from+'.rules.length'),total:bind(from+'.total')},expanded:not(from+'.folded'),onToggle:event('foldRules',from),
 ...(extra.length?{extra:nodes(...extra)}:{}),
 empty:nodes(state(from==='ownRules'?'NoOwnRules':'NoStandardRules',choose(equals(from+'.total',0),'Empty','NoResults'),choose(equals(from+'.total',0),str('Workbench.SourceControl.Ignore.NoOwn'),str('Workbench.SourceControl.Ignore.NoMatches')))),
 children:nodes({part:from==='ownRules'?'OwnRule':'StandardRule',of:'ListItem.Compact',each:{of:bind(from+'.rules'),as:'r',key:bind('r.key')},props:{divided:true,selected:equals('r.key',bind('rule.key')),onSelect:event('chooseRule',bind('r.key'))},
  slots:{title:[text(from==='ownRules'?'OwnRuleText':'StandardRuleText','MonoSmall',bind('r.raw'))]}})
})
/** 除外パターン。CRDD の標準は読むだけで、利用者設定だけを追加・削除できる。 */
const ignore:readonly [Placed,...Placed[]]=[
 pane('Rules',str('Workbench.SourceControl.View.Ignore'),{
  header:[filter('RuleFilter','ignore',str('Workbench.SourceControl.Ignore.Filter'),bind('ruleCount.shown'),bind('ruleCount.total')),frame('RuleFold',row,[
   {part:'RuleExpansion',of:'ExpansionControl.Primary',props:{label:str('Workbench.SourceControl.Ignore.Expansion'),onExpand:event('foldAllRules',false),onCollapse:event('foldAllRules',true),
    canExpand:any('ownRules.folded','standardRules.folded'),canCollapse:any(not('ownRules.folded'),not('standardRules.folded'))}}
  ])],
  children:[{part:'RuleList',of:'List.Section',props:{label:str('Workbench.SourceControl.View.Ignore'),sections:[
   ruleSection('0',ruleSources.Own,'ownRules',[]),
   ruleSection('1',ruleSources.Standard,'standardRules',[{part:'LockIcon',of:'Icon.XSmall',props:{icon:'lock'}},text('LockText','BodySmall',str('Standard.State.ReadOnly'))])
  ]}}]
 }),
 pane('RuleDetail',str('Workbench.SourceControl.Ignore.Detail'),{
  header:[frame('RuleCaption',caption,[strong('RuleTitle',words(bind('ruleSource'))),frame('RuleActions',caption,[
   button('RuleDelete','Danger',str('Standard.Action.Delete'),event('deleteRule'),{when:all('model.edit',present('rule'),not('rule.locked'))}),
   {value:concat('🔒 ',str('Standard.State.ReadOnly')),when:all(present('rule'),'rule.locked')}
  ])])],
  footer:[
   {part:'JudgedPath',of:'TextField.Primary',props:{label:str('Workbench.SourceControl.Ignore.JudgedPath'),placeholder:str('Workbench.SourceControl.Ignore.RelativePath'),value:bind('judging.path'),onChange:event('writePath')}},
   button('Judge','Secondary',str('Workbench.SourceControl.Ignore.Judge'),event('judgePath'),{props:{disabled:not(present('judging.path'))}}),
   notice('JudgedResult','Status',present('judging.result'),words(bind('judging.result')))
  ],
  children:[frame('RuleText',prose,[
   {...frame('RuleAdd',{Gap:'L7'},[
    {part:'RulePattern',of:'TextField.Primary',props:{label:str('Workbench.SourceControl.Ignore.Pattern'),value:bind('adding.pattern'),onChange:event('writeRule')}},
    {part:'RuleError',of:'Frame.Primary',props:{role:'Alert'},children:[words(bind('adding.error'))],when:all(present('adding.pattern'),present('adding.error'))},
    frame('RuleAddActions',row,[
     button('RuleAddClose','Secondary',str('Standard.Action.Close'),event('openRule',false)),
     button('RuleAddRun','Primary',str('Standard.Action.Add'),event('addRule'),{props:{disabled:any(not(present('adding.pattern')),present('adding.error'))}})
    ])
   ],{role:'Section'}),when:bind('adding.open')},
   {...paragraph('RuleMeaning',{part:'RuleCode',of:'@Text',props:{role:'Code'},children:[text('RulePatternText','MonoMedium',bind('rule.raw'))]},words('　'),words(str('Workbench.SourceControl.Ignore.Line',{line:bind('rule.line')})),{newline:true},
    words(bind('ruleMeaning'))),when:present('rule')},
   {value:str('Workbench.SourceControl.Ignore.Unselected'),when:all(not(present('rule')),not('adding.open'))}
  ])]
 },{detail:true})
]
const child=(name:string)=>bind('child.'+name)
/** サブモジュール。子の版を親の記録と比べる。 */
const subs:readonly [Placed,...Placed[]]=[
 pane('Children',str('Workbench.SourceControl.View.Submodules'),{
  header:[
   filter('ChildFilter','subs',str('Workbench.SourceControl.Submodule.Filter'),bind('childRows.length'),bind('childTotal'),{reset:choose(any(present('terms.subs'),present('childState')),event('resetChildren'))}),
   {part:'ChildState',of:'Select.Compact',props:{label:str('Workbench.SourceControl.Submodule.State'),value:bind('childState'),onChange:event('filterChildren'),options:bind('childStates')}},
   frame('ChildrenActions',row,[button('AddChild','Secondary',concat('＋ ',str('Workbench.SourceControl.Submodule.Add')),event('leaveFor',{to:'addChild'}))])
  ],
  children:[{part:'ChildList',of:'List.Primary',props:{label:str('Workbench.SourceControl.View.Submodules')},slots:{
   empty:[state('NoChildren',choose(equals('childTotal',0),'Empty','NoResults'),choose(equals('childTotal',0),str('Workbench.SourceControl.Submodule.Empty'),str('Workbench.SourceControl.Submodule.NoMatches')))],
   children:[{part:'Child',of:'ListItem.Primary',variant:rows('files'),each:{of:bind('childRows'),as:'c',key:bind('c.name')},props:{title:choose('dense.files',undefined,bind('c.name')),supporting:choose('dense.files',undefined,bind('c.path')),divided:bind('dense.files'),selected:equals('c.name',bind('child.name')),onSelect:event('chooseChild',bind('c.name'))},
    slots:{
     children:[{...frame('ChildLine',{Direction:'Horizontal',Align:'Baseline',Gap:'L4',WidthMode:'Fill'},[
      text('ChildName','BodyMedium',bind('c.name'),{weight:'Medium',lines:'One'}),text('ChildPath','BodySmall',bind('c.path'),{tone:'Secondary',lines:'OneEnd'})
     ]),when:bind('dense.files')}],
     trailing:[text('ChildVersion','BodySmall',[words(bind('c.stateName')),words('　'),words(choose(present('c.head'),bind('c.head'),'—'))],{tone:'Secondary'})]
    }}]
  }}]
 }),
 pane('ChildDetail',str('Workbench.SourceControl.Submodule.Reference'),{
  header:[frame('ChildCaption',caption,[subject('ChildTitle',words(child('name')))])],
  children:[frame('ChildText',prose,[
   {group:[
    paragraph('ChildPlace',words(child('path')),words(' · '),words(child('stateName'))),
    frame('ChildVersions',{Gap:'L8'},[
     {part:'ChildHeading',of:'Frame.Primary',props:{role:'Heading3'},children:[text('ChildHeadingText','HeadingSmall',str('Workbench.SourceControl.Submodule.Reference'))]},
     paragraph('ChildRecord',words(str('Workbench.SourceControl.Submodule.Recorded',{version:child('record')})),{newline:true},
      words(str('Workbench.SourceControl.Submodule.Present',{version:choose(present('child.head'),child('head'),str('Workbench.SourceControl.Submodule.NotExpanded'))})),{newline:true},
      words(choose('child.dirty',str('Workbench.SourceControl.Submodule.Dirty'),str('Workbench.SourceControl.Submodule.Clean'))))
    ],{role:'Section'}),
    {...frame('ChildActions',row,[
     button('ChildAlign','Primary',str('Workbench.SourceControl.Submodule.Align'),event('alignChild'),{props:{disabled:any('child.dirty','child.missing','waiting',present('alignment'),equals('child.record',child('head')))}}),
     button('ChildSwitch','Secondary',str('Workbench.SourceControl.Submodule.ChooseVersion'),event('leaveFor',{to:'switchChild',name:child('name')}),{props:{disabled:any('child.missing','waiting')}}),
     button('ChildFetch','Secondary',str('Workbench.SourceControl.Submodule.Fetch'),event('fetchChild'),{props:{disabled:bind('waiting')}}),
     button('ChildRemove','Danger',str('Workbench.SourceControl.Submodule.RemoveRun'),event('askRemoveChild'),{props:{disabled:any('waiting',present('removal'))}})
    ]),when:bind('model.edit')},
    {...text('ChildWaiting','BodySmall',str('Workbench.Shared.Waiting'),{tone:'Secondary'}),when:all('model.edit','waiting')},
    {...text('ChildMissing','BodySmall',str('Workbench.SwitchSubmoduleRevision.Missing'),{tone:'Secondary'}),when:all('model.edit','child.missing')},
    {...text('ChildAlignment','BodySmall',bind('alignment'),{tone:'Secondary'}),when:all('model.edit',present('alignment'))},
    {...text('ChildRemoval','BodySmall',bind('removal'),{tone:'Secondary'}),when:all('model.edit',present('removal'))},
    {...text('ChildParent','BodySmall',str('Workbench.SourceControl.Submodule.ParentNote'),{tone:'Secondary'})}
   ],when:present('child')},
   {value:str('Workbench.SourceControl.Submodule.Unselected'),when:not(present('child'))}
  ])]
 },{detail:true})
]
export default {
 id:'SCR-000021',
 name:'SourceControl',
 // 所属する UI は screen_definition.md が決める。この画面を置く UI は、その UI の composition が決める。
 types:{
  WorkspaceKind:['Direct','Isolation'],
  Workspace:{id:'text',name:'text',kind:'WorkspaceKind'},
  Detail:{key:'text',value:'text'},
  View:views.map(v=>v.id),
  Kind:['A','M','D','R','?','!','S'],
  // marked は、競合の印が本文に残っていること。印がなくなっても、ステージするまでは競合（!）のまま。
  FileChange:{path:'text',kind:'Kind',marked:'boolean?',lines:'DiffViewer.DiffLine[]'},
  Commit:{id:'text',title:'text',body:'text?',reference:'text?',parent:'text?',when:'text?',author:'text?',files:'FileChange[]'},
  // versions はタグ、branches は取得元のブランチで、省くとまだ取得していない。unsent は、子の送っていないコミットの数。
  Child:{name:'text',path:'text',record:'text',head:'text',missing:'boolean',dirty:'boolean',unsent:'number?',versions:'ChildVersion[]',branches:'ChildVersion[]?'},
  ChildVersion:{tag:'text',id:'text'},
  ChildState:['FetchRequired','NotExpanded','VersionDiffers','Expanded'],
  ShownChild:{name:'text',path:'text',record:'text',head:'text',missing:'boolean',dirty:'boolean',unsent:'number?',versions:'ChildVersion[]',branches:'ChildVersion[]?',state:'ChildState',stateName:'str'},
  // remote は、最後に取得した追跡先の版。ahead は送る数、behind は取り込む数。
  Source:{branch:'text',head:'text',tracking:'text|empty',remote:'text?',ahead:'number?',behind:'number?'},
  // 途中の取り込み。message は、完了したときのコミットの題名。
  Merging:{from:'text',message:'text'},
  // target は依頼の種類。子に関わるものは child:名前。command は頼んだ内容で、結果が分かるまで、対象の値には反映しない。
  Request:{id:'text',target:'text',label:'text',command:'Operation'},
  Status:['ready','loading','failure','denied'],
  // edit は、このリポジトリに書き込めるか。書き込めない間は、対象を変える操作を求めない。
  Model:{review:'FileChange[]',subs:'Child[]',ignore:'text[]',standard:'text[]',base:'text|empty',source:'Source?',index:'FileChange[]',changes:'FileChange[]',history:'Commit[]',status:'Status',edit:'boolean',revision:'number',merging:'Merging?',requests:'Request[]'},
  FileAction:['stage','unstage','discard'],
  Command:[
   {action:['stage','unstage','discard'],paths:'text[]',revision:'number'},{action:['commit'],message:'text',revision:'number'},{action:['refresh']},
   {action:['exclude'],pattern:'text'},{action:['include'],pattern:'text'}
  ],
  // 相手・ほかの作業領域・子に関わる操作。head・fromHead・toHead は確かめた版で、動いていれば受ける側が断る。
  Operation:[
   {do:['fetch']},{do:['pull','push'],head:'text'},{do:['completeMerge'],revision:'number'},{do:['merge'],from:'text',to:'text',fromHead:'text',toHead:'text'},
   {do:['addChild'],name:'text',path:'text',url:'text',branch:'text'},{do:['fetchChild'],name:'text'},{do:['removeChild'],name:'text',revision:'number'},{do:['switchChild'],name:'text',version:'text',revision:'number'},{do:['inquire'],request:'text'}
  ],
  // Accepted は、受け付けただけで相手に届いたと確かめていないこと。Conflicted は、取り込みに競合が残ったこと。
  OutcomeStatus:['Done','Accepted','Conflicted','Refused','Unknown'],
  // request は、Unknown のとき model.requests に加えた依頼の番号。
  Outcome:{status:'OutcomeStatus',text:'text',name:'text?',request:'text?'},
  Exchange:['pull','push'],
  LeavePurpose:['Move','SignOut'],
  Destination:[{to:['merge','addChild']},{to:['switchChild'],name:'text'},{to:['reference'],reference:'text'},{to:['file'],path:'text',version:'text?'}],
  Readable:{path:'text',version:'text?'},
  Inquiry:[{about:['pattern'],pattern:'text'},{about:['path'],path:'text'}],
  Group:['index','changes','history'],
  Arranged:{narrow:'boolean',to:'SplitSwitcher.SplitShown'},
  Position:{workspace:'text',group:'Group?',path:'text?',commit:'text?'},
  Listing:{files:'FileChange[]',shown:'number',total:'number',active:'text[]',hidden:'number',multi:'boolean'},
  Tally:{shown:'number',total:'number'},
  // 差分を示す所。作業ツリー・コミット履歴・変更レビュー。
  DiffPane:['Tree','Log','Review'],
  CopyScope:['All','File'],
  Terms:{tree:'text',commits:'text',files:'text',review:'text',subs:'text',ignore:'text'},
  Flags:{index:'boolean',changes:'boolean',history:'boolean'},
  FoldPart:['index','changes','commits','history'],
  Folded:{index:'boolean',changes:'boolean',commits:'boolean',history:'boolean'},
  // 行を一段で示すか。
  Density:{files:'boolean',commits:'boolean'},
  Anchor:{group:'Group',path:'text'},
  Selection:{group:'text',ids:'text[]'},
  Left:{view:'View',chosen:'Selection?',display:'SplitSwitcher.SplitShown'},
  Closed:{ownRules:'boolean',standardRules:'boolean'},
  TermPart:['tree','commits','files','review','subs','ignore'],
  Committing:{draft:'text',open:'boolean',moved:'boolean',ready:'boolean'},
  RuleSource:['Own','Standard'],
  Rule:{key:'text',source:'RuleSource',raw:'text',line:'number',locked:'boolean'},
  RuleGroup:{rules:'Rule[]',total:'number',folded:'boolean'},
  RulePart:['ownRules','standardRules'],
  Judging:{path:'text',result:'text'},
  Adding:{open:'boolean',pattern:'text',error:'str?'},
  Option:{id:'text',label:'str'},
   RowList:['index','history','changes','review','rules','children','commits'],
  Origin:[{from:['row'],list:'RowList',key:'text'},{from:['start','onward']}]
 },
 properties:{
  narrow:{type:'boolean',note:'一覧と詳細の片方だけを見せる、狭い幅か'},
  workspace:{type:'Workspace',note:'対象の作業領域'},
  model:{type:'Model',note:'表示する対象。取得中・取得不能・権限なしも、この値の状態で渡す'},
  initialView:{type:'View',default:'tree',note:'最初の表示'},
  initialPosition:{type:'Position?',note:'最初に選ぶファイルとコミット。別に開いた表示が、元の位置から始めるために使う。作業領域（workspace）が違えば使わない'},
  origin:{type:'str?',note:'元の画面へ戻る操作の文言。参照から着いたときだけ渡す'},
  memoryId:{type:'text',note:'表示・選択・条件を覚える名前。本人・使用先・渡した対象が同じ間だけ、同じ名前を渡す。入力と確認は覚えない'},
  // 表示と選択。別の画面へ移って戻っても、同じ所から続ける。
  page:{type:'View',state:true,remember:'memoryId',initial:({initialView}:Start)=>initialView},
  // 選択・検索・段は、対象の作業領域のもの。作業領域が替われば初めへ戻す。
  // 選ぶ前（値がない間）は、読んだ時点の対象の先頭を選んだものとして扱う。作業領域が替わった瞬間の、取得中や前の対象の値から初めの選択を作らない。
  chosen:{type:'Selection?',state:true,initial:({workspace,initialPosition:at}:Start)=>at?.workspace===workspace.id&&at.group&&at.path?{group:at.group,ids:[at.path]}:undefined,remember:'memoryId',note:'利用者が選んだ変更ファイル。検索で隠れたものも保つ'},
  left:{type:'Left[]',state:true,default:[],remember:'memoryId',note:'離れた表示の、選択と見せ方。戻ったときに復元する'},
  anchor:{type:'Anchor?',state:true,resets:['workspace.id'],note:'範囲選択の起点'},
  multi:{type:'Flags',state:true,remember:'memoryId',initial:()=>({index:false,changes:false,history:true}),note:'複数選択にしている一覧'},
  folded:{type:'Folded',state:true,remember:'memoryId',initial:()=>({index:false,changes:false,commits:false,history:false}),note:'閉じている一覧'},
  dense:{type:'Density',state:true,remember:'memoryId',initial:({narrow}:Pick<Scope,'narrow'>)=>({files:!narrow,commits:!narrow}),note:'行を一段で示すか。一覧の実際の幅から決める'},
  terms:{type:'Terms',state:true,remember:'memoryId',initial:()=>({tree:'',commits:'',files:'',review:'',subs:'',ignore:''})},
  arranged:{type:'Arranged',state:true,remember:'memoryId',initial:():Arranged=>({narrow:false,to:'Both'}),note:'選んだ見せ方と、選んだときの幅'},
  display:{type:'SplitSwitcher.SplitShown',note:'いまの見せ方。幅が変わったら、両方を並べる見せ方から始める。幅の変化では選択・入力を保つ',get:({arranged,narrow}:Scope)=>arranged.narrow===narrow?arranged.to:'Both'},
  result:{type:'str',state:true,default:'',resets:['workspace.id'],note:'この画面で行った直前の操作の結果'},
  chosenCommit:{type:'text?',state:true,initial:({workspace,initialPosition:at}:Start)=>at?.workspace===workspace.id?at.commit:undefined,remember:'memoryId'},
  detailOpen:{type:'boolean',state:true,remember:'memoryId',default:true},
  column:{type:'number',state:true,default:0,remember:'memoryId',note:'狭い幅の履歴で、一覧の側に見せる段（0 は履歴、1 は変更）'},
  origins:{type:'Origin[]',state:true,default:[],remember:'memoryId',note:'狭い幅で、それぞれの段から次へ進んだ元の操作。戻ったときに焦点を戻す'},
  split:{type:'boolean',state:true,remember:'memoryId',default:false},
  wrap:{type:'boolean',state:true,remember:'memoryId',default:false},
  seeking:{type:'boolean',state:true,default:false,resets:['workspace.id'],note:'差分の本文を検索しているか'},
  term:{type:'text',state:true,default:'',resets:['workspace.id'],note:'差分の本文から探す語'},
  sought:{type:'text',get:({seeking,term}:Scope)=>seeking?term.trim():'',note:'差分の本文から、いま探している語'},
  diff:{type:'DiffViewer.DiffViewerSummary',state:true,initial:():DiffViewerSummary=>({files:0,query:'',matches:0,current:0,path:undefined,open:0,canExpand:false,canCollapse:false,previousFile:false,nextFile:false,previousChange:false,nextChange:false})},
  // 入力・確認・検証の結果は、対象の作業領域のもの。作業領域が替われば初期値へ戻し、別の対象へ持ち越さない。
  // コミットの入力。書き始めたときの対象を覚え、変わっていれば確定の前に再確認する。
  draft:{type:'text',state:true,default:'',resets:['workspace.id']},
  base:{type:'number',state:true,resets:['workspace.id'],initial:({model}:Start)=>model.revision,note:'下書きを書き始めたときの、対象の版'},
  composing:{type:'boolean',state:true,default:false,resets:['workspace.id']},
  // 変更レビュー。
  chosenReviews:{type:'Selection?',state:true,remember:'memoryId'},
  batch:{type:'boolean',state:true,default:false,remember:'memoryId'},
  // 除外パターン。
  pattern:{type:'text',state:true,default:'',resets:['workspace.id'],note:'追加中の除外パターン'},
  refusal:{type:'text?',state:true,resets:['workspace.id'],note:'入力中のパターンを追加できない理由'},
  writing:{type:'boolean',state:true,default:false,resets:['workspace.id']},
  path:{type:'text',state:true,default:'',resets:['workspace.id'],note:'除外されるかを調べるパス'},
  judged:{type:'text',state:true,default:'',resets:['workspace.id']},
  closed:{type:'Closed',state:true,remember:'memoryId',initial:()=>({ownRules:false,standardRules:false})},
  chosenRule:{type:'text?',state:true,remember:'memoryId',note:'選んだ規則。空の文字は、どれも選んでいないこと'},
  // サブモジュール。
  chosenChild:{type:'text?',state:true,remember:'memoryId'},
  childState:{type:'text',state:true,default:'',remember:'memoryId',note:'絞り込む子の状態。空の文字はすべて'},
  // 送受信。
  trackingName:{type:'text',get:({model}:Scope)=>model.source?.tracking??''},
  exchanging:{type:'Exchange?',state:true,resets:['workspace.id'],note:'相手と版を確かめている、取り込みか送信'},
  main:{type:'boolean',get:({workspace}:Scope)=>workspace.kind==='Direct',note:'対象の作業領域が、リポジトリ本体（Direct）か。変更レビューだけは、本体では比べる相手がない'},
  view:{type:'SplitSwitcher.SplitShown',get:({display,narrow}:Scope)=>narrow&&display==='Both'?'First':display,note:'左の一覧（First）・右の詳細（Second）・両方（Both）のどれを見せるか。狭い幅では片方だけを見せる'},
  detail:{type:'boolean',get:({display}:Scope)=>display==='Second'},
  ready:{type:'boolean',get:({model}:Scope)=>model.status==='ready'},
  log:{type:'boolean',get:({page}:Scope)=>page==='log'},
  shown:{type:'boolean',get:({ready,main,page}:Scope)=>ready&&!(main&&page==='review'),note:'内容を表示できるか。取得が終わっていて、比べる相手がある表示のとき'},
  divided:{type:'boolean',get:({shown,page,model}:Scope)=>shown&&(page!=='review'||!!model.base),note:'一覧と詳細に分けた本文があるか。ないときは、見せ方を切り替える操作を出さない'},
  picked:{type:'Selection',get:({chosen,page,model,current}:Scope)=>chosen??firstPick(page,model.changes,current?.files??[])},
  commitId:{type:'text?',get:({chosenCommit,model}:Scope)=>chosenCommit??model.history[0]?.id},
  reviewed:{type:'Selection',get:({chosenReviews,model}:Scope)=>chosenReviews??{group:'review',ids:pathsOf(model.review.slice(0,1))}},
  commits:{type:'Commit[]',get:({model,terms}:Scope)=>model.history.filter(c=>matches(c.id+c.title+(c.author??''),terms.commits))},
  current:{type:'Commit?',get:({commits,commitId}:Scope)=>commits.find(c=>c.id===commitId)},
  index:{type:'Listing',get:({model,terms,picked,multi}:Scope)=>listed(model.index,terms.tree,'index',picked,multi.index)},
  changes:{type:'Listing',get:({model,terms,picked,multi}:Scope)=>listed(model.changes,terms.tree,'changes',picked,multi.changes)},
  history:{type:'Listing',get:({current,terms,picked,multi}:Scope)=>listed(current?.files??[],terms.files,'history',picked,multi.history)},
  review:{type:'Listing',get:({model,terms,reviewed,batch}:Scope)=>listed(model.review,terms.review,'review',reviewed,batch)},
  treeCount:{get:({index,changes}:Scope)=>({shown:index.shown+changes.shown,total:index.total+changes.total})},
  group:{type:'Group',get:({picked}:Scope)=>picked.group as Group,note:'選択中のファイルがある一覧'},
  // パスは改行を含めるため、パスに現れない文字（NUL）で区切る。
  // 選んだファイルは、選び方が同じ間は同じ並びのまま渡す。一覧の絞り込みだけで、差分の検索の現在の位置を失わない。
  selectedKey:{type:'text',get:({group,index,changes,history}:Scope)=>[group,...{index,changes,history}[group].active].join('\0')},
  selectedFiles:{type:'FileChange[]',get:({selectedKey,model,current}:Scope)=>{
   const [group,...paths]=selectedKey.split('\0'),chosen=among(paths)
   return (group==='index'?model.index:group==='changes'?model.changes:current?.files??[]).filter(f=>chosen(f.path))
  }},
  reviewKey:{type:'text',get:({review}:Scope)=>review.active.join('\0')},
  reviewFiles:{get:({reviewKey,model}:Scope)=>{const chosen=among(reviewKey.split('\0'));return model.review.filter(f=>chosen(f.path))}},
  indexRows:{get:({index}:Scope)=>rowsOf(index)},
  changesRows:{get:({changes}:Scope)=>rowsOf(changes)},
  historyRows:{get:({history}:Scope)=>rowsOf(history)},
  reviewRows:{get:({review}:Scope)=>rowsOf(review)},
  stagedLines:{get:({model}:Scope)=>changedLines(model.index),note:'ステージ済みの全体の行数'},
  commitLines:{get:({current}:Scope)=>changedLines(current?.files??[])},
  stagedPaths:{type:'text[]',get:({model}:Scope)=>pathsOf(model.index),note:'確定の前の再確認で示す、ステージ済みの対象'},
  lastStep:{type:'number',get:({log}:Scope)=>log?2:1,note:'狭い幅で、詳細を見せる段'},
  step:{type:'number',get:({log,detail,column,lastStep}:Scope)=>detail?lastStep:log?column:0,note:'狭い幅で見せている段。履歴は、履歴・変更・差分の三段'},
  commit:{type:'Committing',get:({model,draft,base,composing}:Scope)=>({draft,open:composing,moved:base!==model.revision,ready:!!model.index.length&&!!draft.trim()&&!model.merging})},
  rules:{type:'Rule[]',get:({model}:Scope)=>rulesOf(model)},
  ownRules:{type:'RuleGroup',get:({model,rules,terms,closed}:Scope)=>({rules:rules.filter(r=>!r.locked&&matches(r.raw,terms.ignore)),total:model.ignore.length,folded:closed.ownRules})},
  standardRules:{type:'RuleGroup',get:({model,rules,terms,closed}:Scope)=>({rules:rules.filter(r=>r.locked&&matches(r.raw,terms.ignore)),total:model.standard.length,folded:closed.standardRules})},
  ruleCount:{get:({ownRules,standardRules,rules}:Scope)=>({shown:ownRules.rules.length+standardRules.rules.length,total:rules.length})},
  rule:{type:'Rule?',get:({rules,chosenRule}:Scope)=>chosenRule===undefined?rules[0]:rules.find(r=>r.key===chosenRule)},
  ruleSource:{type:'str?',get:({rule}:Scope)=>rule&&ruleSources[rule.source]},
  ruleMeaning:{type:'str?',get:({rule}:Scope)=>rule&&str('Workbench.SourceControl.Ignore.Meaning',{effect:rule.raw.startsWith('!')?str('Workbench.SourceControl.Ignore.Includes'):str('Workbench.SourceControl.Ignore.Excludes'),target:rule.raw.endsWith('/')?str('Workbench.SourceControl.Ignore.Folder'):str('Workbench.SourceControl.Ignore.Matching')}),note:'除外パターンの働きと対象（例：除外 · フォルダ）'},
  adding:{type:'Adding',get:({writing,pattern,refusal,model}:Scope)=>({open:writing,pattern,error:refusal??(model.ignore.includes(pattern)?str('Workbench.SourceControl.Ignore.Duplicate'):undefined)})},
  judging:{get:({path,judged}:Scope)=>({path,result:judged})},
  allChildren:{type:'ShownChild[]',get:({model}:Scope)=>model.subs.map(c=>{const state=stateOf(c);return {...c,state,stateName:stateNames[state]}})},
  childRows:{type:'ShownChild[]',get:({allChildren,terms,childState}:Scope)=>allChildren.filter(c=>matches(c.path,terms.subs)&&(!childState||c.state===childState))},
  childTotal:{get:({model}:Scope)=>model.subs.length},
  child:{type:'ShownChild?',get:({allChildren,chosenChild}:Scope)=>chosenChild===undefined?allChildren[0]:allChildren.find(c=>c.name===chosenChild)},
  childStates:{type:'Option[]',get:({allChildren}:Scope)=>[{id:'',label:str('Workbench.SourceControl.Submodule.AllStates')},...[...new Set(allChildren.map(c=>c.state))].map(x=>({id:x,label:stateNames[x]}))]},
  ahead:{type:'number',get:({model}:Scope)=>model.source?.ahead??0},
  behind:{type:'number',get:({model}:Scope)=>model.source?.behind??0},
  barrier:{type:'str?',note:'取り込み・送信を求められない理由',get:({model,exchanging,ahead,behind}:Scope)=>!model.source?.tracking?str('Workbench.SourceControl.Exchange.NoTracking')
   :model.requests.some(x=>x.target===exchanging)?str('Workbench.SourceControl.Exchange.Waiting')
   :model.merging?str('Workbench.SourceControl.Exchange.Merging')
   :exchanging==='push'?behind?str('Workbench.SourceControl.Exchange.PullFirst'):ahead?undefined:str('Workbench.SourceControl.Exchange.NothingToPush'):undefined},
  conflicts:{type:'number',note:'ステージしていない競合の数',get:({model}:Scope)=>model.changes.filter(f=>f.kind==='!').length},
  marked:{type:'number',note:'競合の印が残っているファイルの数',get:({model}:Scope)=>model.changes.filter(f=>f.marked).length},
  unready:{type:'boolean',note:'選んだファイルに、競合の印が残っているか。残る間はステージしない',get:({group,selectedFiles}:Scope)=>group==='changes'&&selectedFiles.some(f=>f.marked)},
  conflicted:{type:'boolean',note:'選んだファイルに、競合があるか。競合の途中の変更は、破棄しない',get:({group,selectedFiles}:Scope)=>group==='changes'&&selectedFiles.some(f=>f.kind==='!')},
  removal:{type:'str?',note:'選んだ子を外せない理由',get:({child}:Scope)=>child?.dirty?str('Workbench.SourceControl.Submodule.RemoveDirty'):child?.unsent?str('Workbench.SourceControl.Submodule.RemoveUnsent',{count:child.unsent}):undefined},
  alignment:{type:'str?',note:'選んだ子を、親の記録に合わせられない理由',get:({child}:Scope)=>!child||child.missing||child.record===child.head?undefined:child.dirty?str('Workbench.SwitchSubmoduleRevision.Dirty'):child.unsent?str('Workbench.SwitchSubmoduleRevision.Unsent',{count:child.unsent}):undefined},
  completing:{type:'boolean',note:'マージの完了を頼み、結果が分からないか',get:({model}:Scope)=>model.requests.some(x=>x.target==='completeMerge')},
  readable:{type:'Readable?',note:'ファイルの画面で読める、選んだ一つのファイル。履歴では、そのコミットの版を添える',get:({selectedFiles,log,current}:Scope)=>{const [f,more]=selectedFiles;return f&&!more&&f.kind!=='D'&&f.kind!=='S'?{path:f.path,...(log&&current?{version:current.id}:{})}:undefined}},
  waiting:{type:'boolean',note:'選んだ子に、結果が分からない依頼があるか',get:({child,model}:Scope)=>model.requests.some(x=>x.target==='child:'+child?.name)}
 },
 events:{
  execute:{args:['Command'],returns:'boolean',note:'操作の要求。反映まで確かめられたときだけ true を返す。受け付けただけ・断られた・結果が分からないときは false を返し、画面は入力を保つ。版（revision）が今の対象と違う要求は、受ける側が断る'},
  operate:{args:['Operation'],returns:'Outcome',note:'相手・ほかの作業領域・子に関わる操作と、結果の照会の要求。反映を確かめたら Done、受け付けただけなら Accepted、断ったら Refused、結果が分からなければ Unknown を返す。Accepted と Unknown は model.requests に加える'},
  open:{args:['Destination'],returns:'text?',note:'マージ・子の追加・子の版の切替の画面と、参照先へ進む要求。移らなかったときに知らせる文を返す'},
  openApart:{args:['text'],note:'コミットの参照先を、この表示を残して別に開く要求'},
  inquire:{args:['Inquiry'],returns:'text?',note:'除外の問い合わせ。パターンは追加できない理由、パスは除外の判定の文を返す。判定の規則は画面の外が持つ'},
  goBack:{note:'元の画面へ戻る要求。戻る前の未保存の確認は、置く側が行う'},
  detach:{args:['Detail[]'],note:'今の表示を表す条件を添えて、同じ画面を別に開くよう求める'}
 },
 // 処理は、利用者の操作ごとに分ける。外への要求は execute・open・inquire だけを通す。
 methods:{
  chooseView:{args:['text'],run:({switchView}:Methods,id:string)=>{const next=views.find(x=>x.id===id);if(next)switchView(next.id)}},
  switchView:{args:['View'],run:({page,setPage,setExchanging,chosen,setChosen,left,setLeft,setAnchor,setColumn,setResult,setOrigins,setSeeking,setTerm,narrow,view,arrange}:Methods,next:View)=>{
   if(next===page)return
   const old=left.find(x=>x.view===next)
   // 狭い幅の段は、広い幅の見せ方として覚えない。
   setLeft([...left.filter(x=>x.view!==page),{view:page,chosen,display:narrow?'Both':view}])
   setAnchor(undefined);setPage(next);setColumn(0);setResult('');setExchanging(undefined);setOrigins([]);setSeeking(false);setTerm('');setChosen(old?.chosen)
   arrange(narrow?'First':old?.display??'Both')
  }},
  focus:{public:true,note:'内容へ焦点を移す。操作した所が消えた後の行き先に使う。取得中など、内容をまだ示せないときは、内容に替わっても残る、上の状態の行へ移す',run:({shown,page,model,step,focusStep,children}:Methods)=>{
   if(shown&&!(page==='review'&&!model.base))focusStep(step)
   else children.StatusArea?.focus()
  }},
  arrange:{args:['SplitSwitcher.SplitShown'],run:({narrow,setArranged}:Methods,to:Shown)=>setArranged({narrow,to})},
  uncover:{args:['SplitSwitcher.SplitShown'],note:'広い幅で、その側を隠しているときは、並べた表示へ戻す。入力・結果・焦点を、隠れた側に残さない',run:({narrow,view,arrange}:Methods,side:Shown)=>{if(!narrow&&view!=='Both'&&view!==side)arrange('Both')}},
  switchStep:{args:['number'],note:'狭い幅の段を変え、焦点を移す',run:({log,step,lastStep,setColumn,arrange,focusStep,afterUpdate}:Methods,to:number)=>{
   if(to===step)return
   setColumn(log&&to>0?1:0);arrange(to===lastStep?'Second':'First');afterUpdate(()=>focusStep(to))
  }},
  advance:{args:['Origin'],note:'狭い幅で次の段へ進む。戻ったときのために、元の操作を覚える',run:({step,lastStep,setOrigins,switchStep}:Methods,origin:Origin)=>{
   if(step>=lastStep)return
   setOrigins(old=>[...old.slice(0,step),origin]);switchStep(step+1)
  }},
  detachView:{note:'表示・版・選択中の対象を添える。入力と確認は渡さない',run:({page,model,picked,current,log,detach}:Methods)=>{
   const [path]=picked.ids
   detach([
    {key:'state',value:page},
    ...model.source?[{key:'head',value:model.source.head}]:[],
    ...path&&(page==='tree'||log)?[{key:'group',value:picked.group},{key:'path',value:path}]:[],
    ...log&&current?[{key:'commit',value:current.id}]:[]
   ])
  }},
  leaveFor:{args:['Destination'],run:({open,setResult}:Methods,target:Destination)=>{const text=open(target);if(text)setResult(text)}},
  readFile:{note:'選んだファイルの全体を、ファイルの画面で読む',run:({readable,leaveFor}:Methods)=>{if(readable)leaveFor({to:'file',...readable})}},
  search:{args:['TermPart','text'],run:({setTerms}:Methods,part:TermPart,value:string)=>setTerms(old=>({...old,[part]:value}))},
  chooseFile:{args:['Group','text','Press'],note:'修飾キーで、複数・範囲の選択にする',run:({index,changes,history,multi,setMulti,picked,setChosen,anchor,setAnchor,narrow,advance}:Methods,group:Group,path:string,e:Press)=>{
   const paths=pathsOf({index,changes,history}[group].files),keep=e.ctrlKey||e.metaKey,
    from=e.shiftKey&&anchor?.group===group?paths.indexOf(anchor.path):-1,many=multi[group]||keep||from>=0
   if(many&&!multi[group])setMulti({...multi,[group]:true})
   if(from>=0)setChosen(rangeSelection(picked,group,paths,from,paths.indexOf(path),keep))
   else{setAnchor({group,path});setChosen(pick(picked,group,path,many))}
   if(narrow&&!many)advance({from:'row',list:group,key:path})
  }},
  selectMany:{args:['Group','boolean'],run:({multi,setMulti,group,setChosen,index,changes,history}:Methods,of:Group,on:boolean)=>{
   setMulti({...multi,[of]:on})
   if(!on&&group===of)setChosen({group:of,ids:{index,changes,history}[of].active.slice(0,1)})
  }},
  selectAll:{args:['Group','boolean'],run:({picked,setChosen,index,changes,history}:Methods,of:Group,on:boolean)=>setChosen(bulk(picked,of,pathsOf({index,changes,history}[of].files),on))},
  foldList:{args:['FoldPart','boolean'],note:'上下に並べた一覧を開閉する。両方は閉じず、もう一方が閉じていれば開く',run:({setFolded}:Methods,of:FoldPart,on:boolean)=>setFolded(old=>({...old,[of]:!on,...(on?{}:{[beside[of]]:false})}))},
  fitLists:{args:['number'],note:'一覧の幅が変わった。行を一段で示せる幅かが変わったときだけ、表示を替える。隠れている間（幅 0）は変えない',run:({dense,setDense}:Methods,width:number)=>{
   const next=densityOf(width)
   if(width>0&&(next.files!==dense.files||next.commits!==dense.commits))setDense(next)
  }},
  dispatch:{args:['Command'],note:'操作を要求し、結果を示す。反映できなければ入力と選択を保つ',run:({model,execute,setResult,setDraft,setComposing,setChosen,afterUpdate,folded,children}:Methods,command:Command)=>{
   if(!model.edit&&command.action!=='refresh')return
   if(!execute(command)){setResult(failed);return}
   if(command.action==='refresh'){setResult(str('Workbench.SourceControl.Result.Refreshed'));return}
   if(command.action==='commit'){setDraft('');setComposing(false);setResult(str('Workbench.SourceControl.Result.Committed'));afterUpdate(()=>children.TreeDiff?.focus())}
   else if('paths' in command){
    setResult(str('Workbench.SourceControl.Result.Processed',{count:command.paths.length}))
    // 選択がなくなり、押した操作は使えなくなる。続きを選べるよう、同じ一覧へ焦点を移す。畳んだ一覧は受けられない。
    const of:Group=command.action==='unstage'?'index':'changes'
    afterUpdate(()=>{if(folded[of]||!(of==='index'?children.StagedList:children.UnstagedList)?.focus())children.WorkingTree?.focus()})
   }
   setChosen({group:'changes',ids:[]})
  }},
  refresh:{note:'見ている対象は、更新で先頭が変わっても替えない',run:({ready,page,picked,setChosen,commitId,setChosenCommit,reviewed,setChosenReviews,child,setChosenChild,rule,setChosenRule,dispatch}:Methods)=>{
   if(ready){
    if(page==='review')setChosenReviews(reviewed);else setChosen(picked)
    if(page==='log')setChosenCommit(commitId)
    if(page==='subs'&&child)setChosenChild(child.name)
    if(page==='ignore'&&rule)setChosenRule(rule.key)
   }
   dispatch({action:'refresh'})
  }},
  handleFiles:{args:['Group','FileAction'],note:'選んだファイルのステージ・解除・破棄。失う内容があれば確認する',run:({group,selectedFiles,unready,conflicted,model,dispatch,ask}:Methods,of:Group,action:FileAction)=>{
   if(group!==of||!selectedFiles.length||action==='stage'&&unready||action==='discard'&&conflicted)return
   const paths=pathsOf(selectedFiles),target=among(paths),staged=among(pathsOf(model.index)),partial=pathsOf(model.changes.filter(f=>target(f.path)&&staged(f.path)))
   if(action!=='discard'&&!partial.length)dispatch({action,paths,revision:model.revision})
   else ask(losses[action],{paths,partial,revision:model.revision})
  }},
  openCommit:{args:['boolean'],run:({setComposing}:Methods,on:boolean)=>setComposing(on)},
  writeMessage:{args:['text'],run:({draft,setDraft,setBase,model}:Methods,value:string)=>{if(!draft)setBase(model.revision);setDraft(value)}},
  discardDraft({ask}:Methods){ask('DiscardDraft')},
  // 版は、下書きの対象か、再確認で示した対象のものを渡す。確定するまでに対象が変わっていれば、受けた側が拒める。
  requestCommit:{note:'対象が変わっていれば、再確認へ進む',run:({commit,model,draft,base,ask,dispatch}:Methods)=>{
   if(commit.moved)ask('RecheckCommit',{revision:model.revision});else dispatch({action:'commit',message:draft,revision:base})
  }},
  chooseCommit:{args:['text'],run:({narrow,advance,setColumn,setOrigins,model,commitId,setChosenCommit,setAnchor,picked,setChosen}:Methods,id:string)=>{
   // 広い幅で選び直したら、狭い幅で進んでいた段と戻り先を持ち越さない。
   if(narrow)advance({from:'row',list:'commits',key:id});else{setColumn(0);setOrigins([])}
   const next=model.history.find(c=>c.id===id)
   if(id===commitId||!next)return
   setChosenCommit(id);setAnchor(undefined)
   setChosen({group:'history',ids:picked.ids.filter((path:string)=>next.files.some(f=>f.path===path))})
  }},
  openDetail:{args:['boolean'],run:({setDetailOpen}:Methods,on:boolean)=>setDetailOpen(on)},
  compareSides:{args:['boolean'],run:({setSplit}:Methods,on:boolean)=>setSplit(on)},
  wrapLines:{args:['boolean'],run:({setWrap}:Methods,on:boolean)=>setWrap(on)},
  seekDiff:{args:['DiffPane'],note:'検索欄を開き、もう開いていれば閉じる',run:({seeking,setSeeking,endSeek,afterUpdate,children}:Methods,side:DiffPane)=>{
   if(seeking){endSeek(side);return}
   setSeeking(true);afterUpdate(()=>children[`${side}Term`]?.focus())
  }},
  seekTerm:{args:['text'],run:({setTerm}:Methods,to:string)=>setTerm(to)},
  stepSeek:{args:['DiffPane','text','boolean'],returns:'boolean?',note:'Enter で次の一致、Shift＋Enter で前の一致へ移る',run:({children}:Methods,side:DiffPane,key:string,back:boolean)=>{if(key!=='Enter')return;children[`${side}Diff`]?.find(back?-1:1);return true}},
  leaveSeek:{args:['DiffPane','text'],returns:'boolean?',run:({endSeek}:Methods,side:DiffPane,key:string)=>{if(key!=='Escape')return;endSeek(side);return true}},
  endSeek:{args:['DiffPane'],run:({diff,setSeeking,setTerm,afterUpdate,children}:Methods,side:DiffPane)=>{setSeeking(false);setTerm('')
   // 差分がなくなると検索の操作は押せない。そのときは、残っている差分の欄へ移す。
   afterUpdate(()=>(diff.files?children[`${side}Seek`]:children[`${side}Diff`])?.focus())
  }},
  copyDiff:{args:['DiffPane','CopyScope'],run:({setResult,children}:Methods,side:DiffPane,scope:CopyScope)=>{
   // 前の知らせを消してから写す。同じ結果が続いても、改めて知らせるため。
   setResult('')
   const pane=children[`${side}Diff`]
   if(scope==='All')pane?.copyAll();else pane?.copyFile()
  }},
  tellCopied:{args:['boolean'],run:({setResult}:Methods,ok:boolean)=>setResult(ok?str('Workbench.SourceControl.Diff.Copied'):str('Workbench.SourceControl.Diff.NotCopied'))},
  reportDiff:{args:['DiffViewer.DiffViewerSummary'],run:({setDiff}:Methods,now:DiffViewerSummary)=>setDiff(now)},
  reveal:{args:['text'],note:'差分のファイルを、一覧で示す',run:({group,index,changes,history,setFolded,view,narrow,arrange,focusRow,afterUpdate}:Methods,path:string)=>{
   setFolded(old=>({...old,[group]:false}))
   if(view==='Second')arrange(narrow?'First':'Both')
   const at=pathsOf({index,changes,history}[group].files).indexOf(path)
   afterUpdate(()=>focusRow(group,at))
  }},
  chooseReview:{args:['text'],run:({reviewed,setChosenReviews,batch,narrow,advance}:Methods,path:string)=>{setChosenReviews(pick(reviewed,'review',path,batch));if(narrow&&!batch)advance({from:'row',list:'review',key:path})}},
  selectManyReviews:{args:['boolean'],run:({setBatch,reviewed,setChosenReviews,review}:Methods,on:boolean)=>{setBatch(on);if(!on)setChosenReviews({...reviewed,ids:review.active.slice(0,1)})}},
  selectAllReviews:{args:['boolean'],run:({reviewed,setChosenReviews,review}:Methods,on:boolean)=>setChosenReviews(bulk(reviewed,'review',pathsOf(review.files),on))},
  foldRules:{args:['RulePart'],run:({setClosed}:Methods,part:RulePart)=>setClosed(old=>({...old,[part]:!old[part]}))},
  foldAllRules:{args:['boolean'],run:({setClosed}:Methods,on:boolean)=>setClosed({ownRules:on,standardRules:on})},
  chooseRule:{args:['text'],run:({setChosenRule,narrow,advance}:Methods,key:string)=>{setChosenRule(key);if(narrow)advance({from:'row',list:'rules',key})}},
  deleteRule({model,rule,ask}:Methods){if(rule&&model.edit)ask('DeleteRule',{pattern:rule.raw})},
  startRule({setWriting,narrow,advance,uncover}:Methods){setWriting(true);if(narrow)advance({from:'start'});else uncover('Second')},
  openRule:{args:['boolean'],run:({setWriting}:Methods,on:boolean)=>setWriting(on)},
  writeRule:{args:['text'],run:({setPattern,setRefusal,inquire}:Methods,pattern:string)=>{setPattern(pattern);setRefusal(undefined);if(pattern)setRefusal(inquire({about:'pattern',pattern}))}},
  addRule({model,adding,pattern,execute,setResult,setChosenRule,setPattern,setWriting,setJudged,setTerms,setClosed,narrow,arrange,uncover,afterUpdate,children}:Methods){
   if(!pattern||adding.error||!model.edit)return
   if(!execute({action:'exclude',pattern})){setResult(failed);return}
   setChosenRule(ruleKey(pattern));setPattern('');setWriting(false);setJudged('')
   setTerms(old=>({...old,ignore:''}));setClosed(old=>({...old,ownRules:false}))
   if(narrow)arrange('First');else uncover('First')
   afterUpdate(()=>children.RuleList?.focus())
  },
  writePath:{args:['text'],run:({setPath,setJudged}:Methods,value:string)=>{setPath(value);setJudged('')}},
  judgePath({path,inquire,setJudged}:Methods){setJudged(inquire({about:'path',path})??'')},
  filterChildren:{args:['text'],run:({setChildState}:Methods,value:string)=>setChildState(value)},
  resetChildren({setTerms,setChildState}:Methods){setTerms(old=>({...old,subs:''}));setChildState('')},
  chooseChild:{args:['text'],run:({setChosenChild,narrow,advance}:Methods,name:string)=>{setChosenChild(name);if(narrow)advance({from:'row',list:'children',key:name})}},
  perform:{args:['Operation'],returns:'boolean',note:'操作を求め、結果を示す。反映を確かめたら true を返す',run:({model,operate,setResult}:Methods,to:Operation)=>{
   if(!model.edit&&to.do!=='inquire')return false
   const r=operate(to)
   setResult(r.status!=='Unknown'?r.text:to.do==='inquire'?str('Workbench.Shared.StillUnsure'):str('Workbench.Shared.Unsure'))
   return r.status==='Done'
  }},
  inquireRequest:{args:['text'],note:'結果が分からない依頼を照会する。もう一度は頼まない',run:({operate,setResult,afterUpdate,children}:Methods,id:string)=>{
   const r=operate({do:'inquire',request:id})
   setResult(r.status==='Unknown'?str('Workbench.Shared.StillUnsure'):r.text)
   // まだ分からないときは、照会の操作に留まる。分かったときは、依頼の行が消えるため、結果の文へ移す。
   if(r.status!=='Unknown')afterUpdate(()=>children.StatusArea?.focus())
  }},
  fetchRemote:{note:'追跡先の新しい版を取得する。手元のファイルとブランチは変えない',run:({perform}:Methods)=>{perform({do:'fetch'})}},
  openExchange:{args:['Exchange'],note:'相手と双方の版を示す。まだ何も求めない',run:({setExchanging,setResult,afterUpdate,children}:Methods,to:Exchange)=>{setResult('');setExchanging(to);afterUpdate(()=>children.Exchange?.focus())}},
  closeExchange:{run:({exchanging,setExchanging,afterUpdate,children}:Methods)=>{const from=exchanging;setExchanging(undefined);afterUpdate(()=>(from==='pull'?children.Pull:children.Push)?.focus())}},
  runExchange:{note:'確かめた版を添えて、取り込みか送信を求める',run:({exchanging,barrier,model,perform,setExchanging,afterUpdate,children}:Methods)=>{
   if(!exchanging||barrier||!model.source)return
   setExchanging(undefined)
   perform({do:exchanging,head:model.source.head})
   afterUpdate(()=>children.StatusArea?.focus())
  }},
  completeMerge:{note:'競合がすべてステージされた取り込みを、コミットとして完了する',run:({conflicts,completing,model,perform,afterUpdate,children}:Methods)=>{if(conflicts||completing||!model.merging)return;if(perform({do:'completeMerge',revision:model.revision}))afterUpdate(()=>children.StatusArea?.focus())}},
  alignChild:{note:'子の版を、親の記録に合わせる',run:({model,child,waiting,alignment,perform}:Methods)=>{if(child&&!child.missing&&!waiting&&!alignment&&child.record!==child.head)perform({do:'switchChild',name:child.name,version:child.record,revision:model.revision})}},
  fetchChild:{note:'子の版を取得する。現在の版は変えない',run:({child,waiting,perform}:Methods)=>{if(child&&!waiting)perform({do:'fetchChild',name:child.name})}},
  askRemoveChild:{run:({model,child,removal,waiting,ask}:Methods)=>{if(child&&!removal&&!waiting)ask('RemoveChild',{name:child.name,path:child.path,revision:model.revision})}},
  showChild:{public:true,args:['text','text'],note:'加えたか、版を替えた子を選び、結果を示す。置く側が、重ねた画面を閉じた後に使う',run:({page,view,left,switchView,setChosenChild,setTerms,setChildState,setResult,narrow,arrange,afterUpdate,children}:Methods,name:string,text:string)=>{
   if(page!=='subs')switchView('subs')
   setTerms(old=>({...old,subs:''}));setChildState('');setChosenChild(name);setResult(text)
   if(narrow)arrange('Second');else if((page==='subs'?view:left.find(x=>x.view==='subs')?.display)==='First')arrange('Both')
   afterUpdate(()=>children.ChildDetail?.focus())
  }},
  showTree:{public:true,note:'作業ツリーの変更を示す。取り込みの後に、置く側が使う。焦点は、置く側が続けて移す',run:({switchView}:Methods)=>switchView('tree')},
  // 焦点。どこへ移すかだけを決め、置いた部品の公開の処理へ頼む。
  focusStep:{args:['number'],note:'狭い幅で移った段の、進んだ元の操作・一覧・本文の順に移す。詳細へ進んだときは、その本文へ移す',run:({page,lastStep,origins,focusOrigin,children}:Methods,to:number)=>{
   if(to===lastStep){({tree:children.TreeDiff,review:children.ReviewDiff,log:children.LogDiff,subs:children.ChildDetail,ignore:children.RuleDetail})[page]?.focus();return}
   const origin=origins[to]
   if(origin&&focusOrigin(origin))return
   const list={tree:children.UnstagedList,review:children.ReviewList,log:to?children.CommittedList:children.CommitList,subs:children.ChildList,ignore:children.RuleList}[page]
   if(!list?.focus())({tree:children.WorkingTree,review:children.ReviewFiles,log:to?children.CommittedFiles:children.Commits,subs:children.Children,ignore:children.Rules})[page]?.focus()
  }},
  focusOrigin:{args:['Origin'],returns:'boolean',note:'元の操作が今もなく、または押せないときは false を返す',run:({page,current,commits,index,changes,history,review,ownRules,standardRules,childRows,focusRow,children}:Methods,origin:Origin)=>{
   if(origin.from!=='row'){
    const button=origin.from==='start'?children.StartRule:{tree:children.TreeOnward,review:review.active.length?children.ReviewOnward:undefined,log:current?children.LogOnward:undefined,subs:undefined,ignore:undefined}[page]
    button?.focus()
    return !!button
   }
   const {list,key}=origin,seen=[ownRules,standardRules].flatMap(g=>g.folded?[]:g.rules)
   return focusRow(list,list==='commits'?commits.findIndex(c=>c.id===key):list==='rules'?seen.findIndex(r=>r.key===key):list==='children'?childRows.findIndex(c=>c.name===key):pathsOf({index,changes,history,review}[list].files).indexOf(key))
  }},
  focusRow:{args:['RowList','number'],returns:'boolean',note:'一覧の、見えている行の順で移す。行がなければ、別の行へは移さずに false を返す',run:({children}:Methods,list:RowList,at:number)=>{
   if(at<0)return false
   const lists:Readonly<Record<RowList,{focus:(at?:number)=>boolean}|undefined>>={
    index:children.StagedList,changes:children.UnstagedList,history:children.CommittedList,review:children.ReviewList,rules:children.RuleList,children:children.ChildList,commits:children.CommitList
   }
   return lists[list]?.focus(at)??false
  }}
 },
 guards:{LeaveGuard:{when:({draft,pattern}:Scope)=>!!draft||!!pattern,ask:'LeaveWithUnsavedChanges',args:({draft,pattern}:Scope)=>({draft:!!draft,pattern:!!pattern})}},
 asking:{resets:['workspace.id']},
 messages:{
  DiscardDraft:{key:'K006',note:'書きかけのコミットメッセージだけを消す前',events:asked,
   confirm:({setDraft,afterUpdate,children}:Methods)=>{setDraft('');afterUpdate(()=>children.CommitToggle?.focus())},
   priority:'Normal',composition:confirm({title:str('Workbench.SourceControl.Message.DiscardDraft'),loss:str('Workbench.SourceControl.Message.DiscardDraftLoss'),action:str('Standard.Action.Discard')})},
  LeaveWithUnsavedChanges:{key:'K007',note:'未保存の入力を残したまま、別の画面・作業領域・実行へ移るか、ログアウトする前。文は目的（purpose）で替える',args:{purpose:'LeavePurpose',draft:'boolean',pattern:'boolean'},events:asked,priority:'Normal',composition:confirm({
   title:str('Workbench.SourceControl.Message.Leave'),
   loss:choose(equals('args.purpose','SignOut'),losing(str('Workbench.SourceControl.Message.SignOutBoth'),str('Workbench.SourceControl.Message.SignOutDraft'),str('Workbench.SourceControl.Message.SignOutPattern')),
    losing(str('Workbench.SourceControl.Message.LeaveBoth'),str('Workbench.SourceControl.Message.LeaveDraft'),str('Workbench.SourceControl.Message.LeavePattern'))),
   action:choose(equals('args.purpose','SignOut'),str('Workbench.SourceControl.Message.DiscardAndSignOut'),str('Workbench.SourceControl.Message.DiscardAndLeave'))
  })},
  DeleteRule:{key:'K008',note:'利用者が書いた除外パターンを消す前。標準のパターンは消せない',args:{pattern:'text'},events:asked,
   can:isReady,still:({model}:Scope,{pattern}:Asked<'DeleteRule'>)=>model.ignore.includes(pattern),confirm:({execute,setChosenRule,setJudged,setResult,narrow,uncover,afterUpdate,children}:Methods,{pattern}:Asked<'DeleteRule'>)=>{
    if(execute({action:'include',pattern})){setChosenRule('');setJudged('');uncover('First');afterUpdate(()=>(narrow?children.RuleDetail:children.RuleList)?.focus())}else setResult(failed)
   },
   priority:'Normal',composition:lose(str('Workbench.SourceControl.Message.DeleteRule'),str('Workbench.SourceControl.Message.DeleteRuleLoss',{pattern:bind('args.pattern')}),str('Standard.Action.Delete'))},
  DiscardChanges:{key:'K009',note:'手元のファイルの変更を捨てる前',args:aimed,events:asked,
   can:isReady,still:sameRevision,confirm:({dispatch}:Methods,{paths,revision}:Asked<'DiscardChanges'>)=>dispatch({action:'discard',paths,revision}),
   priority:'Normal',composition:lose(str('Workbench.SourceControl.Message.DiscardChanges'),str('Workbench.SourceControl.Message.DiscardChangesLoss',{count:bind('args.paths.length'),paths:bind('args.paths')}),str('Workbench.SourceControl.Stage.Discard'))},
  UnstageWithLoss:{key:'K010',note:'ステージだけにある編集を失う、ステージ解除の前',args:aimed,events:asked,
   can:isReady,still:sameRevision,confirm:({dispatch}:Methods,{paths,revision}:Asked<'UnstageWithLoss'>)=>dispatch({action:'unstage',paths,revision}),
   priority:'Normal',composition:lose(str('Workbench.SourceControl.Message.Unstage'),stagedLoss,str('Workbench.SourceControl.Stage.Remove'))},
  ReplaceStagedChanges:{key:'K011',note:'ステージだけにある編集を失う、ステージの前',args:aimed,events:asked,
   can:isReady,still:sameRevision,confirm:({dispatch}:Methods,{paths,revision}:Asked<'ReplaceStagedChanges'>)=>dispatch({action:'stage',paths,revision}),
   priority:'Normal',composition:lose(str('Workbench.SourceControl.Message.Replace'),stagedLoss,str('Workbench.SourceControl.Stage.Replace'))},
  RecheckCommit:{key:'K012',note:'下書きを書いた後に対象が変わったまま、コミットを確定する前',args:{revision:'number'},events:asked,
   can:({ready,commit}:Scope)=>ready&&commit.ready,still:sameRevision,confirm:({draft,dispatch}:Methods,{revision}:Asked<'RecheckCommit'>)=>dispatch({action:'commit',message:draft,revision}),
   priority:'Normal',composition:confirm({
   title:str('Workbench.SourceControl.Message.Moved'),
   loss:choose(not('ready'),unread,choose('lapsed',str('Workbench.SourceControl.Message.MovedAgain'),str('Workbench.SourceControl.Message.CommitTargets',{paths:bind('stagedPaths')}))),
   action:str('Workbench.SourceControl.Commit.ConfirmRun'),tone:'Primary',able:all('ready',not('lapsed'),'commit.ready')
  })},
  RemoveChild:{key:'K016',note:'サブモジュールを親から外す前。手元のコピーも消える',args:{name:'text',path:'text',revision:'number'},events:asked,
   can:isReady,still:({model}:Scope,{name,revision}:Asked<'RemoveChild'>)=>revision===model.revision&&model.subs.some(c=>c.name===name&&!c.dirty&&!c.unsent),confirm:({perform,setChosenChild,uncover,afterUpdate,children}:Methods,{name,revision}:Asked<'RemoveChild'>)=>{if(perform({do:'removeChild',name,revision})){setChosenChild(undefined);uncover('First');afterUpdate(()=>children.ChildList?.focus())}},
   priority:'Normal',composition:lose(str('Workbench.SourceControl.Submodule.Remove'),str('Workbench.SourceControl.Submodule.RemoveLoss',{name:bind('args.name'),path:bind('args.path')}),str('Workbench.SourceControl.Submodule.RemoveRun'))},
  PushCompleted:{key:'K013',note:'プッシュが相手に届いたと確かめられたとき。受け付けただけの間は出さない',args:{scope:'text',branch:'text'},events:{close:{note:'閉じる'}},priority:'Low',duration:6000,common:true,
   composition:{part:'Toast',of:'Toast.Primary',props:{tone:'Success',icon:'check',onClose:event('close')},children:[words(str('Workbench.SourceControl.Message.Pushed',{branch:bind('args.branch')}))]}}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',props:{panel:{name:'View',value:bind('page')},heading:true,narrow:bind('narrow')},
   appearance:choose('narrow',{Body:{Container:{Scroll:'Vertical'}},PageHeader:{Header:{MinHeight:0,RowGap:0},NarrowHeader:{PaddingBlock:0},Views:{Placement:'Below'}}},{Body:{Container:{Scroll:'Vertical'}}}),
   slots:{
     title:[text('Title','HeadingLarge',str('Workbench.Function.SourceControl'),{lines:'Keep'})],
     views:[{part:'Views',of:'Tabs.Primary',appearance:{List:choose('narrow',{Gap:0,RowGap:0,Justify:'Center',Columns:'Three'},{Wrap:false,Scroll:'Horizontal'})},
      props:{label:str('Workbench.SourceControl.View.Label'),options:views,value:bind('page'),onChange:event('chooseView'),panel:'View'}}],
     actions:[
      button('Back','Secondary',bind('origin'),event('goBack'),{when:present('origin')}),
      iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('refresh')),
      iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detachView'),{when:not('narrow')}),
      {part:'Shown',of:'SplitSwitcher.Primary',when:all('divided',not('narrow')),props:{first:str('Workbench.SourceControl.View.List'),second:str('Workbench.SourceControl.View.Detail'),value:bind('view'),onChange:event('arrange')}}
     ],
   children:[
    frame('StatusArea',choose('narrow',{Gap:'L4',PaddingBlock:'L2'},{Gap:'L4',PaddingBlockStart:'L1',PaddingBlockEnd:'L7'}),[
     // 操作がないときも、行の高さを保つ。
     frame('Status',{...row,MinHeight:'Semantic.Base.Interactive.Control.Height'},[
      // 比較元が取得できないときは、範囲を示さず、下の NoBase で伝える。
      {value:str('Workbench.SourceControl.Status.Comparison',{base:bind('model.base'),branch:bind('model.source.branch'),head:bind('model.source.head')}),when:all('shown',on('review'),present('model.base'),present('model.source'))},
      {group:[words(bind('model.source.branch')),words(' / .gitignore')],when:all('shown',present('model.source'),on('ignore'))},
      {group:[
       text('Branch','BodyMedium',bind('model.source.branch')),
       text('Head','BodySmall',str('Workbench.SourceControl.Status.Head',{head:bind('model.source.head'),tracking:choose(present('model.source.tracking'),bind('model.source.tracking'),str('Standard.State.Unset'))}),{tone:'Secondary'})
      ],when:all('shown',present('model.source'),on('tree','log','subs'))},
      // 狭い幅では、操作の列に押されて読めなくなるため、結果があるときは読める幅を取り、足りなければ次の行へ回す。
      frame('Result',choose(all('narrow',present('result')),{WidthMode:'Fill',MinWidth:{value:12,unit:'em'}},{WidthMode:'Fill'}),[words(bind('result'))],{role:'Status'}),
      button('ToTree','Secondary',str('Workbench.SourceControl.Status.ToTree'),event('switchView','tree'),{when:all('ready',on('review'))}),
      {...frame('GitActions',choose('narrow',tight,row),[
       button('Fetch','Secondary',str('Workbench.SourceControl.Operation.Fetch'),event('fetchRemote')),
       button('Pull','Secondary',str('Workbench.SourceControl.Operation.Pull'),event('openExchange','pull'),{props:{expanded:equals('exchanging','pull')}}),
       button('Push','Secondary',str('Workbench.SourceControl.Operation.Push'),event('openExchange','push'),{props:{expanded:equals('exchanging','push')}}),
       button('Merge','Secondary',str('Workbench.SourceControl.Operation.Merge'),event('leaveFor',{to:'merge'}))
      ],fixed),when:all('shown','model.edit',on('tree','log','subs'))},
      button('StartRule','Primary',concat('＋ ',str('Workbench.SourceControl.Ignore.Start')),event('startRule'),{when:all('shown','model.edit',on('ignore'))})
     ]),
     {...text('ReadOnly','BodySmall',str('Workbench.Shared.ReadOnly'),{tone:'Secondary'}),when:all('ready',not('model.edit'))},
     exchange,unsettled,merging
    ]),
    state('Unready',byStatus('Loading','Failure','Denied'),unread,
     {description:byStatus(undefined,str('Workbench.SourceControl.Status.FailureAdvice'),str('Workbench.SourceControl.Status.DeniedAdvice')),when:not('ready')}),
    state('MainSpace','Unselected',str('Workbench.SourceControl.Status.NoReview'),{when:all('ready','main',on('review'))}),
    split('Tree',all('shown',on('tree')),...tree),
    split('Review',all('shown',on('review'),present('model.base')),...review),
    state('NoBase','Failure',str('Workbench.SourceControl.Status.NoBase'),{when:all('shown',on('review'),not(present('model.base')))}),
    {...log,when:all('shown','log')},
    split('Subs',all('shown',on('subs')),...subs),
    split('Ignore',all('shown',on('ignore')),...ignore)
   ]
  }},
  messages()
 ]}
} satisfies ScreenDefinition
