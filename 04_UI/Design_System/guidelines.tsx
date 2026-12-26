import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {createPortal,semantic,entries,brands,defaultBrand,defaultMode,palette,iconKeys,BrandScope,Button,type Mode} from '@design'
import {idFor} from './token-path.ts'
import {Stage,ThemeTour,Tour,NarrowSample} from './guide.tsx'
import {useAxes,BrandGuide,BrandBadge} from './axes.tsx'
import coarse from './Tokens/Conditions/coarse.tokens.json' with {type:'json'}

// Guidelines の実行時表示。文章と節の構成は静的 HTML が持ち、ここでは値と実物だけを差し込む。
type Model=NonNullable<NonNullable<typeof semantic[string]>[string]>
type Color={components:number[];alpha:number}
const byKey=new Map(entries.map(e=>[e.key,e]))
const model=(b:string,t:string)=>semantic[b]?.[t] as Model|undefined
function raw(m:Model,k:string){return (m.tokens[k]??m.usage[k]??palette[k])?.$value as unknown}
function isColor(v:unknown):v is Color{return !!v&&typeof v==='object'&&'components' in v&&'alpha' in v}
export function hex(v:Color){return '#'+v.components.map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join('').toUpperCase()+(v.alpha<1?Math.round(v.alpha*255).toString(16).padStart(2,'0').toUpperCase():'')}
function text(v:unknown){
 if(isColor(v))return hex(v)
 if(v&&typeof v==='object'&&'value' in v&&'unit' in v)return String(v.value)+String(v.unit)
 return v===undefined?'未定義':String(v)
}
/** 参照をたどり、末端の値まで並べる。循環・欠落は途中で止めて示す。 */
function chain(m:Model,start:string){
 const out:string[]=[]
 for(let k:string|undefined=start;k&&!out.includes(k);k=m.links[k]?.[0])out.push(k)
 return out
}
const label=(k:string)=>k.startsWith('Primitive.')?k.replaceAll('.','/'):idFor(k)
function Swatch({v}:{v:unknown}){
 return isColor(v)?<span className="gl-value"><i style={{background:hex(v)}}/>{hex(v)}</span>:<span className="gl-value">{text(v)}</span>
}
/** 静的 HTML の data-live 位置へ描く。位置がなければ描かない。 */
function Slot({name,children}:{name:string;children:ReactNode}){
 const el=document.querySelector<HTMLElement>('[data-live="'+name+'"]')
 return el?createPortal(children,el):null
}
const height='Semantic.Components.Button.Primary.Container.Height'
const background='Semantic.Components.Button.Primary.Background.Color.Default'

function HeightExample(){
 const m=model(defaultBrand,brands[defaultBrand]?.defaultTheme??defaultMode)
 const box=useRef<HTMLDivElement>(null),[measured,set]=useState('')
 useLayoutEffect(()=>{
  const el=box.current?.querySelector('button')
  if(!el)return
  const ro=new ResizeObserver(()=>set(Math.round(el.getBoundingClientRect().height)+'px'))
  ro.observe(el);return ()=>ro.disconnect()
 },[])
 if(!m)return <p role="status">定義を読み込めません。</p>
 const steps=chain(m,height),bind=byKey.get(height)
 const aliases=entries.filter(e=>e.alias===height).map(e=>idFor(e.key))
 const touch=(coarse as {size:{control:{$value:{value:number;unit:string}}}}).size.control.$value
 return <>
 <ol className="gl-chain" aria-label="高さの参照">{steps.map((k,i)=><li key={k}><code>{label(k)}</code>{i===steps.length-1?<> = <Swatch v={raw(m,k)}/></>:<span> → 参照</span>}</li>)}</ol>
 <dl className="gl-facts">
  <dt>適用先</dt><dd><code>{bind?.target}</code> の <code>{bind?.cssProperty}</code></dd>
  <dt>同じ値を参照する Variant</dt><dd>{aliases.map(a=><code key={a}>{a}</code>)}</dd>
  <dt>タッチ環境</dt><dd>条件 <code>Conditions/coarse</code> が操作の高さを {touch.value}{touch.unit} に置き換えます。</dd>
  <dt>この画面の実物</dt><dd><div ref={box} className="system gl-live" data-brand={defaultBrand} data-mode={brands[defaultBrand]?.defaultTheme} inert><Button variant="primary">保存</Button></div> 高さ {measured||'計測中'}（CSS px）</dd>
 </dl></>
}
function BackgroundRow({b,t,name}:{b:string;t:string;name:string}){
 const m=model(b,t),box=useRef<HTMLDivElement>(null),[actual,set]=useState('')
 useLayoutEffect(()=>{
  const el=box.current?.querySelector('button')
  if(!el)return
  // 計算値は rgb() と color(srgb 0〜1) のどちらでも返る。両方を 8bit の16進へそろえる。
  const css=getComputedStyle(el).backgroundColor,srgb=css.startsWith('color(srgb')
  const c=(css.replace(/^color\(srgb/,'').match(/[\d.]+/g)??[]).map(Number).map(x=>srgb?x*255:x)
  set(c.length>=3?'#'+c.slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('').toUpperCase():'')
 },[b,t])
 if(!m)return <tr><th>{name}</th><td colSpan={4}>定義を読み込めません。</td></tr>
 const steps=chain(m,background),end=steps.at(-1)!,v=raw(m,end),expected=isColor(v)?hex(v).slice(0,7):''
 return <tr data-theme={t}><th scope="row">{name}</th>
 <td><code>{byKey.get(background)?.recipe}</code></td>
 <td><code>{label(end)}</code></td>
 <td><Swatch v={v}/></td>
 <td><div ref={box} className="system gl-live" data-brand={b} data-mode={t} inert><Button variant="primary">保存</Button></div>{actual&&<small>{actual===expected?'一致':'不一致 '+actual}</small>}</td></tr>
}
function BackgroundExample(){
 const b=defaultBrand,themes=Object.entries(brands[b]?.themes??{})
 return <div className="matrix gl-table"><table><caption><code>{idFor(background)}</code></caption>
 <thead><tr><th>テーマ</th><th>テーマが割り当てる役割</th><th>参照する Primitive</th><th>解決値</th><th>実物</th></tr></thead>
 <tbody>{themes.map(([t,x])=><BackgroundRow key={t} b={b} t={t} name={x.name}/>)}</tbody></table></div>
}
/** ブランドごとの素材・書体・テーマの所在。Brand & Theme と構造の両方で使う。 */
export function BrandAssets(){
 return <div className="matrix gl-table"><table>
 <thead><tr><th>ブランド</th><th>素材（Assets/Brands）</th><th>書体</th><th>図柄の差替え</th><th>テーマと Token の所在</th></tr></thead>
 <tbody>{Object.entries(brands).map(([id,b])=><tr key={id}><th scope="row">{b.name}<br/><small>{id}</small>{b.reason&&<><br/><small>{b.reason}</small></>}</th>
 <td><code>{id}/{b.logo}</code><br/><code>{id}/{b.image}</code></td>
 <td>{b.family[0]}</td>
 <td>{Object.keys(b.icons).length} 件 ／ 共通図柄 {iconKeys.length} 件</td>
 <td><ul className="gl-plain">{Object.entries(b.themes).map(([t,x])=><li key={t}>{x.name}<small> · <code>Tokens/Brands/{id}/Themes/{x.source}.tokens.json</code>{t===b.defaultTheme?' · 既定':''}</small></li>)}</ul></td></tr>)}</tbody></table></div>
}
function Counts(){
 const owners=new Set(entries.map(e=>e.owner)),states=entries.filter(e=>e.state).length
 const themes=Object.values(brands).reduce((n,b)=>n+Object.keys(b.themes).length,0)
 return <p className="gl-counts" role="status">現在の定義：部品の Token {entries.length} 件（状態つき {states} 件）、Token を持つ部品 {owners.size} 種、ブランド {Object.keys(brands).length} 件、テーマ {themes} 件。</p>
}
export function StructureGuide(){
 return <>
 <Slot name="counts"><Counts/></Slot>
 <Slot name="height"><HeightExample/></Slot>
 <Slot name="background"><BackgroundExample/></Slot>
 <Slot name="assets"><BrandAssets/></Slot>
 </>
}
/** Guidelines の親。代表画面だけを実物で示し、読み方の表は静的 HTML が持つ。 */
export function GuidelinesHome(){
 const b=defaultBrand,t=(brands[b]?.defaultTheme??defaultMode) as Mode
 return <figure className="gl-hero"><div inert><BrandScope id={b} theme={t}><Stage mode={t} screen="work" jump={()=>{}}/></BrandScope></div>
 <figcaption>代表画面：計画と作業（{brands[b]?.name} ／ {brands[b]?.themes[t]?.name}）。操作は<a href="layout.html">画面構成</a>の見本で試せます。</figcaption></figure>
}
/** ブランドとテーマ：重なり・ブランド別テーマ群・テーマ一覧・素材を一つの軸で読む。 */
export function BrandTheme(){
 const {bar,b,t,valid}=useAxes()
 return <>{bar}
 <Slot name="layers">{valid&&<BrandGuide kind="Brand" scope={{b,t}}/>}</Slot>
 <Slot name="brands"><div className="brand-scenes grid">{Object.entries(brands).filter(([,x])=>!x.reason).map(([id,x])=><article key={id}>
  <h3>{x.name}</h3><BrandBadge id={id}/>
  <ul className="gl-plain">{Object.entries(x.themes).map(([k,v])=><li key={k}><a href={'#'+k}>{v.name}</a>{k===x.defaultTheme?'（既定）':''}</li>)}</ul></article>)}</div></Slot>
 <Slot name="themes">{valid&&<BrandScope id={b} theme={t}><ThemeTour/></BrandScope>}</Slot>
 <Slot name="assets"><BrandAssets/></Slot>
 </>
}
const axisHash={single:'single',theme:'theme',brand:'brand-compare'} as const
/** 見え方の比較：画面・データ・幅を固定し、比べる軸だけを変える。 */
export function Appearance(){
 const start=location.hash.slice(1)
 const initialAxis=start==='theme'?'theme':start==='brand-compare'?'brand':'single'
 const {bar,rows,actual,valid}=useAxes({compare:true,initialAxis})
 const [small,resize]=useState(()=>matchMedia('(max-width:540px)').matches)
 useLayoutEffect(()=>{
  const mq=matchMedia('(max-width:540px)'),change=()=>resize(mq.matches)
  mq.addEventListener('change',change);return ()=>mq.removeEventListener('change',change)
 },[])
 useLayoutEffect(()=>{
  const id=axisHash[actual]
  if(location.hash.slice(1)!==id&&(location.hash||actual!=='single'))history.replaceState(history.state,'','#'+id)
  for(const [k,v] of Object.entries(axisHash))document.getElementById(v)?.toggleAttribute('data-current',k===actual)
 },[actual])
 return <>{bar}
 <Slot name="compare">{valid&&<div className={'brand-scenes'+(rows.length>1?' grid':'')} data-axis={actual}>
 {rows.map(x=><BrandScope key={x.b+x.t} id={x.b} theme={x.t}><article>
 {x.label&&<h3>{x.label}</h3>}
 <div inert><Stage narrow={small} mode={x.t} screen="work" jump={()=>{}}/></div>
 </article></BrandScope>)}</div>}
 {!rows.length&&<p>利用できる設定がありません。</p>}</Slot>
 </>
}
export {Slot}
/** 画面構成：PC幅の見本と、狭い幅の実物を同じブランド・テーマで並べる。 */
export function LayoutEntry(){
 const {b,t,valid}=useAxes()
 return valid?<BrandScope id={b} theme={t}><Tour mode={t}/><Slot name="narrow"><NarrowSample mode={t}/></Slot></BrandScope>:<p>利用できるブランドとテーマがありません。</p>
}
