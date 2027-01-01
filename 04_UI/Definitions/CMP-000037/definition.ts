import {all,attr,bind,choose,type Definition,event,not,present,str} from '@crdd/design'
import type {ImageMethods as Methods,ImageScope as Scope} from '@ui/Standard/Image'
// Variant は収め方（Contain・Cover）。寸法は Frame と同じ決まりで、標準は幅いっぱい・高さは縦横比に従う。装飾は親が決めるため、Image 固有の外観は持たない。
export default {
 kind:'Components',owner:'Image',
 types:{NaturalSize:{width:'number',height:'number'}},
 properties:{
  src:{type:'text',note:'画像の所在。替えれば表示し直す'},
  alt:{type:'text',note:'代わりの文。読み込めないときは、欠損の表示の名前になる'},
  fallback:{type:'slot?',note:'読み込めないときに置くもの。省くと、欠損の図柄'},
  broken:{type:'text',state:true,default:'',note:'最後に読み込めなかった所在'},
  shown:{type:'boolean',get:({src,broken}:Scope)=>src!==''&&src!==broken}
 },
 events:{
  natural:{optional:true,args:['NaturalSize'],note:'読み込めた。画像そのものの幅・高さ'},
  failed:{optional:true}
 },
 methods:{
  loaded:{args:['number','number'],run:({natural}:Methods,width:number,height:number)=>natural?.({width,height})},
  fail({src,setBroken,failed}:Methods){setBroken(src);failed?.()}
 },
 styles:{
  'Contain, Cover':{extends:{from:'Frame.Base',reason:'共通の寸法。標準は置き場所の幅いっぱい'},tokens:[
   attr('Container','WidthMode','Value.Fill')
  ]}
 },
 composition:{group:[
  {part:'Picture',of:'@Image',root:true,when:bind('shown'),props:{source:bind('src'),alt:bind('alt'),onLoad:event('loaded'),onFail:event('fail')},
   appearance:{Fit:bind('variant')}},
  {value:bind('fallback'),when:all(not('shown'),present('fallback'))},
  {part:'Full',of:'Tooltip.Primary',when:all(not('shown'),not(present('fallback'))),props:{label:bind('alt'),show:present('alt')},children:[{part:'Missing',of:'@Region',root:true,
   props:{role:'Picture',label:choose(present('alt'),bind('alt'),str('Standard.Image.Missing'))},
   appearance:{Align:'Center',Justify:'Center'},children:[{part:'MissingIcon',of:'Icon.Medium',props:{icon:'image-missing'}}]}]}
 ]}
} satisfies Definition
