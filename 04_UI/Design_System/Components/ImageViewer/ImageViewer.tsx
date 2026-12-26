import {useImperativeHandle,useRef,useState,type Ref} from 'react'
import {Image,type NaturalSize} from '../Image/Image.tsx'
import {StateView} from '../StateView/StateView.tsx'
import {usePanZoom,type PanZoomHandle,type ZoomState} from '../../Contracts/usePanZoom.ts'
import type {PanZoomView} from '../../Contracts/panzoom.ts'
import './image_viewer.css'
export type {PanZoomHandle as ImageViewerHandle,ZoomState,PanZoomView}
/** 倍率の範囲（百分率）。原寸が 100%。最小は 10% と全体表示の小さい方、最大は 800%。全体表示は原寸を超えない。 */
export const imageZoom={min:10,max:800,fitCap:100} as const
/** 表示できない理由。Unselected は未選択、Loading は読込中、Error は取得不能。src があり読み込めれば Default。 */
export type ImageViewerState='Unselected'|'Loading'|'Error'
/** 画像を中央に置き、全体表示（Fit）・原寸・移動（Pan）・拡大縮小（Zoom）で細部を見る。初期は全体表示。
 *  倍率の操作帯（Zoom Control など）は持たず、control の入口と zoom の通知で外部から使う。市松の背景（透過の確認）は checker で切り替える。
 *  移動はドラッグ・一本指、拡縮は焦点中のホイール・二本指・＋／−（基準はポインター・指の中心、ボタンは表示の中央）、ダブルクリック／ダブルタップで原寸と全体表示を切り替える。矢印キーは移動。
 *  ページのスクロールとブラウザーの拡大は奪わない（ホイールは焦点があるときだけ、Ctrl を伴うホイールはブラウザーに任せる）。 */
export function ImageViewer({src,alt,state,checker=false,control,zoom,initial,view,label='画像'}:{src:string|null;alt:string;state?:ImageViewerState|undefined;checker?:boolean;control?:Ref<PanZoomHandle>|undefined;zoom?:((z:ZoomState)=>void)|undefined;initial?:PanZoomView|undefined;view?:((v:PanZoomView)=>void)|undefined;label?:string}){
 const box=useRef<HTMLDivElement>(null)
 const [size,measure]=useState<{src:string;size:NaturalSize}|null>(null),[failed,fail]=useState<string|null>(null)
 const content=size&&size.src===src?size.size:null
 const pz=usePanZoom(box,{content,min:imageZoom.min,max:imageZoom.max,fitCap:imageZoom.fitCap,center:true,arrows:true,initial,change:(v,z)=>{view?.(v);zoom?.(z)}})
 useImperativeHandle(control,()=>pz.handle)
 const shown=state??(!src?'Unselected':failed===src?'Error':content?undefined:'Loading')
 const {layout}=pz
 return <div className="image-view" data-checker={checker} data-state={shown?.toLowerCase()}>
  <div className="image-view-canvas" ref={box} tabIndex={shown?-1:0} role="region" aria-label={label+'（'+alt+'）'} aria-roledescription="画像の表示" {...(shown?{}:pz.events)} onDragStart={e=>e.preventDefault()}>
   {src&&shown!=='Error'&&shown!=='Unselected'&&<div className="image-view-stage" style={{width:layout.stage.width,height:layout.stage.height}}>
    <div className="image-view-frame" style={{left:layout.offset[0],top:layout.offset[1],width:content?layout.size.width:undefined,height:content?layout.size.height:undefined}} data-loading={!content||undefined}>
     <Image variant="Contain" src={src} alt={alt} width={content?'100%':'auto'} height={content?'100%':'auto'} natural={s=>{measure({src,size:s});fail(null)}} failed={()=>fail(src)}/>
    </div></div>}
  </div>
  {shown&&<div className="image-view-state"><StateView kind={shown==='Error'?'Failure':shown} message={shown==='Error'?'画像を取得できません。':shown==='Loading'?'画像を読み込んでいます。':'表示する画像を選択してください。'}/></div>}
 </div>
}
