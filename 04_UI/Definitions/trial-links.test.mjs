import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {validateTrials} from './trial-links.ts'
import {registry} from './registry.ts'

const root=import.meta.dirname
const file=resolve(root,'../02_Visual_Design.html')
test('試行から設計への相対参照と逆方向の登録を照合する',{skip:!existsSync(file)},()=>{
 const list=JSON.parse(readFileSync(file,'utf8').match(/<script class="trialSources" type="application\/json">([\s\S]*?)<\/script>/)[1])
 const check=data=>validateTrials(root,registry().units,data)
 check(list)
 const [unit,...rest]=list
 assert.throws(()=>check(rest),/未登録/)
 assert.throws(()=>check([unit,...list]),/重複/)
 assert.throws(()=>check([{...unit,plans:[...unit.plans,unit.plans[0]]},...rest]),/案の重複/)
 for(const link of ['../a.html','missing.html','design_system.html#missing']){
  assert.throws(()=>check([{...unit,references:{test:link}},...rest]),/参照/)
 }
})
