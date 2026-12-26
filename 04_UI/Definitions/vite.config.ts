import {brands} from './brand.ts'
import {build, type UserConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
import {writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync, lstatSync} from 'node:fs'

const root=import.meta.dirname
const outDir=resolve(root,'Generated')
if(existsSync(outDir)&&lstatSync(outDir).isSymbolicLink())throw Error('Generated must be local')

import {validateTrials} from './trial-links.ts'
import {registry} from './registry.ts'
brands(root)
const index=registry()
// 試行の内容は02が所有。生成時は所属と相対参照のみを照合する。
const viewer=resolve(root,'../02_Visual_Design.html')
if(existsSync(viewer)){
 const {readFileSync}=await import('node:fs')
 const text=readFileSync(viewer,'utf8')
 const trials=JSON.parse(text.match(/<script class="trialSources" type="application\/json">([\s\S]*?)<\/script>/)?.[1]??'[]')
 validateTrials(root,index.units,trials)
}
const globals:Record<string,string>={react:'Design.React','react/jsx-runtime':'Design.jsx','react-dom/client':'Design.dom','@design':'Design'}
for(const [i,{id}] of index.screens.entries()){
 const config:UserConfig={
   root,publicDir:false,plugins:[react()],
   define:{'process.env.NODE_ENV':'"production"'},
   build:{outDir,emptyOutDir:i===0,copyPublicDir:false,modulePreload:false,target:'es2022',
     lib:{entry:resolve(root,id,'screen.tsx'),name:'Screen',formats:['iife'],fileName:()=>id+'.js',cssFileName:id},
     rollupOptions:{external:Object.keys(globals),output:{globals}}}
 }
 await build({...config,configFile:false})
}
mkdirSync(outDir,{recursive:true})
if(!index.screens.length)for(const name of readdirSync(outDir)){
 if(/^SCR-\d{6}\.(js|css)$/.test(name))unlinkSync(resolve(outDir,name))
}
writeFileSync(resolve(outDir,'usage.js'),'document.currentScript.dataset.parts='+JSON.stringify(JSON.stringify(index))+';\n')
