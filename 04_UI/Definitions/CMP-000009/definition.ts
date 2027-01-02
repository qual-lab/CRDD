import {all,attr,bind,choose,type Definition,equals,event,not,present,solid,str} from '@crdd/design'
import type {TextFieldMethods as Methods,TextFieldScope as Scope} from '@ui/Standard/TextField'
// Primary と Search は外枠を共有する。Search は検索の図柄の色と、図柄の分の文字開始位置だけを持つ。
export default {
 kind:'Components',owner:'TextField',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  value:'text',
  required:'boolean?',
  disabled:'boolean?',
  invalid:{type:'boolean?',note:'値に誤りがあるか。枠の色と読み上げの両方に示す'},
  autoComplete:'text?',
  placeholder:'text?',
  readOnly:'boolean?',
  inField:{type:'boolean',condition:'Field',note:'外側（Form Field など）が、入力の名前と説明を示す'},
  hint:{type:'text?',get:({variant,placeholder,label}:Scope)=>variant==='Search'?placeholder??label:placeholder===label?undefined:placeholder,note:'値がない間の文。検索では、名前を枠の中に示す'}
 },
 events:{
  onChange:{args:['text']},
  onCommit:{optional:true,note:'書き終えた。Enter を押したか、焦点が離れた'},
  onKey:{optional:true,args:['text','boolean','boolean'],returns:'boolean?',note:'入力の中で押したキーと、Shift・Ctrl（macOS では Command）を押しているか。true を返すと、標準の働きを止める'}
 },
 methods:{
  focus:{public:true,note:'入力へ焦点を移す',run:({children}:Methods)=>children.Input.focus()},
  clear:{run:({onChange,children}:Methods)=>{onChange('');children.Input.focus()}}
 },
 styles:{
  'Primary, Search':{tokens:[
   attr("Background","Fill","Base.Interactive.Field.Fill"),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"ReadOnly":"@Default","Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","PaddingInline","Base.Interactive.Field.PaddingInline"),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Container","WidthMode","Value.Fill"),
   // 記入例は、入力した値と読み分けられる補足の色で示す。
   attr("Hint","Fill",solid("Base.Structural.Secondary.Color"),{role:"Text"}),
   // 折り返す並びで、次の行へ回るかを決める目安の幅。
   attr("Container","WidthBasis","Value.145px"),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  Search:{extends:{from:'Primary',parts:['Container','Text','@Frame.Base'],reason:'枠と文字の属性は Primary と同じ'},tokens:[
   attr("SearchIcon","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true}),
   attr("Clear","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true})
  ]},
  Primary:{extends:[{from:'Frame.Base',reason:'部品の枠に共通の属性'},{from:'Text.BodyMedium',parts:['Text'],reason:'入力の文字の書式は、本文の標準に従う'}]}
 },
 composition:{part:'Container',of:'@Region',props:{role:choose('inField','None','Label')},appearance:{Direction:'Horizontal',Align:'Center'},children:[
  {part:'SearchIcon',of:'Icon.Small',when:equals('variant','Search'),props:{icon:'search'}},
  {part:'Label',of:'Text.BodyMedium',when:all(equals('variant','Primary'),not('inField')),children:[{value:bind('label')}]},
  {part:'Input',of:'@Input',props:{role:choose(equals('variant','Search'),'Search','Text'),label:bind('label'),value:bind('value'),onEdit:event('onChange'),
    placeholder:bind('hint'),autoComplete:bind('autoComplete'),required:bind('required'),disabled:bind('disabled'),readOnly:bind('readOnly'),invalid:bind('invalid'),onCommit:event('onCommit'),onBlur:event('onCommit'),onKey:event('onKey')},
   appearance:{WidthMode:'Fill',HeightMode:'Fill'}},
  {part:'Clear',of:'IconButton.Primary',when:all(equals('variant','Search'),present('value'),not('disabled'),not('readOnly')),props:{label:str('Standard.Action.Clear'),onClick:event('clear')},children:[{part:'ClearIcon',of:'Icon.XSmall',props:{icon:'close'}}]}
 ]}
} satisfies Definition
