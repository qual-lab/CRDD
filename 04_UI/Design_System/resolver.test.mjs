import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,resolveTokens} from './Tokens/compiler.ts'
import {runInNewContext} from 'node:vm'
const read=file=>JSON.parse(readFileSync('Tokens/'+file,'utf8'))
const variant=(target,mutate)=>compile(file=>{const obj=read(file);if(file===target)mutate(obj);return obj})
const base=compile()
test('固定色と派生式。欠損、循環、権限外の上書きを検出',()=>{
 const alt=variant('Primitive/colors.tokens.json',x=>x.Primitive.Color.Cyan.Bright.Solid.$value.components[0]=0)
 assert.notDeepEqual(alt.exchange.crdd.default.focus,base.exchange.crdd.default.focus)
 assert.notDeepEqual(alt.exchange.crdd.default['marked-hover'],base.exchange.crdd.default['marked-hover'])
 assert.deepEqual(alt.exchange.crdd.lagoon,base.exchange.crdd.lagoon)
 assert.throws(()=>variant('Brands/crdd/identity.tokens.json',x=>x.color={primary:{$type:'color',$value:'{brand.mark}'}}),/禁止/)
 assert.throws(()=>resolveTokens({a:{$type:'color',$value:'{a}'}}),/循環/)
 assert.throws(()=>resolveTokens({a:{$type:'color',$value:'{b}'}}),/不足/)
})
test('テーマ明示参照とブランドの独立、値変更の伝播',()=>{
 const alt=variant('Brands/crdd/Themes/lagoon.tokens.json',x=>x.color.focus.$value='{brand.mark}')
 assert.deepEqual(alt.exchange.crdd.lagoon.focus.$value,base.shared['brand.mark'].$value)
 assert(alt.css.includes('--focus:var(--brand-mark)'))
 assert.equal(alt.colors[alt.modes.lagoon.primary],'#005862')
 assert.equal(alt.colors[alt.modes.lagoon.chrome],'#005862')
 const mobile=variant('Conditions/narrow.tokens.json',x=>x.space['frame-x'].$value.value=9)
 assert(mobile.css.includes('--frame-x:9px'))
 assert.deepEqual(mobile.shared,base.shared)
})
test('表示可否・固定・比較・無指定と復帰',()=>{
 const window={}
 runInNewContext(readFileSync('Assets/options.js','utf8'),{window})
 const f=window.designChoice,p={one:'1',two:'2'}
 assert.equal(f(null),null)
 assert(f({}).reason)
 assert.equal(f({one:'1'},'bad','','','全件').value,'one')
 assert.equal(f(p,'two','one','one','全件').value,'one')
 assert.equal(f(p,'two','one',null,'全件').value,'two')
 assert.equal(f(p,'bad','one').value,'one')
 assert.equal(f(p,'bad').value,'')
})
test('操作帯・作業面、ブランド・寸法・半径を相互に固定しない',()=>{
 for(const [role,color] of Object.entries({'nav-active':'#003239','nav-over':'#006571',selected:'#D4EFEC',hover:'#EDF8F7'}))
   assert.equal(base.colors[base.modes.lagoon[role]],color)
 const mark=variant('Brands/crdd/identity.tokens.json',x=>x.brand.mark.$value='{Primitive.Color.White.Pure.Solid}')
 assert.notEqual(mark.brands.crdd.mark,base.brands.crdd.mark)
 assert.deepEqual(mark.exchange,base.exchange)
 assert(variant('Brands/crdd/identity.tokens.json',x=>x.brand.family.$value=['Sample']).css.includes('--type-sans:"Sample"'))
 for(const key of ['cell-x','cell-y']){
   const alt=variant('Semantic/Base/layout.tokens.json',x=>x.space[key].$value.value=11)
   assert.deepEqual(Object.keys(base.shared).filter(k=>JSON.stringify(base.shared[k])!==JSON.stringify(alt.shared[k])),['space.'+key])
 }
 const shape=variant('Brands/crdd/Themes/sky.tokens.json',x=>x.radius.control.$value.value=9).shape
 assert.deepEqual(shape,{...base.shape,sky:{...base.shape.sky,control:9}})
})
test('不足・二重出力・書体の不正な重みを配布前に検出する',()=>{
 assert.throws(()=>variant('Brands/crdd/Themes/default.tokens.json',x=>delete x.color.topbar),/必須役割不足/)
 assert.throws(()=>variant('Brands/crdd/Themes/snow.tokens.json',x=>x.color.thumb=x.color.muted),/重複/)
 assert.throws(()=>variant('Semantic/Base/layout.tokens.json',x=>x.size['cell-x']=x.space['cell-x']),/重複/)
 assert.throws(()=>variant('Semantic/Base/layout.tokens.json',x=>x.text.strong.$value=2000),/fontWeight/)
 assert.throws(()=>variant('Brands/crdd/Themes/sky.tokens.json',x=>x.color['warning-base']=x.color.focus),/対象外/)
 for(const line of base.css.split('\n')){
  const names=Array.from(line.matchAll(/--([\w-]+):/g),m=>m[1])
  assert.equal(names.length,new Set(names).size)
 }
})
test('幅だけで決めず、入力方式を重ねた後に参照を解決する',()=>{
 const alt=variant('Conditions/narrow.tokens.json',x=>x.space['test-inset']={$type:'dimension',$value:'{size.control}'})
 assert.equal(alt.conditions.narrow['space.test-inset'].$value.value,36)
 assert.equal(alt.conditions.narrowCoarse['space.test-inset'].$value.value,44)
 assert.match(alt.css,/@media\(max-width:880px\) and \(pointer:coarse\).*--test-inset:44px/)
 assert.match(alt.css,/@media\(pointer:coarse\)\.?.*data-narrow=true.*--test-inset:44px/)
 const stroke=variant('Semantic/Base/layout.tokens.json',x=>x.size['focus-width'].$value.value=6)
 assert.deepEqual(stroke.shared['space.row-indent'],base.shared['space.row-indent'])
})
test('操作帯の背景とつまみを、本文や境界の役割と取り違えない',()=>{
 const modes=base.exchange.crdd
 const hex=(m,key)=>modes[m][key].$value.components.map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join('')
 assert.equal(hex('default','topbar'),'091422')
 assert.equal(hex('default','chrome'),'080f1e')
 assert.equal(hex('default','thumb-over'),'46d2ff')
 assert.equal(modes.default['thumb-over'].$value.alpha,.36)
 for(const key of ['chrome','topbar','chrome-seam'])assert.equal(hex('lagoon',key),'005862')
 for(const theme of ['sky','snow','lagoon']){
  const alt=variant('Brands/crdd/Themes/'+theme+'.tokens.json',x=>x.color.muted=x.color.ink)
  assert.notDeepEqual(alt.exchange.crdd[theme].thumb,modes[theme].thumb)
  assert.equal(alt.exchange.crdd[theme].thumb.$value.alpha,1)
  assert(!Object.hasOwn(base.modes[theme],'thumb'))
 }
 assert.equal(hex('lagoon','warning-fill'),'fff4dc')
})
test('基本色の階層、強度、RGBの共有と外部からの上書き禁止',()=>{
 const change=f=>variant('Primitive/colors.tokens.json',x=>f(x.Primitive.Color))
 assert.throws(()=>change(x=>x.Blue.Azure.L4.$value.alpha=.1),/逆転/)
 assert.throws(()=>change(x=>x.White.Pure.Solid.$value.alpha=.99),/強度/)
 assert.throws(()=>change(x=>x.Cyan.Bright.L1.$value.alpha=.077),/整数/)
 assert.throws(()=>change(x=>x.Cyan.Bright.L1.$value.components=[0,0,0]),/RGB/)
 assert.throws(()=>change(x=>x.Cyan.Bright.Solid.$value.components={$ref:'#/Primitive/Color/Cyan/Bright/L1/$value/components'}),/循環/)
 assert.throws(()=>change(x=>delete x.White.Pure.Solid),/不足/)
 for(const file of ['Brands/crdd/identity.tokens.json','Brands/crdd/Themes/snow.tokens.json'])
  assert.throws(()=>variant(file,x=>x.Primitive={Color:read('Primitive/colors.tokens.json').Primitive.Color}),/禁止/)
 const rgb=change(x=>x.Cyan.Bright.Solid.$value.components[0]=0)
 for(const l of ['L1','L2','L3','L4','L5','Solid'])assert.equal(rgb.shared['Primitive.Color.Cyan.Bright.'+l].$value.components[0],0)
 const alpha=change(x=>x.White.Frost.L5.$value.alpha=.95)
 assert.notDeepEqual(alpha.exchange.crdd.default.focus,base.exchange.crdd.default.focus)
 assert.notDeepEqual(alpha.exchange.crdd.default.strong,base.exchange.crdd.default.strong)
 assert.deepEqual(alpha.exchange.crdd.sky,base.exchange.crdd.sky)
})
test('解決値の完全修飾名からCSSと参照先を復元する',()=>{
 const output=JSON.parse(readFileSync('Generated/resolved.tokens.json','utf8'))
 for(const key of Object.keys(base.colors)){
  assert.match(key,/^Primitive\.Color\./)
  assert.deepEqual(key.split('.').reduce((a,k)=>a[k],output),base.shared[key])
  assert(base.css.includes('--'+key.replaceAll('.','-')+':'))
 }
 for(const roles of Object.values(base.modes))for(const path of Object.values(roles))
  assert(path==='brand.mark'||Object.hasOwn(base.colors,path))
 assert(!/(?:color\d{3}|source\d+)\b/.test(JSON.stringify([base.modes,base.css,base.mixed])))
})
test('不透明化は指定した4色の混合後だけ。RGBは入力に追従する',()=>{
 const changed=variant('Primitive/colors.tokens.json',x=>x.Primitive.Color.White.Frost.L5.$value.alpha=.95)
 for(const [name,role] of [['Cyan.Sky','focus'],['Green.Mint','good'],['Yellow.Honey','warn'],['Red.Peach','bad']]){
  const key='Primitive.Color.'+name+'.Solid'
  const before=base.mixed[key].$value,after=changed.mixed[key].$value
  assert.equal(before.alpha,1)
  assert.equal(after.alpha,1)
  assert.notDeepEqual(before.components,after.components)
  assert.deepEqual(after,changed.exchange.crdd.default[role].$value)
 }
})
test('共通の不透明度を参照してもカード枠とつまみは独立して割り当てられる',()=>{
 for(const [theme,role,other,tone,level,alpha] of [
  ['default','card-line','line','Bright','L3',.12],
  ['holographic','thumb','edge','Vivid','L4',.28]
 ]){
  const key='Primitive.Color.Cyan.'+tone+'.'+level
  assert.equal(base.shared[key].$value.alpha,alpha)
  assert.equal(base.modes[theme][role],key)
  assert.equal(base.modes[theme][other],key)
  const alternate=variant('Brands/crdd/Themes/'+theme+'.tokens.json',x=>x.color[role].$value='{Primitive.Color.Cyan.'+tone+'.L2}')
  assert.notDeepEqual(alternate.exchange.crdd[theme][role],base.exchange.crdd[theme][role])
  assert.deepEqual(alternate.exchange.crdd[theme][other],base.exchange.crdd[theme][other])
 }
 assert.throws(()=>variant('Primitive/colors.tokens.json',x=>{
  const cyan=x.Primitive.Color.Cyan
  cyan.Bright.Review=cyan.Bright.L3
 }),/強度/)
})
