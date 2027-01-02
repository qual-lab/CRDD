import {attr,bind,choose,conditional,type Definition,equals,present,solid} from '@crdd/design'
// Vertical と Horizontal は外観の値を共有し、並べる向きだけが違う。2番目の Variant は先頭の値を参照する。
export default {
 kind:'Components',owner:'FormGroup',
 // 公開入力。Web の型と照合する。
 properties:{
  label:'text',
  description:'text?',
  children:'slot'
 },
 styles:{
  'Vertical, Horizontal':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Structural.Surface.Radius"),
   attr("Container","PaddingInline",conditional('Value.16px',{narrow:'Value.12px'})),
   attr("Container","PaddingBlock","Value.10px"),
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Items","Gap",conditional('Value.16px',{narrow:'Value.12px'})),
   attr("Description","Fill",solid("Base.Structural.Secondary.Color")),
   attr('Label.Text','FontWeight','Base.Typography.Semibold.FontWeight'),
   // 補足の文字は、周りの文と同じ行の高さで読む。
   attr('Description.Text','LineHeight','Base.Typography.Small.LineHeight')
  ]}
 },
 // 狭い幅は表示の条件であり、Variant にしない。列の構成と画面幅に応じた配分は、置く側が持つ。
 composition:{part:'Container',of:'@Region',props:{role:'Fieldset',describedBy:choose(present('description'),'Description')},children:[
  {part:'Caption',of:'@Region',props:{role:'Caption'},children:[{part:'Label',of:'Text.BodyMedium',children:[{value:bind('label')}]}]},
  {part:'Description',of:'Text.BodySmall',when:present('description'),children:[{value:bind('description')}]},
  {part:'Items',of:'@Region',appearance:choose(equals('variant','Horizontal'),{Direction:'Horizontal',Align:'Start',ItemWidth:{value:200,unit:'px'}}),children:[{value:bind('children')}]}
 ]}
} satisfies Definition
