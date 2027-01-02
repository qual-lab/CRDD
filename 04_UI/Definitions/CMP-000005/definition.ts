import {any,attr,bind,choose,type Definition,event,solid} from '@crdd/design'
import type {ButtonMethods as Methods} from '@ui/Standard/Button'
// 4つの Variant に共通する寸法・角丸・線・焦点・無効は、先頭の Primary に値を置き、他は別名で参照する。
// 文字の書式は Text の BodyMedium（Primary だけ太さ Semibold）を使い、Button では文字の大きさを持たない。
export default {
 kind:'Components',owner:'Button',
 properties:{
  behavior:{type:'text?',of:['Action','Toggle']},
  pressed:{type:'boolean',variants:['Toggle'],note:'切替の、入っているか'},
  disabled:'boolean?',
  unavailable:{type:'boolean?',note:'いまは押せない操作として読み上げるか。焦点は受けるため、押した後に押せなくなっても焦点を失わない'},
  children:'slot',
  expanded:{type:'boolean?',note:'この操作が開閉するものが開いているか'},
  label:{type:'text?',note:'読み上げ名。省くと中の文字を読む'}
 },
 events:{
  onPressedChange:{args:['boolean'],variants:['Toggle']},
  onClick:{optional:true,variants:['Primary','Secondary','Danger'],note:'一回の操作'}
 },
 methods:{
  focus:{public:true,note:'ボタンへ焦点を移す',run:({children}:Methods)=>children.Button.focus()},
  press({pressed,onPressedChange,onClick}:Methods){onPressedChange?.(!pressed);onClick?.()}
 },
 styles:{
  'Primary, Secondary, Danger, Toggle':{tokens:[
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Container","PaddingInline","Value.8px"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   // Hover・Pressed の透明度と倍率は、標準では変えない。使う場所で、状態ごとに指定できる。
   attr("Plane","Opacity",{"Default":"Value.1","Hover":"@Default","Pressed":"@Hover","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("Container","ScaleX",{"Default":"Value.1","Hover":"@Default","Pressed":"@Hover"}),
   attr("Container","ScaleY",{"Default":"Value.1","Hover":"@Default","Pressed":"@Hover"}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  // 質感は役割で決め、使う場所では指定しない。切替は、入っている間だけ付ける。
  Primary:{
   extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},
   select:{variant:'primary'},
   tokens:[
   attr("Plane","Material","Base.Interactive.Emphasis.Material"),
   attr("Background","Fill",{"Default":solid("Base.Accent.Default.Color"),"Hover":solid("Base.Structural.Strong.Color"),"Pressed":"@Hover","Disabled":"Value.None"}),
   attr("Border","Fill",{"Default":"Value.None","Disabled":solid("Base.Structural.Outline.Color")}),
   attr("Text","Fill",{"Default":solid("Base.Accent.OnAccent.Color"),"Disabled":solid("Base.Interactive.Disabled.Color")}),
   // Primary の焦点の線は面の外側に離して描く（塗りと重ねない）。
   attr("FocusRing","Offset","Base.Interactive.Focus.Offset"),
   attr('Label.Text','FontWeight','Base.Typography.Semibold.FontWeight')
  ]
  },
  Secondary:{
   select:{},
   tokens:[
   attr("Plane","Material","Base.Interactive.Control.Material"),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default"}),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   // 反転した面に置くときに、面を敷く Hover だけ元の文字色へ戻せるよう、状態で分ける。
   attr("Text","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Hover":"@Default","Pressed":"@Hover","Disabled":"@Default"})
  ]
  },
  Danger:{
   select:{variant:'danger'},
   tokens:[
   attr("Plane","Material","Base.Interactive.Control.Material"),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Opacity(Base.Functional.Danger.Color,10%)"),"Pressed":"@Hover","Disabled":"@Default"}),
   attr("Border","Fill",solid("Base.Functional.Danger.Color")),
   attr("Text","Fill",solid("Base.Functional.Danger.Color"))
  ]
  },
  Toggle:{
   select:{behavior:'Toggle'},
   tokens:[
   // 他の操作とつないで一つの枠に収めるとき、丸める側を選ぶ。
   attr("Container","Corners","Value.All"),
   attr("Plane","Material",{"Default":"Value.None","Selected":"Base.Interactive.Control.Material"}),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color"),"SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"}),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("Text","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")})
  ]
  },
  'Secondary, Danger, Toggle':{extends:{from:'Primary',parts:['Container','@Frame.Base'],reason:'枠の属性は Primary と同じ'}}
 },
 composition:{part:'Button',of:'@Region',
  props:{role:'Button',pressed:bind('pressed'),disabled:any('disabled','unavailable'),tabStop:choose('unavailable',true),label:bind('label'),expanded:bind('expanded'),onPress:event('press')},
  appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline'},
  children:[{part:'Label',of:'Text.BodyMedium',props:{lines:'Keep'},children:[{value:bind('children')}]}]
 }
} satisfies Definition
