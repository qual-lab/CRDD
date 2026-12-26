import {createContext,useContext,type ReactNode} from 'react'
import {IconSet,Icon,type IconVariant} from '../Components/Icon/Icon.tsx'
import {Image} from '../Components/Image/Image.tsx'
import {brands,defaultBrand} from '../Themes/modes.ts'
export const BrandContext=createContext(defaultBrand)
export function useBrand(){return useContext(BrandContext)}
export const ThemeContext=createContext('')
export function BrandScope({id,theme,children}:{id:string;theme?:string;children:ReactNode}){
 const value=brands[id],current=theme??value?.defaultTheme??''
 if(!value||value.reason)return <p role="status">{value?.reason||'利用できる設定がありません'}</p>
 return <BrandContext.Provider value={id}><ThemeContext.Provider value={current}><IconSet.Provider value={{...value.icons,...value.themes[current]?.icons}}>{children}</IconSet.Provider></ThemeContext.Provider></BrandContext.Provider>
}
/** ブランド定義から素材の所在と名前を解決する。描画はしない。テーマが素材を持てばそれを使う。 */
export function useBrandAsset(kind:'logo'|'image'='logo'){
 const id=useBrand(),b=brands[id]!,theme=useContext(ThemeContext)
 const src=new URL('../Assets/Brands/'+id+'/'+(b.themes[theme]?.[kind]??b[kind]),document.querySelector<HTMLScriptElement>('script[src$="/system.js"]')!.src).href
 return {src,name:b.name}
}
/** 解決した素材を描く。正方形の印は Icon の Variant で、横長・任意寸法の素材は Image の寸法で描く。 */
export function BrandImage({kind='logo',...shape}:{kind?:'logo'|'image'}&({variant:IconVariant}|{width:number|string;height?:number|string})){
 const {src,name}=useBrandAsset(kind)
 return 'variant' in shape?<Icon variant={shape.variant} src={src} label={name}/>:<Image variant="Contain" src={src} alt={name} width={shape.width} height={shape.height}/>
}
