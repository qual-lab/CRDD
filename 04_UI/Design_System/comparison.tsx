import {Examples} from './examples.tsx'
import {useState,useRef,useLayoutEffect,type ReactNode} from 'react'
import {MainContent,Application,PageHeader,SplitPane,IconButton,Icon,Avatar,Breadcrumb,Button,Menu,MenuItem,Checkbox,Select,DateField,Popover,RadioGroup,TabsAnchor,SegmentedControl,SplitButton,Tabs,TabPanel,TextField} from '@design'
import {useDestructiveAction} from './dialogs.tsx'
import type {Key} from './catalog.ts'

const contexts=[{id:'main',name:'本館'},{id:'west',name:'西館 ・ 共同利用施設と貸出資料の確認窓口'},{id:'east',name:'東館（休止）',disabled:true}]
const measures={day:'日',week:'週'},widths={s:'小',m:'中',l:'大'},objects={goal:'展示品',task:'備品'}
function Segments(){
 const [unit,mode]=useState<'day'|'week'>('day'),[column,width]=useState<'s'|'m'|'l'>('m'),[kind,view]=useState<'goal'|'task'>('goal')
 return <div className="choices">
 <div>日程の単位<SegmentedControl label="日程の単位" value={unit} options={measures} change={mode}/></div>
 <div>名称列の幅<SegmentedControl variant="Compact" label="名称列の幅" value={column} options={widths} change={width} disabled={['l']}/></div>
 <div>表示対象<SegmentedControl label="表示対象" value={kind} options={objects} change={view}/></div>
 <output>{measures[unit]}ごと・列幅 {widths[column]}・{objects[kind]}を表示</output>
 </div>
}
function Checks(){
 const [chosen,set]=useState(true),[count,notify]=useState(0),[second,other]=useState(false)
 return <><Checkbox label="前回の確認事項を引き継ぐ" checked={chosen} change={v=>{set(v);notify(count+1)}}/>
 <Checkbox label="別の担当者が記録した長い名前の調査項目も次の会議の議題に含める" checked={second} change={other}/>
 <Checkbox label="対応済み（選択不可）" checked={false} change={()=>{}} disabled/>
 <Checkbox label="確認資料を添える" checked={false} change={()=>{}} disabled error="参照できる資料がありません"/>
 <output>先頭の項目：{chosen?'選択':'未選択'}　通知 {count} 回</output></>
}
function Radios({alt=false}:{alt?:boolean}={}){
 const [value,set]=useState<string|null>(alt?'a':null),[missing,remove]=useState(false)
 const items=[{id:'a',label:'第1版',description:'公開済み'},{id:'b',label:'第2版・校正と図版の差し替えを反映した確認用の版'},{id:'c',label:'第3版（非公開）',disabled:true}]
 return <><RadioGroup label="確認する版" options={items.slice(missing?1:0)} value={value} change={set}/>
 <Button onClick={()=>{remove(!missing);if(!missing&&value==='a')set('removed')}}>{missing?'候補を戻す':'第1版を候補から外す'}</Button></>
}
function Dates(){
 // 入力の値はそのまま入力欄が持つ。確定・取消の操作は置き場所（フォーム）が持つので、見本には置かない。
 const [date,set]=useState(''),[time,change]=useState('2026-04-03T10:00')
 return <div className="choices">
 <DateField label="期限（任意）" value={date} change={set}/>
 <DateField label="開始" variant="DateTime" region="日本時間" value={time} required change={change} error={time?'':'日時を入力してください'}/>
 <DateField label="記録日（読取専用）" value="2026-03-31" readOnly change={()=>{}}/>
 </div>
}
function Picker(){
 const [id,set]=useState('main'),[msg,show]=useState('')
 return <div className="tools"><small>施設</small><Select variant="Plain" label="施設" value={id} options={contexts} change={v=>{set(v);show('対象を変更')}} manage={()=>show('管理を開く ・ 対象は変更なし')}/>
 <small>参照先</small><Select variant="Plain" label="参照先" value="east" options={contexts.map(x=>({...x,disabled:true}))} change={()=>{}}/>
 <output>{msg}</output></div>
}
/** Application の見本。Base は上・横の帯と主領域の配置だけを空の帯で示し、Workbench は Title Bar・Function Bar・ロゴを入れて完成させる。 */
export function ShellExample({alt=false,base=false}:{alt?:boolean;base?:boolean}={}){
 const [area,navigate]=useState(alt?'messages':'records'),[context,change]=useState('main'),[version,refresh]=useState(1)
 const box=useRef<HTMLDivElement>(null),[narrow,set]=useState(false)
 useLayoutEffect(()=>{
  const ro=new ResizeObserver(([entry])=>{if(entry)set(entry.contentRect.width<640)})
  ro.observe(box.current!)
  return ()=>ro.disconnect()
 },[])
 const areas={records:'資料',messages:'連絡'} as const
 const [view,show]=useState<'list'|'both'|'detail'>('both'),effective=narrow&&view==='both'?'list':view
 const items=(Object.keys(areas) as (keyof typeof areas)[]).map(id=>({id,label:areas[id],current:id===area}))
 // 画面名・施設・更新・詳細の開閉・別タブの値と処理はこの見本（利用側）が持ち、Application は配置と狭い幅の切替だけを持つ。
 if(base)return <div ref={box}><Application variant="Base" narrow={narrow} label="主領域" titleBar={<div className="zone-top shell-slot">上の帯</div>} functionBar={<div className="zone-side shell-slot">横の帯</div>}><div className="shell-slot">主領域（Main Content）</div></Application></div>
 // Workbench は中身（施設の選択と機能の一覧）だけを渡し、Title Bar・Function Bar・ロゴ・狭い幅のメニューは Application が組み立てる。
 return <div ref={box}><Application variant="Workbench" narrow={narrow} label={areas[area as keyof typeof areas]}
 titleBarContent={{leading:<Select variant="Plain" label="施設" options={contexts} value={context} change={change}/>}}
 functionBarContent={{items:items.map(x=>({...x,icon:x.id==='records'?'files' as const:'topics' as const})),secondary:[{id:'settings',label:'設定',icon:'settings'}],
  profile:{id:'profile',label:'プロフィール',content:<Avatar variant="Medium" initials="SK"/>},select:id=>{if(id in areas)navigate(id)}}}>
 <MainContent header={<PageHeader title={<strong>{areas[area as keyof typeof areas]}</strong>} actions={<><IconButton label="更新" onClick={()=>refresh(version+1)}><Icon variant="Small" icon="refresh"/></IconButton>
  {!narrow&&<>{view==='detail'?<span style={{width:'var(--control)'}}/>:<IconButton label={view==='both'?'詳細を閉じる':'詳細を開く'} onClick={()=>show(view==='both'?'list':'both')}><Icon variant="Small" icon={view==='both'?'close-detail':'open-detail'}/></IconButton>}
  <IconButton label="別タブで開く" onClick={()=>window.open(new URL(document.body.dataset.part?'application.html':'Patterns/Application/application.html',location.href),'_blank','noopener')}><Icon variant="Small" icon="detach"/></IconButton></>}</>}/>}>
 <SplitPane display={effective}>
  <div><Button onClick={()=>show(narrow?'detail':'both')}>{area==='records'?'春の展示会 · 会場図':'展示品の搬入時刻について'}</Button></div>
  <div><div className="tools"><strong>詳細</strong><span className="grow"/>{narrow?<Button onClick={()=>show('list')}>一覧へ</Button>:<IconButton label={view==='detail'?'分割に戻す':'詳細を全幅で表示'} onClick={()=>show(view==='detail'?'both':'detail')}><Icon variant="Small" icon={view==='detail'?'split':'maximize'}/></IconButton>}</div>
   <p>{contexts.find(x=>x.id===context)?.name} ／ {areas[area as keyof typeof areas]}</p><p>{area==='records'?'受付と休憩スペースは北口に設置します。':'午前9時に東口へ集合してください。'}</p><p>更新 {version} 回目</p></div>
 </SplitPane></MainContent>
 </Application></div>
}
function Removal(){
 const [ok,permit]=useState(true),[done,finish]=useState(false)
 const {ask,dialog}=useDestructiveAction(ok)
 return <><div className="tools"><Button variant="danger" disabled={done} onClick={()=>ask({
 title:'西館の登録を解除しますか？',loss:'一覧の登録だけを解除します。保管済みの資料は残ります。',action:'登録解除',matchName:'西館',run:()=>finish(true)
 })}>西館の登録解除</Button><Checkbox label="解除を許可" checked={ok} change={permit}/>
 {done&&<><output>登録を解除しました</output><Button onClick={()=>finish(false)}>例を初期化</Button></>}</div>{dialog}</>
}
export function More({item,alt=false}:{item:Key;alt?:boolean}){
 const [selected,pick]=useState(alt?'C':'B'),[note,edit]=useState('')
 switch(item){
 case 'SegmentedControl':return <Segments/>
 case 'Checkbox':return <Checks/>
 case 'RadioGroup':return <Radios alt={alt}/>
 case 'DateField':return <Dates/>
 case 'Tabs':return <TabsPreview/>
 case 'Breadcrumb':return <FolderPath/>
 case 'Menu':return <Menus/>
 case 'Avatar':return <div className="tools"><Avatar initials="YN"/> 山田 直 <Avatar initials="" label="名前未設定"/><span style={{background:'var(--chrome)',padding:8}}><Avatar initials="佐藤" label="佐藤"/></span></div>
 case 'Popover':return <div className="tools"><Popover label="確認中の作業" trigger={props=><Button {...props}>状況を見る</Button>}>{close=><><p>{alt?'確認中の資料が2件あります。資料一覧で内容と提出期限を確認してください。':'確認中 2 件'}</p><Button onClick={close}>閉じる</Button></>}</Popover><TextField label="メモ" value={note} set={edit}/></div>
 case 'Select':return <Picker/>
 case 'Application':return <ShellExample alt={alt}/>
 case 'Dialog':return <Removal/>
 default:return <Examples item={item}/>
 }
}
export function Compare(){
 const [on,set]=useState(false),[multi,toggle]=useState(false),[value,go]=useState<'items'|'log'>('items'),[n,count]=useState(0)
 return <div className="compare">
 <section><b>表示条件を即時変更</b><Segments/></section>
 <section><b>表示を切り替える</b><Tabs label="表示" value={value} options={{items:'一覧',log:'履歴'}} set={go} panel="compare-tabs"/><TabPanel id="compare-tabs" value={value}><output>{value==='items'?'現在の対象':'過去の操作'}</output></TabPanel></section>
 <section><b>押下状態を維持する</b><div className="tools"><Button behavior="Toggle" on={on} change={set}>折り返し</Button>
 <SplitButton label="複数選択" menuLabel="選択操作" on={multi} change={v=>{toggle(v);count(0)}} items={[{label:'すべて選択',disabled:!multi,run:()=>count(3)},{label:'選択解除',disabled:!multi||!n,run:()=>count(0)}]}/>
 <output>{n} / 3 件選択</output></div></section>
 <section><b>候補を一件選ぶ</b><Radios/></section>
 </div>
}
/** Tabs の Preview。Primary は図柄付き4項目（表示の切替）と文字だけ5項目（資料の表示）、Anchor は長さの違う4節（詳細内の節移動）。 */
function TabsPreview(){
 const [view,setView]=useState<'tree'|'date'|'board'|'graph'>('tree'),[page,setPage]=useState<'tree'|'review'|'log'|'subs'|'ignore'>('tree')
 const views={tree:{label:'階層',icon:'hierarchy'},date:{label:'日程',icon:'schedule'},board:{label:'ボード',icon:'board'},graph:{label:'依存関係',icon:'dependency'}} as const
 const pages={tree:'一覧',review:'確認待ち',log:'履歴',subs:'添付',ignore:'保管'}
 const lines=(n:number,text:string)=>Array.from({length:n},(_,i)=><p key={i}>{text}（{i+1}）</p>)
 return <div style={{display:'grid',gap:20,minWidth:0}}>
  <section><Tabs label="表示の切替" value={view} set={setView} options={views} panel="tabs-view"/><TabPanel id="tabs-view" value={view}><output>{views[view].label}で表示中</output></TabPanel></section>
  <section><Tabs label="資料の表示" value={page} set={setPage} options={pages} panel="tabs-page"/><TabPanel id="tabs-page" value={page}><output>{pages[page]}を表示中</output></TabPanel></section>
  <TabsAnchor label="詳細内" sections={[
   {id:'summary',title:'概要',content:lines(4,'展示会の目的と背景')},
   {id:'schedule',title:'日程',content:lines(3,'準備と当日の日程')},
   {id:'venue',title:'会場',content:lines(6,'会場の配置と設備')},
   {id:'inquiry',title:'問い合わせ',content:lines(1,'問い合わせの窓口')}
  ]}/>
 </div>
}
/** Breadcrumb の Preview。ファイルの表示で、祖先を押すとその階層へ移る（URL は持たない）。最初の位置へ戻して試し直せる。 */
// 表示幅（1200・720・390・320px）ごとに畳む祖先の数が変わる深さと長さにする。
const startPath=['共有','資料','2026年度','春の展示会','会場と設営','配置図','改訂の記録','受付と休憩スペースの配置を見直した会場図の改訂版.pdf']
function FolderPath(){
 const [path,go]=useState(startPath)
 return <div style={{display:'grid',gap:12,minWidth:0}}>
  <Breadcrumb label="表示中の位置" parents={path.slice(0,-1).map((name,i)=>({name,select:()=>go(path.slice(0,i+1))}))} current={path.at(-1)!}/>
  <output>表示中：{path.join(' / ')}{path.length<startPath.length?'（フォルダー）':''}</output>
  <div><Button disabled={path.length===startPath.length} onClick={()=>go(startPath)}>最初の位置に戻す</Button></div>
  {/* 祖先が URL を持つページの階層は Link。見本では同じページ内の位置（#）へ移るだけにする。 */}
  <Breadcrumb label="ページの位置" parents={[{name:'資料',href:'#crumb-records'},{name:'2026年度',href:'#crumb-2026'}]} current="春の展示会の会場図と搬入の手順"/>
 </div>
}
/** Menu の Preview。押す側（Popover）から開き、上下・Home・End で無効を飛ばして移り、Enter で確定、Esc で閉じて押した操作へ戻る。 */
function Menus(){
 const [repo,setRepo]=useState('main'),[done,setDone]=useState('')
 const repos=[{id:'main',name:'本館',kind:'常設'},{id:'west',name:'西館',kind:'共同利用'},{id:'east',name:'東館（休止）',kind:'常設',disabled:true}]
 const open=(label:string,items:(close:()=>void)=>ReactNode)=><Popover label={label} trigger={props=><Button {...props}>{label} ▾</Button>}>{close=><Menu>{items(close)}</Menu>}</Popover>
 return <div style={{display:'grid',gap:12,minWidth:0}}><div className="tools">
  {open('一括操作',close=><><MenuItem onClick={()=>{close();setDone('一括で承認')}}>一括で承認</MenuItem><MenuItem disabled>一括で差し戻す</MenuItem><MenuItem onClick={()=>{close();setDone('選択を解除')}}>選択を解除</MenuItem></>)}
  {open('施設',close=><><MenuItem icon="settings" next onClick={()=>{close();setDone('施設を管理')}}>施設を管理</MenuItem>
   {repos.map(r=><MenuItem key={r.id} current={r.id===repo} supplement={r.kind} disabled={r.disabled} onClick={()=>{close();setRepo(r.id);setDone(r.name+' を選択')}}>{r.name}</MenuItem>)}</>)}
  {open('全て無効',()=><><MenuItem disabled>一括で承認</MenuItem><MenuItem disabled>一括で差し戻す</MenuItem></>)}
 </div><output>{done?'実行：'+done:'まだ実行していません'}</output></div>
}
