import type {TreeMethods as Methods,TreeScope as Scope} from '@ui/Standard/Tree'
import {all,attr,bind,choose,type Definition,equals,event,not,present,raised,solid} from '@crdd/design'
const is=(variant:string)=>equals('variant',variant)
const state=()=>({selected:equals('selected',bind('row.id')),focused:equals('current',bind('row.id')),contains:bind('row.contains')})
/** 行と、行の操作。 */
const each=()=>({of:bind('rows'),as:'row',key:bind('row.id')})
const rows=()=>({each:each(),props:{row:bind('row'),...state(),onSelect:event('choose',bind('row.id')),onToggle:event('toggle',bind('row.id')),onMove:event('go',bind('row.id'),raised(0))}})
const drawn=(at:string)=>({group:[
 {slot:'render',id:'Drawn'+at,when:present('render'),props:{row:bind('row')}},
 {value:choose(not(present('render')),bind('row.node.label'))}
]}) as const
type Start=Pick<Scope,'defaultExpanded'|'selected'>
type Node=Scope['items'][number]
type Line=Scope['rows'][number]
/** 開いている枝だけをたどって、可視行を作る。順序・深さ・親・開閉は、この並びだけで決まる。子を持たない行は開閉を持たない。 */
function visible(roots:readonly Node[],open:readonly string[],folds:readonly string[],trail:readonly string[]):Line[]{
 const out:Line[]=[]
 const walk=(list:readonly Node[],depth:number,parent:string|null):void=>list.forEach((node,i)=>{
  const children=node.children??[],expandable=children.length>0||folds.includes(node.id),expanded=expandable&&open.includes(node.id)
  out.push({id:node.id,node,depth,parent,expandable,expanded,index:out.length,setSize:list.length,position:i+1,contains:expandable&&!expanded&&trail.includes(node.id)})
  if(expanded)walk(children,depth+1,node.id)
 })
 walk(roots,0,null)
 return out
}
/** 対象までの祖先の ID（根から順）。見つからなければ undefined。 */
function ancestors(list:readonly Node[],id:string):string[]|undefined{
 for(const n of list){
  if(n.id===id)return []
  const found=ancestors(n.children??[],id)
  if(found)return [n.id,...found]
 }
 return
}
/** 子を持つすべての行。 */
const branches=(list:readonly Node[]):string[]=>list.flatMap(n=>n.children?.length?[n.id,...branches(n.children)]:[])
export default {
 // 階層の基本。行の安定した ID・親子・深さ・可視の順序・開いている枝・選択・焦点・キーボード操作を持つ。
 // 開閉は利用側が持つ（expanded と onExpandedChange）か、部品の中で持つ（defaultExpanded）。行の内容は利用側が渡し、業務の名前・状態は持たない。
 // Base は行の下の内容を持つ。Rows は、行の描き方と列を置いた側が持ち、開閉・順序・焦点だけをここが持つ。
 kind:'Components',owner:'Tree',
 // 公開入力。Web の型と照合する。
 types:{
  TreeNode:{id:'text',label:'text',children:'TreeNode[]?'},
  VisibleRow:{id:'text',node:'TreeNode',depth:'number',parent:'text|empty',expandable:'boolean',expanded:'boolean',index:'number',setSize:'number',position:'number',contains:'boolean'}
 },
 properties:{
  expanded:'text[]?',
  defaultExpanded:'text[]?',
  label:'text',
  items:'TreeNode[]',
  selected:'text|empty?',
  render:{type:'slot?',properties:{row:'VisibleRow'}},
  empty:'slot?',
  below:{type:'slot?',properties:{row:'VisibleRow'},note:'Base の、開いたときに行の下に出す内容'},
  trail:{type:'text[]?',note:'選択が items の外（行の下の内容の中）にあるときの、その選択の祖先の ID（根から順）。選択が変わると開き、閉じている祖先の行に「選択を含む」印を残す'},
  folds:{type:'text[]?',note:'Base で、子の行がなくても行の下の内容を開閉する行の ID'},
  header:{type:'slot?',note:'Rows の、行より前に置く見出しの行'},
  line:{type:'slot?',properties:{row:'VisibleRow',chosen:'boolean',focused:'boolean',contains:'boolean'},events:{select:{},toggle:{},move:{args:['TreeItem.Way']}},note:'Rows の一行。Tree Item を置き、渡した値と処理をつなぐ'},
  own:{type:'text[]',state:true,initial:({defaultExpanded}:Start)=>defaultExpanded??[],note:'利用側が expanded を渡さない間の、開いている枝'},
  open:{type:'text[]',get:({expanded,own}:Scope)=>expanded??own},
  rows:{type:'VisibleRow[]',get:({items,open,folds,trail}:Scope)=>visible(items,open,folds??[],trail??[])},
  at:{type:'text|empty',state:true,default:null,note:'キーで移した焦点の行'},
  // 焦点の行が可視行から消えたら、選択中の行か先頭へ移す。
  current:{type:'text|empty',get:({rows,at,selected}:Scope)=>(rows.find(r=>r.id===at)??rows.find(r=>r.id===selected)??rows[0])?.id??null},
  seen:{type:'text|empty?',state:true,initial:({selected}:Start)=>selected,note:'祖先を開いたかを確かめ終えた選択'}
 },
 events:{
  onExpandedChange:{optional:true,args:['text[]']},
  onSelect:{args:['text']}
 },
 methods:{
  set:{args:['text[]'],run:({expanded,setOwn,onExpandedChange}:Methods,ids:readonly string[])=>{if(!expanded)setOwn(ids);onExpandedChange?.(ids)}},
  toggle:{args:['text'],run:({open,set}:Methods,id:string)=>set(open.includes(id)?open.filter(x=>x!==id):[...open,id])},
  expandAll:{public:true,note:'すべての枝を開く',run:({items,set}:Methods)=>set(branches(items))},
  collapseAll:{public:true,note:'すべての枝を閉じる',run:({set}:Methods)=>set([])},
  focus:{public:true,note:'焦点の行（最後に選んだ行、なければ選択中の行か先頭の行）へ焦点を移す',run:({variant,rows,current,children}:Methods)=>{
   if(current===null)return
   if(variant==='Rows')children.Container.pick(rows.findIndex(r=>r.id===current));else (variant==='Base'?children.BaseRow(current):children.Row(current))?.focus()
  }},
  choose:{args:['text'],run:({setAt,onSelect}:Methods,id:string)=>{setAt(id);onSelect(id)}},
  // 矢印・Home・End は焦点だけを動かし、選択は Enter・Space で行う。
  go:{args:['text','TreeItem.Way'],run:({variant,rows,setAt,children,afterUpdate}:Methods,id:string,way:string)=>{
   const i=rows.findIndex(r=>r.id===id),next=rows[i+1]
   const to=way==='First'?rows[0]?.id:way==='Last'?rows.at(-1)?.id:way==='Previous'?rows[i-1]?.id:way==='Parent'?rows[i]?.parent:way==='Child'&&next?.parent!==id?undefined:next?.id
   if(!to)return
   setAt(to)
   afterUpdate(()=>{if(variant==='Rows')children.Container.pick(rows.findIndex(r=>r.id===to));else (variant==='Base'?children.BaseRow(to):children.Row(to))?.focus()})
  }},
  // 選択が変わったときだけ、その行が閉じた枝の中にあれば祖先を開く。最初の描画では利用側の開き方を優先し、利用者が後で閉じた枝は開き直さない。
  reveal:{run:({selected,seen,setSeen,rows,items,trail,open,set}:Methods)=>{
   if(selected===seen)return
   setSeen(selected)
   if(!selected||rows.some(r=>r.id===selected))return
   // 選択が items の中にあればその祖先を開き、items の外にあるときだけ利用側が渡した祖先（trail）を開く。
   const path=ancestors(items,selected),up=(path??trail??[]).filter(id=>!open.includes(id))
   if(up.length)set([...open,...up])
  }}
 },
 styles:{
  Primary:{select:{}},
  Base:{},
  Rows:{},
  'Primary, Base, Rows':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",solid("Base.Structural.Foreground.Color"))
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:choose(is('Rows'),'TreeGrid',choose(all(is('Primary'),present('items')),'Tree','None')),label:bind('label'),watch:bind('selected'),onSettled:event('reveal')},appearance:choose(is('Rows'),{Tracks:'Parent',Span:'All',WidthMode:'Fill'},{WidthMode:'Fill'}),children:[
  {value:bind('header')},
  {part:'Empty',of:'@Region',when:not(present('items')),appearance:{Span:'All'},children:[{value:bind('empty')}]},
  // Base の行の下の内容は木の項目ではないため、木は行だけを自身の項目として示し、内容は関連領域として並べる。
  {part:'Owner',of:'@Region',when:all(is('Base'),present('items')),props:{role:'Tree',label:bind('label'),owns:'BaseRow'}},
  {part:'Row',of:'TreeItem.Primary',when:is('Primary'),...rows(),children:[drawn('')]},
  {part:'BaseRow',of:'TreeItem.Base',when:is('Base'),...rows(),slots:{below:[{slot:'below',id:'Under',when:present('below'),props:{row:bind('row')}}],children:[drawn('Base')]}},
  // 行の描き方を、置いた側が持つ。
  {group:[{slot:'line',id:'Given',props:{row:bind('row'),chosen:state().selected,focused:state().focused,contains:state().contains,select:event('choose',bind('row.id')),toggle:event('toggle',bind('row.id')),move:event('go',bind('row.id'),raised(0))}}],when:all(is('Rows'),present('line')),each:each()}
 ]}
} satisfies Definition
