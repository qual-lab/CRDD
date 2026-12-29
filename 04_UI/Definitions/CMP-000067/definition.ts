import type {TitleBarMethods as Methods} from '@ui/Standard/TitleBar'
import {all,any,attr,bind,choose,type Definition,event,present,sequence,solid,str,style} from '@crdd/design'
// 帯の面・文字・下端の境界と高さ・余白は Title Bar 自身が持つ。Application は配置だけを持ち、帯の外観を親から指定しない。
// 狭い幅は Variant ではなく表示の条件。横の余白を詰める値は Base の間隔の段階から取る。
/** 帯の領域どうしと、左右の領域の中の間隔。 */
const gap=choose('narrow',style('Narrow.Gap'),style('Container.Gap'))
export default {
 kind:'Components',owner:'TitleBar',
 // 狭い幅で機能を選ぶ入口に渡す機能群。Function Bar に渡す一覧と同じ ID・名前・現在地・可否を渡す。
 types:{
  TitleBarFunction:{id:'text',label:'text',current:'boolean?',disabled:'boolean?'},
  TitleBarFunctions:{label:'text?',items:'TitleBarFunction[]',onSelect:{type:'event',args:['text']}}
 },
 properties:{
  leading:'slot?',
  trailing:'slot?',
  functions:'TitleBarFunctions?',
  narrow:'boolean?',
  label:{type:'text',default:str('Standard.Navigation.CommonActions')},
  menuLabel:{get:choose(present('functions.label'),bind('functions.label'),str('Standard.Navigation.Functions'))}
 },
 methods:{
  visit:{args:['text','boolean'],note:'機能を選んだ。現在地を押し直しても知らせない',run:({functions}:Methods,id:string,current:boolean)=>{if(!current)functions?.onSelect(id)}}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Plane","Blur","Base.Structural.Backdrop.Blur"),
   attr("Background","Fill",solid("Base.Structural.PanelSurface.Color")),
   attr("Text","Fill",solid("Base.Structural.OnBand.Color")),
   attr("Text","FontSize","Base.Typography.Control.FontSize"),
   attr("Border","Fill",solid("Base.Structural.BandDivider.Color"),{side:"BlockEnd"}),
   attr("Border","Width","Base.Structural.Divider.Width",{side:"BlockEnd"}),
   attr("Container","MinHeight","Value.48px"),
   attr("Container","PaddingInline","Base.Structural.Frame.PaddingInline"),
   // 帯の領域どうしと、左右の領域の中の間隔。
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   // 狭い幅の表示（利用側が渡す narrow）で詰める、横の余白と間隔。
   attr("Narrow","PaddingInline","Base.Spacing.L2.Size"),
   attr("Narrow","Gap","Base.Spacing.L2.Size")
  ]}
 },
 // 左の領域は縮められ、中の部品が自身で名称を省略する。右の領域と機能の入口は縮めない。
 composition:{part:'Container',of:'@Region',props:{role:'Header',label:bind('label')},
  appearance:{Direction:'Horizontal',Align:'Center',MinWidth:0,Gap:gap,PaddingInline:choose('narrow',style('Narrow.PaddingInline'),style('Container.PaddingInline'))},children:[
  {part:'Popover',of:'Popover.Primary',when:all('narrow',present('functions')),props:{label:bind('menuLabel')},slots:{
   trigger:[{part:'MenuButton',of:'IconButton.Primary',props:{label:bind('menuLabel'),expanded:bind('open'),onClick:event('toggle')},children:[{part:'MenuIcon',of:'Icon.Small',props:{icon:'menu'}}]}],
   children:[{part:'Menu',of:'Menu.Primary',children:[
    {part:'MenuItem',of:'MenuItem.Primary',omit:[{parts:["Icon"],reason:"項目に図柄を置かない"}],each:{of:bind('functions.items'),as:'x',key:bind('x.id')},
     props:{current:bind('x.current'),disabled:bind('x.disabled'),onClick:sequence(event('close'),event('visit',bind('x.id'),any('x.current')))},children:[{value:bind('x.label')}]}
   ]}]
  }},
  {part:'Leading',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Fill',MinWidth:0,Gap:gap},children:[{value:bind('leading')}]},
  {part:'Trailing',of:'@Region',when:present('trailing'),appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Hug',Gap:gap},children:[{value:bind('trailing')}]}
 ]},
 contrast:[
  {role:'Base.Structural.OnBand.Color',back:'Background',name:'帯の文字',kind:'text'}
 ]
} satisfies Definition
