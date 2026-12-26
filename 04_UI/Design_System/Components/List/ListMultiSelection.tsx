import {availability} from '../../Components/List/selection.ts'
import {SplitButton} from '../../Components/SplitButton/SplitButton.tsx'
export * from '../../Components/List/selection.ts'
export function ListMultiSelection({on,change,count,selected,apply,...props}:{on:boolean;change:(value:boolean)=>void;count:number;selected:number;apply:(all:boolean)=>void;disabled?:boolean;'data-state'?:string}){
 return <SplitButton {...props} {...availability(count,on)} on={on} change={change} label="複数選択" menuLabel="選択操作" items={[
  {label:'すべて選択',disabled:!on||!count||selected===count,run:()=>apply(true)},
  {label:'選択解除',disabled:!on||!selected,run:()=>apply(false)}
 ]}/>
}
