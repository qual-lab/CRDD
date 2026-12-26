import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import type {IconKey} from '../../Assets/Icons/symbols.ts'
import type {ReactNode} from 'react'
import './function_bar.css'
/** 機能の入口の一項目。狭い幅では同じ一覧を Title Bar のメニュー（functions）へ渡す。 */
export type FunctionItem={id:string;label:string;icon:IconKey;current?:boolean|undefined;disabled?:boolean|undefined}
/** PC の左端に全高で置く機能の帯。上からロゴ（logo）、主要な機能（items）、下部の機能（secondary）とプロフィール（profile）を縦に並べる。
 *  各項目は Icon Button の Navigation で、現在地の印・面と aria-current は Icon Button が自身で持つ。どれを現在地にするか・権限による可否・選んだ後の遷移は利用側が渡す。
 *  狭い幅では Application がこの帯を外し、同じ機能群を Title Bar のメニューから選ぶ。下部のナビゲーションは別の部品の責務で、ここでは作らない。 */
export function FunctionBar({label='機能',logo,items,secondary=[],profile,select}:{label?:string;logo?:ReactNode;items:readonly FunctionItem[];secondary?:readonly FunctionItem[];profile?:ReactNode;select:(id:string)=>void}){
 const entry=(x:FunctionItem)=><IconButton key={x.id} behavior="Navigation" label={x.label} current={!!x.current} disabled={x.disabled} onClick={()=>select(x.id)}><Icon variant="Small" icon={x.icon}/></IconButton>
 return <nav className="zone-side function-bar" aria-label={label}>
  {logo!==undefined&&<span className="signature">{logo}</span>}
  {items.map(entry)}
  {(secondary.length>0||profile!==undefined)&&<><span className="grow"/>{secondary.map(entry)}{profile}</>}
 </nav>
}
