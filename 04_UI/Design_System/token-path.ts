import {reservedPartWords,partExceptions,states} from './Contracts/attributes.ts'
// 閲覧では正本の ID を区切り文字だけ変えて示す。Variant の補完や名前の読替えはしない。
export function idFor(k:string){
 return k.replaceAll('.','/')
}
/** Part 名に状態・意味・区別の語が入るか。 */
export function reservedPart(part:string){
 return !(partExceptions as readonly string[]).includes(part)&&part.split(/(?=[A-Z])/).some(w=>(reservedPartWords as readonly string[]).includes(w))
}
/** 命名体系に合わない ID を示す。Base は Category/Name/Property、Components・Patterns は Owner/Variant/Part/Property[/State]。Variant 名を状態・意味の語にせず、Part に状態・意味・区別の語を入れない。 */
export function nonconforming(k:string,declared?:{variant:string;part:string;state:string}){
 const p=k.split('.')
 if(p[1]==='Base')return p.length!==5
 if(p[1]!=='Components'&&p[1]!=='Patterns')return false
 if(!declared)return p.length<6||p.length>7
 return !declared.variant||p[3]!==declared.variant||p.length!==(declared.state?7:6)||(states as readonly string[]).includes(declared.variant)||reservedPart(declared.part)
}
export type Branch={label:string;id:string;keys:string[];children:Map<string,Branch>}
export function branchTree(keys:string[],path:(k:string)=>string[]){
 const parents:string[]=[],tree=new Map<string,Branch>()
 for(const k of keys){
  let level=tree,id='branch'
  for(const label of path(k)){
   id+='-'+label
   if(!level.has(label))level.set(label,{label,id,keys:[],children:new Map()})
   const branch=level.get(label)!
   branch.keys.push(k)
   level=branch.children
  }
 }
 function collect(nodes:Map<string,Branch>){
  for(const n of nodes.values())if(n.children.size){parents.push(n.id);collect(n.children)}
 }
 collect(tree)
 return {tree,parents}
}
