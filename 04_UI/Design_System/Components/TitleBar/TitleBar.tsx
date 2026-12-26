import {Popover} from '../../Components/Popover/Popover.tsx'
import {Menu} from '../Menu/Menu.tsx'
import {MenuItem} from '../MenuItem/MenuItem.tsx'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import type {ReactNode} from 'react'
import './title_bar.css'
/** 狭い幅で機能を選ぶ入口に渡す機能群。Function Bar に渡す一覧と同じものを渡す（ID・名前・現在地・可否）。どれを現在地にするか・選んだ後の遷移は利用側が決める。 */
export type TitleBarFunctions={label?:string;items:readonly {id:string;label:string;current?:boolean|undefined;disabled?:boolean|undefined}[];select:(id:string)=>void}
/** 画面上部の帯。左の領域（leading）・右の領域（trailing）と、狭い幅での機能メニューの入口を配置する。
 *  入口は narrow のときに functions を渡した場合だけ先頭に出す（Icon Button から Menu を開き、現在地を示す。値の選択 Select にはしない）。
 *  リポジトリ・作業先・テーマ・実行モニターなどの中身・値・処理は利用側が渡し、この部品は持たない。幅が足りないときは左の領域を省略し、右の領域と入口を残す。 */
export function TitleBar({leading,trailing,functions,narrow=false,label='共通の操作'}:{leading?:ReactNode;trailing?:ReactNode;functions?:TitleBarFunctions|undefined;narrow?:boolean;label?:string}){
 return <header className="zone-top title-bar" data-narrow={narrow} aria-label={label}>
  {narrow&&functions&&<FunctionMenu {...functions}/>}
  <div className="title-bar-leading">{leading}</div>
  {trailing!==undefined&&<div className="title-bar-trailing">{trailing}</div>}
 </header>
}
/** 狭い幅の機能の入口。現在地を押し直しても遷移しない。 */
function FunctionMenu({label='機能',items,select}:TitleBarFunctions){
 return <Popover label={label} trigger={t=><IconButton label={label} {...t}><Icon variant="Small" icon="menu"/></IconButton>}>
  {close=><Menu>{items.map(x=><MenuItem key={x.id} current={!!x.current} disabled={x.disabled} onClick={()=>{close();if(!x.current)select(x.id)}}>{x.label}</MenuItem>)}</Menu>}
 </Popover>
}
