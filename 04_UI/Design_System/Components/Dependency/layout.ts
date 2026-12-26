/** Dependency の配置と配線の計算。座標・段・経路は動的な値であり、Token にしない（寸法の基準だけが Token）。 */
export type DependencyLink=readonly [string,string]
export type Place={id:string;x:number;y:number;rank:number}
export type Geometry={nodes:Place[];width:number;height:number;w:number;h:number;vertical:boolean}
/** 段：同じ範囲の先行の最大段＋1（循環は 0）。先行がなく後続がある項目は、後続の最小段の直前へ寄せる。 */
export function ranks(ids:readonly string[],links:readonly DependencyLink[]){
 const pre=new Map(ids.map(id=>[id,[] as string[]])),next=new Map(ids.map(id=>[id,[] as string[]]))
 for(const [a,b] of links)if(pre.has(a)&&pre.has(b)){pre.get(b)!.push(a);next.get(a)!.push(b)}
 const rank=new Map<string,number>(),visiting=new Set<string>()
 const of=(id:string):number=>{if(rank.has(id))return rank.get(id)!;if(visiting.has(id))return 0;visiting.add(id)
  const r=pre.get(id)!.length?Math.max(...pre.get(id)!.map(p=>of(p)+1)):0;visiting.delete(id);rank.set(id,r);return r}
 ids.forEach(of)
 for(const id of ids)if(!pre.get(id)!.length&&next.get(id)!.length)rank.set(id,Math.max(rank.get(id)!,Math.min(...next.get(id)!.map(n=>rank.get(n)!))-1))
 return {rank,pre,next}
}
/** 上流（先行をたどる）・下流（後続をたどる）の集合。 */
export function chain(start:string,map:Map<string,string[]>){
 const out=new Set<string>(),stack=[...(map.get(start)??[])]
 while(stack.length){const id=stack.pop()!;if(out.has(id))continue;out.add(id);stack.push(...(map.get(id)??[]))}
 return out
}
/** 経路として強調する辺。選択の上流の中の辺と、選択から下流へ向かう辺。合流の別の先行（上流でない）からの辺は強調しない。 */
export function onPath(from:string,to:string,selected:string,up:Set<string>,down:Set<string>){
 return up.has(from)&&(up.has(to)||to===selected)||(from===selected||down.has(from))&&down.has(to)
}
export function geometry(ids:readonly string[],links:readonly DependencyLink[],available:number,vertical:boolean,size:{w:number;h:number}):Geometry{
 const {rank}=ranks(ids,links),levels=Math.max(0,...[...rank.values()])+1
 let w=size.w,h=size.h
 if(vertical){w=Math.min(size.w,Math.max(144,Math.floor((available-64)/2)));h=w<180?size.h+14:size.h}
 if(levels<=1&&ids.length){
  const per=Math.max(1,Math.floor((available-10)/(w+20)))
  const nodes=ids.map((id,i)=>({id,rank:0,x:15+(i%per)*(w+20),y:16+Math.floor(i/per)*(h+16)}))
  return {nodes,w,h,vertical,width:Math.max(...nodes.map(n=>n.x))+w+15,height:Math.max(...nodes.map(n=>n.y))+h+16}
 }
 const byRank=Array.from({length:levels},(_,r)=>ids.filter(id=>rank.get(id)===r)),most=Math.max(1,...byRank.map(l=>l.length))
 const dx=vertical?w+Math.min(86,Math.max(18,available-2*w-80)):Math.max(w+66,Math.min(w+100,Math.floor((available-60-w)/Math.max(1,levels-1))))
 const dy=vertical?h+46:h+36
 const nodes:Place[]=[]
 byRank.forEach((list,r)=>list.forEach((id,i)=>{const off=(most-list.length)/2
  nodes.push(vertical?{id,rank:r,x:22+(i+off)*dx,y:24+r*dy}:{id,rank:r,x:22+r*dx,y:24+(i+(r?off:0))*dy})}))
 return {nodes,w,h,vertical,width:Math.max(...nodes.map(n=>n.x))+w+22,height:Math.max(...nodes.map(n=>n.y))+h+24}
}
/** 直角に曲がる線。角は丸め、合流する線は終点を横（縦配置）または縦（横配置）にずらす。 */
export function route(a:Place,b:Place,g:Geometry,index:number,count:number){
 const shift=(index-(count-1)/2)*(g.vertical?54:34)
 if(g.vertical){
  const x=a.x+g.w/2,y=a.y+g.h,u=b.x+g.w/2+shift,v=b.y-2,mid=(y+v)/2,r=Math.min(9,Math.abs(u-x)/2,(v-y)/4)
  if(Math.abs(u-x)<1)return `M${x} ${y} L${u} ${v}`
  const s=Math.sign(u-x)
  return `M${x} ${y} L${x} ${mid-r} Q${x} ${mid} ${x+s*r} ${mid} L${u-s*r} ${mid} Q${u} ${mid} ${u} ${mid+r} L${u} ${v}`
 }
 const x=a.x+g.w,y=a.y+g.h/2,u=b.x-2,v=b.y+g.h/2+shift,mid=(x+u)/2,r=Math.min(9,Math.abs(v-y)/2,(u-x)/4)
 if(Math.abs(v-y)<1)return `M${x} ${y} L${u} ${v}`
 const s=Math.sign(v-y)
 return `M${x} ${y} L${mid-r} ${y} Q${mid} ${y} ${mid} ${y+s*r} L${mid} ${v-s*r} Q${mid} ${v} ${mid+r} ${v} L${u} ${v}`
}
