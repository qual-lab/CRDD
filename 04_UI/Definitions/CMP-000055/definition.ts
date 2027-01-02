import {all,any,attr,bind,choose,concat,type Definition,equals,event,not,present,raised,solid,str,style} from '@crdd/design'
import type {DependencyDirection,DependencyMethods as Methods,DependencyScope as Scope,DependencyView,Place,Plan} from '@ui/Standard/Dependency'
type Link={readonly from:string;readonly to:string}
/** ある項目から、つながりをたどって届く項目。 */
function reach(start:string,step:(id:string)=>readonly string[]):string[]{
 const found=new Set<string>(),rest=[...step(start)]
 for(let id=rest.pop();id!==undefined;id=rest.pop())if(!found.has(id)){found.add(id);rest.push(...step(id))}
 return [...found]
}
/** 段は、同じ範囲の先行の最大段＋1（循環は 0）。先行がなく後続がある項目は、後続の最小段の直前へ寄せる。 */
function ranked(ids:readonly string[],links:readonly Link[]){
 const before=(id:string)=>links.filter(l=>l.to===id&&ids.includes(l.from)).map(l=>l.from),after=(id:string)=>links.filter(l=>l.from===id&&ids.includes(l.to)).map(l=>l.to),
  rank=new Map<string,number>(),open=new Set<string>()
 const of=(id:string):number=>{
  const known=rank.get(id)
  if(known!==undefined)return known
  if(open.has(id))return 0
  open.add(id)
  const r=Math.max(0,...before(id).map(x=>of(x)+1))
  open.delete(id);rank.set(id,r)
  return r
 }
 ids.forEach(of)
 for(const id of ids)if(!before(id).length&&after(id).length)rank.set(id,Math.max(of(id),Math.min(...after(id).map(of))-1))
 return rank
}
/** 項目の位置。width・height は一項目の標準の大きさで、縦の向きでは、狭い幅に2つ並ぶ幅まで詰める。 */
function arranged(ids:readonly string[],links:readonly Link[],available:number,vertical:boolean,width:number,height:number):Plan{
 const rank=ranked(ids,links),levels=Math.max(0,...rank.values())+1,
  w=vertical?Math.min(width,Math.max(144,Math.floor((available-64)/2))):width,h=vertical&&w<180?height+14:height
 if(levels<=1){
  const per=Math.max(1,Math.floor((available-10)/(w+20))),nodes=ids.map((id,i)=>({id,rank:0,x:15+i%per*(w+20),y:16+Math.floor(i/per)*(h+16)}))
  return {nodes,w,h,width:Math.max(0,...nodes.map(n=>n.x))+w+15,height:Math.max(0,...nodes.map(n=>n.y))+h+16}
 }
 const rows=Array.from({length:levels},(_,r)=>ids.filter(id=>rank.get(id)===r)),most=Math.max(1,...rows.map(l=>l.length)),
  dx=vertical?w+Math.min(86,Math.max(18,available-2*w-80)):Math.max(w+66,Math.min(w+100,Math.floor((available-60-w)/Math.max(1,levels-1)))),dy=vertical?h+46:h+36,
  nodes=rows.flatMap((list,r)=>list.map((id,i)=>{
   const off=(most-list.length)/2
   return vertical?{id,rank:r,x:22+(i+off)*dx,y:24+r*dy}:{id,rank:r,x:22+r*dx,y:24+(i+(r?off:0))*dy}
  }))
 return {nodes,w,h,width:Math.max(...nodes.map(n=>n.x))+w+22,height:Math.max(...nodes.map(n=>n.y))+h+24}
}
/** 直角に曲がる線と、終点の矢じり。角は丸め、合流する線は終点を横（縦の向き）か縦（横の向き）にずらす。 */
function route(a:Place,b:Place,{w,h}:Plan,vertical:boolean,index:number,count:number){
 const shift=(index-(count-1)/2)*(vertical?54:34)
 if(vertical){
  const x=a.x+w/2,y=a.y+h,u=b.x+w/2+shift,v=b.y-2,mid=(y+v)/2,r=Math.min(9,Math.abs(u-x)/2,(v-y)/4),s=Math.sign(u-x)
  return {tip:[u-4,v-9,u,v+1,u+4,v-9],path:Math.abs(u-x)<1?`M${x} ${y} L${u} ${v}`:`M${x} ${y} L${x} ${mid-r} Q${x} ${mid} ${x+s*r} ${mid} L${u-s*r} ${mid} Q${u} ${mid} ${u} ${mid+r} L${u} ${v}`}
 }
 const x=a.x+w,y=a.y+h/2,u=b.x-2,v=b.y+h/2+shift,mid=(x+u)/2,r=Math.min(9,Math.abs(v-y)/2,(u-x)/4),s=Math.sign(v-y)
 return {tip:[u-9,v-4,u+1,v,u-9,v+4],path:Math.abs(v-y)<1?`M${x} ${y} L${u} ${v}`:`M${x} ${y} L${mid-r} ${y} Q${mid} ${y} ${mid} ${y+s*r} L${mid} ${v-s*r} Q${mid} ${v} ${mid+r} ${v} L${u} ${v}`}
}
export default {
 kind:'Components',owner:'Dependency',
 types:{
  DependencyDirection:['auto','vertical','horizontal'],
  LinkDirection:['in','out'],
  DependencyItem:{id:'text',label:'text',meta:'slot?'},
  DependencyLink:{from:'text',to:'text'},
  // 範囲の外にある依存。in は相手が先行、out は相手が後続。文言（相手の所属と ID）は利用側が渡す。
  ExternalLink:{id:'text',direction:'LinkDirection',text:'text',go:'event'},
  // 位置と倍率。scale は 1 が原寸。
  DependencyView:{x:'number',y:'number',scale:'number',fit:'boolean'},
  Place:{id:'text',x:'number',y:'number',rank:'number'},
  Plan:{nodes:'Place[]',width:'number',height:'number',w:'number',h:'number'},
  Card:{id:'text',label:'text',meta:'slot?',before:'text[]',after:'text[]',x:'number',y:'number',downstream:'boolean'},
  Wire:{id:'text',path:'text',tip:'number[]',mark:'text?'}
 },
 properties:{
  memoryId:{type:'text?',note:'位置・倍率・向きを覚える名前。閉じて開き直しても、同じ名前の値から続ける'},
  label:'text',
  items:'DependencyItem[]',
  edges:{type:'DependencyLink[]',note:'依存だけを渡す。関連の参照は配線しない'},
  selected:'text|empty?',
  external:{type:'ExternalLink[]',default:[]},
  initialDirection:{type:'DependencyDirection',default:'auto',note:'最初の配置の向き。以後は利用者が切り替える'},
  focusLabels:{type:'text[]?',note:'「選択へ」の文言（表示に含まれるとき・含まれないとき）'},
  pathOnly:{type:'boolean',default:false,note:'選択の経路の項目だけを表示する。解除すると、前の位置と倍率へ戻す'},
  empty:'slot?',
  legend:{type:'text[]|empty?',note:'凡例の文言（選択の経路・そのほか）。null は凡例を出さない'},
  zoomTools:{type:'boolean',default:true,note:'内部に倍率の操作を置くか。外から操作するときは false にし、公開の処理と onZoomChange を使う'},
  // 状態。
  direction:{type:'DependencyDirection',state:true,initial:({initialDirection}:Pick<Scope,'initialDirection'>)=>initialDirection,remember:'memoryId'},
  seen:{type:'DependencyView|empty',state:true,default:null,remember:'memoryId'},
  scale:{type:'number',state:true,default:1},
  zoom:{type:'ZoomControl.ZoomState?',state:true},
  width:{type:'number',state:true,default:0},
  active:{type:'text?',state:true},
  pending:{type:'text?',state:true},
  ownFocus:{type:'text?',get:({focusLabels}:Scope)=>focusLabels?.[0]},
  otherFocus:{type:'text?',get:({focusLabels}:Scope)=>focusLabels?.[1]},
  pathText:{type:'text?',get:({legend}:Scope)=>legend?.[0]},
  restText:{type:'text?',get:({legend}:Scope)=>legend?.[1]},
  // 段と経路。
  ids:{type:'text[]',get:({items}:Scope)=>items.map(i=>i.id)},
  current:{type:'text?',get:({selected,ids}:Scope)=>selected&&ids.includes(selected)?selected:undefined},
  up:{type:'text[]',get:({current,edges,ids}:Scope)=>current?reach(current,x=>edges.filter(e=>e.to===x&&ids.includes(e.from)).map(e=>e.from)):[]},
  down:{type:'text[]',get:({current,edges,ids}:Scope)=>current?reach(current,x=>edges.filter(e=>e.from===x&&ids.includes(e.to)).map(e=>e.to)):[]},
  // 経路の表示は、選択・上流・下流と、下流の合流に必要な先行。
  visible:{type:'text[]',get:({pathOnly,current,up,down,ids,edges}:Scope)=>{
   if(!pathOnly||!current)return ids
   const kept=new Set([current,...up,...down,...edges.filter(e=>down.includes(e.to)).map(e=>e.from)])
   return ids.filter(x=>kept.has(x))
  }},
  links:{type:'DependencyLink[]',get:({edges,visible}:Scope)=>edges.filter(e=>visible.includes(e.from)&&visible.includes(e.to))},
  narrow:{type:'boolean',get:({width}:Scope)=>width>0&&width<1020,note:'自動の向きは、描く領域の幅が 1020px 未満で縦、それ以上で横'},
  vertical:{type:'boolean',get:({direction,narrow}:Scope)=>direction==='vertical'||direction==='auto'&&narrow},
  plan:{type:'Plan',get:({visible,links,width,vertical,styles}:Scope)=>arranged(visible,links,width||1020,vertical,styles.Node.Width,styles.Node.Height)},
  cards:{type:'Card[]',get:({items,plan,links,down}:Scope)=>{
   const named=(id:string)=>items.find(x=>x.id===id)?.label??id
   return items.flatMap(({id,label,meta})=>{
    const at=plan.nodes.find(n=>n.id===id)
    return at?[{id,label,meta,x:at.x,y:at.y,downstream:down.includes(id),
     before:links.filter(l=>l.to===id).map(l=>named(l.from)),after:links.filter(l=>l.from===id).map(l=>named(l.to))}]:[]
   })
  }},
  wires:{type:'Wire[]',get:({links,plan,vertical,current,up,down}:Scope)=>links.map(({from,to})=>{
   const into=links.filter(l=>l.to===to),
    // 選択の上流の中の線と、選択から下流へ向かう線。合流の別の先行からの線は強調しない。
    on=!!current&&(up.includes(from)&&(up.includes(to)||to===current)||(from===current||down.includes(from))&&down.includes(to))
   return {id:`${from}>${to}`,mark:on?'Highlighted':undefined,...route(plan.nodes.find(n=>n.id===from)!,plan.nodes.find(n=>n.id===to)!,plan,vertical,into.findIndex(l=>l.from===from),into.length)}
  })},
  start:{type:'number[]',get:({pathOnly,seen,scale}:Scope)=>pathOnly?[0,0,scale]:seen?[seen.x,seen.y,seen.scale]:[0,0,1]},
  shown:{type:'boolean',get:({current,visible}:Scope)=>!!current&&visible.includes(current)},
  entry:{type:'text?',get:({active,visible,current}:Scope)=>active&&visible.includes(active)?active:current??visible[0],note:'Tab で入る項目'}
 },
 events:{
  onSelect:{args:['text']},
  reveal:{optional:true,note:'選択した項目が表示に含まれないとき、利用側が絞り込みの解除や親の展開を行う。渡さないときは「選択へ」を無効にする'},
  onZoomChange:{optional:true,args:['ZoomControl.ZoomState']},
  activate:{optional:true,note:'焦点かポインターが図に入った。外の倍率の操作の対象を切り替えるときに使う'}
 },
 methods:{
  zoomTo:{public:true,args:['number'],note:'倍率を百分率で決める',run:({children}:Methods,to:number)=>children.Canvas.zoomTo(to)},
  step:{public:true,args:['ZoomControl.ZoomStep'],note:'倍率を一段変える',run:({children}:Methods,by:1|-1)=>children.Canvas.step(by)},
  fit:{public:true,note:'全体表示にする',run:({children}:Methods)=>children.Canvas.fit()},
  actual:{public:true,note:'原寸にする',run:({children}:Methods)=>children.Canvas.actual()},
  view:{public:true,returns:'DependencyView',note:'今の表示範囲',run:({children,scale}:Methods)=>{
   const [x=0,y=0,now=scale,fit=0]=children.Canvas.view()
   return {x,y,scale:now,fit:fit>0}
  }},
  restore:{public:true,args:['DependencyView'],note:'view で得た表示範囲へ戻す',run:({children}:Methods,to:DependencyView)=>children.Canvas.restore([to.x,to.y,to.scale,to.fit?1:0])},
  // 経路だけの表示の間は、戻すための位置を書き換えない。
  moved:{args:['number','number','number','boolean'],run:({pathOnly,setSeen,setScale}:Methods,x:number,y:number,scale:number,fit:boolean)=>{
   setScale(scale)
   if(!pathOnly)setSeen({x,y,scale,fit})
  }},
  zoomed:{args:['number','number','number','boolean'],run:({setZoom,onZoomChange}:Methods,value:number,min:number,max:number,fit:boolean)=>{
   setZoom({value,min,max,fit})
   onZoomChange?.({value,min,max,fit})
  }},
  measured:{args:['number'],run:({setWidth}:Methods,to:number)=>setWidth(to)},
  turn:{args:['text'],run:({setDirection}:Methods,to:string)=>setDirection(to as DependencyDirection)},
  focus:{public:true,note:'選択中の項目か、先頭の項目へ焦点を移す',run:({entry,children}:Methods)=>{if(entry)children.Node(entry)?.focus()}},
  pick:{args:['text'],run:({setActive,onSelect}:Methods,id:string)=>{setActive(id);onSelect(id)}},
  // 項目を描く領域の中央へ移し、焦点を置く。
  show:{args:['text'],run:({plan,children,setActive}:Methods,id:string)=>{
   const at=plan.nodes.find(n=>n.id===id)
   if(!at)return
   setActive(id)
   children.Node(id)?.focus()
   children.Canvas.center(at.x+plan.w/2,at.y+plan.h/2)
  }},
  toSelection({selected,shown,show,reveal,setPending}:Methods){
   if(!selected)return
   if(shown)show(selected)
   else if(reveal){setPending(selected);reveal()}
  },
  // 利用側が選択を表示に含めた後に、その項目へ移る。
  arrive({pending,current,shown,show,setPending}:Methods){
   if(!pending||pending!==current||!shown)return
   setPending(undefined)
   show(current)
  },
  // 矢印は、依存の先・元と、同じ段の隣へ移る。
  move:{args:['text','text'],returns:'boolean',run:({plan,links,vertical,setActive,children}:Methods,id:string,key:string)=>{
   const me=plan.nodes.find(n=>n.id===id)
   if(!me)return false
   const same=plan.nodes.filter(n=>n.rank===me.rank).sort((a,b)=>vertical?a.x-b.x:a.y-b.y),at=same.findIndex(n=>n.id===id),
    [forward,back,before,after]=vertical?['ArrowDown','ArrowUp','ArrowLeft','ArrowRight']:['ArrowRight','ArrowLeft','ArrowUp','ArrowDown']
   if(![forward,back,before,after].includes(key))return false
   const to=key===forward?links.find(l=>l.from===id)?.to:key===back?links.find(l=>l.to===id)?.from:same[at+(key===before?-1:1)]?.id
   if(to){setActive(to);children.Node(to)?.focus()}
   return true
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 操作の並び。一覧の行（Tree Item）と同じ横の余白で内側に置き、図の枠に接しない（D trial.27 の依存関係の操作の並び）。
   attr("Tools","Gap","Base.Interactive.Control.Gap"),
   attr("Tools","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Tools","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Canvas","Fill",solid("Base.Structural.Raised.Color"),{role:"Surface"}),
   attr("Dot","Fill","Value.Theme"),
   attr("Node","Width","Value.212px"),
   attr("Node","Height","Value.80px"),
   // Edge は項目の間の線。選択の経路は Highlighted。
   attr("Edge","Fill",{"Default":solid("Base.Structural.Secondary.Color"),"Highlighted":solid("Base.Accent.Default.Color")},{role:"Line"}),
   attr("Edge","Width",{"Default":"Value.2px","Highlighted":"Value.3px"},{role:"Line"}),
   attr("Arrow","Fill",{"Default":solid("Base.Structural.Secondary.Color"),"Highlighted":solid("Base.Accent.Default.Color")},{role:"Surface"}),
   attr("Container","Gap","Base.Spacing.L4.Size"),
   attr("Container","MaxHeight","Value.100%"),
   // 狭い置き場所では、中身の図がスクロールする。
   attr("Container","MinHeight","Value.0px"),
   attr("External","Gap","Base.Spacing.L4.Size"),
   // 背景の点の大きさと間隔（図の目盛り）。色は Dot の Fill。
   attr("Dot","Width","Value.1px"),
   attr("Grid","Width","Value.17px"),
   attr('ExternalLabel.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 // 項目と線は同じ座標に重ねる。線は読み上げず、関係は項目の説明で伝える。
 composition:{part:'Container',of:'@Region',children:[
  {part:'Tools',of:'@Region',appearance:{Direction:'Horizontal',Wrap:true,Align:'Center'},children:[
   {part:'Direction',of:'Select.Compact',props:{label:str('Standard.Dependency.Direction'),value:bind('direction'),onChange:event('turn'),options:[
    {id:'auto',label:choose('narrow',str('Standard.Dependency.AutoVertical'),str('Standard.Dependency.AutoHorizontal'))},{id:'vertical',label:str('Standard.Dependency.Vertical')},{id:'horizontal',label:str('Standard.Dependency.Horizontal')}]}},
   {part:'Zoom',of:'ZoomControl.Primary',when:all('zoomTools',present('zoom')),props:{label:str('Standard.Dependency.Zoom'),value:bind('zoom.value'),min:bind('zoom.min'),max:bind('zoom.max'),onChange:event('zoomTo'),fit:event('fit')}},
   {part:'FocusButton',of:'Button.Secondary',props:{disabled:any(not(present('selected')),all(not('shown'),not(present('reveal')))),onClick:event('toSelection')},children:[
    {value:choose(all(present('selected'),not('shown')),choose(present('otherFocus'),bind('otherFocus'),str('Standard.Dependency.ClearFilterAndFocus')),choose(present('ownFocus'),bind('ownFocus'),str('Standard.Dependency.FocusSelection')))}]}
  ]},
  {part:'Canvas',of:'@Region',identity:choose('pathOnly','Path','All'),appearance:{Pattern:{kind:'Dots',size:style('Grid.Width'),front:style('Dot.Fill'),mark:style('Dot.Width')}},
   props:{role:'Canvas',label:bind('label'),contentWidth:choose(all(present('visible'),present('width')),bind('plan.width')),contentHeight:bind('plan.height'),zoomMin:25,zoomMax:200,fitMax:150,spare:4,start:bind('start'),
    onMeasure:event('measured',raised(0)),onView:event('moved'),onZoom:event('zoomed'),onEnter:event('activate'),watch:bind('shown'),onSettled:event('arrive')},children:[
   {group:[{value:bind('empty')}],when:not(present('visible'))},
   {part:'Lines',of:'@Shape',when:present('wires'),props:{view:[0,0,bind('plan.width'),bind('plan.height')]},appearance:{Position:'Absolute',Width:{value:bind('plan.width'),unit:'px'},Height:{value:bind('plan.height'),unit:'px'}},children:[
    {group:[
     {part:'Edge',of:'@Shape',props:{role:'Path',path:bind('wire.path'),kind:bind('wire.mark')}},
     {part:'Arrow',of:'@Shape',props:{role:'Polygon',points:bind('wire.tip'),kind:bind('wire.mark')}}
    ],each:{of:bind('wires'),as:'wire',key:bind('wire.id')}}
   ]},
   {part:'Slot',of:'@Region',each:{of:bind('cards'),as:'card',key:bind('card.id')},appearance:{Position:'Absolute',X:{value:bind('card.x'),unit:'px'},Y:{value:bind('card.y'),unit:'px'},Width:{value:bind('plan.w'),unit:'px'},Height:{value:bind('plan.h'),unit:'px'}},children:[
    {part:'Node',of:'DependencyNode.Primary',props:{label:bind('card.label'),meta:bind('card.meta'),selected:equals('card.id',bind('current')),downstream:bind('card.downstream'),focused:equals('card.id',bind('entry')),
     description:str('Standard.Dependency.Relation',{before:choose(present('card.before'),bind('card.before'),[str('Standard.State.None')]),after:choose(present('card.after'),bind('card.after'),[str('Standard.State.None')])}),
     onSelect:event('pick',bind('card.id')),onKey:event('move',bind('card.id'),raised(0))}}
   ]}
  ]},
  {part:'External',of:'@Region',when:all(present('external'),not('pathOnly')),appearance:{Direction:'Horizontal',Wrap:true,Align:'Center'},children:[
   {part:'ExternalLabel',of:'Text.BodySmall',children:[{value:str('Standard.Dependency.Outside',{count:bind('external.length')})}]},
   {part:'ExternalButton',of:'Button.Secondary',each:{of:bind('external'),as:'other',key:bind('other.id')},props:{onClick:event('other.go')},children:[{value:concat(choose(equals('other.direction','in'),'← ',''),bind('other.text'),choose(equals('other.direction','out'),' →',''))}]}
  ]},
  {part:'Legend',of:'Legend.Primary',when:not(equals('legend',null)),props:{label:str('Standard.Dependency.Legend')},children:[
   {part:'LegendItem',of:'LegendItem.Arrow',omit:[{parts:["Value"],reason:"凡例に値を示さない"}],props:{label:choose(present('pathText'),bind('pathText'),str('Standard.Dependency.SelectedPath')),active:true}},
   {part:'LegendItem',id:'OtherItem',of:'LegendItem.Arrow',omit:[{parts:["Value"],reason:"凡例に値を示さない"}],props:{label:choose(present('restText'),bind('restText'),str('Standard.Dependency.OtherPath'))}}
  ]}
 ]}
} satisfies Definition
