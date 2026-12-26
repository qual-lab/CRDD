import type {ReactNode} from 'react'
import {Identifier} from '../Identifier/Identifier.tsx'
import {Badge} from '../Badge/Badge.tsx'
import {ProgressBar,type ProgressTone} from '../ProgressBar/ProgressBar.tsx'
import {token} from '../../Contracts/attributes.ts'
import {textProps} from '../Text/formats.ts'
import type {WorkStatus} from '../WorkTreeItem/WorkTreeItem.tsx'
import './work_dependency_item.css'
/** 進み具合の値。利用側が数えて渡す。算出できないときは done に null を渡し、0% として描かない（Progress Bar が「未算出」などの文字を出す）。 */
/** unit は数える単位（例：タスク、目標）で、値を「done / total unit」と示す。 */
export type WorkProgress={title:string;done:number|null;total:number;unit?:string|undefined;value?:ReactNode;unavailable?:ReactNode;tone?:ProgressTone}
/** 依存関係の表示のまとまりの見出し（Milestone・Objective）。Tree Item の Base の中に置き、Identifier・名称・状態・進み具合（Progress Bar）・件数・判断待ちの印の順に並べる。
 *  開閉・選択・焦点は Tree Item が持ち、開いたときの依存の図（Dependency）は利用側が行の下に置く。見出しは閉じていても進み具合・件数を読める。
 *  文言（件数の単位・判断待ちの数など）・進み具合の値と状態の意味は利用側が渡し、業務の判定は持たない。幅が足りないときは名称を省略し、進み具合と件数は次の行へ送る。 */
export function WorkDependencyItem({identifier,name,status,count,attention,progress,level='Objective'}:{
 identifier:string;name:string;status?:WorkStatus|undefined
 /** 件数の表示（例：4 目標、6 タスク）。進み具合を算出できるときは値（例：3 / 6 タスク）が件数を兼ねるため出さず、進み具合がない・算出できないときだけ出す。 */
 count?:string|undefined
 /** 判断待ちなど、利用者の対応が必要なことの印（例：判断待ち 1）。必要なときだけ渡す。 */
 attention?:string|undefined
 /** 進み具合。渡したときだけ Progress Bar を置く。 */
 progress?:WorkProgress|undefined
 level?:'Milestone'|'Objective'|undefined}){
 const known=!!progress&&progress.done!==null&&Number.isFinite(progress.done)&&progress.total>0
 const value=progress?.value??(progress?.unit!==undefined&&known?progress.done+' / '+progress.total+' '+progress.unit:undefined)
 return <span className="work-dependency-item" data-level={level}>
  <Identifier value={identifier}/>
  <span {...textProps({variant:'BodyLarge',weight:'Semibold'})} className="work-dependency-item-name">{name}</span>
  <span className="work-dependency-item-meta">
   <span className="work-dependency-item-status">{status&&<Badge variant="Dot" state={status.meaning}>{status.label}</Badge>}</span>
   {progress&&<span className="work-dependency-item-progress"><ProgressBar title={progress.title} showTitle={false} trackWidth={token('Components','WorkDependencyItem','Primary','ProgressTrack','Width')} valueWidth={token('Components','WorkDependencyItem','Primary','ProgressValue','Width')} done={progress.done} total={progress.total} {...(progress.tone!==undefined?{tone:progress.tone}:{})} {...(value!==undefined?{value}:{})} {...(progress.unavailable!==undefined?{unavailable:progress.unavailable}:{})}/></span>}
   {count!==undefined&&!known&&<span {...textProps({variant:'BodySmall'})} className="work-dependency-item-count">{count}</span>}
   <span {...textProps({variant:'BodySmall',weight:'Medium'})} className="work-dependency-item-attention">{attention}</span>
  </span>
 </span>
}
