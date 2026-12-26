/** 列の文字の揃え。null は既定（始端）。 */
export type TableAlign='left'|'center'|'right'|null
/** 静的な表（Markdown の表を含む）の見出し・行・セルを持つ。並べ替え・選択・編集は持たない。行が0件のときは見出しを残し、本文の位置に利用側が渡す State View を置く。
 *  見出しにもセルと同じく書式付きの内容（ReactNode）を渡せる。align は列ごとの文字の揃え（Markdown の表の列揃え）。 */
export function Table({label,headers,rows,empty,align}:{label:string;headers:readonly React.ReactNode[];rows:{id:string;cells:React.ReactNode[]}[];empty?:React.ReactNode;align?:readonly TableAlign[]|undefined}){
 const side=(i:number)=>{const a=align?.[i];return a?{textAlign:a}:undefined}
 return <div className="data-table" role="region" aria-label={label} tabIndex={0}><table><thead><tr>{headers.map((h,i)=><th scope="col" key={i} style={side(i)}>{h}</th>)}</tr></thead>
 <tbody>{rows.length||empty===undefined?rows.map(r=><tr key={r.id}>{r.cells.map((c,i)=><td key={i} style={side(i)}>{c}</td>)}</tr>):<tr><td colSpan={headers.length} className="data-table-empty">{empty}</td></tr>}</tbody></table></div>
}
