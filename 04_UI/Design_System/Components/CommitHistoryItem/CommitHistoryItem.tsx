import type {MouseEvent} from 'react'
import {ListItem} from '../ListItem/ListItem.tsx'
import {Identifier} from '../Identifier/Identifier.tsx'
import './commit_history_item.css'
/** コミット履歴の行。List Item の Primary を使い、先頭（Stretch）に履歴の縦線と節、表題に件名、補足に作成者と日時、末尾に ID を置く。
 *  縦線は行の上端から下端まで描き、行の高さが変わっても行と行の間で切れない。節は行の上下の中央に置く。線と節は飾りで読み上げない。
 *  分岐・合流の図は持たない。 */
export function CommitHistoryItem({title,author,when,id,selected,select,disabled,state}:{title:string;author:string;when:string;id:string;
 selected:boolean;select:(event:MouseEvent<HTMLButtonElement>)=>void;disabled?:boolean|undefined;state?:'hover'|'press'|'focus'|undefined}){
 return <ListItem className="commit-item" title={title} supporting={author+'　'+when} leadingAlign="Stretch"
  leading={<span className="commit-lane" aria-hidden="true"><span className="commit-node"/></span>} trailing={<Identifier value={id}/>}
  selected={selected} select={select} disabled={disabled} state={state}/>
}
