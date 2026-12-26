import {bind,type Definition} from '../../Contracts/attributes.ts'
// 印の形を Variant に持つ。名前・値・押せる状態は4つに共通で、Square の値を他が別名で参照する。
const all=['Square','Circle','Line','Arrow'] as const
export default {
 kind:'Components',owner:'LegendItem',
 contract:"凡例の一項目。Square／Circle／Line／Arrow の印・名前（必須）・値（任意）。0 と値なしを区別する。押せる項目は Default・Hover・Pressed・Disabled（焦点は重ねる）、表示だけの項目は無効の見た目を持たない。印の色は利用側（系列の自動配色か意味色）",
 variants:{"Square":".legend-item[data-variant=Square]","Circle":".legend-item[data-variant=Circle]","Line":".legend-item[data-variant=Line]","Arrow":".legend-item[data-variant=Arrow]"},
 attributes:[
  bind(".legend-item","Container","Gap","columnGap","space.legend-gap",all),
  bind(".legend-item","Container","PaddingInline","paddingInline","space.tight-gap",all),
  bind(".legend-item","Container","PaddingBlock","paddingBlock","space.tight-gap",all),
  bind("button.legend-item","Container","Radius","borderRadius","Base.Interactive.Control.Radius",all),
  bind("button.legend-item","Background","Color","--legend-bg",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"@Hover","Disabled":"@Default"},all),
  bind(".legend-item","Text","Color","color",{"Default":"Base.Structural.Foreground.Color","Disabled":"Base.Interactive.Disabled.Color"},all),
  bind(".legend-item","Value","Color","--legend-value","Base.Structural.Foreground.Color",all),
  bind("button.legend-item","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color",all),
  bind("button.legend-item","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",all),
  bind(".legend-item","Marker","Color","--legend-default","Base.Data.Primary.Color",['Square','Circle','Line']),
  bind(".legend-item[data-variant=Arrow]","Marker","Color","--legend-default","Base.Structural.Muted.Color","Arrow"),
  bind(".legend-item[data-variant=Square]","Marker","Width","--legend-square","size.legend-square","Square"),
  bind(".legend-item[data-variant=Square] .legend-item-marker","Marker","Radius","borderRadius","size.legend-radius","Square"),
  bind(".legend-item[data-variant=Circle]","Marker","Width","--legend-circle","size.legend-circle","Circle"),
  bind(".legend-item:is([data-variant=Line],[data-variant=Arrow])","Marker","Width","--legend-line","size.legend-line",['Line','Arrow']),
  bind(".legend-item:is([data-variant=Line],[data-variant=Arrow])","Stroke","Width","--legend-stroke","size.chart-line",['Line','Arrow']),
  bind(".legend-item[data-variant=Arrow]","EmphasisStroke","Width","--legend-active-stroke","size.chart-line-highlight","Arrow"),
  bind(".legend-item[data-variant=Arrow]","EmphasisMarker","Color","--legend-active","Base.Accent.Default.Color","Arrow"),
  // 矢印の先の三角（長さ・半分の高さ・線の端への重なり）。
  bind(".legend-item[data-variant=Arrow]","Arrow","Width","--legend-arrow","size.legend-arrow","Arrow"),
  bind(".legend-item[data-variant=Arrow]","Arrow","Height","--legend-arrow-half","size.legend-arrow-half","Arrow"),
  bind(".legend-item[data-variant=Arrow]","Arrow","MarginInline","--legend-arrow-shift","size.legend-arrow-shift","Arrow")
 ]
} satisfies Definition
