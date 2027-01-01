import {all,any,attr,bind,choose,type Definition,event,not,sequence,solid,style} from '@crdd/design'
// Variant は標準構成の Primary だけ。外枠・背景・区切りと左右の操作領域は Split Button が持つ。
// 左は Button（Toggle）で、外枠の中に収める寸法と面だけを変える。右の矢印は Icon の XXSmall、メニューの中身は Menu・Menu Item を使う。
export default {
 kind:'Components',owner:'SplitButton',
 // 公開入力。Web の型と照合する。
 types:{Item:{label:'text',disabled:'boolean',run:'event'}},
 properties:{
  label:'text',
  menuLabel:'text',
  items:'Item[]',
  disabled:'boolean?',
  toggleDisabled:'boolean?',
  menuDisabled:'boolean?',
  pinned:'boolean?',
  pressed:'boolean'
 },
 events:{
  onPressedChange:{args:['boolean']}
 },
 // メニューとボタンの間。位置と画面の端の扱いは Popover が決める。
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   // 質感は枠全体に一度だけ付け、中の切替には重ねない。
   attr("Plane","Material",{"Default":"Value.None","Selected":"Base.Interactive.Control.Material"}),
   attr('MainButton.Plane','Material',{"Default":"Value.None","Selected":"Value.None"}),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Background","Fill",{"Default":"Value.None","Selected":solid("Base.Interactive.Selected.Color")}),
   attr("Text","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("MenuButton","Width","Value.30px"),
   attr("MenuBackground","Fill",{"Default":"Value.None","Hover":solid("Opacity(Base.Accent.Default.Color,16%)"),"Pressed":"@Hover","Disabled":"@Default","Expanded":"@Hover"}),
   attr("MenuButton","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Divider","Width","Base.Structural.Divider.Width",{role:"Size"}),
   attr("Divider","Opacity","Value.0.55"),
   attr('MainButton.Container','Height','Value.100%'),
   attr('MainButton.Container','PaddingInline','Value.8px'),
   attr('MainButton.Border','Width','Value.0'),
   attr('MainButton.Background','Fill',{"Selected":"Value.None","SelectedHover":"@Hover","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected","Hover":solid("Opacity(Base.Accent.Default.Color,16%)")}),
   attr('Popover.Anchor','Offset','Base.Spacing.L2.Size')
  ]}
 },
 // 二つの操作は独立している。左の切替の姿は枠全体に示し、右の操作は、枠の中に収めた面だけを変える。
 composition:{part:'Container',of:'@Region',props:{selected:bind('pressed')},appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline',WidthMode:'Hug',Radius:style('Container.Radius')},children:[
  {part:'MainButton',of:'Button.Toggle',props:{pressed:bind('pressed'),onPressedChange:event('onPressedChange'),disabled:any('disabled','toggleDisabled')},appearance:{Container:{Radius:style('Container.Radius'),Corners:'Start'}},children:[{value:bind('label')}]},
  {part:'Popover',of:'Popover.Primary',props:{label:bind('menuLabel'),pinned:choose(all('pinned',not(any('disabled','menuDisabled'))),'Anchored')},slots:{
   trigger:[{part:'Tooltip',of:'Tooltip.Primary',props:{label:bind('menuLabel')},children:[
    {part:'MenuButton',of:'@Region',props:{role:'Button',label:bind('menuLabel'),expanded:bind('open'),disabled:any('disabled','menuDisabled'),onPress:event('toggle')},
     appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline',Height:{value:100,unit:'%'},Radius:'Inherit',Corners:'End',Fill:style('MenuBackground.Fill'),FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}},children:[
      {part:'Divider',of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:0,Top:{value:22.5,unit:'%'},Height:{value:55,unit:'%'},Fill:'Current'}},
      {part:'Turn',of:'@Region',props:{decorative:true},appearance:choose('open',{Rotate:180}),children:[{part:'Arrow',of:'Icon.XXSmall',props:{icon:'down'}}]}
     ]}
   ]}],
   children:[{part:'Menu',of:'Menu.Primary',children:[
    {part:'MenuItem',of:'MenuItem.Primary',omit:[{parts:["Icon"],reason:"項目に図柄を置かない"}],each:{of:bind('items'),as:'x',key:bind('x.label')},props:{disabled:bind('x.disabled'),onClick:sequence(event('close'),event('x.run'))},children:[{value:bind('x.label')}]}
   ]}]
  }}
 ]}
} satisfies Definition
