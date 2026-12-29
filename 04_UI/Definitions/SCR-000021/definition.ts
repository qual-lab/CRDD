import {all,any,bind,call,choose,concat,equals,event,nodes,not,present,raised,repeat,str,type Placed,type ScreenDefinition,type Str,type Test,type Value} from '@crdd/design'
import type {Child,ChildState,Command,Destination,Display,FileAction,FileChange,Group,Kind,Listing,Losing,Confirmation,Model,Origin,RowList,Rule,RulePart,Selection,SourceControlMethods as Methods,SourceControlScope as Scope,TermPart} from '@ui/Workbench/screens/SCR-000021'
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
const on=(...ids:readonly View[]):Test=>any(...ids.map(id=>equals('page',id)))
/** Git の変更記号と Changed File Item の変更の種別の対応。意味の対応は画面が持ち、印と色は Changed File Item が持つ。 */
const kinds={A:'Added',M:'Modified',D:'Deleted',R:'Renamed','?':'Untracked','!':'Conflicted',S:'Submodule'} as const satisfies Record<Kind,string>
const linesOf=(files:readonly FileChange[],side:'before'|'after')=>files.reduce((n,f)=>n+f.lines.filter(l=>l[side]!==null).length,0)
/** 追加・削除した行数。 */
const changedLines=(files:readonly FileChange[])=>({added:linesOf(files,'after'),removed:linesOf(files,'before')})
/** 一覧の行。選択は、検索で隠れていない行だけに示す。 */
const rowsOf=({files,active}:Listing)=>files.map(f=>({path:f.path,kind:kinds[f.kind],selected:active.includes(f.path)}))
/** 子の状態。取得の要否を先に見て、版は親の記録と比べる。 */
const stateOf=(c:Child):ChildState=>c.missing?'FetchRequired':!c.head?'NotExpanded':c.head!==c.record?'VersionDiffers':'Expanded'
const stateNames:Readonly<Record<ChildState,Str>>={FetchRequired:str('Workbench.SourceControl.Submodule.FetchRequired'),NotExpanded:str('Workbench.SourceControl.Submodule.NotExpanded'),VersionDiffers:str('Workbench.SourceControl.Submodule.VersionDiffers'),Expanded:str('Workbench.SourceControl.Submodule.Expanded')}
const matches=(word:string,query:string)=>word.toLowerCase().includes(query.toLowerCase())
const pathsOf=(files:readonly FileChange[])=>files.map(f=>f.path)
/** 一覧の選択。どの行を選んだかは画面が持ち、検索で隠れた選択は残す。 */
const scope=(picked:Selection,group:string,visible:readonly string[])=>{
 const ids=picked.group===group?picked.ids:[],active=ids.filter(id=>visible.includes(id))
 return {active,hidden:ids.length-active.length}
}
const pick=(was:Selection,group:string,id:string,multi:boolean):Selection=>{
 const ids=was.group===group&&multi?was.ids:[]
 return {group,ids:ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]}
}
const bulk=(was:Selection,group:string,visible:readonly string[],all:boolean):Selection=>{
 const hidden=was.group===group?was.ids.filter(x=>!visible.includes(x)):[]
 return {group,ids:all?[...hidden,...visible]:hidden}
}
/** 起点（from）から to までの範囲選択。keep は、範囲の外にある今の選択を残すか。 */
const rangeSelection=(was:Selection,group:string,ids:readonly string[],from:number,to:number,keep:boolean):Selection=>{
 const retained=was.group===group?was.ids.filter(id=>keep||!ids.includes(id)):[]
 return {group,ids:[...new Set([...retained,...ids.slice(Math.min(from,to),Math.max(from,to)+1)])]}
}
/** 一覧の一つ分。検索で隠れた選択は保ったまま、操作の対象（active）から外す。 */
const listed=(files:readonly FileChange[],query:string,group:string,picked:Selection,multi:boolean,folded:boolean):Listing=>{
 const shown=files.filter(f=>matches(f.path,query)),{active,hidden}=scope(picked,group,pathsOf(shown))
 return {files:shown,shown:shown.length,total:files.length,active,hidden,multi,folded}
}
/** 表示を初めて開いたときの選択。 */
const firstPick=(view:View,changes:readonly FileChange[],history:readonly FileChange[]):Selection=>
 view==='log'?{group:'history',ids:pathsOf(history.slice(0,3))}:{group:'changes',ids:pathsOf(changes.slice(0,1))}
/** 初期値を求めるときに読める公開入力。 */
type Start=Pick<Scope,'model'|'initialView'|'notice'>
const failed=str('Workbench.SourceControl.Result.Failed')
const lossOf=(x:Losing):Confirmation=>{
 if(x.kind==='rule')return {title:str('Workbench.SourceControl.Message.DeleteRule'),loss:str('Workbench.SourceControl.Message.DeleteRuleLoss',{pattern:x.raw}),action:str('Standard.Action.Delete')}
 const count=x.paths.length,paths=x.paths
 if(x.kind==='discard')return {title:str('Workbench.SourceControl.Message.DiscardChanges'),loss:str('Workbench.SourceControl.Message.DiscardChangesLoss',{count,paths}),action:str('Workbench.SourceControl.Stage.Discard')}
 const loss=str('Workbench.SourceControl.Message.StagedLoss',{count,paths,partial:x.partial})
 return x.kind==='unstage'?{title:str('Workbench.SourceControl.Message.Unstage'),loss,action:str('Workbench.SourceControl.Stage.Remove')}:{title:str('Workbench.SourceControl.Message.Replace'),loss,action:str('Workbench.SourceControl.Stage.Replace')}
}
/** 対象を読めていない間の値。取得中・取得できない・読む権限がないを分ける。 */
const byStatus=(loading:Value,failure:Value,denied:Value):Value=>choose(equals('model.status','loading'),loading,choose(equals('model.status','failure'),failure,denied))
const unread=byStatus(str('Workbench.SourceControl.Status.Loading'),str('Workbench.SourceControl.Status.Failure'),str('Workbench.SourceControl.Status.Denied'))
/** 確認。取り消すと、対象・入力・選択を保つ。 */
const confirm=(id:string,of:'leaveText'|'loseText',cancel:string,run:string):Placed=>({
 part:id,of:'Dialog.Primary',when:present(of),props:{title:bind(of+'.title'),cancel:event(cancel)},children:[
  sentence(id+'Loss',words(bind(of+'.loss'))),
  ...(of==='loseText'?[notice(id+'Unread','Alert',not('ready'),words(unread))]:[]),
  frame(id+'Actions',row,[
   button(id+'Cancel','Secondary',str('Standard.Action.Cancel'),event(cancel)),
   button(id+'Run','Danger',bind(of+'.action'),event(run),of==='loseText'?{props:{disabled:not('ready')}}:{})
  ])
 ]
})
const git=(id:string,to:'fetch'|'pull'|'push'|'merge',label:Str):Placed=>button(id,'Secondary',label,event('leaveFor',{to}))
/** 規則の出どころの名前。一覧の見出しと、選んだ規則の出どころで共有する。 */
const ruleSources={Own:str('Workbench.SourceControl.Ignore.Own'),Standard:str('Workbench.SourceControl.Ignore.Standard')}
/** 除外の規則。利用者設定の後に CRDD の標準を並べる。行番号は、それぞれの見出しの行を含めて数える。 */
const numbered=(list:readonly string[],group:0|1,first:number):Rule[]=>
 list.map((raw,n)=>({key:group+':'+n,source:group?'Standard':'Own',raw,line:first+n,locked:group===1}))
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
/** 狭い幅：領域の最小の高さを保ち、足りない高さは本文の全体を送る。 */
const narrowRegion=choose('narrow',{Container:{MinHeight:'Semantic.Base.Structural.Region.MinHeight'}})
const words=(value:Value):Placed=>({value})
/** 強い文字。色と太さだけを決め、大きさは置いた場所の文字に合わせる。 */
const strong=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'@Text',props:{role:'Strong'},appearance:{Text:{Fill:'Semantic.Base.Structural.Strong.Color',FontWeight:'Semantic.Base.Typography.Semibold.FontWeight'}},children})
/** 文章の一段落。前後を一行の文字の大きさだけあける。 */
const sentence=(id:string,...children:readonly Placed[]):Placed=>({part:id,of:'@Text',props:{role:'Paragraph'},appearance:{MarginBlock:{value:1,unit:'em'}},children})
/** 結果や注意の一段落。現れたことを読み上げる。 */
const notice=(id:string,role:'Status'|'Alert',when:Test,...children:readonly Placed[]):Placed=>({part:id,of:'@Region',when,props:{role},appearance:{Flow:'Text',MarginBlock:{value:1,unit:'em'}},children})
const frame=(id:string,container:Value,children:readonly Placed[],props?:Box):Placed=>({
 part:id,of:'Frame.Primary',appearance:{Container:container},children,...(props?{props}:{})
})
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
/** 表示を切り替えて戻ったときに、一覧・詳細のスクロール位置を復元する。name は、表示の中で位置を分ける名前。 */
const kept=(...name:readonly Value[]):Box=>({memoryId:concat(bind('page'),' ',...name)})
/** 作業の面。見出し・下部は固定し、本文だけをスクロールする。一覧の面は本文の余白を持たない。 */
const pane=(id:string,label:Value,slots:Readonly<Record<string,readonly Placed[]>>,{detail=false}:{detail?:boolean}={}):Placed=>({
 part:id,of:'Container.Panel',props:{label,...kept(id)},
 appearance:{...(detail?footerLimit:{}),Content:{Container:{Scroll:'Vertical',PaddingBlock:'None',Gap:'None',...(detail?{}:{PaddingInline:'None'})}}},
 slots
})
/** 一覧と詳細を左右に分ける表示。配分は、Split View が表示ごとに覚える。見せる側だけを画面が選び、隠した側の実体は保つ。 */
const split=(id:string,when:Test,...children:readonly Placed[]):Placed=>({
 part:id,of:'SplitView',when,appearance:narrowRegion,props:{memoryId:id,regions:[
  {name:str('Workbench.SourceControl.View.List'),min:30,visibility:choose(equals('view','detail'),'Collapsed','Visible')},
  {name:str('Workbench.SourceControl.View.Detail'),min:30,visibility:choose(equals('view','list'),'Collapsed','Visible')}
 ]},children
})
/** 詳細を全幅にする・分割に戻す操作。狭い幅では、一覧と詳細の切替を状態の行に置く。 */
const widen=(side:string):Placed=>iconButton(side+'Widen',choose('detail','split','maximize'),choose('detail',str('Workbench.SourceControl.View.RestoreSplit'),str('Workbench.SourceControl.View.WidenDetail')),
 event('switchPane',choose('detail','both','detail')),{when:not('narrow')})
const filter=(id:string,part:string,label:Value,shown:Value,total:Value,props?:Box):Placed=>({
 part:id,of:'FilterBar',props:{label,value:bind('terms.'+part),onChange:event('search',part,raised()),shown,total,...props}
})
const selectedFiles=(id:string,shown:Value,total:Value):Placed=>({part:id,of:'Count',props:{mode:'Selected',value:shown,total},appearance:{Label:{Text:{LineHeight:'Semantic.Base.Typography.Heading.LineHeight'}}}})
const move=(side:string,id:string,label:Value,icon:string,able:string,kind:'file'|'change',step:1|-1)=>
 iconButton(side+id,icon,label,call(side+'Diff.move',kind,step),{props:{disabled:not('diff.'+able)}})
/** 差分の操作帯。Diff Viewer の外に置き、可否は Diff Viewer の状態の通知から決める。 */
const band=(side:string,title:Value):Placed=>frame(side+'Band',{...stack,Gap:'L2'},[
 frame(side+'BandTitle',line,[strong(side+'BandName',words(title)),frame(side+'BandView',row,[
  toggle(side+'Compare',str('Workbench.SourceControl.Diff.Compare'),bind('split'),event('compareSides')),
  toggle(side+'Wrap',str('Workbench.SourceControl.Diff.Wrap'),bind('wrap'),event('wrapLines')),
  widen(side)
 ])]),
 frame(side+'BandFiles',line,[text(side+'BandCount','BodySmall',str('Workbench.SourceControl.Diff.FileCount',{count:bind('diff.files')})),frame(side+'BandMoves',tight,[
  {part:side+'Expansion',of:'ExpansionControl.Primary',props:{label:str('Workbench.SourceControl.Diff.Expansion'),onExpand:call(side+'Diff.expandAll'),onCollapse:call(side+'Diff.collapseAll'),canExpand:bind('diff.canExpand'),canCollapse:bind('diff.canCollapse')}},
  move(side,'PreviousFile',str('Workbench.SourceControl.Diff.PreviousFile'),'previous-file','previousFile','file',-1),
  move(side,'NextFile',str('Workbench.SourceControl.Diff.NextFile'),'next-file','nextFile','file',1),
  move(side,'PreviousChange',str('Workbench.SourceControl.Diff.PreviousChange'),'previous-change','previousChange','change',-1),
  move(side,'NextChange',str('Workbench.SourceControl.Diff.NextChange'),'next-change','nextChange','change',1)
 ])])
])
/** 差分。header は操作帯の前に置く中身。 */
const difference=(side:string,title:Value,props:Box,{header,footer,limits=footerLimit,identity}:{header?:readonly Placed[];footer?:readonly Placed[];limits?:Value;identity?:Value}={}):Placed=>({
 part:side+'Diff',of:'DiffViewer.Primary',variant:choose('split','Split','Primary'),...(identity===undefined?{}:{identity}),
 appearance:{Panel:limits},props:{wrap:bind('wrap'),onStatusChange:event('reportDiff'),...props},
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
   str('Workbench.SourceControl.Change.HiddenFiles',{shown:bind(g+'.shown'),total:bind(g+'.total'),hidden:bind(g+'.hidden')}),{tone:'Muted'})]),when:hiding(g)},
  {part:side+'List',of:'List.Primary',props:{label:title},slots:{
   empty:[state(side+'Empty',when('Unselected','NoResults','Empty'),when(str('Workbench.SourceControl.Change.NoCommitSelected'),str('Workbench.SourceControl.Change.NoMatches'),str('Workbench.SourceControl.Change.NoFiles')))],
   children:[{part:side+'File',of:'ChangedFileItem.Primary',each:{of:bind(g+'Rows'),as:'f',key:bind('f.path')},props:{
    kind:bind('f.kind'),path:bind('f.path'),selected:bind('f.selected'),
    onSelect:event('chooseFile',g,bind('f.path'),raised())
   }}]
  }}
 ]
}
const selection=(g:Group):Placed=>({part:sideOf[g]+'Selection',of:'MultiSelectionControl',props:{
 count:bind(g+'.shown'),selectedCount:bind(g+'.active.length'),pressed:bind(g+'.multi'),
 onPressedChange:event('selectMany',g,raised()),apply:event('selectAll',g,raised())
}})
const none=(g:Group)=>not(present(bind(g+'.active')))
/** ステージ済み・未ステージ。同じ面の中で、独立に開閉する。 */
const section=(g:'index'|'changes',title:Value,...actions:readonly Placed[]):Placed=>({
 part:sideOf[g],of:'AccordionItem.Primary',appearance:{Container:{HeightMode:'Fill'},Region:{Content:{Container:{Scroll:'Vertical'}}}},
 props:{...kept(sideOf[g]),expanded:not(g+'.folded'),onExpandedChange:event('foldFiles',g,raised())},
 slots:{
  title:[text(sideOf[g]+'Title','BodyMedium',title,{weight:'Bold'})],
  count:[selectedFiles(sideOf[g]+'Count',bind(g+'.active.length'),bind(g+'.shown'))],
  actions:[selection(g),...actions],
  children:listing(g,title)
 }
})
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
   text('CommitTotals','BodySmall',[words(str('Workbench.SourceControl.Commit.Totals',{count:bind('model.index.length')})),words('　'),plus,words('　'),minus],{tone:'Muted'}),
   frame('CommitOpen',row,[
    {...text('CommitChanged','BodySmall',str('Workbench.SourceControl.Commit.Moved'),{tone:'Muted'}),when:all('commit.moved',present('commit.draft'),'commit.open')},
    button('CommitToggle','Primary',[
     words(choose('commit.open',str('Workbench.SourceControl.Commit.CloseInput'),choose(present('commit.draft'),str('Workbench.SourceControl.Commit.OpenDraft'),str('Workbench.SourceControl.Commit.Open')))),words(' '),
     {part:'CommitMark',of:'@Text',props:{decorative:true},children:[words(choose('commit.open','⌄','⌃'))]}
    ],event('openCommit',not('commit.open')),{props:{expanded:bind('commit.open'),disabled:all(not('commit.open'),not(present(bind('model.index'))),not(present('commit.draft')))}})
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
/** 作業ツリー。上下の開閉は画面が持ち、高さの配分と記憶は Split View が持つ。 */
const tree:readonly Placed[]=[
 {part:'WorkingTree',of:'Container.Panel',props:{label:str('Workbench.SourceControl.Change.TreeRegion')},appearance:{Content:{Container:{PaddingInline:'None',PaddingBlock:'None',Gap:'None'}}},slots:{
  header:[filter('TreeFilter','tree',str('Workbench.SourceControl.Change.FilterTree'),bind('treeCount.shown'),bind('treeCount.total'))],
  children:[{part:'TreeSplit',of:'SplitView',props:{direction:'Vertical',memoryId:'TreeSplit',regions:[
   {name:str('Workbench.SourceControl.Change.Staged'),min:25,folded:bind('index.folded')},
   {name:str('Workbench.SourceControl.Change.Unstaged'),min:25,folded:bind('changes.folded')}
  ]},children:[
   section('index',str('Workbench.SourceControl.Change.Staged'),button('Unstage','Primary',concat('− ',str('Workbench.SourceControl.Stage.Remove')),event('handleFiles','index','unstage'),{props:{disabled:none('index')}})),
   section('changes',str('Workbench.SourceControl.Change.Unstaged'),
    button('DiscardFiles','Danger',str('Workbench.SourceControl.Stage.Discard'),event('handleFiles','changes','discard'),{props:{disabled:none('changes')}}),
    button('Stage','Primary',concat('＋ ',str('Workbench.SourceControl.Stage.Add')),event('handleFiles','changes','stage'),{props:{disabled:none('changes')}}))
  ]}]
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
  frame('CommitTitle',line,[strong('CommitName',words(bind('current.title'))),frame('CommitIdRow',row,[{part:'CommitId',of:'Identifier.Copyable',props:{value:bind('current.id')}}])]),
  {...frame('CommitBody',{PaddingBlock:'L3'},[words(bind('current.body'))],{role:'Paragraph'}),when:present('current.body')},
  frame('CommitFoot',{...line,Justify:choose(present('current.reference'),'SpaceBetween','End')},[
   button('CommitReference','Secondary',bind('current.reference'),event('leaveFor',{to:'reference',reference:bind('current.reference')}),{when:present('current.reference')}),
   frame('CommitCounts',row,[text('CommitFiles','BodyLarge',str('Workbench.SourceControl.History.FileCount',{count:bind('current.files.length')})),...commitTotals])
  ])
 ])]
}],when:present('current')}
/** 履歴・変更・差分の一段。狭い幅は選んだ段だけ、広い幅は選んだ見せ方で決める。 */
const steps=['History','HistoryFiles','HistoryDiff'] as const
const step=(i:0|1|2,wide:Test)=>({
 visibility:choose('narrow',choose(equals('step',i),'Visible','Collapsed'),choose(wide,'Visible','Collapsed')),
 panel:choose('narrow',{name:steps[i],value:String(i)})
})
const log:Placed={
 part:'History',of:'SplitView',appearance:narrowRegion,note:'狭い幅では、履歴・変更・差分の三段を Tabs で切り替える',
 // 初期の配分は、表示中の領域の組み合わせごとに選ぶ。変更ファイルは、選択の操作と件数を隠さない最小の幅を保つ。
 props:{memoryId:'log',regions:[
  {name:str('Workbench.SourceControl.History.StepCommits'),weight:choose(equals('view','list'),46,24),min:18,...step(0,all(not('historyHidden'),not('detail')))},
  {name:str('Workbench.SourceControl.Change.Files'),weight:choose('historyHidden',38,choose(equals('view','list'),54,28)),keep:true,...step(1,not('detail'))},
  {name:str('Workbench.SourceControl.History.StepDiff'),weight:choose('historyHidden',62,48),min:choose('historyHidden',25,22),...step(2,not(equals('view','list')))}
 ]},
 children:[
  pane('Commits',str('Workbench.SourceControl.History.Commits'),{
   header:[strong('CommitsTitle',words(str('Workbench.SourceControl.History.Commits'))),frame('CommitSearch',{WidthMode:'Fill',MinWidth:{value:12,unit:'em'}},[filter('CommitFilter','commits',str('Workbench.SourceControl.History.Filter'),bind('commits.length'),bind('model.history.length'))])],
   children:[{part:'CommitList',of:'List.Primary',props:{label:str('Workbench.SourceControl.History.Commits')},slots:{
    empty:[state('NoCommits',choose(present('model.history'),'NoResults','Empty'),choose(present('model.history'),str('Workbench.SourceControl.History.NoMatches'),str('Workbench.SourceControl.History.Empty')))],
    children:[{part:'Commit',of:'CommitHistoryItem.Primary',each:{of:bind('commits'),as:'c',key:bind('c.id')},props:{
     title:bind('c.title'),author:choose(present('c.author'),bind('c.author'),''),when:choose(present('c.when'),bind('c.when'),''),id:bind('c.id'),
     selected:equals('c.id',bind('commitId')),onSelect:event('chooseCommit',bind('c.id'))
    }}]
   }}]
  }),
  pane('CommitFilesPane',str('Workbench.SourceControl.Change.Files'),{
   header:[
    filter('FileFilter','files',str('Workbench.SourceControl.Change.FilterCommitFiles'),bind('history.shown'),bind('history.total')),
    frame('FilesHeading',heading,[
     frame('FilesName',cluster,[strong('FilesStrong',text('FilesTitle','BodyMedium',str('Workbench.SourceControl.Change.Files'),{weight:'Bold'})),selectedFiles('FilesCount',bind('history.active.length'),bind('history.shown'))]),
     frame('FilesActions',cluster,[selection('history')])
    ])
   ],
   children:listing('history',str('Workbench.SourceControl.Change.Files'))
  }),
  difference('Log',choose(present('current.parent'),concat(bind('current.parent'),' → ',bind('current.id')),str('Workbench.SourceControl.Change.Contents')),
   // 位置は、コミットごとに分けて保つ。別のコミットへ持ち越さず、戻ると元の位置から続く。
   {...kept('Diff ',bind('commitId')),files:bind('selectedFiles'),group:bind('group'),reveal:event('reveal')},
   {identity:bind('commitId'),header:[about],limits:choose(present('current'),{...footerLimit,...headerLimit},footerLimit)})
 ]
}
// 変更レビュー（review）・サブモジュール（subs）・除外パターン（ignore）。
const some=present(bind('model.review'))
/** 変更レビュー。共通祖先からの、コミット済みの変更だけを見る。 */
const review:readonly Placed[]=[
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
   children:[{part:'ReviewFile',of:'ChangedFileItem.Primary',each:{of:bind('reviewRows'),as:'f',key:bind('f.path')},props:{
    kind:bind('f.kind'),path:bind('f.path'),selected:bind('f.selected'),onSelect:event('chooseReview',bind('f.path'))
   },slots:{trailing:[
    text('ReviewAdded','BodyLarge',concat('+',bind('f.added')),{tone:'Increase'}),words(' '),
    text('ReviewRemoved','BodyLarge',concat('−',bind('f.removed')),{tone:'Decrease'})
   ]}}]
  }}]
 }),
 difference('Review',str('Workbench.SourceControl.Change.Contents'),{...kept('Diff'),files:bind('reviewFiles'),group:'review'},{limits:{}})
]
const ruleSection=(id:'0'|'1',name:Value,from:'ownRules'|'standardRules',extra:readonly Placed[]):Value=>({
 id,name,count:{shown:bind(from+'.rules.length'),total:bind(from+'.total')},expanded:not(from+'.folded'),onToggle:event('foldRules',from),
 ...(extra.length?{extra:nodes(...extra)}:{}),
 empty:nodes(state(from==='ownRules'?'NoOwnRules':'NoStandardRules',choose(equals(from+'.total',0),'Empty','NoResults'),choose(equals(from+'.total',0),str('Workbench.SourceControl.Ignore.NoOwn'),str('Workbench.SourceControl.Ignore.NoMatches')))),
 children:nodes({part:from==='ownRules'?'OwnRule':'StandardRule',of:'ListItem.Compact',each:{of:bind(from+'.rules'),as:'r',key:bind('r.key')},props:{selected:equals('r.key',bind('rule.key')),onSelect:event('chooseRule',bind('r.key'))},
  slots:{title:[text(from==='ownRules'?'OwnRuleText':'StandardRuleText','MonoSmall',bind('r.raw'))]}})
})
/** 除外パターン。CRDD の標準は読むだけで、利用者設定だけを追加・削除できる。 */
const ignore:readonly Placed[]=[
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
   button('RuleDelete','Danger',str('Standard.Action.Delete'),event('deleteRule'),{when:all(present('rule'),not('rule.locked'))}),
   {value:concat('🔒 ',str('Standard.State.ReadOnly')),when:all(present('rule'),'rule.locked')},
   widen('Rule')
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
const subs:readonly Placed[]=[
 pane('Children',str('Workbench.SourceControl.View.Submodules'),{
  header:[
   filter('ChildFilter','subs',str('Workbench.SourceControl.Submodule.Filter'),bind('childRows.length'),bind('childTotal'),{reset:choose(any(present('terms.subs'),present('childState')),event('resetChildren'))}),
   {part:'ChildState',of:'Select.Compact',props:{label:str('Workbench.SourceControl.Submodule.State'),value:bind('childState'),onChange:event('filterChildren'),options:bind('childStates')}}
  ],
  children:[{part:'ChildList',of:'List.Primary',props:{label:str('Workbench.SourceControl.View.Submodules')},slots:{
   empty:[state('NoChildren',choose(equals('childTotal',0),'Empty','NoResults'),choose(equals('childTotal',0),str('Workbench.SourceControl.Submodule.Empty'),str('Workbench.SourceControl.Submodule.NoMatches')))],
   children:[{part:'Child',of:'ListItem.Primary',each:{of:bind('childRows'),as:'c',key:bind('c.name')},props:{title:bind('c.name'),supporting:bind('c.path'),selected:equals('c.name',bind('child.name')),onSelect:event('chooseChild',bind('c.name'))},
    slots:{trailing:[text('ChildVersion','BodySmall',[words(bind('c.stateName')),words('　'),words(choose(present('c.head'),bind('c.head'),'—'))])]}}]
  }}]
 }),
 pane('ChildDetail',str('Workbench.SourceControl.Submodule.Reference'),{
  header:[frame('ChildCaption',caption,[strong('ChildTitle',words(child('name'))),widen('Child')])],
  children:[frame('ChildText',prose,[
   {group:[
    paragraph('ChildPlace',words(child('path')),words(' · '),words(child('stateName'))),
    frame('ChildVersions',{Gap:'L8'},[
     {part:'ChildHeading',of:'Frame.Primary',props:{role:'Heading3'},children:[text('ChildHeadingText','HeadingSmall',str('Workbench.SourceControl.Submodule.Reference'))]},
     paragraph('ChildRecord',words(str('Workbench.SourceControl.Submodule.Recorded',{version:child('record')})),{newline:true},
      words(str('Workbench.SourceControl.Submodule.Present',{version:choose(present('child.head'),child('head'),str('Workbench.SourceControl.Submodule.NotExpanded'))})),{newline:true},
      words(choose('child.dirty',str('Workbench.SourceControl.Submodule.Dirty'),str('Workbench.SourceControl.Submodule.Clean'))))
    ],{role:'Section'}),
    frame('ChildActions',row,[
     button('ChildAlign','Primary',str('Workbench.SourceControl.Submodule.Align'),event('alignChild'),{props:{disabled:any('child.dirty','child.missing',equals('child.record',child('head')))}}),
     button('ChildSwitch','Secondary',str('Workbench.SourceControl.Submodule.ChooseVersion'),event('openVersions',not('versions.open')),{props:{disabled:child('dirty')}}),
     button('ChildFetch','Secondary',str('Workbench.SourceControl.Submodule.Fetch'),event('fetchChild'))
    ]),
    {...frame('ChildVersionChoice',row,[
     {part:'ChildTag',of:'Select.Primary',props:{label:str('Workbench.SourceControl.Submodule.Tag'),value:bind('versions.tag'),onChange:event('chooseVersion'),options:repeat({of:bind('versions.tags'),as:'t',key:bind('t')},{id:bind('t'),label:bind('t')})}},
     button('ChildSwitchRun','Primary',str('Workbench.SourceControl.Submodule.Switch'),event('switchChild'),{props:{disabled:any('child.dirty','child.missing')}})
    ]),when:bind('versions.open')},
    {value:str('Workbench.SourceControl.Submodule.DirtyAdvice'),when:bind('child.dirty')}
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
  Notice:{text:'str',n:'number'},
  Detail:{key:'text',value:'text'},
  View:views.map(v=>v.id),
  Kind:['A','M','D','R','?','!','S'],
  FileChange:{path:'text',kind:'Kind',partial:'boolean?',lines:'DiffViewer.DiffLine[]'},
  Commit:{id:'text',title:'text',body:'text?',reference:'text?',parent:'text?',when:'text?',author:'text?',files:'FileChange[]'},
  Child:{name:'text',path:'text',record:'text',head:'text',missing:'boolean',dirty:'boolean',versions:'ChildVersion[]'},
  ChildVersion:{tag:'text',id:'text'},
  ChildState:['FetchRequired','NotExpanded','VersionDiffers','Expanded'],
  ShownChild:{name:'text',path:'text',record:'text',head:'text',missing:'boolean',dirty:'boolean',versions:'ChildVersion[]',state:'ChildState',stateName:'str'},
  Source:{branch:'text',head:'text',tracking:'text|empty'},
  Status:['ready','loading','failure','denied'],
  Model:{review:'FileChange[]',subs:'Child[]',ignore:'text[]',standard:'text[]',base:'text|empty',source:'Source?',index:'FileChange[]',changes:'FileChange[]',history:'Commit[]',status:'Status',revision:'number',reason:'text?'},
  FileAction:['stage','unstage','discard'],
  Command:[
   {action:['stage','unstage','discard'],paths:'text[]'},{action:['commit'],message:'text',revision:'number'},{action:['refresh']},
   {action:['exclude'],pattern:'text'},{action:['include'],pattern:'text'},{action:['switch'],name:'text',version:'text'},{action:['fetch'],name:'text'}
  ],
  Destination:[{to:['fetch','pull','push','merge']},{to:['reference'],reference:'text'}],
  Inquiry:[{about:['pattern'],pattern:'text'},{about:['path'],path:'text'}],
  Group:['index','changes','history'],
  Listing:{files:'FileChange[]',shown:'number',total:'number',active:'text[]',hidden:'number',multi:'boolean',folded:'boolean'},
  Tally:{shown:'number',total:'number'},
  Terms:{tree:'text',commits:'text',files:'text',review:'text',subs:'text',ignore:'text'},
  Flags:{index:'boolean',changes:'boolean',history:'boolean'},
  Anchor:{group:'Group',path:'text'},
  Display:['both','list','detail'],
  Selection:{group:'text',ids:'text[]'},
  Left:{view:'View',picked:'Selection',display:'Display'},
  Closed:{ownRules:'boolean',standardRules:'boolean'},
  TermPart:['tree','commits','files','review','subs','ignore'],
  Committing:{draft:'text',open:'boolean',moved:'boolean',ready:'boolean'},
  RuleSource:['Own','Standard'],
  Rule:{key:'text',source:'RuleSource',raw:'text',line:'number',locked:'boolean'},
  RuleGroup:{rules:'Rule[]',total:'number',folded:'boolean'},
  RulePart:['ownRules','standardRules'],
  Judging:{path:'text',result:'text'},
  Adding:{open:'boolean',pattern:'text',error:'str?'},
  Versions:{open:'boolean',tag:'text',tags:'text[]'},
  Option:{id:'text',label:'str'},
  Confirmation:{title:'str',loss:'str',action:'str'},
  Leaving:[{kind:['draft']},{kind:['leave'],draft:'boolean',pattern:'boolean'}],
  Losing:[{kind:['discard','unstage','stage'],paths:'text[]',partial:'text[]'},{kind:['rule'],raw:'text'}],
  RowList:['index','history','changes','review','rules','children'],
  Origin:[{from:['row'],list:'RowList',key:'text'},{from:['start']}],
  Origins:{commit:'text?',file:'text?'}
 },
 properties:{
  narrow:{type:'boolean',note:'一覧と詳細の片方だけを見せる、狭い幅か'},
  workspace:{type:'Workspace',note:'対象の作業領域'},
  notice:{type:'Notice',note:'置いた側の操作の結果。n が変わると、新しい通知として示す'},
  model:{type:'Model',note:'表示する対象。取得中・取得不能・権限なしも、この値の状態で渡す'},
  initialView:{type:'View',default:'tree',note:'最初の表示'},
  // 表示と選択。
  page:{type:'View',state:true,initial:({initialView}:Start)=>initialView},
  picked:{type:'Selection',state:true,initial:({model,initialView}:Start)=>firstPick(initialView,model.changes,model.history[0]?.files??[]),note:'変更ファイルの選択。検索で隠れたものも保つ'},
  left:{type:'Left[]',state:true,default:[],note:'離れた表示の、選択と見せ方。戻ったときに復元する'},
  anchor:{type:'Anchor?',state:true,note:'範囲選択の起点'},
  multi:{type:'Flags',state:true,initial:()=>({index:false,changes:false,history:true}),note:'複数選択にしている一覧'},
  folded:{type:'Flags',state:true,initial:()=>({index:false,changes:false,history:false})},
  terms:{type:'Terms',state:true,initial:()=>({tree:'',commits:'',files:'',review:'',subs:'',ignore:''})},
  display:{type:'Display',state:true,default:'both',resets:['narrow','workspace.id'],note:'選んだ見せ方。幅や作業領域が変わったら、両方を並べる見せ方から始める。幅の変化では選択・入力を保つ'},
  result:{type:'str',state:true,resets:['notice.n','workspace.id'],initial:({notice}:Start)=>notice.text,note:'直前の操作の結果。置いた側の操作の結果も、新しい順で同じ場所に示す'},
  commitId:{type:'text?',state:true,initial:({model}:Start)=>model.history[0]?.id},
  detailOpen:{type:'boolean',state:true,default:true},
  historyHidden:{type:'boolean',state:true,default:false},
  column:{type:'number',state:true,default:0,note:'狭い幅の履歴で、一覧の側に見せる段（0 は履歴、1 は変更）'},
  origin:{type:'Origin?',state:true,note:'狭い幅で、詳細を開いた元の操作。一覧へ戻ったときに焦点を戻す'},
  origins:{type:'Origins',state:true,initial:()=>({}),note:'狭い幅の履歴で、次の段へ進んだ元の行'},
  split:{type:'boolean',state:true,default:false},
  wrap:{type:'boolean',state:true,default:false},
  diff:{type:'DiffViewer.DiffViewerSummary',state:true,initial:():DiffViewerSummary=>({files:0,open:0,canExpand:false,canCollapse:false,previousFile:false,nextFile:false,previousChange:false,nextChange:false})},
  // 入力・確認・検証の結果は、対象の作業領域のもの。作業領域が替われば初期値へ戻し、別の対象へ持ち越さない。
  // コミットの入力。書き始めたときの対象を覚え、変わっていれば確定の前に再確認する。
  draft:{type:'text',state:true,default:'',resets:['workspace.id']},
  base:{type:'number',state:true,resets:['workspace.id'],initial:({model}:Start)=>model.revision,note:'下書きを書き始めたときの、対象の版'},
  composing:{type:'boolean',state:true,default:false,resets:['workspace.id']},
  checked:{type:'number?',state:true,resets:['workspace.id'],note:'再確認で示している対象の版。再確認していない間は持たない'},
  // 変更レビュー。
  reviewed:{type:'Selection',state:true,initial:({model}:Start)=>({group:'review',ids:pathsOf(model.review.slice(0,1))})},
  batch:{type:'boolean',state:true,default:false},
  // 除外パターン。
  pattern:{type:'text',state:true,default:'',resets:['workspace.id'],note:'追加中の除外パターン'},
  refusal:{type:'text?',state:true,resets:['workspace.id'],note:'入力中のパターンを追加できない理由'},
  writing:{type:'boolean',state:true,default:false,resets:['workspace.id']},
  path:{type:'text',state:true,default:'',resets:['workspace.id'],note:'除外されるかを調べるパス'},
  judged:{type:'text',state:true,default:'',resets:['workspace.id']},
  closed:{type:'Closed',state:true,initial:()=>({ownRules:false,standardRules:false})},
  ruleKey:{type:'text?',state:true,initial:({model}:Start)=>rulesOf(model)[0]?.key},
  // サブモジュール。
  childName:{type:'text?',state:true,initial:({model}:Start)=>model.subs[0]?.name},
  childState:{type:'text',state:true,default:'',note:'絞り込む子の状態。空の文字はすべて'},
  choosing:{type:'boolean',state:true,default:false,resets:['workspace.id']},
  tag:{type:'text?',state:true,resets:['workspace.id'],note:'選んだ版。選ぶ前は、子の現在の版を示す'},
  // 確認。取り消せば、対象・入力・選択を保つ。
  leaving:{type:'Leaving?',state:true,resets:['workspace.id'],note:'入力中の内容を消す前の確認で、消える入力'},
  losing:{type:'Losing?',state:true,resets:['workspace.id'],note:'元に戻せない操作の前の確認で、対象と失う編集のあるファイル'},
  main:{type:'boolean',get:({workspace}:Scope)=>workspace.kind==='Direct',note:'対象の作業領域が、リポジトリ本体（Direct）か'},
  view:{type:'Display',get:({display,narrow}:Scope)=>narrow&&display==='both'?'list':display,note:'一覧・詳細のどちらを見せるか。狭い幅では片方だけを見せる'},
  detail:{type:'boolean',get:({display}:Scope)=>display==='detail'},
  ready:{get:equals('model.status','ready')},
  log:{get:equals('page','log')},
  shown:{get:all('ready',not('main')),note:'内容を表示できるのは、取得が終わり、分離した作業領域を選んでいるときだけ'},
  commits:{type:'Commit[]',get:({model,terms}:Scope)=>model.history.filter(c=>matches(c.id+c.title+(c.author??''),terms.commits))},
  current:{type:'Commit?',get:({commits,commitId}:Scope)=>commits.find(c=>c.id===commitId)},
  index:{type:'Listing',get:({model,terms,picked,multi,folded}:Scope)=>listed(model.index,terms.tree,'index',picked,multi.index,folded.index)},
  changes:{type:'Listing',get:({model,terms,picked,multi,folded}:Scope)=>listed(model.changes,terms.tree,'changes',picked,multi.changes,folded.changes)},
  history:{type:'Listing',get:({current,terms,picked,multi,folded}:Scope)=>listed(current?.files??[],terms.files,'history',picked,multi.history,folded.history)},
  review:{type:'Listing',get:({model,terms,reviewed,batch}:Scope)=>listed(model.review,terms.review,'review',reviewed,batch,false)},
  treeCount:{get:({index,changes}:Scope)=>({shown:index.shown+changes.shown,total:index.total+changes.total})},
  group:{type:'Group',get:({picked}:Scope)=>picked.group as Group,note:'選択中のファイルがある一覧'},
  selectedFiles:{type:'FileChange[]',get:({group,index,changes,history}:Scope)=>{
   const {files,active}={index,changes,history}[group]
   return files.filter(f=>active.includes(f.path))
  }},
  reviewFiles:{get:({review}:Scope)=>review.files.filter(f=>review.active.includes(f.path))},
  indexRows:{get:({index}:Scope)=>rowsOf(index)},
  changesRows:{get:({changes}:Scope)=>rowsOf(changes)},
  historyRows:{get:({history}:Scope)=>rowsOf(history)},
  reviewRows:{get:({review}:Scope)=>rowsOf(review).map((r,i)=>({...r,...changedLines(review.files.slice(i,i+1))}))},
  stagedLines:{get:({model}:Scope)=>changedLines(model.index),note:'ステージ済みの全体の行数'},
  commitLines:{get:({current}:Scope)=>changedLines(current?.files??[])},
  stagedPaths:{type:'text[]',get:({model}:Scope)=>pathsOf(model.index),note:'確定の前の再確認で示す、ステージ済みの対象'},
  step:{type:'number',get:({detail,column}:Scope)=>detail?2:column,note:'狭い幅の履歴で見せている段（0 は履歴、1 は変更、2 は差分）'},
  stepName:{get:({step}:Scope)=>String(step)},
  commit:{type:'Committing',get:({model,draft,base,composing}:Scope)=>({draft,open:composing,moved:base!==model.revision,ready:!!model.index.length&&!!draft.trim()})},
  rechecking:{get:({checked}:Scope)=>checked!==undefined,note:'入力後に対象が変わり、確定の前の再確認をしている'},
  stale:{type:'boolean',get:({model,checked}:Scope)=>model.status!=='ready'||checked!==model.revision,note:'再確認の間に、対象がさらに変わったか、取得できていない'},
  rules:{type:'Rule[]',get:({model}:Scope)=>rulesOf(model)},
  ownRules:{type:'RuleGroup',get:({model,rules,terms,closed}:Scope)=>({rules:rules.filter(r=>!r.locked&&matches(r.raw,terms.ignore)),total:model.ignore.length,folded:closed.ownRules})},
  standardRules:{type:'RuleGroup',get:({model,rules,terms,closed}:Scope)=>({rules:rules.filter(r=>r.locked&&matches(r.raw,terms.ignore)),total:model.standard.length,folded:closed.standardRules})},
  ruleCount:{get:({ownRules,standardRules,rules}:Scope)=>({shown:ownRules.rules.length+standardRules.rules.length,total:rules.length})},
  rule:{type:'Rule?',get:({rules,ruleKey}:Scope)=>rules.find(r=>r.key===ruleKey)},
  ruleSource:{type:'str?',get:({rule}:Scope)=>rule&&ruleSources[rule.source]},
  ruleMeaning:{type:'str?',get:({rule}:Scope)=>rule&&str('Workbench.SourceControl.Ignore.Meaning',{effect:rule.raw.startsWith('!')?str('Workbench.SourceControl.Ignore.Includes'):str('Workbench.SourceControl.Ignore.Excludes'),target:rule.raw.endsWith('/')?str('Workbench.SourceControl.Ignore.Folder'):str('Workbench.SourceControl.Ignore.Matching')}),note:'除外パターンの働きと対象（例：除外 · フォルダ）'},
  adding:{type:'Adding',get:({writing,pattern,refusal,model}:Scope)=>({open:writing,pattern,error:refusal??(model.ignore.includes(pattern)?str('Workbench.SourceControl.Ignore.Duplicate'):undefined)})},
  judging:{get:({path,judged}:Scope)=>({path,result:judged})},
  allChildren:{type:'ShownChild[]',get:({model}:Scope)=>model.subs.map(c=>{const state=stateOf(c);return {...c,state,stateName:stateNames[state]}})},
  childRows:{type:'ShownChild[]',get:({allChildren,terms,childState}:Scope)=>allChildren.filter(c=>matches(c.path,terms.subs)&&(!childState||c.state===childState))},
  childTotal:{get:({model}:Scope)=>model.subs.length},
  child:{type:'ShownChild?',get:({allChildren,childName}:Scope)=>allChildren.find(c=>c.name===childName)},
  childStates:{type:'Option[]',get:({allChildren}:Scope)=>[{id:'',label:str('Workbench.SourceControl.Submodule.AllStates')},...[...new Set(allChildren.map(c=>c.state))].map(x=>({id:x,label:stateNames[x]}))]},
  versions:{type:'Versions',get:({child,choosing,tag}:Scope)=>{
   const list=child?.versions??[]
   return {open:choosing,tag:tag??(list.find(v=>v.id===child?.head)??list[0])?.tag??'',tags:list.map(v=>v.tag)}
  }},
  leaveText:{type:'Confirmation?',get:({leaving:x}:Scope)=>x&&(x.kind==='draft'
   ?{title:str('Workbench.SourceControl.Message.DiscardDraft'),loss:str('Workbench.SourceControl.Message.DiscardDraftLoss'),action:str('Standard.Action.Discard')}
   :{title:str('Workbench.SourceControl.Message.Leave'),loss:x.draft&&x.pattern?str('Workbench.SourceControl.Message.LeaveBoth'):x.draft?str('Workbench.SourceControl.Message.LeaveDraft'):str('Workbench.SourceControl.Message.LeavePattern'),action:str('Workbench.SourceControl.Message.DiscardAndLeave')}),
   note:'入力中の内容を消す前の確認文'},
  loseText:{type:'Confirmation?',get:({losing}:Scope)=>losing&&lossOf(losing),note:'元に戻せない操作の前の確認文。失う内容と残る内容を示す'}
 },
 events:{
  execute:{args:['Command'],returns:'boolean',note:'操作の要求。反映できなかったときは false を返し、画面は入力を保つ'},
  open:{args:['Destination'],returns:'text?',note:'画面の外の操作・参照への移動。移らなかったときに知らせる文を返す'},
  inquire:{args:['Inquiry'],returns:'text?',note:'除外の問い合わせ。パターンは追加できない理由、パスは除外の判定の文を返す。判定の規則は画面の外が持つ'},
  detach:{args:['Detail[]'],note:'今の表示を表す条件を添えて、同じ画面を別に開くよう求める'},
  decideLeave:{args:['boolean'],note:'confirmLeave への答え。true なら入力を破棄して離れてよく、false ならとどまる。答えた時点では入力を消さない。移れなければ、入力・選択・検証の結果はそのまま残る'}
 },
 // 処理は、利用者の操作ごとに分ける。外への要求は execute・open・inquire だけを通す。
 methods:{
  chooseView:{args:['text'],run:({switchView}:Methods,id:string)=>{const next=views.find(x=>x.id===id);if(next)switchView(next.id)}},
  switchView:{args:['View'],run:({page,setPage,picked,setPicked,left,setLeft,setAnchor,setColumn,setResult,setOrigin,setOrigins,model,current,narrow,view,setDisplay}:Methods,next:View)=>{
   if(next===page)return
   const old=left.find(x=>x.view===next)
   setLeft([...left.filter(x=>x.view!==page),{view:page,picked,display:view}])
   setAnchor(undefined);setPage(next);setColumn(0);setResult('');setOrigin(undefined);setOrigins({})
   setPicked(old?.picked??firstPick(next,model.changes,current?.files??[]))
   setDisplay(narrow?'list':old?.display??'both')
  }},
  switchPane:{args:['Display'],note:'一覧と詳細の見せ方を変え、焦点を移す',run:({setDisplay,focusPane,afterUpdate}:Methods,to:Display)=>{setDisplay(to);afterUpdate(()=>focusPane(to))}},
  switchStep:{args:['number'],note:'狭い幅の履歴・変更・差分の段を変える。焦点は、前にいた場所、選択中の行、本文の順に戻す',run:({step,setColumn,setDisplay,focusStep,afterUpdate}:Methods,to:number)=>{
   if(to===step)return
   setColumn(to===0?0:1);setDisplay(to===2?'detail':'list');afterUpdate(()=>focusStep(to))
  }},
  chooseStep:{args:['text'],run:({switchStep}:Methods,id:string)=>switchStep(Number(id))},
  hideHistory:{args:['boolean'],run:({setHistoryHidden}:Methods,on:boolean)=>setHistoryHidden(on)},
  leaveFor:{args:['Destination'],run:({open,setResult}:Methods,target:Destination)=>{const text=open(target);if(text)setResult(text)}},
  search:{args:['TermPart','text'],run:({setTerms}:Methods,part:TermPart,value:string)=>setTerms(old=>({...old,[part]:value}))},
  chooseFile:{args:['Group','text','Press'],note:'修飾キーで、複数・範囲の選択にする',run:({index,changes,history,multi,setMulti,picked,setPicked,anchor,setAnchor,setOrigin,setOrigins,narrow,page,switchStep,switchPane}:Methods,group:Group,path:string,e:Press)=>{
   const paths=pathsOf({index,changes,history}[group].files),keep=e.ctrlKey||e.metaKey,
    from=e.shiftKey&&anchor?.group===group?paths.indexOf(anchor.path):-1,many=multi[group]||keep||from>=0
   if(many&&!multi[group])setMulti({...multi,[group]:true})
   if(from>=0)setPicked(rangeSelection(picked,group,paths,from,paths.indexOf(path),keep))
   else{setAnchor({group,path});setPicked(pick(picked,group,path,many))}
   if(!narrow||many)return
   if(page==='log'){setOrigins(old=>({...old,file:path}));switchStep(2)}
   else if(group!=='history'){setOrigin({from:'row',list:group,key:path});switchPane('detail')}
  }},
  selectMany:{args:['Group','boolean'],run:({multi,setMulti,group,setPicked,index,changes,history}:Methods,of:Group,on:boolean)=>{
   setMulti({...multi,[of]:on})
   if(!on&&group===of)setPicked({group:of,ids:{index,changes,history}[of].active.slice(0,1)})
  }},
  selectAll:{args:['Group','boolean'],run:({picked,setPicked,index,changes,history}:Methods,of:Group,on:boolean)=>setPicked(bulk(picked,of,pathsOf({index,changes,history}[of].files),on))},
  foldFiles:{args:['Group','boolean'],run:({setFolded}:Methods,of:Group,on:boolean)=>setFolded(old=>({...old,[of]:!on}))},
  dispatch:{args:['Command'],note:'操作を要求し、結果を示す。反映できなければ入力と選択を保つ',run:({execute,setResult,setDraft,setComposing,setPicked}:Methods,command:Command)=>{
   if(!execute(command)){setResult(failed);return}
   if(command.action==='refresh'){setResult(str('Workbench.SourceControl.Result.Refreshed'));return}
   if(command.action==='commit'){setDraft('');setComposing(false);setResult(str('Workbench.SourceControl.Result.Committed'))}
   else if('paths' in command)setResult(str('Workbench.SourceControl.Result.Processed',{count:command.paths.length}))
   setPicked({group:'changes',ids:[]})
  }},
  refresh({dispatch}:Methods){dispatch({action:'refresh'})},
  handleFiles:{args:['Group','FileAction'],note:'選んだファイルのステージ・解除・破棄。失う内容があれば確認する',run:({group,selectedFiles,model,dispatch,setLosing}:Methods,of:Group,action:FileAction)=>{
   if(group!==of||!selectedFiles.length)return
   const paths=pathsOf(selectedFiles),partial=pathsOf(model.changes.filter(f=>f.partial&&paths.includes(f.path)))
   if(action!=='discard'&&!partial.length)dispatch({action,paths})
   else setLosing({kind:action,paths,partial})
  }},
  openCommit:{args:['boolean'],run:({setComposing}:Methods,on:boolean)=>setComposing(on)},
  writeMessage:{args:['text'],run:({draft,setDraft,setBase,model}:Methods,value:string)=>{if(!draft)setBase(model.revision);setDraft(value)}},
  discardDraft({setLeaving}:Methods){setLeaving({kind:'draft'})},
  // 版は、下書きの対象か、再確認で示した対象のものを渡す。確定するまでに対象が変わっていれば、受けた側が拒める。
  requestCommit:{note:'対象が変わっていれば、再確認へ進む',run:({commit,model,draft,base,setChecked,dispatch}:Methods)=>{
   if(commit.moved)setChecked(model.revision);else dispatch({action:'commit',message:draft,revision:base})
  }},
  cancelRecheck({setChecked}:Methods){setChecked(undefined)},
  confirmRecheck({checked,stale,draft,setChecked,dispatch}:Methods){
   if(checked===undefined||stale)return
   setChecked(undefined);dispatch({action:'commit',message:draft,revision:checked})
  },
  chooseCommit:{args:['text'],run:({narrow,switchStep,setOrigins,model,commitId,setCommitId,setAnchor,picked,setPicked}:Methods,id:string)=>{
   if(narrow){setOrigins(old=>({...old,commit:id}));switchStep(1)}
   const next=model.history.find(c=>c.id===id)
   if(id===commitId||!next)return
   setCommitId(id);setAnchor(undefined)
   setPicked({group:'history',ids:picked.ids.filter((path:string)=>next.files.some(f=>f.path===path))})
  }},
  openDetail:{args:['boolean'],run:({setDetailOpen}:Methods,on:boolean)=>setDetailOpen(on)},
  compareSides:{args:['boolean'],run:({setSplit}:Methods,on:boolean)=>setSplit(on)},
  wrapLines:{args:['boolean'],run:({setWrap}:Methods,on:boolean)=>setWrap(on)},
  reportDiff:{args:['DiffViewer.DiffViewerSummary'],run:({setDiff}:Methods,now:DiffViewerSummary)=>setDiff(now)},
  reveal:{args:['text'],note:'差分のファイルを、一覧で示す',run:({group,index,changes,history,setFolded,view,narrow,setDisplay,focusRow,afterUpdate}:Methods,path:string)=>{
   setFolded(old=>({...old,[group]:false}))
   if(view==='detail')setDisplay(narrow?'list':'both')
   const at=pathsOf({index,changes,history}[group].files).indexOf(path)
   afterUpdate(()=>focusRow(group,at))
  }},
  chooseReview:{args:['text'],run:({reviewed,setReviewed,batch,narrow,openFrom}:Methods,path:string)=>{setReviewed(pick(reviewed,'review',path,batch));if(narrow&&!batch)openFrom('review',path)}},
  selectManyReviews:{args:['boolean'],run:({setBatch,reviewed,setReviewed,review}:Methods,on:boolean)=>{setBatch(on);if(!on)setReviewed({...reviewed,ids:review.active.slice(0,1)})}},
  selectAllReviews:{args:['boolean'],run:({reviewed,setReviewed,review}:Methods,on:boolean)=>setReviewed(bulk(reviewed,'review',pathsOf(review.files),on))},
  foldRules:{args:['RulePart'],run:({setClosed}:Methods,part:RulePart)=>setClosed(old=>({...old,[part]:!old[part]}))},
  foldAllRules:{args:['boolean'],run:({setClosed}:Methods,on:boolean)=>setClosed({ownRules:on,standardRules:on})},
  chooseRule:{args:['text'],run:({setRuleKey,narrow,openFrom}:Methods,key:string)=>{setRuleKey(key);if(narrow)openFrom('rules',key)}},
  deleteRule({rule,setLosing}:Methods){if(rule)setLosing({kind:'rule',raw:rule.raw})},
  startRule({setWriting,narrow,setOrigin,switchPane}:Methods){setWriting(true);if(narrow)setOrigin({from:'start'});switchPane(narrow?'detail':'both')},
  openRule:{args:['boolean'],run:({setWriting}:Methods,on:boolean)=>setWriting(on)},
  writeRule:{args:['text'],run:({setPattern,setRefusal,inquire}:Methods,pattern:string)=>{setPattern(pattern);setRefusal(undefined);if(pattern)setRefusal(inquire({about:'pattern',pattern}))}},
  addRule({adding,pattern,model,execute,setResult,setRuleKey,setPattern,setWriting,setJudged,setTerms,setClosed,narrow,setDisplay,afterUpdate,children}:Methods){
   if(!pattern||adding.error)return
   if(!execute({action:'exclude',pattern})){setResult(failed);return}
   setRuleKey('0:'+model.ignore.length);setPattern('');setWriting(false);setJudged('')
   setTerms(old=>({...old,ignore:''}));setClosed(old=>({...old,ownRules:false}))
   if(narrow)setDisplay('list')
   afterUpdate(()=>children.RuleList?.focus())
  },
  writePath:{args:['text'],run:({setPath,setJudged}:Methods,value:string)=>{setPath(value);setJudged('')}},
  judgePath({path,inquire,setJudged}:Methods){setJudged(inquire({about:'path',path})??'')},
  filterChildren:{args:['text'],run:({setChildState}:Methods,value:string)=>setChildState(value)},
  resetChildren({setTerms,setChildState}:Methods){setTerms(old=>({...old,subs:''}));setChildState('')},
  chooseChild:{args:['text'],run:({setChildName,setChoosing,setTag,narrow,openFrom}:Methods,name:string)=>{setChildName(name);setChoosing(false);setTag(undefined);if(narrow)openFrom('children',name)}},
  alignChild:{note:'子の版を、親の記録に合わせる',run:({child,execute,setResult}:Methods)=>{if(child&&!execute({action:'switch',name:child.name,version:child.record}))setResult(failed)}},
  openVersions:{args:['boolean'],run:({setChoosing}:Methods,on:boolean)=>setChoosing(on)},
  chooseVersion:{args:['text'],run:({setTag}:Methods,tag:string)=>setTag(tag)},
  switchChild({child,versions,execute,setResult,setChoosing,setTag}:Methods){
   const version=child?.versions.find(v=>v.tag===versions.tag)?.id
   if(!child||!version)return
   if(!execute({action:'switch',name:child.name,version})){setResult(failed);return}
   setChoosing(false);setTag(undefined);setResult(str('Workbench.SourceControl.Result.Switched'))
  },
  fetchChild:{note:'子の版を取得する。現在の版は変えない',run:({child,execute,setResult}:Methods)=>{
   if(child)setResult(execute({action:'fetch',name:child.name})?str('Workbench.SourceControl.Result.Fetched'):failed)
  }},
  // 置いた側が、この画面を離れる前に使う。離れる先は置いた側が持ち、画面は利用者の答えだけを返す。
  unsaved:{public:true,returns:'boolean',note:'未保存の入力があるか',run:({draft,pattern}:Methods)=>!!draft||!!pattern},
  confirmLeave:{public:true,note:'失う内容を示して利用者に確かめ、decideLeave で答える',run({draft,pattern,setLeaving}:Methods){setLeaving({kind:'leave',draft:!!draft,pattern:!!pattern})}},
  cancelLeaving({leaving,setLeaving,decideLeave}:Methods){setLeaving(undefined);if(leaving?.kind==='leave')decideLeave(false)},
  confirmLeaving:{note:'下書きの破棄はその場で消す。離れる確認では破棄への同意だけを返し、入力は消さない。移れたときに、画面が外れるか、作業領域が替わって消える',run({leaving,setLeaving,setDraft,decideLeave}:Methods){
   if(!leaving)return
   setLeaving(undefined)
   if(leaving.kind==='leave')decideLeave(true);else setDraft('')
  }},
  cancelLosing({setLosing}:Methods){setLosing(undefined)},
  confirmLosing({model,losing,setLosing,dispatch,execute,setRuleKey,setResult,setJudged}:Methods){
   if(!losing||model.status!=='ready')return
   setLosing(undefined)
   if(losing.kind!=='rule')dispatch({action:losing.kind,paths:losing.paths})
   else if(execute({action:'include',pattern:losing.raw})){setRuleKey(undefined);setJudged('')}
   else setResult(failed)
  },
  // 焦点。どこへ移すかだけを決め、置いた部品の公開の処理へ頼む。
  openFrom:{args:['RowList','text'],note:'狭い幅で、一覧の行から詳細を開く',run:({setOrigin,switchPane}:Methods,list:RowList,key:string)=>{setOrigin({from:'row',list,key});switchPane('detail')}},
  focusPane:{args:['Display'],note:'見せた側の操作へ移す。狭い幅で一覧へ戻るときは、詳細を開いた元の操作へ戻し、それがなくなっていれば切替の操作へ移す',run:({narrow,page,origin,focusOrigin,children}:Methods,to:Display)=>{
   if(narrow){
    if(to==='detail')children.NarrowBack?.focus()
    else if(!origin||!focusOrigin(origin))children.NarrowOpen?.focus()
   }else if(to==='detail')({tree:children.TreeWiden,review:children.ReviewWiden,log:children.LogWiden,subs:children.ChildWiden,ignore:children.RuleWiden})[page]?.focus()
   else children.DetailToggle?.focus()
  }},
  focusOrigin:{args:['Origin'],returns:'boolean',run:({index,changes,history,review,ownRules,standardRules,childRows,focusRow,children}:Methods,origin:Origin)=>{
   if(origin.from==='start'){children.StartRule?.focus();return !!children.StartRule}
   const {list,key}=origin,seen=[ownRules,standardRules].flatMap(g=>g.folded?[]:g.rules)
   return focusRow(list,list==='rules'?seen.findIndex(r=>r.key===key):list==='children'?childRows.findIndex(c=>c.name===key):pathsOf({index,changes,history,review}[list].files).indexOf(key))
  }},
  focusRow:{args:['RowList','number'],returns:'boolean',note:'一覧の、見えている行の順で移す。行がなければ、別の行へは移さずに false を返す',run:({children}:Methods,list:RowList,at:number)=>{
   if(at<0)return false
   const lists:Readonly<Record<RowList,{focus:(at?:number)=>boolean}|undefined>>={
    index:children.StagedList,changes:children.UnstagedList,history:children.CommittedList,review:children.ReviewList,rules:children.RuleList,children:children.ChildList
   }
   return lists[list]?.focus(at)??false
  }},
  focusStep:{args:['number'],note:'移った段の、前にいた行・選択中の行・本文の順に移す',run:({commits,history,origins,children}:Methods,to:number)=>{
   if(to===2){children.LogDiff?.focus();return}
   const list=to?children.CommittedList:children.CommitList,
    at=to?pathsOf(history.files).indexOf(origins.file??''):commits.findIndex(c=>c.id===origins.commit)
   if(at>=0&&list?.focus(at)||list?.focus())return
   if(to)children.CommitFilesPane?.focus();else children.Commits?.focus()
  }}
 },
 composition:{group:[
  {part:'Content',of:'MainContent.Base',props:{panel:{name:'View',value:bind('page')},heading:true,narrow:bind('narrow')},
   appearance:choose('narrow',{Body:{Container:{Scroll:'Vertical'}},PageHeader:{Header:{MinHeight:0,RowGap:0},NarrowHeader:{PaddingBlock:0},Views:{Placement:'Below'}}}),
   slots:{
     title:[text('Title','HeadingLarge',str('Workbench.Function.SourceControl'),{lines:'Keep'})],
     views:[{part:'Views',of:'Tabs.Primary',appearance:{List:choose('narrow',{Gap:0,RowGap:0,Justify:'Center',Columns:'Three'},{Wrap:false,Scroll:'Horizontal'})},
      props:{label:str('Workbench.SourceControl.View.Label'),options:views,value:bind('page'),onChange:event('chooseView'),panel:'View'}}],
     actions:[
      button('HistoryToggle','Secondary',choose('historyHidden',str('Workbench.SourceControl.History.Show'),str('Workbench.SourceControl.History.Hide')),event('hideHistory',not('historyHidden')),{when:all('log','ready',not('narrow'),not('detail'))}),
      iconButton('Refresh','refresh',str('Standard.Action.Refresh'),event('refresh')),
      {group:[
       {...frame('DetailSpace',{WidthMode:'Fixed',Width:'Semantic.Base.Interactive.Control.Height'},[]),when:bind('detail'),note:'操作を隠しても、ほかの操作の位置を動かさない'},
       iconButton('DetailToggle',choose(equals('view','both'),'close-detail','open-detail'),choose(equals('view','both'),str('Workbench.SourceControl.View.CloseDetail'),str('Workbench.SourceControl.View.OpenDetail')),
        event('switchPane',choose(equals('view','both'),'list','both')),{when:not('detail')})
      ],when:all('ready',not('narrow'))},
      iconButton('Detach','detach',str('Standard.Action.OpenInNewTab'),event('detach',[{key:'state',value:bind('page')}]),{when:not('narrow')})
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
       text('Head','BodySmall',str('Workbench.SourceControl.Status.Head',{head:bind('model.source.head'),tracking:choose(present('model.source.tracking'),bind('model.source.tracking'),str('Standard.State.Unset'))}),{tone:'Muted'})
      ],when:all('shown',present('model.source'),on('tree','log','subs'))},
      frame('Result',{WidthMode:'Fill'},[words(bind('result'))],{role:'Status'}),
      button('ToTree','Secondary',str('Workbench.SourceControl.Status.ToTree'),event('switchView','tree'),{when:all('ready',on('review'))}),
      {...frame('GitActions',choose('narrow',tight,row),[git('Fetch','fetch',str('Workbench.SourceControl.Operation.Fetch')),git('Pull','pull',str('Workbench.SourceControl.Operation.Pull')),git('Push','push',str('Workbench.SourceControl.Operation.Push')),git('Merge','merge',str('Workbench.SourceControl.Operation.Merge'))]),when:all('shown',on('tree','log','subs'))},
      button('StartRule','Primary',concat('＋ ',str('Workbench.SourceControl.Ignore.Start')),event('startRule'),{when:all('shown',on('ignore'))}),
      {part:'Steps',of:'Tabs.Primary',when:all('log','ready','narrow'),props:{label:str('Workbench.SourceControl.History.Steps'),value:bind('stepName'),
       options:[{id:'0',label:str('Workbench.SourceControl.History.StepCommits'),panel:'History'},{id:'1',label:str('Workbench.SourceControl.History.StepFiles'),panel:'HistoryFiles'},{id:'2',label:str('Workbench.SourceControl.History.StepDiff'),panel:'HistoryDiff'}],onChange:event('chooseStep')}}
     ]),
     {...frame('NarrowPanes',tight,[
      toggle('NarrowList',str('Workbench.SourceControl.View.List'),true,event('switchPane','list'),not('detail')),
      button('NarrowBack','Secondary',str('Workbench.SourceControl.View.ToList'),event('switchPane','list'),{when:bind('detail')}),
      button('NarrowOpen','Secondary',str('Workbench.SourceControl.View.Detail'),event('switchPane','detail'),{when:not('detail')})
     ]),when:all('shown','narrow',not('log'))}
    ]),
    state('Unready',byStatus('Loading','Failure','Denied'),unread,
     {description:byStatus(undefined,str('Workbench.SourceControl.Status.FailureAdvice'),str('Workbench.SourceControl.Status.DeniedAdvice')),when:not('ready')}),
    state('MainSpace',choose(on('review'),'Unselected','Empty'),choose(on('review'),str('Workbench.SourceControl.Status.NoReview'),choose(present('model.reason'),bind('model.reason'),str('Workbench.SourceControl.Status.NoContents'))),{when:all('ready','main')}),
    split('Tree',all('shown',on('tree')),...tree),
    split('Review',all('shown',on('review'),present('model.base')),...review),
    state('NoBase','Failure',str('Workbench.SourceControl.Status.NoBase'),{when:all('shown',on('review'),not(present('model.base')))}),
    {...log,when:all('shown','log')},
    split('Subs',all('shown',on('subs')),...subs),
    split('Ignore',all('shown',on('ignore')),...ignore)
   ]
  }},
  confirm('LeaveDialog','leaveText','cancelLeaving','confirmLeaving'),
  confirm('LoseDialog','loseText','cancelLosing','confirmLosing'),
  {part:'RecheckDialog',of:'Dialog.Primary',when:bind('rechecking'),props:{title:str('Workbench.SourceControl.Message.Moved'),cancel:event('cancelRecheck')},children:[
   sentence('RecheckText',words(choose('stale',str('Workbench.SourceControl.Message.MovedAgain'),str('Workbench.SourceControl.Message.CommitTargets',{paths:bind('stagedPaths')})))),
   frame('RecheckActions',row,[
    button('RecheckCancel','Secondary',str('Standard.Action.Cancel'),event('cancelRecheck')),
    button('RecheckRun','Primary',str('Workbench.SourceControl.Commit.ConfirmRun'),event('confirmRecheck'),{props:{disabled:any('stale',not('commit.ready'))}})
   ])
  ]}
 ]}
} satisfies ScreenDefinition
