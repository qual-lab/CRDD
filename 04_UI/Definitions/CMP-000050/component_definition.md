# CMP-000050 Tree Grid

成果物種別: 部品定義

- CMP ID: `CMP-000050`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TreeGrid`
- 対象資産版: `ds.6`
- 操作見本: [Tree Grid](../../Design_System/Components/TreeGrid/tree_grid.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:77）を照合。
Tree に列の定義・幅・配置・固定した見出しを加える。
列は利用側が決め、名称・状態の固定の列を持たない。
行は Tree Item の Grid で、Tree と同じ可視行・開閉・選択・キーボード操作を使う。
列ごとに隠す幅を指定でき、名称の列は常に残す。
Tree と Tree Item を使うが、列の定義と上に残る見出しを独立して変更・検証するため、独立した部品として維持する（人の判断、2026-12-25）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000048](../CMP-000048/component_definition.md) 第1版
- [CMP-000049](../CMP-000049/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　選定案から独立抽出。
