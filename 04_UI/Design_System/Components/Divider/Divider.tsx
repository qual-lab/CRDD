import './divider.css'
/** 隣り合う情報や操作のまとまりを区切る装飾の線。Horizontal は水平、Vertical は垂直。
 *  長さは Fill（親の幅・高さいっぱい）か Fixed（length の値）。前後の間隔は親の gap が持つ。操作用の境界は Splitter。 */
export function Divider({variant='Horizontal',length='Fill',size}:{variant?:'Horizontal'|'Vertical';length?:'Fill'|'Fixed';size?:string}){
 return <span className="rule" aria-hidden data-orientation={variant} data-length={length} style={length==='Fixed'&&size?(variant==='Vertical'?{blockSize:size}:{inlineSize:size}):undefined}/>
}
