import {navigation} from './navigation.ts'
import {build, type UserConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
import {writeFileSync, existsSync, lstatSync} from 'node:fs'

const root=import.meta.dirname
const outDir=resolve(root,'Generated')
if(existsSync(outDir)&&lstatSync(outDir).isSymbolicLink())throw Error('Generated must be local')
import {readFileSync} from 'node:fs'
import {input} from './Tokens/input.ts'
import {css,names} from './Themes/modes.ts'

async function bundle(entry:string,name:string,runtime:boolean){
 const globals:Record<string,string>=runtime?{}:{react:'Design.React','react/jsx-runtime':'Design.jsx','react-dom/client':'Design.dom','@design':'Design'}
 const config:UserConfig={
   root, publicDir:false, plugins:[react(),{name:'resolved-input',load(id){
    if(!id.replaceAll('\\','/').endsWith('/Tokens/input.ts'))return
    const {entries,semantic,contracts,rgbSources,defaultMode,colors,modes,shape,brands,defaultBrand,exchange,css,shared,mixed}=input
    return 'export const input='+JSON.stringify({entries,semantic,contracts,rgbSources,defaultMode,colors,modes,shape,brands,defaultBrand,exchange,css,shared,mixed})
   }}],
   define:{'process.env.NODE_ENV':'"production"'},
   build:{outDir,emptyOutDir:runtime,copyPublicDir:false,modulePreload:false,target:'es2022',
     lib:{entry:resolve(root,entry),name:runtime?'Design':'Example',formats:['iife'],fileName:()=>name+'.js',cssFileName:name},
     rollupOptions:{external:Object.keys(globals),output:{globals}}}
 }
 await build({...config,configFile:false})
}

await bundle('index.ts','system',true)
await bundle('gallery.tsx','gallery',false)
writeFileSync(resolve(outDir,'themes.css'),"@font-face{font-family:'Noto Sans JP';font-weight:100 900;font-display:swap;src:url(../Assets/Fonts/Noto_Sans_JP/NotoSansJP.woff2)}\n"+css)
writeFileSync(resolve(outDir,'themes.js'),'window.designThemes='+JSON.stringify(names)+';window.designBrands='+JSON.stringify(input.brands)+';window.defaultBrand='+JSON.stringify(input.defaultBrand)+';\n'+readFileSync(resolve(root,'Assets/options.js'),'utf8'))

const tree=(dict:typeof input.shared)=>{
 type Branch={[key:string]:Branch|typeof input.shared[string]}
 const result:Branch={}
 for(const [k,t] of Object.entries(dict)){
  const path=k.split('.'),leaf=path.pop()!
  let parent=result
  for(const key of path)parent=(parent[key]??={}) as Branch
  parent[leaf]=t
 }
 return result
}
writeFileSync(resolve(outDir,'mixes.tokens.json'),JSON.stringify(tree(input.mixed),null,2)+'\n')
const {Primitive,brand,radius,color,...layout}=tree(input.shared)
const resolved=Object.fromEntries(Object.entries(input.exchange).map(([id,themes])=>[id,{
 identity:{mark:input.marks[id],family:{$type:'fontFamily',$value:input.brands[id]!.family}},themes
}]))
writeFileSync(resolve(outDir,'resolved.tokens.json'),JSON.stringify({Primitive,layout,brands:resolved,conditions:Object.fromEntries(Object.entries(input.conditions).map(([k,v])=>[k,tree(v)])),radiusByTheme:Object.fromEntries(Object.entries(input.shape).map(([id,o])=>[id,Object.fromEntries(Object.entries(o).map(([k,value])=>[k,{$type:'dimension',$value:{value,unit:'px'}}]))]))},null,2)+'\n')
writeFileSync(resolve(outDir,'navigation.js'),'window.visualPages='+JSON.stringify(navigation())+';\n')
const collection=Object.fromEntries(Object.entries(input.semantic).flatMap(([brand,modes])=>Object.entries(modes).map(([id,m])=>[brand+'/'+id,{...tree(m.declarations),$extensions:{'design.sources':m.links,'design.formulas':m.expressions}}])))
writeFileSync(resolve(outDir,'semantic.tokens.json'),JSON.stringify({...tree(input.semantic[input.defaultBrand]![input.defaultMode]!.declarations),$extensions:{'design.modes':collection,'design.bindings':input.entries.map(e=>({...e,variable:e.key.slice(9).replaceAll('.','/')}))}},null,2)+'\n')
