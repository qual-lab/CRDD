# CMP-000075 Image Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000075`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ImageViewer`
- 対象資産版: `ds.6`
- 操作見本: [Image Viewer](../../Design_System/Components/ImageViewer/image_viewer.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:291,review-desk:298）を照合。
Variant は Primary だけとし、状態は Default・Loading・Error・Unselected とする。
画像を中央に置き、全体表示・原寸・移動・拡大縮小・市松の背景の切替を持つ。
倍率の操作帯（Zoom Control 等）は利用側に置く。
原寸を 100% とし、初期表示は全体表示で、全体表示は原寸を超えない。
倍率の範囲は 10% と全体表示の小さい方から 800% までとする。
位置と倍率の計算・入力は Dependency と共有する内部 module とする。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000037](../CMP-000037/component_definition.md) 第1版
- [CMP-000060](../CMP-000060/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、全体表示・原寸・移動・拡大縮小・市松の背景を加え、倍率の操作帯を利用側へ移した。
