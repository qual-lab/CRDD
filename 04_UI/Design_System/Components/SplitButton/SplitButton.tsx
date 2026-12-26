import {Menu} from '../Menu/Menu.tsx'
import {MenuItem} from '../MenuItem/MenuItem.tsx'
import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import {Icon} from '../../Components/Icon/Icon.tsx'
import {Popover} from '../../Components/Popover/Popover.tsx'
import {Button} from '../../Components/Button/Button.tsx'
type Props={label:string;menuLabel:string;items:readonly {label:string;disabled:boolean;run:()=>void}[];on:boolean;change:(on:boolean)=>void;disabled?:boolean;toggleDisabled?:boolean;menuDisabled?:boolean;'data-state'?:string;pinned?:boolean}
/** pinned は見本で右のメニューを開いたまま並べるときだけ使う。左の選択と右の開閉は独立している。 */
export function SplitButton({label,menuLabel,items,on,change,disabled=false,toggleDisabled=false,menuDisabled=false,'data-state':state,pinned}:Props){
 return <div className="bulk" data-on={on}>
  <Button behavior="Toggle" on={on} change={change} disabled={disabled||toggleDisabled} data-state={state}>{label}</Button>
  <Popover label={menuLabel} pinned={pinned&&!(disabled||menuDisabled)} trigger={props=><Tooltip label={menuLabel}>{tip=><button {...tip} {...props} className="action arrow" type="button" disabled={disabled||menuDisabled} aria-label={menuLabel}><Icon variant="XXSmall" icon="down"/></button>}</Tooltip>}>
    {close=><Menu>{items.map(item=><MenuItem key={item.label} disabled={item.disabled} onClick={()=>{close();item.run()}}>{item.label}</MenuItem>)}</Menu>}
  </Popover>
 </div>
}
