// Markdown の文字列を構造（ブロックと行内要素）に変える内部 module。描画（MarkdownViewer）とは分け、外部のパーサーへ置き換えられるよう入出力だけを契約にする。
// HTML は実行しない。明示アンカー（<a id="…"></a>・<a name="…"></a>）だけを解釈し、それ以外の HTML は原文の文字として残す。
// 対応範囲：見出し（# 〜 ######）、段落、強調・斜体・行内コード・リンク・画像・改行、引用、箇条書き（入れ子）、番号付き、表（列揃え・\| のエスケープ）、フェンスのコード（言語・mermaid）、水平線。
export type Inline=
 |{type:'text';value:string}
 |{type:'code';value:string}
 |{type:'strong';children:Inline[]}
 |{type:'emphasis';children:Inline[]}
 |{type:'link';href:string;children:Inline[]}
 |{type:'image';src:string;alt:string}
 |{type:'break'}
 |{type:'html';value:string}
export type Align='left'|'center'|'right'|null
export type Block=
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
export type TocEntry={id:string;level:number;text:string}
export type MarkdownDocument={blocks:Block[];toc:TocEntry[];anchors:string[]}
/** 見出しの文字から位置の名前（アンカー）を作る。小文字にし、文字・数字・-・_ 以外を除き、空白を - にする（日本語は残す）。 */
export function slug(text:string){
 return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-')
}
/** 原文の文字列（書式記号を除いた読み上げの文字）。 */
export function plain(nodes:readonly Inline[]):string{
 return nodes.map(n=>n.type==='text'||n.type==='code'||n.type==='html'?n.value:n.type==='image'?n.alt:n.type==='break'?' ':plain(n.children)).join('')
}
const anchorTag=/^<a\s+(?:id|name)\s*=\s*"([^"]+)"\s*>\s*<\/a>$/i
/** 行内の書式を解析する。 */
export function inline(source:string):Inline[]{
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
   const head=cells(line),align=cells(lines[i+1]!).map(c=>(c.startsWith(':')&&c.endsWith(':')?'center':c.endsWith(':')?'right':c.startsWith(':')?'left':null) as Align)
   i+=2
   const rows:Inline[][][]=[]
   while(i<lines.length&&!blank(lines[i])&&lines[i]!.includes('|')){const r=cells(lines[i]!);rows.push(head.map((_,k)=>inline(r[k]??'')));i++}
   out.push({type:'table',align:head.map((_,k)=>align[k]??null),head:head.map(c=>inline(c)),rows});continue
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
export function parse(source:string):MarkdownDocument{
 const toc:TocEntry[]=[],anchors:string[]=[]
 const lines=source.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')
 return {blocks:blocks(lines,new Map(),toc,anchors),toc,anchors}
}
/** 文書の中の位置の名前（見出しと明示アンカー）。 */
export function targets(doc:MarkdownDocument){return new Set([...doc.toc.map(t=>t.id),...doc.anchors])}
/** 参照先の分類。# だけは文書内、作業領域の外（絶対パス・URL・..で上を超える）は範囲外、それ以外は文書のある位置からの相対パスを解決する。 */
export type Reference={kind:'anchor';id:string}|{kind:'file';path:string;anchor?:string|undefined}|{kind:'external';href:string}|{kind:'outside';href:string}
export function resolve(href:string,from:string):Reference{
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
