import type {SelectMethods as Methods,SelectScope as Scope} from '@ui/Standard/Select'
import {all,attr,bind,choose,concat,type Definition,equals,event,not,present,sequence,solid,str} from '@crdd/design'
// Primary・Compact は入力欄の枠、Plain は枠なしで前景色を受け継ぐ。開いた一覧はどれも独自のメニュー。
// Compact は外枠を Primary と共有し、内側の余白だけを持つ。文字は Text（Primary は BodyLarge、Compact は BodyMedium）が持つ。
/** 現在値を示す配置。 */
const now=choose(equals('variant','Primary'),'LargeValue','MediumValue')
export default {
 kind:'Components',owner:'Select',
 types:{SelectOption:{id:'text',label:'text',disabled:'boolean?',supplement:'text?'}},
 properties:{
  disabled:'boolean?',
  label:'text',
  options:'SelectOption[]',
  pinned:'boolean?',
  value:'text',
  showLabel:{type:'boolean?',note:'名前を枠の中に示すか。省くと示す。false では見た目から隠し、読み上げる名前（名前と現在値）は保つ。Form Field の中では Form Field が名前を示す'},
  required:'boolean?',
  invalid:{type:'boolean?',note:'値に誤りがあるか。枠の色と読み上げの両方に示す'},
  inField:{type:'boolean',condition:'Field',note:'外側（Form Field など）が、名前と説明を示す'},
  framed:{type:'boolean',get:({variant}:Scope)=>variant!=='Plain'},
  titled:{type:'boolean',get:({framed,inField,showLabel}:Scope)=>framed&&!inField&&(showLabel??true),note:'名前を枠の中に見せるか'},
  hushed:{type:'boolean',get:({framed,inField,titled}:Scope)=>framed&&!inField&&!titled,note:'名前を読み上げだけに使うか'},
  current:{type:'text?',get:({options,value}:Scope)=>options.find(x=>x.id===value)?.label},
  shown:{get:choose(present('current'),bind('current'),str('Standard.State.Unselected'))}
 },
 events:{
  manage:{optional:true,variants:['Plain'],note:'選択肢を管理する画面へ進む。値は変えない'},
  onChange:{args:['text']}
 },
 methods:{
  pick:{args:['text'],run:({value,onChange}:Methods,id:string)=>{if(id!==value)onChange(id)}}
 },
 styles:{
  'Primary, Compact':{tokens:[
   attr("Background","Fill",{"Default":"Base.Interactive.Field.Fill","Hover":solid("Base.Interactive.ItemHover.Color")}),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  Primary:{select:{},tokens:[
   attr("Container","PaddingInline","Base.Interactive.Field.PaddingInline")
  ]},
  Compact:{extends:{from:'Primary',parts:['Container','@Frame.Base'],reason:'枠の属性は Primary と同じ'},tokens:[
   attr("Container","PaddingInline","Value.4px")
  ]},
  Plain:{tokens:[
   // Plain。枠と通常の背景を持たず、前景色を受け継ぐ。面（Overlay）と焦点の枠（FocusRing）は受け継いだ色に掛ける割合で、色そのものは置いた場所が決める。
   attr("Overlay","Opacity",{"Default":"Value.0","Hover":"Base.Interactive.CurrentHover.Opacity","Pressed":"Base.Interactive.CurrentPress.Opacity","Disabled":"@Default","Expanded":"@Hover"}),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","MinHeight","Base.Interactive.Control.Height"),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("Plane","Material","Base.Interactive.Control.Material"),
   attr("FocusRing","Opacity","Value.1"),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("FocusRing","Offset","Base.Interactive.FocusInset.Offset"),
   attr('Value.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]},
  'Primary, Plain':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}}
 },
 // 入力欄の枠（Primary・Compact）は、名前と現在値を一つの操作の中に並べる。Form Field の中では Form Field が名前を示す。どちらも、名前と現在値を読み上げる。
 // Plain は、置いた場所の文字色を割合を掛けて面と焦点の線に使う。名前は読み上げだけに使う。
 composition:{part:'Popover',of:'Popover.Primary',props:{label:bind('label'),pinned:all('pinned',not('disabled'))},slots:{
  trigger:[{part:'Whole',of:'Tooltip.Primary',props:{label:bind('shown'),show:all(not('framed'),present('current'),not('open'))},children:[{part:'Container',of:'@Region',root:true,
   props:{role:'Button',expanded:bind('open'),fielded:bind('framed'),disabled:bind('disabled'),invalid:bind('invalid'),onPress:event('toggle'),
    label:choose('framed',choose('hushed',concat(bind('label'),' ',bind('shown'))),str('Standard.Format.Labeled',{label:bind('label'),value:bind('shown')})),
    labelledBy:choose('framed',[choose('titled','Label'),choose(not('hushed'),now)]),describedBy:choose('required','Required')},
   appearance:choose('framed',
    {Direction:'Horizontal',Align:'Center',TextAlign:'Start',Gap:{value:8,unit:'px'},FocusRing:{Offset:{value:-3,unit:'px'}}},
    {Direction:'Horizontal',Align:'Center',TextAlign:'Start',Flow:'Inline',MaxWidth:{value:100,unit:'%'},ZIndex:0,FocusRing:{Fill:'Current'}}),
   children:[
    {part:'Overlay',of:'@Region',when:not('framed'),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,ZIndex:-1,Radius:'Inherit',Fill:'Current'}},
    {part:'Label',of:'Text.BodyMedium',when:bind('titled'),children:[{value:bind('label')}]},
    {part:'Value',id:'LargeValue',of:'Text.BodyLarge',when:equals('variant','Primary'),props:{lines:'One'},appearance:{Container:{WidthMode:'Fill'}},children:[{value:bind('shown')}]},
    {part:'Value',id:'MediumValue',of:'Text.BodyMedium',when:not(equals('variant','Primary')),props:{lines:'One'},appearance:choose('framed',{Container:{WidthMode:'Fill'}}),children:[{value:bind('shown')}]},
    {part:'Arrow',of:'Icon.XXSmall',props:{icon:'down'}},
    {part:'Required',of:'@Text',when:bind('required'),props:{spoken:true},children:[{value:str('Standard.State.Required')}]}
   ]}]}],
  children:[{part:'Menu',of:'Menu.Primary',children:[
   {part:'ManageItem',of:'MenuItem.Next',when:present('manage'),props:{icon:'settings',onClick:sequence(event('close'),event('manage'))},children:[{value:str('Standard.Action.Manage',{name:bind('label')})}]},
   {part:'MenuItem',of:'MenuItem.Primary',omit:[{parts:['Icon'],reason:'項目に図柄を置かない'}],each:{of:bind('options'),as:'x',key:bind('x.id')},
    props:{disabled:bind('x.disabled'),current:equals('x.id',bind('value')),supplement:bind('x.supplement'),onClick:sequence(event('close'),event('pick',bind('x.id')))},children:[{value:bind('x.label')}]}
  ]}]
 }}
} satisfies Definition
