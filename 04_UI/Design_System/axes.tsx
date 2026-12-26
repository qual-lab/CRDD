import {createPortal} from '@design'
import {defaultMode} from '@design'
import {useLayoutEffect,useState} from 'react'
import {brands,defaultBrand,names,themes,BrandScope,BrandImage,Icon,type Mode} from '@design'
import {Stage} from './guide.tsx'
type Axis='single'|'theme'|'brand'
type Choices=Record<string,string>
type Choice={value:string;disabled:boolean;reason:string;all?:string}
declare global{interface Window{designChoice:(items:Choices,value:string,initial:string,fixed?:string,all?:string)=>Choice}}
const available=Object.fromEntries(Object.entries(brands).filter(([,b])=>!b.reason).map(([id,b])=>[id,b.name]))
const storage='product-axes:'+new URL(document.querySelector<HTMLScriptElement>('script[src$="/system.js"]')!.src).pathname+':'+(window===parent?'direct':'embedded')
const query=new URLSearchParams(location.search)
function initial(key:string){
 if(query.has(key))return query.get(key)!
 try{return sessionStorage.getItem(storage+key)??''}catch{return ''}
}
function choose(label:string,items:Choices,value:string,base:string,set:(k:string)=>void,all?:string){
 const a=window.designChoice(items,value,base,undefined,all)
 return <label>{label}<select aria-label={label} value={a.all?'':a.value} disabled={a.disabled} onChange={e=>set(e.target.value)}>
 {a.all||!a.value?<option value="">{a.all||a.reason||'選択してください'}</option>:null}
 {!a.all&&Object.entries(items).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
}
export function useAxes({brand=true,theme=true,compare=false,allThemes=false,initialAxis='single',initialTheme=''}={}){
 const [b,setB]=useState(()=>window.designChoice(available,initial('brand'),defaultBrand).value)
 const options=Object.fromEntries(Object.entries(brands[b]?.themes??{}).map(([key,val])=>[key,val.name]))
 const initialMode=brands[b]?.defaultTheme??defaultMode
 const [requested,setT]=useState(()=>window.designChoice(options,query.get('theme')??(initialTheme||initial('theme')),initialMode).value as Mode)
 const t=(Object.hasOwn(options,requested)?requested:initialMode) as Mode
 const [axis,switchTo]=useState<Axis>(allThemes?'theme':compare&&(initialAxis==='theme'||initialAxis==='brand')?initialAxis:'single')
 const compatible=Object.entries(available).filter(([id])=>Object.hasOwn(brands[id]!.themes,t))
 const enough={brand:compatible.length>1,theme:Object.keys(options).length>1,single:true}
 const actual=enough[axis]?axis:'single'
 function save(k:string,v:string){
  try{sessionStorage.setItem(storage+k,v)}catch{}
  window.dispatchEvent(new CustomEvent('sample-'+k,{detail:v}))
 }
 useLayoutEffect(()=>{if(brand&&b)save('brand',b);if(theme&&t)save('theme',t)},[b,t])
 const rows=actual==='theme'?Object.keys(options).map(id=>({b,t:id as Mode,label:options[id]!})):actual==='brand'?compatible.map(([id,label])=>({b:id,t,label})):[{b,t,label:''}]
 const bar=<div className="picker axes">
 {brand&&choose('ブランド',available,b,defaultBrand,id=>{setB(id);setT((Object.hasOwn(brands[id]!.themes,t)?t:brands[id]!.defaultTheme) as Mode)},actual==='brand'?'全ブランド':'')}
 {theme&&choose('テーマ',options,t,initialMode,v=>setT(v as Mode),actual==='theme'?'全テーマ':'')}
 {compare&&<div className="axis-tabs" role="group" aria-label="比較">
 {(['single','theme','brand'] as const).map((k,i)=><button key={k} title={!enough[k]?(k==='theme'?'テーマ':'ブランド')+'の比較には2件以上必要です。':undefined} disabled={!enough[k]} aria-pressed={actual===k} onClick={()=>switchTo(k)}>{['単体表示','テーマ比較','ブランド比較'][i]}</button>)}</div>}

 {Object.entries(brands).map(([id,x])=>x.reason&&brand?<small key={id}>{x.name}：{x.reason}</small>:null)}
 </div>
 const tools=document.getElementById('page-tools')
 return {bar:tools&&(brand||theme)?createPortal(bar,tools):bar,b,t,rows,actual,valid:(!brand||!!b)&&(!theme||!!t)}
}
export function BrandBadge({id}:{id:string}){
 const b=brands[id]!
 return <div className="system brand-ex" data-brand={id} data-mode={b.defaultTheme}>
 <BrandImage variant="XLarge"/><strong>{b.name}</strong><i className="brand-key"/><span>{b.mark}</span>
 <Icon variant="Small" icon="refresh" label="更新"/><span>{b.icons.refresh?'ブランド別':'共通の図柄を使用'}</span>
 <div>{b.family[0]}　ABC 012　今週の作業と判断を確認する</div><BrandImage kind="image" width={64} height={64}/>
 </div>
}
export function BrandGuide({kind,scope}:{kind:string;scope?:{b:string;t:Mode}}){
 const list=kind==='Brands',assets=kind==='Assets',compare=kind==='Combinations'
 const own=useAxes({brand:!list&&!scope,theme:!list&&!assets&&!scope,compare})
 // 親ページが軸を持つ場合は、その選択で描き、軸の操作を重ねない。
 const {bar,b,t,rows,valid}=scope?{...own,bar:null,...scope,rows:[{...scope,label:''}],valid:true}:own
 const [small,resize]=useState(()=>matchMedia('(max-width:540px)').matches)
 useLayoutEffect(()=>{
  const mq=matchMedia('(max-width:540px)'),change=()=>resize(mq.matches)
  mq.addEventListener('change',change);return ()=>mq.removeEventListener('change',change)
 },[])
 const [mark,highlight]=useState(0)
 const notes=['操作対象・操作方法・表示の違いを同じ例で確認できます。','識別色・ロゴ・更新の図柄と、入力や操作を含む書体。指定がない図柄は共通です。','操作帯・本文・選択・主操作・状態の色と、外周や操作の角。','領域の並び、フィルターと操作の位置、文字サイズ、余白と高さ。狭幅・タッチは別の条件です。']
 const items=list?Object.entries(available).map(([b,label])=>({b,t:brands[b]!.defaultTheme as Mode,label})):rows
 return <>{!list&&bar}
 {!list&&!assets&&!compare&&<><div className="guide-bar axis-key">{['ブランド','テーマ','共通'].map((v,i)=><button key={v} aria-pressed={mark===i+1} onClick={()=>highlight(i+1)}>{v}</button>)}<button onClick={()=>highlight(0)}>強調を解除</button></div>
 <p aria-live="polite">{notes[mark]}　輪郭は担当範囲です。値の変更箇所ではありません。</p></>}
 {valid&&<div className={'brand-scenes'+(items.length>1?' grid':'')} data-highlight={mark}>
 {items.map(x=><BrandScope key={x.label||'single'} id={x.b} theme={x.t}><article>
 {x.label&&<h2>{x.label}</h2>}
 {(list||assets)&&<BrandBadge id={x.b}/>}
 {!assets&&<div inert><Stage narrow={small} mode={x.t} screen="work" jump={()=>{}}/></div>}
 </article></BrandScope>)}</div>}
 {!items.length&&<p>利用できる設定がありません</p>}
 {!assets&&!scope&&<nav className="guide-bar"><a href="brand.html#brands">ブランド別のテーマ</a><a href="brand.html#themes">テーマ一覧</a><a href="combinations.html">見え方の比較</a><a href="../Assets/icons.html#brand">素材</a><a href="../Tokens/primitive.html">色の参照先</a><a href="../Tokens/semantic.html#scale">文字</a></nav>}</>
}
