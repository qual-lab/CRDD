/** Preview の表示幅の選択肢。閲覧画面（Assets/Viewer の docs.js）の既定の幅と Custom の範囲を写したもので、一致は responsive.test.mjs で確かめる。
 *  Design_System だけを移しても使えるよう、閲覧画面を import せずに持つ。高さは Preview では使わない。 */
export const viewports=[
 {key:'desktop-wide',name:'Desktop Wide',w:1920},
 {key:'desktop',name:'Desktop',w:1440},
 {key:'laptop',name:'Laptop',w:1280},
 {key:'tablet-landscape',name:'Tablet Landscape',w:1024},
 {key:'tablet-portrait',name:'Tablet Portrait',w:768},
 {key:'mobile-large',name:'Mobile Large',w:430},
 {key:'mobile',name:'Mobile',w:390},
 {key:'mobile-compact',name:'Mobile Compact',w:360}
] as const
export const customWidth={min:320,max:3840}
/** 選んだ値から枠の幅を求める。'0' は自動（枠の幅を制限しない）。 */
export function frameWidth(width:string|undefined,custom:string|undefined){
 if(width==='custom'){const w=Number(custom);return Number.isFinite(w)?Math.min(customWidth.max,Math.max(customWidth.min,Math.round(w))):0}
 return viewports.find(v=>v.key===width)?.w??0
}
