export type Selection = {group:string;ids:string[]}
export function scope(selected:Selection,group:string,visible:string[]){
 const ids=selected.group===group?selected.ids:[]
 const available=new Set(visible)
 const active=ids.filter(id=>available.has(id))
 return {active,hidden:ids.length-active.length}
}
export function choose(previous:Selection,group:string,id:string,multi:boolean):Selection{
 const ids=previous.group===group&&multi?previous.ids:[]
 return {group,ids:ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]}
}
export function bulk(previous:Selection,group:string,visible:string[],all:boolean):Selection{
 const hidden=previous.group===group?previous.ids.filter(x=>!visible.includes(x)):[]
 return {group,ids:all?[...hidden,...visible]:hidden}
}

// 表示母集団が空でもモードの解除は残す。選択済み件数はメニュー項目だけに使う。
export function availability(count:number,on:boolean){
 return {toggleDisabled:count===0&&!on,menuDisabled:count===0}
}
