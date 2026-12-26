import {useRef,type CSSProperties,type ReactNode,type RefObject} from 'react'
import {useSyntaxColors} from '../../Contracts/useSeries.ts'
import {tokenLines,type Token} from './syntax.ts'
import './code_lines.css'
// Code Viewer と Diff Viewer の内部描画（公開の部品ではない）。等幅の行、行番号、構文の区分、折返しを同じ規則で描く。
// 行番号は ::before で描き、選択・コピーに含めない。折返しの継続行には番号を出さない（番号は行の先頭にだけ置く）。
// 寸法・色の Token は利用する Viewer が自身の定義で持つ。ここでは構造だけを決める。
export {languageOf,tokenLines,type Token,type SyntaxKind} from './syntax.ts'
/** 一行の本文。構文色を使わないときは区分を付けずに原文だけを置く。空行も行の高さを保つ。 */
export function CodeText({tokens,highlight,className,data}:{tokens:readonly Token[];highlight:boolean;className?:string|undefined;data?:Record<string,string|undefined>|undefined}){
 return <span className={'code-text'+(className?' '+className:'')} {...data}>{highlight?tokens.map((t,i)=>t.kind==='plain'?t.text:<span key={i} data-syntax={t.kind}>{t.text}</span>):tokens.map(t=>t.text).join('')}</span>
}
/** 行番号。番号のない行（左右比較の空き）は空のまま置く。 */
export function LineNumber({n,data}:{n:number|null|undefined;data?:Record<string,string|undefined>|undefined}){
 return <span className="code-number" data-n={n??undefined} aria-hidden="true" {...data}/>
}
/** 等幅の行の格子。columns は列の並び（行番号と本文の組の数）、wrap は折返し。 */
export function CodeGrid({columns,wrap,numbers,children,className,style}:{columns:'single'|'unified'|'split';wrap:boolean;numbers:boolean;children:ReactNode;className?:string|undefined;style?:CSSProperties|undefined}){
 return <div className={'code-grid'+(className?' '+className:'')} data-columns={columns} data-wrap={wrap} data-numbers={numbers} style={style}>{children}</div>
}
/** 構文色。置かれたテーマのキー色と描画面から生成した色を CSS 変数で返す。使わないときは空。 */
export function useSyntax(enabled:boolean):[RefObject<HTMLDivElement|null>,CSSProperties]{
 const ref=useRef<HTMLDivElement>(null)
 const colors=useSyntaxColors(ref)
 return [ref,(enabled?colors:{}) as CSSProperties]
}
/** 原文を行の区分にする。 */
export function linesOf(code:string,language?:string){return tokenLines(code,language)}
