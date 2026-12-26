// 計画と作業の組立検証。trial.27 の標準データ（Atlas / ui-perf）を、Design System の部品だけで組み立てる。
// 部品の見た目と操作は Design System が持ち、ここでは業務の値・文言・初期条件と、左右の領域の枠だけを決める。
// 指定：?scene=explorer|timeline|board|graph|summary&theme=<テーマ>&w=<左の領域の幅を固定する場合のpx>
'use strict'
window.addEventListener('DOMContentLoaded',()=>{
 const D=window.Design,{React}=D,h=React.createElement,{useState,useRef,useEffect}=React
 const q=new URLSearchParams(location.search),scene=q.get('scene')||'explorer',theme=q.get('theme')||'default'
 const day=md=>{if(!md)return undefined;const [m,d]=md.split('/').map(Number);return Date.UTC(2026,m-1,d)/864e5}
 const md=n=>{const t=new Date(n*864e5);return (t.getUTCMonth()+1)+'/'+t.getUTCDate()}
 const today=day('12/23')
 // trial.27 work-sample.js の標準データ。表示用の識別子は trial.27 の表示に合わせる。
 const rows=[]
 const add=(kind,id,parent,name,state,owner,due,extra={})=>rows.push({kind,id,parent,name,state,owner,due,requires:[],attempt:1,...extra})
 add('Milestone','v1.8',null,'大容量差分をすぐにレビューできる','計画中','Yuki','12/24')
 add('Objective','OBJ-021','v1.8','大容量差分の表示を高速化','一時停止中','Yuki','12/23')
 add('Task','T-182','OBJ-021','計測条件を定義','完了','Ren','12/15')
 add('Task','T-186','OBJ-021','描画テストの自動化','完了','Mio','12/17')
 add('Task','T-184','OBJ-021','差分の初期描画を短縮','判断待ち','Mio','12/19',{requires:['T-182'],attempt:2})
 add('Task','T-185','OBJ-021','計測ログの共通化','完了','Mio','12/21')
 add('Task','T-189','OBJ-021','大容量差分の再検証','未試行','Ren','12/23',{requires:['T-184','T-185'],attempt:0})
 add('Task','T-190','OBJ-021','公開判断の材料を整理','未試行','Yuki','12/24',{requires:['T-189'],attempt:0})
 const group=(id,name,owner,items)=>{
  rows.push({id,kind:'Objective',parent:'v1.8',name,owner,due:'12/24',requires:[],state:items.every(x=>x[1]==='完了')?'実行終了':'進行中'})
  items.forEach(([title,state,key],i)=>rows.push({id:key,kind:'Task',parent:id,name:title,owner,state,requires:[],attempt:state==='未試行'?0:1,due:i<5?'12/22':'12/24'}))
 }
 group('OBJ-019','レビュー履歴の検索を改善','Mio',[['索引更新','完了','T-210'],['権限別検索','完了','T-211'],['期間指定','完了','T-212'],['作者指定','完了','T-213'],['検索語の強調','完了','T-214'],['並べ替え','完了','T-215'],['結果の保存','完了','T-216'],['検索履歴','完了','T-217']])
 group('OBJ-025','差分の共有リンクを整備','Ren',[['共有範囲の確認','完了','T-218'],['対象の固定','完了','T-219'],['リンク発行','完了','T-220'],['説明の追加','完了','T-221'],['期限指定','完了','T-222'],
  ['権限照合','実行中','T-223'],['表示検証','実行中','T-224'],['委任範囲の確認','判断待ち','T-225'],['接続先の検証','実行阻害','T-226'],['共有手順の確認','未試行','T-227']])
 group('OBJ-026','リリース手順を自動化','Kai',[['配布条件の整理','完了','T-228'],['識別子の確認','完了','T-229'],['署名確認','完了','T-230'],['配布物照合','実行中','T-231'],['手順の検証','実行中','T-232'],['手順の共有','未試行','T-233']])
 add('Milestone','v1.9',null,'チーム間での共有','計画中','Yuki','')
 add('Objective','OBJ-023','v1.9','共有時の表示を改善','未開始','Kai','')
 add('Task','T-201','OBJ-023','共有用の計測設定','未試行','Kai','12/23',{attempt:0})
 add('Task','T-202','OBJ-023','共有画面の描画検証','未試行','Mio','12/27',{requires:['T-201'],attempt:0})
 add('Milestone','Pilot',null,'試験導入の準備','計画中','Ren','')
 add('Objective','OBJ-024','Pilot','導入手順を整える','未開始','Ren','')
 add('Objective','OBJ-022',null,'レビュー通知を整理','調停終了','Kai','')
 add('Task','T-192','OBJ-022','通知の重複を除外','完了','Kai','12/18')
 add('Task','T-203',null,'依存関係の棚卸し','未試行','Kai','12/25',{attempt:0})
 const starts={'T-182':'11/30','T-184':'12/16','T-185':'12/15','T-189':'12/20','T-202':'12/23','OBJ-021':'12/12'}
 const display=id=>id==='v1.8'?'MLS-000001':id==='v1.9'?'MLS-000002':id==='Pilot'?'MLS-000003':id.replace(/^OBJ-0?(\d+)$/,(_,n)=>'OBJ-'+n.padStart(6,'0')).replace(/^T-(\d+)$/,(_,n)=>'TSK-'+n.padStart(6,'0'))
 const meaning={完了:'Success',実行終了:'Success',調停終了:'Success',実行中:'Accent',進行中:'Accent',計画中:'Accent',判断待ち:'Warning',一時停止中:'Warning',実行阻害:'Error',未試行:'Muted',未開始:'Muted'}
 const node=r=>({id:r.id,label:r.name,row:r,children:rows.filter(x=>x.parent===r.id).map(node)})
 const tree=rows.filter(r=>r.parent===null).map(node)
 const level=r=>r.kind
 const status=r=>h(D.Badge,{variant:'Dot',state:meaning[r.state]||'Neutral'},r.state)
 const open=rows.filter(r=>r.kind!=='Task'&&r.id!=='OBJ-019'&&r.id!=='OBJ-025'&&r.id!=='OBJ-026').map(r=>r.id)
 const count=r=>r.kind==='Milestone'?rows.filter(x=>x.parent===r.id).length+'件':r.kind==='Objective'?rows.filter(x=>x.parent===r.id).length+'件':r.attempt?'#'+String(r.attempt).padStart(2,'0'):'—'

 function Explorer({selected,select}){
  const columns=[
   {id:'name',label:'名称',render:v=>h(D.WorkTreeItem,{name:v.node.label,identifier:display(v.node.id),level:level(v.node.row)})},
   {id:'status',label:'状態',width:'112px',render:v=>status(v.node.row)},
   {id:'owner',label:'担当',width:'68px',hideBelow:560,render:v=>v.node.row.owner||'—'},
   {id:'due',label:'期限',width:'70px',hideBelow:395,render:v=>v.node.row.due||'—'},
   {id:'attempt',label:'試行',width:'54px',hideBelow:560,render:v=>count(v.node.row)}]
  const [expanded,change]=useState(open)
  return h(React.Fragment,null,
   h('div',{className:'frame-tools'},
    h(D.IconButton,{label:'すべて展開',onClick:()=>change(rows.filter(r=>rows.some(x=>x.parent===r.id)).map(r=>r.id))},h(D.Icon,{variant:'Small',icon:'expand-all'})),
    h(D.IconButton,{label:'すべて折り畳み',onClick:()=>change([])},h(D.Icon,{variant:'Small',icon:'collapse-all'}))),
   h('div',{className:'frame-panel'},h(D.TreeGrid,{label:'計画と作業',items:tree,columns,expanded,change,selected,select})))
 }
 function Timeline({selected,select}){
  return h(D.Timeline,{label:'計画と作業の日程',items:tree,defaultExpanded:open,selected,select,today,
   render:v=>{const r=v.node.row,s=day(starts[r.id]),e=day(r.due)
    const info=r.kind==='Milestone'?'到達 '+(r.due||'未設定'):s!==undefined&&e!==undefined?starts[r.id]+' – '+r.due:'期限 '+(r.due||'未設定')
    return h(D.WorkTreeItem,{name:r.name,identifier:display(r.id),level:level(r),status:{label:r.state,meaning:meaning[r.state]||'Neutral'},supplement:info})},
   schedule:n=>{const r=n.row,e=day(r.due),s=day(starts[r.id]);if(e===undefined)return null
    return r.kind==='Milestone'?{end:e,milestone:true}:s!==undefined&&s<=e?{start:s,end:e}:{end:e}}})
 }
 function Board({selected,select}){
  const [expanded,set]=useState(['判断待ち']),[kind,setKind]=useState('Task')
  const attention={'T-184':'Yuki の判断が必要','T-225':'Kai の確認待ち','T-189':'先行待ち'}
  const order=kind==='Task'?['未試行','実行中','判断待ち','実行阻害','完了']:['未開始','進行中','一時停止中','実行終了','調停終了']
  const lanes=order.map(s=>({id:s,title:s,
   empty:h(D.StateView,{kind:'Empty',message:'この状態の作業はありません。'}),
   items:rows.filter(r=>r.kind===kind&&r.state===s).map(r=>h(D.WorkCard,{key:r.id,identifier:display(r.id),name:r.name,meta:r.owner+'　'+(r.due||'期限未設定'),attention:attention[r.id],selected:selected===r.id,select:()=>select(r.id)}))}))
  return h(D.Board,{label:'状態ごとの作業',lanes,expanded,toggle:id=>set(e=>e.includes(id)?e.filter(x=>x!==id):[...e,id]),reveal:{lane:rows.find(r=>r.id===selected)?.state||'判断待ち',key:1},
   tools:h(D.SegmentedControl,{label:'表示する対象',value:kind,change:setKind,options:{Objective:'目標',Task:'タスク'}})})
 }
 // 依存は Milestone ＞ Objective のまとまりごとに置く。見出しは Tree Item の Base と Work Dependency Item、図は開いた Objective の下の Dependency。
 // 見出しの選択と開閉を分け、開閉と各図の位置・倍率は画面が持つ（閉じて開き直しても戻す）。
 const graphOpen=['v1.8','OBJ-021']
 const views=new Map()
 function Graph({selected,select,path,setPath}){
  const [expanded,change]=useState(graphOpen)
  // 倍率は図の外の1組の Zoom Control で、焦点・ポインターが入った図（目標）を操作する。各図の倍率・位置は図ごとに保つ。
  const handles=useRef(new Map()).current,[active,activate]=useState('OBJ-021'),[zooms,setZoom]=useState({})
  const z=zooms[active]||{value:100,min:25,max:200},activeName=(rows.find(r=>r.id===active)||{}).name||''
  const tasks=rows.filter(r=>r.kind==='Task')
  const groups=rows.filter(r=>r.kind!=='Task')
  const gnode=r=>({id:r.id,label:r.name,row:r,children:rows.filter(x=>x.parent===r.id&&x.kind!=='Task').map(gnode)})
  const items=groups.filter(r=>r.parent===null).map(gnode)
  const own=o=>tasks.filter(t=>t.parent===o)
  const trailOf=id=>{const out=[];let r=rows.find(x=>x.id===id);while(r&&r.parent){out.unshift(r.parent);r=rows.find(x=>x.id===r.parent)}return out}
  const sel=rows.find(r=>r.id===selected),trail=sel&&sel.kind==='Task'?trailOf(selected):undefined
  const wait=list=>list.filter(r=>r.state==='判断待ち').length
  const below=v=>{const r=v.node.row;if(r.kind!=='Objective')return undefined
   const list=own(r.id),ids=list.map(t=>t.id)
   const edges=list.flatMap(t=>t.requires.filter(p=>ids.includes(p)).map(p=>[p,t.id]))
   return h(D.Dependency,{label:r.name+'の依存',items:list.map(t=>({id:t.id,label:t.name,meta:h(React.Fragment,null,h(D.Identifier,{value:display(t.id)}),status(t))})),edges,
    selected,select,pathOnly:path,legend:null,memory:views,memoryId:r.id,empty:h(D.StateView,{kind:'Empty',message:'タスクはありません。'}),
    zoomTools:false,control:x=>{handles.set(r.id,x)},zoom:v=>setZoom(o=>({...o,[r.id]:v})),activate:()=>activate(r.id)})}
  const render=v=>{const r=v.node.row,objs=groups.filter(x=>x.parent===r.id),list=r.kind==='Milestone'?tasks.filter(t=>objs.some(o=>o.id===t.parent)):own(r.id),n=wait(list)
   // Milestone は終了した目標（実行終了・調停終了）の数、Objective は完了したタスクの数を進み具合にする（件数は値「done / total 単位」が兼ねる）。
   const unit=r.kind==='Milestone'?objs:list,done=r.kind==='Milestone'?objs.filter(o=>['実行終了','調停終了'].includes(o.state)).length:list.filter(t=>t.state==='完了').length
   return h(D.WorkDependencyItem,{identifier:display(r.id),name:r.name,level:r.kind,status:{label:r.state,meaning:meaning[r.state]||'Neutral'},
    count:r.kind==='Milestone'?objs.length+' 目標':list.length+' タスク',attention:n?'判断待ち '+n:undefined,
    progress:unit.length?{title:'完了',done,total:unit.length,unit:r.kind==='Milestone'?'目標':'タスク',tone:done===unit.length?'Success':undefined}:undefined})}
  return h(React.Fragment,null,h('div',{className:'frame-tools'},
    h(D.ExpansionControl,{label:'依存のまとまりの開閉',expand:()=>change(groups.map(r=>r.id)),collapse:()=>change([]),canExpand:groups.some(r=>!expanded.includes(r.id)),canCollapse:expanded.length>0}),
    h(D.ZoomControl,{label:'依存の表示倍率（'+activeName+'）',value:z.value,min:z.min,max:z.max,change:p=>{const x=handles.get(active);if(x)x.zoomTo(p)},fit:()=>{const x=handles.get(active);if(x)x.fit()}}),
    h('span',{className:'grow'}),h(D.Button,{on:path,change:setPath,behavior:'Toggle'},'先行・後続をたどる')),
   h('div',{className:'frame-panel frame-graph'},h(D.Tree,{label:'作業の依存',variant:'Base',items,expanded,change,selected,select,trail,
    folds:n=>n.row.kind==='Objective'&&own(n.id).length>0,render,below})),
   h(D.Legend,{label:'配線の凡例',variant:'Primary'},h(D.LegendItem,{variant:'Arrow',label:'選択したタスクの依存',active:true}),h(D.LegendItem,{variant:'Arrow',label:'その他の依存'})))
 }
 const states=['完了','実行中','判断待ち','実行阻害','未試行']
 const cssVar=name=>'var(--Semantic-Base-'+name+'-Color)'
 const statusSeries=[{id:'完了',label:'完了',color:cssVar('Functional-Success')},{id:'実行中',label:'実行中',color:cssVar('Accent-Default')},
  {id:'判断待ち',label:'判断待ち',color:cssVar('Functional-Warning')},{id:'実行阻害',label:'実行阻害',color:cssVar('Functional-Error')},{id:'未試行',label:'未試行',color:cssVar('Structural-Muted')}]
 function Summary(){
  const objectives=rows.filter(r=>r.kind==='Objective'&&r.parent==='v1.8')
  const tally=list=>Object.fromEntries(states.map(s=>[s,list.filter(r=>r.state===s).length]))
  const data=objectives.map(o=>({id:o.id,label:o.name,values:tally(rows.filter(r=>r.parent===o.id))}))
  const all=tally(rows.filter(r=>r.kind==='Task'&&objectives.some(o=>o.id===r.parent)))
  const points=['12/16','12/17','12/18','12/19','12/20','12/21','12/22','12/23','12/24'].map((x,i)=>({x,values:{plan:[3,10,20,30,42,55,68,80,100][i],actual:i<=6?[2,7,15,24,33,51,68][i]:null}}))
  const series=[{id:'plan',label:'計画',dashed:true},{id:'actual',label:'実績',until:6}]
  return h('div',{className:'frame-summary'},
   h(D.LineChart,{label:'計画と実績',series,points,observed:6,max:100,unit:'%',
    legend:colors=>h(D.Legend,{label:'系列'},series.map(s=>h(D.LegendItem,{key:s.id,variant:'Line',dashed:s.dashed,label:s.label,color:colors[s.id]})))}),
   h(D.BarChart,{label:'目標別のタスク状況',variant:'PercentStacked',series:statusSeries,data,thin:true,values:true,
    valueText:d=>(d.values['完了']||0)+' / '+states.reduce((s,k)=>s+(d.values[k]||0),0)}),
   h(D.BarChart,{label:'タスクの内訳',variant:'PercentStacked',series:statusSeries,data:[{id:'all',values:all}],
    legend:colors=>h(D.Legend,{label:'状態',variant:'Spread'},statusSeries.map(s=>h(D.LegendItem,{key:s.id,variant:'Square',label:s.label,value:all[s.id],color:colors[s.id],
     select:all[s.id]?()=>{}:undefined,disabled:!all[s.id]})))}))
 }
 function Detail({selected,box}){
  const r=rows.find(x=>x.id===selected)
  return h('div',{className:'frame-detail',ref:box,style:{overflow:'auto'}},
   r?h(React.Fragment,null,h('p',null,display(r.id)+'　'+r.state),h('h2',null,r.name),
    ...Array.from({length:24},(_,i)=>h('p',{key:i},'詳細の行 '+(i+1)))):h('p',null,'作業を選んでください。'))
 }
 function App(){
  const [selected,setSelected]=useState('T-184'),[path,setPath]=useState(false),detail=useRef(null)
  // 別の作業を選んだら詳細を先頭から読む。左の領域の位置は部品が保つ。
  // 同じ作業を選び直した（再描画）ときは詳細の位置を保つ。
  const current=useRef('T-184')
  const select=id=>{if(id!==current.current&&detail.current)detail.current.scrollTop=0;current.current=id;setSelected(id)}
  window.__work={select,path:setPath}
  const single=scene==='summary'?false:innerWidth<768
  const pane=scene==='explorer'?h(Explorer,{selected,select}):scene==='timeline'?h(Timeline,{selected,select}):scene==='board'?h(Board,{selected,select}):scene==='graph'?h(Graph,{selected,select,path,setPath}):h(Summary)
  const w=q.get('w')
  return h(D.BrandScope,{id:'crdd',theme},h('div',{className:'system','data-brand':'crdd','data-mode':theme},
   h('div',{className:'frame'},h('div',{className:'frame-rail'}),h('div',{className:'frame-main'},
    h('div',{className:'frame-head'}),
    h('div',{className:'frame-body','data-single':single},h('div',{className:'frame-pane',style:w?{width:w+'px'}:undefined},pane),!single&&scene!=='summary'&&h(Detail,{selected,box:detail}))))))
 }
 D.dom.createRoot(document.getElementById('root')).render(h(App))
})
