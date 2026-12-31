import {all,any,attr,bind,choose,concat,type Definition,equals,event,not,present,raised,str,style} from '@crdd/design'
import type {SplitViewMethods as Methods,SplitViewScope as Scope} from '@ui/Standard/SplitView'
import type {SplitBoundary,SplitPlan,SplitRegion,SplitSize,SplitTrack} from '@ui/Standard/SplitView'
// 配分の計算。領域の並びと、覚えた大きさ、測った長さだけから求める。領域に何を置いたかは知らない。割合（%）は、境界を除いた並びの長さを 100 とする。
/** 測った長さ（px）。available は境界を除いた並びの長さ、bands は境界が占める長さの合計、least は keep の領域に残す最小の長さ、lengths は中身に合わせた領域の今の長さ。測る前は 0。 */
type Measured={available:number;bands:number;least:number;lengths:readonly number[]}
const unmeasured:Measured={available:0,bands:0,least:0,lengths:[]}
/** 並びの一つ。share は残りを分ける割合、px は固定の長さ、content は中身に合わせた長さ。 */
type Item={index:number;kind:'share'|'px'|'content';wanted:number;least:number;region:SplitRegion}
/** 場所を取る領域の番号。 */
const occupied=(regions:readonly SplitRegion[])=>regions.flatMap((r,i)=>r.visibility==='Collapsed'?[]:[i])
/** 表示中の領域の組み合わせ。配分は、この組み合わせごとに覚える。 */
const together=(shown:readonly number[])=>shown.join(',')
const total=(list:readonly Item[],of:(x:Item)=>number)=>list.reduce((n,x)=>n+of(x),0)
/** 覚えた大きさを優先して、それぞれの望む割合を求める。Hug は、動かした後だけ長さを固定して扱う。閉じた領域は中身の大きさになり、覚えた大きさは変えない。 */
function itemsOf(regions:readonly SplitRegion[],shown:readonly number[],sizes:readonly SplitSize[],{available,least,lengths}:Measured):Item[]{
 const portion=(px:number)=>available>0?px/available*100:0
 const list=shown.map((index):Item=>{
  const region=regions[index]!,kept=sizes.find(x=>x.region===index)?.size,mode=region.mode??'Fill',
   min=Math.max(region.min??0,region.keep&&available>0?Math.ceil(least*100/available):0)
  if(region.folded||(mode==='Hug'&&kept===undefined))return {index,region,kind:'content',wanted:portion(lengths[index]??0),least:0}
  return mode==='Fill'?{index,region,kind:'share',wanted:kept??region.weight??1,least:min}:{index,region,kind:'px',wanted:portion(kept??region.length??0),least:min}
 })
 const shares=list.filter(x=>x.kind==='share'),sum=total(shares,x=>x.wanted),rest=Math.max(0,100-total(list,x=>x.kind==='share'?0:x.wanted))
 return list.map(x=>x.kind==='share'?{...x,wanted:sum>0?x.wanted/sum*rest:rest/shares.length}:x)
}
/** 望む割合を、前から順に最小と残りの範囲へ収める。最後の Fill が残りを受け取る。望む値そのものは変えない。 */
function fit(items:readonly Item[]):number[]{
 const last=items.findLastIndex(x=>x.kind==='share')
 let left=100
 return items.map((x,i)=>{
  const later=total(items.slice(i+1),y=>y.kind==='share'?y.least:y.wanted),most=Math.max(0,left-later)
  const size=x.kind==='content'?x.wanted:i===last?most:Math.min(most,Math.max(x.least,x.wanted))
  left-=size
  return size
 })
}
/** 境界を動かしたときに、反対側で長さを引き受ける領域。後ろに Fill があれば最後の Fill、なければすぐ次の領域。 */
function absorber(items:readonly Item[],k:number):number{
 const last=items.findLastIndex(x=>x.kind==='share')
 return last>k?last:k+1
}
/** 表示する配分・境界・並び全体に要る最小の長さ（px、境界を除く）。 */
function allocated(regions:readonly SplitRegion[],shown:readonly number[],sizes:readonly SplitSize[],measured:Measured,adjustable:boolean):SplitPlan{
 const items=itemsOf(regions,shown,sizes,measured),fitted=fit(items),{available,least,lengths}=measured
 const tracks=items.map(({index,kind,wanted,region},i):SplitTrack=>kind==='share'?{region:index,mode:'Fill',size:available>0?fitted[i]!:wanted}
  :kind==='content'?{region:index,mode:'Hug',size:0}
  :{region:index,mode:'Fixed',size:available>0?available*fitted[i]!*.01:sizes.find(x=>x.region===index)?.size??region.length??0})
 const boundaries=items.slice(0,-1).flatMap((x,i):SplitBoundary[]=>{
  const next=items[i+1]!,to=absorber(items,i)
  if(x.region.folded||next.region.folded)return []
  return [{after:x.index,name:x.region.name,value:fitted[i]!,min:x.least,max:Math.max(x.least,fitted[i]!+fitted[to]!-items[to]!.least),
   fixed:!adjustable||[x,next].some(y=>y.region.visibility==='Hidden')}]
 })
 // 最小を保つ領域が収まる長さ。ほかの Fill の最小の割合を除いた残りで、最小を満たせること。
 const kept=items.filter(x=>x.region.keep&&x.kind!=='content'),others=items.filter(x=>!kept.includes(x)),
  fixed=total(others,x=>x.kind==='px'?sizes.find(y=>y.region===x.index)?.size??x.region.length??0:x.kind==='content'?lengths[x.index]??0:0),
  room=100-total(others,x=>x.kind==='share'?x.least:0)
 // 閉じた領域も一件持つ。場所を取らないため、大きさは使わない。
 const closed=regions.flatMap((_,region):SplitTrack[]=>shown.includes(region)?[]:[{region,mode:'Fill',size:1}])
 return {tracks:[...tracks,...closed],boundaries,floor:items.length>1&&kept.length&&room>0?(least*kept.length+fixed)*100/room:0}
}
/** 境界を value（直前の領域の割合）へ動かした後の、覚える大きさ。触れていない領域の望む割合は、制約で違って見えていても変えない。 */
function moved(regions:readonly SplitRegion[],shown:readonly number[],sizes:readonly SplitSize[],measured:Measured,after:number,value:number):SplitSize[]{
 const items=itemsOf(regions,shown,sizes,measured),fitted=fit(items),k=items.findIndex(x=>x.index===after)
 if(k<0||k>=items.length-1)return [...sizes]
 const to=absorber(items,k),change=value-items[k]!.wanted,seen=value-fitted[k]!
 return items.flatMap((x,i):SplitSize[]=>{
  const next=i===k?value:i===to?(x.kind==='share'?x.wanted-change:fitted[i]!-seen):x.wanted,touched=i===k||i===to
  if(x.kind==='share')return [{region:x.index,size:Math.max(0,next)}]
  if(touched)return [{region:x.index,size:Math.max(0,next)/100*measured.available}]
  return sizes.filter(y=>y.region===x.index)
 })
}
/** 領域の境界。値と範囲は、配分の計算が決める。 */
const border={value:bind('pane.edge.value'),min:bind('pane.edge.min'),max:bind('pane.edge.max'),disabled:bind('pane.edge.fixed'),length:event('across'),onChange:event('move',bind('pane.at'),raised(0)),onGrab:event('grab'),onCancel:event('cancel')} as const
/** 狭い幅で領域を切り替えるときの、本文の名前。同じ画面にいくつ置いても重ならない。 */
let placed=0
// 標準の分割。左右・上下に並ぶ領域の配分・境界・記憶と、狭い幅での切替を持つ。領域に何を置いたか（一覧・詳細など）は知らない。
export default {
 kind:'Components',owner:'SplitView',
 types:{
  SplitMode:['Fill','Fixed','Hug'],
  SplitVisibility:['Visible','Hidden','Collapsed'],
  SplitRegion:{
   // 領域の名前。境界と、狭い幅の切替の読み上げに使う。
   name:'text',
   // 並びの向きの長さの決め方。Fill は残りを分け合い、Fixed は length、Hug は中身に合わせる。省くと Fill。
   mode:'SplitMode?',
   // Fill が残りを分け合う最初の比。合計は問わない。省くと 1。
   weight:'number?',
   // Fixed の最初の長さ（px）。
   length:'number?',
   // 境界を動かせる最小の割合（%）。境界を除いた並びの長さを 100 とする。省くと 0。
   min:'number?',
   // 最小の長さ（Region.MinWidth・MinHeight）を保つ。並びに入りきらないときは、並び全体を送る。
   keep:'boolean?',
   // 見せ方。Collapsed は場所も境界も空け、Hidden は場所だけを残す。どちらも中身の実体を保つ。省くと Visible。
   visibility:'SplitVisibility?',
   // 中身が見出しだけに閉じている。中身の長さになり、両隣の境界を置かない。覚えた配分は変えない。
   folded:'boolean?',
   // 外に置いた Tabs で切り替えるときの、領域の論理名と項目。
   panel:'TabPanel.PanelLink?'
  },
  SplitMethod:['Tabs','DrillDown','Stack'],
  SplitNarrow:{method:'SplitMethod',active:'number',onChange:{type:'event',args:['number']}},
  SplitSize:{region:'number',size:'number'},
  SplitMoved:{combination:'text',sizes:'SplitSize[]'},
  SplitMeasured:{available:'number',bands:'number',least:'number',lengths:'number[]'},
  SplitTrack:{region:'number',mode:'SplitMode',size:'number'},
  SplitBoundary:{after:'number',name:'text',value:'number',min:'number',max:'number',fixed:'boolean'},
  SplitPane:{at:'number',content:'slot',link:'TabPanel.PanelLink?',track:'SplitTrack?',visibility:'SplitVisibility',edge:'SplitBoundary?'},
  SplitAlong:['Width','Height'],
  SplitPlan:{tracks:'SplitTrack[]',boundaries:'SplitBoundary[]',floor:'number'}
 },
 properties:{
  direction:{type:'text',of:['Horizontal','Vertical'],default:'Horizontal',note:'領域を並べる向き。Horizontal は左右、Vertical は上下'},
  regions:{type:'SplitRegion[]',note:'領域ごとの名前・初期の配分・見せ方。children と同じ順に、同じ数だけ書く'},
  children:{type:'slot[]',note:'領域の中身。中身に別の寸法が要るときは Frame で包む'},
  adjustable:{type:'boolean',default:true,note:'利用者が境界を動かせるか。false は、境界の場所を残してドラッグとキー操作を止める。長さの決め方（mode）とは別に決める'},
  memoryId:{type:'text?',note:'動かした配分を覚える名前。閉じてから開き直しても、同じ名前なら、表示中の領域の組み合わせごとに元の配分へ戻す'},
  sizes:{type:'SplitSize[]?',requires:['onSizesChange'],note:'配分を利用側が持つときの値。Fill は割合（%）、Fixed と動かした Hug は長さ（px）。空なら初期の配分。渡した間は、この部品は覚えない'},
  narrow:{type:'SplitNarrow?',note:'狭い幅の見せ方。渡した間だけ、領域を切り替えるか縦に積む。どの幅を狭いとするかは利用側が決める'},
  moves:{type:'SplitMoved[]',state:true,default:[],remember:'memoryId',note:'利用者が動かした希望の配分。表示中の領域の組み合わせごとに持つ。幅や開閉による補正では書き換えない'},
  own:{type:'text',state:true,initial:()=>'split-'+ ++placed,note:'狭い幅の切替で、項目と領域を結ぶ名前'},
  held:{type:'SplitSize[]',state:true,default:[],note:'ドラッグを始める前の配分。取り消したときに戻す'},
  measured:{type:'SplitMeasured',state:true,initial:():Measured=>unmeasured,note:'描画が測った実寸'},
  back:{type:'text?',get:({regions,narrow}:Scope)=>narrow?.method==='DrillDown'?regions[narrow.active-1]?.name:undefined,note:'一段戻る先の領域の名前'},
  shown:{type:'number[]',get:({regions,narrow}:Scope)=>narrow&&narrow.method!=='Stack'?occupied(regions).filter(i=>i===narrow.active):occupied(regions)},
  combination:{type:'text',get:({shown}:Scope)=>together(shown)},
  desired:{type:'SplitSize[]',get:({sizes,moves,combination}:Scope)=>sizes??moves.find(x=>x.combination===combination)?.sizes??[]},
  plan:{type:'SplitPlan',get:({regions,shown,desired,measured,adjustable}:Scope)=>allocated(regions,shown,desired,measured,adjustable)},
  stacked:{type:'boolean',get:({narrow}:Scope)=>narrow?.method==='Stack',note:'縦に積んでいるか'},
  along:{type:'SplitAlong',get:({stacked,direction}:Scope)=>stacked||direction==='Vertical'?'Height':'Width',note:'配分する長さ'},
  floor:{type:'number',get:({plan,stacked,measured}:Scope)=>plan.floor>0&&!stacked?plan.floor+measured.bands:0,note:'並び全体に要る最小の長さ（px）。0 は、最小がない'},
  switched:{type:'boolean',get:({narrow}:Scope)=>narrow?.method==='Tabs'},
  tabs:{type:'Tabs.TabOption[]',get:({regions,own}:Scope)=>regions.map((r,i)=>({id:String(i),label:r.name,panel:own+'-'+i}))},
  visibilities:{type:'SplitVisibility[]',note:'領域ごとの見せ方。配分には左右されない',get:({regions,shown}:Scope)=>regions.map((r,at)=>shown.includes(at)?r.visibility??'Visible':'Collapsed')},
  panes:{type:'SplitPane[]',get:({regions,children,switched,own,plan,visibilities,stacked}:Scope)=>regions.map((r,at)=>({
   at,content:children[at],link:switched?{name:own+'-'+at,value:String(at)}:r.panel,visibility:visibilities[at]!,
   track:plan.tracks.find(x=>x.region===at),edge:stacked?undefined:plan.boundaries.find(x=>x.after===at)
  }))},
  layout:{type:'text',get:({along,stacked,plan,styles}:Scope)=>JSON.stringify([along,stacked,plan.tracks.map(x=>[x.region,x.mode]),plan.boundaries.map(x=>x.after),styles.Region.MinWidth,styles.Region.MinHeight]),note:'測り直す契機。並びと境界の置き方'},
  seen:{type:'text',get:({shown,regions}:Scope)=>shown.filter(i=>regions[i]!.visibility!=='Hidden').join(),note:'見えている領域'}
 },
 events:{
  onSizesChange:{optional:true,args:['SplitSize[]'],note:'利用者が配分を変えた'}
 },
 methods:{
  save:{args:['SplitSize[]'],run:({sizes,combination,setMoves,onSizesChange}:Methods,next:readonly {region:number;size:number}[])=>{
   if(sizes===undefined)setMoves(list=>[...list.filter(x=>x.combination!==combination),...(next.length?[{combination,sizes:next}]:[])])
   onSizesChange?.(next)
  }},
  move:{args:['number','number'],note:'境界を動かす。直前の領域の番号と、その領域の新しい割合を受け取る',run:({regions,shown,desired,measured,save}:Methods,after:number,value:number)=>save(moved(regions,shown,desired,measured,after,value))},
  grab({desired,setHeld}:Methods){setHeld(desired)},
  cancel({held,save}:Methods){save(held)},
  /** 並び・境界・中身に合わせた領域の実寸を測る。 */
  survey:{run:({regions,plan,along,measured,setMeasured,styles,children}:Methods)=>{
   const side=along==='Height'?3:2,long=(box:readonly number[]|undefined)=>Math.round(box?.[side]??0),
    edge=along==='Height'?children.RowSplitter:children.ColumnSplitter,
    bands=plan.boundaries.reduce((n,x)=>n+long(edge(x.after)?.measure()),0),
    next={available:Math.max(0,long(children.Track.measure())-bands),bands,least:styles.Region[along==='Height'?'MinHeight':'MinWidth'],
     lengths:regions.map((_,i)=>plan.tracks.some(x=>x.region===i&&x.mode==='Hug')?long(children.Panel(i)?.measure()):0)}
   if(JSON.stringify(next)!==JSON.stringify(measured))setMeasured(next)
  }},
  /** 中身に合わせた領域の大きさが変わった。最初の測定は、並び全体が描かれてから一度に行う。 */
  fitted:{run:({measured,survey}:Methods)=>{if(measured.available>0)survey()}},
  across:{returns:'number',run:({measured}:Methods)=>measured.available},
  /** 閉じた領域の中に焦点が残っていたら、見えている最初の領域へ移す。 */
  rescue:{run:({regions,seen,children}:Methods)=>{
   const shown=seen===''?[]:seen.split(',').map(Number)
   if(regions.some((_,i)=>!shown.includes(i)&&children.Panel(i)?.holds())&&shown.length)children.Panel(shown[0]!)?.focus()
  }},
  /** 狭い幅で見せる領域を替える。 */
  choose:{args:['text'],run:({narrow}:Methods,id:string)=>narrow?.onChange(Number(id))},
  retreat:{run:({narrow}:Methods)=>narrow?.onChange(narrow.active-1)},
  reset:{public:true,note:'表示中の領域の配分を、初期の配分へ戻す。動かした Hug は、中身に合わせた長さへ戻る',run:({save}:Methods)=>save([])}
 },
 styles:{
  Primary:{
   extends:{from:'Frame.Base',reason:'置いた面の残りの高さを使う。寸法の決まりは Frame と同じ'},
   tokens:[
   // keep の領域に残す最小の長さ。左右の並びは幅、上下の並びは高さを使う。
   attr("Region","MinWidth","Base.Structural.Region.MinWidth"),
   attr("Region","MinHeight","Base.Structural.Region.MinHeight"),
   // 狭い幅の切替の操作と領域の間、縦に積んだ領域どうしの間。
   attr("Switch","Gap","Value.14px"),
   attr("Stack","Gap","Value.20px"),
   attr('Container','HeightMode','Value.Fill')
  ]
  }
 },
 composition:{part:'Container',of:'@Region',appearance:{RowGap:style('Switch.Gap')},children:[
  {part:'Tabs',of:'Tabs.Primary',when:bind('switched'),omit:[{parts:['Icon'],reason:'領域の切替に図柄を置かない'}],props:{label:str('Standard.Layout.ShownRegion'),options:bind('tabs'),value:concat(bind('narrow.active')),onChange:event('choose')}},
  {part:'BackRow',of:'@Region',when:present('back'),props:{keepClear:true},appearance:{WidthMode:'Hug'},children:[{part:'BackButton',of:'Button.Secondary',appearance:{Container:{WidthMode:'Hug'}},props:{onClick:event('retreat')},children:[{value:str('Standard.Navigation.BackTo',{name:bind('back')})}]}]},
  // 最小の長さを保つ領域が入りきらないときは、並び全体を送る。
  {part:'Body',of:'@Region',props:{tabStop:false,watch:bind('seen'),onSettled:event('rescue')},appearance:{HeightMode:'Fill',Scroll:choose(bind('floor'),'Both')},children:[
   {part:'Track',of:'@Region',props:{watch:bind('layout'),onSettled:event('survey'),onMeasure:event('survey')},
    appearance:{HeightMode:'Fill',Direction:choose(equals('along','Width'),'Horizontal','Vertical'),RowGap:choose('stacked',style('Stack.Gap')),
     MinWidth:choose(all(equals('along','Width'),'floor'),{value:bind('floor'),unit:'px'}),MinHeight:choose(all(equals('along','Height'),'floor'),{value:bind('floor'),unit:'px'})},
    children:[{group:[
     // 並びの向きの大きさと表示だけを領域ごとに決める。
     {part:'Panel',of:'TabPanel.Primary',props:{panel:bind('pane.link'),tabStop:false,onMeasure:choose(any('stacked',equals('pane.track.mode','Hug')),event('fitted'))},
      appearance:{Container:choose(equals('along','Width'),
       {Visibility:bind('pane.visibility'),WidthMode:choose('stacked','Hug',bind('pane.track.mode')),WidthWeight:choose(all(not('stacked'),equals('pane.track.mode','Fill')),bind('pane.track.size'),1),Width:choose(all(not('stacked'),equals('pane.track.mode','Fixed')),{value:bind('pane.track.size'),unit:'px'})},
       {Visibility:bind('pane.visibility'),HeightMode:choose('stacked','Hug',bind('pane.track.mode')),HeightWeight:choose(all(not('stacked'),equals('pane.track.mode','Fill')),bind('pane.track.size'),1),Height:choose(all(not('stacked'),equals('pane.track.mode','Fixed')),{value:bind('pane.track.size'),unit:'px'})})},
      children:[{value:bind('pane.content')}]},
     {part:'ColumnSplitter',of:'Splitter.Vertical',when:all(present('pane.edge'),equals('along','Width')),props:{...border,label:str('Standard.Layout.RegionWidth',{name:bind('pane.edge.name')})}},
     {part:'RowSplitter',of:'Splitter.Horizontal',when:all(present('pane.edge'),equals('along','Height')),props:{...border,label:str('Standard.Layout.RegionHeight',{name:bind('pane.edge.name')})}}
    ],each:{of:bind('panes'),as:'pane',key:bind('pane.at')}}]}
  ]}
 ]}
} satisfies Definition
