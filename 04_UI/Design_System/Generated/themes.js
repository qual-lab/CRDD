window.designThemes={"default":"Default","cosmos":"Cosmos","holographic":"Holographic","snow":"Snow White","sky":"Clear Sky","lagoon":"Deep Lagoon"};window.designBrands={"crdd":{"name":"CRDD Workbench","logo":"crdd.jpg","image":"crdd-small.jpg","icons":{},"defaultTheme":"default","themes":{"default":{"name":"Default","source":"default"},"cosmos":{"name":"Cosmos","source":"cosmos"},"holographic":{"name":"Holographic","source":"holographic"},"snow":{"name":"Snow White","source":"snow"},"sky":{"name":"Clear Sky","source":"sky"},"lagoon":{"name":"Deep Lagoon","source":"lagoon"}},"mark":"#46D2FF","family":["Noto Sans JP","Noto Sans CJK JP","Yu Gothic UI","Hiragino Sans","system-ui","sans-serif"],"reason":""}};window.defaultBrand="crdd";
// 適用先が持つ候補だけを渡す。表示用の「全…」は選択値にしない。
window.designChoice=function(list,current,initial,fixed,all){
 if(!list)return null
 const keys=Object.keys(list)
 const has=k=>Object.hasOwn(list,k)
 if(!keys.length||fixed&&!has(fixed))return {value:'',disabled:true,reason:'利用できる設定がありません'}
 const value=fixed||(has(current)?current:has(initial)?initial:keys.length===1?keys[0]:'')
 return {value,disabled:!!fixed||keys.length===1||!!all,reason:fixed?'この試行は固定':keys.length===1?'候補は1件':all||'',all:!fixed&&keys.length>1&&all||''}
}
