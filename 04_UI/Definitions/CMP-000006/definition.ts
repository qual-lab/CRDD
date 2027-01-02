import type {IconButtonMethods as Methods} from '@ui/Standard/IconButton'
import {attr,bind,choose,type Definition,equals,event,solid,style} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const iconButton='Value.8px',navButton='Value.12px'
// Variant は Primary（一回の操作）、Toggle（選択を保持）、Navigation（機能の入口と現在地）。置き場所の部品を参照しない。
// Primary と Toggle の外寸は中身（Icon・Avatar）の寸法に上下左右の余白を足して決まる。共通の値は Primary に置き、Toggle は別名で参照する。
// Primary は通常時に台座を持たず、置いた場所の文字色を図柄と焦点の枠に受け継ぐ。Hover・Pressed の面は受け継いだ色に掛ける割合（Overlay）。
// Navigation も外寸は中身（Icon の Small）の寸法に上下左右の余白を足して決まる（余白は Navigation 自身の値で、Primary・Toggle より広い）。画面の高さでは変えない（利用者の判断。D trial.27 は幅固定・高さを画面の高さで変えていた）。
// Navigation の色・印。
export default {
 kind:'Components',owner:'IconButton',
 // 公開入力。Web の型と照合する。
 properties:{
  behavior:{type:'text?',of:['Action','Navigation','Toggle']},
  pressed:{type:'boolean',variants:['Toggle'],note:'切替の、入っているか'},
  current:{type:'boolean?',variants:['Navigation'],note:'いまの場所か。押し直しても外れない'},
  label:'text',
  children:{type:'slot',count:1},
  disabled:'boolean?',
  expanded:{type:'boolean?',note:'この操作が開閉するものが開いているか'},
  isolated:{type:'boolean?',note:'押したことを、置いた面の選択・遷移へ伝えないか'}
 },
 events:{
  onPressedChange:{args:['boolean'],variants:['Toggle']},
  onClick:{optional:true,variants:['Primary','Navigation'],note:'一回の操作'}
 },
 methods:{
  focus:{public:true,note:'ボタンへ焦点を移す',run:({children}:Methods)=>children.Button?.focus()},
  press({pressed,onPressedChange,onClick}:Methods){onPressedChange?.(!pressed);onClick?.()}
 },
 styles:{
  'Primary, Toggle':{tokens:[
   attr("Container","PaddingInline",iconButton),
   attr("Container","PaddingBlock",iconButton),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  Primary:{
   select:{},
   tokens:[
   attr("Overlay","Opacity",{"Default":"Value.0","Hover":"Base.Interactive.CurrentHover.Opacity","Pressed":"Base.Interactive.CurrentPress.Opacity","Disabled":"@Default","Expanded":"@Hover"})
  ]
  },
  Toggle:{
   select:{behavior:'Toggle'},
   tokens:[
   attr("Plane","Material",{"Default":"Value.None","Selected":"Base.Interactive.Control.Material"}),
   attr("Icon","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")},{graphic:true}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color"),"SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"})
  ]
  },
  Navigation:{
   select:{behavior:'Navigation'},
   tokens:[
   // Navigation。機能の帯の上に置く Variant のため、図柄・背景・焦点は帯の上の値を使う。現在地の見た目は選択中（Selected）の値を使うが、状態は aria-current。
   attr("Container","PaddingInline",navButton),
   attr("Container","PaddingBlock",navButton),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("Icon","Fill",{"Default":solid("Base.Structural.OnBand.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")},{graphic:true}),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":"@Hover","Disabled":"@Default","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":"@Selected","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"}),
   attr("Plane","Material",{"Default":"Value.None","Selected":"Base.Interactive.Control.Material"}),
   attr("FocusRing","Fill",solid("Base.Interactive.FocusOnBand.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   // 現在地の印。幅は Token、高さ（ボタンの 65%）・位置（自身の外側の先頭）は固定で、Token にしない。色は図柄の色に従う。
   attr("Marker","Width","Value.3px"),
   // 印をボタンの外側へ出す距離。帯の幅とボタンの幅の差の半分（D trial.27 の left:-6px）に当たる。
   attr("Marker","MarginInline","Value.-6px")
  ]
  },
  'Primary, Toggle, Navigation':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}}
 },
 // 図柄だけの操作に、読み上げ名と、触れたときの説明を付ける。寸法は中身と余白で決まる。
 composition:{part:'Tooltip',of:'Tooltip.Primary',props:{label:bind('label')},children:[
  {part:'Button',of:'@Region',root:true,
   props:{role:'Button',label:bind('label'),pressed:bind('pressed'),current:choose('current','page'),expanded:bind('expanded'),disabled:bind('disabled'),isolated:bind('isolated'),onPress:event('press')},
   appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline',ZIndex:0,Text:{Fill:style('Icon.Fill')},FocusRing:{Fill:choose(equals('variant','Primary'),'Current',style('FocusRing.Fill'))}},
   children:[
    // 置いた場所の文字色を、割合を掛けて面に敷く。
    {part:'Overlay',of:'@Region',when:equals('variant','Primary'),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,ZIndex:-1,Radius:'Inherit',Fill:'Current'}},
    {part:'Marker',of:'@Region',when:bind('current'),props:{decorative:true},appearance:{Position:'Absolute',Anchor:'Left',Height:{value:65,unit:'%'},Fill:'Current'}},
    {slot:'children',id:'Content'}
   ]}
 ]}
} satisfies Definition
