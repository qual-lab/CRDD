import {all,attr,bind,equals,type Definition,solid} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const badgeRadius='Value.3px',badgeMark='Value.8px'
// 状態は意味上の種別。外観（Variant）ごとに部位を分ける。
// Neutral は意味の色を持たず、置いた場所の文字色を受け継ぐ。帯の上でも親から色を指定しない。意味の色（Accent など）は Token のまま保つ。
export default {
 kind:'Components',owner:'Badge',
 types:{BadgeTone:['Neutral','Accent','Success','Warning','Error','Quiet']},
 properties:{
  children:'slot',
  tone:{type:'BadgeTone',default:'Neutral',note:'意味の色。業務の状態から意味への変換は利用側が行う'}
 },
 styles:{
  Outlined:{
   extends:{from:'Text.BodySmall',parts:["Text"],reason:"根そのものが文字の要素で、書式は本文の補足と同じ"},
   tokens:[
   attr("Text","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color"),"Quiet":solid("Base.Structural.Secondary.Color")}),
   attr("Border","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color"),"Quiet":solid("Base.Structural.Secondary.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Container","Radius",badgeRadius),
   attr("Container","PaddingBlock","Value.1px"),
   attr("Container","PaddingInline","Value.6px"),
   attr('Text','FontWeight','Base.Typography.Regular.FontWeight'),
   attr('Text','LineHeight','Base.Typography.Small.LineHeight')
  ]
  },
  Filled:{
   extends:{from:'Text.BodySmall',parts:["Text"],reason:"根そのものが文字の要素で、書式は本文の補足と同じ"},
   tokens:[
   attr("Text","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color"),"Quiet":solid("Base.Structural.Secondary.Color")}),
   attr("Background","Fill",{"Accent":solid("Opacity(Base.Accent.Default.Color,10%)"),"Success":solid("Opacity(Base.Functional.Success.Color,10%)"),"Warning":solid("Opacity(Base.Functional.Warning.Color,10%)"),"Error":solid("Opacity(Base.Functional.Error.Color,10%)"),"Quiet":solid("Opacity(Base.Structural.Secondary.Color,10%)")}),
   attr("Container","Radius",badgeRadius),
   attr("Container","PaddingBlock","Value.2px"),
   attr("Container","PaddingInline","Value.7px"),
   attr('Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]
  },
  Dot:{
   extends:{from:'Text.BodyMedium',parts:["Text"],reason:"根そのものが文字の要素で、書式は操作の文字と同じ"},
   tokens:[
   attr("Text","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color"),"Quiet":solid("Base.Structural.Secondary.Color")}),
   attr("Mark","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.SuccessMark.Color"),"Warning":solid("Base.Functional.WarningMark.Color"),"Error":solid("Base.Functional.ErrorMark.Color"),"Quiet":solid("Base.Structural.Secondary.Color")},{role:"Surface"}),
   attr("Mark","Width",badgeMark),
   attr("Mark","Height",badgeMark),
   attr("Mark","Radius","Value.4px"),
   attr("Container","Gap","Value.6px"),
   attr('Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]
  },
  Plain:{
   extends:{from:'Text.BodyMedium',parts:["Text"],reason:"根そのものが文字の要素で、書式は操作の文字と同じ"},
   tokens:[
   attr("Text","Fill",{"Accent":solid("Base.Accent.Default.Color"),"Success":solid("Base.Functional.Success.Color"),"Warning":solid("Base.Functional.Warning.Color"),"Error":solid("Base.Functional.Error.Color"),"Quiet":solid("Base.Structural.Secondary.Color")}),
   attr('Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]
  },
  'Outlined, Filled, Dot, Plain':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}}
 },
 // 意味を持たない Neutral は、置いた場所の文字色で線・印を描き、面は同じ色を薄く敷く。
 composition:{part:'Container',of:'@Region',props:{kind:bind('tone')},appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline',ZIndex:0},children:[
  {part:'Tint',of:'@Region',when:all(equals('variant','Filled'),equals('tone','Neutral')),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,ZIndex:-1,Radius:'Inherit',Fill:'Current',Opacity:0.1}},
  {part:'Mark',of:'@Region',when:equals('variant','Dot'),props:{decorative:true,kind:bind('tone')},children:[
   {part:'PlainMark',of:'@Region',when:equals('tone','Neutral'),appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,Radius:'Inherit',Fill:'Current'}}
  ]},
  {part:'Words',of:'@Text',props:{lines:'Keep'},children:[{slot:'children',id:'Content'}]}
 ]}
} satisfies Definition
