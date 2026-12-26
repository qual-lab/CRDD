import {useState,type ReactNode} from 'react'
import {Icon} from '../Icon/Icon.tsx'
export const imageVariants=['Contain','Cover'] as const
export type ImageVariant=typeof imageVariants[number]
/** 原寸（画像そのものの画素の幅・高さ）。 */
export type NaturalSize={width:number;height:number}
/** Variant は収め方で、Contain は全体を枠に収め、Cover は枠を埋めてはみ出しを切り取る。任意の寸法で描き、装飾（角丸・枠・背景・影・余白）は親が決める。読込に失敗したら同じ領域に欠損の図柄を出し、代替文を名前とする。親が fallback を渡したらそれを出す。src を変えれば表示し直す。
 *  読み込めたら原寸（natural）を、失敗したら failed を利用側へ知らせる（拡大・縮小・位置は Image Viewer などの利用側が持つ）。 */
export function Image({variant,src,alt,width='100%',height='auto',fallback,natural,failed}:{variant:ImageVariant;src:string;alt:string;width?:number|string|undefined;height?:number|string|undefined;fallback?:ReactNode;natural?:((size:NaturalSize)=>void)|undefined;failed?:(()=>void)|undefined}){
 const [bad,fail]=useState('')
 if(src&&src!==bad)return <img className="ds-image" data-variant={variant} style={{width,height}} alt={alt} src={src} onLoad={e=>natural?.({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})} onError={()=>{fail(src);failed?.()}}/>
 return fallback??<span className="ds-image" data-variant={variant} data-missing="true" role="img" aria-label={alt||'画像を表示できません'} title={alt||undefined} style={{width,height}}><Icon variant="Medium" icon="image-missing"/></span>
}
