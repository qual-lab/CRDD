import {useCallback,useImperativeHandle,useLayoutEffect,useRef,type CSSProperties,type KeyboardEvent,type ReactNode,type Ref} from 'react'
import {Divider} from '../Divider/Divider.tsx'
import {Pressable,nestedControls} from '../../Contracts/pressable.ts'
import './container.css'
import '../ScrollBar/scroll_bar.css'

/** 間隔の段階。None は間隔なし。指定しないときは Variant・領域ごとの既定（Semantic Token）を使う。 */
export const spaces=['None','L1','L2','L3','L4','L5','L6','L7','L8','L9'] as const
export type Space=typeof spaces[number]
/** 段階のほか、親の部品・方式が持つ Semantic Token の変数を渡せる（利用側だけの差）。 */
export type SpaceValue=Space|`var(--${string})`
export type Spacing=SpaceValue|{inline?:SpaceValue;block?:SpaceValue}
export type ContainerVariant='Primary'|'Card'|'Panel'
export type Direction='Horizontal'|'Vertical'
export type Alignment='Start'|'Center'|'End'|'Stretch'|'Baseline'
export type Justify='Start'|'Center'|'End'|'SpaceBetween'
/** Hug は中身に合わせ、Fill は親の残りを埋め、Fixed は size の値に固定する。 */
export type Sizing='Hug'|'Fill'|'Fixed'
export type ScrollAxis='None'|'Vertical'|'Horizontal'|'Both'
/** Hidden はバーを描かないだけで、スクロール自体は止めない。 */
export type ScrollVisibility='Auto'|'Always'|'Hidden'
/** 本文のスクロール位置の取得・復元。復元する契機は利用側が決める。 */
/** 選べる Card の操作面へ渡す入力（焦点の移動・キー操作・読み上げの説明など）。グラフや一覧の知識は持たない。 */
export type CardControl={ref?:Ref<HTMLButtonElement>|undefined;tabIndex?:number|undefined;onKeyDown?:((e:KeyboardEvent<HTMLButtonElement>)=>void)|undefined;describedBy?:string|undefined;title?:string|undefined}
export type ScrollHandle={element:()=>HTMLElement|null;get:()=>[number,number];restore:(position:[number,number])=>void}

type Common={
 variant?:ContainerVariant
 children?:ReactNode
 /** 本文の並べ方。 */
 direction?:Direction;align?:Alignment;justify?:Justify;wrap?:boolean
 gap?:SpaceValue;padding?:Spacing
 headerGap?:SpaceValue;headerPadding?:Spacing;footerGap?:SpaceValue;footerPadding?:Spacing
 /** 見出しの面の色（親の部品・方式が持つ Semantic Token の変数 var(--…)）。指定しないときは Variant の既定（Panel は透明、他は面を敷かない）。 */
 headerBackground?:`var(--${string})`
 /** 見出しの文字の大きさ（Semantic Token）。省略時は置き場所から受け継ぐ。 */
 headerFontSize?:`var(--${string})`
 width?:Sizing;height?:Sizing;size?:{width?:string;height?:string}
 scrollbar?:ScrollVisibility
 scrollRef?:Ref<ScrollHandle>
 /** 複数の領域の位置を利用側が持つ。ID が同じ間は再描画で位置を戻さない。 */
 memory?:Map<string,[number,number]>;scrollId?:string
 /** 領域の名前。スクロールする本文と選べる Card の読み上げに使う。 */
 label?:string|undefined
 /** スクロールする本文の読み上げ名を別の要素（見出しの名前など）の id で示す。label より優先する。 */
 labelledBy?:string|undefined
 as?:'div'|'section'|'article'|'aside'|'li'
 selected?:boolean;select?:(()=>void)|undefined;disabled?:boolean
 /** Viewer の固定見本で状態を示す。 */
 state?:'hover'|'press'|'focus'|undefined
}
/** 選べる Card（既定は選べない）は一つの押せる面で、本文（Content）だけを持つ。見出し・下部・内部のスクロール・子の独立した操作を持たない。選択状態は親が持つ。
 *  型で見出し・下部・スクロールを禁じ、描画では中の部品へ押せる面の中であることを伝える（Identifier はコピーを出さない）。中に操作が置かれたら警告する。
 *  選べない Card（静的）は見出し・下部・子の操作を持て、スクロールは本文に限る。 */
type Props=Common&({selectable?:false;header?:ReactNode;footer?:ReactNode;scroll?:ScrollAxis}|{variant:'Card';selectable:true;header?:never;footer?:never;scroll?:never
 /** 操作面への入力。 */
 control?:CardControl|undefined
 /** 未選択のときの強調の枠の色（CSS の色。利用側の Semantic Token の変数を渡す）。選択中は選択の表示を優先する。 */
 emphasis?:string|undefined})

const value=(v:SpaceValue|undefined)=>v===undefined?undefined:v==='None'?'0px':v.startsWith('var(')?v:'var(--Semantic-Base-Spacing-'+v+'-Size)'
function spacing(style:Record<string,string>,prefix:string,v:Spacing|undefined){
 if(v===undefined)return
 const pair=typeof v==='string'?{inline:v,block:v}:v
 const inline=value(pair.inline),block=value(pair.block)
 if(inline!==undefined)style['--container-'+prefix+'x']=inline
 if(block!==undefined)style['--container-'+prefix+'y']=block
}
const flex={Start:'flex-start',Center:'center',End:'flex-end',Stretch:'stretch',Baseline:'baseline',SpaceBetween:'space-between'} as const

/** 領域を描く入れ物。Primary は余白や枠を足さない素の配置、Card は情報のまとまり、Panel は作業領域。
 *  見出し・下部は与えたときだけ描き、本文との境界は Divider で示す。見出し・下部は固定し、本文だけがスクロールする。 */
export function Container({variant='Primary',header,footer,children,direction,align,justify,wrap=false,gap,padding,headerGap,headerPadding,footerGap,footerPadding,headerBackground,headerFontSize,width,height,size,scroll='None',scrollbar='Auto',scrollRef,memory,scrollId,label,labelledBy,as='div',selectable=false,selected=false,select,disabled=false,state,...rest}:Props){
 const content=useRef<HTMLDivElement>(null)
 useImperativeHandle(scrollRef,()=>({element:()=>content.current,get:()=>[content.current?.scrollLeft??0,content.current?.scrollTop??0],restore:([x,y])=>content.current?.scrollTo(x,y)}),[])
 useLayoutEffect(()=>{const saved=scrollId&&memory?.get(scrollId);if(saved)content.current?.scrollTo(...saved)},[scrollId,memory])
 // 見出し・下部の指定はその領域の要素へ、本文の指定は本文の要素へ置く（他の領域へ届かせない）。
 const vars:Record<string,string>={},head:Record<string,string>={},foot:Record<string,string>={}
 spacing(vars,'',padding);spacing(head,'header-',headerPadding);spacing(foot,'footer-',footerPadding)
 for(const [target,k,v] of [[vars,'gap',gap],[head,'header-gap',headerGap],[foot,'footer-gap',footerGap]] as const){const x=value(v);if(x!==undefined)target['--container-'+k]=x}
 if(headerBackground!==undefined)head['--container-header-background']=headerBackground
 if(headerFontSize!==undefined)head.fontSize=headerFontSize
 const dir=direction??(variant==='Primary'?'Horizontal':'Vertical')
 const body:CSSProperties={...vars as CSSProperties,flexDirection:dir==='Vertical'?'column':'row',alignItems:flex[align??(dir==='Horizontal'?'Center':'Stretch')],...(justify?{justifyContent:flex[justify]}:{}),...(wrap?{flexWrap:'wrap'}:{})}
 const scrolling=scroll!=='None'
 const contentProps={className:'container-content','data-variant':variant,'data-scroll':scroll,'data-scrollbar':scrolling?scrollbar:undefined,
  ...(scrolling?{tabIndex:0,role:'region','aria-labelledby':labelledBy,'aria-label':!labelledBy&&label?label+'の内容':undefined,
   onScroll:(e:React.UIEvent<HTMLElement>)=>{if(scrollId&&memory)memory.set(scrollId,[e.currentTarget.scrollLeft,e.currentTarget.scrollTop])}}:{})}
 const frame={className:'container','data-variant':variant,'data-width':width,'data-height':height,'data-state':state,
  style:{...(size?.width?{inlineSize:size.width}:{}),...(size?.height?{blockSize:size.height}:{})}}
 const areas=header!==undefined||footer!==undefined
 const inner=areas?<>
  {header!==undefined&&<><div className="container-header" style={head as CSSProperties}>{header}</div><Divider/></>}
  <div ref={content} {...contentProps} style={body}>{children}</div>
  {footer!==undefined&&<><Divider/><div className="container-footer" style={foot as CSSProperties}>{footer}</div></>}
 </>:children
 const Tag=as
 // 選べる Card は押せる面として描く。中に区画や別の操作を置かない（型で見出し・下部・スクロールを禁じる）。
 if(variant==='Card'&&selectable){
  const {control,emphasis}=rest as {control?:CardControl;emphasis?:string}
  const props={...frame,'data-selectable':true,'aria-pressed':selected,'aria-label':label,disabled,onClick:select,
   tabIndex:control?.tabIndex,onKeyDown:control?.onKeyDown,'aria-describedby':control?.describedBy,title:control?.title,'data-emphasis':emphasis===undefined?undefined:true}
  return <SelectableCard props={props} control={control?.ref} style={{...frame.style,...body,...(emphasis===undefined?{}:{'--card-emphasis':emphasis} as CSSProperties)}}>{children}</SelectableCard>
 }
 return areas?<Tag {...frame} data-areas>{inner}</Tag>:<Tag {...frame} ref={content as never} {...contentProps} className="container container-content" style={{...frame.style,...body}}>{children}</Tag>
}
/** 選べる Card の押せる面。中の部品へ押せる面の中であることを伝え、別の操作・入力が置かれたら利用側の誤りとして警告する。 */
function SelectableCard({props,control,style,children}:{props:Record<string,unknown>;control:Ref<HTMLButtonElement>|undefined;style:CSSProperties;children:ReactNode}){
 const own=useRef<HTMLButtonElement|null>(null)
 useLayoutEffect(()=>{
  const nested=own.current?.querySelector(nestedControls)
  if(nested)console.error('選べる Card の中に別の操作は置けません: '+nested.outerHTML.slice(0,80))
 })
 const ref=useCallback((node:HTMLButtonElement|null)=>{
  own.current=node
  if(typeof control==='function')control(node)
  else if(control)(control as {current:HTMLButtonElement|null}).current=node
 },[control])
 return <button type="button" {...props} ref={ref} className="container container-content" style={style}><Pressable.Provider value>{children}</Pressable.Provider></button>
}
