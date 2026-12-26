import {symbols} from '../Design_System/metadata.ts'
function icons(text:string){
 const keys=text.split(/\s+/).filter(Boolean)
 if(keys.some(k=>!Object.hasOwn(symbols,k)))throw Error('未知の素材キー: '+text)
 return keys
}
import {catalog} from '../Design_System/metadata.ts'
import {readFileSync, readdirSync} from 'node:fs'
import {resolve} from 'node:path'

export type Part={id:string;revision:number;name:string;icons:string[];key:string;assetVersion:string;sample:string;definition:string;components:string[]}
/** parts は画面の直接の利用、frame は所属する UI 定義の共通枠（例：UI-000021 の CrddWorkbench）を経由する利用。
 * 同じ部品を画面が直接使い、共通枠も使う場合は両方に載せる（利用の経路を数え、画面の数は重ねない）。 */
type Screen={owner:string;id:string;name:string;icons:string[];parts:string[];frame:string[];unused:Record<string,string[]>;frameUnused:Record<string,string[]>}

function capture(source:string,pattern:RegExp,context:string){
 const matches=Array.from(source.matchAll(pattern))
 if(matches.length!==1||!matches[0]?.[1])throw Error('定義の欠落・重複: '+context+' '+pattern.source)
 return matches[0][1]
}

export function registry(base=import.meta.dirname){
 const parts:Part[]=[],screens:Screen[]=[]
 const renderers=new Map<string,string>()
 /** 廃止した定義 → 後継。後継が廃止済みなら、その後継へたどる（現行の定義に届くこと）。 */
 const retired=new Map<string,string[]>()
 const compositions=new Map<Part,[string,string]>()
 const read=(path:string)=>readFileSync(resolve(base,path),'utf8')
 const dirs=readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()||d.isSymbolicLink())
 for(const dir of dirs){
   if(['node_modules','Assets','Generated'].includes(dir.name))continue
   if(!/^(UI|SCR|CMP|PAT|CMD)-[0-9]{6}$/.test(dir.name)||dir.isSymbolicLink())throw Error('不正な定義ディレクトリ: '+dir.name)
 }
 for(const id of dirs.map(d=>d.name).sort()){
   if(!/^(CMP|PAT)-/.test(id))continue
   const component=id.startsWith('CMP-')
   const file=id+'/'+(component?'component':'pattern')+'_definition.md'
   const md=read(file)
   if(md.includes('- 状態: 廃止・移行済み')){
     if(!md.startsWith('# '+id+' '))throw Error('旧ID不一致: '+id)
     retired.set(id,capture(md,/^- 後継: ((?:(?:CMP|PAT)-\d{6} ?)+)\r?$/gm,id).trim().split(' '))
     continue
   }
   const name=capture(md,/^# (?:CMP|PAT)-\d{6} (.+)$/gm,id).trim()
   const revision=Number(capture(md,/^- 定義版: ([1-9]\d*)\r?$/gm,id))
   const key=capture(md,/^- 技術キー: `([A-Za-z]+\/[A-Za-z][A-Za-z0-9_]*)`\r?$/gm,id)
   const assetVersion=capture(md,/^- 対象資産版: `([\w.-]+)`\r?$/gm,id)
   const sample=capture(md,/^- 操作見本: \[[^\]]+\]\(\.\.\/\.\.\/Design_System\/([\w/]+\.html)\)\r?$/gm,id)
   if(!md.startsWith('# '+id+' ')||!md.includes('- '+id.slice(0,3)+' ID: `'+id+'`')||
      !key.startsWith(component?'Components/':'Patterns/')||!sample.startsWith(key+'/')||
      parts.some(p=>p.key===key))throw Error('ID・技術キー不一致または重複: '+id)
   const doc=read('../Design_System/'+sample)
   if(!doc.includes('data-key="'+key+'"')||!doc.includes('data-version="'+assetVersion+'"'))
     throw Error('見本の技術キー・資産版不一致: '+id)
   const entry=catalog.find(x=>x.path===sample)
   if(!entry||key.split('/')[1]!==entry.key||!doc.includes('data-part="'+entry.key+'"'))throw Error('カタログ不一致: '+id)
   const components:string[]=[]
   const part={id,name,revision,key,assetVersion,sample,definition:file,components,icons:icons(md.match(/^- 素材キー: (.+)$/m)?.[1]??'')}
   if(part.icons.length)renderers.set(id,capture(md,/^- 描画部品: (CMP-\d{6})\r?$/gm,id))
   parts.push(part)
   if(!component||md.includes('## 構成部品')||doc.includes('<dt>構成部品</dt>'))compositions.set(part,[md,doc])
 }
 const reaches=(id:string,seen:string[]):boolean=>parts.some(x=>x.id===id)||!seen.includes(id)&&(retired.get(id)?.every(next=>reaches(next,[...seen,id]))??false)
 for(const [id,next] of retired)if(!next.every(n=>reaches(n,[id])))throw Error("後継なし: "+id)
 if(parts.length!==catalog.length)throw Error("未定義の登録項目")
 for(const [part,[md,doc]] of compositions){
     const {id,components}=part
     const block=capture(md,/^## 構成部品\r?\n([^#]+)/gm,id)
     for(const line of block.split(/\r?\n/).filter(Boolean)){
       if(line==='なし')continue
       const match=/^- \[((?:CMP|PAT)-\d{6})\]\(\.\.\/([^()]+)\) 第(\d+)版$/.exec(line)
       const ref=parts.find(x=>x.id===match?.[1])
       if(!match||!ref||components.includes(ref.id)||ref.definition!==match[2]||ref.revision!==Number(match[3])||
          !(doc.match(/<dt>構成部品<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1]??"").includes('href="../../'+ref.sample+'"'))throw Error('構成部品の参照不一致: '+id+' '+line)
       components.push(ref.id)
     }
     for(const link of (doc.match(/<dt>構成部品<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1]??"").matchAll(/href="\.\.\/\.\.\/((?:Components|Patterns)\/[^"]+\.html)"/g)){
       if(!parts.some(x=>x.sample===link[1]&&components.includes(x.id)))throw Error('構成部品が未登録: '+id)
     }
 }
 function visit(part:Part,path:string[]){
   if(path.includes(part.id))throw Error('構成の循環: '+part.id)
   for(const id of part.components)visit(parts.find(x=>x.id===id)!,[...path,part.id])
 }
 for(const part of parts){
   visit(part,[])
 }
 /** 利用定義（{id, revision, unused?} の配列）を登録済みの部品と照合する。 */
 const usage=(owner:string,refs:unknown)=>{
   if(!Array.isArray(refs))throw Error('利用定義は配列: '+owner)
   const ids:string[]=[],unused:Record<string,string[]>={}
   for(const ref of refs){
     const part=parts.find(p=>p.id===ref?.id)
     if(!part||part.revision!==ref.revision||ids.includes(part.id)||Object.keys(ref).some(k=>!['id','revision','unused'].includes(k)))throw Error('参照の欠落・重複・版不一致: '+owner+' → '+ref?.id)
     if(ref.unused!==undefined){
       const list:unknown=ref.unused
       if(!Array.isArray(list)||!list.length||list.some(k=>!part.components.includes(k))||new Set(list).size!==list.length)
         throw Error('不使用の構成部品が不正: '+owner+' → '+part.id)
       unused[part.id]=list
     }
     ids.push(part.id)
   }
   return {ids,unused}
 }
 /** UI 定義の共通枠の利用（usage.json がある UI 定義だけ）。 */
 const frames=new Map<string,{ids:string[];unused:Record<string,string[]>}>()
 for(const dir of dirs){
   if(!dir.name.startsWith('UI-')||!readdirSync(resolve(base,dir.name)).includes('usage.json'))continue
   frames.set(dir.name,usage(dir.name,JSON.parse(read(dir.name+'/usage.json'))))
 }
 for(const id of dirs.map(d=>d.name).sort()){
   if(!id.startsWith('SCR-'))continue
   const html=read(id+'/screen_definition.html')
   if(!html.includes('data-id="'+id+'"')||!html.includes('src="../Generated/'+id+'.js"'))throw Error('画面の入口不一致: '+id)
   const name=capture(html,/<title>([^<]+)<\/title>/g,id)
   const defined:unknown=JSON.parse(read(id+'/usage.json'))
   if(!defined||typeof defined!=='object'||Array.isArray(defined)||Object.keys(defined).some(k=>!['frame','parts'].includes(k)))throw Error('利用定義の形が不正: '+id)
   const {frame:via,parts:refs}=defined as {frame?:unknown;parts?:unknown}
   const {ids,unused}=usage(id,refs)
   if(html.includes('data-icons='))renderers.set(id,capture(html,/data-renderer="(CMP-\d{6})"/g,id))
   const owner=capture(html,/data-owner="(UI-\d{6})"/g,id)
   if(!dirs.some(d=>d.name===owner))throw Error('所属先なし: '+owner)
   if(via!==undefined&&(via!==owner||!frames.has(owner)))throw Error('共通枠の参照が不正: '+id+' → '+String(via))
   const shared=via===undefined?undefined:frames.get(owner)!
   screens.push({owner,id,name,parts:ids,frame:shared?.ids??[],unused,frameUnused:shared?.unused??{},icons:icons(html.match(/data-icons="([^"]+)"/)?.[1]??'')})
 }
 const owners=[...parts,...screens].filter(x=>x.icons.length)
 const materials=Object.entries(symbols).map(([key,{name}])=>{
   const sources=owners.filter(item=>item.icons.includes(key))
   const ids=sources.map(x=>x.id)
   const draw=sources.map(source=>{
     const candidates='components' in source?source.components:[...new Set([...source.parts,...source.frame])]
     const renderer=parts.find(p=>candidates.includes(p.id)&&p.id===renderers.get(source.id))
     if(!renderer)throw Error('描画部品がありません: '+source.id+' '+key)
     return renderer.id
   })
   return {key,name,ids,renderers:[...new Set(draw)],rendererByOwner:Object.fromEntries(ids.map((id,i)=>[id,draw[i]]))}
 })
 const units=dirs.filter(d=>d.name.startsWith('UI-')).map(d=>{
   const id=d.name
   const name=capture(read(id+'/ui_definition.md'),/^# UI-\d{6} (.+)$/gm,id).trim()
   const own=frames.get(id)
   return {id,name,trial:readdirSync(resolve(base,id)).includes('Trials'),parts:own?.ids??[],unused:own?.unused??{}}
 })
 return {parts,screens,materials,units}
}
