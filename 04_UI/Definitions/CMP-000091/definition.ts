import {attr,bind,type Definition,solid} from '@crdd/design'
import type {FrameMethods as Methods} from '@ui/Standard/Frame'
// すべての部品の寸法の決まりと、横並び・縦積みの配置を持つ土台。標準は透明・装飾なし・余白なし。
// 間隔（Gap）と軸ごとの余白（PaddingInline・PaddingBlock）は、辺・行・列ごとの属性が標準で参照する。辺・行・列を指定した場所だけ、その値が軸の値に優先する。
// 自身のスクロールバーの色・太さは持たない。Scroll Bar も Frame の寸法を受け継ぐため、Frame から使うと循環する（スクロールバーの差は Container が持つ）。
export default {
 kind:'Components',owner:'Frame',
 properties:{
  memoryId:{type:'text?',note:'スクロール位置を覚える名前。同じ名前の間は、描き直しても、閉じてから開き直しても元の位置へ戻す'},
  role:{type:'text?',of:['Group','Section','Region','Status','Alert','Paragraph','Heading1','Heading2','Heading3'],note:'枠の意味。省くと、意味を持たない領域。文字の大きさとは別に決める'},
  label:{type:'text?',note:'スクロールする枠と、意味を持つ枠の読み上げ名'},
  tabStop:{type:'boolean?',note:'スクロールする枠を Tab で入れる領域にするか。中に操作があり、そこから送れる枠だけ false にする'},
  keepClear:{type:'boolean?',note:'上に重ねる共通の表示（通知など）に、この枠を覆わせない'},
  children:'slot?'
 },
 methods:{
  focus:{public:true,note:'枠へ焦点を移す。スクロールする枠だけが受け取る',run:({children}:Methods)=>children.Container.focus()}
 },
 styles:{
  // 置いて使う Frame。並び・余白・スクロールと外観を足す。
  Primary:{extends:{from:'Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Direction","Value.Vertical"),
   attr("Container","Align","Value.Stretch"),
   attr("Container","Justify","Value.Start"),
   attr("Container","Wrap","Value.false"),
   attr("Container","Gap","Value.0"),
   attr("Container","RowGap","~Gap"),
   attr("Container","ColumnGap","~Gap"),
   attr("Container","PaddingInline","Value.0"),
   attr("Container","PaddingInlineStart","~PaddingInline"),
   attr("Container","PaddingInlineEnd","~PaddingInline"),
   attr("Container","PaddingBlock","Value.0"),
   attr("Container","PaddingBlockStart","~PaddingBlock"),
   attr("Container","PaddingBlockEnd","~PaddingBlock"),
   attr("Container","Radius","Value.0"),
   attr("Container","Scroll","Value.None"),
   attr("Container","Scrollbar","Value.Auto"),
   attr("Background","Fill","Value.None"),
   attr("Border","Fill",solid("Base.Structural.Outline.Color")),
   attr("Border","Width","Value.0"),
   attr("Border","Style","Value.Solid"),
   attr("Plane","Shadow","Value.None"),
   attr("Plane","Blur","Value.0")
  ]},
  // どの部品の枠にも共通の属性。部品が extends で受け継ぎ、その部品の根で描く。
  Base:{tokens:[
   attr("Container","WidthMode","Value.Auto"),
   attr("Container","HeightMode","Value.Auto"),
   // 並びの向きと同じ軸の Fill が、残りを分け合う比。合計は問わない。0 は残りを受け取らない（場所は残る）。
   attr("Container","WidthWeight","Value.1"),
   attr("Container","HeightWeight","Value.1"),
   // Fixed のときだけ使う寸法。標準は親の寸法いっぱい。
   attr("Container","Width","Value.100%"),
   attr("Container","Height","Value.100%"),
   attr("Container","MinWidth","Value.None"),
   attr("Container","MaxWidth","Value.None"),
   attr("Container","MinHeight","Value.None"),
   attr("Container","MaxHeight","Value.None"),
   // 見せ方。Hidden は場所だけを残し、Collapsed は場所も間隔も空ける。どちらも実体を保つ（作る・捨てるは、置く側の when が決める）。
   attr("Container","Visibility","Value.Visible"),
   // 置き方。Absolute のときだけ、基準点からのずれか、辺からの距離で置く。
   attr("Container","Position","Value.Auto"),
   attr("Container","Anchor","Value.TopLeft"),
   attr("Container","X","Value.0"),
   attr("Container","Y","Value.0"),
   attr("Container","Left","Value.None"),
   attr("Container","Right","Value.None"),
   attr("Container","Top","Value.None"),
   attr("Container","Bottom","Value.None"),
   attr("Container","ZIndex","Value.Auto"),
   // 描いた後の変形。拡縮、回転、移動の順に効き、並びの中で占める場所は変えない。
   attr("Container","TranslateX","Value.0"),
   attr("Container","TranslateY","Value.0"),
   attr("Container","Rotate","Value.0"),
   attr("Container","ScaleX","Value.1"),
   attr("Container","ScaleY","Value.1"),
   attr("Container","TransformOrigin","Value.Center"),
   // 部品全体の透明度。塗りの色ごとの透明度とは別。
   attr("Plane","Opacity","Value.1"),
   // 状態の間と表示の出入りの動き。標準はどの属性も動かさない。
   attr("Motion","Target","Value.None"),
   attr("Motion","Duration","Value.0"),
   attr("Motion","Delay","Value.0"),
   attr("Motion","Easing","Value.Linear"),
   // 現れる前（Enter）と消えた後（Exit）の姿。表示中の姿との差で書き、標準は差なし。Exit は Enter に従う。
   attr("Presence","Opacity",{"Enter":"Value.1","Exit":"@Enter"}),
   attr("Presence","TranslateX",{"Enter":"Value.0","Exit":"@Enter"}),
   attr("Presence","TranslateY",{"Enter":"Value.0","Exit":"@Enter"}),
   attr("Presence","Rotate",{"Enter":"Value.0","Exit":"@Enter"}),
   attr("Presence","ScaleX",{"Enter":"Value.1","Exit":"@Enter"}),
   attr("Presence","ScaleY",{"Enter":"Value.1","Exit":"@Enter"})
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:bind('role'),label:bind('label'),memory:bind('memoryId'),tabStop:bind('tabStop'),keepClear:bind('keepClear')},children:[{value:bind('children')}]}
} satisfies Definition
