import {Fragment,type ReactNode} from 'react'
import {Divider} from '../Divider/Divider.tsx'
/** 同じ対象に作用する操作の帯。操作群（groups）を Divider で区切って並べ、end は帯の右端へ寄せる。幅が足りないときは群ごとに折り返す。
 *  操作の意味・可否・処理と、どの操作をどの群に置くかは利用側が渡す。label を渡すと群全体の読み上げ名にする。 */
export function ToolBar({label,groups,end}:{label?:string|undefined;groups:readonly ReactNode[];end?:ReactNode}){
 return <div className="tools command-row" role={label?'group':undefined} aria-label={label}>
  {groups.map((group,i)=><Fragment key={i}>{i>0&&<Divider variant="Vertical" length="Fixed" size="1lh"/>}<span className="tool-group tools">{group}</span></Fragment>)}
  {end!==undefined&&<><span className="grow"/><span className="tool-group tools">{end}</span></>}
 </div>
}
