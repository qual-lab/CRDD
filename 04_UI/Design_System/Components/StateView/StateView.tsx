import type {ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
import './state_view.css'
/** 内容を表示できない理由を、その領域の中で伝える。どの状態で出すか、文言、操作の有無は利用側が決める。
 *  状態の名前を見出しとして自動で出さない（文言と重複させない）。状態ごとに色・図柄を足さない。
 *  Loading は読み込み中であることを支援技術に伝え、Failure は失敗を通知する。操作（再試行・条件の解除など）は必要なときだけ置き、焦点は中の操作が持つ。 */
export const stateKinds=['Empty','NoResults','Unselected','Loading','Failure','Denied','Offline'] as const
export type StateKind=typeof stateKinds[number]
export function StateView({kind,message,description,icon,action}:{kind:StateKind;message:ReactNode;description?:ReactNode;icon?:ReactNode;action?:ReactNode}){
 return <div className="state-view" data-kind={kind} role={kind==='Failure'?'alert':kind==='Loading'||kind==='NoResults'?'status':undefined} aria-busy={kind==='Loading'||undefined}>
  {icon!==undefined&&<span className="state-view-icon" aria-hidden="true">{icon}</span>}
  <p {...textProps({variant:'BodyMedium'})} className="state-view-message">{message}</p>
  {description!==undefined&&<p {...textProps({variant:'BodyMedium'})} className="state-view-description">{description}</p>}
  {action!==undefined&&<div className="state-view-action">{action}</div>}
 </div>
}
