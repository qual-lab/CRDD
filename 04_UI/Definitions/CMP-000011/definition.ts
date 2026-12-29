import {attr,bind,choose,type Definition,equals,event,not,present,raised,solid,style} from '@crdd/design'
import type {TabsMethods as Methods} from '@ui/Standard/Tabs'
// 同じ場所に出す内容を切り替える。選択中の項目にだけ Tab で入り、左右の矢印・Home・End で移ると同時に選ぶ。表示する内容は、利用側が TabPanel で持つ。
export default {
 kind:'Components',owner:'Tabs',
 types:{
  // panel は、項目ごとに別の本文を持つときの、その本文の名前。
  TabOption:{id:'text',label:'text',disabled:'boolean?',icon:'IconKey?',panel:'text?'}
 },
 properties:{
  label:'text',
  options:'TabOption[]',
  panel:{type:'text?',note:'切り替える本文（TabPanel）の名前。項目ごとに別の本文を持つときは、項目の panel に書く'},
  value:'text'
 },
 events:{
  onChange:{args:['text']}
 },
 methods:{
  move:{args:['text','text'],returns:'boolean',run:({options,onChange,children}:Methods,id:string,key:string)=>{
   const keys=options.filter(o=>!o.disabled).map(o=>o.id),i=keys.indexOf(id),
    to=key==='ArrowRight'?i+1:key==='ArrowLeft'?i-1:key==='Home'?0:key==='End'?keys.length-1:undefined
   if(to===undefined)return false
   const next=keys[(to+keys.length)%keys.length]
   if(next===undefined)return true
   onChange(next)
   children.Item(next)?.focus()
   return true
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color"),"Selected":"@Default","SelectedHover":"@Hover"}),
   attr("Text","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Hover":"@Selected","Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("Container","PaddingInline","Value.10px"),
   attr("Container","PaddingBlock","Value.6px"),
   attr("Container","MinHeight","Base.Interactive.Control.Height"),
   // 図柄と文字の間隔。図柄の寸法は Icon の Variant が持つ。
   attr("Container","Gap","Value.6px"),
   attr("List","Gap","Value.6px"),
   // 並びの折り返し・揃え・送り方と、項目を同じ幅でそろえる一行の数。端数の行は揃え（Justify）に従う。
   attr("List","RowGap","Base.Interactive.Control.Gap"),
   attr("List","Wrap","Value.true"),
   attr("List","Justify","Value.Start"),
   attr("List","Scroll","Value.None"),
   attr("List","Columns","Value.Auto"),
   attr("Indicator","Fill",{"Default":"Value.None","Selected":solid("Base.Interactive.Indicator.Color")},{role:"Line",side:"BlockEnd"}),
   attr("Indicator","Width","Value.2px",{role:"Line",side:"BlockEnd"}),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('Label.Text','FontSize','Base.Typography.Control.FontSize'),
   attr('CurrentLabel.Text','FontWeight','Base.Typography.Bold.FontWeight'),
   attr('CurrentLabel.Text','FontSize','Base.Typography.Control.FontSize')
  ]}
 },
 composition:{part:'List',of:'@Region',props:{role:'TabList',label:bind('label')},
  appearance:{Direction:'Horizontal',Align:'Center',ColumnGap:style('List.Gap')},children:[
  {part:'Item',of:'@Region',each:{of:bind('options'),as:'option',key:bind('option.id')},
   props:{role:'Tab',selected:equals('value',bind('option.id')),disabled:bind('option.disabled'),tabStop:equals('value',bind('option.id')),
    panel:choose(present('option.panel'),bind('option.panel'),bind('panel')),item:bind('option.id'),
    onPress:event('onChange',bind('option.id')),onKey:event('move',bind('option.id'),raised(0))},
   appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',MinHeight:style('Container.MinHeight'),ColumnGap:style('Container.Gap'),PaddingInline:style('Container.PaddingInline'),PaddingBlock:style('Container.PaddingBlock'),Background:{Fill:style('Background.Fill')},Text:{Fill:style('Text.Fill')}},children:[
   {part:'Icon',of:'Icon.Small',when:present('option.icon'),props:{icon:bind('option.icon')}},
   {part:'Label',of:'Text.BodyMedium',when:not(equals('value',bind('option.id'))),children:[{value:bind('option.label')}]},
   {part:'CurrentLabel',of:'Text.BodyMedium',when:equals('value',bind('option.id')),children:[{value:bind('option.label')}]},
   // 選択の線は、項目の大きさを変えないように、下端へ重ねる。
   {part:'Indicator',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Bottom:0}}
  ]}
 ]}
} satisfies Definition
