import './main_content.css'
import type {ReactNode} from 'react'
import {Tabs} from '../../Components/Tabs/Tabs.tsx'
import {Button} from '../../Components/Button/Button.tsx'
/**
 * Main Content の Base。Application の主領域に置く方式の Variant（Single Pane・Split Pane・Three Pane）が受け継ぐ共通の決まりを持つ。
 * 上から、見出し（Page Header、1面に1つ）・画面全体の条件（任意、Filter Bar）・本文（領域）の3つの領域を持ち、見出しと条件はスクロールしない。
 * 受け継ぐもの：見出し・条件・本文の3つの領域、領域ごとに本文だけをスクロールする、幅を変えても選択・入力・位置を失わない（領域は描いたまま見せ方だけを変える）、狭い幅の3つの方法。
 * どの幅を狭いとするか（Breakpoint）は利用側が決め、ここでは数値を持たない。
 */
/** 主領域の骨組み。header は Page Header、filter は画面全体の条件（Filter Bar、任意）。一覧ごとの条件は各一覧の見出しに置く。
 *  children は本文で、Single Pane・Split Pane・Three Pane を置く。狭い幅の切替は本文の先頭（見出しの下）に出る。
 *  見出しの Tabs（表示）が本文全体を切り替える場合は、panel に Tabs の panel と同じ id と選択中の項目を渡し、本文を tabpanel にする。 */
export function MainContent({header,filter,panel,children}:{header:ReactNode;filter?:ReactNode;panel?:{id:string;value:string}|undefined;children:ReactNode}){
 return <div className="main-content">
  <div className="main-content-header">{header}</div>
  {filter!==undefined&&<div className="main-content-filter zone-filter">{filter}</div>}
  <div className="main-content-body" {...(panel?{role:'tabpanel',id:panel.id,'aria-labelledby':panel.id+'-tab-'+panel.value}:{})}>{children}</div>
 </div>
}
export type NarrowMethod='tabs'|'drilldown'|'stack'
/** 狭い幅の方法。tabs は対等な領域を切り替える、drilldown は選んで一段ずつ進み一段ずつ戻る、stack は順に読む領域を縦に積む。 */
export type Narrow={method:NarrowMethod;labels:readonly string[];active:number;change:(index:number)=>void}
/** 狭い幅で i 番目の領域を見せるか。広い幅と stack はすべて見せる。 */
/** tabs の狭い幅で、i 番目の領域を Tabs の項目と対にする属性。 */
export const paneProps=(narrow:Narrow|undefined,panel:string,i:number)=>narrow?.method==='tabs'?{role:'tabpanel',id:panel+'-'+i,'aria-labelledby':panel+'-'+i+'-tab-'+i}:{}
export const showsPane=(narrow:Narrow|undefined,i:number)=>!narrow||narrow.method==='stack'||narrow.active===i
/** 狭い幅の切替の操作。tabs は Tabs（Primary）、drilldown は一段戻る Button、stack は操作を持たない。 */
/** panel は各領域の id の接頭辞。tabs のとき、i 番目の領域は paneProps(narrow,panel,i) で tabpanel になる。 */
export function NarrowBar({narrow,panel}:{narrow:Narrow;panel?:string}){
 const {method,labels,active,change}=narrow
 if(method==='tabs')return <div className="main-content-switch"><Tabs label="表示する領域" value={String(active)} options={Object.fromEntries(labels.map((l,i)=>[String(i),l]))} set={v=>change(Number(v))}
  {...(panel?{panel:Object.fromEntries(labels.map((_,i)=>[String(i),panel+'-'+i]))}:{})}/></div>
 if(method==='drilldown'&&active>0)return <div className="main-content-switch"><Button onClick={()=>change(active-1)}>{labels[active-1]}へ戻る</Button></div>
 return null
}
