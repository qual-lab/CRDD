import {all,any,attr,bind,choose,type Definition,equals,event,not,present,raised,solid,str,style} from '@crdd/design'
import type {ImageViewerMethods as Methods,ImageViewerScope as Scope,PanZoomView} from '@ui/Standard/ImageViewer'
import type {NaturalSize} from '@ui/Standard/Image'
// 表示領域の地色と、市松の背景（透過の確認）の2色だけを持つ。倍率の操作帯は外部（Zoom Control など）が持つ。
export default {
 kind:'Components',owner:'ImageViewer',
 types:{
  // 表示できない理由。Unselected は未選択、Loading は読込中、Error は取得できないとき。
  ImageViewerStatus:['Unselected','Loading','Error'],
  // 位置と倍率。scale は 1 が原寸。
  PanZoomView:{x:'number',y:'number',scale:'number',fit:'boolean'},
  Loaded:{src:'text',width:'number',height:'number'}
 },
 properties:{
  src:'text|empty',
  alt:'text',
  status:{type:'ImageViewerStatus?',note:'省くと、画像の有無と読み込みの結果から決める'},
  checker:{type:'boolean',default:false,note:'市松の背景。透過を確かめる'},
  defaultView:{type:'PanZoomView?',note:'最初の表示。省くと全体表示'},
  label:{type:'text',default:str('Standard.ImageViewer.Label')},
  loaded:{type:'Loaded?',state:true},
  broken:{type:'text?',state:true},
  picture:{type:'Loaded?',get:({loaded,src}:Scope)=>loaded&&loaded.src===src?loaded:undefined},
  shown:{type:'ImageViewerStatus?',get:({status,src,broken,picture}:Scope)=>status??(!src?'Unselected':broken===src?'Error':picture?undefined:'Loading')},
  start:{type:'number[]?',get:({defaultView:v}:Scope)=>v&&[v.x,v.y,v.scale,v.fit?1:0]}
 },
 events:{
  onZoomChange:{optional:true,args:['ZoomControl.ZoomState']},
  onViewChange:{optional:true,args:['PanZoomView']}
 },
 methods:{
  zoomTo:{public:true,args:['number'],note:'倍率を百分率で決める',run:({children}:Methods,to:number)=>children.Canvas.zoomTo(to)},
  step:{public:true,args:['ZoomControl.ZoomStep'],note:'倍率を一段変える',run:({children}:Methods,by:1|-1)=>children.Canvas.step(by)},
  fit:{public:true,note:'全体表示にする',run:({children}:Methods)=>children.Canvas.fit()},
  actual:{public:true,note:'原寸にする',run:({children}:Methods)=>children.Canvas.actual()},
  view:{public:true,returns:'PanZoomView',note:'今の表示範囲',run:({children}:Methods)=>{
   const [x=0,y=0,scale=1,fit=0]=children.Canvas.view()
   return {x,y,scale,fit:fit>0}
  }},
  restore:{public:true,args:['PanZoomView'],note:'view で得た表示範囲へ戻す',run:({children}:Methods,to:PanZoomView)=>children.Canvas.restore([to.x,to.y,to.scale,to.fit?1:0])},
  measured:{args:['Image.NaturalSize'],run:({src,setLoaded,setBroken}:Methods,size:NaturalSize)=>{if(src){setLoaded({src,...size});setBroken(undefined)}}},
  lost({src,setBroken}:Methods){if(src)setBroken(src)},
  moved:{args:['number','number','number','boolean'],run:({onViewChange}:Methods,x:number,y:number,scale:number,fit:boolean)=>onViewChange?.({x,y,scale,fit})},
  zoomed:{args:['number','number','number','boolean'],run:({onZoomChange}:Methods,value:number,min:number,max:number,fit:boolean)=>onZoomChange?.({value,min,max,fit})}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Canvas","Fill",solid("Base.Structural.Surface.Color"),{role:"Surface"}),
   attr("CheckerLight","Fill",solid("Base.Structural.Surface.Color")),
   attr("CheckerDark","Fill",solid("Base.Structural.Raised.Color")),
   attr("FocusRing","Offset","Base.Interactive.FocusInset.Offset"),
   attr("Checker","Width","Value.16px"),
   attr('Container','MinHeight','Value.0px'),
   attr('Picture.Container','HeightMode','Value.Fill')
  ]}
 },
 // 倍率は 10〜800%、全体表示は原寸を超えない。読み込むまでは、大きさを測るために画像を見せずに置く。
 composition:{part:'Container',of:'@Region',appearance:{Height:{value:100,unit:'%'}},children:[
  {part:'Canvas',of:'@Region',appearance:{MaxHeight:{value:288,unit:'px'},FocusRing:{Offset:style('FocusRing.Offset')},Pattern:choose('checker',{kind:'Checker',size:style('Checker.Width'),front:style('CheckerLight.Fill'),back:style('CheckerDark.Fill')})},
   props:{role:'Canvas',label:str('Standard.Format.Qualified',{label:bind('label'),detail:bind('alt')}),purpose:str('Standard.ImageViewer.Role'),disabled:present('shown'),contentWidth:bind('picture.width'),contentHeight:bind('picture.height'),
    zoomMin:10,zoomMax:800,fitMax:100,centered:true,arrows:true,start:bind('start'),onView:event('moved'),onZoom:event('zoomed')},children:[
   {part:'Picture',of:'Image.Contain',when:all(present('src'),not(equals('shown','Error')),not(equals('shown','Unselected'))),omit:[{parts:["MissingIcon"],reason:"取得できないときは State View を示す"}],
    appearance:{Container:{Visibility:choose(present('picture'),'Visible','Hidden'),Position:choose(present('picture'),'Auto','Absolute')}},
    props:{src:bind('src'),alt:bind('alt'),natural:event('measured',raised(0)),failed:event('lost')}}
  ]},
  {part:'Notice',of:'@Region',when:present('shown'),appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,Tracks:['Fill']},children:[
   {part:'State',of:'StateView.Primary',omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],props:{kind:choose(equals('shown','Error'),'Failure',choose(equals('shown','Loading'),'Loading','Unselected')),
    message:choose(equals('shown','Error'),str('Standard.ImageViewer.Failure'),choose(equals('shown','Loading'),str('Standard.ImageViewer.Loading'),str('Standard.ImageViewer.Unselected')))}}
  ]}
 ]}
} satisfies Definition
