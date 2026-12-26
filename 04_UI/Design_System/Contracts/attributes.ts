import {roles,prefix} from '../Tokens/Semantic/Base/roles.ts'
export const propertyTypes={
 Color:'color',Opacity:'number',Width:'dimension',Height:'dimension',MinWidth:'dimension',MinHeight:'dimension',MaxWidth:'dimension',MaxHeight:'dimension',
 PaddingInline:'dimension',PaddingBlock:'dimension',MarginInline:'dimension',MarginBlock:'dimension',Gap:'dimension',RowGap:'dimension',ColumnGap:'dimension',
 Radius:'dimension',FontSize:'dimension',LetterSpacing:'dimension',FontFamily:'fontFamily',FontWeight:'fontWeight',LineHeight:'number',Style:'strokeStyle',Shadow:'shadow',Blur:'dimension',Offset:'dimension'
} as const
export type Property=keyof typeof propertyTypes
export const kinds=['Components','Patterns'] as const
/** 状態は操作状態・表示状態・意味上の種別に使う。意味上の種別は Neutral を基準にする。 */
export const states=['Default','Hover','Pressed','Disabled','Selected','SelectedHover','SelectedPressed','SelectedDisabled','ReadOnly','Invalid','Focus','Highlighted','Expanded','Neutral','Accent','Success','Warning','Error','Muted','Distinct'] as const
export const meanings=['Neutral','Accent','Success','Warning','Error','Muted','Distinct'] as const
/** Part 名に入れない語（状態・意味と、種類や状態の区別に当たる語）。Part 名を単語に分けて照合する。 */
export const reservedPartWords=[...states,'Compact','Plus','Minus','Hunk','Open','Toggle','Good','Warn','Bad','Ink'] as const
/** 語を含んでも部位そのものの名前として扱う Part（焦点線）。扱いは人の判断待ち。 */
export const partExceptions=['FocusRing'] as const
/** 既存の表示属性の値で意味上の種別を指す部品の対応（meaning に属性名を渡す）。 */
const tones:Record<string,string>={Neutral:'ink',Accent:'focus',Success:'good',Warning:'warn',Error:'bad',Muted:'muted',Distinct:'rename-mark'}
type State=typeof states[number]
/** 所有者の Variant と、その Variant の描画の起点（根の要素）の選択子。null は単独の描画先を持たない定義上の Variant。
 *  複数の Variant に共通する属性・継承した属性は、各 Variant の根で自身の Token を局所変数へ渡し、描画面はその局所変数を読む。 */
export type Variants=Readonly<Record<string,string|null>>
/** 別の CMP の Variant からの継承。parts は受け継ぐ部位（Part）または部位・属性（Part.Property）。override は継承を外して派生先が独立に持つ値。 */
export type Inheritance={variant:string;from:string;fromVariant:string;parts:readonly string[];override?:Readonly<Record<string,Attribute['source']>>;reason:string}
export type Definition={kind:typeof kinds[number];owner:string;contract:string;attributes:Attribute[];variants?:Variants;inherits?:readonly Inheritance[]}
/** meaning（表示属性の名前）を渡した属性だけは、部品固有の種別名（例：変更の種別 Added）を状態として持てる。セレクターは [属性=種別名の小文字] になる。
 *  binding の input は、子の部品の公開入力へ Token を渡す属性（CSS の規則を生成せず、所有者の TSX が token() で渡す）。 */
type Attribute={part:string;property:Property;variant?:string|readonly string[];meaning?:string;binding:{target:string;cssProperty:string}|{input:string};source:string|Partial<Record<State,string>>|Readonly<Record<string,string>>}
/** variant を省くと Primary。名前付きの Variant を持つ所有者では省略を許さない。複数の Variant に共通する属性は配列で渡す。
 *  共通の値は Base を含めば Base が、含まなければ先頭の Variant が持ち、他の Variant はその値を別名で参照する。 */
export function bind(target:string,part:string,property:Property,cssProperty:string,source:Attribute['source'],variant?:string|readonly string[],meaning?:string):Attribute{
 return {part,property,binding:{target,cssProperty},source,...(variant?{variant}:{}),...(meaning?{meaning}:{})}
}
/** 子の部品の公開入力（例：Container の headerGap）へ自身の Token を渡す属性。input は「部品.入力」。 */
export function pass(input:string,part:string,property:Property,source:Attribute['source'],variant?:string|readonly string[]):Attribute{
 return {part,property,binding:{input},source,...(variant?{variant}:{})}
}
/** 所有者の Token の CSS 変数。公開入力へ渡すときに使う（state は省略可）。 */
export function token(kind:typeof kinds[number],owner:string,variant:string,part:string,property:Property,state?:string):`var(--${string})`{
 return `var(--${['Semantic',kind,owner,variant,part,property,...(state?[state]:[])].join('-')})`
}
export type Entry={key:string;owner:string;variant:string;part:string;property:Property;state:string;alias:string;recipe:string;target:string;cssProperty:string;type:string;scope:string;input?:string;inherited?:string}
const enabled=':not(:disabled,[aria-disabled=true],[data-disabled=true],:has(>input:disabled),:has(>select:disabled),:has(>.select-trigger:disabled))'
const hover=enabled+':is(:hover,[data-state=hover])'
const press=enabled+':is(:active,[data-state=press])'
const disabled=':is(:disabled,[aria-disabled=true],[data-disabled=true],:has(>input:disabled),:has(>select:disabled),:has(>.select-trigger:disabled))'
const selected=':is([aria-current],[aria-selected=true],[aria-pressed=true],[data-on=true],[data-picked=true],:checked,:has(>input:checked))'
const suffix:Record<State,string>={Default:'',Hover:hover,Pressed:press,Disabled:disabled,Selected:selected,SelectedHover:selected+hover,SelectedPressed:selected+press,SelectedDisabled:selected+disabled,ReadOnly:':is([readonly],[aria-readonly=true],:has(>:is(input,textarea)[readonly]))',Invalid:':is([aria-invalid=true],:has([aria-invalid=true]))',Focus:':is(:focus-visible,[data-state=focus],[data-focus=true],:has(>input:focus-visible),:has(>select:focus-visible))',Highlighted:'[data-active=true]',Expanded:':is([open]>*,[aria-expanded=true])',Neutral:'[data-meaning=neutral]',Accent:'[data-meaning=accent]',Success:'[data-meaning=success]',Warning:'[data-meaning=warning]',Error:'[data-meaning=error]',Muted:'[data-meaning=muted]',Distinct:'[data-meaning=distinct]'}
export const variable=(k:string)=>'--'+k.replaceAll('.','-')
/** 描画面が読む局所変数（所有者・部位・属性・状態）。各 Variant の根で、その Variant の Token を渡す。 */
const local=(owner:string,part:string,property:string,state:string)=>'--bind-'+[owner,part,property,...(state?[state]:[])].join('-')
type Drawn={owner:string;kind:string;part:string;property:Property;list:string[];states:string[];target:string;cssProperty:string;meaning?:string;indirect:boolean}
export function expand(definitions:Definition[],registered:Map<string,string>,custom:ReadonlySet<string>=new Set()){
 const entries:Entry[]=[],ids=new Set<string>(),names=new Set<string>(),drawn:Drawn[]=[]
 const add=(e:Entry)=>{
  const name=variable(e.key)
  if(names.has(name.toLowerCase()))throw Error('CSS名重複 '+e.key)
  names.add(name.toLowerCase())
  entries.push(e)
 }
 const typeOf=(property:Property,cssProperty:string)=>({type:propertyTypes[property],scope:property==='Color'?cssProperty==='color'?'TEXT_FILL':/border|outline/i.test(cssProperty)?'STROKE_COLOR':'FRAME_FILL':property==='Radius'?'CORNER_RADIUS':/Gap|Padding/.test(property)?'GAP':/Width|Height/.test(property)?'WIDTH_HEIGHT':'ALL_SCOPES'})
 const statesOf=(owner:string,family:string,source:Attribute['source'],meaning?:string)=>{
  const map=typeof source==='string'?null:source as Readonly<Record<string,string>>
  const special=(k:string)=>meaning!==undefined&&!Object.hasOwn(suffix,k)&&/^[A-Z][A-Za-z]*$/.test(k)
  if(map&&(!map.Default&&!Object.keys(map).every(k=>(meanings as readonly string[]).includes(k)||special(k))||Object.keys(map).some(k=>!Object.hasOwn(suffix,k)&&!special(k))))throw Error('状態不足 '+family)
  return {map,special,list:map?[...states.filter(s=>map[s]!==undefined),...Object.keys(map).filter(special)]:['']}
 }
 for(const {kind,owner,attributes,contract,variants} of definitions){
  if(!kinds.includes(kind)||registered.get(owner)!==kind||ids.has(owner)||!contract)throw Error('所有者不正 '+owner)
  ids.add(owner)
  const named=new Set(attributes.flatMap(a=>a.variant?[a.variant].flat():[]))
  for(const {part,property,variant:declared,meaning,binding,source} of attributes){
   // Variant は必須。名前付きの Variant を持つ所有者では Primary も明示する。持たない所有者だけ省略を Primary とする。
   if(!declared&&named.size)throw Error('Variant 未指定 '+owner+':'+part)
   const list=declared?[declared].flat():['Primary']
   if(!list.length||new Set(list).size!==list.length)throw Error('Variant 未指定・重複 '+owner+':'+part)
   const input='input' in binding?binding.input:undefined
   const target='target' in binding?binding.target:'',cssProperty='cssProperty' in binding?binding.cssProperty:''
   if(input!==undefined?!/^[A-Z]\w*\.[a-z]\w*$/.test(input):property==='Radius'&&cssProperty!=='borderRadius'||!target||!/^([a-z][\w-]*|--[\w-]+)$/.test(cssProperty))throw Error('属性不正 '+owner+':'+part)
   // 共通の値の持ち主。Base を含めば Base、含まなければ先頭の Variant（Base が他の Variant を参照する逆向きを作らない）。
   const head=list.includes('Base')?'Base':list[0]!
   const st=statesOf(owner,owner+':'+part,source,meaning)
   for(const variant of list){
    if(!/^[A-Z]\w*$/.test(part)||!/^[A-Z]\w*$/.test(variant)||!Object.hasOwn(propertyTypes,property))throw Error('属性不正 '+owner+':'+part)
    const family=['Semantic',kind,owner,variant,part,property].join('.'),first=['Semantic',kind,owner,head,part,property].join('.')
    for(const state of st.list){
     const key=family+(state?'.'+state:''),value=state?st.map![state]!:source as string
     if(!value||value.startsWith('@')&&(!st.map||!Object.hasOwn(st.map,value.slice(1))))throw Error('継承先不足 '+key)
     const alias=variant!==head?first+(state?'.'+state:''):value.startsWith('@')?family+'.'+value.slice(1):reference(value)
     add({key,owner,variant,part,property,state,alias,recipe:value,target,cssProperty,...typeOf(property,cssProperty),...(input?{input}:{})})
    }
   }
   if(input===undefined)drawn.push({owner,kind,part,property,list,states:st.list,target,cssProperty,...(meaning?{meaning}:{}),indirect:list.length>1})
  }
  if(variants)for(const v of named)if(!Object.hasOwn(variants,v))throw Error('Variant の根がない '+owner+':'+v)
 }
 if(ids.size!==registered.size)throw Error('所有者不足')
 // 別の CMP からの継承。継承元の Variant の属性を派生先の完全な Token ID で展開し、継承元の Token を別名で参照する。
 const byOwner=new Map(definitions.map(d=>[d.owner,d]))
 const order:Definition[]=[],state=new Map<string,number>()
 const visit=(d:Definition,path:string[])=>{
  if(state.get(d.owner)===2)return
  if(state.get(d.owner)===1)throw Error('継承の循環 '+[...path,d.owner].join(' → '))
  state.set(d.owner,1)
  for(const i of d.inherits??[]){const p=byOwner.get(i.from);if(!p)throw Error('継承元なし '+d.owner+' → '+i.from);visit(p,[...path,d.owner])}
  state.set(d.owner,2);order.push(d)
 }
 for(const d of definitions)visit(d,[])
 const injections:{root:string;parentRoot:string;owner:string;declarations:string[]}[]=[]
 for(const d of order)for(const i of d.inherits??[]){
  const p=byOwner.get(i.from)!
  // 継承元は汎用の CMP（Components）。PAT・UI・SCR へ依存せず、汎用の CMP は Custom を継承しない。
  if(p.kind!=='Components'||!custom.has(d.owner)&&custom.has(p.owner)||p.owner===d.owner)throw Error('継承の向きが不正 '+d.owner+' → '+p.owner)
  const root=d.variants?.[i.variant],parentRoot=p.variants?.[i.fromVariant]
  if(!root||!parentRoot||!i.reason)throw Error('継承の根・理由がない '+d.owner+':'+i.variant+' → '+p.owner+':'+i.fromVariant)
  const own=new Set(entries.filter(e=>e.owner===d.owner&&e.variant===i.variant).map(e=>e.part+'.'+e.property))
  const used=new Set<string>(),overridden=new Set<string>()
  const declarations:string[]=[]
  for(const e of entries.filter(x=>x.owner===p.owner&&x.variant===i.fromVariant&&!x.input)){
   const sel=[e.part,e.part+'.'+e.property].find(k=>i.parts.includes(k))
   if(!sel)continue
   used.add(sel)
   const prop=e.part+'.'+e.property
   if(own.has(prop))throw Error('継承と固有の属性が重複 '+d.owner+':'+prop)
   const override=i.override?.[prop]
   let recipe:string|undefined
   if(override!==undefined){
    overridden.add(prop)
    if(typeof override==='string'){if(e.state)throw Error('状態のある属性は状態ごとに外す '+d.owner+':'+prop);recipe=override}
    else recipe=(override as Record<string,string>)[e.state||'Default']
   }
   const key=['Semantic',d.kind,d.owner,i.variant,e.part,e.property,...(e.state?[e.state]:[])].join('.')
   const alias=recipe===undefined?e.key:recipe.startsWith('@')?key.slice(0,key.length-(e.state?e.state.length+1:0))+'.'+recipe.slice(1):reference(recipe)
   add({...e,key,owner:d.owner,variant:i.variant,alias,recipe:recipe??e.recipe,inherited:e.key})
   declarations.push(local(p.owner,e.part,e.property,e.state)+':var('+variable(key)+')')
  }
  for(const k of i.parts)if(!used.has(k))throw Error('継承する属性がない '+d.owner+' → '+p.owner+':'+i.fromVariant+':'+k)
  for(const k of Object.keys(i.override??{}))if(!overridden.has(k))throw Error('外す属性が継承対象にない '+d.owner+':'+k)
  for(const [k,v] of Object.entries(i.override??{}))if(typeof v!=='string'&&Object.keys(v).some(s=>!entries.some(e=>e.owner===p.owner&&e.variant===i.fromVariant&&e.part+'.'+e.property===k&&(e.state||'Default')===s)))throw Error('継承元にない状態 '+d.owner+':'+k)
  const reached=new Set(entries.filter(e=>e.owner===d.owner&&e.inherited&&e.variant===i.variant).map(e=>e.part+'.'+e.property))
  for(const e of drawn)if(e.owner===p.owner&&e.list.includes(i.fromVariant)&&reached.has(e.part+'.'+e.property))e.indirect=true
  injections.push({root,parentRoot,owner:d.owner,declarations})
 }
 // 継承した属性の局所変数は、継承元の属性の部位・属性ごとに一つ。同じ部位・属性の局所変数を二つの属性で共有しない。
 const locals=new Set<string>()
 for(const x of drawn.filter(x=>x.indirect)){
  const k=x.owner+'.'+x.part+'.'+x.property
  if(locals.has(k))throw Error('局所変数の重複 '+k)
  locals.add(k)
 }
 const rules:string[]=[],roots=new Map<string,string[]>()
 for(const x of drawn){
  const variantsOf=byOwner.get(x.owner)!.variants
  if(x.indirect&&!variantsOf)throw Error('Variant の根がない '+x.owner)
  for(const s of x.states){
   const key=['Semantic',x.kind,x.owner,x.list[0],x.part,x.property,...(s?[s]:[])].join('.')
   const rule=!s?'':x.meaning&&Object.hasOwn(tones,s)?'['+x.meaning+'='+tones[s]+']':x.meaning!==undefined&&!Object.hasOwn(suffix,s)?'['+x.meaning+'='+s.toLowerCase()+']':suffix[s as State]
   // 擬似要素（スクロールバーのつまみ等）は :not()・:is() を受け付けないため、Hover・Pressed は単純な擬似クラスにする。
   const selector=x.target.includes('&')?x.target.replaceAll('&',rule):x.target.includes('::')&&(s==='Hover'||s==='Pressed')?x.target+(s==='Hover'?':hover':':active'):x.target+rule
   const prop=x.cssProperty.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())
   rules.push('.system.system '+selector+'{'+prop+':var('+(x.indirect?local(x.owner,x.part,x.property,s):variable(key))+')}')
   if(!x.indirect)continue
   // 各 Variant の根で自身の Token を渡す。属性を持たない Variant は局所変数を無効にし、外側の値を受け継がない。
   for(const [v,root] of Object.entries(variantsOf!)){
    if(!root)continue
    const list=roots.get(root)??[]
    list.push(local(x.owner,x.part,x.property,s)+':'+(x.list.includes(v)?'var('+variable(['Semantic',x.kind,x.owner,v,x.part,x.property,...(s?[s]:[])].join('.'))+')':'initial'))
    roots.set(root,list)
   }
  }
 }
 for(const [root,list] of roots)rules.push('.system.system :is('+root+'){'+list.join(';')+'}')
 // 派生先の根は継承元の根と重なる要素で、継承元の Variant の値より後に、詳細度を上げて自身の Token を渡す。
 for(const {root,parentRoot,declarations} of injections)rules.push('.system.system :is('+parentRoot+'):is('+root+'){'+declarations.join(';')+'}')
 return {entries,bindings:rules.join('\n')}
}
/** 状態を保持する種類は同じ見本の中で未選択・選択を対にする。 */
export function previewRows(entries:readonly Entry[],owner:string){
 const own=entries.filter(e=>e.owner===owner)
 return [...new Set(own.map(e=>e.variant))].flatMap(variant=>{
  const rows=own.filter(e=>e.variant===variant)
  const states=new Set(rows.map(e=>e.state))
  const focus=rows.some(e=>e.part==='FocusRing')
  const selectable=states.has('Selected')
  return (selectable?[false,true]:[false]).map(selected=>({
   owner,variant,selected,selectable,
   columns:['Default','Hover','Focus','Pressed','Disabled'].filter(s=>s==='Focus'?focus:states.has(s)||selected&&states.has('Selected'+s))
  })).filter(row=>row.columns.length>0)
 })
}
function reference(value:string){
 if(value.startsWith('Base.')){
   if(!Object.hasOwn(roles,value.slice(5)))throw Error('共通の役割なし '+value)
   return prefix+value.slice(5)
 }
 // 個別の型付き値・テーマ色は配色の解決後に所有者へ直接割り当てる。
 return ''
}
