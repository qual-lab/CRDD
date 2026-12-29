import {any,attr,bind,clampZoom,event,nextZoom,present,str,zoomBounds,zoomChoices,type Definition} from '@crdd/design'
import type {ZoomControlMethods as Methods,ZoomControlScope as Scope} from '@ui/Standard/ZoomControl'
// 組としての間隔だけを持つ。ボタンと選択欄の寸法・状態・焦点は Icon Button（Primary）と Select（Compact）の Token をそのまま使い、ここで上書きしない。
export default {
 kind:'Components',owner:'ZoomControl',
 // 倍率の状態（百分率）。拡大・縮小できる部品の通知が、この形で渡す。
 types:{ZoomState:{value:'number',min:'number',max:'number',fit:'boolean'},ZoomStep:[1,-1]},
 properties:{
  label:{type:'text',default:str('Standard.View.Zoom')},
  value:{type:'number',note:'百分率。100 が原寸'},
  min:{type:'number',default:10},
  max:{type:'number',default:800},
  disabled:{type:'boolean',default:false,note:'組全体を無効にする（対象がないときなど）'},
  current:{type:'number',get:({value,min,max}:Scope)=>clampZoom(value,min,max),note:'許容範囲に収めた倍率。全体表示で得た 73% など、刻みの途中の値もそのまま持つ'},
  shown:{get:({current}:Scope)=>String(Math.round(current)),note:'表示だけを整数に丸める。拡大・縮小は丸める前の値から決める'},
  options:{get:({current,min,max}:Scope)=>zoomChoices(current,min,max).map(c=>({id:String(c),label:c+'%'}))},
  atMinimum:{get:({current,min,max}:Scope)=>zoomBounds(current,min,max).minimum},
  atMaximum:{get:({current,min,max}:Scope)=>zoomBounds(current,min,max).maximum}
 },
 events:{
  onChange:{args:['number']},
  fit:{optional:true,note:'全体表示。渡さないときは操作を出さない'}
 },
 methods:{
  shrink({value,min,max,onChange}:Methods){onChange(nextZoom(value,-1,min,max))},
  enlarge({value,min,max,onChange}:Methods){onChange(nextZoom(value,1,min,max))},
  choose:{args:['text'],run:({onChange}:Methods,scale:string)=>onChange(Number(scale))}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap")
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label'),disabled:bind('disabled')},appearance:{Direction:'Horizontal',Align:'Center',Flow:'Inline',WidthMode:'Hug'},children:[
  {part:'Shrink',of:'IconButton.Primary',props:{label:str('Standard.View.ZoomOut'),disabled:any('disabled','atMinimum'),onClick:event('shrink')},children:[{part:'ShrinkIcon',of:'Icon.Small',props:{icon:'zoom-out'}}]},
  {part:'Scale',of:'Select.Compact',omit:[{parts:["Label"],reason:"名前は読み上げだけに使う"}],props:{showLabel:false,label:str('Standard.View.Scale'),value:bind('shown'),options:bind('options'),disabled:bind('disabled'),onChange:event('choose')}},
  {part:'Enlarge',of:'IconButton.Primary',props:{label:str('Standard.View.ZoomIn'),disabled:any('disabled','atMaximum'),onClick:event('enlarge')},children:[{part:'EnlargeIcon',of:'Icon.Small',props:{icon:'zoom-in'}}]},
  {part:'FitButton',of:'IconButton.Primary',when:present('fit'),props:{label:str('Standard.View.Fit'),disabled:bind('disabled'),onClick:event('fit')},children:[{part:'FitIcon',of:'Icon.Small',props:{icon:'zoom-fit'}}]}
 ]}
} satisfies Definition
