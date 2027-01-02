import {all,any,attr,bind,choose,type Definition,equals,event,foldCase,not,type Placed,present,solid,str,style,syntaxColors} from '@crdd/design'
import type {CodePiece,CodeViewerMethods as Methods,CodeViewerScope as Scope} from '@ui/Standard/CodeViewer'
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
/** 行の中の、語と一致するところを分け、原文の先頭から数えた番号を付ける。一致したところは、構文の区分をまたいで一つにする。 */
const searched=(lines:readonly CodePiece[][],query:string):CodePiece[][]=>{
 const word=foldCase(query)
 let hit=0
 return lines.map(line=>{
  const whole=line.map(x=>x.text).join(''),text=foldCase(whole),found:number[]=[]
  for(let i=text.indexOf(word);i>=0;i=text.indexOf(word,i+word.length))found.push(i)
  if(!found.length)return line
  const out:CodePiece[]=[]
  // done は、置き終えた文字の数。一致は次の区分まで続くことがあり、区分の先頭より先へ進んでいることがある。
  let from=0,next=0,done=0
  for(const piece of line){
   const to=from+piece.text.length,put=(end:number)=>{if(end>done){out.push({...piece,at:out.length,text:whole.slice(done,end)});done=end}}
   while(next<found.length&&found[next]!<to){
    put(found[next]!);next++
    out.push({at:out.length,text:whole.slice(done,done+word.length),kind:'match',hit:hit++});done+=word.length
   }
   put(to);from=to
  }
  return out
 })
}
/** 本文の列。折り返さないときは、いちばん長い行の幅まで広げる。 */
const column={weight:1,min:choose('wrap',undefined,'Hug')}
/** 一行の中の、見た目が同じ続きの文字。 */
const pieces=(place:{comment?:{id:string};word?:{id:string};found?:Placed})=>({group:[
 {when:equals('piece.kind','plain'),value:bind('piece.text')},
 {part:'Comment',...place.comment,of:'@Text',when:equals('piece.kind','comment'),children:[{value:bind('piece.text')}]},
 ...(place.found?[place.found]:[]),
 {part:'Word',...place.word,of:'@Text',when:not(any(equals('piece.kind','plain'),equals('piece.kind','comment'),equals('piece.kind','match'))),appearance:{Fill:bind('piece.color')},children:[{value:bind('piece.text')}]}
],each:{of:bind('line.pieces'),as:'piece',key:bind('piece.at')}} satisfies Placed)
/** 語と一致したところ。いま見ている一致（at）だけ、枠で示す。 */
const found=(at:string,id?:string):Placed=>({part:'Match',...(id?{id}:{}),of:'@Text',when:equals('piece.kind','match'),props:{role:'Mark'},appearance:{FocusRing:{Style:choose(equals('piece.hit',bind(at)),'Solid'),Fill:style('MatchOutline.Fill'),Width:style('CurrentHit.Width')}},children:[{value:bind('piece.text')}]})
export default {
 kind:'Components',owner:'CodeViewer',
 types:{
  // 一行の中の、見た目が同じ続きの文字。kind は構文の区分か、語との一致（match）。
  CodePiece:{at:'number',text:'text',kind:'text',color:'Color?',hit:'number?'},
  CodeLine:{number:'number',pieces:'CodePiece[]'},
  CodeDirection:[1,-1],
  CodeSearch:{query:'text',code:'text|empty'},
  CodeMatches:{matches:'number',current:'number'}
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
  memoryId:{type:'text?',note:'読んでいた位置を覚える名前。省くと覚えない'},
  query:{type:'text',default:'',note:'強調する語'},
  at:{type:'number',state:true,default:0,resets:['query','code'],note:'いま見ている一致。0 から数える'},
  hit:{type:'number?',note:'一行だけのときの、いま見ている一致。0 から数える'},
  shown:{type:'boolean',get:({code}:Scope)=>!!code},
  lines:{type:'CodeLine[]',get:({code,language,path,highlight,start,styles,query}:Scope)=>{
   const list=piecesOf((code??'').replace(/\r\n?/g,'\n'),language??(path&&languageOf(path)),highlight,colorsOf(styles.Syntax.Fill,!styles.Background.Fill||styles.Background.Fill==='None'?styles.Ground.Fill:styles.Background.Fill))
   return (query.trim()?searched(list,query.trim()):list).map((pieces,i)=>({number:start+i,pieces}))
  }},
  matches:{type:'number',get:({lines,query}:Scope)=>query.trim()?lines.reduce((n,x)=>n+x.pieces.filter(p=>p.hit!==undefined).length,0):0},
  summary:{type:'CodeMatches',get:({matches,at}:Scope)=>({matches,current:matches?at+1:0})},
  asked:{type:'CodeSearch',get:({query,code}:Scope)=>({query,code})}
 },
 events:{
  onStatusChange:{optional:true,args:['CodeMatches'],note:'外部の検索欄が使う、一致の数と現在の位置。current は 1 から数え、一致なしは 0'}
 },
 methods:{
  find:{public:true,args:['CodeDirection'],note:'検索の一致の前後へ移る',run:({matches,at,setAt,look}:Methods,direction:1|-1)=>{
   if(!matches)return
   const next=(at+direction+matches)%matches
   setAt(next);look(next)
  }},
  // 見えていない一致だけを、表示領域の上から三分の一へ送る。
  look:{args:['number'],run:({lines,children}:Methods,i:number)=>{
   const line=lines.find(x=>x.pieces.some(p=>p.hit===i)),piece=line?.pieces.find(p=>p.hit===i),area=children.Container
   if(!line||!piece||!area)return
   const hit=children.Match(line.number,piece.at),[,top=0,,height=0]=area.measure(),[,y=0,,h=0]=hit?.measure()??[]
   if(hit&&(y<top||y+h>top+height))hit.reveal(1/3)
  }},
  show:{public:true,note:'一行だけのときの、いま見ている一致を、見える所へ送る。縦は、表示領域の上から三分の一に置く',run:({lines,hit,children}:Methods)=>{
   const line=lines[0],at=line?.pieces.find(p=>p.hit===hit&&p.kind==='match')?.at,match=line&&at!==undefined?children.SingleMatch(line.number,at):undefined
   match?.reveal(1/3);match?.reveal()
  }},
  arrive:({matches,look}:Methods)=>{if(matches)look(0)},
  tell:({summary,onStatusChange}:Methods)=>onStatusChange?.(summary)
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","FontFamily","Base.Typography.Mono.FontFamily"),
   attr("Text","FontSize","Base.Typography.Code.FontSize"),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Background","Fill",solid("Base.Structural.Surface.Color")),
   attr("Lines","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Line","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("LineNumber","Fill",solid("Base.Structural.Secondary.Color")),
   attr("LineNumber","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Comment","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Match","Fill","Value.Theme",{role:"Surface"}),
   attr("MatchOutline","Fill",solid("Base.Accent.Default.Color"),{role:"Ring"}),
   attr("CurrentHit","Width","Value.2px",{role:"Ring"}),
   // 構文の色を作る元の色。ハイライトを使わないときは効かない。
   attr("Syntax","Fill",solid("Base.Syntax.Primary.Color")),
   // 背景を塗らないときに、構文の色の対比を決める、置いた場所の面の色。
   attr("Ground","Fill",solid("Base.Structural.Surface.Color"),{role:"Surface"})
  ]},
  Line:{extends:[{from:'Frame.Base',reason:'部品の枠に共通の属性'},{from:'Primary',parts:['Match','MatchOutline','CurrentHit'],reason:'一致の見せ方は Primary と同じ'}],tokens:[
   attr("Line","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("Comment","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Syntax","Fill",solid("Base.Syntax.Primary.Color")),
   attr("Ground","Fill",solid("Base.Structural.Surface.Color"),{role:"Surface"})
  ]}
 },
 // 行番号と本文を一つの格子に並べ、折り返した行でも番号を行の先頭にそろえる。番号は選択・コピーに含めない。
 // 折り返さないときの本文は、いちばん長い行の幅まで広げ、枠の中を横へ送る。
 // 一行だけのときは、枠を作らず、文字だけを置く。
 composition:{group:[
  {part:'Line',id:'Single',of:'@Text',root:true,when:equals('variant','Line'),props:{lines:choose('wrap','SourceWrapped','Source')},children:[{group:[pieces({comment:{id:'SingleComment'},word:{id:'SingleWord'},found:found('hit','SingleMatch')})],each:{of:bind('lines'),as:'line',key:bind('line.number')}}]},
  {part:'Container',of:'@Region',root:true,when:not(equals('variant','Line')),appearance:{Scroll:'Both'},
   props:{role:choose('shown','Region','None'),label:choose('shown',bind('label')),tabStop:bind('shown'),memory:choose(all('shown',present('memoryId')),bind('memoryId'))},children:[
   {part:'Reporter',of:'@Region',when:all('shown',present('query')),props:{decorative:true,watch:bind('summary'),onSettled:event('tell')},appearance:{Position:'Absolute'}},
   {part:'Seeker',of:'@Region',when:all('shown',present('query')),props:{decorative:true,watch:bind('asked'),onSettled:event('arrive')},appearance:{Position:'Absolute'}},
   {part:'State',of:'StateView.Primary',when:not('shown'),omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],
    props:{kind:choose(equals('code',null),'Failure','Empty'),message:choose(equals('code',null),str('Standard.CodeViewer.Failure'),str('Standard.CodeViewer.Empty'))}},
   {part:'Lines',of:'@Region',when:bind('shown'),appearance:{Tracks:choose('lineNumbers',['Hug',column],[column]),WidthMode:choose('wrap','Fill','Hug'),MinWidth:{value:100,unit:'%'}},children:[
    {group:[
     {part:'LineNumber',of:'@Text',when:bind('lineNumbers'),props:{decorative:true,selectable:false},appearance:{TextAlign:'End',Numeric:'Tabular'},children:[{value:bind('line.number')}]},
     {part:'Line',of:'@Text',props:{lines:choose('wrap','SourceWrapped','Source')},children:[pieces({found:found('at')})]}
    ],each:{of:bind('lines'),as:'line',key:bind('line.number')}}
   ]}
  ]}
 ]}
} satisfies Definition
