import {bind,type Definition} from '../../Contracts/attributes.ts'
// Variant は標準構成の Primary だけ。外枠・背景・区切りと左右の操作領域は Split Button が持つ。
// 左の文字書式は Button（Toggle）の Text、右の矢印は Icon の XXSmall、メニューの中身は Menu・Menu Item を使う。
const main='.bulk>.action:first-child',menu='.bulk>.arrow',both='.bulk>.action'
export default {
 kind:'Components',owner:'SplitButton',
 contract:"左は選択を保持する切替、右はメニューを開く独立した操作。0件OFFは両方無効、0件ONは左だけ有効。メニューを開いても切替は変わらない。Escで右に復帰",
 attributes:[
  bind(".bulk","Container","Height","height","Base.Interactive.Control.Height","Primary"),
  bind(".bulk","Container","Radius","borderRadius","Base.Interactive.Control.Radius","Primary"),
  bind(".bulk","Border","Color","borderColor",{"Default":"Base.Structural.Outline.Color","Selected":"Base.Interactive.OnSelected.Color"},"Primary"),
  bind(".bulk","Border","Width","borderWidth","Base.Structural.Divider.Width","Primary"),
  bind(".bulk","Border","Style","borderStyle","line.solid","Primary"),
  bind(".bulk","Background","Color","backgroundColor",{"Default":"color.clear","Selected":"Base.Interactive.Selected.Color"},"Primary"),
  bind(".bulk","Text","Color","color",{"Default":"Base.Structural.Foreground.Color","Selected":"Base.Interactive.OnSelected.Color"},"Primary"),
  bind(main,"MainButton","PaddingInline","paddingInline","space.split-main","Primary"),
  bind(main,"MainBackground","Color","backgroundColor",{"Default":"color.clear","Hover":"color.bulk-hover","Pressed":"@Hover","Disabled":"@Default"},"Primary"),
  bind(menu,"MenuButton","Width","width","size.arrow-area","Primary"),
  bind(menu,"MenuBackground","Color","backgroundColor",{"Default":"color.clear","Hover":"color.bulk-hover","Pressed":"@Hover","Disabled":"@Default","Expanded":"color.bulk-hover"},"Primary"),
  bind(both,"Container","Opacity","opacity",{"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"},"Primary"),
  bind(both,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Primary"),
  bind(both,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width","Primary"),
  bind(menu+"::before","Divider","Width","width","Base.Structural.Divider.Width","Primary"),
  bind(menu+"::before","Divider","Opacity","opacity","effect.divider","Primary"),
  // 固定表示のメニューとボタンの間（Popover の固定表示の間隔と同じ段階）。
  bind(".bulk","Menu","MarginBlock","--bulk-offset","Base.Spacing.L2.Size","Primary")
 ]
} satisfies Definition
