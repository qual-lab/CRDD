// default は固定。ほかのキーと表示名を製品に合わせる。
window.designThemes=Object.freeze({default:"Default",night:"Night",sand:"Sand",slate:"Slate"});
window.designBrands={sample:{name:"見本ブランド"}};
window.defaultBrand="sample";
// 適用先が持つ候補だけを渡す。表示用の「全…」は選択値にしない。
window.designChoice=function(list,current,initial,fixed,all){
 if(!list)return null
 const keys=Object.keys(list)
 const has=k=>Object.hasOwn(list,k)
 if(!keys.length||fixed&&!has(fixed))return {value:'',disabled:true,reason:'利用できる設定がありません'}
 const value=fixed||(has(current)?current:has(initial)?initial:keys.length===1?keys[0]:'')
 return {value,disabled:!!fixed||keys.length===1||!!all,reason:fixed?'この試行は固定':keys.length===1?'候補は1件':all||'',all:!fixed&&keys.length>1&&all||''}
}
