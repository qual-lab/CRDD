import {textProps} from '../Text/formats.ts'
import {AccordionItem} from '../../Components/AccordionItem/AccordionItem.tsx'
import {Fragment,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type Ref} from 'react'
import {StateView} from '../../Components/StateView/StateView.tsx'
import {Container,type ScrollHandle} from '../../Components/Container/Container.tsx'
import {CodeGrid,CodeText,LineNumber,languageOf,useSyntax,tokenLines,type Token} from '../CodeViewer/CodeLines.tsx'
import './diff_viewer.css'
import {token} from '../../Contracts/attributes.ts'
/** 変更前・変更後の一行の組。前だけは削除、後だけは追加、両方が同じ文字列は変更なしの前後の行（Context）、異なれば置き換え（削除と追加の対）。 */
export type DiffLine=readonly [string|null,string|null]
/** 変更範囲（hunk）。start は変更前・変更後の開始行。 */
export type Hunk={start:readonly [number,number];lines:readonly DiffLine[]}
/** 一つのファイルの差分。hunks を渡すと複数の変更範囲、start・lines だけなら一つの変更範囲。language は構文色の言語（省略時はパスの拡張子）。 */
export type Patch={path:string;language?:string|undefined;start?:readonly [number,number];lines?:readonly DiffLine[];hunks?:readonly Hunk[]}
/** Primary は統合（一列に削除・追加を並べる）、Split は左右（変更前・変更後を同じ行にそろえる）。 */
export const diffViewerVariants=['Primary','Split'] as const
export type DiffViewerVariant=typeof diffViewerVariants[number]
/** 表示できない理由。Unselected はファイル未選択、Empty は差分なし、Error は取得不能。 */
export type DiffViewerState='Unselected'|'Empty'|'Error'
/** 外部の操作帯から使う入口。ボタンの配置・図柄・名前は利用側が決める。 */
export type DiffViewerHandle={expandAll:()=>void;collapseAll:()=>void;move:(unit:'file'|'change',direction:1|-1)=>void}
/** 外部の操作帯が可否を決めるための現在の状態。 */
export type DiffViewerStatus={files:number;open:number;canExpand:boolean;canCollapse:boolean;previousFile:boolean;nextFile:boolean;previousChange:boolean;nextChange:boolean}
type Row={kind:'context'|'removed'|'added'|'pair';before:string|null;after:string|null;left:number|null;right:number|null}
function hunksOf(p:Patch):Hunk[]{return p.hunks?[...p.hunks]:[{start:p.start??[1,1],lines:p.lines??[]}]}
function rowsOf(h:Hunk):Row[]{
 let [left,right]=h.start
 return h.lines.map(([before,after])=>{
  const kind=before!==null&&after!==null?before===after?'context':'pair':before!==null?'removed':'added'
  return {kind,before,after,left:before!==null?left++:null,right:after!==null?right++:null}
 })
}
const mark={removed:'−',added:'+',context:' '} as const
const said={removed:'削除',added:'追加',context:''} as const
/** 削除・追加の記号。記号は選択・コピーに含めず、意味は読み上げで伝える。 */
function Mark({change}:{change:'removed'|'added'|'context'}){
 return <span className="code-mark" data-change={change==='context'?undefined:change} data-mark={mark[change]} role={change==='context'?undefined:'img'} aria-label={said[change]||undefined} aria-hidden={change==='context'||undefined}/>
}
/** 複数のファイルの変更前後を読む。ファイルごとの開閉（Accordion Item）は内部に持ち、左右比較（variant）・折返し・行番号・構文色は利用側が入力で決める。
 *  すべて展開・すべて折り畳み・前後のファイル・前後の変更のボタンは持たず、control の入口と status の通知で外部の操作帯から使う。
 *  左右比較では変更前・変更後の対応する行を一つの格子の同じ行に置き、折り返しても高さをそろえる。片側だけの行の向かいは空き（Placeholder）にする。
 *  比較対象の名前・コミットの詳細・ステージの操作などは利用側が header・footer に合成する。 */
export function DiffViewer({variant='Primary',files,state,wrap=false,lineNumbers=true,highlight=true,label='差分',header,footer,reveal,group='files',control,status,message}:{variant?:DiffViewerVariant;files:readonly Patch[];state?:DiffViewerState|undefined;wrap?:boolean;lineNumbers?:boolean;highlight?:boolean;label?:string;header?:ReactNode;footer?:ReactNode;reveal?:((path:string)=>void)|undefined;group?:string;control?:Ref<DiffViewerHandle>|undefined;status?:((s:DiffViewerStatus)=>void)|undefined;message?:ReactNode}){
 const split=variant==='Split'
 // ファイルの見出しは Accordion Item の公開入力へ、この Variant の Token を渡す。
 const t=(part:string,property:'Color'|'Gap'|'PaddingInline'|'PaddingBlock'|'FontSize')=>token('Components','DiffViewer',variant,part,property) as `var(--${string})`
 const appearance={background:t('FileHeaderBackground','Color'),gap:t('FileHeader','Gap'),paddingInline:t('FileHeader','PaddingInline'),paddingBlock:t('FileHeader','PaddingBlock'),fontSize:t('FileHeader','FontSize')}
 const [closed,set]=useState<string[]>([])
 const handle=useRef<ScrollHandle>(null)
 const [ref,colors]=useSyntax(highlight)
 const keys=useMemo(()=>files.map(f=>group+':'+f.path),[files,group])
 const ranges=useMemo(()=>files.flatMap((f,i)=>hunksOf(f).map((_,j)=>[i,j] as const)),[files])
 // 現在位置（最後に移動・焦点を置いたファイルと変更範囲）。ファイルだけのときは変更範囲を -1 とする。
 const [cursor,locate]=useState<{file:number;hunk:number}>({file:-1,hunk:-1})
 const pending=useRef<{file:number;hunk:number}|null>(null)
 const open=keys.filter(k=>!closed.includes(k)).length
 const rank=(c:{file:number;hunk:number})=>c.file*1e6+c.hunk
 const now=rank(cursor)
 const s:DiffViewerStatus={files:files.length,open,canExpand:keys.some(k=>closed.includes(k)),canCollapse:open>0,
  previousFile:cursor.file>0,nextFile:cursor.file<files.length-1&&files.length>0,
  previousChange:ranges.some(([f,h])=>rank({file:f,hunk:h})<now),nextChange:ranges.some(([f,h])=>rank({file:f,hunk:h})>now)}
 const last=useRef('')
 useEffect(()=>{const k=JSON.stringify(s);if(k!==last.current){last.current=k;status?.(s)}})
 // ファイルの集合が変わったら、なくなった位置を初めに戻す。
 useEffect(()=>{if(cursor.file>=files.length)locate({file:-1,hunk:-1})},[files.length])
 const go=(target:{file:number;hunk:number})=>{
  const key=keys[target.file];if(!key)return
  locate(target);pending.current=target
  set(old=>old.includes(key)?old.filter(k=>k!==key):old)
 }
 useImperativeHandle(control,()=>({
  expandAll:()=>set(old=>old.filter(k=>!keys.includes(k))),
  collapseAll:()=>set(old=>[...new Set([...old,...keys])]),
  move:(unit,direction)=>{
   if(!files.length)return
   if(unit==='file'){const file=cursor.file<0?(direction>0?0:-1):cursor.file+direction;if(file>=0&&file<files.length)go({file,hunk:-1});return}
   const list=direction>0?ranges:[...ranges].reverse()
   const next=list.find(([f,h])=>direction>0?rank({file:f,hunk:h})>now:rank({file:f,hunk:h})<now)
   if(next)go({file:next[0],hunk:next[1]})
  }
 }),[keys,ranges,cursor,files.length])
 // 開いた後に描いた位置へ移す。変更範囲は表示領域の上端、ファイルは見出しへ焦点を移す（ページ全体はスクロールしない）。
 useLayoutEffect(()=>{
  const t=pending.current,scroller=handle.current?.element();if(!t||!scroller)return
  const item=scroller.querySelectorAll<HTMLElement>(':scope .diff-file')[t.file]
  const node=t.hunk<0?item?.querySelector<HTMLElement>('.accordion-trigger'):item?.querySelectorAll<HTMLElement>('.diff-range')[t.hunk]
  if(!item||!node)return
  pending.current=null
  const top=(t.hunk<0?item:node).getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop
  scroller.scrollTop=top
  node.focus({preventScroll:true})
 })
 const empty=state??(files.length?undefined:'Unselected')
 const text={Unselected:'比較するファイルを選択してください。',Empty:'差分はありません。',Error:'差分を取得できません。'}
 return <div className="diff-view" data-variant={variant} ref={ref} style={colors}><Container variant="Panel" label={label} padding="None" gap="None" header={header} footer={footer}>
 <Container scroll="Both" direction="Vertical" align="Stretch" label={label} scrollRef={handle} height="Fill">
 {empty?<StateView kind={empty==='Error'?'Failure':empty==='Empty'?'Empty':'Unselected'} message={message??text[empty]}/>:
 files.map((patch,index)=>{
  const key=keys[index]!,{path}=patch,cut=path.lastIndexOf('/')+1
  const hunks=hunksOf(patch),rows=hunks.map(rowsOf),language=patch.language??languageOf(path)
  const flat=rows.flat(),removed=flat.filter(r=>r.kind==='removed'||r.kind==='pair').length,added=flat.filter(r=>r.kind==='added'||r.kind==='pair').length
  const lines=(t:string|null)=>t===null?[]:tokenLines(t,language)[0]??[]
  return <div className="diff-file" key={key}><AccordionItem appearance={appearance} title={<strong className="patch-name">{path.slice(cut)}</strong>} supplement={cut>0?<small {...textProps({variant:'BodySmall'})}>{path}</small>:undefined}
  count={<><span {...textProps({variant:'BodySmall'})} className="increase">+{added}</span> <span {...textProps({variant:'BodySmall'})} className="decrease">−{removed}</span></>}
  actions={reveal&&<button type="button" className="patch-reveal" aria-label={path+' を一覧で表示'} onClick={()=>reveal(path)}>一覧で表示</button>} open={!closed.includes(key)}
  change={o=>{locate({file:index,hunk:-1});set(old=>o?old.filter(x=>x!==key):[...old,key])}}>
  <div className="patch" tabIndex={0} aria-label={path+' の差分'} onFocus={e=>{if(e.target===e.currentTarget)locate({file:index,hunk:-1})}}>
  <CodeGrid columns={split?'split':'unified'} wrap={wrap} numbers={lineNumbers}>
  {hunks.map((h,j)=>{
   const r=rows[j]!,removedCount=r.filter(x=>x.before!==null&&x.kind!=='context').length,addedCount=r.filter(x=>x.after!==null&&x.kind!=='context').length
   return <Fragment key={j}><div className="diff-range" tabIndex={-1} onFocus={()=>locate({file:index,hunk:j})} {...textProps({variant:'MonoMedium'})}>@@ −{h.start[0]},{removedCount} +{h.start[1]},{addedCount} @@</div>
   {split?r.map((x,i)=><Side key={i} row={x} tokens={[lines(x.before),lines(x.after)]} numbers={lineNumbers} highlight={highlight}/>)
    :r.flatMap((x,i)=>x.kind==='pair'?[<Unified key={i+'-'} change="removed" n={[x.left,null]} tokens={lines(x.before)} numbers={lineNumbers} highlight={highlight}/>,<Unified key={i+'+'} change="added" n={[null,x.right]} tokens={lines(x.after)} numbers={lineNumbers} highlight={highlight}/>]
     :[<Unified key={i} change={x.kind as 'context'|'removed'|'added'} n={[x.left,x.right]} tokens={lines(x.kind==='added'?x.after:x.before)} numbers={lineNumbers} highlight={highlight}/>])}
   </Fragment>})}
  </CodeGrid></div></AccordionItem></div>})}</Container></Container></div>
}
function Unified({change,n,tokens,numbers,highlight}:{change:'context'|'removed'|'added';n:[number|null,number|null];tokens:Token[];numbers:boolean;highlight:boolean}){
 const data={'data-change':change==='context'?undefined:change}
 return <div className="code-row">{numbers&&<><LineNumber n={n[0]} data={data}/><LineNumber n={n[1]} data={data}/></>}<span className="code-cell" {...data}><Mark change={change}/><CodeText tokens={tokens} highlight={highlight}/></span></div>
}
/** 左右の一行。片側がない行は空き（Placeholder）を置き、行番号と本文の幅を占める。 */
function Side({row,tokens,numbers,highlight}:{row:Row;tokens:[Token[],Token[]];numbers:boolean;highlight:boolean}){
 const side=(j:0|1)=>{
  const text=j?row.after:row.before,n=j?row.right:row.left
  const change=row.kind==='context'?'context':j?'added':'removed'
  if(text===null)return <span className="code-placeholder" data-side={j?'after':'before'} style={{gridColumn:'span '+(numbers?2:1)}} aria-hidden="true"/>
  const data={'data-change':change==='context'?undefined:change,'data-side':j?'after':'before'}
  return <>{numbers&&<LineNumber n={n} data={data}/>}<span className="code-cell" {...data}><Mark change={change}/><CodeText tokens={tokens[j]} highlight={highlight}/></span></>
 }
 return <div className="code-row">{side(0)}{side(1)}</div>
}
