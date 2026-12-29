import {any,attr,bind,choose,type Definition,equals,not,type Placed,solid,str,style,syntaxColors} from '@crdd/design'
import type {CodePiece,CodeViewerScope as Scope} from '@ui/Standard/CodeViewer'
// Primary は一つの原文を行番号付きで示す。Line は一行の原文だけを、行番号も枠もなしで示す（差分の行など、並べ方を利用側が決めるとき）。
// 行の高さは置く文脈が決める（Code Viewer は持たず、置かれた場所の行高を受け継ぐ）。
// 構文の区分。色は描画面と元の色から作り、ここでは区分だけを決める。
// 原文を一字も失わない（区分を連結すると原文に戻る）。対応しない言語は区分なし（plain）にする。
type SyntaxKind='plain'|'keyword'|'function'|'type'|'number'|'string'|'comment'
type Token={kind:SyntaxKind;text:string}
const languages=['typescript','javascript','json','css','shell','markdown','text'] as const
type Language=typeof languages[number]
const extensions:Record<string,Language>={ts:'typescript',tsx:'typescript',mts:'typescript',cts:'typescript',js:'javascript',jsx:'javascript',mjs:'javascript',cjs:'javascript',json:'json',css:'css',sh:'shell',bash:'shell',ps1:'shell',md:'markdown',txt:'text'}
/** パスの拡張子から言語を推定する。分からなければ undefined（区分なしで原文を表示する）。 */
function languageOf(path:string):string|undefined{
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
const identifier=/[A-Za-z_$][\w$]*/y,next=/\s*(.)/y
/** 原文を区分の並びにする。複数行のコメント・文字列は行をまたいでも同じ区分を保つ。 */
function tokenize(code:string,language?:string):Token[]{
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
   next.lastIndex=i+word.length
   const after=next.exec(code)?.[1]
   const kind:SyntaxKind=keys.has(word)?'keyword':lang==='css'?(after===':'?'function':'plain'):after==='('?'function':/^[A-Z]/.test(word)&&lang!=='json'?'type':'plain'
   push(kind,word);i+=word.length;continue
  }
  push('plain',code[i]!);i++
 }
 return out
}
/** 区分を行ごとに分ける。改行は区分に含めず、空行は空の配列にする。 */
function tokenLines(code:string,language?:string):Token[][]{
 const lines:Token[][]=[[]]
 for(const t of tokenize(code,language)){
  const parts=t.text.split('\n')
  parts.forEach((p,j)=>{if(j)lines.push([]);if(p)lines[lines.length-1]!.push({kind:t.kind,text:p})})
 }
 return lines
}
/** 元の色と描画面から作る、構文の色。元の色が塗りなしのときは、区分を文字の色のまま示す。 */
const colorsOf=(key:string|undefined,surface:string|undefined):Partial<Record<string,CodePiece['color']>>=>!key||!surface||key==='None'||surface==='None'?{}:syntaxColors(key,surface)
/** 原文を、行ごとの、見た目の違う文字の並びにする。構文の色を使わないときは、区分を付けずに原文だけを置く。 */
const piecesOf=(code:string,language:string|undefined,highlight:boolean,colors:ReturnType<typeof colorsOf>):CodePiece[][]=>highlight
 ?tokenLines(code,language).map(line=>line.map(({kind,text},at)=>({at,text,kind,color:colors[kind]})))
 :code.split('\n').map(text=>text?[{at:0,text,kind:'plain'}]:[])
/** 本文の列。折り返さないときは、いちばん長い行の幅まで広げる。 */
const column={weight:1,min:choose('wrap',undefined,'Hug')}
/** 一行の中の、見た目が同じ続きの文字。 */
const pieces=(place:{comment?:{id:string};word?:{id:string}})=>({group:[
 {when:equals('piece.kind','plain'),value:bind('piece.text')},
 {part:'Comment',...place.comment,of:'@Text',when:equals('piece.kind','comment'),children:[{value:bind('piece.text')}]},
 {part:'Word',...place.word,of:'@Text',when:not(any(equals('piece.kind','plain'),equals('piece.kind','comment'))),appearance:{Fill:bind('piece.color')},children:[{value:bind('piece.text')}]}
],each:{of:bind('line.pieces'),as:'piece',key:bind('piece.at')}} satisfies Placed)
export default {
 kind:'Components',owner:'CodeViewer',
 types:{
  // 一行の中の、見た目が同じ続きの文字。kind は構文の区分。
  CodePiece:{at:'number',text:'text',kind:'text',color:'Color?'},
  CodeLine:{number:'number',pieces:'CodePiece[]'}
 },
 properties:{
  code:{type:'text|empty',note:'原文。null は取得不能、空文字は空のファイル'},
  language:{type:'text?',note:'構文の色の言語。対応しない言語は、区分なしで原文を表示する。省くと、path の拡張子から決める'},
  path:{type:'text?',note:'原文のファイルのパス'},
  wrap:{type:'boolean',default:false},
  lineNumbers:{type:'boolean',default:true,note:'折返しの継続行には番号を出さない'},
  highlight:{type:'boolean',default:true},
  start:{type:'number',default:1},
  label:{type:'text',default:str('Standard.CodeViewer.Label')},
  shown:{type:'boolean',get:({code}:Scope)=>!!code},
  lines:{type:'CodeLine[]',get:({code,language,path,highlight,start,styles}:Scope)=>piecesOf((code??'').replace(/\r\n?/g,'\n'),language??(path&&languageOf(path)),highlight,colorsOf(styles.Syntax.Fill,!styles.Background.Fill||styles.Background.Fill==='None'?styles.Ground.Fill:styles.Background.Fill)).map((pieces,i)=>({number:start+i,pieces}))}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","FontFamily","Base.Typography.Mono.FontFamily"),
   attr("Text","FontSize","Base.Typography.Code.FontSize"),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Background","Fill",solid("Base.Structural.Surface.Color")),
   attr("Lines","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Line","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("LineNumber","Fill",solid("Base.Structural.Muted.Color")),
   attr("LineNumber","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Comment","Fill",solid("Base.Structural.Muted.Color")),
   // 構文の色を作る元の色。ハイライトを使わないときは効かない。
   attr("Syntax","Fill",solid("Base.Syntax.Primary.Color")),
   // 背景を塗らないときに、構文の色の対比を決める、置いた場所の面の色。
   attr("Ground","Fill",solid("Base.Structural.Surface.Color"),{role:"Surface"})
  ]},
  Line:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Line","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("Comment","Fill",solid("Base.Structural.Muted.Color")),
   attr("Syntax","Fill",solid("Base.Syntax.Primary.Color")),
   attr("Ground","Fill",solid("Base.Structural.Surface.Color"),{role:"Surface"})
  ]}
 },
 // 行番号と本文を一つの格子に並べ、折り返した行でも番号を行の先頭にそろえる。番号は選択・コピーに含めない。
 // 折り返さないときの本文は、いちばん長い行の幅まで広げ、枠の中を横へ送る。
 // 一行だけのときは、枠を作らず、文字だけを置く。
 composition:{group:[
  {part:'Line',id:'Single',of:'@Text',root:true,when:equals('variant','Line'),props:{lines:choose('wrap','SourceWrapped','Source')},children:[{group:[pieces({comment:{id:'SingleComment'},word:{id:'SingleWord'}})],each:{of:bind('lines'),as:'line',key:bind('line.number')}}]},
  {part:'Container',of:'@Region',root:true,when:not(equals('variant','Line')),appearance:{Scroll:'Both'},
   props:{role:choose('shown','Region','None'),label:choose('shown',bind('label')),tabStop:bind('shown')},children:[
   {part:'State',of:'StateView.Primary',when:not('shown'),omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],
    props:{kind:choose(equals('code',null),'Failure','Empty'),message:choose(equals('code',null),str('Standard.CodeViewer.Failure'),str('Standard.CodeViewer.Empty'))}},
   {part:'Lines',of:'@Region',when:bind('shown'),appearance:{Tracks:choose('lineNumbers',['Hug',column],[column]),WidthMode:choose('wrap','Fill','Hug'),MinWidth:{value:100,unit:'%'}},children:[
    {group:[
     {part:'LineNumber',of:'@Text',when:bind('lineNumbers'),props:{decorative:true,selectable:false},appearance:{TextAlign:'End',Numeric:'Tabular'},children:[{value:bind('line.number')}]},
     {part:'Line',of:'@Text',props:{lines:choose('wrap','SourceWrapped','Source')},children:[pieces({})]}
    ],each:{of:bind('lines'),as:'line',key:bind('line.number')}}
   ]}
  ]}
 ]}
} satisfies Definition
