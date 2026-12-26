import {useState,type ReactNode} from 'react'
import {List,ListItem,StateView,stateKinds,Table,ChangedFileItem,CommitHistoryItem,AttentionItem,changeKinds,Button,Text,Icon,Identifier,Badge,choose,type Selection,type StateKind,type ChangeKind,type Due,type ListItemVariant} from '@design'
// Collections の見本（Preview・Variations）。閲覧用の架空データ。0件の表示は State View を各 Collection の中に組み合わせて示す。
const noop=()=>{}
export const stateLabels:Record<StateKind,string>={Empty:'データなし',NoResults:'絞り込みで0件',Unselected:'未選択',Loading:'読込中',Failure:'取得失敗',Denied:'権限なし',Offline:'オフライン'}
const messages:Record<StateKind,[string,string,string]>={
 Empty:['資料はまだありません。','資料を追加すると、ここに表示されます。','資料を追加'],
 NoResults:['条件に一致する資料はありません。','検索語や絞り込みの条件を変えてください。','条件を解除'],
 Unselected:['資料を選択してください。','一覧から選ぶと、内容をここに表示します。',''],
 Loading:['資料を読み込んでいます。','完了するまで、表示している内容は変わりません。',''],
 Failure:['資料を取得できません。','接続を確認して、もう一度試してください。','再試行'],
 Denied:['この資料を見る権限がありません。','必要な場合は管理者に依頼してください。',''],
 Offline:['オフラインのため取得できません。','接続が戻ると再取得できます。','再試行']
}
/** 構成（文言のみ・説明つき・操作つき）ごとの State View。操作は意味が通る状態だけに置く。 */
export function stateSample(kind:StateKind,form:'文言のみ'|'説明つき'|'操作つき',act:()=>void=noop){
 const [message,description,action]=messages[kind]
 if(form==='操作つき'&&!action)return null
 return <StateView kind={kind} message={message} description={form!=='文言のみ'?description:undefined} action={form==='操作つき'?<Button onClick={act}>{action}</Button>:undefined}/>
}
export const stateForms=['文言のみ','説明つき','操作つき'] as const
const docs=[['展示企画書','企画 / 第2版'],['予算見積書','経理 / 第1版'],['搬入計画','会場 / 第3版']] as const
/** List Item の Variant ごとの代表の中身。Base は内部の並びを自由に置く例。 */
export function itemSample(v:ListItemVariant,i:number,selected:boolean|undefined,select?:()=>void,extra:{disabled?:boolean;state?:'hover'|'press'|'focus'}={}){
 const [name,where]=docs[i%3]!
 const common={selected,select:select??(selected===undefined?undefined:noop),...extra}
 return v==='Compact'?<ListItem key={i} variant="Compact" title={name} {...common}/>
  :v==='Detailed'?<ListItem key={i} variant="Detailed" overline={<>4月{10+i}日　<Identifier value={'ITEM-00018'+i}/></>} title={name} supporting={where} {...common}/>
  :v==='Base'?<ListItem key={i} variant="Base" {...common}><span style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><Text variant="BodyLarge" weight="Medium">{name}</Text><Badge variant="Dot" state={i?'Success':'Warning'}>{i?'完了':'確認待ち'}</Badge></span></ListItem>
  :<ListItem key={i} title={name} supporting={where} leading={<Icon variant="Small" icon="files"/>} chevron {...common}/>
}
/** List Item の Preview。同じ Variant の行を並べ、押した行を選ぶ（単一選択）。 */
export function ListItemPreview({variant}:{variant:ListItemVariant}){
 const [picked,set]=useState(0)
 return <div style={{inlineSize:'min(360px, 100%)'}}><List label="資料">{docs.map((_,i)=>itemSample(variant,i,picked===i,()=>set(i)))}</List></div>
}
// 2つ目の群は読み取り専用（変更できない保管資料）。
const rules=[['共有資料',['会場図.pdf','配置図.pdf','案内状.docx']],['保管資料',['2025年度の報告書.pdf','過去の配置図.pdf','議事録の控え.docx']]] as const
/** List の Preview。Primary は一つの並び、Section はグループの並び。選択の方式・表示（通常・0件）は利用側の指定として切り替える。 */
export function ListPreview({variant,mode,shown}:{variant:'Primary'|'Section';mode:string;shown:string}){
 const [picked,set]=useState<Selection>({group:'a',ids:[]}),[query,find]=useState(shown==='絞り込みで0件'?'該当なし':''),[closed,close]=useState<boolean[]>([false,false])
 const multi=mode==='複数',none=mode==='選択なし'
 const pick=(group:string,id:string)=>(e:{ctrlKey:boolean;metaKey:boolean})=>set(choose(picked,group,id,multi||e.ctrlKey||e.metaKey))
 const selected=(group:string,id:string)=>none?undefined:picked.group===group&&picked.ids.includes(id)
 const empty=shown==='データなし'
 const reset=<StateView kind="NoResults" message="条件に一致する資料はありません。" action={<Button onClick={()=>find('')}>条件を解除</Button>}/>
 if(variant==='Primary'){
  const items=empty?[]:docs.filter(d=>d[0].includes(query))
  return <div style={{inlineSize:'min(360px, 100%)'}}><List label="資料" empty={empty?stateSample('Empty','説明つき'):reset}>
   {items.map(([name,where])=><ListItem key={name} title={name} supporting={where} selected={selected('a',name)} select={none?undefined:pick('a',name)}/>)}</List></div>
 }
 return <div style={{inlineSize:'min(360px, 100%)'}}><List label="資料の分類" variant="Section" sections={rules.map(([name,list],i)=>{
  const all=empty&&!i?[]:list as readonly string[],items=all.filter(r=>r.includes(query))
  return {id:name,name,count:{shown:items.length,total:all.length},collapsed:closed[i],toggle:()=>close(closed.map((v,j)=>j===i?!v:v)),
   extra:i?<><Icon variant="XSmall" icon="lock"/><Text variant="BodySmall">読み取り専用</Text></>:undefined,
   empty:all.length?reset:<StateView kind="Empty" message="共有資料はありません。"/>,
   children:items.map(r=><ListItem key={r} variant="Compact" title={<Text variant="MonoSmall">{r}</Text>} selected={selected(name,r)} select={none?undefined:pick(name,r)}/>)}})}/></div>
}
/** List の Variations。Variant を行、0件の場面を列にする（Section だけにある場面は Primary で成り立たない）。 */
export const listScenes=['通常','データなし','絞り込みで0件','グループの一部が0件'] as const
export function listSample(variant:'Primary'|'Section',scene:string){
 if(variant==='Primary'&&scene==='グループの一部が0件')return null
 const none=scene==='データなし',filtered=scene==='絞り込みで0件'
 const reset=<StateView kind="NoResults" message="条件に一致する資料はありません。" action={<Button>条件を解除</Button>}/>
 if(variant==='Primary')return <div style={{inlineSize:200}}><List label="資料" empty={none?<StateView kind="Empty" message="資料はまだありません。"/>:reset}>{none||filtered?[]:docs.slice(0,2).map(([name,where],i)=><ListItem key={name} title={name} supporting={where} selected={!i} select={noop}/>)}</List></div>
 return <div style={{inlineSize:200}}><List label="資料の分類" variant="Section" sections={rules.map(([name,list],i)=>{
  const all=none&&!i||scene==='グループの一部が0件'&&!i?[]:list.slice(0,2) as readonly string[]
  return {id:name,name,count:{shown:filtered?0:all.length,total:all.length},toggle:noop,
   empty:filtered&&all.length?reset:<StateView kind="Empty" message="共有資料はありません。"/>,
   children:filtered?[]:all.map((r,n)=><ListItem key={r} variant="Compact" title={<Text variant="MonoSmall">{r}</Text>} selected={!i&&!n} select={noop}/>)}})}/></div>
}
/** Table の 0件。見出しの行は残し、本文の位置に State View を置く。 */
export const tableScenes=['通常','データなし','絞り込みで0件'] as const
export function tableSample(scene:string){
 const rows=scene==='通常'?[{id:'a',cells:['展示企画書','企画','第2版']},{id:'b',cells:['予算見積書','経理','第1版']}]:[]
 return <div style={{inlineSize:260}}><Table label="資料" headers={['名前','担当','版']} rows={rows} empty={scene==='データなし'?<StateView kind="Empty" message="資料はまだありません。"/>:<StateView kind="NoResults" message="条件に一致する資料はありません。" action={<Button>条件を解除</Button>}/>}/></div>
}
export const kindList=Object.keys(changeKinds) as ChangeKind[]
export const kindLabel=(k:ChangeKind)=>changeKinds[k][0]+' '+changeKinds[k][1]
const paths=['src/diff/render.ts','tests/initial.spec.ts','04_UI/Design_System/Components/ListItem/ListItem.tsx','README.md']
/** Changed File Item の Preview。種別を切り替え、行を選ぶ。 */
export function ChangedFilePreview({kind}:{kind:ChangeKind}){
 const [picked,set]=useState(0)
 return <div style={{inlineSize:'min(360px, 100%)'}}><List label="変更">{paths.map((p,i)=><ChangedFileItem key={p} kind={i?kindList[(kindList.indexOf(kind)+i)%kindList.length]!:kind} path={p} lines={i===1?{added:12,removed:3}:undefined} selected={picked===i} select={()=>set(i)}/>)}</List></div>
}
const commits=[['CHG-000083 の照合結果を反映','山田','4月12日 10:20','a1b2c3d'],['一覧の行の高さを揃え、長い件名が折り返したときも履歴の線をつなげる','佐藤','4月11日 18:05','e4f5a6b'],['初期構成','山田','4月10日 09:00','c7d8e9f']] as const
export function CommitPreview(){
 const [picked,set]=useState(0)
 return <div style={{inlineSize:'min(360px, 100%)'}}><List label="コミット">{commits.map(([t,a,w,id],i)=><CommitHistoryItem key={id} title={t} author={a} when={w} id={id} selected={picked===i} select={()=>set(i)}/>)}</List></div>
}
export const dues:Record<Due,string>={Overdue:'期限切れ',Today:'今日',Later:'それ以降'}
// 判断待ちは対象の ID だけ、宿題は宿題の ID ← 元の議題の ID と依頼元を持つ。遷移する行（判断待ち）だけ Chevron を出す。
type Task={due:Due;deadline:string;references:readonly string[];title:string;requester?:string;supporting?:string;chevron:boolean}
const tasks:Task[]=[{due:'Overdue',deadline:'4月10日 期限切れ',references:['OBJ-000021'],title:'公開前の確認を終える',supporting:'判断待ち · 担当 山田',chevron:true},
 {due:'Today',deadline:'今日 17:00',references:['TOPIC-000012 / 宿題 #2','TOPIC-000012 / 議題 1'],title:'会場図の最終版を共有する',requester:'佐藤',chevron:false},
 {due:'Later',deadline:'4月18日',references:['TOPIC-000013 / 宿題 #1','TOPIC-000013 / 議題 3'],title:'次回の会議資料を準備する',requester:'山田',chevron:false}]
const attention=(t:Task,selected:boolean,select:()=>void)=><AttentionItem key={t.references[0]} due={t.due} deadline={t.deadline} references={t.references} title={t.title} supporting={t.supporting} requester={t.requester} chevron={t.chevron} selected={selected} select={select}/>
export function AttentionPreview(){
 const [picked,set]=useState(0)
 return <div style={{inlineSize:'min(360px, 100%)'}}><List label="判断待ち・宿題">{tasks.map((t,i)=>attention(t,picked===i,()=>set(i)))}</List></div>
}
/** kind は判断待ち（遷移する行）か宿題（依頼元・元の議題の参照）。期限の段階だけを入れ替える。 */
export function attentionSample(due:Due,selected:boolean,kind:'decision'|'action'='decision'){
 const t=tasks[kind==='decision'?0:1]!
 return <div style={{inlineSize:240}}>{attention({...t,due,deadline:tasks.find(x=>x.due===due)!.deadline},selected,noop)}</div>
}
/** pair は高さの違う2件を続け、行と行の間で縦線が切れないことを示す。 */
export const commitSample=(selected:boolean,pair:boolean)=><div style={{inlineSize:220}}><List label="コミット">{(pair?[commits[1],commits[0]]:[commits[0]]).map(([t,a,w,id],i)=><CommitHistoryItem key={id} title={t} author={a} when={w} id={id} selected={selected&&!i} select={noop}/>)}</List></div>
export const fileSample=(kind:ChangeKind,selected:boolean,disabled:boolean)=><div style={{inlineSize:200}}><ChangedFileItem kind={kind} path="src/diff/render.ts" lines={{added:12,removed:3}} selected={selected} select={noop} disabled={disabled}/></div>
export const itemCell=(v:ListItemVariant,selected:boolean,disabled:boolean):ReactNode=><div style={{inlineSize:184}}>{itemSample(v,0,selected,noop,{disabled})}</div>
export {stateKinds}
