import {bind,type Definition} from '../../Contracts/attributes.ts'
// 4つの Variant で同じ値を使う属性は、Primary の値を他が別名で参照する（.list-item は全 Variant に当たる）。
const all=['Primary','Compact','Detailed','Base'] as const,marked=['Primary','Detailed','Base'] as const
export default {
 kind:'Components',owner:'ListItem',
 contract:"Primary／Compact／Detailed／Base。一覧の一行の見た目・構造・操作状態（未選択・選択中 × Default・Hover・Pressed・Disabled、焦点は重ねる）。Container・Leading（Center／Stretch）・Content・Trailing・Chevron。選択は背景と左端の印で示し、文字の色・太さは変えない。並び・グループ・選択の方式は List、製品固有の内容は Custom 部品が持つ",
 variants:{"Base":".list-item[data-variant=Base]","Primary":".list-item[data-variant=Primary]","Compact":".list-item[data-variant=Compact]","Detailed":".list-item[data-variant=Detailed]"},
 attributes:[
  bind(".list-item","Container","MinHeight","minHeight","size.row-min",all),
  bind(".list-item","Container","PaddingInline","--item-x","space.item-x",['Primary','Compact','Base']),
  bind(".list-item","Container","PaddingBlock","--item-y","space.item-y",['Primary','Compact','Base']),
  bind(".list-item","Container","Gap","columnGap","space.control-gap",all),
  bind(".list-item","Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"@Hover","Disabled":"@Default","Selected":"Base.Interactive.Selected.Color","SelectedHover":"Base.Interactive.SelectedHover.Color","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"},all),
  bind(".list-item","Text","Color","color","Base.Structural.Foreground.Color",all),
  bind(".list-item","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color",all),
  bind(".list-item","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",all),
  // 選択の印。Compact は背景だけで示し、印を持たない。
  bind(".list-item:not([data-variant=Compact])","Indicator","Width","--item-marker","size.marker",marked),
  bind(".list-item:not([data-variant=Compact])","Indicator","Color","--item-mark","Base.Interactive.Indicator.Color",marked),
  bind(".list-item-chevron","Chevron","Color","color","Base.Structural.Muted.Color",all),
  // 補足は弱い文字色。
  bind(".list-item:is([data-variant=Primary],[data-variant=Detailed]) .list-item-supporting","SupportingText","Color","color","color.path-text",['Primary','Detailed']),
  // Detailed：上の補足・表題・下の補足を間隔を空けて読む。
  bind(".list-item[data-variant=Detailed]","Container","PaddingBlock","--item-y","space.item-detailed-y","Detailed"),
  bind(".list-item[data-variant=Detailed]","Container","PaddingInline","--item-x","space.item-detailed-x","Detailed"),
  bind(".list-item[data-variant=Detailed] .list-item-content","Content","RowGap","rowGap","space.item-detailed-gap","Detailed"),
  bind(".list-item[data-variant=Detailed] .list-item-overline","OverlineText","Color","color","Base.Structural.Muted.Color","Detailed"),
  // 行間の Tight（公開入力 lineSpacing）。表題・補足の行の高さを詰める。Standard は Text の標準の行間のまま。
  bind(".list-item[data-line-spacing=Tight] .list-item-content>[data-text]","Content","LineHeight","lineHeight","text.list",["Primary","Compact","Detailed"])
 ]
} satisfies Definition
