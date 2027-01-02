import {attr,bind,event,present,type Definition,solid} from '@crdd/design'
export default {
 kind:'Components',owner:'WorkCard',
 properties:{
  identifier:'text',
  name:'text',
  meta:{type:'text',note:'担当と期限。担当未定などの文言は利用側が決める'},
  attention:{type:'text?',note:'判断待ち・受入・先行待ちなど。必要なときだけ渡す'},
  selected:'boolean'
 },
 events:{
  onSelect:{}
 },
 styles:{
  Primary:{extends:{from:'Container.Card',parts:['@Frame.Base'],reason:'外枠は部位 Card が引き受ける'},tokens:[
   attr("Name","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Meta","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Attention","Fill",solid("Base.Functional.Warning.Color")),
   attr('Card.Content.Container','RowGap','Base.Structural.Tight.Gap'),
   attr('Name.Text','FontWeight','Base.Typography.Medium.FontWeight'),
   attr('Attention.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 // カード全体が一つの選択操作。読み上げ名は渡さず、中の文字をそのまま読ませる。
 composition:{part:'Container',of:'@Region',children:[{
  part:'Card',of:'Container.Card',omit:[{parts:["Header","HeaderDivider","Footer","FooterDivider","VerticalBar","HorizontalBar","Content.Container.Scroll","Content.Container.Scrollbar"],reason:"選べる Card は本文だけを持ち、スクロールしない"}],props:{selectable:true,selected:bind('selected'),onSelect:event('onSelect')},
  children:[
   {part:'Identifier',of:'Identifier.Primary',props:{value:bind('identifier'),essential:true}},
   {part:'Name',of:'Text.BodyLarge',props:{lines:'Natural'},children:[{value:bind('name')}]},
   {part:'Meta',of:'Text.BodyMedium',children:[{value:bind('meta')}]},
   {part:'Attention',of:'Text.BodySmall',when:present('attention'),children:[{value:bind('attention')}]}
  ]
 }]},
 contrast:[
  {front:['Name','Meta','Attention','Identifier.Text'],back:'Card.Background'}
 ]
} satisfies Definition
