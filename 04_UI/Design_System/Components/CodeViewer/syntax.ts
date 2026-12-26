// Code Viewer と Diff Viewer が共有する構文の区分。色は描画面とキー色から生成し（Contracts/series.ts）、ここでは区分だけを決める。
// 原文を一字も失わない（区分を連結すると原文に戻る）。対応しない言語は区分なし（plain）にする。
export type SyntaxKind='plain'|'keyword'|'function'|'type'|'number'|'string'|'comment'
export type Token={kind:SyntaxKind;text:string}
export const languages=['typescript','javascript','json','css','shell','markdown','text'] as const
export type Language=typeof languages[number]
const extensions:Record<string,Language>={ts:'typescript',tsx:'typescript',mts:'typescript',cts:'typescript',js:'javascript',jsx:'javascript',mjs:'javascript',cjs:'javascript',json:'json',css:'css',sh:'shell',bash:'shell',ps1:'shell',md:'markdown',txt:'text'}
/** パスの拡張子から言語を推定する。分からなければ undefined（区分なしで原文を表示する）。 */
export function languageOf(path:string):Language|undefined{
 const m=/\.([\w]+)$/.exec(path.toLowerCase())
 return m?extensions[m[1]!]:undefined
}
const words:Partial<Record<Language,Set<string>>>={
 typescript:new Set('abstract as async await break case catch class const continue declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface keyof let new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined var void while yield'.split(' ')),
 javascript:new Set('async await break case catch class const continue default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while yield'.split(' ')),
 json:new Set(['true','false','null']),
 css:new Set(['important','media','supports','import','layer','container']),
 shell:new Set('if then else elif fi for in do done while case esac function return export local set echo'.split(' '))
}
type Rule=[SyntaxKind,RegExp]
const cLike:Rule[]=[['comment',/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],['string',/"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?/y],['number',/\b(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b/y]]
const rules:Partial<Record<Language,Rule[]>>={
 typescript:cLike,javascript:cLike,
 json:[['string',/"(?:\\[\s\S]|[^"\\\n])*"?/y],['number',/-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y]],
 css:[['comment',/\/\*[\s\S]*?(?:\*\/|$)/y],['string',/"[^"\n]*"?|'[^'\n]*'?/y],['number',/-?\b\d+(?:\.\d+)?(?:px|em|rem|%|s|ms|deg|vh|vw)?\b|#[\da-fA-F]{3,8}\b/y]],
 shell:[['comment',/#[^\n]*/y],['string',/"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?/y],['number',/\b\d+\b/y]]
}
const identifier=/[A-Za-z_$][\w$]*/y
/** 原文を区分の並びにする。複数行のコメント・文字列は行をまたいでも同じ区分を保つ。 */
export function tokenize(code:string,language?:string):Token[]{
 const lang=(languages as readonly string[]).includes(language??'')?language as Language:undefined
 const list=lang?rules[lang]:undefined
 if(!lang||!list)return code?[{kind:'plain',text:code}]:[]
 const keys=words[lang]??new Set<string>(),out:Token[]=[]
 const push=(kind:SyntaxKind,text:string)=>{const last=out[out.length-1];if(last&&last.kind===kind)last.text+=text;else out.push({kind,text})}
 let i=0
 outer:while(i<code.length){
  for(const [kind,re] of list){re.lastIndex=i;const m=re.exec(code);if(m&&m[0]){push(kind,m[0]);i+=m[0].length;continue outer}}
  const m=lang==='css'?/[A-Za-z_-][\w-]*/y:identifier
  m.lastIndex=i
  const word=m.exec(code)?.[0]
  if(word){
   const after=code.slice(i+word.length).match(/^\s*(.)/)?.[1]
   const kind:SyntaxKind=keys.has(word)?'keyword':lang==='css'?(after===':'?'function':'plain'):after==='('?'function':/^[A-Z]/.test(word)&&lang!=='json'?'type':'plain'
   push(kind,word);i+=word.length;continue
  }
  push('plain',code[i]!);i++
 }
 return out
}
/** 区分を行ごとに分ける。改行は区分に含めず、空行は空の配列にする。 */
export function tokenLines(code:string,language?:string):Token[][]{
 const lines:Token[][]=[[]]
 for(const t of tokenize(code,language)){
  const parts=t.text.split('\n')
  parts.forEach((p,j)=>{if(j)lines.push([]);if(p)lines[lines.length-1]!.push({kind:t.kind,text:p})})
 }
 return lines
}
