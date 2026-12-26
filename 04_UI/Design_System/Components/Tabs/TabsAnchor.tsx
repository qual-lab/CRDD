import {useId,useRef,useState,type ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
type Props={label:string;sections:readonly {id:string;title:string;content:ReactNode}[];initial?:string}
/** Anchor。同じスクロール領域の中の節へ移る。手動のスクロールに追従し、末尾の節が短くても最後まで送ると末尾を現在地にする。
 *  押した節は、その位置に着いたあと手でスクロールするまで現在地に保つ（末尾が短く、押した節まで送れない場合も押した節を示す）。
 *  initial は最初に現在地とする節。本文の位置は動かさない。ページ全体はスクロールさせない。 */
export function TabsAnchor({label,sections,initial}:Props){
 const [active,set]=useState(initial??''),root=useRef<HTMLDivElement>(null),prefix=useId(),pinned=useRef<{id:string;top:number}|null>(null)
 const headings=()=>Array.from(root.current!.querySelectorAll<HTMLElement>(':scope > section > h4'))
 function current(){
  const el=root.current!,all=headings(),pin=pinned.current
  if(pin&&Math.abs(el.scrollTop-pin.top)<1){set(pin.id);return}
  pinned.current=null
  const atEnd=el.scrollTop>0&&el.scrollTop+el.clientHeight>=el.scrollHeight-1
  set((atEnd?all.at(-1):all.filter(x=>x.offsetTop<=el.scrollTop+8).at(-1))?.id.slice(prefix.length)??'')
 }
 const shown=sections.some(s=>s.id===active)?active:sections[0]?.id
 return <div className="sections">
  <nav aria-label={label}>{sections.map(({title,id},i)=><button {...textProps({variant:'BodyMedium',weight:'Medium'})} key={id} type="button" aria-controls={prefix+id}
   aria-current={shown===id?'location':undefined}
   onClick={()=>{const el=root.current!,h=headings()[i]!,top=Math.min(h.offsetTop,el.scrollHeight-el.clientHeight)
    pinned.current={id,top};set(id);el.scrollTop=h.offsetTop;h.focus({preventScroll:true})}}>{title}</button>)}</nav>
  <div ref={root} onScroll={current}>{sections.map(s=><section key={s.id}><h4 id={prefix+s.id} tabIndex={-1}>{s.title}</h4>{s.content}</section>)}</div>
 </div>
}
