import {any,attr,bind,choose,type Definition,equals,event,not,type Placed,present,solid,style} from '@crdd/design'
import type {LegendItemScope as Scope} from '@ui/Standard/LegendItem'
// 印の形を Variant に持つ。名前・値・押せる状態は4つに共通で、Square の値を他が別名で参照する。
const row={Direction:'Horizontal',Align:'Center',Flow:'Inline'} as const
/** 印の色。省くと、強調の間は強調の色、それ以外は標準の色。 */
const ink=choose(present('color'),bind('color'),choose('active',style('EmphasisMarker.Fill'),style('Marker.Fill')))
const lined={Border:{Width:choose('active',style('EmphasisStroke.Width'),style('Stroke.Width')),Fill:'Current'}} as const
/** 印・名前・値。at は、二か所に置く配置の名前の区別。 */
const body=(at:string):Placed[]=>[
 {part:'Marker',...(at?{id:'Marker'+at}:{}),of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fixed',Height:{value:bind('mark.height'),unit:'px'},Text:{Fill:ink}},children:[
  {part:'Tile',...(at?{id:'Tile'+at}:{}),of:'@Region',when:equals('variant','Square'),appearance:{HeightMode:'Fill',Fill:'Current',Radius:style('Marker.Radius')}},
  {part:'Dot',...(at?{id:'Dot'+at}:{}),of:'@Region',when:equals('variant','Circle'),appearance:{HeightMode:'Fill',Fill:'Current',Radius:{value:50,unit:'%'}}},
  {part:'Mark',...(at?{id:'Mark'+at}:{}),of:'@Shape',when:any(equals('variant','Line'),equals('variant','Arrow')),props:{view:bind('mark.view')},appearance:{Width:{value:bind('mark.width'),unit:'px'},Height:{value:bind('mark.height'),unit:'px'}},children:[
   {part:'Line',...(at?{id:'Line'+at}:{}),of:'@Shape',props:{role:'Line',points:bind('mark.line'),dash:bind('mark.dash'),flat:true},appearance:lined},
   {part:'Tip',...(at?{id:'Tip'+at}:{}),of:'@Shape',when:equals('variant','Arrow'),props:{role:'Polygon',points:bind('mark.tip')},appearance:{Fill:'Current'}}
  ]}
 ]},
 // 長い名前は凡例の幅の中で折り返し、印と値は縮めない。
 {part:'Label',...(at?{id:'Label'+at}:{}),of:'Text.BodyMedium',props:{lines:'Anywhere'},children:[{value:bind('label')}]},
 {part:'ValueSpot',...(at?{id:'ValueSpot'+at}:{}),of:'@Region',when:present('value'),appearance:{WidthMode:'Hug',Text:{Fill:style('Value.Fill')}},children:[{part:'Value',...(at?{id:'Value'+at}:{}),of:'Text.BodyMedium',children:[{value:bind('value')}]}]}
]
export default {
 kind:'Components',owner:'LegendItem',
 types:{LegendMark:{width:'number',height:'number',view:'number[]',line:'number[]',tip:'number[]',dash:'number[]'}},
 properties:{
  label:'text',
  value:{type:'slot?',note:'0 は表示し、省くと何も出さない'},
  color:{type:'Color?',note:'印の色。省くと標準の色'},
  disabled:'boolean?',
  active:{type:'boolean?',note:'Arrow の強調（経路など）'},
  dashed:{type:'boolean?',note:'Line を破線にするか'},
  // 線の印の座標。破線は、両端が線になるように間を決める。
  mark:{type:'LegendMark',get:({active,dashed,styles}:Scope)=>{
   const width=styles.Marker.Width,thick=(active?styles.EmphasisStroke?.Width:undefined)??styles.Stroke?.Width??0,y=thick/2,
    long=styles.Arrow?.Width??0,half=styles.Arrow?.Height??0,end=width-(styles.Arrow?.MarginInline??0),dash=Math.min(thick*3,width/2)
   return {width,height:thick||width,view:[0,0,width,thick],line:[0,y,width,y],tip:[end-long,y-half,end,y,end-long,y+half],dash:dashed?[dash,width-dash*2]:[]}
  }}
 },
 events:{
  onSelect:{optional:true,note:'渡すと押せる項目にする。表示だけの項目は無効の見た目を持たない'}
 },
 styles:{
  'Square, Circle, Line, Arrow':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","MaxWidth","Value.100%"),
   attr("Container","Gap","Value.6px"),
   attr("Container","PaddingInline","Base.Structural.Tight.Gap"),
   attr("Container","PaddingBlock","Base.Structural.Tight.Gap"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default"}),
   attr("Text","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Disabled":solid("Base.Interactive.Disabled.Color")}),
   attr("Value","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Disabled":solid("Base.Interactive.Disabled.Color")}),
   // 押せる項目の枠。表示だけの項目とは、枠の有無で見分ける。印の色は枠に使わない。
   attr("Outline","Width","Base.Structural.Divider.Width",{role:"Line"}),
   attr("Outline","Fill",solid("Base.Structural.Outline.Color"),{role:"Line"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  'Square, Circle, Line':{tokens:[
   attr("Marker","Fill",solid("Base.Data.Primary.Color"),{role:"Surface"})
  ]},
  'Line, Arrow':{tokens:[
   attr("Marker","Width","Value.16px"),
   attr("Stroke","Width","Base.Data.Line.Width")
  ]},
  Square:{tokens:[
   attr("Marker","Width","Value.10px"),
   attr("Marker","Radius","Value.2px")
  ]},
  Circle:{tokens:[
   attr("Marker","Width","Value.8px")
  ]},
  Arrow:{tokens:[
   attr("Marker","Fill",solid("Base.Structural.Secondary.Color"),{role:"Surface"}),
   attr("EmphasisStroke","Width","Base.Data.LineHighlight.Width"),
   attr("EmphasisMarker","Fill",solid("Base.Accent.Default.Color"),{role:"Surface"}),
   // 矢印の先の三角（長さ・半分の高さ・線の端への重なり）。
   attr("Arrow","Width","Value.6px"),
   attr("Arrow","Height","Value.4px"),
   attr("Arrow","MarginInline","Value.-1px")
  ]}
 },
 // 印の色は利用側が渡せる（系列の自動配色か意味の色）。押せる項目だけが、操作の状態と焦点を持つ。
 composition:{group:[
  {part:'Container',id:'Choice',of:'@Region',root:true,when:present('onSelect'),props:{role:'Button',disabled:bind('disabled'),onPress:event('onSelect')},appearance:{...row,Border:{Width:style('Outline.Width'),Fill:style('Outline.Fill')}},children:body('')},
  {part:'Container',of:'@Region',root:true,when:not(present('onSelect')),appearance:row,children:body('Shown')}
 ]}
} satisfies Definition
