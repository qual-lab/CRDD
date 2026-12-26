import {definitions} from '../Contracts/registry.ts'
import {expand,variable} from '../Contracts/attributes.ts'
import {catalog} from '../catalog.ts'

import {roles,prefix} from './Semantic/Base/roles.ts'
type Layer={color:RGBA;offsetX:Dimension;offsetY:Dimension;blur:Dimension;spread:Dimension;inset:boolean}
type Dimension={unit:'px';value:number}
// 影・ぼかし・スクロールバーの太さはテーマの定義（Brands/*/Themes の shadow・blur・size）が型付きの値で持つ。影なしは空の層 []、ぼかしなしは 0px。
function shadowCSS(layers:Layer[]){
 return layers.map(l=>(l.inset?'inset ':'')+[l.offsetX,l.offsetY,l.blur,l.spread].map(x=>x.value+'px').join(' ')+' '+cssColor(l.color)).join(',')||'none'
}

const {entries,bindings}=expand(definitions,new Map(catalog.map(it=>[it.key,it.path.split('/')[0]!])),new Set(catalog.filter(it=>it.category==='Custom').map(it=>it.key)))
const contracts=Object.fromEntries(definitions.map(d=>[d.owner,d.contract]))
const flat=(t:Token)=>{
 const v=t.$value
 return t.$type==='shadow'?shadowCSS(v as Layer[]):t.$type==='color'?cssColor(v as RGBA):Array.isArray(v)?v.map(x=>['system-ui','serif','sans-serif','monospace'].includes(String(x))?x:JSON.stringify(x)).join(','):typeof v==='object'&&'unit' in v?v.value+v.unit:String(v)
}
function semanticBase(data:Dict,out:Dict,expressions:Record<string,string>,raw:Dict,profile:string,override:Dict){
 const inputs:Dict={...data}
 for(const [k,v] of Object.entries(out))inputs['color.'+k]=v
 const links:Record<string,string[]>={},formulas:Record<string,string>={},declarations:Dict={}
 const role=(k:string)=>k==='color.rail-muted'?profile==='lagoon'?'color.chrome-text':'color.muted':k==='color.rail-current'?profile==='lagoon'?'color.chrome-text':'color.focus':k
 function sources(src:string):string[]{
   if(src==='color.clear')return ['Primitive.Color.Transparent']
   if(src.startsWith('Primitive.'))return [src]
   const expr=expressions[role(src).slice(6)]
   if(expr&&src.startsWith('color.')){
    const inputs=[...expr.matchAll(/var\(--([\w-]+)\)/g)].flatMap(([,v])=>sources(v!.startsWith('Primitive-')?v!.replaceAll('-','.'): 'color.'+v))
    if(expr.includes(',transparent)'))inputs.push('Primitive.Color.Transparent')
    return inputs
   }
   const v=raw[role(src)]?.$value
   return typeof v==='string'&&v.startsWith('{')?sources(v.slice(1,-1)):[]
 }
 function assign(key:string,src:string,type?:string){
  const value=inputs[role(src)]??(src==='color.clear'?data['Primitive.Color.Transparent']:undefined)
  if(!value||type&&value.$type!==type)throw Error('用途の参照・型不正 '+key+' '+src)
  const refs=links[key]=sources(src)
  if(value.$type==='color'&&!refs.length)throw Error('色の出典不足 '+key)
  if(refs.length>1){
   const formula=(k:string):string=>{
    const exp=expressions[k]
    if(exp)return exp.replace(/var\(--([\w-]+)\)/g,(_,name:string)=>name.startsWith('Primitive-')?'var(--'+name+')':formula(name))
    return 'var('+variable(sources('color.'+k)[0]!)+')'
   }
   formulas[key]=formula(role(src).slice(6))
  }
  declarations[key]=refs.length===1?{$type:value.$type,$value:'{'+refs[0]+'}'}:value
 }
 for(const [key,[src]] of Object.entries(roles))assign(prefix+key,src)
 for(const [key,value] of Object.entries(override)){
   const id=prefix+key
   if(declarations[id]?.$type!==value.$type)throw Error('未登録・型不一致 '+key)
   const v=value.$value
   if(value.$type==='color'&&!(typeof v==='string'&&/^\{Primitive\.Color\.[\w.]+\}$/.test(v)))throw Error('基本色参照が必要 '+key)
   declarations[id]=value
   links[id]=typeof v==='string'&&v.startsWith('{')?[v.slice(1,-1)]:[]
   delete formulas[id]
 }
 for(const e of entries){
   if(e.alias){
    links[e.key]=[e.alias]
    declarations[e.key]={$type:e.type,$value:'{'+e.alias+'}'}
   }else assign(e.key,e.recipe,e.type)
 }
 const all=resolveTokens({...Object.fromEntries(Object.entries(data).filter(([k])=>k.startsWith('Primitive.'))),...declarations})
 const tokens:Dict={},usage:Dict={}
 for(const k of Object.keys(declarations))(k.startsWith(prefix)?tokens:usage)[k]=all[k]!
 return {tokens,usage,declarations,links,expressions:formulas}
}
function declarations(base:ReturnType<typeof semanticBase>,data:Dict){
 const used=new Set<string>()
 for(const e of entries)if(e.property==='Opacity'&&!(Number(base.usage[e.key]!.$value)>=0&&Number(base.usage[e.key]!.$value)<=1))throw Error('不透明度範囲外 '+e.key)
 return Object.entries(base.declarations).map(([key,t])=>{
  const name=variable(key)
  if(used.has(name.toLowerCase()))throw Error('CSS名衝突 '+key)
  used.add(name.toLowerCase())
  const v=t.$value
  return name+':'+(base.expressions[key]??(typeof v==='string'&&v.startsWith('{')?'var('+variable(v.slice(1,-1))+')':flat(t)))
 }).join(';')
}
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {validateIcons,type IconOverrides} from '../Assets/Icons/symbols.ts'
import {mixes,resolveDerived,type MixRecipe} from './derived.ts'
import {roleNames,applies} from '../Themes/roles.ts'
import type {Mode} from '../Themes/modes.ts'
type RGBA={colorSpace:'srgb';components:number[];alpha:number}
type Token={$type:string;$value:RGBA|number|string|string[]|Layer[]|{unit:string;value:number}}
type Dict=Record<string,Token>
type Source={$ref?:string}
type Recipe={version:string;sets:Record<string,{sources:Source[]}>;modifiers:Record<string,{contexts:Record<string,Source[]>;default:string}>;resolutionOrder:Source[]}
type Theme={name:string;source:string;profile?:string;logo?:string;image?:string;icons?:IconOverrides}
type Brand={defaultTheme:string;themes:Record<string,Theme>;name:string;logo:string;image:string;icons:IconOverrides}
const read=(file:string)=>JSON.parse(readFileSync(resolve(import.meta.dirname,file),'utf8'))
function rgb(c:RGBA){
 if(c.colorSpace!=='srgb'||c.components.length!==3||![...c.components,c.alpha].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('sRGBの範囲外')
 return c.components.map(v=>+(v*255).toFixed(8))
}
function mix(a:RGBA,b:RGBA,pct:number):RGBA{
 const u=a.alpha*pct/100,v=b.alpha*(100-pct)/100,alpha=u+v
 return {colorSpace:'srgb',components:a.components.map((x,i)=>alpha?(x*u+b.components[i]!*v)/alpha:0),alpha}
}
function cssColor(c:RGBA){
 const values=rgb(c)
 return c.alpha===1&&values.every(Number.isInteger)?'#'+values.map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase():'rgba('+values+','+c.alpha+')'
}
function flatten(input:Record<string,unknown>,path='',type=''):Dict{
 const result:Dict={}
 for(const [key,node] of Object.entries(input)){
  if(key==='$type')continue
  if(!/^[\w-]+$/.test(key)||!node||typeof node!=='object')throw Error('対応外の定義 '+key)
  const name=path+key,t=node as Token
  if('$value' in node)result[name]={$type:t.$type||type,$value:t.$value}
  else Object.assign(result,flatten(node as Record<string,unknown>,name+'.',t.$type||type))
 }
 return result
}
export function resolveTokens(input:Dict){
 const resolved:Dict={},stack=new Set<string>()
 function get(key:string):Token{
  if(resolved[key])return resolved[key]
  const t=input[key]
  if(!t||stack.has(key))throw Error('参照不足・循環 '+key)
  stack.add(key)
  const value=t.$value
  const token=typeof value==='string'&&/^\{[\w.-]+\}$/.test(value)?get(value.slice(1,-1)):t
  if(token.$type!==t.$type)throw Error('参照型不整合 '+key)
  const v=token.$value
  switch(token.$type){
   case 'shadow':
    if(!Array.isArray(v))throw Error(key)
    for(const l of v as Layer[]){
     rgb(l.color)
     if(typeof l.inset!=='boolean'||l.blur.value<0||[l.blur,l.offsetX,l.offsetY,l.spread].some(d=>d.unit!=='px'||!Number.isFinite(d.value)))throw Error(key)
    }
    break
   case 'color':rgb(v as RGBA);break
   case 'dimension':if(!v||typeof v!=='object'||!('unit' in v)||v.unit!=='px'||!Number.isFinite(v.value))throw Error(key);break
   case 'fontFamily':if(!Array.isArray(v)||!v.length||!v.every(f=>typeof f==='string'&&/^[\w \u3000-\u9fff-]+$/.test(f)))throw Error(key);break
   case 'fontWeight':if(typeof v!=='number'||v<1||v>1000)throw Error('fontWeight 範囲外 '+key);break
   case 'strokeStyle':if(v!=='solid'&&v!=='dashed')throw Error(key);break
   case 'number':if(!Number.isFinite(v))throw Error(key);break
   default:throw Error('対応外の型 '+key)
  }
  stack.delete(key)
  return resolved[key]=token
 }
 for(const k of Object.keys(input))get(k)
 return resolved
}
const token=(c:RGBA):Token=>({$type:'color',$value:c})
// 固定色は階層を保つ。RGBの共有は同じ具体名の components へのローカル参照だけ。
function primitiveSet(base:Dict){
 const colors:Record<string,string>={},mixed:Dict={},rgbSources:Record<string,string>={}
 const resolving=new Set<string>()
 const formulas:Record<string,MixRecipe>=mixes
 function get(key:string):RGBA{
  if(resolving.has(key))throw Error('基本色の循環 '+key)
  const t=base[key]??mixed[key]
  if(colors[key])return t!.$value as RGBA
  resolving.add(key)
  const formula=formulas[key]
  let value:RGBA
  if(formula){
   if(t)throw Error('基本色の重複 '+key)
   const [x,p,y,output]=formula
   if(!(p>0&&p<100))throw Error('混色の比率 '+key)
   value=mix(get(x),get(y),p)
   if(output==='opaque')value={...value,alpha:1}
   mixed[key]=token(value)
   // 8ビットのrgb()に丸めず、後続の混色にも解決済みの成分を渡す。
   colors[key]=output==='opaque'?'color(srgb '+value.components.join(' ')+')':'color-mix(in srgb,'+colors[x]+' '+p+'%,'+colors[y]+')'
  }else{
   if(t?.$type!=='color')throw Error('基本色の参照不足 '+key)
   value=t.$value as RGBA
   if(!Array.isArray(value.components)){
    const ref=(value.components as {$ref?:string})?.$ref
    const link=ref?.match(/^#\/(Primitive\/Color\/\w+\/\w+\/\w+)\/\$value\/components$/)?.[1]?.replaceAll('/','.')
    if(!link||!base[link]||link.split('.').slice(0,4).join('.')!==key.split('.').slice(0,4).join('.'))throw Error('RGB参照不正 '+key)
    value={...value,components:get(link).components}
    rgbSources[key]=link
    base[key]=token(value)
   }
   if(Math.abs(value.alpha*100-Math.round(value.alpha*100))>1e-8)throw Error('固定色の不透明度は整数% '+key)
   colors[key]=cssColor(value)
  }
  resolving.delete(key)
  return value
 }
 for(const k of [...Object.keys(base),...Object.keys(formulas)])get(k)
 const levels=new Map<string,RGBA>()
 for(const k of Object.keys(colors).sort()){
  const v=get(k)
  if(k==='Primitive.Color.Transparent'&&v.alpha===0)continue
  const [,name,level]=/^(Primitive\.Color\.[A-Z][a-zA-Z]*\.[A-Z][a-zA-Z]*)\.(L[1-5]|Solid)$/.exec(k)??[]
  if(!name||!level||v.alpha<=0||((level==='Solid')!==(v.alpha===1)))throw Error('基本色の強度 '+k)
  const prev=levels.get(name)
  if(prev&&rgb(prev).some((c,i)=>c!==rgb(v)[i]))throw Error('同一色のRGB不一致 '+name)
  if(prev&&prev.alpha>=v.alpha)throw Error('強度の逆転 '+name)
  levels.set(name,v)
 }
 return {colors,mixed,rgbSources}
}
export function compile(load=read,overrides:Record<string,Dict>={}){
 const spec:Recipe=load('resolver.json'),assets:Record<string,Brand>=load('Brands/assets.json')
 if(spec.version!=='2025.10')throw Error('Resolver版不一致')
 const base=flatten(load('Primitive/colors.tokens.json'))
 const {mixed,colors,rgbSources}=primitiveSet(base)
 const ids=Object.keys(spec.modifiers.theme!.contexts)
 const defaultMode=spec.modifiers.theme!.default
 if(!ids.includes(defaultMode))throw Error('既定テーマが候補にありません')
 const brands=Object.keys(spec.modifiers.brand?.contexts??assets)
 const defaultBrand=spec.modifiers.brand?.default??brands[0]??''
 if(assets[defaultBrand]?.defaultTheme!==defaultMode)throw Error('既定テーマ不一致')
 if(!brands.includes(defaultBrand)||brands.length===0||(!spec.modifiers.brand&&brands.length!==1))throw Error('ブランド軸と登録の不一致')
 const resources:Record<string,Brand & {family:string[];mark:string;reason:string}>={}
 const semantic:Record<string,Record<string,ReturnType<typeof semanticBase>>>={}
 const sources=new Map<string,Dict>()
 function collect(axes:Record<string,string>){
  const input:Dict={}
  for(const entry of spec.resolutionOrder){
   const [,group,name]=entry.$ref?.split('/')??[]
   if(!name||!['common','brand','theme','width','pointer'].includes(name))throw Error('対応外の軸')
   const modifier=spec.modifiers[name]
   if(name==='theme'){
    const brand=assets[axes.brand!]!
    const selected=brand.themes[axes.theme??brand.defaultTheme]
    if(!selected)throw Error('テーマ未提供')
    axes={...axes,theme:selected.source}
   }
   const refs=group==='sets'?spec.sets[name]?.sources:modifier?.contexts[axes[name]??modifier.default]
   if(!refs)throw Error('条件不足 '+name)
   const seen=new Set<string>()
   for(const {$ref:file} of refs){
    if(!file)continue
    if(!sources.has(file)){
     if(file!=='../Generated/mixes.tokens.json'&&!/^(Primitive|Brands\/[a-z0-9-]+(?:\/Themes)?|Semantic\/Base|Conditions)\/[\w-]+\.tokens\.json$/.test(file))throw Error('参照先不正 '+file)
     sources.set(file,file==='../Generated/mixes.tokens.json'?mixed:file==='Primitive/colors.tokens.json'?base:flatten(load(file)))
    }
    for(const [key,t] of Object.entries(sources.get(file)!)){
     const scope=key.split('.')[0]!
     const allowed=name==='common'?['Primitive','text','space','size','effect','line']:name==='brand'?['brand','text','space','size','radius']:name==='theme'?['color','radius','text','space','size','shadow','blur']:['space','size']
     if(scope==='Primitive'&&file!=='Primitive/colors.tokens.json'&&file!=='../Generated/mixes.tokens.json')throw Error('基本色の上書き禁止 '+file)
     const responsiveType=name==='width'&&scope==='text'&&t.$type==='dimension'&&
       ['control-label','bar-meta','page-title','overview-title','admin-title','detail-title','scale-large','scale-xlarge','scale-xxlarge','overlay-title','work-title','metric','prose'].includes(key.slice(5))
     if((!allowed.includes(scope)&&!responsiveType)||scope==='brand'&&!['brand.mark','brand.family'].includes(key))throw Error('変更禁止 '+name+':'+key)
     if(seen.has(key))throw Error('同一条件での重複 '+key)
     seen.add(key)
     if(typeof t.$value==='string'&&t.$value.startsWith('{')&&scope!=='color'&&scope!=='Primitive'&&key!=='brand.mark'&&!/^\{(size|space|text|brand|radius)\./.test(t.$value))throw Error('参照方向不正 '+key)
     if(key==='brand.mark'&&!/^\{Primitive\.Color\.[\w.]+\}$/.test(String(t.$value)))throw Error('識別色は基本色参照 '+key)
     input[key]=t
    }
   }
  }
  return {input,values:resolveTokens(input)}
 }
 const modes:Record<string,Record<string,string>>={},shape:Record<string,{panel:number;control:number}>={}
 const marks:Dict={}
 const exchange:Record<string,Record<string,Dict>>={},sheets:string[]=[]
 const layout=(data:Dict)=>{
  const seen=new Set<string>()
  return Object.entries(data).filter(([k])=>/^(space|size|text)\./.test(k)).map(([key,{$value:v}])=>{
   const property='--'+key.replace(/^text\./,'type-').replace(/^(size|space)\./,'')
   if(seen.has(property))throw Error('CSS出力重複 '+property)
   seen.add(property)
   return property+':'+(Array.isArray(v)?v.map(f=>f==='monospace'?f:JSON.stringify(f)).join(','):typeof v==='number'?v:(v as {value:number}).value+'px')}).join(';')
 }
 for(const brand of brands){
  if(!/^[a-z][a-z0-9-]*$/.test(brand))throw Error('ブランドID不正')
  const asset=assets[brand]
  if(!asset)throw Error('登録なし '+brand)
  semantic[brand]={}
  if(!Object.hasOwn(asset.themes,asset.defaultTheme))throw Error('既定テーマ未提供')
  validateIcons(asset.icons)
  for(const [id,option] of Object.entries(asset.themes)){
   if(!/^[a-z][a-z0-9-]*$/.test(id)||!ids.includes(option.source)||!option.name)throw Error('テーマ登録不正 '+id)
   if(option.icons)validateIcons(option.icons)
   for(const image of [option.image,option.logo])if(image&&(!/^[-\w]+\.(svg|png|jpg)$/.test(image)||!existsSync(resolve(import.meta.dirname,'../Assets/Brands',brand,image))))throw Error('テーマ素材不正 '+image)
  }
  const missing=[asset.logo,asset.image].some(p=>!/^[-\w]+\.(svg|png|jpg)$/.test(p)||!existsSync(resolve(import.meta.dirname,'../Assets/Brands',brand,p)))
  const {values}=collect({brand})
  const family=values['brand.family']!.$value as string[],mark=cssColor(values['brand.mark']!.$value as RGBA)
  marks[brand]=values['brand.mark']!
  resources[brand]={...asset,mark,family,reason:missing?'必須のブランド素材がありません':''}
  const root='.system[data-brand="'+brand+'"]'
  const brandStyle='--brand-mark:'+mark+';--type-sans:'+family.map(x=>['system-ui','sans-serif','serif'].includes(x)?x:JSON.stringify(x)).join(',')+';'
  sheets.push((brand===defaultBrand?'.system,.crdd-type,':'')+root+'{'+brandStyle+'}')
  const table:Record<string,Dict>={}
  exchange[brand]=table
  for(const [theme,option] of Object.entries(asset.themes)){
   const profile=option.profile??option.source
   const {input,values}=collect({brand,theme}),out:Dict={},refs:Record<string,string>={},vars:string[]=[]
   for(const [key,t] of Object.entries(values)){
    if(!key.startsWith('color.'))continue
    const role=key.slice(6),ref=String(input[key]!.$value).slice(1,-1)
    if(!/^(Primitive\.Color\.[\w.]+|brand.mark)$/.test(ref))throw Error('配色の参照元不正 '+key)
    const id=ref
    vars.push('--'+role+':'+(ref==='brand.mark'?'var(--brand-mark)':'var(--'+id.replaceAll('.','-')+')'))
    refs[role]=ref==='brand.mark'?'brand.mark':id
    out[role]=t
   }
   for(const [key,expr] of Object.entries(resolveDerived(profile as Mode))){
    if(out[key])throw Error('役割の重複 '+theme+':'+key)
    const alias=expr.match(/^var\(--([\w-]+)\)$/)
    if(alias){
     const target=out[alias[1]!]
     if(!target)throw Error('派生参照不足 '+expr)
     out[key]=target
     vars.push('--'+key+':'+expr)
     continue
    }
    const parts=expr.match(/^color-mix\(in srgb,var\(--([\w-]+)\) (\d+)%,(?:var\(--([\w-]+)\)|transparent)\)$/)
    if(!parts)throw Error('混色式不正 '+key)
    const get=(k:string)=>{
     const source=out[k]??values[k.replaceAll('-','.')]
     if(!source)throw Error('派生参照不足 '+k)
     return source.$value as RGBA
    }
    out[key]=token(mix(get(parts[1]!),parts[3]?get(parts[3]):{colorSpace:'srgb',components:[0,0,0],alpha:0},Number(parts[2])))
    vars.push('--'+key+':'+expr)
   }
   for(const key of Object.keys(roleNames))if(applies(key,profile)&&!out[key])throw Error('必須役割不足 '+theme+':'+key)
   for(const key of Object.keys(out))if(!applies(key,profile))throw Error('適用対象外 '+theme+':'+key)
   const radius=(k:string)=>(values['radius.'+k]!.$value as {value:number}).value
   if(brand===defaultBrand)shape[theme]={panel:radius('panel'),control:radius('control')}
   if(brand===defaultBrand)modes[theme]=refs
   table[theme]=out
   const baseSet=semanticBase(values,out,resolveDerived(profile as Mode),input,profile,overrides[theme]??{})
   semantic[brand]![theme]=baseSet
   const selector=(brand===defaultBrand?'.system:not([data-brand])[data-mode="'+theme+'"],':'')+root+'[data-mode="'+theme+'"]'
   // 0px は効果なし。所有者の寸法をその描画先で解決する（親面の計算値を継承しない）。
   for(const e of entries.filter(item=>item.cssProperty==='--blur')){
    const amount=baseSet.usage[e.key]!.$value as Dimension
    if(amount.value<0)throw Error('負のぼかし '+e.key)
    sheets.push(':is('+selector+') '+e.target+'{--glass:'+(amount.value===0?'none':'blur(var(--blur))')+'}')
   }
   sheets.push(selector+'{'+vars.join(';')+';--radius:'+radius('panel')+'px;--control-radius:'+radius('control')+'px;'+layout(values)+';'+declarations(baseSet,values)+'}')
  }
 }
 const shared=collect({brand:defaultBrand}).values
 const basic='.system,.crdd-type'
 sheets.unshift(basic+'{'+layout(shared)+';'+Object.entries(colors).map(([k,v])=>'--'+k.replaceAll('.','-')+':'+v).join(';')+'}')
 const conditions:Record<string,Dict>={}
 // 幅と入力方式を同時に指定したときも、最後の上書き後に別名を解決する。
 for(const brand of brands)for(const theme of Object.keys(assets[brand]!.themes)){
  const original=collect({brand,theme}).values
  for(const [choice,width,pointer] of [['narrow','narrow','fine'],['coarse','normal','coarse'],['narrowCoarse','narrow','coarse']] as const){
   const {values}=collect({brand,theme,width,pointer})
   const diff=Object.fromEntries(Object.entries(values).filter(([k,t])=>/^(space|size|text)\./.test(k)&&t!==original[k]&&!Object.is(t.$value,original[k]?.$value)))
   if(brand!==defaultBrand||theme!==defaultMode)continue
   conditions[choice]=diff
  }
 }
 const narrow='(max-width:880px)',coarse='(pointer:coarse)'
 function conditional(diff:Dict){
   const css=[layout(diff)]
   for(const [path,[source]] of Object.entries(roles))if(diff[source])css.push(variable(prefix+path)+':'+flat(diff[source]!))
   // 別名（Variant 間・状態間・継承）は条件の後も参照のまま残し、値の持ち主だけを条件の値へ置き換える。
   for(const e of entries)if(!e.alias&&diff[e.recipe])css.push(variable(e.key)+':'+flat(diff[e.recipe]!))
   return css.join(';')
 }
 const media=(query:string,selector:string,diff:Dict)=>'@media'+query+'{'+selector+'{'+conditional(diff)+'}}'
 const preview='.system.system.system[data-narrow=true]'
 sheets.push(preview+'{'+conditional(conditions.narrow!)+'}',media(narrow,'.system.system.system,.crdd-type',conditions.narrow!),media(coarse,'.system.system.system,.crdd-type',conditions.coarse!),
  media(narrow+' and '+coarse,'.system.system.system,.crdd-type',conditions.narrowCoarse!),media(coarse,preview,conditions.narrowCoarse!))
 sheets.push(bindings)
 return {entries,contracts,semantic,rgbSources,defaultMode,marks,colors,modes,shape,brands:resources,defaultBrand,exchange,css:sheets.join('\n'),mixed,shared,conditions}
}
