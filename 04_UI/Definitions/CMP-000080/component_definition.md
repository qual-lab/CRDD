# CMP-000080 Legend Item

成果物種別: 部品定義

- CMP ID: `CMP-000080`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/LegendItem`
- 対象資産版: `ds.6`
- 操作見本: [Legend Item](../../Design_System/Components/LegendItem/legend_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:119,work-desk:143,work-graph:113）を照合。
凡例の一項目。
Square・Circle・Line・Arrow の印・名前（必須）・値（任意）。
0 と値なしを区別する。
押せる項目は Default・Hover・Pressed・Disabled を持ち、焦点は重ねる。
表示だけの項目は無効の見た目を持たない。
印の色は利用側が渡す（系列の自動配色か意味色）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　Tree・Board・Timeline・Dependency・Charts の再設計で発行。
