import type {ReactNode} from 'react'
/** 画面の見出しの帯。タイトル（title）・表示の切替（views、例：Tabs）・右側の操作（actions）の3つの領域を並べる。
 *  各領域の中身は差し替えられ、更新・詳細の開閉・別タブ表示などの操作と並び順は利用側（SCR）が組む。詳細の全幅／分割の切替は詳細の側に置く。
 *  幅が足りないときは折り返し、右側の操作は行の末尾にそろえる。 */
export function PageHeader({title,views,actions}:{title:ReactNode;views?:ReactNode;actions?:ReactNode}){
 return <div className="zone-header tools">{title}{views}{actions!==undefined&&<><span className="grow"/><div className="page-header-actions tools">{actions}</div></>}</div>
}
