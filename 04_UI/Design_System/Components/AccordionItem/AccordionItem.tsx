import {ExpansionControl} from '../ExpansionControl/ExpansionControl.tsx'
import {useId,useState,type ReactNode} from 'react'
import {Container,type SpaceValue} from '../Container/Container.tsx'
import {token} from '../../Contracts/attributes.ts'
import './accordion_item.css'
export type AccordionTrigger='Header'|'Icon'
type Open={initial?:boolean;open?:never;change?:never}|{open:boolean;change:(value:boolean)=>void;initial?:never}
type Props={title:ReactNode;supplement?:ReactNode;count?:ReactNode;actions?:ReactNode;footer?:ReactNode;children:ReactNode
 /** 開閉を受け付ける場所。Header は見出しの名前の範囲全体、Icon は右端の図柄だけ。 */
 trigger?:AccordionTrigger
 /** 開閉だけを止める。見出しの操作（actions）や中身の読み取りは止めない。 */
 disabled?:boolean|undefined
 /** 本文がスクロールする場合の方向（Container へ渡す）。 */
 scroll?:'None'|'Vertical'
 state?:'hover'|'press'|'focus'|undefined
 /** 見出しの外観の差分（利用側の部品・方式が持つ Semantic Token の変数 var(--…)、間隔は段階でもよい）。指定しない項目は Accordion Item の Token。
  *  親の部品が見出しの面・間隔・余白・文字の大きさを変えるときに使い、Accordion Item の内部の要素や変数を外から指定しない。 */
 appearance?:AccordionAppearance}&Open
export type AccordionAppearance={background?:`var(--${string})`;gap?:SpaceValue;paddingInline?:SpaceValue;paddingBlock?:SpaceValue;fontSize?:`var(--${string})`}
const own=(part:string,property:'Color'|'Gap'|'PaddingInline'|'PaddingBlock')=>token('Components','AccordionItem','Primary',part,property) as `var(--${string})`
/** 一つの見出しで中身を開閉する。単独でも使える。見出し・本文・下部は Container の領域、境界は Divider。
 *  図柄は右端で、閉じているとき右、開いているとき下を向く。名前・補足・件数・見出しの操作は開閉と別。 */
export function AccordionItem({title,supplement,count,actions,footer,children,trigger='Header',disabled=false,scroll='None',state,initial=false,open,change,appearance={}}:Props){
 const id=useId(),[kept,set]=useState(initial)
 const expanded=open??kept
 const toggle=()=>{if(disabled)return;if(change)change(!expanded);else set(!expanded)}
  const name=<><span className="accordion-title" id={id+'t'}>{title}</span>{supplement!==undefined&&<span className="accordion-supplement">{supplement}</span>}{count!==undefined&&<span className="accordion-count">{count}</span>}</>
 const header=trigger==='Header'
  ?<><button type="button" className="accordion-trigger" aria-expanded={expanded} aria-controls={id+'c'} aria-disabled={disabled||undefined} data-state={state} onClick={toggle}>{name}</button>
    {actions!==undefined&&<span className="accordion-actions">{actions}</span>}
    <ExpansionControl variant="Item" expanded={expanded} className="accordion-icon" onClick={toggle}/></>
  :<><span className="accordion-trigger" data-disabled={disabled||undefined}>{name}</span>{actions!==undefined&&<span className="accordion-actions">{actions}</span>}
    <ExpansionControl variant="Item" expanded={expanded} label={expanded?'閉じる':'開く'} toggle={toggle} aria-controls={id+'c'} disabled={disabled} data-state={state}/></>
 return <div className="accordion-item" data-trigger={trigger} data-expanded={expanded} data-disabled={disabled||undefined}>
  <Container header={header} headerBackground={appearance.background??own('HeaderBackground','Color')} {...(appearance.fontSize?{headerFontSize:appearance.fontSize}:{})} headerGap={appearance.gap??own('Header','Gap')}
   headerPadding={{inline:appearance.paddingInline??own('Header','PaddingInline'),block:appearance.paddingBlock??own('Header','PaddingBlock')}} footer={expanded?footer:undefined} direction="Vertical" scroll={expanded?scroll:'None'} labelledBy={id+'t'}>
   {/* 本文の領域の名前は見出しの名前。スクロールするときは Container の本文が同じ名前の領域になるため、ここでは領域を重ねない。 */}
   <div className="accordion-body" id={id+'c'} role={expanded&&scroll!=='None'?undefined:'region'} aria-labelledby={id+'t'} hidden={!expanded}>{children}</div>
  </Container>
 </div>
}
