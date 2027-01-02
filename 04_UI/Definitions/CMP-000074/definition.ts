import {all,any,attr,bind,choose,concat,type Definition,equals,event,nodes,not,present,repeat,solid,str,style} from '@crdd/design'
import type {MarkdownDocument,MarkdownNode,MarkdownViewerMethods as Methods,MarkdownViewerScope as Scope,MarkdownViewerSummary,Reference,TocEntry} from '@ui/Standard/MarkdownViewer'
// 文字の大きさ・太さは Text の書式（見出しは Heading、本文は Body Large、行内のコードは Mono Medium）。ここは文書の余白・行の高さ・区切りと強調の色だけを持つ。
// Markdown の文字列を、文書の要素の木（MarkdownNode）に変える。HTML は実行しない。明示アンカー（<a id="…"></a>・<a name="…"></a>）だけを解釈し、それ以外の HTML は原文の文字として残す。
// 対応範囲：見出し（# 〜 ######）、段落、強調・斜体・行内コード・リンク・画像・改行、引用、箇条書き（入れ子）、番号付き、表（列揃え・\| のエスケープ）、フェンスのコード（言語・mermaid）、水平線。
type Inline=
 |{type:'text';value:string}
 |{type:'code';value:string}
 |{type:'strong';children:Inline[]}
 |{type:'emphasis';children:Inline[]}
 |{type:'link';href:string;children:Inline[]}
 |{type:'image';src:string;alt:string}
 |{type:'break'}
 |{type:'html';value:string}
type Align='left'|'center'|'right'|'default'
type Block=
 |{type:'heading';level:1|2|3|4|5|6;id:string;children:Inline[];text:string}
 |{type:'paragraph';children:Inline[]}
 |{type:'code';language:string;value:string}
 |{type:'mermaid';value:string}
 |{type:'quote';children:Block[]}
 |{type:'list';ordered:boolean;start:number;items:Block[][]}
 |{type:'table';align:Align[];head:Inline[][];rows:Inline[][][]}
 |{type:'rule'}
 |{type:'anchor';id:string}
 |{type:'html';value:string}
/** 見出しの文字から位置の名前（アンカー）を作る。小文字にし、文字・数字・-・_ 以外を除き、空白を - にする（日本語は残す）。 */
function slug(source:string){
 return source.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-')
}
/** 原文の文字列（書式記号を除いた読み上げの文字）。 */
function plain(nodes:readonly Inline[]):string{
 return nodes.map(n=>n.type==='text'||n.type==='code'||n.type==='html'?n.value:n.type==='image'?n.alt:n.type==='break'?' ':plain(n.children)).join('')
}
const anchorTag=/^<a\s+(?:id|name)\s*=\s*"([^"]+)"\s*>\s*<\/a>$/i
/** 行内の書式を解析する。 */
function inline(source:string):Inline[]{
 const out:Inline[]=[]
 const text=(v:string)=>{const last=out[out.length-1];if(last?.type==='text')last.value+=v;else if(v)out.push({type:'text',value:v})}
 let i=0
 while(i<source.length){
  const rest=source.slice(i),c=source[i]!
  if(c==='\\'&&i+1<source.length&&/[\\`*_{}[\]()#+\-.!|<>~]/.test(source[i+1]!)){text(source[i+1]!);i+=2;continue}
  if(c==='\\'&&i+1===source.length){out.push({type:'break'});i++;continue}
  if(c==='`'){const m=/^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest);if(m){out.push({type:'code',value:m[2]!.replace(/^ (.*) $/,'$1')});i+=m[0].length;continue}}
  if(c==='!'){const m=/^!\[([^\]]*)\]\(\s*([^\s)]*)(?:\s+"[^"]*")?\s*\)/.exec(rest);if(m){out.push({type:'image',alt:m[1]!,src:m[2]!});i+=m[0].length;continue}}
  if(c==='['){const m=/^\[((?:\\.|[^\]\\])*)\]\(\s*([^\s)]*)(?:\s+"[^"]*")?\s*\)/.exec(rest);if(m){out.push({type:'link',href:m[2]!,children:inline(m[1]!)});i+=m[0].length;continue}}
  if(c==='<'){
   const auto=/^<((?:https?|mailto):[^\s>]+)>/.exec(rest);if(auto){out.push({type:'link',href:auto[1]!,children:[{type:'text',value:auto[1]!}]});i+=auto[0].length;continue}
   const tag=/^<\/?[A-Za-z][\w-]*(?:\s[^<>]*)?\/?>/.exec(rest);if(tag){out.push({type:'html',value:tag[0]});i+=tag[0].length;continue}
  }
  if(c==='*'||c==='_'){
   const strong=new RegExp('^\\'+c+'\\'+c+'(?=\\S)([\\s\\S]*?\\S)\\'+c+'\\'+c).exec(rest)
   if(strong){out.push({type:'strong',children:inline(strong[1]!)});i+=strong[0].length;continue}
   const before=source[i-1]??' '
   if(c==='*'||!/[\p{L}\p{N}]/u.test(before)){const em=new RegExp('^\\'+c+'(?=\\S)([\\s\\S]*?\\S)\\'+c+(c==='_'?'(?![\\p{L}\\p{N}])':''),'u').exec(rest);if(em){out.push({type:'emphasis',children:inline(em[1]!)});i+=em[0].length;continue}}
  }
  if(c==='\n'){
   // 行末の二つ以上の空白は改行、それ以外は空白一つ。
   const last=out[out.length-1]
   if(last?.type==='text'&&/ {2,}$/.test(last.value)){last.value=last.value.replace(/ +$/,'');out.push({type:'break'})}else text(' ')
   i++;continue
  }
  text(c);i++
 }
 return out
}
const fence=/^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/
const heading=/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/
const bullet=/^( {0,3})([-*+]|\d{1,9}[.)])[ \t]+(.*)$/
const ruleLine=/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/
const cells=(line:string)=>{
 const body=line.trim().replace(/^\|/,'').replace(/(?<!\\)\|$/,'')
 return body.split(/(?<!\\)\|/).map(c=>c.trim().replaceAll('\\|','|'))
}
const separator=/^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/
function blocks(lines:string[],ids:Map<string,number>,toc:TocEntry[],anchors:string[]):Block[]{
 const out:Block[]=[]
 let i=0
 const blank=(l:string|undefined)=>l===undefined||!l.trim()
 while(i<lines.length){
  const line=lines[i]!
  if(blank(line)){i++;continue}
  const f=fence.exec(line)
  if(f){
   const mark=f[1]!,language=f[2]!.toLowerCase(),body:string[]=[]
   i++
   while(i<lines.length&&!new RegExp('^ {0,3}'+mark[0]!.replace('`','\\`')+'{'+mark.length+',}\\s*$').test(lines[i]!)){body.push(lines[i]!);i++}
   i++
   out.push(language==='mermaid'?{type:'mermaid',value:body.join('\n')}:{type:'code',language,value:body.join('\n')})
   continue
  }
  const h=heading.exec(line)
  if(h){
   const children=inline(h[2]??''),text=plain(children),level=h[1]!.length as 1|2|3|4|5|6
   const base=slug(text)||'section',seen=ids.get(base)
   const id=seen===undefined?base:base+'-'+seen
   ids.set(base,(seen??0)+1);if(seen!==undefined)ids.set(id,1)
   out.push({type:'heading',level,id,children,text});toc.push({id,level,text})
   i++;continue
  }
  if(ruleLine.test(line)){out.push({type:'rule'});i++;continue}
  const a=anchorTag.exec(line.trim())
  if(a){out.push({type:'anchor',id:a[1]!});anchors.push(a[1]!);i++;continue}
  if(/^ {0,3}>/.test(line)){
   const body:string[]=[]
   while(i<lines.length&&!blank(lines[i])&&(/^ {0,3}>/.test(lines[i]!)||body.length&&!fence.exec(lines[i]!)&&!heading.test(lines[i]!))){body.push(lines[i]!.replace(/^ {0,3}> ?/,''));i++}
   out.push({type:'quote',children:blocks(body,ids,toc,anchors)});continue
  }
  const b=bullet.exec(line)
  if(b){
   const ordered=/\d/.test(b[2]!),items:Block[][]=[],start=ordered?parseInt(b[2]!,10):1
   while(i<lines.length){
    const m=bullet.exec(lines[i]!)
    if(!m||/\d/.test(m[2]!)!==ordered)break
    const indent=m[1]!.length+m[2]!.length+1,body=[m[3]!]
    i++
    while(i<lines.length){
     const l=lines[i]!
     if(blank(l)){if(lines[i+1]!==undefined&&/^\s+/.test(lines[i+1]!)&&lines[i+1]!.search(/\S/)>=indent){body.push('');i++;continue}break}
     const lead=l.search(/\S/)
     if(lead>=Math.min(indent,2)&&!(bullet.test(l)&&lead<indent&&lead<2)){body.push(l.slice(Math.min(lead,indent)));i++;continue}
     if(!bullet.test(l)&&!heading.test(l)&&!fence.test(l)){body.push(l);i++;continue}
     break
    }
    items.push(blocks(body,ids,toc,anchors))
    while(i<lines.length&&blank(lines[i])&&lines[i+1]!==undefined&&bullet.test(lines[i+1]!))i++
   }
   out.push({type:'list',ordered,start,items});continue
  }
  if(line.includes('|')&&lines[i+1]!==undefined&&separator.test(lines[i+1]!)&&lines[i+1]!.includes('-')){
   const head=cells(line),align=cells(lines[i+1]!).map(c=>(c.startsWith(':')&&c.endsWith(':')?'center':c.endsWith(':')?'right':c.startsWith(':')?'left':'default') as Align)
   i+=2
   const rows:Inline[][][]=[]
   while(i<lines.length&&!blank(lines[i])&&lines[i]!.includes('|')){const r=cells(lines[i]!);rows.push(head.map((_,k)=>inline(r[k]??'')));i++}
   out.push({type:'table',align:head.map((_,k)=>align[k]??'default'),head:head.map(c=>inline(c)),rows});continue
  }
  if(/^ {0,3}<(?!a\s)[A-Za-z!/]/.test(line)){
   const body:string[]=[]
   while(i<lines.length&&!blank(lines[i])){body.push(lines[i]!);i++}
   out.push({type:'html',value:body.join('\n')});continue
  }
  const body:string[]=[]
  while(i<lines.length&&!blank(lines[i])&&!fence.test(lines[i]!)&&!heading.test(lines[i]!)&&!ruleLine.test(lines[i]!)&&!/^ {0,3}>/.test(lines[i]!)&&!(body.length&&bullet.test(lines[i]!))){body.push(lines[i]!);i++}
  out.push({type:'paragraph',children:inline(body.join('\n'))})
 }
 return out
}
/** 文字列を構造にする。目次（見出しの位置の名前・段・文字）と明示アンカーの一覧を返す。重複した見出しは -1・-2 を付けて区別する。 */
export function parseMarkdown(source:string):MarkdownDocument{
 const toc:TocEntry[]=[],anchors:string[]=[]
 const lines=source.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')
 return {nodes:laid(blocks(lines,new Map(),toc,anchors)),toc,anchors}
}
/** 参照先の分類。# だけは文書内、作業領域の外（絶対パス・URL・..で上を超える）は範囲外、それ以外は文書のある位置からの相対パスを解決する。 */
export function resolveReference(href:string,from:string):Reference{
 if(href.startsWith('#'))return {kind:'anchor',id:decodeURIComponent(href.slice(1))}
 if(/^[a-z][\w+.-]*:/i.test(href))return /^https?:|^mailto:/i.test(href)?{kind:'external',href}:{kind:'outside',href}
 if(href.startsWith('/'))return {kind:'outside',href}
 const [path,anchor]=href.split('#') as [string,string|undefined]
 const base=from.split('/').slice(0,-1),parts=[...base]
 for(const p of path.split('/')){
  if(!p||p==='.')continue
  if(p==='..'){if(!parts.length)return {kind:'outside',href};parts.pop();continue}
  parts.push(decodeURIComponent(p))
 }
 return {kind:'file',path:parts.join('/'),anchor:anchor?decodeURIComponent(anchor):undefined}
}
/** 図の簡易の読み取り。graph・flowchart の「a --> b --> c」の連なりだけを読む。それ以外は undefined。 */
function flowOf(source:string){
 const lines=source.split('\n').map(l=>l.trim()).filter(Boolean)
 const head=/^(?:graph|flowchart)(?:\s+(LR|RL|TB|TD|BT))?\s*;?$/i.exec(lines[0]??'')
 const name=(t:string)=>(/^[\w-]+\s*[[({]+"?([^\])}"]*)"?[\])}]+$/.exec(t.trim())?.[1]??t).trim()
 const chains=head?lines.slice(1).map(l=>l.replace(/;$/,'').split(/\s*-->\s*/)):[]
 if(!head||!chains.length||!chains.every(c=>c.length>1&&c.every(x=>x.trim())))return
 return {vertical:/^(TB|TD|BT)$/i.test(head[1]??''),flows:chains.map((c,id)=>({id,steps:c.map((n,at)=>({id:at,first:at===0,name:name(n)}))}))}
}
const blank:Omit<MarkdownNode,'key'|'type'>={text:'',children:[],id:'',level:0,first:1,href:'',external:false,source:'',language:'',names:[],align:[],headers:[],rows:[],vertical:false,flows:[],hit:-1}
/** 解析した構造を、置き方が一つに決まる要素の木にする。key は文書の中で重ならない。 */
function laid(list:readonly (Block|Inline)[],at='',inText=false):MarkdownNode[]{
 return list.map((n,i):MarkdownNode=>{
  const key=at+i,make=(type:MarkdownNode['type'],more:Partial<MarkdownNode>={}):MarkdownNode=>({...blank,key,type,...more}),within=(x:readonly Inline[],to='')=>laid(x,key+to+'.',true)
  switch(n.type){
  case 'text':return make('Text',{text:n.value})
  case 'html':return make(inText?'Html':'HtmlBlock',{text:n.value})
  case 'code':return 'language' in n?make('CodeBlock',{text:n.value,language:n.language}):make('Code',{children:laid([{type:'text',value:n.value}],key+'.',true)})
  case 'strong':return make('Strong',{children:within(n.children)})
  case 'emphasis':return make('Emphasis',{children:within(n.children)})
  case 'break':return make('Break')
  case 'image':return make('Image',{source:n.src,text:n.alt})
  case 'link':return make('Link',{href:n.href,external:resolveReference(n.href,'').kind==='external',children:within(n.children)})
  case 'heading':return make('Heading',{level:n.level,id:n.id,children:within(n.children)})
  case 'paragraph':return make('Paragraph',{children:within(n.children)})
  case 'mermaid':{const flow=flowOf(n.value);return flow?make('Flow',flow):make('Unsupported',{text:n.value})}
  case 'quote':return make('Quote',{children:laid(n.children,key+'.')})
  // 項目の最初の段落は、行頭の印と同じ行に続ける。
  case 'list':return make(n.ordered?'Numbers':'Bullets',{first:n.start,children:n.items.map((item,j)=>{
   const own=key+'.'+j
   return {...blank,key:own,type:'Item',children:item.flatMap((c,k)=>k===0&&c.type==='paragraph'?laid(c.children,own+'.0.',true):laid([c],own+'.'+k+'.'))}
  })})
  case 'table':{
   const cell=(c:readonly Inline[],to:string):MarkdownNode=>({...blank,key:key+to,type:'Cell',children:within(c,to)})
   return make('Table',{names:n.head.map(plain),align:n.align,headers:n.head.map((c,j)=>cell(c,'.h'+j)),rows:n.rows.map((r,j)=>({id:String(j),cells:r.map((c,k)=>cell(c,'.'+j+'.'+k))}))})
  }
  case 'rule':return make('Rule')
  case 'anchor':return make('Anchor',{id:n.id})
  }
 })
}
const escape=(q:string)=>q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
/** 文字の中の、語と一致するところを分け、文書の先頭から数えた番号を付ける。 */
function searched(list:readonly MarkdownNode[],query:string){
 const pattern=new RegExp('('+escape(query)+')','gi'),hits:string[]=[]
 const walk=(n:MarkdownNode):MarkdownNode=>{
  if(n.type==='Text'||n.type==='Html'||n.type==='HtmlBlock'){
   const parts=n.text.split(pattern)
   if(parts.length<2)return n
   return {...n,children:parts.flatMap((text,i):MarkdownNode[]=>{
    if(!text)return []
    const key=n.key+'~'+i
    return [i%2?{...blank,key,type:'Match',text,hit:hits.push(key)-1}:{...blank,key,type:'Text',text}]
   })}
  }
  return {...n,headers:n.headers.map(walk),rows:n.rows.map(r=>({id:r.id,cells:r.cells.map(walk)})),children:n.children.map(walk)}
 }
 return {nodes:list.map(walk),hits}
}
/** 位置の名前を持つ要素（見出し・明示アンカー）。文書の先頭から探す。 */
function anchorOf(list:readonly MarkdownNode[],id:string):MarkdownNode|undefined{
 for(const n of list){const found=id&&n.id===id?n:anchorOf(n.children,id);if(found)return found}
 return
}
const is=(type:string)=>equals('node.type',type)
/** 読みやすい一行の長さ。 */
const column={value:72,unit:'ch'}
/** 見出しの書式での、一行の長さ。 */
const wide={WidthMode:'Fixed',Width:column,MaxWidth:{value:100,unit:'%'}}
/** 中に持つ要素を、同じ描き方で並べる。 */
const inner={again:'node',of:bind('node.children')} as const
const listing={language:bind('node.language'),lineNumbers:false}
const onBlock={Background:{Fill:style('CodeBlock.Fill')}}
const sticky={Position:'Sticky',Top:0,ZIndex:1} as const
export default {
 kind:'Components',owner:'MarkdownViewer',
 types:{
  MatchDirection:[1,-1],
  MarkdownViewerStatus:['Loading','Error','Denied','Unselected'],
  TocEntry:{id:'text',level:'number',text:'text'},
  MarkdownViewerSummary:{toc:'TocEntry[]',matches:'number',current:'number'},
  FollowResult:['opened','missing','denied','outside'],
  ReferenceKind:['anchor','file','external','outside'],
  Reference:{kind:'ReferenceKind',id:'text?',path:'text?',anchor:'text?',href:'text?'},
  MarkdownNodeType:['Text','Html','Match','Code','Strong','Emphasis','Break','Image','Link','Heading','Paragraph','HtmlBlock','CodeBlock','Flow','Unsupported','Quote','Bullets','Numbers','Item','Table','Cell','Rule','Anchor'],
  MarkdownRow:{id:'text',cells:'MarkdownNode[]'},
  MarkdownStep:{id:'number',first:'boolean',name:'text'},
  MarkdownFlow:{id:'number',steps:'MarkdownStep[]'},
  MarkdownNode:{key:'text',type:'MarkdownNodeType',text:'text',children:'MarkdownNode[]',id:'text',level:'number',first:'number',href:'text',external:'boolean',source:'text',language:'text',names:'text[]',align:'Table.TableAlign[]',headers:'MarkdownNode[]',rows:'MarkdownRow[]',vertical:'boolean',flows:'MarkdownFlow[]',hit:'number'},
  MarkdownDocument:{nodes:'MarkdownNode[]',toc:'TocEntry[]',anchors:'text[]'},
  MarkdownSearch:{query:'text',doc:'MarkdownDocument',raw:'boolean'},
  MarkdownPicture:{key:'text',source:'text'},
  MarkdownNotice:['Anchor','missing','denied','outside'],
  MarkdownFound:{nodes:'MarkdownNode[]',hits:'text[]'}
 },
 properties:{
  source:{type:'text|empty',note:'文書の原文。null は取得できない文書'},
  path:{type:'text',default:'',note:'文書の位置。相対の参照を解決する'},
  status:{type:'MarkdownViewerStatus?',note:'表示できない理由。Loading は読込中、Error は取得不能、Denied は権限不足、Unselected は未選択'},
  raw:{type:'boolean',default:false,note:'原文を示す'},
  query:{type:'text',default:'',note:'強調する語'},
  memoryId:{type:'text?',note:'読んでいた位置を覚える名前。省くと、置いている間だけ、文書の位置ごとに覚える'},
  label:{type:'text',default:str('Standard.MarkdownViewer.Label')},
  notice:{type:'MarkdownNotice?',state:true},
  at:{type:'number',state:true,default:0,resets:['query','source','raw'],note:'いま見ている一致。0 から数える'},
  readable:{type:'boolean',get:({status,source}:Scope)=>!status&&source!==null},
  doc:{type:'MarkdownDocument',get:({source}:Scope)=>parseMarkdown(source??'')},
  found:{type:'MarkdownFound',get:({doc,query,raw,readable}:Scope)=>query.trim()&&!raw&&readable?searched(doc.nodes,query.trim()):{nodes:doc.nodes,hits:[]}},
  matches:{type:'number',get:({found}:Scope)=>found.hits.length},
  summary:{type:'MarkdownViewerSummary',get:({doc,matches,at}:Scope):MarkdownViewerSummary=>({toc:doc.toc,matches,current:matches?at+1:0})},
  // 値の組。語・文書・表示のどれかが替わるたびに、新しくなる。
  asked:{type:'MarkdownSearch',get:({query,doc,raw}:Scope)=>({query,doc,raw})},
  pictures:{type:'MarkdownPicture[]',get:({doc,path,image}:Scope)=>{
   const list:{key:string;source:string}[]=[],walk=(all:readonly MarkdownNode[])=>{for(const n of all){
    if(n.type==='Image'){const src=n.source;list.push({key:n.key,source:(image?image(resolveReference(src,path),src):src)??''})}
    walk(n.headers);for(const r of n.rows)walk(r.cells);walk(n.children)
   }}
   walk(doc.nodes);return list
  }}
 },
 events:{
  follow:{optional:true,args:['Reference'],returns:'FollowResult',note:'文書の外への参照を開き、結果を返す。opened 以外は、文書の中に理由を示す。省くと、外部の参照だけを別の画面で開く'},
  image:{optional:true,args:['Reference','text'],returns:'text|empty',note:'画像の参照先（相対パスを解決したもの）と書かれた参照先から、表示に使う所在を返す。null は取得できない画像。省くと、書かれた参照先をそのまま使う'},
  onStatusChange:{optional:true,args:['MarkdownViewerSummary'],note:'外部の目次・検索欄が使う現在の状態。current は 1 から数えた現在の一致（一致なしは 0）'}
 },
 methods:{
  jump:{public:true,args:['text'],returns:'boolean',note:'目次の見出しへ移る。見つからなければ false を返す',run:({doc,raw,readable,setNotice,children}:Methods,id:string)=>{
   const to=raw||!readable?undefined:anchorOf(doc.nodes,id),place=to&&(children.Heading(to.key)??children.Anchor(to.key))
   if(!place){setNotice('Anchor');return false}
   place.reveal(0);place.focus();setNotice(undefined);return true
  }},
  find:{public:true,args:['MatchDirection'],note:'検索の一致の前後へ移る',run:({matches,at,setAt,look}:Methods,direction:1|-1)=>{
   if(!matches)return
   const next=(at+direction+matches)%matches
   setAt(next);look(next)
  }},
  position:{public:true,returns:'number',note:'今のスクロール位置',run:({children}:Methods)=>children.Container.scrolled()[1]??0},
  restore:{public:true,args:['number'],note:'position で得た位置へ戻す',run:({children}:Methods,top:number)=>children.Container.scrollTo(0,top)},
  // 見えていない一致だけを、表示領域の上から三分の一へ送る。
  look:{args:['number'],run:({found,children}:Methods,i:number)=>{
   const hit=children.Match(found.hits[i]??''),[,top=0,,height=0]=children.Container.measure(),[,y=0,,h=0]=hit?.measure()??[]
   if(hit&&(y<top||y+h>top+height))hit.reveal(1/3)
  }},
  arrive:({matches,look}:Methods)=>{if(matches)look(0)},
  tell:({summary,onStatusChange}:Methods)=>onStatusChange?.(summary),
  // 画面の中で開いたら true を返し、参照先へは移らない。
  open:{args:['text'],returns:'boolean',run:({path,follow,jump,setNotice}:Methods,href:string)=>{
   const to:Reference=resolveReference(href,path)
   if(to.kind==='anchor')jump(to.id??'')
   else if(to.kind==='outside')setNotice('outside')
   else if(to.kind==='file'&&to.path===path&&to.anchor)jump(to.anchor)
   else if(to.kind==='external'&&!follow){setNotice(undefined);return false}
   else{const result=follow?.(to)??'missing';setNotice(result==='opened'?undefined:result)}
   return true
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Container","PaddingInline","Base.Structural.Panel.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Panel.PaddingBlock"),
   attr("Body","RowGap","Value.14px"),
   attr("Strong","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Strong","FontWeight","Base.Typography.Semibold.FontWeight"),
   attr("Heading","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Quote","Fill",solid("Base.Accent.Default.Color"),{role:"Line",side:"InlineStart"}),
   attr("QuoteBackground","Fill",solid("Base.Structural.SubtleSurface.Color")),
   attr("Quote","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("Quote","PaddingBlock","Base.Spacing.L3.Size"),
   attr("InlineCode","Fill","Value.Theme",{role:"Surface"}),
   attr("InlineCode","PaddingInline","Base.Spacing.L1.Size"),
   attr("CodeBlock","Fill",solid("Base.Structural.SubtleSurface.Color"),{role:"Surface"}),
   attr("Match","Fill","Value.Theme",{role:"Surface"}),
   attr("MatchOutline","Fill",solid("Base.Accent.Default.Color"),{role:"Ring"}),
   attr("Notice","Fill",solid("Base.Functional.Warning.Color")),
   attr("NoticeBackground","Fill",solid("Base.Structural.Raised.Color")),
   attr("Notice","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Flow","Gap","Base.Interactive.Control.Gap"),
   attr("FlowNode","Fill",solid("Base.Structural.Outline.Color"),{role:"Line"}),
   attr("FlowNode","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("FlowNode","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("FocusRing","Offset","Base.Interactive.FocusInset.Offset"),
   attr("HeadingRing","Offset","Base.Interactive.Focus.Offset"),
   attr("Heading","MarginBlock","Base.Spacing.L4.Size"),
   attr("Quote","Width","Value.3px",{role:"Line",side:"InlineStart"}),
   attr("FlowNode","Width","Base.Structural.Divider.Width",{role:"Line"}),
   attr("CurrentHit","Width","Value.2px",{role:"Ring"}),
   attr('Body.Text','LineHeight','Value.1.85'),
   attr('Picture.Container','WidthMode','Value.Auto'),
   attr('Heading4.Text','FontWeight','Base.Typography.Bold.FontWeight'),
   attr('Heading5.Text','FontWeight','Base.Typography.Bold.FontWeight'),
   attr('Heading6.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]}
 },
 composition:{part:'Container',of:'@Region',
  props:{role:choose('readable','Region','None'),label:choose('readable',bind('label')),tabStop:bind('readable'),memory:choose('readable',concat(choose(present('memoryId'),bind('memoryId'),bind('path')),choose('raw',':raw',':preview'))),memoryLocal:not(present('memoryId'))},
  appearance:{Scroll:'Both',HeightMode:'Fill'},children:[
  {part:'Reporter',of:'@Region',props:{decorative:true,watch:bind('summary'),onSettled:event('tell')},appearance:{Position:'Absolute'}},
  {part:'Seeker',of:'@Region',props:{decorative:true,watch:bind('asked'),onSettled:event('arrive')},appearance:{Position:'Absolute'}},
  {part:'Trouble',of:'@Region',when:not('readable'),appearance:{HeightMode:'Fill',Justify:'Center'},children:[{part:'State',of:'StateView.Primary',omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],
   props:{kind:choose(equals('status','Loading'),'Loading',choose(equals('status','Denied'),'Denied',choose(equals('status','Unselected'),'Unselected','Failure'))),
    message:choose(equals('status','Loading'),str('Standard.MarkdownViewer.Loading'),choose(equals('status','Denied'),str('Standard.MarkdownViewer.Denied'),choose(equals('status','Unselected'),str('Standard.MarkdownViewer.Unselected'),str('Standard.MarkdownViewer.Failure'))))}}]},
  {part:'NoticeBackground',of:'@Region',when:all('readable',present('notice')),appearance:sticky,children:[{part:'Notice',of:'Text.BodyMedium',props:{role:'Status'},children:[
   {value:choose(equals('notice','Anchor'),str('Standard.MarkdownViewer.MissingAnchor'),choose(equals('notice','missing'),str('Standard.MarkdownViewer.MissingFile'),choose(equals('notice','denied'),str('Standard.MarkdownViewer.DeniedFile'),str('Standard.MarkdownViewer.OutsideFile'))))}]}]},
  {part:'Written',of:'@Region',when:all('readable','raw'),children:[{part:'Code',id:'Raw',of:'CodeViewer.Primary',props:{code:bind('source'),language:'markdown',label:str('Standard.MarkdownViewer.Source',{name:bind('label')})}}]},
  {part:'Vacant',of:'@Region',when:all('readable',not('raw'),not(present('doc.nodes'))),appearance:{HeightMode:'Fill',Justify:'Center'},children:[{part:'State',id:'EmptyState',of:'StateView.Primary',omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],props:{kind:'Empty',message:str('Standard.MarkdownViewer.Empty')}}]},
  {part:'Body',of:'Text.BodyLarge',when:all('readable',not('raw'),present('doc.nodes')),props:{role:'Block',lines:'Anywhere'},children:[{part:'Blocks',of:'@Region',appearance:{RowGap:style('Body.RowGap')},children:[
   {group:[
    {value:bind('node.text'),when:all(any(is('Text'),is('Html')),not(present('node.children')))},
    {group:[inner],when:all(any(is('Text'),is('Html')),present('node.children'))},
    {part:'Match',of:'@Text',when:is('Match'),props:{role:'Mark'},appearance:{FocusRing:{Style:choose(equals('node.hit',bind('at')),'Solid'),Fill:style('MatchOutline.Fill'),Width:style('CurrentHit.Width')}},children:[{value:bind('node.text')}]},
    {part:'InlineCode',of:'Text.MonoMedium',when:is('Code'),children:[inner]},
    {part:'Strong',of:'@Text',when:is('Strong'),props:{role:'Strong'},children:[inner]},
    {part:'Emphasis',of:'@Text',when:is('Emphasis'),props:{role:'Emphasis'},children:[inner]},
    {newline:true,when:is('Break')},
    {part:'Embed',of:'@Region',when:is('Image'),appearance:{Flow:'InlineText',MaxWidth:{value:100,unit:'%'}},children:[
     {group:[{part:'Picture',of:'Image.Contain',when:equals('node.key',bind('picture.key')),props:{src:bind('picture.source'),alt:bind('node.text')}}],each:{of:bind('pictures'),as:'picture',key:bind('picture.key')}}]},
    {part:'Link',of:'Link.Primary',when:is('Link'),omit:[{parts:["Icon"],reason:"リンクに図柄を置かない"}],props:{href:bind('node.href'),external:all('node.external',not(present('follow'))),textVariant:'BodyLarge',weight:'Regular',onClick:event('open',bind('node.href'))},children:[inner]},
    {part:'Heading',of:'@Region',when:is('Heading'),props:{role:choose(equals('node.level',1),'Heading1',choose(equals('node.level',2),'Heading2',choose(equals('node.level',3),'Heading3',choose(equals('node.level',4),'Heading4',choose(equals('node.level',5),'Heading5','Heading6'))))),tabStop:false},appearance:{WidthMode:'Hug',FocusRing:{Offset:style('HeadingRing.Offset')}},children:[
     {part:'Heading1',of:'Text.HeadingLarge',when:equals('node.level',1),props:{role:'Block'},appearance:{Container:wide},children:[inner]},
     {part:'Heading2',of:'Text.HeadingMedium',when:equals('node.level',2),props:{role:'Block'},appearance:{Container:wide},children:[inner]},
     {part:'Heading3',of:'Text.HeadingSmall',when:equals('node.level',3),props:{role:'Block'},appearance:{Container:wide},children:[inner]},
     {part:'Heading4',of:'Text.BodyLarge',when:equals('node.level',4),props:{role:'Block'},appearance:{Container:wide},children:[inner]},
     {part:'Heading5',of:'Text.BodyMedium',when:equals('node.level',5),props:{role:'Block'},appearance:{Container:wide},children:[inner]},
     {part:'Heading6',of:'Text.BodySmall',when:equals('node.level',6),props:{role:'Block'},appearance:{Container:wide},children:[inner]}
    ]},
    {part:'Paragraph',of:'Text.BodyLarge',when:is('Paragraph'),props:{role:'Paragraph'},appearance:{Container:{MaxWidth:column}},children:[inner]},
    {part:'Block',of:'@Region',when:is('CodeBlock'),children:[{part:'Code',id:'Listing',of:'CodeViewer.Primary',props:{...listing,code:bind('node.text'),
     label:choose(present('node.language'),str('Standard.Format.Qualified',{label:str('Standard.CodeViewer.Label'),detail:bind('node.language')}),str('Standard.CodeViewer.Label'))},appearance:onBlock}]},
    {part:'Diagram',of:'@Region',when:is('Flow'),props:{role:'Figure',label:str('Standard.MarkdownViewer.Diagram')},children:[
     {part:'Flow',of:'@Region',each:{of:bind('node.flows'),as:'flow',key:bind('flow.id')},appearance:{Direction:choose('node.vertical','Vertical','Horizontal'),Align:choose('node.vertical','Start','Center'),Wrap:true},children:[
      {group:[
       {part:'Arrow',of:'@Text',when:not('step.first'),props:{decorative:true},children:[{value:choose('node.vertical','↓','→')}]},
       {part:'FlowNode',of:'Text.BodyMedium',children:[{value:bind('step.name')}]}
      ],each:{of:bind('flow.steps'),as:'step',key:bind('step.id')}}
     ]}]},
    {part:'Failed',of:'@Region',when:is('Unsupported'),children:[
     {part:'NoticeBackground',id:'FailureBackground',of:'@Region',appearance:sticky,children:[{part:'Notice',id:'DiagramNotice',of:'Text.BodyMedium',props:{role:'Status'},children:[{value:str('Standard.MarkdownViewer.DiagramFailure')}]}]},
     {part:'Code',id:'DiagramSource',of:'CodeViewer.Primary',props:{code:bind('node.text'),language:'text',lineNumbers:false,label:str('Standard.MarkdownViewer.DiagramSource')}}]},
    {part:'Quote',of:'@Region',when:is('Quote'),props:{role:'Quote'},appearance:{MaxWidth:column,RowGap:style('Body.RowGap'),Background:{Fill:style('QuoteBackground.Fill')}},children:[inner]},
    {part:'Paragraph',id:'Listed',of:'Text.BodyLarge',when:any(is('Bullets'),is('Numbers')),props:{role:'Block'},appearance:{Container:{MaxWidth:column}},children:[
     {part:'Bullets',of:'@Region',when:is('Bullets'),props:{role:'Bullets'},children:[inner]},
     {part:'Numbers',of:'@Region',when:is('Numbers'),props:{role:'Numbers',first:bind('node.first')},children:[inner]}]},
    {part:'Item',of:'@Region',when:is('Item'),props:{role:'Point'},children:[inner]},
    {part:'Table',of:'Table.Primary',when:is('Table'),props:{label:str('Standard.MarkdownViewer.Table',{headers:bind('node.names')}),align:bind('node.align'),
     headers:repeat({of:bind('node.headers'),as:'head',key:bind('head.key')},nodes({again:'node',of:bind('head.children')})),
     rows:repeat({of:bind('node.rows'),as:'row',key:bind('row.id')},{id:bind('row.id'),cells:repeat({of:bind('row.cells'),as:'cell',key:bind('cell.key')},nodes({again:'node',of:bind('cell.children')}))})}},
    {part:'Rule',of:'Divider.Horizontal',when:is('Rule')},
    {part:'Anchor',of:'@Region',when:is('Anchor'),props:{tabStop:false}},
    {part:'Html',of:'Text.MonoMedium',when:is('HtmlBlock'),props:{role:'Paragraph',lines:'SourceWrapped'},children:[
     {value:bind('node.text'),when:not(present('node.children'))},{group:[inner],when:present('node.children')}]}
   ],each:{of:bind('found.nodes'),as:'node',key:bind('node.key')}}
  ]}]}
 ]},
 contrast:[
  {front:'Notice',back:'NoticeBackground'}
 ]
} satisfies Definition
