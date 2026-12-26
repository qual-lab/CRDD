import {Fragment,type MouseEvent} from 'react'
import {ListItem} from '../ListItem/ListItem.tsx'
import {Identifier} from '../Identifier/Identifier.tsx'
import {textProps} from '../Text/formats.ts'
import './attention_item.css'
/** 判断待ち・宿題の行。List Item の Detailed を使い、上の補足に期限と参照 ID、表題、下の補足（依頼元など）を置く。行の高さは内容で変わる。
 *  参照 ID は一件ずつ Identifier で示し、複数のときは「宿題 ID ← 元議題 ID」のように「←」でつなぐ（例：宿題の ID と、それを生んだ議題の ID）。
 *  期限は期限切れ・今日・それ以降の3段階で色を変え、期限切れは太字にする。段階の名前は文字で示す（色だけに頼らない）。
 *  行を押すと別の画面へ移る場合だけ chevron を渡す。行の中に別の操作を置かない（参照 ID はコピーを出さない）。 */
export type Due='Overdue'|'Today'|'Later'
const dueNames:Record<Due,string>={Overdue:'期限切れ',Today:'今日が期限',Later:'期限'}
export function AttentionItem({due,deadline,references=[],title,supporting,requester,chevron=false,selected,select,disabled,state}:{due:Due;deadline:string
 /** 参照 ID（表示用）。先頭が行の対象、続く ID がその元（例：宿題 ID、元議題 ID）。 */
 references?:readonly string[]|undefined
 title:string;supporting?:string|undefined
 /** 依頼元。宿題など、誰から依頼されたかを示すときだけ渡す。 */
 requester?:string|undefined
 /** 押すと別の画面へ移る行だけ true。 */
 chevron?:boolean|undefined
 selected?:boolean|undefined;select?:((event:MouseEvent<HTMLButtonElement>)=>void)|undefined
 disabled?:boolean|undefined;state?:'hover'|'press'|'focus'|undefined}){
 const below=requester!==undefined||supporting!==undefined?<>{requester!==undefined&&<span className="attention-requester">依頼元　{requester}</span>}{requester!==undefined&&supporting!==undefined&&'　'}{supporting}</>:undefined
 return <ListItem variant="Detailed" className="attention-item" title={title} supporting={below} chevron={chevron}
  overline={<><span {...textProps({variant:'BodyMedium',weight:due==='Overdue'?'Semibold':'Regular'})} className="attention-due" data-due={due.toLowerCase()}><span className="visually-hidden">{dueNames[due]}　</span>{deadline}</span>
   {references.length>0&&<span className="attention-references"><span aria-hidden="true"> · </span>{references.map((id,i)=><Fragment key={id+i}>{i>0&&<><span aria-hidden="true"> ← </span><span className="visually-hidden">（元 </span></>}<span className="attention-reference"><Identifier value={id}/></span>{i>0&&<span className="visually-hidden">）</span>}</Fragment>)}</span>}</>}
  selected={selected} select={select} disabled={disabled} state={state}/>
}
