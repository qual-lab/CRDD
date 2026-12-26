import {Container} from '../Container/Container.tsx'
import {Identifier} from '../Identifier/Identifier.tsx'
import {textProps} from '../Text/formats.ts'
import './work_card.css'
/** Board の一枚。Container の Card（Selectable）を使い、Identifier・名称・担当と期限・必要なときだけの注意（判断待ち・受入・先行待ちなど）を並べる。
 *  文言（担当未定など）と注意の判定は利用側が渡す。カードの中で別の操作を持たず、本文はスクロールしない。 */
export function WorkCard({identifier,name,meta,attention,selected,select}:{identifier:string;name:string;meta:string;attention?:string|undefined;selected:boolean;select:()=>void}){
 // 読み上げ名を渡さず、Identifier・名称・担当と期限・注意をそのまま読ませる。
 return <Container variant="Card" selectable selected={selected} select={select}>
  <span className="work-card">
   <Identifier value={identifier}/>
   <span {...textProps({variant:'BodyLarge',weight:'Medium'})} className="work-card-name">{name}</span>
   <span {...textProps({variant:'BodyMedium'})} className="work-card-meta">{meta}</span>
   {attention&&<span {...textProps({variant:'BodySmall',weight:'Medium'})} className="work-card-attention">{attention}</span>}
  </span>
 </Container>
}
