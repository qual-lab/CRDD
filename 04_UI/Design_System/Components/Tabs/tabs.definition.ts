import {bind,type Definition} from '../../Contracts/attributes.ts'
// Primary と Anchor は同じ値でも別の Semantic Token を持ち、片方を変えても他方は動かない。
export default {
 kind:'Components',owner:'Tabs',
 contract:"Primary／Anchor。Primary は同じ場所の内容を切り替え（押した項目だけを選択中にする）、Anchor は同じスクロール領域の節へ移る（手動のスクロールに追従する）。表示する内容（パネル）は含まない。Pressed は Hover と同じ見た目を受け継ぐ",
 attributes:[
  // Anchor：現在地は背景を塗らず、文字の色と下線で示す。現在地でない項目は弱い文字色。Hover の変化はない（D案の詳細内の節移動に合わせる）。
  bind(".sections button", "Background", "Color", "backgroundColor", "color.clear", "Anchor"),
  bind(".sections button", "Text", "Color", "color", {"Default":"Base.Structural.Muted.Color","Selected":"Base.Interactive.OnSelected.Color"}, "Anchor"),
  bind(".sections button", "Text", "FontSize", "fontSize", "text.nav", "Anchor"),
  bind(".sections button", "Container", "PaddingInline", "paddingInline", "space.cell-x", "Anchor"),
  bind(".sections button", "Container", "PaddingBlock", "paddingBlock", "space.cell-y", "Anchor"),
  bind(".sections button", "Container", "MinHeight", "minHeight", "size.section-tab", "Anchor"),
  bind(".sections nav", "List", "Gap", "columnGap", "space.section-tab-gap", "Anchor"),
  bind(".sections button", "Indicator", "Color", "borderBottomColor", {"Default":"color.clear","Selected":"Base.Interactive.Indicator.Color"}, "Anchor"),
  bind(".sections button", "Indicator", "Width", "borderBottomWidth", "size.tab-indicator", "Anchor"),
  bind(".tabs button", "Background", "Color", "backgroundColor", {"Default":"color.clear","Hover":"Base.Interactive.ItemHover.Color","Selected":"@Default","SelectedHover":"@Hover"},"Primary"),
  bind(".tabs button", "Text", "Color", "color", {"Default":"Base.Structural.Foreground.Color","Hover":"@Selected","Selected":"Base.Interactive.OnSelected.Color"},"Primary"),
  bind(".tabs button", "Text", "FontSize", "fontSize", "text.nav","Primary"),
  bind(".tabs button", "Container", "PaddingInline", "paddingInline", "space.tab-x","Primary"),
  bind(".tabs button", "Container", "PaddingBlock", "paddingBlock", "space.tab-y","Primary"),
  bind(".tabs button", "Container", "MinHeight", "minHeight", "Base.Interactive.Control.Height","Primary"),
  // 図柄と文字の間隔。図柄の寸法は Icon の Variant が持つ。
  bind(".tabs button", "Container", "Gap", "columnGap", "space.tab-icon-gap","Primary"),
  bind(".tabs", "List", "Gap", "columnGap", "space.tab-gap","Primary"),
  bind(".tabs button", "Indicator", "Color", "borderBottomColor", {"Default":"color.clear","Selected":"Base.Interactive.Indicator.Color"},"Primary"),
  bind(".tabs button", "Indicator", "Width", "borderBottomWidth", "size.tab-indicator","Primary")
 ]
} satisfies Definition
