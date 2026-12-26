import {useId,type ReactNode,type KeyboardEvent} from 'react'
import {Container} from '../Container/Container.tsx'
import {textProps} from '../Text/formats.ts'
import './dependency_node.css'
/** Dependency の一つの項目。Container の Card（選べる）を一つの操作面として使い、名称（2行まで）と利用側が渡す補足（Identifier・状態など）を載せる。
 *  選択・Hover・Pressed・Disabled・焦点の描画は Card が持つ。この部品の固有の差は、未選択の後続の枠（選択マークの色 65%・1px）だけ。
 *  配置・配線・後続の判定・項目間の移動は Dependency が持つ。業務の状態名・記号は meta で渡す。 */
export function DependencyNode({label,meta,selected=false,downstream=false,focused=false,select,onKeyDown,state,id,description,disabled=false}:{
 label:string;meta?:ReactNode;selected?:boolean;downstream?:boolean;focused?:boolean;select?:(()=>void)|undefined
 onKeyDown?:((e:KeyboardEvent<HTMLButtonElement>)=>void)|undefined;state?:'hover'|'press'|'focus'|undefined;id?:string|undefined
 /** 読み上げの説明（先行・後続など）。見た目には出さない。 */
 description?:string|undefined;disabled?:boolean}){
 const help=useId()
 return <div className="dependency-node" data-node={id}>
  <Container variant="Card" selectable selected={selected} select={select} disabled={disabled} state={state} label={undefined} height="Fill"
   gap="var(--dependency-node-gap)" padding={{inline:'var(--dependency-node-x)',block:'var(--dependency-node-y)'}}
   emphasis={downstream&&!selected?'var(--dependency-node-active)':undefined}
   control={{tabIndex:focused?0:-1,onKeyDown,describedBy:description?help:undefined,title:label}}>
   {meta!==undefined&&<span {...textProps({variant:'BodySmall'})} className="dependency-node-meta">{meta}</span>}
   <strong {...textProps({variant:'BodyLarge',weight:'Medium'})} className="dependency-node-label">{label}</strong>
   {description&&<span id={help} hidden>{description}</span>}
  </Container>
 </div>
}
