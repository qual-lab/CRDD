/** 階層の共通モデル。Tree・Tree Grid・Timeline が同じ可視行の配列を直接使い、DOM を後から合わせない。 */
export type TreeNode={id:string;label:string;children?:readonly TreeNode[]|undefined}
/** 表示中の一行。順序・深さ・親・開閉は可視行の配列だけで決まる。 */
export type VisibleRow<N extends TreeNode=TreeNode>={id:string;node:N;depth:number;parent:string|null;expandable:boolean;expanded:boolean;index:number;setSize:number;position:number}
/** 開いている枝だけをたどって可視行を作る。子を持たない行は開閉を持たない。
 *  folds は子の行の代わりに行の下の内容を開閉する行（Tree Item の Base）。 */
export function visibleRows<N extends TreeNode>(roots:readonly N[],expanded:ReadonlySet<string>,folds?:(node:N)=>boolean):VisibleRow<N>[]{
 const out:VisibleRow<N>[]=[]
 const walk=(list:readonly N[],depth:number,parent:string|null)=>list.forEach((node,i)=>{
  const children=(node.children??[]) as readonly N[],expandable=children.length>0||!!folds?.(node),open=expandable&&expanded.has(node.id)
  out.push({id:node.id,node,depth,parent,expandable,expanded:open,index:out.length,setSize:list.length,position:i+1})
  if(open)walk(children,depth+1,node.id)
 })
 walk(roots,0,null)
 return out
}
/** 子を持つすべての行の ID（すべて展開に使う）。 */
export function branchIds(roots:readonly TreeNode[]):string[]{
 const out:string[]=[],walk=(list:readonly TreeNode[])=>{for(const n of list)if(n.children?.length){out.push(n.id);walk(n.children)}}
 walk(roots);return out
}
/** 対象までの祖先の ID（根から順）。見つからなければ空。 */
export function ancestorIds(roots:readonly TreeNode[],id:string):string[]{
 const path:string[]=[]
 const walk=(list:readonly TreeNode[]):boolean=>{for(const n of list){if(n.id===id)return true;path.push(n.id);if(n.children&&walk(n.children))return true;path.pop()}return false}
 return walk(roots)?path:[]
}
/** 可視行の中の移動先。矢印・Home・End は焦点だけを動かし、選択は Enter・Space で行う。
 *  右は閉じた枝を開き、開いた枝では最初の子へ。左は開いた枝を閉じ、それ以外は親へ。 */
export function treeKey(key:string,rows:readonly VisibleRow[],focus:string):{focus?:string;toggle?:string}|null{
 const i=rows.findIndex(r=>r.id===focus),row=rows[i]
 if(!row)return rows[0]?{focus:rows[0].id}:null
 switch(key){
  case 'ArrowDown':return rows[i+1]?{focus:rows[i+1]!.id}:{}
  case 'ArrowUp':return rows[i-1]?{focus:rows[i-1]!.id}:{}
  case 'Home':return {focus:rows[0]!.id}
  case 'End':return {focus:rows.at(-1)!.id}
  case 'ArrowRight':return !row.expandable?{}:!row.expanded?{toggle:row.id}:rows[i+1]?.parent===row.id?{focus:rows[i+1]!.id}:{}
  case 'ArrowLeft':return row.expanded?{toggle:row.id}:row.parent?{focus:row.parent}:{}
  default:return null
 }
}
