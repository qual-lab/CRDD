import {branchTree,idFor,nonconforming} from './token-path.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {navigation,validate} from './navigation.ts'
import {catalog} from './catalog.ts'

test('公開項目と配布目次は一対一。件数・名前を閲覧側で固定しない',()=>{
 const pages=navigation()
 const source=readFileSync(new URL('./Generated/navigation.js',import.meta.url),'utf8')
 assert.deepEqual(JSON.parse(source.slice('window.visualPages='.length,-2)),pages)
 for(const item of catalog){
  const page=pages.find(x=>x.id===item.key)
  assert.equal(page.name,item.name)
  assert.equal(page.path,item.path)
  assert.ok(page.lead,item.key)
 }
 const name=catalog[0].name
 try{
  catalog[0].name='改名の検査'
  assert.equal(navigation().find(x=>x.id===catalog[0].key).name,'改名の検査')
 }finally{catalog[0].name=name}
})
test('重複・循環・孤立・リンク切れを拒否する',()=>{
 const [a,b]=navigation()
 assert.throws(()=>validate([a,a]),/重複/)
 assert.throws(()=>validate([{...a,parent:b.id},b]),/循環/)
 assert.throws(()=>validate([b]),/親なし/)
 assert.throws(()=>validate([{...a,path:'missing.html'}]),/参照不正/)
})
test('全体から選ぶ順序と方式で使う部品',()=>{
 const tree=navigation()
 assert.deepEqual(tree.filter(x=>!x.parent).map(x=>x.id),['guidelines','patterns','components','tokens','icons'])
 assert.deepEqual(tree.filter(x=>x.parent==='guidelines').map(x=>x.id),['concept','structure','layout','map','responsive','principles','brand','combinations'])
 for(const [a,b] of [['List','ExpansionControl'],['MainContent','Splitter'],['MainContent','Tabs'],['Dialog','Text'],['CommitHistoryItem','ListItem'],['Select','Popover'],['Application','TitleBar']])
  assert(tree.find(x=>x.id===a).uses.includes(b))
 for(const item of tree)for(const key of item.uses??[])assert(tree.some(x=>x.id===key&&['components','patterns'].includes(x.parent)),key)
})

test('閲覧上の変換で定義を足さず、全テーマで末端と正本IDを一対一に保つ',()=>{
 const {Semantic,$extensions:ext}=JSON.parse(readFileSync(new URL('./Generated/semantic.tokens.json',import.meta.url),'utf8'))
 const walk=(o,k)=>Object.hasOwn(o,'$value')?[k]:Object.entries(o).flatMap(([part,v])=>walk(v,k+'.'+part))
 const all=walk(Semantic,'Semantic')
 for(const mode of Object.values(ext['design.modes']))assert.deepEqual(new Set(walk(mode.Semantic,'Semantic')),new Set(all))
 const paths=all.map(idFor)
 assert.equal(new Set(paths).size,all.length)
 for(const area of Object.keys(Semantic)){
  const expected=all.filter(k=>k.startsWith('Semantic.'+area+'.'))
  const tree=branchTree(expected,k=>idFor(k).split('/').slice(2))
  const flatten=nodes=>[...nodes.values()].flatMap(n=>n.children.size?flatten(n.children):n.keys)
  assert.deepEqual(flatten(tree.tree).sort(),expected.sort())
 }
 const known=new Set(['Button.Primary.CompactContainer','Button.Secondary.CompactContainer','Button.Danger.CompactContainer','Button.Toggle.CompactContainer','Button.Primary.CompactText','Button.Secondary.CompactText','Button.Danger.CompactText','Button.Toggle.CompactText','SplitButton.Primary.OpenBackground','SplitButton.Primary.Toggle'])
 for(const e of ext['design.bindings']){
  // 閲覧は区切り文字だけを変え、Variant を補わない。正本の ID は命名体系に合う。
  assert.equal(idFor(e.key),e.key.replaceAll('.','/'))
  // 人の判断待ちの命名違反は既知の一覧と一致させ、Viewer で不整合として示す。
  assert.equal(nonconforming(e.key,e),known.has(e.owner+'.'+e.variant+'.'+e.part),e.key)
  if(e.state)assert(idFor(e.key).endsWith('/'+e.state))
 }
 for(const k of all)assert(!nonconforming(k),k)
 assert.equal(idFor('Semantic.Base.Structural.Surface.Shadow'),'Semantic/Base/Structural/Surface/Shadow')
 const one=branchTree(['Semantic.Components.Link.Primary.Text.Color'],k=>idFor(k).split('/').slice(2))
 assert.deepEqual(one.parents,['branch-Link','branch-Link-Primary','branch-Link-Primary-Text'])
})
