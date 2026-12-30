import {attr,bind,choose,type Definition,equals,event,nodes,present,raised} from '@crdd/design'
import type {ApplicationMethods as Methods,ApplicationScope as Scope} from '@ui/Standard/Application'
// 配置だけを持つ。帯の面・境界・幅・高さは各バー（Title Bar・Function Bar）が持ち、ここから子の外観を指定しない。
// Variant：Base は上・横の帯と主領域の配置、Workbench は Base の配置を使い Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる。主領域の余白は Base の値を Workbench が別名で参照する（配置と値を複製しない）。
export default {
 kind:'Components',owner:'Application',
 types:{
  WorkbenchTitleBarContent:{label:'text?',leading:'slot?',trailing:'slot?'},
  WorkbenchProfile:{id:'text',label:'text',content:{type:'slot',count:1,note:'広い幅で、本人の入口の中身にする一つの要素'}},
  WorkbenchFunctionBarContent:{label:'text?',items:'FunctionBar.FunctionItem[]',secondary:'FunctionBar.FunctionItem[]?',profile:'WorkbenchProfile?',onSelect:{type:'event',args:['text']}}
 },
 properties:{
  narrow:{type:'boolean',default:false,note:'狭い幅で見せるか。どの幅を狭いとするかは利用側が決めて渡す'},
  label:{type:'text?',note:'主領域の名前（読み上げ）'},
  children:'slot',
  common:{type:'slot?',note:'主領域を替えても残す共通の表示。下端に重ね、置いたものの大きさだけを占める。覆わせない領域（Container の下部と、keepClear を渡した Frame）があれば、そのすぐ上に置く。渡さなければ領域を作らない'},
  titleBar:{type:'slot',variants:['Base'],note:'上の帯'},
  functionBar:{type:'slot?',variants:['Base'],note:'横の帯。狭い幅では外す'},
  titleBarContent:{type:'WorkbenchTitleBarContent',variants:['Workbench'],note:'Title Bar に入れる中身。帯そのものは Application が組み立てる'},
  functionBarContent:{type:'WorkbenchFunctionBarContent',variants:['Workbench'],note:'機能の一覧。広い幅の Function Bar と、狭い幅の Title Bar のメニューを同じ一覧から作る'},
  brand:{type:'BrandAsset',condition:'Brand',note:'Function Bar の上端に置くロゴ'},
  // 横の帯は、狭い幅で外す。Workbench は、外した機能を上の帯のメニューへ移す。
  sideShown:{type:'boolean',get:({narrow}:Scope)=>!narrow,note:'横の帯を置くか'},
  entries:{type:'FunctionBar.FunctionItem[]',get:({functionBarContent}:Scope)=>functionBarContent?.items??[],note:'横の帯の主要な機能'},
  menu:{type:'TitleBar.TitleBarFunction[]',get:({functionBarContent:side}:Scope)=>side?[...side.items,...side.secondary??[],...side.profile?[{id:side.profile.id,label:side.profile.label}]:[]].map(({id,label,current=false,disabled=false}:{id:string;label:string;current?:boolean|undefined;disabled?:boolean|undefined})=>({id,label,current,disabled})):[],note:'Workbench の狭い幅のメニュー。横の帯と同じ項目・現在地・可否から作り、本人の入口を末尾に置く'}
 },
 methods:{
  choose:{args:['text'],note:'機能を選んだ。遷移の判定は利用側が持つ',run:({functionBarContent:side}:Methods,id:string)=>side?.onSelect(id)},
  visit:{note:'本人の入口を選んだ',run:({functionBarContent:side}:Methods)=>{if(side?.profile)side.onSelect(side.profile.id)}}
 },
 styles:{
  'Base, Workbench':{tokens:[
   attr("Main","PaddingBlock","Base.Structural.Frame.PaddingBlock",{side:"BlockEnd"}),
   attr("Main","PaddingInline","Base.Structural.Frame.PaddingInline")
  ]},
  Base:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}},
  Workbench:{extends:{from:'Base',parts:['Container','@Frame.Base'],reason:'枠の属性は Base と同じ'}}
 },
 composition:{part:'Container',of:'@Region',
  appearance:choose('narrow',{Tracks:['Fill'],RowTracks:['Auto','Fill'],HeightMode:'Fill'},{Tracks:['Auto','Fill'],RowTracks:['Auto','Fill'],HeightMode:'Fill'}),children:[
   {part:'Top',of:'@Region',props:{keepClear:true},appearance:choose('narrow',{Column:1,Row:1},{Column:2,Row:1}),children:[
    {slot:'titleBar',id:'TopContent',when:equals('variant','Base')},
    {part:'TitleBar',of:'TitleBar.Primary',when:equals('variant','Workbench'),props:{
     narrow:bind('narrow'),label:bind('titleBarContent.label'),leading:bind('titleBarContent.leading'),trailing:bind('titleBarContent.trailing'),
     functions:{label:bind('functionBarContent.label'),items:bind('menu'),onSelect:event('choose',raised(0))}
    }}
   ]},
   {part:'Side',of:'@Region',when:bind('sideShown'),appearance:{Column:1,Row:1,RowSpan:2,Direction:'Horizontal'},children:[
    {slot:'functionBar',id:'SideContent',when:equals('variant','Base')},
    {part:'FunctionBar',of:'FunctionBar.Primary',when:equals('variant','Workbench'),props:{
     label:bind('functionBarContent.label'),items:bind('entries'),secondary:bind('functionBarContent.secondary'),onSelect:event('choose',raised(0)),
     logo:nodes({part:'Logo',of:'Icon.Large',props:{src:bind('brand.logo'),label:bind('brand.name')}}),
     profile:choose(present('functionBarContent.profile'),nodes({part:'ProfileButton',of:'IconButton.Primary',props:{label:bind('functionBarContent.profile.label'),onClick:event('visit'),children:bind('functionBarContent.profile.content')}}))
    }}
   ]},
   {part:'Main',of:'@Region',props:{role:'Section',label:bind('label')},appearance:choose('narrow',{Column:1,Row:2},{Column:2,Row:2}),children:[{value:bind('children')}]},
   {part:'Common',of:'@Region',when:present('common'),props:{aboveClear:true},appearance:choose('narrow',{Position:'Absolute',Left:0,Bottom:0,ZIndex:1},{Position:'Absolute',Right:0,Bottom:0,ZIndex:1}),children:[{slot:'common',id:'CommonContent'}]}
  ]},
 // 上の帯・横の帯・主領域。横の帯は狭い幅で外す。
 layout:[{part:'TitleBar'},{part:'FunctionBar',variant:'Base',optional:true,when:'Wide'},{part:'FunctionBar',variant:'Workbench',when:'Wide'},{part:'Main'},{part:'Common',optional:true}]
} satisfies Definition
