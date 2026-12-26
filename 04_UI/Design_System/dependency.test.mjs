import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {dirname,join,relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
// 参照の向き（D6）：Components は Components・Contracts・共通資産だけを使い、Patterns・Definitions を使わない。
// Patterns は Components と自分自身を使い、他の Patterns・Definitions を使わない。どちらも Design_System の外を相対参照しない。
const root=dirname(fileURLToPath(import.meta.url))
const files=dir=>readdirSync(dir).flatMap(name=>{const p=join(dir,name);return statSync(p).isDirectory()?files(p):/\.(tsx?|css)$/.test(name)?[p]:[]})
const imports=file=>[...readFileSync(file,'utf8').matchAll(/(?:from\s+|import\s+|@import\s+(?:url\()?)['"]([^'"]+)['"]/g)].map(m=>m[1]).filter(x=>x.startsWith('.'))
export function violations(base=root){
 const found=[]
 for(const kind of ['Components','Patterns'])for(const file of files(join(base,kind))){
  const owner=relative(base,file).split(sep).slice(0,2).join('/')
  for(const target of imports(file)){
   const path=relative(base,resolve(dirname(file),target)).split(sep)
   const outside=path[0]==='..'
   const bad=outside||path[0]==='Definitions'||kind==='Components'&&path[0]==='Patterns'||kind==='Patterns'&&path[0]==='Patterns'&&path.slice(0,2).join('/')!==owner
   if(bad)found.push(relative(base,file).split(sep).join('/')+' → '+target)
  }
 }
 return found
}
test('Components と Patterns は参照の向きを守る（CMP→PAT・CMP→定義・PAT→他の PAT を使わない）',()=>{
 assert.deepEqual(violations(),[])
})
