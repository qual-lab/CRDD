import type {ContainerMethods as Methods,ContainerScope as Scope} from '@ui/Standard/Container'
import {all,any,attr,bind,choose,type Definition,equals,given,not,present,event,raised,solid,str,style} from '@crdd/design'
// Base は Frame を受け継ぎ、見出し（Header）・本文（Content）・下部（Footer）の構造を持つ。3つの領域はそれぞれ別の Frame で、同じ属性を独立に指定できる。
// 根から受け継ぐのは寸法・角丸・面・境界線・影。領域の並びは構造なので、根の向き・間隔・余白・スクロールは受け継がない（領域ごとに指定する）。
const strip=(region:'Header'|'Footer')=>[attr(region+'.Container','Direction','Value.Horizontal'),attr(region+'.Container','Align','Value.Center'),attr(region+'.Container','Wrap','Value.true'),attr(region+'.Container','HeightMode','Value.Hug'),attr(region+'.Container','MaxHeight','Value.100%')]
const band=(region:'Header'|'Footer')=>[attr(region+'.Container','Gap','Base.Spacing.L4.Size'),attr(region+'.Container','PaddingInline','Base.Structural.Panel.PaddingInline'),attr(region+'.Container','PaddingBlock','Value.5px')]
/** 選択の枠と印は、Card の枠の上へ重ねる。 */
const edge={value:-1,unit:'px'} as const
export default {
 kind:'Components',owner:'Container',
 // 公開入力。Web の型と照合する。
 properties:{
  memoryId:'text?',
  children:'slot?',
  label:'text?',
  as:{type:'text?',of:['Block','Section'],note:'枠の意味。省くと Block'},
  selected:'boolean?',
  disabled:'boolean?',
  selectable:'boolean?',
  header:'slot?',
  footer:'slot?',
  emphasized:{type:'boolean?',note:'選べる Card の、未選択のときに強調の枠を出す。選択中は選択の表示を優先する'},
  tabStop:{type:'boolean?',note:'選べる Card を Tab で入れるか。並びの中で一つだけにするとき false にする'},
  description:{type:'text?',note:'選べる Card の読み上げの説明。見た目には出さない'},
  pressable:{type:'boolean',get:({variant,selectable}:Scope)=>variant==='Card'&&!!selectable},
  chosen:{type:'boolean',get:({selected}:Scope)=>!!selected}
 },
 events:{
  onSelect:{optional:true},
  onKey:{optional:true,args:['text','boolean','boolean'],returns:'boolean?',note:'選べる Card で押したキーの名前と、Shift・Ctrl を押しているか。true を返すと、標準の働きを止める'}
 },
 methods:{
  focus:{public:true,note:'スクロールする本文か、選べる Card へ焦点を移す',run:({children,pressable}:Methods)=>{if(pressable)children.Choice?.focus();else children.Content?.focus()}}
 },
 styles:{
  'Base, Card, Panel':{tokens:[
   attr('Header','FontSize','Base.Typography.Body.FontSize')
  ]},
  Base:{extends:[
   {from:'Frame.Base',reason:'部品の枠に共通の属性'},
   {from:'Frame.Primary',parts:['Container.Radius','Background','Border','Plane.Shadow','Plane.Blur'],reason:'面・境界線・角丸・影は Frame と同じ。根の並び・余白・スクロールは領域の構造を崩すため受け継がない'}
  ],tokens:[
   ...strip('Header'),...strip('Footer'),
   attr('Content.Container','HeightMode','Value.Fill')
  ]},
  Card:{
   extends:{from:'Base',reason:'領域の構造は Base と同じ。情報のまとまりとしての外観と標準の間隔だけを変える'},
   tokens:[
   attr('Container','WidthMode','Value.Fill'),
   attr('Container','Radius','Base.Interactive.Control.Radius'),
   attr('Content.Container','Gap','Base.Spacing.L2.Size'),
   attr('Content.Container','PaddingInline','Base.Spacing.L5.Size'),
   attr('Content.Container','PaddingBlock','Base.Spacing.L5.Size'),
   // Card の外枠と面。選べる Card だけが状態を持つ。表示だけの Card の Hover は既定に戻す。
   attr("Border","Fill",{"Default":solid("Base.Structural.Divider.Color"),"Hover":solid("Opacity(Base.Accent.Vivid.Color,36%)"),"Selected":"@Default","SelectedHover":"@Hover"}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   // 選択中の枠は、外寸を変えないため、通常の枠の内側に同じ色の線を重ねて太く見せる。
   attr("Selection","Width","Value.1px"),
   attr("Selection","Fill",solid("Base.Structural.Divider.Color"),{role:"Line"}),
   attr("Plane","Shadow",{"Default":"Base.Structural.Surface.Shadow","Hover":"Value.None"}),
   attr("Background","Fill",{"Default":solid("Base.Structural.PanelSurface.Color"),"Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":"@Hover","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color"),"SelectedPressed":"@SelectedHover"}),
   attr("Plane","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Indicator","Width","Value.4px",{role:"Line",side:"InlineStart"}),
   attr("Indicator","Fill",solid("Base.Interactive.Indicator.Color"),{role:"Line",side:"InlineStart"}),
   // 選べる Card の強調の枠（emphasized のとき。Dependency Node の後続など）。選択中は選択の表示を優先する。
   attr("Emphasis","Width","Base.Structural.Divider.Width"),
   attr("Emphasis","Fill",solid("Base.Interactive.Indicator.Color"),{role:"Line"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]
  },
  Panel:{
   extends:{from:'Base',reason:'領域の構造は Base と同じ。作業面としての外観と帯の余白だけを変える'},
   tokens:[
   attr('Container','HeightMode','Value.Fill'),
   attr('Container','Radius','Base.Structural.Surface.Radius'),
   attr('Background','Fill',solid('Base.Structural.PanelSurface.Color')),
   attr('Border','Width','Base.Structural.Divider.Width'),
   attr('Plane','Blur','Base.Structural.Backdrop.Blur'),
   attr('Plane','Material','Base.Structural.PanelSurface.Material'),
   attr('Plane','Shadow','Base.Structural.Surface.Shadow'),
   ...band('Header'),...band('Footer'),
   attr('Content.Container','Gap','Base.Spacing.L4.Size'),
   attr('Content.Container','PaddingInline','Base.Structural.Panel.PaddingInline'),
   attr('Content.Container','PaddingBlock','Base.Spacing.L9.Size'),
   // 下部との境界は操作枠と同じ強さ（選定案）。見出しとの境界は Divider の既定のまま。
   attr('FooterDivider.Line','Fill',solid('Base.Structural.Outline.Color')),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color"))
  ]
  }
 },
 // 見出し・下部は中身を渡したときだけ現れ、境界は隣の領域と一緒に消える。本文は残りの高さを使い、本文だけがスクロールする。
 // 選べる Card は押せる面で、本文だけを持つ。中に別の操作を置かない。
 composition:{group:[
  {part:'Container',id:'Choice',of:'@Region',root:true,when:bind('pressable'),
   props:{role:'Button',label:bind('label'),describedBy:choose(present('description'),'Description'),pressed:bind('chosen'),disabled:bind('disabled'),tabStop:bind('tabStop'),onPress:event('onSelect'),onKey:event('onKey',raised(0),raised(1),raised(2))},
   children:[
    {part:'Content',id:'Face',of:'Frame.Primary',children:[{value:bind('children')}]},
    {part:'Description',of:'@Text',when:present('description'),props:{spoken:true},children:[{value:bind('description')}]},
    // 強調と選択の線は、外寸を変えないように、枠の上と内側へ重ねる。
    {part:'Emphasis',of:'@Region',when:all('emphasized',not('chosen')),props:{decorative:true},appearance:{Position:'Absolute',Left:edge,Right:edge,Top:edge,Bottom:edge,Radius:'Inherit',Border:{Width:style('Emphasis.Width'),Fill:style('Emphasis.Fill')}}},
    {part:'Selection',of:'@Region',when:bind('chosen'),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,Radius:'Inherit',Border:{Width:style('Selection.Width'),Fill:style('Selection.Fill')}}},
    // 印は、左だけが太い枠線として描く。内側の縁も、枠の角丸に沿って細くなる。
    {part:'Indicator',of:'@Region',when:bind('chosen'),props:{decorative:true},appearance:{Position:'Absolute',Left:edge,Right:edge,Top:edge,Bottom:edge,Radius:'Inherit'}}
   ]},
  {part:'Container',of:'@Region',root:true,when:not('pressable'),props:{role:choose(equals('as','Section'),'Section','None')},
   // 作業面（Panel）は、見出しがなくても、端まで届く行を角丸で切る。構造だけの Base は、面も角丸も持たない間は切らず、中に置いた面の影を残す。
   appearance:choose(any(equals('variant','Panel'),all(any(present('header'),present('footer')),any(not(equals('variant','Base')),given('Container.Radius')))),{Overflow:'Clip'}),
   children:[
    {part:'Header',of:'Frame.Primary',when:present('header'),props:{tabStop:false},children:[{value:bind('header')}]},
    {part:'HeaderDivider',of:'Divider.Horizontal',when:present('header')},
    {part:'Content',of:'Frame.Primary',props:{label:choose(present('label'),str('Standard.Layout.Contents',{name:bind('label')})),memoryId:bind('memoryId')},children:[
     {value:bind('children')},
     // 本文のスクロールバー。方向ごとに指定できる。
     {part:'VerticalBar',of:'ScrollBar.Vertical'},
     {part:'HorizontalBar',of:'ScrollBar.Horizontal'}
    ]},
    {part:'FooterDivider',of:'Divider.Horizontal',when:present('footer')},
    {part:'Footer',of:'Frame.Primary',when:present('footer'),props:{tabStop:false,keepClear:true},children:[{value:bind('footer')}]}
   ]}
 ]}
} satisfies Definition
