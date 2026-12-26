import {createContext,useContext} from 'react'
import {symbols,type IconKey,type IconOverrides} from '../../Assets/Icons/symbols.ts'

export const iconVariants=['XXSmall','XSmall','Small','Medium','Large','XLarge','XXLarge'] as const
export type IconVariant=typeof iconVariants[number]
export const IconSet=createContext<IconOverrides>({})
/** 図柄は登録キー（ブランドの差替えを含む）、呼出し側の path、画像のいずれか。path は属性値として描き、HTML として差し込まない。 */
type Glyph={icon:IconKey;source?:never;src?:never}|{source:{path:string;viewBox:string;fill?:string};icon?:never;src?:never}|{src:string;icon?:never;source?:never}
/** 寸法は Variant だけで決め、数値や文字の大きさからは決めない。縦横比を保ち、状態を持たない。label がなければ装飾として読み上げから外す。 */
export function Icon({variant,icon,source,src,label}:Glyph & {variant:IconVariant;label?:string}){
 const paths=useContext(IconSet)
 if(src)return <img className="ds-icon" data-variant={variant} src={src} alt={label??''}/>
 return <svg className="ds-icon" data-variant={variant} data-icon={icon??'custom'} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}
   viewBox={source?.viewBox??"0 0 24 24"} preserveAspectRatio="xMidYMid meet" fill={source?.fill??"none"} stroke={source?.fill?'none':'currentColor'}
   strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
   <path d={source?source.path:icon?paths[icon]??symbols[icon].path:''}/>
 </svg>
}
