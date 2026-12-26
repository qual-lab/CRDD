import {bind,type Definition} from '../../Contracts/attributes.ts'
// 表示領域の地色と、市松の背景（透過の確認）の2色だけを持つ。倍率の操作帯は外部（Zoom Control など）。
export default {
 kind:'Components',owner:'ImageViewer',
 contract:"画像の中央配置・全体表示（初期）・原寸・移動・拡大縮小（10% と全体表示の小さい方〜800%）。倍率の操作帯は外部。市松の背景は切替。未選択・読込中・取得不能を区別する",
 attributes:[
  bind(".image-view-canvas","Canvas","Color","backgroundColor","Base.Structural.Surface.Color"),
  bind(".image-view","CheckerLight","Color","--image-view-checker-a","Base.Structural.Surface.Color"),
  bind(".image-view","CheckerDark","Color","--image-view-checker-b","Base.Structural.Raised.Color"),
  bind(".image-view-canvas","FocusRing","Offset","outlineOffset","Base.Interactive.FocusInset.Offset"),
  bind(".image-view","Checker","Width","--image-view-checker-size","size.checker")
 ]
} satisfies Definition
