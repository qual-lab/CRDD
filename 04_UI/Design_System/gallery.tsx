import {Examples} from './examples.tsx'
import {List,SplitButton} from '@design'
import {useUnsavedChanges} from './dialogs.tsx'
import {reading} from './reading.ts'
import {viewports,customWidth,frameWidth} from './viewports.ts'
import {DiffSample,samplePatches} from './viewers.tsx'
import {Comparison,scenarios,Specimen,options,defaults,indicatorSample,Expansion,Zoom,type Settings} from './specimens.tsx'
import {structureKeys,StructurePreview} from './structures.tsx'
import {MainContent,PageHeader,Checkbox,Link,SinglePane,MenuItem,StateView,Badge,Text,FunctionBar,NarrowBar,paneProps,showsPane,ThreePane} from '@design'
import {entries as tokenEntries} from '@design'
import {createPortal} from '@design'
import {SemanticBook,OwnerBook} from './semantic-book.tsx'
import {BrandImage} from '@design'
import {PrimitiveBook} from './primitive-book.tsx'
import {defaultMode,themes as colorThemes} from '@design'
import './Assets/options.js'
import {BrandGuide,useAxes} from './axes.tsx'
import {BrandScope,useBrand,brands,defaultBrand} from '@design'
import {MapGuide,Tour,ThemeTour} from './guide.tsx'
import {GuidelinesHome,StructureGuide,BrandTheme,Appearance,LayoutEntry,Slot} from './guidelines.tsx'
import {More,ShellExample} from './comparison.tsx'
import {DateField,Tooltip,Icon as Glyph,TextArea,symbols,iconKeys,iconVariants,type IconVariant} from '@design'
import {useId,useState,useRef,useLayoutEffect,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {catalog,categories,isPattern,patternCategories,type Key} from './catalog.ts'
import {Button as Action,IconButton as Icon,ListMultiSelection as Bulk,ListItem as Row,Container,TextField as Field,Select,Tabs,AccordionItem as Expand,Identifier,TextCount,SplitPane as Split,FilterBar as Filters,Dialog,useSplitPane,mode,names,themes,modes,shape,scope,choose,bulk,type Mode,type Selection} from '@design'
import {Values} from './values.tsx'

/** 一覧・詳細の作業領域。見出しは固定し、本文だけがスクロールする。一覧の行は端まで並べるため本文の余白を持たない。 */
function Pane({label,header,footer,inset=false,children}:{label:string;header:ReactNode;footer?:ReactNode;inset?:boolean;children:ReactNode}){
 return <Container variant="Panel" label={label} header={header} {...(footer!==undefined?{footer}:{})} scroll="Vertical" {...(inset?{}:{padding:'None' as const,gap:'None' as const})}>{children}</Container>
}
const files=['src/diff/render.ts','src/preview/render.ts','tests/initial.spec.ts','src/list/filter.ts']
// 絞り込みと選択の見本の資料。業務の意味を持たない一般の資料名にする（差分の見本は files を使う）。
const records=['資料/会場図.pdf','資料/配置図.pdf','配布/案内状.docx','配布/名札の様式.xlsx']
/** 入力欄の部品の Preview の枠の幅（見本の置き場所。部品の値ではない）。Form Group は見出しを横に置く Horizontal も収まる幅にする。 */
const formFrame:Partial<Record<Key,number>>={DateField:360,TextField:360,TextArea:360,Select:360,FormField:360,FormGroup:480}
function SelectionDemo({outside=false,multiple=true}:{outside?:boolean;multiple?:boolean}={}){
 const [query,find]=useState(''),[multi,change]=useState(multiple)
 const [picked,set]=useState<Selection>({group:'group',ids:records.slice(0,multiple?2:1)})
 const [owner,assign]=useState('all'),[state,filter]=useState('all')
 const ids=records.filter((x,i)=>x.toLowerCase().includes(query.toLowerCase())&&(owner==='all'||(i%2?'mei':'ren')===owner)&&(state==='all'||(i<2?'review':'ready')===state)),{active,hidden}=scope(picked,'group',ids)
 const filters=<Filters query={query} set={find} shown={ids.length} total={records.length} label="ファイル名・パス">{outside&&<>
 <Select variant="Compact" label="担当者" value={owner} set={assign} options={{all:'全員',mei:'メイ',ren:'レン'}}/>
 <Select variant="Compact" label="状態" value={state} set={filter} options={{all:'すべて',review:'確認中',ready:'完了'}}/>
 {(state!=='all'||owner!=='all')&&<Action onClick={()=>{assign('all');filter('all')}}>担当・状態を解除</Action>}</>}</Filters>
 return <>{outside&&<div className="zone-filter">{filters}</div>}<div style={{height:"clamp(360px, 60vh, 490px)"}}><Pane label="資料" header={<>
 {/* 見出し・件数・一括の操作はひとまとまりで折り返す（狭い幅で見出しと件数を別の行に分けない）。列内の絞り込みはその後に置く。 */}
 <Container direction="Horizontal" gap="L2" align="Center" wrap><strong>資料</strong><TextCount shown={active.length} total={ids.length} selected/>{hidden>0&&<small>別に非表示 {hidden} 件</small>}
 <Bulk count={ids.length} selected={active.length} on={multi} change={on=>{change(on);if(!on)set({group:'group',ids:active.slice(0,1)})}} apply={all=>set(bulk(picked,'group',ids,all))}/></Container>
 {!outside&&filters}</>}>
 <List label="資料" empty={<StateView kind="NoResults" message="条件に一致する資料はありません。" action={<Action onClick={()=>{find('');assign('all');filter('all')}}>条件を解除</Action>}/>}>{ids.map(path=><Row key={path} leading={<Badge variant="Dot" state="Warning">{outside?(records.indexOf(path)<2?'確認中':'完了'):'更新'}</Badge>} title={path.split('/').at(-1)!} supporting={(outside?(records.indexOf(path)%2?"メイ · ":"レン · "):"")+path} selected={active.includes(path)} select={()=>set(choose(picked,'group',path,multi))}/>)}</List></Pane></div></>
}
function Panes({initial='分割'}:{initial?:string|undefined}={}){
 const [notes,write]=useState<Record<number,string>>({})
 const box=useRef<HTMLDivElement>(null),[mobile,size]=useState(false)
 useLayoutEffect(()=>{
  const ro=new ResizeObserver(([r])=>size((r?.contentRect.width??0)<560))
  ro.observe(box.current!)
  return ()=>ro.disconnect()
 },[])
 const {view:v,show:set}=useSplitPane(mobile),[id,pick]=useState(0)
 useLayoutEffect(()=>{if(initial!=='分割'&&box.current!.clientWidth>=560)set(initial==='一覧のみ'?'list':'detail')},[])
 const pending=useRef(false)
 useLayoutEffect(()=>{
  if(!pending.current)return
  pending.current=false
  box.current?.querySelector<HTMLElement>(v==='detail'?'.container[data-variant=Panel] button.action':'.list-item[aria-pressed=true]')?.focus({preventScroll:true})
 },[v,id])
 const title=(i:number)=>['展示企画書','予算見積書','搬入計画','案内状','会場図'][i%5]+' · '+(Math.floor(i/5)+4)+'月'
 const resize=()=>{pending.current=mobile;set(mobile||v==='detail'?'both':'detail')}
 return <div ref={box}>{!mobile&&v!=='detail'&&<div className="tools live" style={{marginBottom:12}}><strong>企画資料</strong><Icon label={v==='list'?'詳細を開く':'詳細を閉じる'} onClick={()=>set(v==='list'?'both':'list')}><Glyph variant="Small" icon={v==='list'?'open-detail':'close-detail'}/></Icon></div>}
 <div style={{height:310}}><Split display={v}>
 <Pane label="一覧" header="一覧">{Array.from({length:30},(_,i)=><Row title={title(i)} key={i} selected={i===id} select={()=>{pick(i);if(mobile){pending.current=true;set("detail")}}}/>)}</Pane>
 <Pane label="詳細" header={<><strong>{title(id)}</strong><span className="grow"/>{mobile?<Action onClick={resize}>一覧へ</Action>:<Icon label={v==='detail'?'分割に戻す':'詳細を全幅で表示'} onClick={resize}><Glyph variant="Small" icon={v==='detail'?'split':'maximize'}/></Icon>}</>} footer="下書きは表示切替で保持"><div style={{padding:"var(--inset)"}}><p>企画室 ／ 第{id+1}稿</p><TextArea value={notes[id]??''} set={value=>write({...notes,[id]:value})} label="メモ"/></div></Pane>
 </Split></div></div>
}
/** 狭い幅の方法の見本。二つの領域を Tabs は切り替え、DrillDown は選んで一段進み一段ずつ戻り、Stack は縦に積む。領域は描いたまま見せ方だけを変え、選択・入力を保つ。 */
const methodOf={Tabs:'tabs',DrillDown:'drilldown',Stack:'stack'} as const
function NarrowPanes({method,split=false,frame=false,filter=false}:{method:keyof typeof methodOf;split?:boolean;frame?:boolean;filter?:boolean}){
 const [query,find]=useState('')
 const [active,change]=useState(0),[id,pick]=useState(0),[memo,write]=useState(''),panel=useId()
 const m=methodOf[method],narrow={method:m,labels:['一覧','詳細'],active,change}
 const title=(i:number)=>['展示企画書','予算見積書','搬入計画','案内状','会場図'][i]!
 const list=<Pane label="一覧" header="一覧">{[0,1,2,3,4].map(i=><Row title={title(i)} key={i} selected={i===id} select={()=>{pick(i);if(m==='drilldown')change(1)}}/>)}</Pane>
 const detail=<Pane label="詳細" header={<strong>{title(id)}</strong>} inset><div><Field label="メモ" value={memo} set={write}/></div></Pane>
 const body=split?<Split display="both" narrow={narrow}>{[list,detail]}</Split>
  :<><NarrowBar narrow={narrow} panel={panel}/><div className="division" data-narrow={m}><div {...paneProps(narrow,panel,0)} hidden={!showsPane(narrow,0)}>{list}</div><div {...paneProps(narrow,panel,1)} hidden={!showsPane(narrow,1)}>{detail}</div></div></>
 return <div style={{inlineSize:360,maxInlineSize:'100%',height:m==='stack'?'auto':frame?420:340,display:'flex',flexDirection:'column'}}>{frame?<MainContent header={<PageHeader title={<strong>資料</strong>}/>} filter={filter?<Filters label="資料名" query={query} set={find} shown={5} total={5}/>:undefined}>{body}</MainContent>:body}</div>
}
/** Main Content / Three Pane の狭い幅。DrillDown を二段重ね、履歴→変更→差分と選んで一段ずつ進み、一段ずつ戻る。 */
function NarrowThree(){
 const [active,change]=useState(0),[a,pickA]=useState(0),[b,pickB]=useState(0)
 const narrow={method:'drilldown' as const,labels:['履歴','変更','差分'],active,change}
 const rows=(names:string[],on:number,pick:(i:number)=>void,next:number)=>names.map((t,i)=><Row title={t} key={t} selected={i===on} select={()=>{pick(i);change(next)}}/>)
 const changes=['会場図.pdf','配置図.pdf','案内状.docx']
 return <div style={{inlineSize:360,maxInlineSize:'100%',height:340}}><ThreePane display="both" narrow={narrow}>
  <Pane label="履歴" header="履歴">{rows(['案内状を更新','配置図を追加','会場図を修正'],a,pickA,1)}</Pane>
  <Pane label="変更" header="変更">{rows(changes,b,pickB,2)}</Pane>
  <Pane label="差分" header={<strong>{changes[b]}</strong>} inset>選んだファイルの差分</Pane>
 </ThreePane></div>
}
function Patches({variant,shown}:{variant:'Primary'|'Split'|undefined;shown:string}){
 const state=shown==='未選択'?'Unselected':shown==='差分なし'?'Empty':shown==='取得不能'?'Error':undefined
 const list=state==='Unselected'?[]:[...files,"docs/guide/関連資料と対象のとても長い名前/編集内容を確認する.md"].slice(0,shown==='単一'?1:5)
 return <DiffSample variant={variant} state={state==='Unselected'?undefined:state} files={state?[]:samplePatches(list)}/>
}
function Cases({cells}:{cells:Record<string,ReactNode>}){
 return <div className="matrix state-grid"><table><thead><tr>{Object.keys(cells).map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody><tr>{Object.entries(cells).map(([k,el])=><td key={k} data-label={k}>{el}</td>)}</tr></tbody></table></div>
}
function Example({item}:{item:Key|'UnsavedChanges'}){
 const [search,find]=useState(''),[q,set]=useState(''),[saved,save]=useState(''),[next,move]=useState(false)
 const [value,change]=useState('main'),[open,toggle]=useState(false)
 const {dialog,protect}=useUnsavedChanges()
 const editBox=useRef<HTMLDivElement>(null),resume=useRef(false),caret=useRef([0,0])
 useLayoutEffect(()=>{
  if(!dialog&&!next&&resume.current){
   const input=editBox.current?.querySelector('input')
   input?.focus({preventScroll:true})
   input?.setSelectionRange(caret.current[0]!,caret.current[1]!)
   resume.current=false
  }
 },[dialog,next])
 const id='ITEM-184'
 switch(item){
  case 'TextField':return <Cases cells={{不正:<Field label="必須" aria-invalid value="" set={set}/>,通常:<Field label="表示名" value={q} set={set}/>,検索:<Field label="検索" variant="Search" value={search} set={find}/>,読取専用:<Field label="参照" readOnly value="参照用" set={set}/>,無効:<Field disabled label="入力" value="利用不可" set={set}/>}}/>
  case 'Icon':return <><Glyph variant="Small" label="独自図柄" source={{path:"M0 0H24L12 12Z",viewBox:"0 0 24 12",fill:"currentColor"}}/><a href={details?'../../Assets/icons.html':'../Assets/icons.html'}>全図柄と寸法</a><Cases cells={{装飾:<Glyph variant="Small" icon="refresh"/>,名称付き:<Glyph variant="Small" icon="lock" label="読取専用"/>,選択:<span style={{color:'var(--focus)'}}><Glyph variant="Small" icon="check"/></span>}}/></>
  case 'TextArea':return <Cases cells={{入力:<TextArea value={q} label="本文" placeholder="本文" set={set}/>,読取専用:<TextArea label="履歴" readOnly value={'一行目\n二行目'} set={set}/>,無効:<TextArea label="本文" disabled value="利用不可" set={set}/>}}/>
  case 'Select':return <><More item="Select"/><Select label="表示" variant="Compact" value={value} set={change} options={{main:"メイン",local:"検証"}}/><Select label="会場" value={value} set={change} options={{main:'本館',local:'西館'}}/></>
  case 'Tabs':return <More item="Tabs"/>
  case 'AccordionItem':return <Cases cells={{折り畳み:<Expand title="資料">本文</Expand>,展開:<Expand title="資料" initial><Expand title="設計">記録名</Expand></Expand>}}/>

  case 'ListItem':return <Cases cells={{未選択:<div inert><Row title="資料名" supporting="docs/" selected={false} select={()=>{}}/></div>,選択中:<div inert><Row title="資料名" supporting="docs/" selected select={()=>{}}/></div>,Compact:<div inert><Row variant="Compact" title="資料名" selected={false} select={()=>{}}/></div>}}/>
  case 'Identifier':return <Cases cells={{単体:<Identifier value={id}/>,組み合わせ:<><Identifier value={id}/> ／ <Identifier value="RUN-02"/></>}}/>

 case 'StateView':return <div className="notices">{(['Empty','Loading','Failure','Denied'] as const).map(kind=><StateView key={kind} kind={kind} message={{Empty:'該当する記録はありません。',Loading:'記録を読み込んでいます。',Failure:'資料を取得できません。',Denied:'この資料を見る権限がありません。'}[kind]}/>)}</div>
  case 'Checkbox':return <><More item="Checkbox"/><Cases cells={{選択中の無効:<Checkbox label="変更不可" checked change={()=>{}} disabled/>,入力エラー:<Checkbox label="条件" checked={open} change={toggle} {...(!open?{error:'選択してください'}:{})}/>}}/></>
  case 'Link':return <Cases cells={{内部:<Link href="#gallery">実物へ</Link>,別タブ:<Link external href="../../Tokens/index.html">Tokens</Link>,無効:<Link disabled reason="権限がありません" href="#gallery">実物へ</Link>,不正なURL:<Link href="">未設定</Link>}}/>
  case 'MainContent':return <>{[false,true].map(limit=><SinglePane key={String(limit)} limit={limit} center={limit}><Container variant="Panel" label="資料" header={limit?'幅制限・中央配置':'全幅'}>共有資料</Container></SinglePane>)}</>
  case 'Tooltip':return <Live item="Tooltip"/>
  case 'List':return <SelectionDemo/>
  case 'Splitter':return <Panes/>
  case 'Dialog':return <><Example item="UnsavedChanges"/><More item="Dialog"/><Action onClick={()=>toggle(true)}>ダイアログを開く</Action>{open&&<Dialog title="内容を確認" cancel={()=>toggle(false)}><p>Escでも閉じられます。</p><Action onClick={()=>toggle(false)}>閉じる</Action></Dialog>}</>
  case 'FilterBar':return <><h3>一覧外</h3><SelectionDemo outside/><h3>一覧見出し内</h3><SelectionDemo/></>
  case 'UnsavedChanges':return <div className="tools" ref={editBox} onBlur={e=>{
   if(e.target instanceof HTMLInputElement)caret.current=[e.target.selectionStart??0,e.target.selectionEnd??0]
 }}>{next?<Action onClick={()=>{resume.current=true;move(false)}}>編集を開く</Action>:<>
   <Field label="議事録の件名" value={q} set={set}/><Action variant="primary" onClick={()=>save(q)} disabled={q===saved}>保存</Action>
   <Action onClick={()=>move(true)}>下書きを保持して閉じる</Action>
   <Action onClick={()=>{resume.current=true;protect(q!==saved,{title:'議事録の件名の変更を破棄しますか？',action:'変更を破棄',loss:'未保存の件名が消えます。前回保存した件名は残ります。',run:()=>{set(saved);move(true)}})}}>編集を終了</Action>
   <span role="status">{q===saved?'変更なし':'未保存'}</span></>}{dialog}</div>
  case 'DiffViewer':return <Patches variant="Primary" shown="複数"/>
  default:return <More item={item}/>
 }
}

function Icons(){
 const {bar,b,t,valid}=useAxes()
 const [q,search]=useState(''),[group,pick]=useState(''),[size,resize]=useState<IconVariant>('Medium')
 const asset=brands[b]!,theme=asset.themes[t]!
 const match=(label:string,g:string)=>(!group||group===g)&&label.toLowerCase().includes(q.toLowerCase())
 const category=(key:string)=>/summary|work|git|file|topic|meeting|repo|folder|home|calendar|settings|user/.test(key)?'ナビゲーション':/lock|signal|warn|check|wait|run|clock|info/.test(key)?'状態':'操作'
 return <>{bar}<Tools><input type="search" aria-label="図柄を検索" placeholder="名称または用途" value={q} onChange={e=>search(e.target.value)}/>
 <label>分類<select value={group} onChange={e=>pick(e.target.value)}><option value="">すべて</option>{['ブランド素材','ナビゲーション','操作','状態'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>表示寸法<select value={size} onChange={e=>resize(e.target.value as IconVariant)}>{iconVariants.map(x=><option key={x} value={x}>{x}</option>)}</select></label></Tools>
 {valid&&<BrandScope id={b} theme={t}><Mount id={t} flow><div className="symbol-grid" id="brand">
 {(['logo','image'] as const).map(k=>{const file=theme[k]||asset[k],label=k==='logo'?'ロゴ':'シンボル';return match(label+k+file,'ブランド素材')&&<div key={k}><BrandImage variant={size} kind={k}/>{label}<small>ブランド素材 · {theme[k]?'テーマ別素材':'ブランド共通'} · {size}px<br/>Brands/{b}/{file}</small></div>})}
 {iconKeys.map(k=>{const g=category(k);return match(k+symbols[k].name,g)&&<div key={k}><Glyph variant={size} icon={k}/>{symbols[k].name}<details><summary>{k}</summary>{g} · {size}<br/>{theme.icons?.[k]?t:asset.icons[k]?b:'Icons/symbols.ts'}<br/>{theme.icons?.[k]||asset.icons[k]?'図柄差替':'共通図形に着色'}</details></div>})}
 </div></Mount></BrandScope>}</>
}
type Entry=typeof catalog[number]
type Page={id:string;parent:string;name:string;path:string;lead?:string;uses?:string[]}
const pages=(window as Window & {visualPages?:Page[]}).visualPages??[]
const current=document.body.dataset.part
const details=catalog.find(c=>c.key===current)
const entries=pages.flatMap(p=>catalog.filter(x=>x.key===p.id))
function Mount({id,children,flow=false}:{id:Mode;children:ReactNode;flow?:boolean}){
 return <div className="mount"><div className="system specimen" data-brand={useBrand()} data-mode={id}><div className="plinth"><div className={flow?'demo flow':'demo'}>{children}</div></div></div></div>
}
function Live({item}:{item:Key}){
 const [on,set]=useState(false),[n,count]=useState(0),[q,type]=useState('月次報告')
 if(structureKeys.has(item))return <StructurePreview item={item} c={{}}/>
 switch(item){
 case 'DateField':if(!current||current==='Components')return <DateField label="提出期限" value={q==='月次報告'?'2026-04-15':q} change={type}/>;return <More item={item}/>
 case 'Tooltip':return <><Tooltip label="最新の集計を取得します" description>{tip=><Action {...tip} onClick={()=>count(n+1)}>再集計</Action>}</Tooltip><Icon label="更新" onClick={()=>count(n+1)}><Glyph variant="Small" icon="refresh"/></Icon>{n>0&&<output>更新 {n} 回</output>}</>
 case 'Button':return <><Action behavior="Toggle" on={on} change={set}>折り返し</Action><Action variant="primary" onClick={()=>count(Math.max(1,n+1))}>保存</Action><Action onClick={()=>count(0)}>取消</Action><Action variant="danger" onClick={()=>count(-1)}>変更を破棄</Action>{current==='Button'&&<Action onClick={()=>count(-2)}><Glyph variant="XSmall" icon="refresh"/> 更新</Action>}{n!==0&&<output>{n===-2?'更新しました':n<0?'破棄しました':'保存しました'}</output>}</>
 case 'IconButton':return <><Icon behavior="Toggle" on={on} change={set} label="自動更新"><Glyph variant="Small" icon="refresh"/></Icon><Icon label="更新" onClick={()=>count(n+1)}><Glyph variant="Small" icon="refresh"/></Icon><output>更新 {n} 回</output><RailSample/></>
 
 case 'MenuItem':return <MenuItem current={on} onClick={()=>set(!on)}>本館</MenuItem>
 case 'SplitButton':return <>{current===item&&<><SizeGuide/><output id="dimensions"/></>}<Bulk count={3} selected={n} on={on} change={v=>{set(v);count(0)}} apply={all=>count(all?3:0)}/><TextCount selected shown={n} total={3}/></>
 case 'TextField':return <Field label="件名" value={q} set={type}/>
 case 'TextArea':return <TextArea label="本文" value={q} set={type}/>
 case 'AccordionItem':return <Expand title="添付資料">月次報告.pdf</Expand>
 case 'ListItem':{
  return ['来月の展示計画と広報日程','施設予約の変更'].map((title,i)=><Row key={title} title={title} supporting={'資料 / 第'+(i+1)+'版'} leading={<Badge variant="Dot" state={i?'Success':'Warning'}>{i?'完了':'確認待ち'}</Badge>} selected={n===i} select={()=>count(i)}/>)
 }
 case 'Badge':return <Badge variant="Dot" state="Success">確認済み</Badge>
 case 'Identifier':return <>依頼番号 <Identifier variant="Copyable" value="ITEM-000184"/></>
 case 'Text':return <Text>月次報告を確認する</Text>
 case 'StateView':return <StateView kind="Failure" message="資料を取得できません。" description="接続を確認して、もう一度試してください。"/>
 case 'Indicator':return indicatorSample('Accent','TopStart',true,()=>count(n+1),n)
 case 'ExpansionControl':return <Expansion situation="両方押せる"/>
 case 'ZoomControl':return <Zoom situation="標準"/>
 case 'Icon':return <><Glyph variant="Small" icon="lock" label="読取専用"/><Glyph variant="Small" icon="refresh" label="更新"/><Glyph variant="Small" icon="search" label="検索"/><a href={(details?'../../':'../')+'Assets/icons.html'}>図柄一覧</a></>
 default:return <Example item={item}/>
 }
}
function SizeGuide(){
 const ref=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  const output=document.getElementById('dimensions')
  const root=ref.current?.closest('.specimen'),a=root?.querySelector('.bulk button'),b=root?.querySelector('.arrow')
  if(!output||!a||!b)return
  const ro=new ResizeObserver(()=>{
   const rect=(e:Element)=>Math.round(e.getBoundingClientRect().width)+' × '+Math.round(e.getBoundingClientRect().height)
   const mark=getComputedStyle(b,'::before')
   output.textContent='切替 '+rect(a)+' ／ 区切り '+mark.width+' × '+parseFloat(mark.height).toFixed(1)+'px'+' ／ メニュー '+rect(b)+'（CSS px）'
  })
  ro.observe(a);ro.observe(b)
  return ()=>ro.disconnect()
 },[])
 return <div ref={ref} className="size-guide" aria-hidden="true"/>
}
function Showcase({item,id}:{item:Entry;id:Mode}){
 if(item.key==='Text')return <Mount id={id}><div className="sample-type"><Text variant="HeadingSmall">月次報告</Text><Text variant="BodyLarge">前月からの変更点を確認します。</Text><Text variant="BodySmall">最終更新　12月23日</Text></div></Mount>
 if(item.key==='Badge')return <Mount id={id}><Badge>未確認</Badge><Badge variant="Dot" state="Success">確認済み</Badge><Badge variant="Dot" state="Warning">要確認</Badge></Mount>
 if(item.key==='Button')return <Mount id={id}><div inert className="button-set"><Action variant="primary">保存</Action><Action>キャンセル</Action><Action variant="danger">削除</Action></div></Mount>
 const small=['Tooltip','Button','IconButton','MenuItem','SplitButton','Icon','Text','Badge','Identifier','Dialog','Avatar','Indicator','ExpansionControl','ZoomControl']
 return <Mount id={id} flow={!small.includes(item.key)}><Live item={item.key}/></Mount>
}
// 閲覧条件だけをページ単位で保持。見本の入力・選択は復元しない。
const viewKey='gallery:'+location.pathname+':'+(window===parent?'direct':'embedded')
function readView():{choice?:string;query?:string}{
 try{return JSON.parse(sessionStorage.getItem(viewKey)??'{}')??{}}catch{return {}}
}
function TourEntry({concept}:{concept:boolean}){
 const {b,t,valid}=useAxes()
 return valid?<BrandScope id={b} theme={t}><Tour concept={concept} mode={t}/></BrandScope>:<p>利用できるブランドとテーマがありません。</p>
}
function Gallery(){
 if(details)return <Detail item={details}/>
 if(current==='Guidelines')return <GuidelinesHome/>
 if(current==='Structure')return <StructureGuide/>
 if(current==='Icons')return <Icons/>
 if(current==='Primitive')return <PrimitiveBook/>
 if(current==='Semantic')return <SemanticBook/>
 if(current==='Tokens')return null
 if(current==='Concept')return <TourEntry concept/>
 if(current==='Layout')return <LayoutEntry/>
 if(current==='Map')return <MapGuide/>
 if(current==='Responsive')return <>{(['Tabs','DrillDown','Stack'] as const).map(m=><Slot key={m} name={methodOf[m]}><Mount id={defaultMode} flow><NarrowPanes method={m}/></Mount></Slot>)}</>
 if(current==='Brand')return <BrandTheme/>
 if(current==='Combinations')return <Appearance/>
 if(current&&['Brands','Assets'].includes(current))return <BrandGuide kind={current}/>
 if(current&&['Themes','Icons','Shape','Type'].includes(current))return <Reference kind={current}/>
 if(current==='Principles')return <Principles/>
 if(current&&['Spacing','Shape','Type','Dimensions','Tokens'].includes(current))return <Values kind={current}/>
 return <Catalog/>
}
// 共通設計原則の実物。文章は静的 HTML の各節が持ち、ここでは操作できる見本だけを差し込む。
function Principles(){
 return <>
 <Slot name="information"><Mount id={defaultMode} flow><Example item="ListItem"/></Mount></Slot>
 <Slot name="placement"><Mount id={defaultMode} flow><Panes/></Mount></Slot>
 <Slot name="operation"><Mount id={defaultMode} flow><More item="SegmentedControl"/><Live item="SplitButton"/></Mount></Slot>
 <Slot name="states"><div className="spec-grid">{['未取得｜読み込んでください','0件｜全件を確認しました','保存失敗｜入力を残して再試行','結果不明｜再送前に状態を確認'].map(x=><Mount id={defaultMode} key={x}>{x}</Mount>)}</div></Slot>
 <Slot name="input"><Mount id={defaultMode} flow><Example item="TextField"/><Example item="UnsavedChanges"/></Mount></Slot>
 </>
}
function Reference({kind}:{kind:string}){
 const {bar,b,t,valid}=useAxes({theme:!['Icons','Type'].includes(kind),brand:true,allThemes:kind==='Themes'})
 return <>{bar}{valid&&<BrandScope id={b} theme={t}>
 {kind==='Themes'?<ThemeTour/>:kind==='Icons'?<Mount id={t} flow><Icons/></Mount>:<Values kind={kind} focus={t}/>}
 </BrandScope>}</>
}
function Tools({children}:{children:ReactNode}){return createPortal(<div className="picker">{children}</div>,pageTools)}
const pageTools=document.createElement('div')
pageTools.id='page-tools'
const main=document.querySelector('main')!
main.prepend(pageTools)

if(details){
 const mount=document.getElementById('gallery')!
 if(!main.querySelector('.lead')){const lead=document.createElement('p');lead.className='lead';mount.before(lead)}
 for(const el of Array.from(main.children)){
  if(el.tagName==='H1'){el.textContent=details.name;continue}
  if(el.matches('.lead')){el.textContent=reading[details.key][0];continue}
  if(el===mount||el===pageTools||el.matches('.vd-path'))continue
  el.remove()
 }
}
function Relationships({owner}:{owner:string}){
 const linked=new Set(pages.find(p=>p.id===owner)?.uses??[])
 const users=pages.filter(p=>p.uses?.includes(owner))
 const groups:[string,Page[]][]=[
  ['構成部品',pages.filter(p=>linked.has(p.id))],
  ['使用している Components',users.filter(p=>p.parent==='components')],
  ['使用している Patterns',users.filter(p=>p.parent==='patterns')]
 ]
 return <section className="doc-section" id="relationships" tabIndex={-1}>
  <h2>Relationships</h2>
  <dl className="relation-list">{groups.map(([label,links],index)=><div key={label}>
   <dt>{label}（{links.length}）</dt>
   <dd>{links.length?links.map(p=><a key={p.id} href={'../../'+p.path}>{p.name}{index===0&&p.parent==='patterns'&&<small>Pattern</small>}</a>):<span>記載なし</span>}</dd>
  </div>)}</dl>
 </section>
}
function Detail({item}:{item:Entry}){
 const {b,t,bar}=useAxes()
 const key=item.key
 const store='specimen:'+location.pathname+':'+(window===parent?'direct':'embedded')
 const [cfg,configure]=useState<Settings>(()=>{try{return JSON.parse(sessionStorage.getItem(store)??'null')??defaults(key)}catch{return defaults(key)}})
 const [revision,reset]=useState(0)
 const [,tip,format]=reading[key]
 const width=frameWidth(cfg.width,cfg.customWidth)
 function set(c:Settings){
  configure(c)
  try{sessionStorage.setItem(store,JSON.stringify(c))}catch{}
 }
 function choose(k:string,v:string){
  set({...cfg,[k]:v,...(key==='Text'&&k==='Variant'?{Weight:'標準'}:{})})
  if(k!=='width'&&k!=='customWidth')reset(r=>r+1)

 }
 const layout=options(key,cfg)
 const [chapter,chapterSet]=useState('preview')
 useLayoutEffect(()=>{
   function track(){
     const y=(document.getElementById('page-tools')?.getBoundingClientRect().bottom||0)+36
     const end=scrollY>0&&Math.ceil(scrollY+innerHeight)>=document.documentElement.scrollHeight-1
     const focused=document.activeElement?.closest<HTMLElement>('.doc-section')
     const active=end&&focused&&focused.getBoundingClientRect().bottom>y?focused.id:undefined
     chapterSet(active||(end?'relationships':['relationships','tokens','variants','preview'].find(k=>(document.getElementById(k)?.getBoundingClientRect().top??Infinity)<=y)||'preview'))
   }
   track()
   window.addEventListener('scroll',track,{passive:true})
   document.addEventListener('focusin',track)
   return ()=>{window.removeEventListener('scroll',track);document.removeEventListener('focusin',track)}
 },[])
 const preview=(content:(mode:Mode)=>ReactNode)=><div className="doc-samples"><BrandScope key={b+t} id={b} theme={t}><div>{content(t)}</div></BrandScope></div>
 const flow=!['Button','IconButton','Icon','RadioButton','Checkbox','Link','Identifier','Tooltip','Text','Badge','Dialog','Avatar','MenuItem','SplitButton','ProgressBar','AccordionItem','Indicator','ExpansionControl','ZoomControl'].includes(key)
 // 見本の描画は Preview と Variations で共通。比較側は操作を返さない。
 function specimen(c:Settings,update:(v:Settings)=>void,k?:number){
  return <Specimen key={k} item={key} c={c} update={update} fallback={()=>{
   const pair=scenarios[key]
   if(pair)return <Examples item={key} alternate={c[pair[0]]===pair[2]}/>
   switch(key){
   case 'FilterBar':return <SelectionDemo outside={c.対象==='一覧全体'}/>
   case 'MainContent':{
    const method=c.狭い幅の方法 as keyof typeof methodOf|'なし'|undefined
    if(c.Variant==='SplitPane')return method&&method!=='なし'?<NarrowPanes key={method} split method={method}/>:<Panes initial={c.初期表示}/>
    if(c.Variant==='ThreePane')return method==='DrillDown'?<NarrowThree/>:<Examples item={key} alternate={c.表示==='履歴なし'}/>
    return <NarrowPanes key={method+String(c.画面全体の条件)} frame filter={c.画面全体の条件!=='なし'} method={(method&&method!=='なし'?method:'Tabs') as keyof typeof methodOf}/>}
   case 'SplitButton':return <OneBulk initial={c.初期選択==='ON'} off={c.無効 as string|undefined}/>
   case 'Application':return <ShellExample base={c.Variant==='Base'} alt={c.初期表示==='連絡'}/>
   case 'RadioGroup':case 'Popover':return <More item={key} alt={Object.values(cfg).some(v=>['連絡','先頭','長文'].includes(v))}/>
   case 'DiffViewer':return <Patches key={c.Variant} variant={c.Variant==='Split'?'Split':c.Variant==='Primary'?'Primary':undefined} shown={c.表示??'複数'}/>
   case 'ExecutionMonitor':return <Examples item={key} sample={c.表示例}/>
   case 'MenuItem':return <MenuItem current={c.初期選択==='あり'} onClick={()=>update({...c,初期選択:c.初期選択==='あり'?'なし':'あり'})}>本館</MenuItem>
   case 'Tabs':case 'Breadcrumb':case 'Menu':return <More item={key}/>
   default:return <Live item={key}/>
   }
  }}/>
 }
 function example(mode:Mode){
  // 入力欄の幅は置き場所が決める。Preview では実際のフォームに近い幅の枠に置き、表示幅の切替でそれより狭い幅も確かめる。
  const frame=formFrame[key]
  return <Mount id={mode} flow={flow}>{frame?<div className="form-frame" style={{maxInlineSize:frame}}>{specimen(cfg,set,revision)}</div>:specimen(cfg,set,revision)}</Mount>
 }
 function jump(id:string){
  const target=document.getElementById(id)
  target?.focus({preventScroll:true})
  if(target)window.scrollBy(0,target.getBoundingClientRect().top-(document.getElementById('page-tools')?.getBoundingClientRect().bottom||0)-12)
 }
 return <><Tools><nav className="review-nav" aria-label="このページの章">{[['preview','Preview'],['variants','Variations'],['tokens','Tokens'],['relationships','Relationships']].map(([id,name])=><button key={id} aria-current={id===chapter?"location":undefined} onClick={()=>jump(id!)}>{name}</button>)}</nav></Tools>{bar}
 <section className="doc-section showcase" id="preview" tabIndex={-1}><h2>Preview</h2>
 <div className="picker review-controls">{layout.map(([label,values])=><label key={label}>{label}<select aria-label={label} value={cfg[label]} onChange={e=>choose(label,e.target.value)}>{values.map(v=><option key={v}>{v}</option>)}</select></label>)}
 <label>表示幅<select value={cfg.width==='custom'||viewports.some(v=>v.key===cfg.width)?cfg.width:'0'} onChange={e=>choose('width',e.target.value)}><option value="0">自動</option>{viewports.map(v=><option key={v.key} value={v.key}>{v.name+' · '+v.w}</option>)}<option value="custom">Custom（数値で指定）</option></select></label>
 {cfg.width==='custom'&&<label>幅（px）<input type="number" min={customWidth.min} max={customWidth.max} value={cfg.customWidth??'1024'} onChange={e=>choose('customWidth',e.target.value)}/></label>}
 <button onClick={()=>{set(defaults(key));reset(revision+1);}}>リセット</button></div>
 <div className="stage-live" style={{maxWidth:width||'100%'}} key={revision}>{preview(mode=>example(mode))}</div>
 {width>0&&<p className="stage-note">見本を置く枠の幅だけを {width}px にしています。画面の幅による切替（メディアクエリ）と高さは変わりません。</p>}
 {key==='Button'&&<p>{cfg.Variant==='Toggle'?'クリックすると選択と解除が切り替わります。':'操作結果は実行回数で確認できます。'}</p>}
 {!layout.length&&<p>{tip}</p>}
 </section>
 <section className="doc-section" id="variants" tabIndex={-1} data-format={format}><h2>Variations</h2>
 {layout.length>0&&<p>{tip}</p>}
 {preview(mode=><Comparison pick={kind=>{set({...cfg,Variant:kind,Weight:'標準'});reset(r=>r+1);requestAnimationFrame(()=>jump('preview'))}} item={key} stage={x=><Mount id={mode} flow>{x}</Mount>} render={c=>specimen(c,()=>{})}/>)}
 </section>
 <section className="doc-section" id="tokens" tabIndex={-1}><h2>Tokens</h2>
 <OwnerBook owner={key} b={b} t={t}/>
 </section>
 <Relationships owner={key}/></>
}
/** Icon Button の Navigation。帯（Function Bar）の上で現在地を移す。現在地を押し直しても外れない。 */
function RailSample(){
 const [at,go]=useState<string>('files'),names={summary:'概要',files:'資料',topics:'連絡'} as const
 return <div className="vs-band"><FunctionBar items={(['summary','files','topics'] as const).map(k=>({id:k,label:names[k],icon:k,current:at===k}))} select={go}/></div>
}
function OneRow({initial}:{initial:boolean}){
 const [on,set]=useState(initial)
 return <Row title="月次報告" supporting="資料 / 第1版" selected={on} select={()=>set(!on)}/>
}
/** 左の選択を保ったまま右のメニューを開閉でき、左右を別々に無効にできる。 */
function OneBulk({initial,off}:{initial:boolean;off?:string|undefined}){
 const [on,set]=useState(initial),[n,count]=useState(0)
 return <><SplitButton label="複数選択" menuLabel="選択操作" on={on} change={v=>{set(v);count(0)}} toggleDisabled={off==='左'} menuDisabled={off==='右'}
  items={[{label:'すべて選択',disabled:!on||n===3,run:()=>count(3)},{label:'選択解除',disabled:!on||!n,run:()=>count(0)}]}/><TextCount selected shown={n} total={3}/></>
}
function Catalog(){
 const saved=useRef(readView()).current
 const {bar,b,t:id,valid}=useAxes()
 const [choice,filter]=useState(saved.choice??'')
 const [query,search]=useState(saved.query??'')
 const isList=current==='Components'||current==='Patterns'
 useLayoutEffect(()=>{
  try{sessionStorage.setItem(viewKey,JSON.stringify({choice,query}))}catch{}
 },[choice,query])
 const list=entries.filter(x=>details?x===details:isPattern(x)===(current==='Patterns'))
 const groups=Object.entries(categories).filter(([cat])=>list.some(x=>x.category===cat))
 const visible=(x:Entry)=>(!choice||choice===x.category||choice===x.key)&&[x.name,x.key,pages.find(p=>p.id===x.key)?.lead].join(' ').toLowerCase().includes(query.trim().toLowerCase())
 function wide(item:Entry){return ['MainContent','Dependency','Board','Splitter','DiffViewer','Application','Timeline','TreeGrid','FilterBar','WorkTreeItem','WorkDependencyItem'].includes(item.key)}

 return <>
 {bar}
 <Tools>
 <input type="search" placeholder="名称・用途で検索" aria-label="名称・用途" value={query} onChange={e=>search(e.target.value)}/><label>分類・対象<select value={choice} onChange={e=>filter(e.target.value)}><option value="">すべて</option>{groups.map(([cat,title])=><optgroup key={cat} label={title}><option value={cat}>{title}すべて</option>{list.filter(x=>x.category===cat).map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>)}</select></label><button onClick={()=>{filter('');search('')}}>解除</button><small role="status">{list.filter(visible).length} / {list.length} 件</small>
 </Tools>
 {!list.some(visible)&&<p>条件に合う項目がありません。「解除」で全件を表示できます。</p>}
 {valid&&<BrandScope id={b} theme={id}>
 <div>
 {isList?groups.map(([cat,label])=>{
  const items=list.filter(x=>x.category===cat&&visible(x))
  return items.length>0&&<div key={cat}>{<h2 id={cat}>{label}<small className="total">{items.length}</small></h2>}
   <div className={(patternCategories as readonly string[]).includes(cat)?'spec-grid pairs':'spec-grid'}>{items.map(x=>{
    const link=<a href={'../'+x.path}>{x.name}</a>
    const lead=pages.find(p=>p.id===x.key)?.lead
    return <div id={x.key} key={x.key} className={'spec-card'+(wide(x)?' wide':'')}>
     <div className="sample-name">{link}</div><div className="sample-caption">{lead}</div><Showcase item={x} id={id}/>
    </div>
   })}</div></div>
 }):details?<Showcase item={details} id={id}/>:null}
 </div></BrandScope>}
 </>
}
createRoot(document.getElementById('gallery')!).render(<Gallery/>)
