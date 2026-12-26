# CMP-000040 Checkbox Group

成果物種別: 部品定義

- CMP ID: `CMP-000040`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/CheckboxGroup`
- 対象資産版: `ds.6`
- 操作見本: [Checkbox Group](../../Design_System/Components/CheckboxGroup/checkbox_group.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:270）を照合。複数の項目の選択。0・一部・全件、項目単位の無効。個別採用と本体移植は未決。
件数は見出しから分け、「選択 N 件（変更できない k 件を含む）／全 M 件」と表示する。
選べない項目が選択済みのときも件数に含め、変更できない件数を併記する。
グループ全体のエラーは fieldset に関連付け、項目ごとのエラーと分ける。
Variations の横軸は集合としての代表の状況（未選択・複数選択・無効項目混在・検証エラー）とし、項目の Hover などは Checkbox で確かめる。
状況の名前は Variant や Token の状態にしない。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000025](../CMP-000025/component_definition.md) 第3版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　選定案から独立抽出。
