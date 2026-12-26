# CMP-000066 Accordion

成果物種別: 部品定義

- CMP ID: `CMP-000066`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Accordion`
- 対象資産版: `ds.6`
- 操作見本: [Accordion](../../Design_System/Components/Accordion/accordion.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:123,review-desk:420）を照合。
複数の Accordion Item を並べ、必要な内容を開く。
Single（一つずつ）と Multiple（複数同時）を持つ。
Single では、初期値に複数の ID があるときは先頭を、開く操作と外部からの設定では最後の ID を残す。
開いている項目の集合は安定した ID で取得・外部から設定・復元でき、個別と全体を開閉する（Single は全展開を持たない）。
一括の操作のボタンは部品に含めず、利用側の Tool Bar に置く。
見出しの選択と開閉を分ける。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000012](../CMP-000012/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、Single・Multiple と開いている集合の取得・設定・復元を追加して、一括の操作のボタンを利用側へ移した。
分類を Layout から Collections へ移した。
