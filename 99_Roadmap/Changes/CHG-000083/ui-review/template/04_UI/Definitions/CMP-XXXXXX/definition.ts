import {attr,bind,present,solid,type Definition} from '@crdd/design'
// 目的・責務・理由は component_definition.md に、見本は Samples/sample.json に書く。
// 複数の製品で使う部品。製品の名前・部品・文言・業務の判断を持たない。
export default {
 kind:'Components',owner:'Caption',
 properties:{
  title:'text',
  supporting:{type:'text?',note:'〈補足。渡さなければ場所も取らない〉'}
 },
 styles:{
  // 共通の枠の属性（幅・余白・位置・重なりなど）は、受け継いだところを変えればこの部品にも届く。
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr('Container','RowGap','Base.Structural.Tight.Gap'),
   attr('Supporting','Fill',solid('Base.Structural.Muted.Color'))
  ]}
 },
 composition:{part:'Container',of:'@Region',appearance:{Direction:'Vertical'},children:[
  {part:'Title',of:'Text.BodyMedium',children:[{value:bind('title')}]},
  {part:'Supporting',of:'Text.BodySmall',when:present('supporting'),children:[{value:bind('supporting')}]}
 ]},
 contrast:[{front:['Supporting'],outside:'置く場所の面で決まる'}]
} satisfies Definition
