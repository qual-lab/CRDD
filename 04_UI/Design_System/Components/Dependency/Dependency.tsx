import {useId,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type KeyboardEvent,type Ref} from 'react'
import {DependencyNode} from '../DependencyNode/DependencyNode.tsx'
import {Legend} from '../Legend/Legend.tsx'
import {LegendItem} from '../LegendItem/LegendItem.tsx'
import {Button} from '../Button/Button.tsx'
import {Select} from '../Select/Select.tsx'
import {ZoomControl} from '../ZoomControl/ZoomControl.tsx'
import {usePanZoom,type PanZoomHandle,type ZoomState} from '../../Contracts/usePanZoom.ts'
import {textProps} from '../Text/formats.ts'
import {geometry,ranks,chain,onPath,route,type DependencyLink} from './layout.ts'
import './dependency.css'
export {type DependencyLink} from './layout.ts'
export type DependencyItem={id:string;label:string;meta?:ReactNode}
/** 範囲の外にある依存。in は相手が先行、out は相手が後続。文言（相手の所属と Identifier）は利用側が渡す。 */
export type ExternalLink={id:string;direction:'in'|'out';text:string;go:()=>void}
export type DependencyDirection='auto'|'vertical'|'horizontal'
/** 位置・倍率・向き。閉じて開き直したときや描画し直したときに、利用側の保存先から戻す。 */
export type DependencyView={x:number;y:number;zoom:number;direction:DependencyDirection}
/** 倍率の範囲（百分率）。通常は 25〜200%、全体表示は 150% を超えない。図が大きく全体表示が 25% を下回るときは全体表示を下限にする。 */
export const dependencyZoom={min:25,max:200,fitCap:150} as const
export type {PanZoomHandle as DependencyHandle,ZoomState}
/** 依存の向きを持つ項目の配置・経路・合流・配線・表示範囲・パン・拡大縮小を持つ。項目の表示と操作は Dependency Node。
 *  配置の向き（自動・縦方向・横方向。自動は描画領域の幅が 1020px 未満で縦、それ以上で横）、倍率、全体表示、選択した項目への移動を持つ。
 *  選択した項目が表示に含まれないとき、絞り込みの解除・親の展開・選択の指定は利用側（reveal）が行い、表示に入った後に Dependency がその項目へ移動する。
 *  依存（edges）だけを配線し、関連の参照は配線しない。選択の経路（上流と下流）を他の配線と区別する。
 *  別の項目を選んでも、位置・パン・倍率を変えない。pathOnly は経路の項目だけを表示し、解除すると前の位置と倍率へ戻す。
 *  まとまりの分け方と見出しは利用側が持つ。
 *  移動はドラッグ（マウスは項目の外）・一本指、拡縮は焦点中のホイール・二本指・＋／−（基準はポインター・指の中心、ボタンは表示の中央）、項目の外のダブルクリック／ダブルタップで原寸と全体表示を切り替える。矢印キーは項目間の移動。
 *  倍率の操作は内部の Zoom Control（zoomTools）か、control の入口と zoom の通知による外部の Zoom Control で行う。複数の図を1組の Zoom Control で操作する場合は、利用側が対象の図の入口を切り替え、各図の位置・倍率は各図が保つ。 */
const defaultRelation=(b:readonly string[],a:readonly string[])=>`先行：${b.length?b.join('、'):'なし'}。後続：${a.length?a.join('、'):'なし'}。`
export function Dependency({label,items,edges,selected,select,external=[],initialDirection='auto',reveal,focusLabels=['選択へ','絞り込みを解除して選択へ'],pathOnly=false,empty,legend=['選択した項目の依存','その他の依存'],relation=defaultRelation,memory,memoryId,zoomTools=true,control,zoom:report,activate}:{
 label:string;items:readonly DependencyItem[];edges:readonly DependencyLink[];selected?:string|null|undefined;select:(id:string)=>void
 external?:readonly ExternalLink[]|undefined
 /** 最初の配置の向き。以後は利用者が切り替える。 */
 initialDirection?:DependencyDirection|undefined
 /** 選択した項目が表示に含まれないときに、利用側が絞り込みの解除や親の展開を行う。渡さないときは、その場合の「選択へ」を無効にする。 */
 reveal?:(()=>void)|undefined
 /** 「選択へ」の文言（表示に含まれるとき・含まれないとき）。 */
 focusLabels?:readonly [string,string]|undefined
 pathOnly?:boolean|undefined;empty?:ReactNode|undefined
 legend?:readonly [string,string]|null|undefined
 /** 各項目の読み上げの説明（先行と後続の名称）。配線は読み上げないため、関係はこの説明で伝える。 */
 relation?:((before:readonly string[],after:readonly string[])=>string)|undefined
 /** 位置・倍率・向きの保存先と、その中の安定した ID。利用側が持ち、閉じて開き直したときに戻す。 */
 memory?:Map<string,DependencyView>|undefined;memoryId?:string|undefined
 /** 内部に倍率の操作（Zoom Control）を置くか。外部の Zoom Control で操作する場合は false にし、control と zoom を使う。 */
 zoomTools?:boolean|undefined
 /** 外部から倍率・位置を操作する入口と、倍率が変わったときの通知。 */
 control?:Ref<PanZoomHandle>|undefined;zoom?:((z:ZoomState)=>void)|undefined
 /** 焦点・ポインターが図に入ったとき（外部の Zoom Control の対象を切り替える）。 */
 activate?:(()=>void)|undefined}){
 const kept=memory&&memoryId?memory.get(memoryId):undefined
 const box=useRef<HTMLDivElement>(null),[width,measure]=useState(0),[size,setSize]=useState({w:212,h:80})
 const uid='dep'+useId().replace(/[^\w-]/g,''),saved=useRef<{x:number;y:number;scale:number}|null>(null)
 useLayoutEffect(()=>{const el=box.current;if(!el)return
  const css=getComputedStyle(el);setSize({w:parseFloat(css.getPropertyValue('--dependency-node-width'))||212,h:parseFloat(css.getPropertyValue('--dependency-node-height'))||80})
  const ro=new ResizeObserver(([e])=>{if(e)measure(e.contentRect.width)});ro.observe(el);return ()=>ro.disconnect()},[])
 const all=items.map(i=>i.id),{pre,next}=useMemo(()=>ranks(all,edges),[items,edges])
 const sel=selected&&all.includes(selected)?selected:null
 const up=useMemo(()=>sel?chain(sel,pre):new Set<string>(),[sel,pre]),down=useMemo(()=>sel?chain(sel,next):new Set<string>(),[sel,next])
 // 経路の表示：選択・上流・下流と、下流の合流に必要な先行。
 const visible=useMemo(()=>{if(!pathOnly||!sel)return all
  const keep=new Set([sel,...up,...down]);for(const d of down)for(const p of pre.get(d)??[])keep.add(p);return all.filter(id=>keep.has(id))},[pathOnly,sel,up,down,items])
 const [direction,setDirection]=useState<DependencyDirection>(kept?.direction??initialDirection)
 const vertical=direction==='vertical'||direction==='auto'&&width>0&&width<1020
 const links=edges.filter(([a,b])=>visible.includes(a)&&visible.includes(b))
 const g=useMemo(()=>geometry(visible,links,width||1020,vertical,size),[JSON.stringify(visible),JSON.stringify(links),width,vertical,size])
 const place=new Map(g.nodes.map(n=>[n.id,n]))
 const content=useMemo(()=>({width:g.width,height:g.height}),[g.width,g.height])
 const pz=usePanZoom(box,{content,min:dependencyZoom.min,max:dependencyZoom.max,fitCap:dependencyZoom.fitCap,center:false,arrows:false,
  initial:{x:kept?.x??0,y:kept?.y??0,scale:kept?.zoom??1,fit:false},
  // 全体表示は描画領域の余白を除き、高さが小さい場合も 140px を確保する（従来の全体表示と同じ）。
  fitArea:v=>({width:v.width-4,height:Math.max(140,v.height-4)}),
  ignore:t=>!!t.closest('.dependency-node'),change:(_,z)=>{keep();report?.(z)}})
 const zoom=pz.view.scale
 useImperativeHandle(control,()=>pz.handle)
 // 経路の表示に入るときに位置と倍率を残し、解除したら戻す。
 useLayoutEffect(()=>{const el=box.current;if(!el)return
  if(pathOnly){const v=pz.handle.view();saved.current={x:v.x,y:v.y,scale:v.scale};el.scrollLeft=el.scrollTop=0}
  else if(saved.current){const s=saved.current;requestAnimationFrame(()=>pz.handle.restore({...s,fit:false}));saved.current=null}
 },[pathOnly])
 // 保存先がある場合は、最初の描画で位置を戻し、以後の移動・倍率・向きを保存する。
 const keep=()=>{const el=box.current;if(el&&restored.current&&memory&&memoryId&&!pathOnly)memory.set(memoryId,{x:el.scrollLeft,y:el.scrollTop,zoom,direction})}
 // 位置は描画領域の幅が決まって配置が確定した後に一度だけ戻す（それまでは保存しない）。
 const restored=useRef(!kept)
 useLayoutEffect(()=>{if(restored.current||!width)return;restored.current=true;pz.handle.restore({x:kept!.x,y:kept!.y,scale:kept!.zoom,fit:false})},[width])
 useLayoutEffect(()=>{if(restored.current)keep()},[zoom,direction])
 const [focus,setFocus]=useState<string|null>(null),current=focus&&visible.includes(focus)?focus:sel??visible[0]??null
 function keys(e:KeyboardEvent<HTMLButtonElement>,id:string){
  const me=place.get(id);if(!me)return
  const same=g.nodes.filter(n=>n.rank===me.rank).sort((a,b)=>vertical?a.x-b.x:a.y-b.y),i=same.findIndex(n=>n.id===id)
  const forward=vertical?'ArrowDown':'ArrowRight',back=vertical?'ArrowUp':'ArrowLeft',side=vertical?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown']
  let to:string|undefined
  if(e.key===forward)to=(next.get(id)??[]).find(n=>visible.includes(n))
  else if(e.key===back)to=(pre.get(id)??[]).find(n=>visible.includes(n))
  else if(e.key===side[0])to=same[i-1]?.id
  else if(e.key===side[1])to=same[i+1]?.id
  else return
  e.preventDefault();if(to){setFocus(to);requestAnimationFrame(()=>box.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(to!)}"]`)?.querySelector<HTMLElement>('button')?.focus({preventScroll:false}))}
 }
 // 選択した項目を描画領域の中央へ移動し、焦点を移す。
 const moveTo=(id:string)=>{const el=box.current,n=el?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);if(!el||!n)return
  const r=n.getBoundingClientRect(),b=el.getBoundingClientRect()
  el.scrollLeft+=r.left-b.left+(r.width-el.clientWidth)/2;el.scrollTop+=r.top-b.top+(r.height-el.clientHeight)/2
  setFocus(id);n.querySelector<HTMLElement>('button')?.focus({preventScroll:true})}
 const pending=useRef<string|null>(null),shown=!!sel&&visible.includes(sel)
 useLayoutEffect(()=>{if(pending.current&&pending.current===sel&&shown){pending.current=null;moveTo(sel)}})
 const toSelection=()=>{if(!selected)return;if(shown)moveTo(selected);else if(reveal){pending.current=selected;reveal()}}
 return <div className="dependency" data-vertical={vertical}>
  <div className="dependency-tools">
   <Select variant="Compact" label="表示方向" value={direction} set={v=>setDirection(v as DependencyDirection)} options={{auto:width>0&&width<1020?'自動・縦':'自動・横',vertical:'縦方向',horizontal:'横方向'}}/>
   {zoomTools&&<ZoomControl label="依存の表示倍率" value={pz.zoom.value} min={pz.zoom.min} max={pz.zoom.max} change={pz.handle.zoomTo} fit={pz.handle.fit}/>}
   <Button disabled={!selected||!shown&&!reveal} onClick={toSelection}>{selected&&!shown?focusLabels[1]:focusLabels[0]}</Button>
  </div>
  <div ref={box} className="dependency-canvas" role="group" aria-label={label} tabIndex={0} {...pz.events} onScroll={keep} onFocus={activate} onPointerEnter={activate}>
   {!visible.length?<div className="dependency-empty">{empty}</div>:
   <div className="dependency-track" style={{width:Math.ceil(pz.layout.size.width),height:Math.ceil(pz.layout.size.height)}}>
    <div className="dependency-map" style={{width:g.width,height:g.height,transform:`scale(${zoom})`}}>
     {links.length>0&&<svg className="dependency-edges" width={g.width} height={g.height} aria-hidden="true">
      <defs><marker id={uid+'-base'} className="dependency-arrow" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><polygon points="0,1 10,5 0,9"/></marker>
       <marker id={uid+'-on'} className="dependency-arrow" data-active="true" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><polygon points="0,1 10,5 0,9"/></marker></defs>
      {links.map(([a,b])=>{const into=links.filter(l=>l[1]===b),j=into.findIndex(l=>l[0]===a)
       const on=!!sel&&onPath(a,b,sel,up,down)
       return <path key={a+'>'+b} className="dependency-edge" data-active={on} data-from={a} data-to={b} d={route(place.get(a)!,place.get(b)!,g,j,into.length)} markerEnd={`url(#${uid}${on?'-on':'-base'})`}/>})}
     </svg>}
     {items.filter(i=>visible.includes(i.id)).map(i=>{const p=place.get(i.id)!,name=(id:string)=>items.find(x=>x.id===id)?.label??id
      const before=links.filter(l=>l[1]===i.id).map(l=>name(l[0])),after=links.filter(l=>l[0]===i.id).map(l=>name(l[1]))
      return <div key={i.id} className="dependency-slot" style={{position:'absolute',left:p.x,top:p.y,width:g.w,height:g.h}}><DependencyNode id={i.id} label={i.label} meta={i.meta} selected={i.id===sel} downstream={down.has(i.id)} focused={i.id===current}
       description={relation(before,after)} select={()=>{setFocus(i.id);select(i.id)}} onKeyDown={e=>keys(e,i.id)}/></div>})}
    </div>
   </div>}
  </div>
  {external.length>0&&!pathOnly&&<div className="dependency-external"><span {...textProps({variant:'BodySmall',weight:'Medium'})}>範囲外の依存 {external.length}件</span>
   {external.map(x=><Button key={x.id} onClick={x.go}>{x.direction==='in'?'← ':''}{x.text}{x.direction==='out'?' →':''}</Button>)}</div>}
  {legend&&<Legend label="配線の凡例" variant="Primary">
   <LegendItem variant="Arrow" label={legend[0]} active/><LegendItem variant="Arrow" label={legend[1]}/></Legend>}
 </div>
}
