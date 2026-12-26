import {StateView} from '../StateView/StateView.tsx'
import './code_viewer.css'
import {CodeGrid,CodeText,LineNumber,linesOf,useSyntax} from './CodeLines.tsx'
/** 表示領域の高さ。Content は内容に追従し、Fill は置かれた領域いっぱい、数値はその高さ（px）で中をスクロールする。 */
export type CodeHeight='Content'|'Fill'|number
/** 原文・コードを読み取り専用で表示する。折返し・行番号・構文色・高さは利用側が入力で決め、切替のボタンは持たない（操作帯は外部）。
 *  行番号は既定で表示し、折返しの継続行には番号を出さない。コピー・選択に番号と装飾を混ぜない。
 *  code が null は取得不能、空文字は空のファイル。対応しない言語（language）は区分なしで原文を表示する。 */
export function CodeViewer({code,language,wrap=false,lineNumbers=true,highlight=true,height='Content',start=1,label='コード'}:{code:string|null;language?:string|undefined;wrap?:boolean;lineNumbers?:boolean;highlight?:boolean;height?:CodeHeight;start?:number;label?:string}){
 const [ref,colors]=useSyntax(highlight)
 const size=height==='Fill'?{height:'100%'}:typeof height==='number'?{height}:{}
 if(code===null)return <div className="code-view" data-height={typeof height==='number'?'Fixed':height} style={size}><StateView kind="Failure" message="内容を取得できません。"/></div>
 if(code==='')return <div className="code-view" data-height={typeof height==='number'?'Fixed':height} style={size}><StateView kind="Empty" message="内容がありません（空のファイル）。"/></div>
 const lines=linesOf(code.replace(/\r\n?/g,'\n'),language)
 return <div className="code-view" ref={ref} data-height={typeof height==='number'?'Fixed':height} style={{...size,...colors}} tabIndex={0} role="region" aria-label={label}>
  <CodeGrid columns="single" wrap={wrap} numbers={lineNumbers}>
   {lines.map((tokens,i)=><div className="code-row" key={i}>{lineNumbers&&<LineNumber n={start+i}/>}<CodeText tokens={tokens} highlight={highlight}/></div>)}
  </CodeGrid>
 </div>
}
