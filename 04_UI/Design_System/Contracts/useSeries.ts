import {useLayoutEffect,useState,type RefObject} from 'react'
import {assignSeriesColors,syntaxColors,syntaxRoles,type Series} from './series.ts'
/** キー色の Semantic Token（CSS の値）。 */
export const keyColorVariable='--Semantic-Base-Data-Primary-Color'
/** CSS の色を #RRGGBB にする（oklch・color-mix なども描画して 8bit で読む）。 */
export function toHex(css:string):string|null{
 const c=document.createElement('canvas');c.width=c.height=1
 const g=c.getContext('2d',{willReadFrequently:true});if(!g||!css)return null
 g.fillStyle='#000';g.fillStyle=css.trim();g.fillRect(0,0,1,1)
 const [r,gg,b]=g.getImageData(0,0,1,1).data
 return '#'+[r,gg,b].map(v=>(v??0).toString(16).padStart(2,'0')).join('').toUpperCase()
}
/** 描画面の色。要素から親へたどり、最初に色を持つ背景を使う（無ければ作業領域の地色）。 */
export function surfaceOf(el:Element):string|null{
 for(let n:Element|null=el;n;n=n.parentElement){const bg=getComputedStyle(n).backgroundColor;if(bg&&!/^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$|^transparent$/.test(bg)){const h=toHex(bg);if(h)return h}}
 return toHex(getComputedStyle(el).getPropertyValue('--Semantic-Base-Structural-Canvas-Color'))
}
/** キー色と描画面を読み、テーマ（.system の data-mode・data-brand）が変わったら読み直す。 */
function useKeyAndSurface(ref:RefObject<Element|null>){
 const [pair,setPair]=useState<[string,string]|null>(null)
 useLayoutEffect(()=>{
  const el=ref.current;if(!el)return
  const read=()=>{const k=toHex(getComputedStyle(el).getPropertyValue(keyColorVariable)),s=surfaceOf(el);setPair(k&&s?[k,s]:null)}
  read()
  const root=el.closest('.system')??document.documentElement
  const mo=new MutationObserver(read);mo.observe(root,{attributes:true,attributeFilter:['data-mode','data-brand','class','style']})
  return ()=>mo.disconnect()
 },[ref])
 return pair
}
/** 部品の置かれたテーマのキー色と描画面から、系列 ID ごとの色を決める（調整後 D3）。 */
export function useSeriesColors(ref:RefObject<Element|null>,domain:readonly string[],series:readonly Series[]){
 const pair=useKeyAndSurface(ref)
 return pair?assignSeriesColors(pair[0],pair[1],domain,series):Object.fromEntries(series.map(s=>[s.id,s.color??'currentColor']))
}
/** 構文の色を CSS 変数（--syntax-keyword など）で返す。コメントは Muted を使う。 */
export function useSyntaxColors(ref:RefObject<Element|null>):Record<string,string>{
 const pair=useKeyAndSurface(ref)
 if(!pair)return {}
 const c=syntaxColors(pair[0],pair[1])
 return Object.fromEntries(syntaxRoles.map(r=>['--syntax-'+r,c[r]]))
}
