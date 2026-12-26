import {parseSync} from 'vite'
import {brands,checkBrand} from './brand.ts'
import {runInNewContext} from 'node:vm'
import {names} from '../Design_System/metadata.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {registry} from './registry.ts'

test('定義版・資産版・構成と配布索引が一致する',()=>{
 const r=registry()
 for(const screen of r.screens){
   assert(existsSync('Generated/'+screen.id+'.js'))
   const direct=r.parts.filter(p=>screen.parts.includes(p.id))
   assert.equal(direct.length,screen.parts.length)
   for(const p of direct)for(const id of p.components)assert(r.parts.some(x=>x.id===id))
 }
 assert.equal(readFileSync('Generated/usage.js','utf8'),'document.currentScript.dataset.parts='+JSON.stringify(JSON.stringify(r))+';\n')
})
test('素材の存在、旧試行の同期読込、配布書体',()=>{
 const b=brands(import.meta.dirname),dir='../Assets/Brand'
 assert.throws(()=>checkBrand({...b,logo:'missing.png'},dir),/必須/)
 assert.throws(()=>checkBrand({...b,icons:{unregistered:'M0 0'}},dir),/図柄/)
 const target={window:{}}
 runInNewContext(readFileSync(dir+'/identity.js','utf8'),target)
 assert.deepEqual({...target.window.designThemes},names)
 for(const file of ['NotoSansJP.woff2','OFL.txt']){
  const name='/Fonts/Noto_Sans_JP/'+file
  assert.deepEqual(readFileSync('../Assets/Viewer'+name),readFileSync('../Design_System/Assets'+name))
 }
})

test('実証画面の直接利用と登録を照合し、標準入力の直書きを検出する',()=>{
 const r=registry(),screen=r.screens.find(x=>x.id==='SCR-000021')
 const doc=readFileSync(screen.id+'/screen_definition.html','utf8')
 assert.equal(doc.match(/data-version="(\d+)"/)[1],doc.match(/第(\d+)版・内容未承認/)[1])
 const audit=source=>{
   const used=new Set()
   function visit(node){
     if(!node||typeof node!=='object')return
     if(node.type==='JSXOpeningElement'){
       const name=node.name.name
       assert(!['input','select','textarea','button'].includes(name),'直接の標準入力：'+name)
       // 画面は共通枠（CrddWorkbench）へ current と children だけを渡す。共通枠の中で使う部品は共通枠経由の利用として別に数える。
       if(name==='CrddWorkbench')assert.deepEqual(node.attributes.map(a=>a.name.name),['current'],'共通枠へ渡すのは current と children だけ')
       if(/^[A-Z]/.test(name)&&!['BrandImage','BrandScope','CrddWorkbench','SourceControlContent','Desk'].includes(name))used.add(({Status:"Text",TextCount:"Text",ListMultiSelection:"List",TabsAnchor:"Tabs"})[name]??name)
     }
     if(node.type==='CallExpression'&&/^use(SplitPane|UnsavedChanges|DestructiveAction)$/.test(node.callee.name))
       used.add(node.callee.name==="useSplitPane"?"MainContent":"Dialog")
     Object.values(node).forEach(visit)
   }
   const parsed=parseSync('screen.tsx',source)
   assert.deepEqual(parsed.errors,[])
   visit(parsed.program)
   return used
 }
 // Main Content の Variant（SinglePane・SplitPane・ThreePane）と Application の書き出しは、それぞれの Pattern の利用として数える。
 const owners={SinglePane:'MainContent',SplitPane:'MainContent',ThreePane:'MainContent',NarrowBar:'MainContent'}
 const keys=used=>[...new Set([...used].map(k=>owners[k]??k))].sort()
 const of=ids=>r.parts.filter(x=>ids.includes(x.id)).map(x=>x.key.split('/')[1]).sort()
 const check=source=>{
   // 画面の起動（screen.tsx）と本文（desk.tsx）を合わせて画面の直接の利用とする。
   const direct=keys(new Set([...audit(source),...audit(readFileSync(screen.id+'/screen.tsx','utf8'))])),frame=keys(audit(readFileSync('UI-000021/workbench.tsx','utf8')))
   assert.deepEqual(direct,of(screen.parts))
   // 共通枠の利用は UI 定義の usage.json が持ち、画面の直接の利用と重なってもそのまま数える。
   assert.deepEqual(frame,of(r.units.find(u=>u.id===screen.owner).parts))
   assert.deepEqual(of(screen.frame),frame)
 }
 const source=readFileSync(screen.id+'/desk.tsx','utf8')
 check(source)
 assert.throws(()=>check(source+'\nconst unexpected=<input type="checkbox"/>'),/直接の標準入力/)
 assert.throws(()=>check(source+'\nconst unexpected=<Checkbox/>'),assert.AssertionError)
 // 共通枠の設定を画面から渡すと拒む（共通枠へ渡すのは current と children だけ）。
 assert.throws(()=>check(source+'\nconst frame=<CrddWorkbench current="git" narrow/>'),/current と children/)
})

// 参照の向き（D6）：CMP の構成部品は CMP だけ、PAT の構成部品は CMP だけ。UI・SCR は共通設計を公開入口（@design）だけで使い、
// SCR は所属する UI 定義の共通枠を使える（UI 定義が SCR の枠を持つ向き）。UI 定義は SCR を使わない。
test('定義と画面の参照の向きを守る（CMP→PAT・UI・SCR、UI→SCR、共通設計の内部への直接参照がない）',()=>{
 const r=registry()
 for(const part of r.parts)for(const id of part.components)
  assert(id.startsWith('CMP-'),'構成部品の向きが不正: '+part.id+' → '+id)
 const found=[]
 for(const dir of readdirSync('.').filter(d=>/^(UI|SCR)-\d{6}$/.test(d))){
  const owner=r.screens.find(s=>s.id===dir)?.owner
  for(const file of readdirSync(dir).filter(f=>/\.tsx?$/.test(f))){
   for(const [,target] of readFileSync(dir+'/'+file,'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)){
    if(!target.startsWith('.'))continue
    const head=target.split('/')
    const ok=head[0]==='.'&&head.length===2||dir.startsWith('SCR-')&&head[0]==='..'&&head[1]===owner&&head.length===3
    if(!ok)found.push(dir+'/'+file+' → '+target)
   }
  }
 }
 assert.deepEqual(found,[])
})

// 利用の経路（§5）：画面の直接の利用と UI 定義の共通枠の利用を別々に持ち、同じ部品へ両方から届く経路も残す。画面の数は重ねない。
test('直接と共通枠の両経路を保ち、利用画面を一つとして数える',()=>{
 const r=registry(),screen=r.screens.find(x=>x.id==='SCR-000021'),unit=r.units.find(u=>u.id===screen.owner)
 const id=key=>r.parts.find(p=>p.key.split('/')[1]===key).id
 assert.deepEqual(screen.frame,unit.parts)
 // Select は画面が直接使い（作業の対象の選択）、共通枠も使う（作業領域の選択）。
 for(const key of ['Select','Icon','IconButton']){
  assert(screen.parts.includes(id(key))&&screen.frame.includes(id(key)),key)
  assert.equal(r.screens.filter(s=>s.parts.includes(id(key))||s.frame.includes(id(key))).length,1)
 }
 // 共通枠だけが使う部品（Badge・Menu 等）は画面の直接の利用に含めず、共通枠の経由で画面に届く。
 for(const key of ['Application','Badge','Menu','MenuItem','Popover','ExecutionMonitor','Avatar','Divider']){
  assert(!screen.parts.includes(id(key))&&screen.frame.includes(id(key)),key)
 }
 // 構成部品は自身が直接使う部品だけ（受け取る中身は組み立てる側の利用）。
 const of=key=>r.parts.find(p=>p.id===id(key)).components.map(c=>r.parts.find(p=>p.id===c).key.split('/')[1])
 assert.deepEqual(of('IconButton'),['Tooltip'])
 assert.deepEqual(of('List'),['SplitButton','ExpansionControl','Text'])
 assert.deepEqual(of('Table'),[])
 assert.deepEqual(of('Container'),['Divider','ScrollBar'])
 assert.deepEqual(of('CommitHistoryItem'),['ListItem','Identifier'])
 assert.deepEqual(of('Dialog'),['Text'])
 assert.deepEqual(of('MainContent'),['Tabs','Button','Splitter'])
 assert(!of('DiffViewer').includes('CodeViewer'))
 assert.deepEqual(screen.unused,{})
})
