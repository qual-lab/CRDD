import {useLayoutEffect,useRef,useState} from 'react'
import {Link} from '../Link/Link.tsx'
import {Menu} from '../Menu/Menu.tsx'
import {MenuItem} from '../MenuItem/MenuItem.tsx'
import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import {Popover} from '../../Components/Popover/Popover.tsx'
import {textProps} from '../Text/formats.ts'
/** 祖先は URL への遷移なら Link（href）、URL を持たない表示中の階層の切替なら操作（select）。末尾の現在地は操作できない文字。
 *  常に1行で表示し、高さを変えない。幅が足りないときは中間の祖先から順に「…」へ畳み（直前の祖先、先頭の祖先は最後）、現在地を優先して残す。
 *  畳んだ祖先は「…」のメニューから選べる（キーボード・タッチとも）。祖先をすべて畳んでも収まらないときだけ現在地の名称を省略し、
 *  全文はポインターの説明と「…」のメニューの現在地の項目で読める。
 *  階層を切り替えて押した祖先が消えたときは、焦点を新しい現在地へ移す（焦点を失わない）。区切りは読み上げない。閲覧履歴や ID の列には使わない。 */
export type Crumb={name:string;href:string;select?:undefined}|{name:string;select:()=>void;href?:undefined}
/** 畳む順。中間（2番目から直前の1つ前まで）、直前の祖先、先頭の祖先の順。 */
const order=(n:number)=>n<2?[...Array(n).keys()].reverse():[...Array.from({length:n-2},(_,i)=>i+1),n-1,0]
export function Breadcrumb({label='所属',parents,current}:{label?:string;parents:readonly Crumb[];current:string}){
 const page=parents.length>0&&parents.every(p=>p.href!==undefined),here=useRef<HTMLSpanElement>(null),list=useRef<HTMLOListElement>(null)
 const [folded,fold]=useState(0),[cut,setCut]=useState(false)
 const step=(select:()=>void)=>{select();requestAnimationFrame(()=>{const a=document.activeElement;if(!a||a===document.body||!a.isConnected)here.current?.focus()})}
 const go=(c:Crumb)=>c.href!==undefined?location.assign(c.href):step(c.select)
 const hidden=new Set(order(parents.length).slice(0,folded))
 // 幅が変わったら畳みを解いて測り直す。収まるまで、または祖先をすべて畳むまで一つずつ畳む（描画の前に確定する）。
 useLayoutEffect(()=>{const ol=list.current;if(!ol)return
  // 現在地は最後に縮めるので、現在地の全文の幅で収まるかを判定する。
 const over=()=>{const name=here.current!,own=name.closest('li')!;let need=name.scrollWidth;for(const li of ol.children)if(li!==own)need+=li.getBoundingClientRect().width;return need>ol.clientWidth+1}
  if(over()&&folded<parents.length){fold(folded+1);return}
  const name=here.current;setCut(!!name&&name.scrollWidth>name.clientWidth+1)
 })
 useLayoutEffect(()=>{const ol=list.current;if(!ol)return;let width=ol.clientWidth
  const watch=new ResizeObserver(()=>{if(ol.clientWidth!==width){width=ol.clientWidth;fold(0)}});watch.observe(ol);return()=>watch.disconnect()},[])
 const names=parents.map(p=>p.name).join('\u0000')+'\u0000'+current
 useLayoutEffect(()=>fold(0),[names])
 const menu=folded>0||cut
 const more=<li key="more"><Popover label="省略した階層" trigger={t=><button {...t} {...textProps({variant:'BodyMedium',weight:'Medium'})} type="button" className="crumb-step crumb-more" aria-label="省略した階層を表示">…</button>}>
  {close=><Menu>{parents.map((c,i)=>(cut||hidden.has(i))&&<MenuItem key={i+c.name} onClick={()=>{close();go(c)}}>{c.name}</MenuItem>)}
   {cut&&<MenuItem aria-disabled="true">{current}</MenuItem>}</Menu>}</Popover><span className="crumb-separator" aria-hidden="true">/</span></li>
 const first=parents.findIndex((_,i)=>hidden.has(i))
 return <nav aria-label={label} className="crumb"><ol ref={list}>
  {menu&&first<0&&more}
  {parents.map((p,i)=>[i===first?more:null,hidden.has(i)?null:<li key={i+p.name}>{p.href!==undefined?<Link href={p.href}>{p.name}</Link>
   :<button {...textProps({variant:'BodyMedium',weight:'Medium'})} type="button" className="crumb-step" onClick={()=>step(p.select)}>{p.name}</button>}<span className="crumb-separator" aria-hidden="true">/</span></li>])}
  <li className="crumb-here"><Tooltip label={current}>{t=><span ref={here} tabIndex={-1} {...(cut?t:{})} {...textProps({variant:'BodyMedium',weight:'Regular'})} className="crumb-current" aria-current={page?'page':'location'}>{current}</span>}</Tooltip></li>
 </ol></nav>
}
