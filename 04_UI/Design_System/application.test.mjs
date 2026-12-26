import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
// Application の Variant の契約：Base と Workbench の入力を型で分け、矛盾する組合せを拒む。製品固有の名前・閾値・行き先を持たない。
const root=dirname(fileURLToPath(import.meta.url))
const source=readFileSync(join(root,'Patterns/Application/Application.tsx'),'utf8')

test('Application は製品固有の名前・幅の閾値・行き先・画像を持たない',()=>{
 for(const word of [/CRDD/i,/ソース管理|リポジトリ|ワークスペース|プロフィール|ユーザー管理/,/max-width|matchMedia|\d{3,}px/,/\.(png|svg|jpe?g)['"]/,/useState|useEffect/])
  assert(!word.test(source),'Application に持たせない記述：'+word)
 // Workbench は Base と同じ配置の要素（.workspace と .zone-main）を使い、別の格子を作らない。
 assert.equal(source.match(/className="workspace"/g)?.length,1)
 assert.equal(source.match(/className="zone-main"/g)?.length,1)
})

test('Base と Workbench の入力は型で分かれ、矛盾する組合せを拒む',()=>{
 const dir=resolve(root,'../../.crdd-tmp/tests/application-contract')
 rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true})
 const app=JSON.stringify(join(root,'Patterns/Application/Application.tsx').replaceAll('\\','/'))
 writeFileSync(join(dir,'contract.tsx'),`import {Application} from ${app}
const items=[{id:'a',label:'A',icon:'files' as const,current:true}]
export const ok=[
 <Application titleBar={<header/>} functionBar={<nav/>}>本文</Application>,
 <Application variant="Base" narrow titleBar={<header/>}><p>任意の中身</p></Application>,
 <Application variant="Workbench" narrow={false} label="主領域" titleBarContent={{leading:<span/>,trailing:<span/>}} functionBarContent={{items,secondary:items,profile:{id:'me',label:'本人',content:<span/>},select:()=>{}}}>本文</Application>,
]
export const rejected=[
 // @ts-expect-error Workbench は帯そのもの（titleBar）を受け取らない
 <Application variant="Workbench" titleBar={<header/>} titleBarContent={{}} functionBarContent={{items,select:()=>{}}}>本文</Application>,
 // @ts-expect-error Workbench は機能の一覧（functionBarContent）を必須とする
 <Application variant="Workbench" titleBarContent={{}}>本文</Application>,
 // @ts-expect-error Base は中身から組み立てる入力（titleBarContent）を受け取らない
 <Application variant="Base" titleBar={<header/>} titleBarContent={{}}>本文</Application>,
 // @ts-expect-error Base は上の帯（titleBar）を必須とする
 <Application variant="Base">本文</Application>,
 // @ts-expect-error Variant の名前は Base と Workbench だけ
 <Application variant="Shell" titleBar={<header/>}>本文</Application>,
]
`)
 // 一時の検査領域は共通設計の外に置くため、型の在りか・CSS の取込み・ES Module の指定だけを補う。
 writeFileSync(join(dir,'package.json'),'{"type":"module"}')
 writeFileSync(join(dir,'assets.d.ts'),"declare module '*.css'\n")
 writeFileSync(join(dir,'tsconfig.json'),JSON.stringify({extends:join(root,'tsconfig.json').replaceAll('\\','/'),compilerOptions:{noEmit:true,typeRoots:[join(root,'node_modules/@types').replaceAll('\\','/')],types:['node']},include:['contract.tsx','assets.d.ts']}))
 try{execFileSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'-p',join(dir,'tsconfig.json')],{encoding:'utf8',stdio:'pipe'})}
 catch(e){assert.fail(e.stdout+e.stderr)}
 finally{rmSync(dir,{recursive:true,force:true})}
})
