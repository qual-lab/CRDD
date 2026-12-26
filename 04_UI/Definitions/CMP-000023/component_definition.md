# CMP-000023 Bar Chart

成果物種別: 部品定義

- CMP ID: `CMP-000023`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/BarChart`
- 対象資産版: `ds.6`
- 操作見本: [Bar Chart](../../Design_System/Components/BarChart/bar_chart.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:111,work-desk:142,work-graph:113）を照合。
区分ごとの値を棒の長さで比べる。
Primary・Grouped・Stacked・PercentStacked と横・縦の向き。
旧 Distribution Bar を一般化し、100％の積み上げは PercentStacked で示す。
系列の色は元の系列集合に対する ID の位置で自動に決め、並べ替え・絞り込み・追加でも変えない。
意味色は系列ごとに指定する。
欠測は 0 と区別して描かない。
凡例とは独立し、円グラフは持たない。
値があってすべて0の区分は溝を描き、すべて欠測の区分は描かない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版　CMP-000023 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
