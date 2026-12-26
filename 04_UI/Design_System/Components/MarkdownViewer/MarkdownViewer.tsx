import {Fragment,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type Ref} from 'react'
import {textProps,type Variant as TextVariant} from '../Text/formats.ts'
import {CodeViewer} from '../CodeViewer/CodeViewer.tsx'
import {Link} from '../Link/Link.tsx'
import {Table} from '../Table/Table.tsx'
import {Image} from '../Image/Image.tsx'
import {Divider} from '../Divider/Divider.tsx'
import {StateView} from '../StateView/StateView.tsx'
import {parse,resolve,plain,type Block,type Inline,type Reference,type TocEntry,type MarkdownDocument} from './parse.ts'
import './markdown_viewer.css'
export {parse as parseMarkdown,resolve as resolveReference,type Reference,type TocEntry,type MarkdownDocument} from './parse.ts'
/** 参照先を開いた結果。opened 以外は文書の中に理由を示す。 */
export type FollowResult='opened'|'missing'|'denied'|'outside'
/** 外部から使う入口：目次からの移動（見つかれば true）、検索の一致の前後への移動、位置の取得と復元。 */
export type MarkdownViewerHandle={jump:(id:string)=>boolean;find:(direction:1|-1)=>void;position:()=>number;restore:(top:number)=>void}
/** 外部の目次・検索欄が使う現在の状態。current は 1 から数えた現在の一致（一致なしは 0）。 */
export type MarkdownViewerStatus={toc:readonly TocEntry[];matches:number;current:number}
/** 表示できない理由。Loading は読込中、Error は取得不能、Denied は権限不足、Unselected は未選択。 */
export type MarkdownViewerState='Loading'|'Error'|'Denied'|'Unselected'
const headings:Record<number,{variant:TextVariant;bold?:true}>={1:{variant:'HeadingLarge'},2:{variant:'HeadingMedium'},3:{variant:'HeadingSmall'},4:{variant:'BodyLarge',bold:true},5:{variant:'BodyMedium',bold:true},6:{variant:'BodySmall',bold:true}}
const notices:Record<Exclude<FollowResult,'opened'>|'anchor',string>={anchor:'参照先の見出しが見つかりません。',missing:'リンク切れ · ファイルがありません。',denied:'権限がないため開けません。',outside:'作業領域外のため開けません。'}
const escape=(q:string)=>q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
/** Markdown の文書を読む。解析（parse.ts）と描画を分け、HTML は実行せず原文の文字として示す。原文（raw）への切替のボタンは持たず、利用側が入力で決める。
 *  目次の表示・検索欄は外部に置き、目次データ（status.toc）・位置の移動（control.jump）・検索の一致の強調（query）と前後への移動（control.find）を提供する。
 *  見出しは H1〜H3 が Heading Large・Medium・Small、H4〜H6 が Body Large・Medium・Small の太字、本文は Body Large、行内のコードは Mono Medium。
 *  表は Table、画像は Image、コードは Code Viewer（行番号なし・高さは内容に追従）、Mermaid は簡易の内部描画で、描けないときは原文を示す。
 *  参照（リンク）は文書の位置（path）から相対パスを解決し、文書内の見出し・アンカーへは移動、ファイルは follow で利用側が開く。リンク切れ・権限不足・作業領域外は文書の中に理由を示す。
 *  プレビューと原文の切替や、別のファイルから戻ったときは、memory の保存先（memoryId ごと）から位置を戻す。 */
export function MarkdownViewer({source,path='',state,raw=false,query='',follow,image,control,status,memory,memoryId,label='文書'}:{source:string|null;path?:string;state?:MarkdownViewerState|undefined;raw?:boolean;query?:string
 follow?:((ref:Reference)=>FollowResult)|undefined
 /** 画像の参照先（相対パスを解決したもの）から表示に使う URL を返す。null は取得できない画像。省略時は書かれた参照先をそのまま使う。 */
 image?:((ref:Reference,src:string)=>string|null)|undefined
 control?:Ref<MarkdownViewerHandle>|undefined;status?:((s:MarkdownViewerStatus)=>void)|undefined
 memory?:Map<string,number>|undefined;memoryId?:string|undefined;label?:string}){
 const doc=useMemo<MarkdownDocument>(()=>parse(source??''),[source])
 const box=useRef<HTMLDivElement>(null),own=useRef(new Map<string,number>()).current,store=memory??own
 const key=(memoryId??path)+(raw?':raw':':preview')
 const [notice,tell]=useState(''),[current,setCurrent]=useState(0),[matches,count]=useState(0)
 const jump=(id:string)=>{
  const el=box.current,target=el?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`)
  if(!el||!target){tell(notices.anchor);return false}
  el.scrollTop=target.getBoundingClientRect().top-el.getBoundingClientRect().top+el.scrollTop
  if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1')
  target.focus({preventScroll:true});tell('');return true
 }
 const marks=()=>[...box.current?.querySelectorAll<HTMLElement>('mark.markdown-hit')??[]]
 const show=(i:number)=>{
  const list=marks(),el=box.current
  list.forEach((m,j)=>m.toggleAttribute('data-current',j===i))
  const m=list[i];if(!m||!el)return
  const r=m.getBoundingClientRect(),b=el.getBoundingClientRect()
  if(r.top<b.top||r.bottom>b.bottom)el.scrollTop+=r.top-b.top-el.clientHeight/3
 }
 useImperativeHandle(control,()=>({jump,find:d=>{const n=marks().length;if(!n)return;const i=(current+d+n)%n;setCurrent(i);show(i)},
  position:()=>box.current?.scrollTop??0,restore:top=>{if(box.current)box.current.scrollTop=top}}))
 // 一致の数は描いた結果から数え、検索の語・文書・表示が変わったら最初の一致へ戻す。
 useLayoutEffect(()=>{const n=marks().length;count(n);setCurrent(0);if(n&&query.trim())show(0)},[query,doc,raw])
 useEffect(()=>{status?.({toc:doc.toc,matches,current:matches?current+1:0})},[doc,matches,current])
 // 位置の保存と復元（プレビューと原文は別々の位置を持つ）。
 useLayoutEffect(()=>{const el=box.current;if(el)el.scrollTop=store.get(key)??0},[key])
 const remember=()=>{const el=box.current;if(el)store.set(key,el.scrollTop)}
 const open=(href:string)=>{
  const ref=resolve(href,path)
  if(ref.kind==='anchor'){jump(ref.id);return}
  if(ref.kind==='outside'){tell(notices.outside);return}
  if(ref.kind==='file'&&ref.path===path&&ref.anchor){jump(ref.anchor);return}
  const result=follow?.(ref)??(ref.kind==='external'?'opened':'missing')
  if(ref.kind==='external'&&!follow)window.open(ref.href,'_blank','noopener')
  tell(result==='opened'?'':notices[result])
 }
 const q=query.trim(),pattern=q?new RegExp('('+escape(q)+')','gi'):null
 const mark=(text:string):ReactNode=>pattern?text.split(pattern).map((p,i)=>i%2?<mark key={i} className="markdown-hit">{p}</mark>:p):text
 const inline=(nodes:readonly Inline[]):ReactNode=>nodes.map((n,i)=>{
  switch(n.type){
  case 'text':case 'html':return <Fragment key={i}>{mark(n.value)}</Fragment>
  case 'code':return <code key={i} className="markdown-code" {...textProps({variant:'MonoMedium'})}>{mark(n.value)}</code>
  case 'strong':return <strong key={i}>{inline(n.children)}</strong>
  case 'emphasis':return <em key={i}>{inline(n.children)}</em>
  case 'break':return <br key={i}/>
  case 'image':{const src=image?image(resolve(n.src,path),n.src):n.src
   return <span key={i} className="markdown-image"><Image variant="Contain" src={src??''} alt={n.alt} width="auto" height="auto"/></span>}
  case 'link':return <Link key={i} href={n.href} textVariant="BodyLarge" weight="Regular" onClick={e=>{e.preventDefault();open(n.href)}}>{inline(n.children)}</Link>
  }
 })
 const block=(b:Block,i:number):ReactNode=>{
  switch(b.type){
  case 'heading':{const h=headings[b.level]!,Tag=('h'+b.level) as 'h1';return <Tag key={i} data-anchor={b.id} className="markdown-heading" {...textProps({variant:h.variant,...(h.bold?{weight:'Bold' as const}:{})})}>{inline(b.children)}</Tag>}
  case 'paragraph':return <p key={i} {...textProps({variant:'BodyLarge'})}>{inline(b.children)}</p>
  case 'code':return <div key={i} className="markdown-block-code"><CodeViewer code={b.value} language={b.language} lineNumbers={false} height="Content" label={'コード'+(b.language?'（'+b.language+'）':'')}/></div>
  case 'mermaid':return <Mermaid key={i} source={b.value}/>
  case 'quote':return <blockquote key={i} className="markdown-quote">{b.children.map(block)}</blockquote>
  case 'list':{const Tag=b.ordered?'ol':'ul';return <Tag key={i} className="markdown-list" start={b.ordered&&b.start!==1?b.start:undefined} {...textProps({variant:'BodyLarge'})}>{b.items.map((item,j)=><li key={j}>{item.map((c,k)=>c.type==='paragraph'&&k===0?<Fragment key={k}>{inline(c.children)}</Fragment>:block(c,k))}</li>)}</Tag>}
  case 'table':return <div key={i} className="markdown-table"><Table label={'表 '+b.head.map(plain).join('・')} headers={b.head.map(inline)} align={b.align} rows={b.rows.map((r,j)=>({id:String(j),cells:r.map(inline)}))}/></div>
  case 'rule':return <Divider key={i}/>
  case 'anchor':return <span key={i} data-anchor={b.id} className="markdown-anchor"/>
  case 'html':return <p key={i} className="markdown-html" {...textProps({variant:'MonoMedium'})}>{mark(b.value)}</p>
  }
 }
 if(state||source===null){
  const kind=state==='Loading'?'Loading':state==='Denied'?'Denied':state==='Unselected'?'Unselected':'Failure'
  return <div className="markdown-view"><StateView kind={kind} message={kind==='Loading'?'文書を読み込んでいます。':kind==='Denied'?'権限がないため読み取れません。':kind==='Unselected'?'表示する文書を選択してください。':'文書を取得できません。'}/></div>
 }
 return <div className="markdown-view" ref={box} onScroll={remember} tabIndex={0} role="region" aria-label={label}>
  {notice&&<p className="markdown-notice" role="status" {...textProps({variant:'BodyMedium'})}>{notice}</p>}
  {raw?<CodeViewer code={source} language="markdown" height="Content" label={label+'の原文'}/>:
  !doc.blocks.length?<StateView kind="Empty" message="内容がありません（空の文書）。"/>:<div className="markdown-body" {...textProps({variant:'BodyLarge'})}>{doc.blocks.map(block)}</div>}
 </div>
}
/** Mermaid の簡易の内部描画。graph・flowchart の「a --> b --> c」の連なりだけを描き、それ以外は原文を示す。 */
function Mermaid({source}:{source:string}){
 const lines=source.split('\n').map(l=>l.trim()).filter(Boolean)
 const head=/^(?:graph|flowchart)(?:\s+(LR|RL|TB|TD|BT))?\s*;?$/i.exec(lines[0]??'')
 const name=(t:string)=>(/^[\w-]+\s*[[({]+"?([^\])}"]*)"?[\])}]+$/.exec(t.trim())?.[1]??t).trim()
 const chains=head?lines.slice(1).map(l=>l.replace(/;$/,'').split(/\s*-->\s*/)):[]
 const ok=!!head&&chains.length>0&&chains.every(c=>c.length>1&&c.every(x=>x.trim()))
 if(!ok)return <div className="markdown-mermaid" data-failed="true">
  <p className="markdown-notice" role="status" {...textProps({variant:'BodyMedium'})}>図を描けないため原文を示します。</p>
  <CodeViewer code={source} language="text" lineNumbers={false} height="Content" label="図の原文"/></div>
 const vertical=/^(TB|TD|BT)$/i.test(head[1]??'')
 return <figure className="markdown-mermaid" data-vertical={vertical} aria-label="図">{chains.map((c,i)=><div key={i} className="markdown-flow">
  {c.map((n,j)=><Fragment key={j}>{j>0&&<span className="markdown-flow-arrow" aria-hidden="true">{vertical?'↓':'→'}</span>}<span className="markdown-flow-node" {...textProps({variant:'BodyMedium'})}>{name(n)}</span></Fragment>)}</div>)}</figure>
}
