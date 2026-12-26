import {cloneElement,useId,type ReactElement} from 'react'
import './indicator.css'
export const indicatorMeanings=['Accent','Warning','Error'] as const
export type IndicatorMeaning=typeof indicatorMeanings[number]
/** 他の要素（target）の角に重ねる小さな印。既定は左上で、置き場所（placement）は TopEnd（右上）も選べる。
 *  印は操作を受けず（ポインターを通す）、対象の大きさ・位置・Tab の順序を変えない。常設の帯のように本文を上下に動かさない。
 *  色だけに頼らないよう、印の意味（description）を対象の説明（aria-describedby）として読み上げる。見える文字で理由を示す場合は、利用側が対象の近くに置く。
 *  show が false のときは印も説明も付けない。対象は ref・aria-describedby を受け取れる一つの要素にする（例：Icon Button）。 */
export function Indicator({children,description,show=true,meaning='Accent',placement='TopStart'}:{children:ReactElement<{'aria-describedby'?:string|undefined}>;description:string;show?:boolean;meaning?:IndicatorMeaning;placement?:'TopStart'|'TopEnd'}){
 const id=useId()
 if(!show)return children
 const own=children.props['aria-describedby']
 return <span className="indicator" data-placement={placement}>
  {cloneElement(children,{'aria-describedby':own?own+' '+id:id})}
  <span className="indicator-mark" data-meaning={meaning.toLowerCase()} aria-hidden="true"/>
  <span id={id} hidden>{description}</span>
 </span>
}
