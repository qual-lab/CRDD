import {useState,useRef,useEffect,type ReactNode} from 'react'
import {validate,judge} from './exclude.ts'
import {Icon,Text,PageHeader,MainContent,ExpansionControl,Select,TextField,TextArea,Dialog,Button,IconButton,ListMultiSelection,Identifier,ListItem,List,ChangedFileItem,CommitHistoryItem,StateView,Container,AccordionItem,FilterBar,SplitPane,ThreePane,Splitter,rangeSelection,DiffViewer,type DiffViewerHandle,type DiffViewerStatus,Tabs,TextCount,useSplitPane,choose,scope,bulk,type Selection,type Display} from '@design'
import {useUnsavedChanges,useDestructiveAction} from './confirm.tsx'
import {kinds,type DeskProps,type Child,type Page,type Command} from './model.ts'
import './desk.css'
import {useWorkbench,useLeaveGuard} from '../UI-000021/workbench.tsx'
type Group='index'|'changes'|'history'

// 作業の面（旧 Panel の flat）。見出し・下部は固定し、本文だけをスクロールする。一覧の面は本文の余白を持たない。
const pane=(label:string,text=false)=>({variant:'Panel' as const,label,direction:'Vertical' as const,align:text?'Start' as const:'Stretch' as const,scroll:'Vertical' as const,
 ...(text?{padding:{block:'None' as const},gap:'None' as const}:{padding:'None' as const,gap:'None' as const})})
const initial=():Selection=>({group:'changes',ids:[]})
const matches=(word:string,query:string)=>word.toLowerCase().includes(query.toLowerCase())
/** ソース管理の本文。UI-000021 の共通枠（CrddWorkbench）の中で使い、共通の状態（狭い幅・作業領域・別タブ）は useWorkbench で読む。 */
export function Desk({model:m,execute,initialView='tree'}:DeskProps){
 const {narrow:phone,workspace,detach,notice}=useWorkbench(),space=workspace.id
 const [page,go]=useState<Page>(initialView),log=page==='log'
 const memory=useRef<Partial<Record<Page,{pick:Selection;scroll:number[];display:Display}>>>({})
 const [ratios,width]=useState<Partial<Record<Page,number>>>({})
 const [commit,pick]=useState(m.history[0]?.id)
 const [filter,find]=useState(''),[query,search]=useState(''),[within,narrow]=useState('')
 const [picked,set]=useState<Selection>(()=>initialView==='log'?{group:'history',ids:m.history[0]?.files.slice(0,3).map(f=>f.path)??[]}:({group:"changes",ids:m.changes.slice(0,1).map(f=>f.path)})),[multi,toggle]=useState({index:false,changes:false,history:true})
 const [draft,edit]=useState(''),[base,stamp]=useState(m.revision)

 const {dialog,ask:confirm}=useUnsavedChanges()
 const [review,reviewCommit]=useState<number>()
 const destructive=useDestructiveAction(m.status==='ready')
 const [compose,write]=useState(false),[folded,collapse]=useState({index:false,changes:false,history:false})
 const [height,setHeight]=useState(50)
 const anchor=useRef<{group:Group;path:string}|null>(null)
 const root=useRef<HTMLDivElement>(null),buckets=useRef<HTMLDivElement>(null)
 const adjust=(v:number)=>setHeight(Math.max(25,Math.min(75,Math.round(v))))
 const [result,notify]=useState('')
 const origin=useRef<HTMLElement|null>(null)
 const mobileOpen=useRef<HTMLButtonElement>(null)
 const openRef=useRef<HTMLButtonElement>(null),fullRef=useRef<HTMLButtonElement>(null),backRef=useRef<HTMLButtonElement>(null)
 const {detail,view,show}=useSplitPane(phone)
 // 共通枠の幅の判定が変わったら領域の見せ方だけを戻す（選択・入力は保つ）。作業領域の変更が成立したら、その対象の表示を両方の領域から始める。初回の表示では何もしない。
 // 共通枠の操作の結果も、この画面の操作の結果と同じ状態行に新しい順で示す。
 useEffect(()=>{if(notice.n)notify(notice.text)},[notice])
 const seen=useRef({phone,space})
 useEffect(()=>{
  if(seen.current.phone===phone&&seen.current.space===space)return
  seen.current={phone,space};show('both')
 },[phone,space])
 function switchPane(v:Display){
  if(phone&&v==='detail'&&document.activeElement!==mobileOpen.current)origin.current=document.activeElement as HTMLElement
  show(v)
  requestAnimationFrame(()=> (phone?(v==='detail'?backRef.current:(origin.current?.isConnected?origin.current:mobileOpen.current)):v==='detail'?fullRef.current:openRef.current)?.focus({preventScroll:true}))
 }
 const splitProps={display:view,ratio:ratios[page]??50,resize:(value:number)=>width({...ratios,[page]:value})}
 function switchView(v:Page){
  if(v===page)return
  const panes=()=>Array.from(root.current?.querySelectorAll('.container-content[data-scroll=Vertical]')??[])
  memory.current[page]={pick:picked,display:view,scroll:panes().map(e=>e.scrollTop)}
  const prev=memory.current[v]
  anchor.current=null;go(v);move(0)
  set(prev?.pick??(v==='log'?{group:'history',ids:files.slice(0,3).map(f=>f.path)}:{group:'changes',ids:m.changes.slice(0,1).map(x=>x.path)}))
  show(phone?'list':prev?.display??'both');notify('')
  requestAnimationFrame(()=>panes().forEach((e,i)=>e.scrollTop=prev?.scroll[i]??0))
 }
 const commits=m.history.filter(c=>matches(c.id+c.title+c.author,filter))
 const current=commits.find(c=>c.id===commit)
 const files=current?.files??[]
 const visible=(g:Group)=>(g==='history'?files:m[g]).filter(x=>matches(x.path,g==='history'?within:query))
 const group=picked.group as Group
 const selected=visible(group).filter(x=>picked.ids.includes(x.path))
 function dispatch(event:Command){
  if(!execute(event)){notify('反映できませんでした。入力を保持しています。');return}
  if(event.action==='refresh'){notify('表示を更新しました');return}
  if(event.action==='commit'){edit('');write(false);notify('コミットしました')}
  else notify(event.paths.length+' 件を処理しました')
  set(initial())
 }
 function handle(g:Group,action:'stage'|'unstage'|'discard'){
  if(group!==g||!selected.length)return
  const paths=selected.map(f=>f.path)
  const run=()=>dispatch({action,paths})
  const partial=m.changes.filter(f=>f.partial&&paths.includes(f.path)).map(f=>f.path)
  if(action==='discard'||partial.length){
    const discard=action==='discard'
    const undo=action==='unstage'
    destructive.ask({title:discard?'変更を破棄しますか？':undo?'ステージを解除しますか？':'ステージ済みの内容を置き換えますか？',
      loss:paths.length+'件：'+paths.join('、')+'。'+(discard?'未ステージの変更と未追跡ファイルを失います。ステージ済みの内容は残ります。':partial.join('、')+' のステージだけの編集は失われます。作業中の内容は残ります。'),
      action:discard?'変更を破棄':undo?'ステージ解除':'置き換える',run})
  }else run()
 }
 function list(g:Group,title:string){
  const items=visible(g),ids=items.map(x=>x.path),{active,hidden}=scope(picked,g,ids)
  const off=!active.length
  const body=<div className="bucket" data-group={g}>
   {items.length!==(g==='history'?files:m[g]).length&&<small className="bucket-hidden">表示 {items.length} / {(g==='history'?files:m[g]).length} 件　非表示の選択 {hidden} 件（操作対象外）</small>}
   <List label={title} empty={<StateView kind={g==='history'&&!current?'Unselected':items.length!==(g==='history'?files:m[g]).length?'NoResults':'Empty'} message={g==='history'&&!current?'コミットを選択してください。':items.length!==(g==='history'?files:m[g]).length?'条件に一致する変更はありません。':'表示する変更はありません。'}/>}>
   {items.map(f=><ChangedFileItem key={f.path} kind={kinds[f.kind]} path={f.path} selected={active.includes(f.path)} select={e=>{
    const range=e.shiftKey&&anchor.current?.group===g?ids.indexOf(anchor.current.path):-1
    const multiKey=multi[g]||e.ctrlKey||e.metaKey||range>=0
    if(multiKey&&!multi[g])toggle({...multi,[g]:true})
    if(range>=0){
     const end=ids.indexOf(f.path)
     set(rangeSelection(picked,g,ids,range,end,e.ctrlKey||e.metaKey))
    }else{
     anchor.current={group:g,path:f.path}
     set(choose(picked,g,f.path,multiKey))
    }
    if(phone&&!multiKey){if(log)logPane(2);else switchPane('detail')}
   }}/>)}</List></div>
  const actions=<>
   <ListMultiSelection count={items.length} selected={active.length} on={multi[g]} change={on=>{
    toggle({...multi,[g]:on})
    if(!on&&group===g)set({group:g,ids:active.slice(0,1)})
   }} apply={all=>set(bulk(picked,g,ids,all))}/>
   {g==='changes'&&<Button variant="danger" disabled={off} onClick={()=>handle(g,'discard')}>変更を破棄</Button>}
   {g!=='history'&&<Button variant="primary" disabled={off} onClick={()=>handle(g,g==='changes'?'stage':'unstage')}>{g==='changes'?'＋ ステージ':'− ステージ解除'}</Button>}</>
  // ステージ済み・未ステージは同じ面の中の Accordion Item として独立に開閉する。コミットの変更ファイルは単独の面。
  if(g!=='history')return <AccordionItem key={g} title={<Text variant="BodyMedium" weight="Bold">{title}</Text>} count={<TextCount shown={active.length} total={items.length} selected/>}
   actions={actions} open={!folded[g]} change={v=>collapse({...folded,[g]:!v})} scroll="Vertical">{body}</AccordionItem>
  return <Container key={g} {...pane(title)} header={<>
   <FilterBar query={within} set={narrow} label="このコミットのファイル名・パス" shown={items.length} total={files.length}/>
   <div className="tools group"><strong><Text variant="BodyMedium" weight="Bold">{title}</Text></strong><TextCount shown={active.length} total={items.length} selected/>
   <span className="grow"/>{actions}</div></>}>{body}</Container>
 }
 const widths=useRef<[number,number,number[]]|null>(null)
 const logOrigin=useRef<(HTMLElement|null)[]>([])
 function logPane(to:number){
  const from=detail?2:step
  if(to===from)return
  if(from!==2){
   const active=document.activeElement
   if(active instanceof HTMLElement&&active.closest('.three'))logOrigin.current[from]=active
  }
  move(to===0?0:1)
  show(to===2?'detail':'list')
  requestAnimationFrame(()=>{
   const panel=root.current?.querySelector<HTMLElement>('.three>div:not([hidden])')
   const previous=logOrigin.current[to]
   const focus=previous&&panel?.contains(previous)?previous:panel?.querySelector<HTMLElement>('.list-item[aria-pressed=true]')??panel?.querySelector<HTMLElement>('.list-item,.container-content[tabindex]')
   focus?.focus({preventScroll:true})
   focus?.scrollIntoView({block:'nearest'})
  })
 }
 const [hideFirst,hide]=useState(false),[step,move]=useState(0)
 const historyPanel=
  <Container {...pane('コミット')} header={<><strong>コミット</strong><FilterBar label="件名・ID・作成者" query={filter} set={find} shown={commits.length} total={m.history.length}/></>}>
    <List label="コミット" empty={<StateView kind={m.history.length?'NoResults':'Empty'} message={m.history.length?'条件に一致するコミットはありません。':'コミットがありません。'}/>}>
    {commits.map(c=><CommitHistoryItem key={c.id} title={c.title} author={c.author??''} when={c.when??''} id={c.id} selected={c.id===commit} select={()=>{if(phone)logPane(1);if(c.id!==commit){pick(c.id);anchor.current=null;set({group:'history',ids:picked.ids.filter(path=>c.files.some(file=>file.path===path))})}}}/>)}</List>
  </Container>
 // 上下の比率・開閉は画面が持つ。片方を閉じたらもう片方が残りの高さを使う。
 const rows=folded.index&&folded.changes?'auto 0 auto':folded.index?'auto 0 minmax(0,1fr)':folded.changes?'minmax(0,1fr) 0 auto':'minmax(0,'+height+'fr) auto minmax(0,'+(100-height)+'fr)'
 const tree=<Container variant="Panel" label="作業ツリーの変更" padding="None" gap="None" direction="Vertical" align="Stretch"
  header={<FilterBar label="ステージ済み・未ステージのファイル名・パス" query={query} set={search} shown={visible('changes').length+visible('index').length} total={m.changes.length+m.index.length}/>}>
  <div className="buckets" ref={buckets} style={{gridTemplateRows:rows}}>
  {list('index','ステージ済みの変更')}
  <Splitter orientation="Horizontal" label="ステージ済みの高さ" value={height} min={25} max={75} change={adjust} length={()=>{const el=buckets.current;return el?el.clientHeight-(el.querySelector<HTMLElement>(':scope>[role=separator]')?.offsetHeight??0):0}} hidden={folded.index||folded.changes}/>
  {list('changes','未ステージの変更')}
  </div>
 </Container>
 const save=()=>dispatch({action:'commit',revision:m.revision,message:draft})
 const footer=!log&&<>
  <small><Text variant="BodySmall">ステージ済み {m.index.length} ファイル　<span className="increase">+{m.index.reduce((n,f)=>n+f.lines.filter(l=>l[1]!==null).length,0)}</span>　<span className="decrease">−{m.index.reduce((n,f)=>n+f.lines.filter(l=>l[0]!==null).length,0)}</span></Text></small>
  <span className="grow"/>
  {base!==m.revision&&draft&&compose&&<small>ステージ内容が変わりました</small>}
  <Button variant="primary" aria-expanded={compose} disabled={!compose&&!m.index.length&&!draft} onClick={()=>write(!compose)}>{compose?'入力を閉じる':draft?'コミット（下書き）':'コミット'} <span aria-hidden="true">{compose?'⌄':'⌃'}</span></Button>
  {compose&&<><TextArea label="コミットメッセージ" placeholder="コミットメッセージ" value={draft} set={value=>{if(!draft)stamp(m.revision);edit(value)}}/>

  {draft&&<Button variant="danger" onClick={()=>confirm({title:'下書きを破棄しますか？',loss:'コミットメッセージだけを消します。ファイルは残ります。',action:'破棄',run:()=>edit('')})}>下書きを破棄</Button>}
  <span className="grow"/><Button variant="primary" disabled={!m.index.length||!draft.trim()} onClick={()=>base!==m.revision?
    reviewCommit(m.revision):save()}>{base!==m.revision?'対象を再確認':'コミットする'}</Button></>}</>
 const [info,expandInfo]=useState(true)
 const [split,setSplit]=useState(false),[wrap,setWrap]=useState(false),diffControl=useRef<DiffViewerHandle>(null)
 const [diffState,reportDiff]=useState<DiffViewerStatus>({files:0,open:0,canExpand:false,canCollapse:false,previousFile:false,nextFile:false,previousChange:false,nextChange:false})
 const historyContext=log&&current&&<div className="commit-info"><AccordionItem appearance={{paddingInline:'None'}} title="コミット詳細" supplement={current.id+'　'+(current.author??'')+'　'+(current.when??'')} open={info} change={expandInfo}>
  <div className="tools"><strong>{current.title}</strong><span className="grow"/><Identifier value={current.id} variant="Copyable"/></div>
  {current.body&&<p>{current.body}</p>}
  <div className="tools">{current.reference&&<Button onClick={()=>navigate(current.reference!)}>{current.reference}</Button>}
  <span className="grow"/>変更全体 {files.length} ファイル
  <span className="increase">+{files.reduce((n,f)=>n+f.lines.filter(pair=>pair[1]!==null).length,0)}</span>
  <span className="decrease">−{files.reduce((n,f)=>n+f.lines.filter(pair=>pair[0]!==null).length,0)}</span></div>
 </AccordionItem></div>
 // 差分の操作帯は Diff Viewer の外に置く：左右比較・折り返し、ファイルの全開閉（Expansion Control）、前後のファイル・前後の変更。可否は Diff Viewer の状態の通知から決める。
 const band=(title:string,end:ReactNode)=><Container direction="Vertical" width="Fill" align="Stretch" gap="L2">
  <Container width="Fill" justify="SpaceBetween" align="Center" gap="L4" wrap><strong>{title}</strong>
   <Container gap="L4" align="Center" wrap><Button behavior="Toggle" on={split} change={setSplit}>左右比較</Button><Button behavior="Toggle" on={wrap} change={setWrap}>折り返し</Button>{end}</Container></Container>
  <Container width="Fill" justify="SpaceBetween" align="Center" gap="L4" wrap><Text variant="BodySmall">選択 {diffState.files} ファイル</Text>
   <Container gap="L2" align="Center" wrap><ExpansionControl label="変更ファイルの開閉" expand={()=>diffControl.current?.expandAll()} collapse={()=>diffControl.current?.collapseAll()} canExpand={diffState.canExpand} canCollapse={diffState.canCollapse}/>
    <IconButton label="前のファイル" disabled={!diffState.previousFile} onClick={()=>diffControl.current?.move('file',-1)}><Icon variant="Small" icon="previous-file"/></IconButton>
    <IconButton label="次のファイル" disabled={!diffState.nextFile} onClick={()=>diffControl.current?.move('file',1)}><Icon variant="Small" icon="next-file"/></IconButton>
    <IconButton label="前の変更" disabled={!diffState.previousChange} onClick={()=>diffControl.current?.move('change',-1)}><Icon variant="Small" icon="previous-change"/></IconButton>
    <IconButton label="次の変更" disabled={!diffState.nextChange} onClick={()=>diffControl.current?.move('change',1)}><Icon variant="Small" icon="next-change"/></IconButton></Container></Container>
 </Container>
 const diff= <DiffViewer variant={split?'Split':'Primary'} wrap={wrap} control={diffControl} status={reportDiff} reveal={path=>{
  collapse({...folded,[group]:false})
  if(view==='detail')show(phone?'list':'both')
  requestAnimationFrame(()=>{
   const pane=root.current?.querySelector(`.bucket[data-group="${group}"]`)
   const item=pane?.querySelectorAll<HTMLButtonElement>('.list-item')[visible(group).findIndex(f=>f.path===path)]
   item?.focus({preventScroll:true});item?.scrollIntoView({block:'nearest'})
  })
 }} group={group} key={log?commit:'tree'} files={selected} footer={footer}
 header={<Container direction="Vertical" width="Fill" align="Stretch" gap="None">{historyContext}{band(log?(current?.parent?current.parent+' → '+current.id:'変更内容'):group==='index'?'HEAD → ステージ':'ステージ → 作業ツリー',
  !phone&&<IconButton ref={fullRef} label={detail?'分割に戻す':'詳細を全幅で表示'} onClick={()=>switchPane(detail?'both':'detail')}><Icon variant="Small" icon={detail?'split':'maximize'}/></IconButton>)}</Container>}/>
 const [patterns,replace]=useState(m.ignore),[pattern,type]=useState(''),[add,setAdd]=useState(false),[path,enter]=useState(''),[tested,test]=useState('')
 const [term,lookup]=useState({ignore:'',subs:'',review:''}),[collapsed,fold]=useState([false,false])
 const addError=validate(pattern)||(patterns.includes(pattern)?'利用者設定に同じパターンがあります。':'')
 function appendRule(){
  if(addError)return
  replace([...patterns,pattern]);selectRule('0:'+patterns.length);type('');setAdd(false)
  lookup({...term,ignore:''});fold([false,!!collapsed[1]])
  if(phone)show('list')
  requestAnimationFrame(()=>{
   const row=root.current?.querySelector<HTMLElement>('.container-content[aria-label="除外パターンの内容"] .list-item[aria-pressed=true]')
   row?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'})
  })
 }
 const rules=[patterns,m.standard].flatMap((list,i)=>list.map((raw,n)=>({key:i+':'+n,source:i?'CRDD標準':'利用者設定',raw,line:(i?patterns.length+6:2)+n,locked:!!i})))
 const [rid,selectRule]=useState(rules[0]?.key),rule=rules.find(x=>x.key===rid)
 const [children,change]=useState(m.subs),[child,chooseChild]=useState(m.subs[0]?.name),sub=children.find(x=>x.name===child)
 const [tags,setTags]=useState(false),[tag,selectTag]=useState('v2.4.0')
 const versions:Record<string,string>={'v2.5.0-beta.1':'f32a1b0','v2.4.1':'b7f9ae2','v2.4.0':'73d91b4','v2.3.1':'c42a91e','v2.3.0':'a71bc83'}
 function patch(next:Partial<Child>){change(children.map(c=>c===sub?{...c,...next}:c))}
 const [extra,selectExtra]=useState<Selection>({group:'review',ids:m.review.slice(0,1).map(f=>f.path)}),[batch,mode]=useState(false)
 const changes=m.review.filter(x=>matches(x.path,term.review)),ids=changes.map(x=>x.path)
 const chosen=scope(extra,'review',ids)
 const part=page==='ignore'?'ignore':page==='subs'?'subs':'review'
 const filtered=rules.filter(x=>matches(x.raw,term.ignore))
 const [subState,filterSub]=useState("")
 const state=(c:Child)=>c.missing?"取得が必要":!c.head?"未展開":c.head!==c.record?"版違い":"展開済み"
 const modules=children.filter(x=>matches(x.path,term.subs)&&(!subState||state(x)===subState))
 const findIn=(label:string,shown:number,total:number,reset?:()=>void)=><FilterBar label={label} query={term[part]} set={v=>lookup({...term,[part]:v})} shown={shown} total={total} reset={reset}/>
 const selectedRule=(x:string)=>{selectRule(x);if(phone)switchPane('detail')}
 const controls=!phone&&<IconButton ref={fullRef} label={detail?'分割に戻す':'詳細を全幅で表示'} onClick={()=>switchPane(detail?'both':'detail')}><Icon variant="Small" icon={detail?'split':'maximize'}/></IconButton>
 const ignoreView=<SplitPane {...splitProps}>
 <Container {...pane('除外パターン')} header={<>{findIn('パターンを検索',filtered.length,rules.length)}<div className="tools">
 <ExpansionControl label="除外パターンの開閉" expand={()=>fold([false,false])} collapse={()=>fold([true,true])} canExpand={collapsed.some(Boolean)} canCollapse={collapsed.some(v=>!v)}/></div></>}>
 <List label="除外パターン" variant="Section" sections={['利用者設定','CRDD標準'].map((label,i)=>{
 const list=filtered.filter(r=>r.locked===!!i),total=rules.filter(r=>r.locked===!!i).length
 return {id:String(i),name:label,count:{shown:list.length,total},collapsed:!!collapsed[i],toggle:()=>fold(collapsed.map((v,j)=>i===j?!v:v)),
  extra:i?<><Icon variant="XSmall" icon="lock"/><Text variant="BodySmall">読み取り専用</Text></>:undefined,
  empty:<StateView kind={total?'NoResults':'Empty'} message={total?'一致する設定はありません。':'利用者設定はありません。'}/>,
  children:list.map(r=><ListItem key={r.key} variant="Compact" title={<Text variant="MonoSmall">{r.raw}</Text>} selected={r.key===rid} select={()=>selectedRule(r.key)}/>)}})}/></Container>
 <Container {...pane('パターンの詳細',true)} header={<div className="tools"><strong>{rule?.source}</strong><span className="grow"/>
 {rule&&!rule.locked?<Button variant="danger" onClick={()=>destructive.ask({title:'パターンを削除しますか？',loss:rule.raw+' のみを利用者設定から削除します。ファイルは残ります。',action:'削除',run:()=>{replace(patterns.filter((_,i)=>'0:'+i!==rule.key));selectRule(undefined)}})}>削除</Button>:rule?'🔒 読み取り専用':null}{controls}</div>}
 footer={<><TextField label="パスの除外判定" placeholder="リポジトリ相対パス" value={path} set={x=>{enter(x);test('')}}/><Button disabled={!path} onClick={()=>test(path)}>判定</Button>{tested&&<p role="status">{judge(tested,rules)}</p>}</>}>
 <div className="pane-text">{add&&<section><TextField label="利用者設定に追加" value={pattern} set={type}/>
 {pattern&&<p role="alert">{addError}</p>}<Button onClick={()=>setAdd(false)}>閉じる</Button>
 <Button variant="primary" disabled={!!addError} onClick={appendRule}>追加</Button></section>}
 {rule?<p><code>{rule.raw}</code>　{rule.line} 行目<br/>{rule.raw.startsWith('!')?'再包含':'除外'} · {rule.raw.endsWith('/')?'フォルダ':'パターンに一致する項目'}</p>:!add&&'パターンを選択してください。'}</div></Container></SplitPane>
 const subView=<SplitPane {...splitProps}>
 <Container {...pane('サブモジュール')} header={<>{findIn('名前・パス検索',modules.length,children.length,term[part]||subState?()=>{lookup({...term,[part]:''});filterSub('')}:undefined)}
 <Select variant="Compact" label="状態" value={subState} set={filterSub} options={{'':'すべて',...Object.fromEntries([...new Set(children.map(state))].map(x=>[x,x]))}}/></>}>
 <List label="サブモジュール" empty={<StateView kind={children.length?'NoResults':'Empty'} message={children.length?'条件に一致するサブモジュールはありません。':'サブモジュールはありません。'}/>}>{modules.map(c=><ListItem key={c.name} title={c.name} supporting={c.path} trailing={<Text variant="BodySmall">{state(c)}　{c.head||'—'}</Text>} selected={c===sub} select={()=>{chooseChild(c.name);setTags(false);if(phone)switchPane('detail')}}/>)}</List></Container>
 <Container {...pane('参照しているコミット',true)} header={<div className="tools"><strong>{sub?.name}</strong><span className="grow"/>{controls}</div>}>
 <div className="pane-text">{sub?<><p>{sub.path} · {state(sub)}</p><h3>参照しているコミット</h3><p>親に記録した版　{sub.record}<br/>子の現在の版　{sub.head||'未展開'}<br/>子の変更　{sub.dirty?'未コミットあり':'なし'}</p>
 <div className="tools"><Button variant="primary" disabled={sub.dirty||sub.missing||sub.record===sub.head} onClick={()=>patch({head:sub.record})}>親の記録に合わせる</Button>
 <Button disabled={sub.dirty} onClick={()=>setTags(!tags)}>版を切り替え</Button>
 <Button onClick={()=>{patch({missing:false});notify('子の版を取得しました。現在の版は変更していません。')}}>子の版を取得</Button></div>
 {tags&&<><Select label="タグ" value={tag} set={selectTag} options={Object.fromEntries(Object.keys(versions).map(x=>[x,x]))}/>
 <Button variant="primary" disabled={sub.dirty||sub.missing} onClick={()=>{patch({head:versions[tag]!});setTags(false);notify('親の変更を確認してください。自動ステージなし。')}}>切り替える</Button></>}
 {sub.dirty&&'子の未コミット変更を整理してください。'}</>:'子を選択してください'}</div></Container></SplitPane>
 const reviewView=<SplitPane {...splitProps}>
 <Container {...pane('変更ファイル')} header={<>{findIn('ファイル名・パス',ids.length,m.review.length)}<div className="tools group"><strong>変更ファイル</strong><TextCount selected shown={chosen.active.length} total={ids.length}/><span className="grow"/><ListMultiSelection count={ids.length} selected={chosen.active.length} on={batch} change={v=>{mode(v);if(!v)selectExtra({...extra,ids:chosen.active.slice(0,1)})}} apply={all=>selectExtra(bulk(extra,'review',ids,all))}/>{!!chosen.hidden&&'非表示の選択 '+chosen.hidden+' 件'}</div></>}>
 <List label="変更ファイル" empty={<StateView kind={m.review.length?'NoResults':'Empty'} message={m.review.length?'条件に一致する変更はありません。':'変更はありません。'}/>}>{changes.map(f=><ChangedFileItem key={f.path} kind={kinds[f.kind]} path={f.path} trailing={<><span className="increase">+{f.lines.filter(l=>l[1]).length}</span> <span className="decrease">−{f.lines.filter(l=>l[0]).length}</span></>} selected={chosen.active.includes(f.path)} select={()=>{selectExtra(choose(extra,'review',f.path,batch));if(phone&&!batch)switchPane('detail')}}/>)}</List></Container>
 <DiffViewer group="review" variant={split?'Split':'Primary'} wrap={wrap} control={diffControl} status={reportDiff} files={changes.filter(f=>chosen.active.includes(f.path))} header={band('変更内容',controls)}/></SplitPane>
 const ready=m.status==='ready'
 // 未保存の判定はこの画面が持ち、共通枠の作業領域の変更・機能の遷移・離脱の保護と連携する。取り消せば対象・入力・選択を保つ。
 useLeaveGuard(!!draft||!!pattern,proceed=>confirm({title:'入力中の内容を破棄しますか？',loss:[draft&&'コミットメッセージの下書き',pattern&&'追加中の除外パターン'].filter(Boolean).join('と')+'を消して移ります。',action:'破棄して移る',run:()=>{edit('');type('');proceed()}}))
 const navigate=(id:string)=>notify(id+' · ソース管理の見本では参照のみ')
 return <div className="desk" ref={root}>
 <MainContent panel={{id:'desk-view',value:page}} header={<PageHeader title={<h1><Text variant="HeadingLarge">ソース管理</Text></h1>}
  views={<Tabs label="表示" options={{tree:'作業ツリー',review:'変更レビュー',log:'コミット履歴',subs:'サブモジュール',ignore:'除外パターン'}} value={page} set={switchView} panel="desk-view"/>}
  actions={<>
 {log&&ready&&!phone&&!detail&&<Button onClick={()=>hide(!hideFirst)}>{hideFirst?'履歴を表示':'履歴を閉じる'}</Button>}
 <IconButton label="更新" onClick={()=>dispatch({action:'refresh'})}><Icon variant="Small" icon="refresh"/></IconButton>
 {ready&&!phone&&(detail?<span className="slot"/>:<IconButton ref={openRef} label={view==='both'?'詳細を閉じる':'詳細を開く'} onClick={()=>switchPane(view==='both'?'list':'both')}><Icon variant="Small" icon={view==='both'?'close-detail':'open-detail'}/></IconButton>)}
 {!phone&&<IconButton label="別タブで開く" onClick={()=>detach({state:page})}><Icon variant="Small" icon="detach"/></IconButton>}
 </>}/>}>
 <div className="tools status">{ready&&space!=='main'&&page==='review'?<>比較元　Directとの共通祖先 {m.base} → {m.source?.branch} {m.source?.head}　コミット済みの変更のみ</>:ready&&space!=='main'&&m.source&&(page==='ignore'?<>{m.source.branch} / .gitignore</>:<><Text variant="BodyMedium">{m.source.branch}</Text><small><Text variant="BodySmall">HEAD {m.source.head}　追跡先　{m.source.tracking??'未設定'}</Text></small></>)}<span className="grow" role="status">{result}</span>
 {page==='review'&&ready&&<Button onClick={()=>switchView('tree')}>未コミットは作業ツリーへ</Button>}
 {['tree','log','subs'].includes(page)&&ready&&space!=='main'&&<div className="tools">{['フェッチ','プル','プッシュ','マージ'].map(x=><Button key={x} onClick={()=>navigate(x)}>{x}</Button>)}</div>}
 {page==='ignore'&&ready&&space!=='main'&&<Button variant="primary" onClick={()=>{setAdd(true);switchPane(phone?'detail':'both')}}>＋ パターンを追加</Button>}
 {log&&ready&&(phone?<Tabs label="履歴の表示" value={String(detail?2:step)} options={{0:'履歴',1:'変更',2:'差分'}} set={v=>logPane(Number(v))} panel={{0:'desk-log-0',1:'desk-log-1',2:'desk-log-2'}}/>:null)}
 {!log&&phone&&ready&&space!=='main'&&<div className="tools mobile-switch">{!detail&&<Button behavior="Toggle" on={!detail} change={()=>switchPane('list')}>一覧</Button>}{detail?<Button ref={backRef} onClick={()=>switchPane('list')}>一覧へ</Button>:<Button ref={mobileOpen} onClick={()=>switchPane('detail')}>詳細</Button>}</div>}</div>
 {!ready?<StateView kind={m.status==='loading'?'Loading':m.status==='failure'?'Failure':'Denied'} message={m.status==='loading'?'変更を確認しています。':m.status==='failure'?'変更を取得できません。':'この作業領域を読む権限がありません。'} description={m.status==='failure'?'更新で再試行してください。':m.status==='denied'?'作業領域の権限を確認してください。':undefined}/>:
 space==='main'?<StateView kind={page==='review'?'Unselected':'Empty'} message={page==='review'?'Isolationを選ぶと共通祖先からの差分を確認できます。':'メインのデータはこの見本にはありません。'}/>:
 page==='review'?m.base?reviewView:<StateView kind="Failure" message="共通祖先を取得できません。"/>:
 page==='subs'?subView:page==='ignore'?ignoreView:
 log?<ThreePane memory={widths} display={view} hideFirst={hideFirst} phone={phone?(detail?2:step):undefined} panel="desk-log">{historyPanel}{list('history','変更ファイル')}{diff}</ThreePane>:<SplitPane {...splitProps}>{tree}{diff}</SplitPane>}
 </MainContent>
 {dialog}{destructive.dialog}
 {review!==undefined&&<Dialog title="入力後に対象が変わりました" cancel={()=>reviewCommit(undefined)}>
  <p>{!ready||review!==m.revision?'最新の対象を確認し直してください。':'現在のステージ内容で確定します：'+m.index.map(f=>f.path).join('、')}</p>
  <div className="tools">
   <Button onClick={()=>reviewCommit(undefined)}>キャンセル</Button>
   <Button variant="primary" disabled={!ready||review!==m.revision||!m.index.length||!draft.trim()} onClick={()=>{reviewCommit(undefined);save()}}>この内容で確定</Button>
  </div>
 </Dialog>}
 </div>
}
