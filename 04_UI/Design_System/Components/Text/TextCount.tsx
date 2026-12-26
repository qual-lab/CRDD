/** 件数の整形と読み上げ。文字の書式は Text、文字色と行高は表示を所有する親（FilterBar・Container の Panel・Accordion Item）が持つ。 */
export function TextCount({shown,total,selected=false}:{shown:number;total:number;selected?:boolean}){
 return <small data-text="BodySmall" className={selected?'count selection':'count'} aria-live="polite">{shown} / {total} 件{selected?'選択':''}</small>
}
