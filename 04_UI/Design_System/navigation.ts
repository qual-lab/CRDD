import {reading} from './reading.ts'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,posix} from 'node:path'
import {catalog,categories,isPattern,patternCategories} from './catalog.ts'
type Page={id:string;parent:string;name:string;path:string;category?:string;kind?:string;lead?:string;uses?:string[];order:number}
export function validate(pages:Page[],base=import.meta.dirname){
 const ids=new Map(pages.map(p=>[p.id,p]))
 if(ids.size!==pages.length)throw Error('目次キーの重複')
 for(const page of pages){
  if(!/^[\w-]+$/.test(page.id)||!page.name||!/^[\w/]+\.html$/.test(page.path)||!existsSync(resolve(base,page.path)))throw Error('目次の参照不正: '+page.id)
  const seen=new Set([page.id])
  let p=page
  while(p.parent){
   if(seen.has(p.parent))throw Error('目次の循環: '+p.parent)
   seen.add(p.parent)
   const parent=ids.get(p.parent)
   if(!parent)throw Error('目次の親なし: '+p.parent)
   p=parent
  }
 }
 return pages
}
export function navigation(){
 const pages:Page[]=[]
 function add(id:string,parent:string,name:string,path:string,lead?:string,category?:string){
   pages.push({id,parent,name,path,kind:parent==="components"?"component":parent==="patterns"?"pattern":id,order:pages.length,...(category?{category}:{}),...(lead?{lead}:{})})
 }
 add('guidelines','','Guidelines','Guidelines/index.html')
 // 親＋子8ページ。旧「ブランド一覧」「テーマ一覧」は「ブランドとテーマ」の節へ統合し、旧URLは転送で残す。
 add('concept','guidelines','デザインコンセプト','design_system.html')
 add('structure','guidelines','デザインシステムの構造','Guidelines/structure.html')
 add('layout','guidelines','画面構成','Guidelines/layout.html')
 add('map','guidelines','パターン構成図','Guidelines/map.html')
 add('responsive','guidelines','レスポンシブ設計','Guidelines/responsive.html')
 add('principles','guidelines','共通設計原則','Guidelines/usage.html')
 add('brand','guidelines','ブランドとテーマ','Guidelines/brand.html')
 add('combinations','guidelines','見え方の比較','Guidelines/combinations.html')
 add('patterns','','Patterns','Patterns/index.html')
 add('components','','Components','Components/index.html')
 add("tokens","","Tokens","Tokens/index.html")
 add("primitive","tokens","Primitive","Tokens/primitive.html")
 add("semantic","tokens","Semantic","Tokens/semantic.html")
 add("icons","","Icons","Assets/icons.html")
 for(const cat of [...patternCategories,...Object.keys(categories).filter(c=>!(patternCategories as readonly string[]).includes(c))] as (keyof typeof categories)[]){
   for(const item of catalog.filter(x=>x.category===cat)){
     const doc=readFileSync(resolve(import.meta.dirname,item.path),'utf8')
     if(!doc.includes('data-part="'+item.key+'"'))throw Error('見本不一致: '+item.key)
     const lead=reading[item.key][0]
     add(item.key,isPattern(item)?'patterns':'components',item.name,item.path,lead,isPattern(item)?undefined:categories[item.category])
     const links=doc.match(/<dt>構成部品<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1]??''
     pages[pages.length-1]!.uses=Array.from(links.matchAll(/href=["']([^"'#?]+\.html)(?:#[^"']*)?["']/g),m=>{
       const target=posix.join(posix.dirname(item.path),m[1]!)
       const component=catalog.find(x=>x.path===target)
       if(!component)throw Error('構成部品の参照不正: '+target)
       return component.key
     })
   }
 }
 if(pages.filter(x=>x.parent==='components'||x.parent==='patterns').length!==catalog.length)throw Error('分類不一致')
 return validate(pages)
}
