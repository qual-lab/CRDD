import {createPortal} from '@design'
import {references} from './semantic-book.tsx'
import {colors,palette,rgbSources,mixes,semantic,brands,roleNames,type Role} from '@design'
import type {MixRecipe} from './Tokens/derived.ts'
import {useEffect,useRef,useState} from 'react'

const levels=['L1','L2','L3','L4','L5','Solid']
const recipes:Record<string,MixRecipe>=mixes
const keys=Object.keys(colors)
const label=(k:string)=>k.replaceAll('.','/')
const rgba=(key:string)=>palette[key]!.$value as {components:number[];alpha:number}
const hex=(key:string)=>'#'+rgba(key).components.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase()
const percent=(key:string)=>Number((rgba(key).alpha*100).toFixed(6))+'%'
const fromHash=()=>keys.find(k=>location.hash==='#'+k.replaceAll('.','-'))??''
const backdrops=['linear-gradient(90deg,white 50%,black 50%)','white','black','repeating-conic-gradient(#dae1e8 0 25%,white 0 50%) 0/12px 12px']
const groups=new Map<string,Map<string,string[]>>()
for(const k of keys){
 const [,,family,name]=k.split('.')
 if(!groups.has(family!))groups.set(family!,new Map())
 const rows=groups.get(family!)!
 const row=name||family!
 rows.set(row,[...(rows.get(row)??[]),k])
}

function impact(key:string){
 // 同じRGBの別強度はRGB変更時だけ、混色はその入力が変わる場合に追跡する。
 const affected=new Set([key])
 const root=rgbSources[key]??key
 const peers=keys.filter(k=>k!==key&&(rgbSources[k]??k)===root)
 for(const k of peers)affected.add(k)
 const derived=new Set<string>()
 for(let n=-1;n!==affected.size;){
  n=affected.size
  for(const [k,[a,,b]] of Object.entries(recipes))if(affected.has(a)||affected.has(b)){
   affected.add(k);derived.add(k)
  }
 }
 const usage=Object.entries(semantic).flatMap(([brand,group])=>Object.entries(group).map(([id,m])=>{
  const reached=new Set<string>(affected)
  const sources=Object.entries(m.links)
  const direct=sources.filter(([,refs])=>refs.includes(key)).map(([role])=>role)
  for(let n=-1;n!==reached.size;){
   n=reached.size
   for(const [role,refs] of sources)if(refs.some(r=>reached.has(r)))reached.add(role)
  }
  const theme=brands[brand]!.name+' / '+brands[brand]!.themes[id]!.name
  return {theme,direct,other:[...reached].filter(r=>!affected.has(r)&&!direct.includes(r))}
 })).filter(item=>item.direct.length||item.other.length)
 return {peers,derived:[...derived],usage}
}

function ColorInfo({id,close}:{id:string;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [notice,set]=useState(''),[manual,show]=useState('')
 const {usage,derived,peers}=impact(id)
 const [collection,...path]=label(id).split('/')
 const value=rgba(id),recipe=recipes[id]
 const rgb=value.components.map(v=>Number((v*255).toFixed(5))).join(', ')
 const format=(roles:string[])=>roles.map(k=><a key={k} href={'semantic.html#'+k.replaceAll('.','-')}>{roleNames[k.slice(20) as Role]??label(k)}　</a>)
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[])
 async function copy(text:string){
  try{await navigator.clipboard.writeText(text);set('コピーしました');show('')}
  catch{set('選択してコピーしてください');show(text)}
 }
 return <dialog className="color-info" ref={ref} onClose={close} aria-labelledby="color-title">
 <div className="guide-bar"><button onClick={()=>ref.current?.close()}>閉じる</button>
 <button onClick={()=>copy(label(id))}>完全名をコピー</button><button onClick={()=>copy(path.join('/'))}>変数名をコピー</button><button onClick={()=>copy(rgb)}>RGBをコピー</button><button onClick={()=>copy(String(value.alpha))}>Alphaをコピー</button><button onClick={()=>copy(hex(id))}>HEXをコピー</button>
 <button onClick={()=>copy('rgba('+value.components.map(v=>v*255).join(', ')+', '+value.alpha+')')}>RGBAをコピー</button></div>
 <div role="status">{notice}</div>{manual&&<input aria-label="コピーする値" readOnly value={manual} onFocus={e=>e.target.select()}/>}
 <h2 id="color-title">{label(id)}</h2>
 <p>Collection：{collection}　／　Mode：Default　／　Type：Color</p>
 <p>Variable：{path.join('/')}</p><p>CSS：<code>--{id.replaceAll('.','-')}</code></p>
 <div className="color-preview"><i style={{background:colors[id]}}/></div>
 <p>{hex(id)}　RGB {rgb}　不透明度 {percent(id)}</p>
 <small>HEXは8ビット近似。RGBAのコピーには元の精度を使います。</small>
 <h3>{recipe?'派生色':'固定色'}</h3>
 {recipe?<p><a href={'#'+recipe[0].replaceAll('.','-')}>{label(recipe[0])}</a> {recipe[1]}% ＋ <a href={'#'+recipe[2].replaceAll('.','-')}>{label(recipe[2])}</a> {100-recipe[1]}%。sRGBの各成分を不透明度で重み付けして混合。{recipe[3]==='opaque'&&'混合後のRGBを保ち、不透明度だけを100%に設定。'}</p>
 :<p>RGBの編集元：{label(rgbSources[id]??id)}。不透明度はこの色で管理。</p>}
 {!!peers.length&&<p>同じRGBを共有：{peers.map(label).join('、')}</p>}
 <h3>影響を受ける派生色</h3><p>{derived.map(label).join('、')||'なし'}</p>
 <h3>Semantic からの参照</h3>
 <p>直接参照と、混色・別名・共有RGBを経る影響を分けています。別強度への波及はRGB変更時だけです。</p>
 {usage.length?usage.map(({theme,direct,other})=><section key={theme}><strong>{theme}</strong>
 {!!direct.length&&<p>直接：{format(direct)}</p>}{!!other.length&&<p>間接：{format(other)}</p>}</section>):'なし'}
 </dialog>
}

export function PrimitiveBook(){
 const [query,find]=useState(''),[choice,pick]=useState(fromHash),[closed,fold]=useState<string[]>([])
 const [bg,select]=useState(0)
 useEffect(()=>{const jump=()=>{pick(fromHash());find('');fold([])};window.addEventListener('hashchange',jump);return ()=>window.removeEventListener('hashchange',jump)},[])
 useEffect(()=>{document.documentElement.style.setProperty('--swatch',backdrops[bg]!)},[bg])
 const q=query.trim().replaceAll(/\s*\/\s*/g,'/').replace(/^--/,'').replaceAll('-','/').replaceAll('.','/').toLowerCase()
 const shown=[...groups].map(([title,rows])=>({title,rows:[...rows].filter(([,ids])=>ids.some(k=>label(k).toLowerCase().includes(q)||hex(k).toLowerCase().includes(q)))})).filter(group=>group.rows.length)
 function swatch(k:string){
  return <button type="button" aria-haspopup="dialog" aria-label={label(k)+' '+percent(k)} onClick={()=>pick(k)}>
   <i className="color-preview"><i style={{background:colors[k]}}/></i>
   <span id={k.replaceAll('.','-')}>{percent(k)} · 参照 {references(k)}</span><span>RGB {rgba(k).components.map(x=>+(x*255).toFixed(2)).join(' ')}</span></button>
 }
 return <>
 {createPortal(<div className="picker color-tools"><label>背景<select value={bg} onChange={e=>select(+e.target.value)}>{['白黒','白','黒','市松'].map((s,i)=><option key={i} value={i}>{s}</option>)}</select></label><input type="search" aria-label="基本色を検索" placeholder="色名・トークン名・HEXで検索" value={query} onChange={e=>{find(e.target.value);fold([])}}/>
 <button onClick={()=>fold([])}>全展開</button><button onClick={()=>fold([...groups.keys()])}>全折り畳み</button>
 <span aria-live="polite">{shown.reduce((n,g)=>n+g.rows.length,0)} 系統を表示 ／ 全 {keys.length} 定義</span></div>,document.getElementById('page-tools')!)}
 <p>色見本を選ぶと混合元や使用先を確認できます。L1〜L5 は各色の中での相対強度です。</p>
 {!shown.length&&<p className="color-empty">該当する基本色はありません。</p>}
 {shown.map(({title,rows})=>{
 const open=!closed.includes(title)
 return <section key={title} className="palette-set">
 <h2><button aria-expanded={open} onClick={()=>fold(open?[...closed,title]:closed.filter(k=>k!==title))}>
 <span aria-hidden="true">{open?'▾':'▸'}</span> {title} <small>{rows.length}</small></button></h2>
 {open&&<>{title==='Transparent'?<div className="transparent-row">完全透明 {swatch('Primitive.Color.Transparent')}</div>:<>
 <div className="color-line color-labels"><span>Name</span><span>HEX</span>{levels.map(l=><span key={l}>{l}</span>)}</div>
 {rows.map(([name,ids])=><div key={name} className="color-line"><b>{name}</b><code>{hex(ids[0]!)}</code>
 {levels.map(l=>{const key=ids.find(k=>k.endsWith('.'+l));return <div key={l}><small>{l}</small>{key?swatch(key):<span className="color-gap">—</span>}</div>})}</div>)}</>}</>}
 </section>
 })}
 {choice&&<ColorInfo id={choice} close={()=>pick('')}/>}
 </>
}
