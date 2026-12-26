import type {CSSProperties,ReactNode} from 'react'
import {textProps} from '../Text/formats.ts'
import './progress_bar.css'
export type ProgressTone='Default'|'Success'|'Warning'|'Error'
/** 一つの値の進み具合（Primary）。色（tone）は利用側が決め、100％でも自動で Success にしない。
 *  分母がある 0％と、算出できない場合（done が null、または total が 0 以下）を区別し、後者は unavailable の文字だけを出す。 */
export function ProgressBar({title,total,done,tone='Default',unavailable='未算出',value,showTitle=true,trackWidth,valueWidth}:{
 /** 何の進み具合か（例：完了）。showTitle が false でも読み上げの名前に使う。 */
 title:string;
 /** 見出しを棒の左に出すか。何の進み具合かが置き場所から分かるときだけ false にする。 */
 showTitle?:boolean|undefined;total:number;done:number|null;tone?:ProgressTone;unavailable?:ReactNode
 /** 数値の表示。省くと「done / total」。 */
 value?:ReactNode
 /** 棒の最小の長さ・数値の最小の幅（Semantic Token）。省くと棒は自身の既定の長さ、数値は内容の幅。 */
 trackWidth?:`var(--${string})`|undefined;valueWidth?:`var(--${string})`|undefined}){
 const ok=done!==null&&Number.isFinite(done)&&total>0&&Number.isFinite(total)
 const ratio=ok?Math.min(1,Math.max(0,done!/total)):0
 const style={...(trackWidth?{'--progress-track':trackWidth}:{}),...(valueWidth?{'--progress-value':valueWidth}:{})} as CSSProperties
 return <div className="progress-bar" style={trackWidth||valueWidth?style:undefined} data-meaning={({Default:undefined,Success:'success',Warning:'warning',Error:'error'} as const)[tone]}>
  {showTitle?<span {...textProps({variant:'BodyMedium'})} className="progress-bar-title">{title}</span>:!ok&&<span className="visually-hidden">{title}</span>}
  {ok?<><span className="progress-bar-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done!}><span className="progress-bar-fill" style={{inlineSize:ratio*100+'%'}}/></span>
   <span {...textProps({variant:'BodyMedium'})} className="progress-bar-value">{value??done+' / '+total}</span></>
   :<span {...textProps({variant:'BodyMedium'})} className="progress-bar-unavailable">{unavailable}</span>}
 </div>
}
