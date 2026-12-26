import type {Model,Command,FileChange} from './model.ts'
const paths=['src/diff/render.ts','src/preview/render.ts','tests/initial.spec.ts','src/work-graph.js','src/work-desk.js','src/work.css','src/work-views.js','tests/work.spec.ts','src/theme.css','preview.md']
export function sample(data:string):Model{
 const many=data==='busy'||data==='load'
 const list=Array.from({length:many?110:9},(_,i)=>paths[i]??'src/components/entry-'+i+'.ts')
 if(many)list[24]='src/'+('very-long-path/'.repeat(9))+'大きな名前の資料.ts'
 const index=list.slice(0,many?105:9).map((path,i):FileChange=>({path,kind:'M',lines:[['const limit = '+(200+i)+';','const limit = '+(120+i)+';']]}))
 const changes=list.slice(0,many?110:8).map((path,i):FileChange=>({path,kind:'M',partial:i<index.length,lines:[['const limit = '+((i<index.length?120:200)+i)+';','const limit = '+(80+i)+';']]}))
 changes.push({path:'02_UX/Definitions/UC-000023/uc_definition.md',kind:'M',lines:[['','分離環境で変更済み']]},{path:'src/new.ts',kind:'?',lines:[[null,'export const draft = true;']]})
 const entry=(path:string,from:string,to:string):FileChange=>({path,kind:!from?'A':!to?'D':'M',lines:Array.from({length:Math.max(from.split('\n').length,to.split('\n').length)},(_,i)=>[from.split('\n')[i]||null,to.split('\n')[i]||null] as const)})
 const history:Model["history"]=[
  {id:'e71bc28',title:'差分の先頭200行を先に描画',author:'Mio',files:[entry(paths[0]!,'const rows = buildRows(diff);','const rows = buildRows(diff.slice(0, 200));\nqueueRemaining(diff, 200);'),entry(paths[1]!,'preview(all);','preview(visible);'),entry(paths[2]!,'expect(count).toBe(total);','expect(count).toBe(200);'),...paths.slice(3).map(p=>entry(p,'const ready = false;','const ready = true;'))]},
  {id:'8fd230c',title:'描画前にすべての行を展開',author:'Mio',files:[entry(paths[0]!,'const rows = cached;','const rows = buildRows(diff);'),entry(paths[1]!,'preview();','preview(all);')]},
  {id:'bea9403',title:'通知の文言を統一',author:'Ren',files:[entry("src/notify/label.ts","const label = '完了';","const label = '確認済み';")]},
  {id:'c18ae70',title:'描画計測を追加',author:'Kai',files:[entry('src/diff/timing.ts','// start',"mark('first-paint');")]}]
 history.forEach((c,i)=>{
  const parent=history[i+1]
  if(parent)c.parent=parent.id
  c.body='変更の範囲と計測条件を照合してください。'
  c.reference=['TSK-000184 / ATM-000002','TSK-000184 / ATM-000001','TSK-000192 / ATM-000001','TSK-000185'][i]!
  c.when=['12/21 15:12　HEAD','12/21 14:40','12/18 10:05','12/17'][i]!})
 const delta:Record<string,[string,string]>={
   "src/diff/render.ts":["view.append(lines);","const chunk = 200;\nview.append(lines.slice(0, chunk));\nif (lines.length > chunk) {\n  appendNextChunk(view, lines, chunk);\n}"],
   "src/diff/chunk.ts":["","export function next(lines, offset) {\n  return lines.slice(offset, offset + 200);\n}"],
   "src/preview/render.ts":["paint(rows);","paint(visibleRows(rows));"],
   "src/work/work-views.ts":["render(list);","render(filter(list));\nrestoreSelection();"],
   "tests/initial.spec.ts":["expect(count).toBe(5000);","expect(count).toBe(200);"],
   "src/diff/legacy.ts":["export const eager = true;",""]
  }
 const review=Object.entries(delta).map(([path,[a,b]])=>entry(path,a,b))
 const subs=['design-tokens','auth-adapter','editor-core','markdown-renderer','shared-model','test-fixtures'].map((name,i)=>({name,path:'packages/'+name,record:'c42a91e',head:['73d91b4','c42a91e','','','c42a91e','c42a91e'][i]!,dirty:i===4,missing:i===3}))
 const ignore=['**/node_modules/','/40_Develop/platform-access/target/']
 const standard=["!/.crdd/","/.crdd/*","/.crdd-tmp/","/.env","/.env-crdd","!/.crdd/config/","/.crdd/config/*",
  ...["repository-manifest","ai-selection","execution-intelligence","coordinator","mcp-server"].map(name=>"!/.crdd/config/"+name+".json")];
 const empty=data==='empty'||data!=='standard'&&!many
 return {review:empty?[]:review,base:'4a92f10',subs:empty?[]:subs,ignore:empty?[]:ignore,standard,source:{branch:'feature/ui-perf',head:'e71bc28',tracking:'origin/feature/ui-perf'},revision:1,index:empty?[]:index,changes:empty?[]:changes,history:empty?[]:history,status:data==='denied'||data==='loading'||data==='failure'?data:'ready'}
}
export function simulate(m:Model,c:Command):Model{
 if(c.action==='refresh'||m.status!=='ready')return m
 if(c.action==='commit')return c.revision===m.revision?{...m,...(m.source?{source:{...m.source,head:'local-'+m.revision}}:{}),revision:m.revision+1,index:[],changes:m.changes.map(x=>({...x,partial:false})),history:[{id:'local-'+m.revision,title:c.message,files:m.index},...m.history]}:m
 const next={...m}
 const from=c.action==='unstage'?'index':'changes',to=from==='index'?'changes':'index'
 next[from]=m[from].filter(x=>!c.paths.includes(x.path))
 if(c.action==='discard')return next
 next.revision++
 next[to]=[...m[to]]
 for(const f of m[from].filter(x=>c.paths.includes(x.path))){
  const i=next[to].findIndex(x=>x.path===f.path)
  if(i===-1)next[to].push({...f,partial:false,kind:from==='index'&&f.kind==='A'?'?':from==='changes'&&f.kind==='?'?'A':f.kind})
  else{
   const old=next[to][i]!
   const [a,b]=from==='index'?[f,old]:[old,f]
   next[to][i]={...b,partial:false,lines:[[a.lines[0]![0],b.lines[0]![1]]]}
  }
 }
 return next
}
