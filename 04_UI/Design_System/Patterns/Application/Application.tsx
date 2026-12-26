import type {ReactElement,ReactNode} from 'react'
import {TitleBar} from '../../Components/TitleBar/TitleBar.tsx'
import {FunctionBar,type FunctionItem} from '../../Components/FunctionBar/FunctionBar.tsx'
import {IconButton} from '../../Components/IconButton/IconButton.tsx'
import {BrandImage} from '../../Tokens/brand.tsx'
type Common={
 /** 狭い幅で見せるか。どの幅を狭いとするかは利用側が決めて渡す。 */
 narrow?:boolean
 /** 主領域の名前（読み上げ）。 */
 label?:string|undefined
 children:ReactNode
}
/** Application / Base。上の帯（titleBar）・横の帯（functionBar）・主領域の配置と、狭い幅で横の帯を外すことだけを持つ。各帯の中身は利用側が任意に渡す。 */
export type ApplicationBaseProps=Common&{variant?:'Base';titleBar:ReactNode;functionBar?:ReactNode;titleBarContent?:never;functionBarContent?:never}
/** Workbench の Title Bar に入れる中身。帯そのもの（Title Bar）は Application が組み立てる。 */
export type WorkbenchTitleBarContent={label?:string;leading?:ReactNode;trailing?:ReactNode}
/** Workbench の機能の一覧。広い幅の Function Bar と、狭い幅の Title Bar のメニューを同じ一覧から作る。 */
export type WorkbenchFunctionBarContent={
 label?:string
 items:readonly FunctionItem[]
 secondary?:readonly FunctionItem[]
 /** 本人の入口。広い幅は Function Bar の下端に content を中身とする Icon Button で、狭い幅はメニューの末尾の項目で示す。 */
 profile?:{id:string;label:string;content:ReactElement}
 select:(id:string)=>void
}
/** Application / Workbench。Base の配置を使い、Title Bar・Function Bar・ロゴ（現在のブランド）・狭い幅の機能メニューを組み立てる。 */
export type ApplicationWorkbenchProps=Common&{variant:'Workbench';titleBarContent:WorkbenchTitleBarContent;functionBarContent:WorkbenchFunctionBarContent;titleBar?:never;functionBar?:never}
/** Application。Variant で Base と Workbench を選ぶ（同じ関数）。
 *  Base は画面の外枠として、上の帯・横の帯・主領域（children）の配置と、狭い幅での切替だけを持つ。
 *  PC は横の帯を左端の全高、上の帯を残りの幅の上端に置き、主領域は残りの全体に広げる。narrow のときは横の帯を外して上の帯を全幅にする。
 *  Workbench は Base の配置をそのまま使い、利用側が渡した中身から Title Bar・Function Bar・ロゴを組み立てる。
 *  広い幅のロゴは Function Bar の上端に置き、狭い幅では Function Bar ごと外す（ロゴを Title Bar へ移さない）。機能・管理・本人の入口は狭い幅で Title Bar のメニューから選ぶ。
 *  画面名・権限・業務データ・遷移の判定・幅の閾値は持たない。各バーの外観は各部品が持つ。 */
export function Application(props:ApplicationBaseProps|ApplicationWorkbenchProps){
 const {narrow=false,label,children}=props
 if(props.variant!=='Workbench')return <Frame variant="Base" narrow={narrow} label={label} titleBar={props.titleBar} functionBar={props.functionBar}>{children}</Frame>
 const {titleBarContent:top,functionBarContent:side}=props
 // 広い幅の Function Bar と狭い幅のメニューは同じ項目・現在地・可否・選択の処理から作る。
 const menu=[...side.items,...side.secondary??[],...side.profile?[{id:side.profile.id,label:side.profile.label}]:[]]
 return <Frame variant="Workbench" narrow={narrow} label={label}
  titleBar={<TitleBar narrow={narrow} {...top.label?{label:top.label}:{}} functions={{...side.label?{label:side.label}:{},items:menu,select:side.select}} leading={top.leading} trailing={top.trailing}/>}
  functionBar={<FunctionBar {...side.label?{label:side.label}:{}} logo={<BrandImage variant="Large"/>} items={side.items} secondary={side.secondary??[]} select={side.select}
   profile={side.profile&&<IconButton label={side.profile.label} onClick={()=>side.select(side.profile!.id)}>{side.profile.content}</IconButton>}/>}>
  {children}
 </Frame>
}
/** Base の配置。Workbench も同じ配置・余白を使う。 */
function Frame({variant,narrow,label,titleBar,functionBar,children}:{variant:'Base'|'Workbench';narrow:boolean;label:string|undefined;titleBar:ReactNode;functionBar:ReactNode;children:ReactNode}){
 return <div className="workspace" data-variant={variant} data-narrow={narrow}>
  {titleBar}
  {!narrow&&functionBar}
  <section className="zone-main" aria-label={label}>{children}</section>
 </div>
}
