# CMP-000044 Menu Item

成果物種別: 部品定義

- CMP ID: `CMP-000044`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/MenuItem`
- 対象資産版: `ds.6`
- 操作見本: [Menu Item](../../Design_System/Components/MenuItem/menu_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:82）を照合。
項目自身が持つのは状態（Hover・Pressed・Disabled・選択中）と並び（先頭の印・図柄、本文、補足、末尾の印）である。
呼出し側は内容だけを渡し、先頭の「✓」と末尾の「›」は Menu Item が描く。
選択中は選択肢の現在値で、キーボードの焦点とは別に示す。
別画面へ進むコマンドは選択肢の前に置き、下に区切り線を持つ。
管理コマンドは選択中を持たない。
本文は省略せず折り返す。
子の名称を業務依存にしない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　CMP-000005 の責務を再配置。
