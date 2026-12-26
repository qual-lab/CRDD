import {TextField} from '../../Components/TextField/TextField.tsx'
import {TextCount} from '../../Components/Text/TextCount.tsx'
import {Button} from '../../Components/Button/Button.tsx'
import {Divider} from '../../Components/Divider/Divider.tsx'
/** 絞り込みの帯。検索欄・追加の条件（children）・まとめて戻す操作・件数を並べ、actions を渡すと区切りの後に一覧への操作群を置く。幅が足りないときは折り返す。
 *  検索語の消去は検索欄（TextField の Search）自身の消去（×）が持ち、ここに別の「解除」を置かない。
 *  reset を渡すと、検索語と他の条件をまとめて戻す「フィルター解除」（Secondary の Button）を示す。条件の意味・適用・戻し方は利用側が決め、条件がないときは渡さない。 */
export function FilterBar({query,set,shown,total,label,reset,actions,children}:{query:string;set:(value:string)=>void;shown:number;total:number;label:string;reset?:(()=>void)|undefined;actions?:React.ReactNode;children?:React.ReactNode}){
 return <div className="tools filters"><TextField variant="Search" label={label} value={query} set={set}/>{children}
 {reset&&<Button onClick={reset}>フィルター解除</Button>}<TextCount shown={shown} total={total}/>
 {actions!==undefined&&<><Divider variant="Vertical" length="Fixed" size="1lh"/>{actions}</>}</div>
}
