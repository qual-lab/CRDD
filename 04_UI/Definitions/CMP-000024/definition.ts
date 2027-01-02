import {all,any,attr,bind,choose,conditional,type Definition,equals,event,not,present,solid,style} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const segmentInset='Value.2px'
const chosen=equals('value',bind('option.id'))
// Variant は外寸と項目の余白だけが違う。色・境界・角丸・内側の余白は共通の値を使う。Icon は、どの項目も図柄で示すときの、幅のそろった項目。
export default {
 kind:'Components',owner:'SegmentedControl',
 types:{
  // 図柄を渡した項目は、文字の代わりに図柄を示す。label は、読み上げの名前と、触れたときの説明に使う。
  Segment:{id:'text',label:'text',icon:'IconKey?',disabled:'boolean?'}
 },
 properties:{
  label:'text',
  options:'Segment[]',
  disabled:'boolean?',
  value:'text'
 },
 events:{
  onChange:{args:['text']}
 },
 styles:{
  'Primary, Compact, Icon':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   // 外枠の面（Track）と項目の面（Background）は部位を分け、項目の状態ごとの値を外枠の値で隠さない。
   attr("Track","Fill",solid("Base.Structural.Raised.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","PaddingInline",segmentInset),
   attr("Container","PaddingBlock",segmentInset),
   attr("Container","Gap","Value.2px"),
   attr("Option","Radius","Value.4px"),
   attr("Option","Opacity",{Default:"Value.1",Disabled:"Value.0.55"}),
   attr("Background","Fill",{Default:"Value.None",Hover:solid("Base.Interactive.ItemHover.Color"),Pressed:"@Hover",Disabled:"@Default",Selected:solid("Base.Accent.Default.Color"),SelectedHover:"@Selected",SelectedPressed:"@Selected",SelectedDisabled:"@Selected"}),
   attr("Text","Fill",{Default:solid("Base.Structural.Foreground.Color"),Selected:solid("Base.Accent.OnAccent.Color")}),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Offset","Base.Interactive.Focus.Offset")
  ]},
  Primary:{tokens:[
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Option","PaddingInline","Value.10px"),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('CurrentLabel.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]},
  Icon:{tokens:[
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Option","Width","Value.32px"),
   attr("Option","PaddingInline","Value.0")
  ]},
  Compact:{tokens:[
   attr("Container","Height",conditional('Value.30px',{coarse:'Value.44px'})),
   attr("Option","PaddingInline","Value.6px"),
   attr('Label.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('CurrentLabel.Text','FontWeight','Base.Typography.Bold.FontWeight'),
   // 小さい寸法では、文字も一段小さくする。
   attr('Label.Text','FontSize','Base.Typography.XXSmall.FontSize'),
   attr('Label.Text','LineHeight','Base.Typography.XXSmall.LineHeight'),
   attr('CurrentLabel.Text','FontSize','Base.Typography.XXSmall.FontSize'),
   attr('CurrentLabel.Text','LineHeight','Base.Typography.XXSmall.LineHeight')
  ]}
 },
 // 一つだけを選ぶ標準の入力を、見えないまま項目の全面に重ね、帯の見た目で描く。
 composition:{part:'Container',of:'@Region',props:{role:'RadioGroup',label:bind('label')},appearance:{Direction:'Horizontal',Align:'Stretch',Flow:'Inline',MaxWidth:{value:100,unit:'%'},Fill:style('Track.Fill')},children:[
  {part:'Tooltip',of:'Tooltip.Primary',each:{of:bind('options'),as:'option',key:bind('option.id')},props:{label:bind('option.label'),show:present('option.icon')},children:[{part:'Option',of:'@Region',props:{role:'Label'},
   appearance:{Justify:'Center',Align:choose(present('option.icon'),'Center'),Fill:style('Background.Fill'),Text:{Fill:style('Text.Fill')},FocusRing:{Width:style('FocusRing.Width'),Fill:style('FocusRing.Fill'),Offset:style('FocusRing.Offset')}},children:[
   {part:'Choice',of:'@Input',props:{role:'Radio',label:choose(present('option.icon'),bind('option.label')),value:bind('option.id'),checked:chosen,disabled:any('disabled','option.disabled'),onCheck:event('onChange',bind('option.id'))},
    appearance:{Position:'Absolute',Left:0,Top:0,Width:{value:100,unit:'%'},Height:{value:100,unit:'%'},Opacity:0}},
   // 選んだ項目だけを太字にする。太さは選択中の文字の部位（CurrentLabel）が持つ。
   {part:'Glyph',of:'Icon.Small',when:present('option.icon'),props:{icon:bind('option.icon')}},
   {part:'Label',of:'Text.BodyMedium',when:all(not(present('option.icon')),not(chosen)),props:{lines:'Keep'},children:[{value:bind('option.label')}]},
   {part:'CurrentLabel',of:'Text.BodyMedium',when:all(not(present('option.icon')),chosen),props:{lines:'Keep'},children:[{value:bind('option.label')}]}
  ]}]}
 ]},
 contrast:[
  // 選んでいない項目の面は塗りなしで、溝がそのまま見える。
  {face:'Background',under:'Track'}
 ]
} satisfies Definition
