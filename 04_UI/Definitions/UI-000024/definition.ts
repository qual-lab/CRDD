import {attr,solid,type UIDefinition} from '@crdd/design'
export default {
 id:'UI-000024',
 defaultLocale:'ja-JP',
 namespace:'Standard',
 defaultBrand:'crdd',
 // 狭い幅は表示領域の幅、粗い入力は主な入力で決まる別の条件。どの値を変えるかは、それぞれの Token が持つ。
 conditions:{
  narrow:{basis:'viewport',maxWidth:880},
  coarse:{pointer:'coarse'}
 },
 // 背後はブラウザーの固定のぼかしに任せ、Shader は表面の反射だけを描く。描けないときは、不透明な基本面へ戻す。
 materials:{
  Glass:{
   parameters:{strength:{type:'number',required:true,min:0,max:1},tint:{type:'number',default:1,min:0,max:6}},
   shaders:{reflection:{target:'webgl',profile:'glsl-es-100',stage:'fragment',source:'Shaders/Glass.frag.glsl',uniforms:{
    uResolution:'geometry.rasterSize',uSize:'geometry.logicalSize',uRadius:'geometry.radius',uMaterial:'parameters.strength',uTint:'parameters.tint'
   }}},
   techniques:[{requires:['backdropBlur'],passes:[{shader:'reflection',output:'Overlay',resize:{
    // 155×105 は、反射帯の厚みを小さな面に合わせて変え始める大きさ（Glass.frag.glsl の scale）。
    mode:'NineSlice',referenceSize:{width:480,height:480},inset:{from:'geometry.radius',offset:2},minimumSize:{width:155,height:105}
   }}]}],
   fallback:{output:'BaseSurface',tokens:[
    attr('Background','Fill',solid('Base.Structural.Surface.Color')),
    attr('Border','Fill',solid('Base.Structural.Outline.Color'))
   ]}
  }
 },
 // 画面全体の下地と、部品が自身の値を持たないときの文字・焦点の枠。
 styles:{tokens:[
  attr('Background','Fill','Base.Structural.Canvas.Fill'),
  attr('Text','Fill',solid('Base.Structural.Foreground.Color')),
  attr('Text','FontFamily','Base.Typography.Sans.FontFamily'),
  attr('Text','FontSize','Base.Typography.Body.FontSize'),
  attr('Text','LineHeight','Base.Typography.Small.LineHeight'),
  attr('FocusRing','Fill',solid('Base.Interactive.Focus.Color')),
  attr('FocusRing','Width','Base.Interactive.Focus.Width')
 ]}
} satisfies UIDefinition
