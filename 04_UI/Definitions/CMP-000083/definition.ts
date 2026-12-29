import {attr,bind,type Definition,solid} from '@crdd/design'
/** この部品の中で一緒に変える値。 */
const scrollBar='Value.8px',thumb='Value.6px'
// 製品の領域の中のスクロールバー。独自の DOM・ドラッグを持たず、ブラウザー標準のスクロールに見た目だけを与える。
export default {
 kind:'Components',owner:'ScrollBar',
 styles:{
  'Vertical, Horizontal':{tokens:[
   attr("Track","Fill","Value.None"),
   // 縦横で同じ色にし、値は Vertical が持つ。
   attr("Thumb","Fill",{"Default":solid("Base.Structural.Outline.Color"),"Hover":solid("Opacity(Base.Accent.Vivid.Color,36%)"),"Pressed":solid("Opacity(Base.Accent.Default.Color,56%)")},{role:"Surface"})
  ]},
  Vertical:{
   extends:{from:'Frame.Base',parts:['Container.Width'],reason:'ブラウザー標準のバーで、長さと位置は送る領域が決める。太さだけを持つ'},
   tokens:[
   attr("Container","Width",scrollBar),
   // つまみだけの角丸。操作の角丸とは独立に変えられる。
   attr("Thumb","Radius",thumb)
  ]
  },
  Horizontal:{
   extends:{from:'Frame.Base',parts:['Container.Height'],reason:'ブラウザー標準のバーで、長さと位置は送る領域が決める。太さだけを持つ'},
   tokens:[
   attr("Container","Height",scrollBar),
   attr("Thumb","Radius",thumb)
  ]
  }
 },
 // 自身の要素を持たず、置いた領域の棒の見た目だけを決める。
 composition:{part:'Container',of:'@Region',props:{role:'ScrollBar',orientation:bind('variant')}}
} satisfies Definition
