import {attr,choose,type Definition,equals,solid,style} from '@crdd/design'
/** 線の向きによらず受け継ぐ、枠の属性。 */
const shared=['Container.Position','Container.Anchor','Container.X','Container.Y','Container.Left','Container.Right','Container.Top','Container.Bottom','Container.ZIndex','Container.TranslateX','Container.TranslateY','Container.Rotate','Container.ScaleX','Container.ScaleY','Container.TransformOrigin','Plane.Opacity','Motion','Presence'] as const
export default {
 kind:'Components',owner:'Divider',
 // 公開入力はない。
 properties:{},
 styles:{
  'Horizontal, Vertical':{tokens:[
   attr("Line","Fill",solid("Base.Structural.Divider.Color"),{role:"Surface"}),
   attr("Line","Width","Base.Structural.Divider.Width")
  ]},
  Horizontal:{
   extends:{from:'Frame.Base',parts:["Container.WidthMode","Container.Width","Container.MinWidth","Container.MaxWidth",...shared],reason:"線の長さ・位置・重なり順・変形・透明度・動きを持つ。太さは Line.Width が決めるため、高さの寸法は受け継がない"},tokens:[
   attr('Container','WidthMode','Value.Fill')
  ]},
  Vertical:{
   extends:{from:'Frame.Base',parts:["Container.HeightMode","Container.Height","Container.MinHeight","Container.MaxHeight",...shared],reason:"線の長さ・位置・重なり順・変形・透明度・動きを持つ。太さは Line.Width が決めるため、幅の寸法は受け継がない"},tokens:[
   attr('Container','HeightMode','Value.Fill'),
   attr('Container','Height','Value.1lh')
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Rule'},appearance:{Fill:style('Line.Fill'),Width:choose(equals('variant','Vertical'),style('Line.Width')),Height:choose(equals('variant','Horizontal'),style('Line.Width'))}}
} satisfies Definition
