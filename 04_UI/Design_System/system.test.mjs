import {symbols,validateIcons} from './Assets/Icons/symbols.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,globSync} from 'node:fs'
import {names,modes,css,exchange,roleNames,applies} from './Themes/modes.ts'
import {colors} from './Tokens/colors.ts'
import {scope,choose,bulk} from './Components/List/selection.ts'
const read=file=>readFileSync(file,'utf8')
test('全モードの割当と配布値',()=>{
 assert.equal(Object.keys(names)[0],'default')
 assert.equal(Object.keys(names).length,6)
 for(const [id,map] of Object.entries(modes)){
  assert.deepEqual(Object.keys(exchange.crdd[id]).sort(),Object.keys(roleNames).filter(k=>applies(k,id)).sort())
  for(const ref of Object.values(map))assert.ok(colors[ref]&&!colors[ref].includes('var('),id)
 }
 assert.equal(colors[modes.lagoon.chrome],'#005862')
 assert(read('Generated/themes.css').endsWith(css))
})
test('選択の所有・非表示分の保護',()=>{
 const s={group:'a',ids:['1','4']}
 assert.deepEqual(scope(s,'a',['1','2']),{active:['1'],hidden:1})
 assert.deepEqual(choose(s,'b','3',true),{group:'b',ids:['3']})
 assert.deepEqual(bulk(s,'a',['1','2'],true).ids,['4','1','2'])
 assert.deepEqual(bulk(s,'a',['1','2'],false).ids,['4'])
})
test('見本の技術キー・版・構成と単独閲覧',()=>{
 const docs=globSync(['Components/*/*.html','Patterns/*/*.html'])
 assert(docs.length>0)
 for(const file of [...docs,'design_system.html','Tokens/semantic.html','Assets/icons.html','Guidelines/usage.html','Tokens/primitive.html']){
   const html=read(file)
   if(docs.includes(file)&&html.includes('http-equiv="refresh"'))assert.match(html,/url=\.\.\/\.\.\/(Components|Patterns)\/\w+\/\w+\.html/)
   else if(docs.includes(file)){
     const key=file.replaceAll('\\','/').split('/').slice(0,2).join('/')
     assert(html.includes('data-key="'+key+'"')&&html.includes('data-version="ds.6"'))
     const keys=[...html.matchAll(/id="(K\d{3})"/g)].map(m=>m[1])
     assert(keys.includes('K001')&&keys.length===new Set(keys).size)
   }
   for(const [,link] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
     const path=new URL(link,new URL(file.replaceAll('\\','/'),'file:///catalog/')).pathname
     assert(path.startsWith('/catalog/')&&existsSync(path.slice(9)),file+' '+link)
   }
 }
})
test('意味キーと標準図柄',()=>{
 validateIcons(Object.fromEntries(Object.entries(symbols).map(([key,s])=>[key,s.path])))
 assert.throws(()=>validateIcons({refresh:''}))
})
