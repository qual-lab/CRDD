# CMP-000070 Filter Bar

成果物種別: 部品定義

- CMP ID: `CMP-000070`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/FilterBar`
- 対象資産版: `ds.6`
- 操作見本: [Filter Bar](../../Design_System/Components/FilterBar/filter_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:63,topic-desk:98,button-controls:51）を照合。
絞り込みの帯で、検索欄・追加の条件（children）・まとめて戻す操作・件数を並べる。
actions を渡すと、Divider で区切った後に一覧への操作群を置く。
幅が足りないときは折り返す。
通常はパネル外、列ごとに絞り込む場合は列内に置く。
検索語の消去は検索欄（Text Field の Search）の×が持ち、条件をまとめて戻す「フィルター解除」は利用側が reset を渡したときだけ示す。
条件の意味・適用・戻し方は利用側が決める。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000009](../CMP-000009/component_definition.md) 第3版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000063](../CMP-000063/component_definition.md) 第1版

## 依存と適用条件

Variant は Primary だけ。
Token は Primary の Count.Color と Filter.MarginBlock。
Filter.MarginBlock は、利用側が画面の条件として置く `.zone-filter` の下の余白に付ける。
Relationships は、Text Field の Search・Button・Divider と、件数の Text を組み合わせる。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000002 の責務を再配置し、区切りの後に一覧への操作群（actions）を置けるようにした。
検索語の消去を検索欄の×に任せ、条件をまとめて戻す操作は reset を渡したときだけ示すようにした。
