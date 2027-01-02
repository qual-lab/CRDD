import {any,attr,bind,choose,equals,event,present,solid,style,type Definition} from '@crdd/design'
export default {
 kind:'Components',owner:'MenuItem',
 properties:{
  children:'slot',
  icon:'IconKey?',
  supplement:'slot?',
  current:{type:'boolean?',variants:['Primary'],note:'選択肢の、いまの値か。先頭に印を示す'},
  next:{type:'boolean?',note:'別の画面へ進む項目か。末尾に印を示す'},
  disabled:'boolean?',
  unavailable:{type:'boolean?',note:'選べない項目として読み上げるか。焦点は受け、内容を読めるようにする'}
 },
 events:{
  onClick:{optional:true}
 },
 styles:{
  'Primary, Next':{tokens:[
   attr("Container","MinHeight","Base.Interactive.RowAction.Height"),
   attr("Container","PaddingInline","Value.10px"),
   // 角丸は標準では付けず、面を持つテーマが決める。
   attr("Container","Radius","Value.0"),
   attr("Plane","Opacity",{Default:"Value.1",Disabled:"Base.Interactive.Disabled.Opacity"}),
   // 先頭の印・図柄、本文、補足、末尾の印の間隔。
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   // 補足。
   attr('Supplement','Fill',solid('Base.Structural.Secondary.Color')),
   attr('Supplement','FontSize','Base.Typography.XXSmall.FontSize'),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color"))
  ]},
  Primary:{
   extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},
   select:{},
   tokens:[
   attr("Background","Fill",{Default:"Value.None",Hover:solid("Base.Interactive.ItemHover.Color"),Pressed:"@Hover",Disabled:"@Default",Selected:solid("Base.Interactive.Selected.Color"),SelectedHover:"@Selected",SelectedPressed:"@Selected",SelectedDisabled:"@Selected"}),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   // 先頭の図柄は、項目の名前を説明する補足。
   attr("Icon","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true}),
   attr("Text","FontSize","Base.Typography.Control.FontSize")
  ]
  },
  Next:{
   extends:{from:'Primary',parts:['Container','@Frame.Base'],reason:'枠の属性は Primary と同じ'},
   select:{next:true},
   tokens:[
   attr("Background","Fill",{Default:"Value.None",Hover:solid("Base.Interactive.ItemHover.Color"),Pressed:"@Hover",Disabled:"@Default"}),
   // Next：別画面へ進むコマンド。Primary との差（強調色・14px の文字、末尾の印は文字と同じ色、下の区切り線）だけを持つ。
   // 反射と面は親のぼかしの上に重ね、自身ではぼかさない。
   attr("Plane","Material","Base.Interactive.Control.Material"),
   attr("Text","Fill",solid("Base.Accent.Default.Color")),
   attr("Text","FontSize","Base.Typography.Body.FontSize"),
   attr("Divider","Fill",solid("Base.Structural.Outline.Color"),{side:"BlockEnd"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{side:"BlockEnd"})
  ]
  }
 },
 // 先頭の印は選択肢の現在値、末尾の印は別の画面へ進むこと。本文は省略せず折り返し、補足と末尾の印は右へ寄せる。
 composition:{part:'Container',of:'@Region',props:{role:'Button',current:choose('current','true'),disabled:any('disabled','unavailable'),tabStop:choose('unavailable',true),onPress:event('onClick')},
  appearance:{Direction:'Horizontal',Align:'Center',Width:{value:100,unit:'%'},BlockEnd:{Fill:style('Divider.Fill'),Width:style('Divider.Width')}},children:[
  {part:'Mark',of:'@Text',when:bind('current'),props:{decorative:true},children:[{value:'✓'}]},
  {part:'Icon',of:'Icon.Small',when:present('icon'),props:{icon:bind('icon')}},
  {part:'Label',of:'@Text',props:{lines:'Anywhere'},appearance:{WidthMode:'Fill',TextAlign:'Start'},children:[{value:bind('children')}]},
  {part:'Supplement',of:'@Text',when:present('supplement'),children:[{value:bind('supplement')}]},
  {part:'NextMark',of:'@Text',when:equals('variant','Next'),props:{decorative:true},children:[{value:'›'}]}
 ]}
} satisfies Definition
