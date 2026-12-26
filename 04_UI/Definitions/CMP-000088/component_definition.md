# CMP-000088 Dialog

成果物種別: 部品定義

- CMP ID: `CMP-000088`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Dialog`
- 対象資産版: `ds.6`
- 操作見本: [Dialog](../../Design_System/Components/Dialog/dialog.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （登録、議事録編集、プロフィール、確認、スマホ機能選択）を照合。
見出し・内容・任意操作、Esc・復帰・未保存保護。
個別採用と本体移植は未決。
重ね表示（Overlay）の部品で、利用側が起点・内容・閉じた後の処理を渡して組み立てる。
汎用の組み方が必要になった場合は、この部品を使う Patterns を別に作る。
未保存の変更の破棄や取り消せない操作の確認は、利用側（SCR-000021 の確認ダイアログ）が Button・Text Field と組み立てる。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　[PAT-000012](../PAT-000012/pattern_definition.md) の内容を、種類を Patterns から Components（分類 Overlay）へ移して発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
構成部品を自身が直接使う部品に限った（確認・入力の操作に置く Button・Text Field は画面が渡す中身で、画面の直接利用として数える）。
