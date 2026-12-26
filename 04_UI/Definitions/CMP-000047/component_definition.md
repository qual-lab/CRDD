# CMP-000047 Table

成果物種別: 部品定義

- CMP ID: `CMP-000047`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Table`
- 対象資産版: `ds.6`
- 操作見本: [Table](../../Design_System/Components/Table/table.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:237）を照合。
静的な表（Markdown の表を含む）の見出し（Header）・行（Row）・セル（Cell）を持つ。
並べ替え・選択・編集・列の固定は持たず、データグリッドとは別に扱う。
List に統合しない。
Markdown から描画する表も、見た目は Table が持つ。
行が0件のときは見出しを残し、本文の位置に利用側が渡す State View を置く。
見出しのセルには文字以外の要素も置け、列ごとに揃え（左・中央・右）を指定できる。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、見出しのセルに文字以外の要素と列ごとの揃えを指定できるようにした。
構成部品を自身が直接使う部品に限った（0件時に empty で受け取る State View は組み立てる側の直接利用として数え、0件時の表示の決まりは維持する）。
