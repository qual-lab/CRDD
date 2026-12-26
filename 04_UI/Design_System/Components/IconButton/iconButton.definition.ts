import {bind,type Definition} from '../../Contracts/attributes.ts'
// Variant は Primary（一回の操作）、Toggle（選択を保持）、Navigation（機能の入口と現在地）。対象は自身の data-variant で決め、置き場所の要素を参照しない。
// Primary と Toggle の外寸は中身（Icon・Avatar）の寸法に上下左右の余白を足して決まる。共通の値は Primary に置き、Toggle は別名で参照する。
// Primary は通常時に台座を持たず、置いた場所の文字色（currentColor）を図柄と焦点の枠に受け継ぐ。Hover・Pressed の面は受け継いだ色に掛ける割合（Overlay）。
// Navigation も外寸は中身（Icon の Small）の寸法に上下左右の余白を足して決まる（余白は Navigation 自身の値で、Primary・Toggle より広い）。画面の高さでは変えない（利用者の判断。D trial.27 は幅固定・高さを画面の高さで変えていた）。
// Navigation の色・印の Token は旧 Navigation Item（CMP-000042）から移した。
const all=['Primary','Toggle'] as const
const every='.action.icon:is([data-variant=Primary],[data-variant=Toggle])'
const primary='.action.icon[data-variant=Primary]',toggle='.action.icon[data-variant=Toggle]'
const nav='.action.icon[data-variant=Navigation]'
export default {
 kind:'Components',owner:'IconButton',
 contract:"Primary／Toggle／Navigation。通常時は台座なし。Primary は置いた場所の文字色を受け継ぎ、Hover・Pressed は受け継いだ色を薄く重ねる。外寸は中身の寸法と上下左右の余白で決まる（Navigation は自身の余白）。Tooltip・読み上げる名前・無効・Focus を持つ。中身は Icon または Avatar。Navigation の現在地は自身の内側の縦の印・面と aria-current で示し、Toggle の選択（aria-pressed）と区別する。現在地を押し直しても外れない",
 variants:{"Primary":".action.icon[data-variant=Primary]","Toggle":".action.icon[data-variant=Toggle]","Navigation":".action.icon[data-variant=Navigation]"},
 attributes:[
  bind(every,"Container","PaddingInline","paddingInline","space.icon-button",all),
  bind(every,"Container","PaddingBlock","paddingBlock","space.icon-button",all),
  bind(every,"Container","Radius","borderRadius","Base.Interactive.Control.Radius",all),
  bind(every,"Container","Opacity","opacity",{"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"},all),
  bind(every,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width",all),
  bind(primary,"Overlay","Opacity","--icon-button-overlay",{"Default":"effect.none","Hover":"effect.current-hover","Pressed":"effect.current-press","Disabled":"@Default","Expanded":"@Hover"},"Primary"),
  bind(primary,"FocusRing","Opacity","--icon-button-ring","effect.visible","Primary"),
  bind(toggle,"Icon","Color","color","Base.Structural.Foreground.Color","Toggle"),
  bind(toggle,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Toggle"),
  bind(toggle,"Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ActionHover.Color","Pressed":"@Hover","Disabled":"@Default","Selected":"Base.Interactive.Selected.Color","SelectedHover":"Base.Interactive.SelectedHover.Color","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"},"Toggle"),
  // Navigation。機能の帯の上に置く Variant のため、図柄・背景・焦点は帯の上の値を使う。現在地の見た目は選択中（Selected）の値を使うが、状態は aria-current。
  bind(nav,"Container","PaddingInline","paddingInline","space.nav-button","Navigation"),
  bind(nav,"Container","PaddingBlock","paddingBlock","space.nav-button","Navigation"),
  bind(nav,"Container","Radius","borderRadius","Base.Interactive.Control.Radius","Navigation"),
  bind(nav,"Container","Opacity","opacity",{"Default":"effect.visible","Disabled":"Base.Interactive.Disabled.Opacity"},"Navigation"),
  bind(nav,"Icon","Color","color",{"Default":"color.rail-muted","Selected":"color.rail-current"},"Navigation"),
  bind(nav,"Background","Color","backgroundColor",{"Default":"color.clear","Hover":"color.nav-over","Pressed":"@Hover","Disabled":"@Default","Selected":"color.nav-active","SelectedHover":"@Selected","SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"},"Navigation"),
  bind(nav,"FocusRing","Color","outlineColor","Base.Interactive.FocusOnBand.Color","Navigation"),
  bind(nav,"FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width","Navigation"),
  // 現在地の印。幅は Token、高さ（ボタンの 65%）・位置（自身の内側の先頭）は構造として icon_button.css に置く。色は図柄の色に従う。
  bind(nav+"[aria-current]::before","Marker","Width","width","size.rail-marker","Navigation"),
  // 印をボタンの外側へ出す距離。帯の幅とボタンの幅の差の半分（D trial.27 の left:-6px）に当たる。
  bind(nav+"[aria-current]::before","Marker","MarginInline","--nav-marker-offset","space.nav-marker-offset","Navigation")
 ]
} satisfies Definition
