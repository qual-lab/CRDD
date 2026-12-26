import {defaultMode,roleNames,type Role} from '@design'
import {useLayoutEffect,useRef,useState,type ReactNode,type CSSProperties} from 'react'
import {semantic,exchange,brands,useBrand,colors,resolveDerived,names,modes,shape,themes,Button,IconButton,Icon,ListItem,CodeViewer,type Mode} from '@design'

function resolve(id:Mode,r:Role){
 const formula=resolveDerived(id)[r]
 if(formula)return {from:'派生',raw:formula}
 const from=modes[id][r]!
 return {from,raw:colors[from]??'var(--brand-mark)'}
}
function Wrap({id=defaultMode,children}:{id?:Mode;children:ReactNode}){
 return <div className="system sample-live" data-brand={useBrand()} data-mode={id}>{children}</div>
}
function code(c:{components:number[];alpha:number}){
 return '#'+c.components.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('').toUpperCase()+'　α '+Number(c.alpha.toFixed(5))
}
function Surfaces({id}:{id:Mode}){
 const [chosen,pick]=useState(false)
 return <Wrap id={id}>
  <div className="surface-study">
   <strong>{names[id]}</strong>
   <button type="button" aria-pressed={chosen} onClick={()=>pick(!chosen)}>項目の枠　{chosen?'選択中':'未選択'}</button>
   <span className="needs-action">期限の確認</span>
   <div className="ahead-test">計画より先行</div>
   <CodeViewer code="const n = 2 // 件数" language="typescript" lineNumbers={false}/>
  </div>
 </Wrap>
}
function ColorTable({focus}:{focus:Mode}){
 const brand=useBrand()
 const host=useRef<HTMLDivElement>(null)
 const [applied,set]=useState<Record<string,string>>({})
 useLayoutEffect(()=>{
  const result:Record<string,string>={}
  host.current?.querySelectorAll<HTMLElement>('[data-chip]').forEach(el=>result[el.dataset.chip!]=getComputedStyle(el).backgroundColor)
  set(result)
  const id=location.hash.slice(1)
  if(id)requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'center'}))
 },[brand,focus])
 return <div ref={host}>
 <p>ブランドの識別色　<b style={{borderLeft:'16px solid '+brands[brand]!.mark}}>{brands[brand]!.mark}</b>　／　テーマ：{names[focus]}（枠で表示）。HEXは8ビット近似、αは不透明度。</p>
 <p>既定と同じ参照種別・表示色は「同」、異なる割当は「差」。合成は計算結果を比較します。透過は不透明な色に丸めず、下地と重ねた見え方を帯で示します。</p>
 <div className="guide-bar">{themes.map(id=><a key={id} href={'#'+id}>{names[id]}</a>)}</div>
 <h2>面と枠の状態</h2>
 <p>項目にポインターを重ね、押して選択枠を比較します。警告・進捗は選択とは別の色です。構文色の個別指定がなければ本文色を使います。</p>
 <div className="tone-grid">{themes.map(id=><Surfaces id={id} key={id}/>)}</div>
 <h2>面・文字・操作</h2>
 {(Object.keys(roleNames) as Role[]).map(r=><section key={r} className="role-block">
 {r==='action-hover'&&<h2>重ね合わせ・派生色</h2>}
 <h3>{roleNames[r]}　<small>--{r}</small></h3>
 <div className="tone-grid">{themes.map(id=>{
 if(!exchange[brand]![id]![r])return <div key={id}><strong>{names[id]}</strong><p>個別の指定なし</p></div>
 const {from,raw}=resolve(id,r),v=applied[id+r]
 return <Wrap key={id} id={id}><strong style={focus===id?{outline:'2px solid var(--focus)'}:{}} id={r==='canvas'?id:undefined}>{names[id]}</strong>
 <div style={{background:r.startsWith('patch-')?'var(--surface)':'var(--canvas)'}}><i data-chip={id+r} style={{background:'var(--'+r+')'}}/></div>
 <div>{code(exchange[brand]![id]![r]!.$value as {components:number[];alpha:number})}</div>
 <small>{id===defaultMode?'基準':(v===applied[defaultMode+r]&&from===resolve(defaultMode,r).from?'同':'差')} · {from} / {from==='brand.mark'?'ブランド':'テーマ'}</small>
 {!raw.startsWith('#')&&raw!==v&&<small>{raw}</small>}</Wrap>
 })}</div></section>)}
 <Radii/>
 <p>角と色以外の文字・余白・寸法は共通。操作帯の図柄は文字色を使用します。Cosmos の星の背景は作業面に重ねる装飾です。</p>
 </div>
}
function Radii(){
 const b=useBrand(),provider=brands[b]!
 function pair(id:string){
  return ['panel','control'].map(k=>{
   const value=semantic[b]![id]!.tokens[k==='panel'?'Semantic.Base.Structural.Surface.Radius':'Semantic.Base.Interactive.Control.Radius']?.$value
   return value&&typeof value==='object'&&'unit' in value?value.value:'—'
  }).join(' ／ ')
 }
 return <><h2>外周 ／ 操作の半径</h2><div className="tone-grid">{Object.entries(provider.themes).map(([id,x])=><Wrap key={id} id={id as Mode}><strong>{x.name}</strong>
 <div className="corner">外周<div>操作</div></div>{pair(id)} px
 <small>{id===provider.defaultTheme?'基準':pair(id)===pair(provider.defaultTheme)?'同':'差'} · radius ／ control-radius</small></Wrap>)}</div></>
}
const types={display:'表示用大見出し',page:'大見出し',section:'画面見出し',item:'小見出し',strong:'本文の強調',body:'本文',list:'一覧の名称',reading:'長文',nav:'操作',meta:'補足',code:'コード'}
function TypeBook({focus}:{focus:Mode}){
 const brand=useBrand()
 const host=useRef<HTMLDivElement>(null)
 const [metrics,set]=useState<string[]>([])
 useLayoutEffect(()=>{
  const measure=()=>set(Array.from(host.current!.querySelectorAll('p'),el=>{
   const c=getComputedStyle(el)
   return [Math.round(el.getBoundingClientRect().height/parseFloat(c.lineHeight))+'行',c.fontFamily.split(',')[0],c.fontSize,c.fontWeight,'行 '+c.lineHeight,'字間 '+c.letterSpacing,'数字 '+c.fontVariantNumeric].join('　')
  }))
  const ro=new ResizeObserver(measure);ro.observe(host.current!);measure();return ()=>ro.disconnect()
 },[brand])
 return <><div ref={host}><Wrap id={focus}>{Object.entries(types).map(([k,title],i)=>{
 const name=k==='code'?'code-size':['strong','list','reading'].includes(k)?'body':k
 const style:CSSProperties={fontFamily:k==='code'?'var(--type-code)':undefined,fontSize:'var(--type-'+name+')',fontWeight:i<4?'var(--type-heading)':k==='strong'?'var(--type-strong)':k==='list'?'var(--type-medium)':400,lineHeight:i<4?'var(--type-leading-title)':k==='reading'||k==='code'?'var(--type-reading)':k==='list'?'var(--type-list)':'var(--type-leading)',fontVariantNumeric:k==='meta'?'var(--type-figures)':'normal'}
 return <section key={k} className="type-line"><b>{title} · Text/{k}</b><p style={style}>{k==='code'?'const limit = 100; // 変更行 0021':'公開準備 · 春号 03　OBJ-000021'}{k==='reading'?'　判断に必要な情報を同じ表示幅で読み比べ、長い名称や日付を含むときの折り返しを確認します。画面が狭くても判断の理由は省かず、読み進めながら対象と期限を確認できるようにします。':null}</p><small>type-{name}　{metrics[i]}</small></section>
 })}</Wrap></div><h2>一覧で読む</h2><Wrap id={focus}><strong>公開準備</strong><ListItem title="結果一覧を高速化" supporting="OBJ-000021 · 期限 4月15日" selected select={()=>{}}/></Wrap></>
}
const space={frame:'画面外側（左右と下）',panel:'パネル内側',cell:'一覧セル',card:'情報のまとまり'}
function Measures({kind,focus}:{kind:string;focus:Mode}){
 const brand=useBrand()
 const ref=useRef<HTMLDivElement>(null)
 const [vals,set]=useState<Record<string,string>>({})
 useLayoutEffect(()=>{
  const el=ref.current!,read=()=>{
   const style=getComputedStyle(el)
   const sample=el.querySelector<HTMLElement>('.probe')!
   const values:Record<string,string>={}
   for(const key of [...Object.keys(space).flatMap(k=>[k+'-x',k+'-y']),'control','row-min','icon-size','marker','stroke','focus-width','control-gap','panel-gap-x','section-y','row-indent','code-x','hunk-y','bar-height','header-height','rail-width']){
    sample.style.width='var(--'+key+')'
    values[key]=style.getPropertyValue('--'+key)?getComputedStyle(sample).width:'未定義'
   }
   set(values)
  }
  const pointer=matchMedia('(pointer:coarse)')
  const ro=new ResizeObserver(read);ro.observe(el);read()
  addEventListener('resize',read);pointer.addEventListener('change',read)
  return ()=>{ro.disconnect();removeEventListener('resize',read);pointer.removeEventListener('change',read)}
 },[brand,focus])
 return <><div ref={ref} className="system measure-set" data-brand={brand} data-mode={focus}><i className="probe"/>
 {kind==='Spacing'?<>
 <div className="measure-grid">{Object.entries(space).map(([k,v])=><div key={k}><b>{v}</b>
 <p>↔ {vals[k+'-x']}　↕ {vals[k+'-y']}</p>
 <div className="ruler" style={{'--ruler-x':'var(--'+k+'-x)','--ruler-y':'var(--'+k+'-y)',padding:'var(--ruler-y) var(--ruler-x)',paddingTop:k==='frame'?0:undefined} as CSSProperties}><div>結果一覧</div></div>
 <small>{k}-x ／ {k}-y</small></div>)}</div>
 {['panel-gap-x','control-gap','section-y','row-indent','code-x','hunk-y'].map((k,i)=><section key={k}><p>{['ペイン間','操作間','節間','一覧の字下げ加算','コード左右','変更位置の上下'][i]} · {k}　{vals[k]}</p><div className="ruler spread" style={{gap:'var(--'+k+')',flexDirection:i===2||i===5?'column':'row'}}><div>対象</div><div>操作</div></div></section>)}
 <p>先頭に状態を添える行の左右はパネルの内側に合わせます。アイコンが付く行の余裕を確保します。見出しと一覧の内側を二重に足しません。</p></>:kind==='Dimensions'?<>
 <div className="sizing"><div><IconButton label="更新"><Icon variant="Small" icon="refresh"/></IconButton></div>↔ ↕ {vals.control}　図柄 {vals['icon-size']}（control ／ icon-size）</div>
 <p>↕ 行の下限 {vals['row-min']}（row-min）。文字が折り返すと高くなります。</p>
 <ListItem title="検証結果の共有" selected={false} select={()=>{}}/>
 <p>操作帯 ↕ {vals['bar-height']}　機能移動 ↔ {vals['rail-width']}　見出し ↕ {vals['header-height']}。残りを分割し、狭いときは一覧と詳細を往復します。</p></>:<>
 {['実寸','2倍'].map((v,i)=><section key={v}><p>{v}</p><div className="corner" style={{zoom:1+i}}><ListItem title="対象" state="focus" selected select={()=>{}}/></div></section>)}
 <p>境界・区切り {vals.stroke}（stroke）／ 左の選択線 {vals.marker}（marker）／ 焦点 {vals['focus-width']}（focus-width）</p></>}
 </div>{kind==='Shape'&&<Radii/>}
 <p>現在の適用値を表示。画面幅880px以下では外周とパネル内側を縮め、ペイン間の設定は維持します。粗いポインターでは行と操作高を広げます。<a href="../Tokens/semantic.html">テーマ差分</a></p></>
}
export function Values({kind,focus=defaultMode}:{kind:string;focus?:Mode}){
 if(kind==='Palette')return <ColorTable focus={focus}/>
 if(kind==='Type')return <TypeBook focus={focus}/>
 if(kind==='Tokens')return <>{themes.filter(id=>id===defaultMode||id==='lagoon').map(id=><section key={id}><h2>{names[id]}</h2>
 <div className="token-path"><div>基本色 · Collection<br/>{(['primary','canvas'] as const).map(k=><p key={k}>{modes[id][k]}　{colors[modes[id][k]]}</p>)}</div>
 <div>意味 · Variable<br/>背景 primary<br/>文字 canvas<br/>参照 Alias ／ Mode {names[id]}</div>
 <Wrap id={id}>主操作<br/><Button variant="primary">＋ 新規</Button></Wrap>
 <div>画面の結果<br/>追加の入口を探せる</div></div></section>)}
 <p>数値は用途から指定します。例：Space/Cell/Inline と Block は cell-x と cell-y。テーマではなく密度と入力条件で決まります。</p>
 <a href="../Tokens/semantic.html">色と角の全割当 →</a></>
 return <Measures kind={kind} focus={focus}/>
}
