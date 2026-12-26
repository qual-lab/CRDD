import * as D from '@design'
import {useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import type {Key} from './catalog.ts'
import {CodeSample,MarkdownSample,ImageSample} from './viewers.tsx'

const records=[{id:'a',label:'変更を共有'},{id:'b',label:'関係者に報告'},{id:'c',label:'完了済み',disabled:true}]
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#005862"/><path d="M20 80L110 65 155 70 300 22" fill="none" stroke="white" stroke-width="3"/></svg>')
export function Examples({item,alternate=false,sample}:{item:Key;alternate?:boolean;sample?:string|undefined}){
 // 実行モニター（Custom）の行の題名。汎用の部品の見本には使わない。
 const summary=alternate?'差分の初期描画を短縮し、変更されたすべての資料を確認する':'差分の初期描画を短縮'
 // 汎用の部品の見本の本文。業務の意味を持たない一般の題材にする。
 const note=alternate?'月次報告・議事録・添付資料を確認し、次の会議までに担当者へ共有する':'月次報告・議事録・添付資料'
 const [selected,select]=useState(item==='FunctionBar'?(alternate?'files':'summary'):alternate?(item==='TitleBar'?'b':'広報室'):'企画室'),[n,count]=useState(alternate?10:0),[value,set]=useState(alternate?(item==='Menu'?'a':'資料') :''),[picked,pick]=useState(alternate?[]:['a'])
 const [hide,fold]=useState(alternate),[view,display]=useState<D.Display>('both')
 const group=useId()
 const field=<D.FormField label="表示名" required description="一覧に表示する名前" error={value.trim()?'':'名前を入力してください'}>{props=><D.TextField {...props} label="表示名" value={value} set={set}/>}</D.FormField>
 const choose=(key:string)=>()=>select(key)
 const bar=<><D.Button onClick={()=>count(n+1)}>更新</D.Button><span className="grow"/><D.Badge>変更 {n}</D.Badge></>
 const groups=[<D.Button key="r" onClick={()=>count(n+1)}>更新</D.Button>,<><D.Button onClick={()=>count(n+1)}>すべて選択</D.Button><D.Button disabled={!n} onClick={()=>count(0)}>選択を解除</D.Button></>]
 const [runs,chooseRuns]=useState<MonitorSample>(monitorSamples.includes(sample as MonitorSample)?sample as MonitorSample:'通常')
 // 見本は行き先の画面へつながっていない。選んだ行の作業領域・Task・試行を表示するだけ。
 // 狭幅の形は置き場所の Title Bar と同じ値に合わせる（内容の場面とは連動させない）。
 const monitor=(narrow:boolean)=><D.ExecutionMonitor narrow={narrow} repository="Atlas" workspaces={monitorSpaces} current="ui-perf" source={monitorSource(runs,summary)} shown={runs==='通常'?'atm184-2':undefined}
  note="閲覧できる実行のみ。見本では行き先の画面へ移らず、選んだ行を下に示します。" open={t=>set('選んだ行：作業領域 '+t.workspace+' · Task '+t.task+' · 試行 '+t.attempt+'（見本は未接続）')}/>
 switch(item){
 case 'Link':return <D.Link href="#gallery">見本の先頭へ</D.Link>
 case 'Image':return <D.Image variant="Contain" src={image} width={alternate?120:240} alt="進捗の推移"/>
 case 'ImageViewer':return <ImageSample/>
 case 'FormGroup':return <D.FormGroup label="ユーザー情報">{field}<D.TextField label="所属" value={selected} set={select}/></D.FormGroup>
 case 'FormField':return field
 case 'CheckboxGroup':return <D.CheckboxGroup label="当日の持ち物" options={records} selected={picked} change={pick}/>
 case 'RadioButton':return <>{records.map(o=><D.RadioButton key={o.id} {...o} name={group} checked={value===o.id} change={set}/>)}</>
 case 'Table':return <D.Table label="担当と状態" headers={['担当','対応','状態']} rows={records.slice(0,alternate?1:3).map(o=>({id:o.id,cells:[o.id.toUpperCase(),o.label,o.disabled?'完了':'未完了']}))}/>
 case 'Container':case 'Divider':return <D.Container wrap direction={alternate?'Vertical':'Horizontal'} align={alternate?'Start':'Center'}>担当分<D.Divider variant={alternate?'Horizontal':'Vertical'}/>依頼分{bar}</D.Container>
 case 'ScrollBar':return <div style={{height:145,display:'flex'}}><D.Container scroll="Vertical" direction="Vertical" align="Start" height="Fill" label="準備の項目">{Array.from({length:alternate?25:2},(_,i)=><p key={i}>項目 {i+1} · 会場の候補と搬入の段取りを比べて、当日の配置図に反映する</p>)}</D.Container></div>
 case 'Accordion':return <D.Accordion items={records.map(o=>({id:o.id,title:o.label,body:note}))}/>
 case 'TitleBar':return <><Shelf>{narrow=><D.TitleBar narrow={narrow} functions={{items:functions.map(x=>({...x,current:x.id==='files'})),select:set}}
  leading={<D.Select variant="Plain" options={[{id:'a',name:'本館'},{id:'b',name:'西館 ・ 共同利用施設と貸出資料の確認窓口'}]} label="施設" value={selected==='b'?'b':'a'} change={select}/>}
  trailing={<><D.IconButton label="検索" onClick={()=>set('検索')}><D.Icon variant="Small" icon="search"/></D.IconButton><D.IconButton label="プロフィール" onClick={()=>set('プロフィール')}><D.Avatar variant="Small" initials="YK"/></D.IconButton></>}/>}</Shelf>{value&&<output>選んだ項目：{value}</output>}</>
 case 'FunctionBar':return <div style={{blockSize:300,display:'flex'}}><D.FunctionBar logo={<D.BrandImage variant="Large"/>} items={functions.map(x=>({...x,current:x.id===selected}))}
  secondary={[{id:'settings',label:'設定',icon:'settings',current:selected==='settings'}]} profile={<D.IconButton label="プロフィール" onClick={choose('profile')}><D.Avatar variant="Medium" initials="YK"/></D.IconButton>} select={select}/></div>
 case 'PageHeader':return <D.PageHeader title={<strong>展示会の準備</strong>} views={<D.Tabs label="表示" value={hide?'date':'list'} set={v=>fold(v==='date')} options={{list:'一覧',date:'日程'}}/>}
  actions={<><small role="status">更新 {n} 回</small><D.IconButton label="更新" onClick={()=>count(n+1)}><D.Icon variant="Small" icon="refresh"/></D.IconButton>
  <D.IconButton label={view==='both'?'詳細を閉じる':'詳細を開く'} onClick={()=>display(view==='both'?'list':'both')}><D.Icon variant="Small" icon={view==='both'?'close-detail':'open-detail'}/></D.IconButton>
  <D.IconButton label="別タブで開く" onClick={()=>set('別タブで開く')}><D.Icon variant="Small" icon="detach"/></D.IconButton></>}/>
 case 'ToolBar':return <D.ToolBar label="資料の操作" groups={groups} end={<D.Badge>選択 {n}</D.Badge>}/>
 case 'CodeViewer':return <CodeSample/>
 case 'MarkdownViewer':return <MarkdownSample/>
 case 'ExecutionMonitor':return <>{!sample&&<D.Select label="表示例" value={runs} set={v=>chooseRuns(v as MonitorSample)} options={Object.fromEntries(monitorSamples.map(x=>[x,x]))}/>}
  <D.Button onClick={()=>fold(!hide)}>{hide?'通常幅に戻す':'狭幅で操作'}</D.Button>
  <D.TitleBar narrow={hide} trailing={monitor(hide)}/>{value}</>
 // Main Content / Three Pane の見本（alternate で履歴なしから始める）。
 case 'MainContent':return <><div className="tools">
 <D.Button onClick={()=>fold(!hide)} disabled={view==='detail'}>{hide?'履歴を表示':'履歴を閉じる'}</D.Button>
 <D.Button onClick={()=>display(view==='both'?'list':'both')}>{view==='both'?'詳細を閉じる':'分割に戻す'}</D.Button>
 {view==='both'&&<D.Button onClick={()=>display('detail')}>詳細を全幅で表示</D.Button>}</div>
 <div style={{height:225}}><D.ThreePane display={view} hideFirst={hide}>
 <D.Container variant="Panel" label="履歴" header="履歴" align="Start"><D.Button onClick={()=>count(n+1)}>変更 {n+1}</D.Button></D.Container>
 <D.Container variant="Panel" label="変更" header="変更" align="Start"><D.Button onClick={()=>set('資料 '+n)}>資料 {n}</D.Button></D.Container>
 <D.Container variant="Panel" label="差分" header="差分">{value||'資料を選択'}</D.Container>
 </D.ThreePane></div></>
 default:return null
 }
}
/** 実行モニターの表示例。件数を数えるのは取得できた（Ready）ときだけで、取得中・取得不能・閲覧範囲外は 0 件にしない。 */
export const monitorSamples=['通常','実行中のみ','判断待ちのみ','0件','取得中','取得不能','閲覧範囲外'] as const
type MonitorSample=typeof monitorSamples[number]
const monitorSpaces=[{key:'main',name:'メイン'},{key:'ui-perf',name:'ui-perf'}]
const run=(key:string,workspace:string,task:number,attempt:number,title:string,state:D.ExecutionState,ai:string,phase:string,elapsed:string):D.ExecutionRun=>
 ({key,workspace,task:{key:'task'+task,display:'TSK-000'+task},attempt:{key:'atm'+task+'-'+attempt,display:'ATM-00000'+attempt},title,state,ai,phase,elapsed})
function monitorSource(sample:MonitorSample,summary:string):D.ExecutionSource{
 if(sample==='取得中')return {status:'Loading'}
 if(sample==='取得不能')return {status:'Failure'}
 if(sample==='閲覧範囲外')return {status:'Denied'}
 const runs=[run('r1','ui-perf',184,2,summary,'Waiting','Claude','レビュー','12分'),run('r2','ui-perf',223,1,'権限照合','Running','Codex','編集','4分'),run('r3','main',231,1,'配布物照合','Running','Codex','是正','38分')]
 return {status:'Ready',runs:sample==='0件'?[]:sample==='実行中のみ'?runs.filter(r=>r.state==='Running'):sample==='判断待ちのみ'?runs.filter(r=>r.state==='Waiting'):runs}
}
/** Variations の一つの見本。帯（Title Bar）の上に入口を置き、open のときは一覧を開いたまま並べる。見本は行き先へ未接続。 */
// 開いた状態（pinned）は一覧を流れの中に置くため、入口の下へ右端を揃えて積み、見本の枠からはみ出さない（他の部品の pinned の見本と同じ組み方）。
export const monitorCell=(sample:MonitorSample,open:boolean)=><div style={{inlineSize:open?460:300}}><D.TitleBar trailing={<div style={{display:'inline-flex',flexDirection:'column',alignItems:'flex-end'}}><D.ExecutionMonitor repository="Atlas" workspaces={monitorSpaces} current="ui-perf" source={monitorSource(sample,'差分の初期描画を短縮')} pinned={open} open={()=>{}}/></div>}/></div>
// 汎用の部品の見本なので、機能の名前は業務の意味を持たない一般の名前にする（Workbench の機能名を使わない）。
const functions=[{id:'summary',label:'概要',icon:'summary'},{id:'files',label:'資料',icon:'files'},{id:'topics',label:'連絡',icon:'topics'}] as const
/** 置いた幅に応じて狭い幅の表示へ切り替える見本の枠。どの幅を狭いとするかは利用側が決める（見本は 640px 未満）。 */
function Shelf({children}:{children:(narrow:boolean)=>ReactNode}){
 const box=useRef<HTMLDivElement>(null),[narrow,set]=useState(false)
 useLayoutEffect(()=>{const ro=new ResizeObserver(([e])=>{if(e)set(e.contentRect.width<640)});ro.observe(box.current!);return ()=>ro.disconnect()},[])
 return <div ref={box}>{children(narrow)}</div>
}
