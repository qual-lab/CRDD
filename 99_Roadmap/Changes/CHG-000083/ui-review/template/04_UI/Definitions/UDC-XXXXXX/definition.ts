import {attr,bind,present,solid,str,type Definition} from '@crdd/design'
import type {RecordRowScope as Scope} from '@ui/Product/RecordRow'
// 目的・責務・理由は component_definition.md に、見本は Samples/sample.json に書く。
// 部品の設計を、5つの概念（properties・styles・composition・methods・events）で一度だけ書く。描画・公開入力・Token・利用関係・説明は、ここから生成する。使わない概念は書かない。
export default {
 kind:'Components',owner:'RecordRow',
 properties:{
  name:'text',
  updated:{type:'text?',note:'〈更新日。渡さなければ表示しない〉'},
  // 表示用の値は、読み取り専用の get で求める。画面・通信に触れず、入力をそのまま渡すだけなら書かない。
  // 文は語をつながず、引数を持つ文全体を str で指す。
  updatedText:{type:'str?',get:({updated}:Scope)=>updated?str('Product.Record.Updated',{date:updated.replaceAll('-','/')}):undefined}
 },
 // 部品自身の見た目。使う部品の属性は、置いた場所ごとに自動で公開する。
 // 色は Fill に層として書く（solid は一色）。
 // 複数の部品に共通する属性は extends で受け継ぐ。受け継いだ属性は、元を変えればこの部品にも届く。
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr('Container','ColumnGap','Base.Structural.Tight.Gap'),
   attr('Name','Fill',solid('Base.Structural.Strong.Color')),
   attr('Updated','Fill',solid('Base.Structural.Muted.Color'))
  ]}
 },
 // 使う部品と、置き方・渡す値・条件。使う部品の初期値は、styles の tokens に「配置の名前.部位」の経路で書く。
 // 状態や計算から決めて渡す見た目は、配置の appearance に書く。書いた属性だけは、この部品の公開入力に現れない。
 composition:{part:'Container',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Wrap:true},children:[
  {part:'Name',of:'Text.BodyMedium',children:[{value:bind('name')}]},
  {part:'Updated',of:'Text.BodySmall',when:present('updatedText'),children:[{value:bind('updatedText')}]}
 ]},
 // 文字を置く面が、利用する場所で決まる場合は理由を書く。
 contrast:[{front:['Name','Updated'],outside:'置く場所の面で決まる'}]
} satisfies Definition
