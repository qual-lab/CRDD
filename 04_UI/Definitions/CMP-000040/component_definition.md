# CMP-000040 Checkbox Group

成果物種別: 部品定義

- CMP ID: `CMP-000040`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/CheckboxGroup`
- 対象資産版: `ds.6`
- 操作見本: [Checkbox Group](../../Design_System/Products/Standard/Components/CheckboxGroup/checkbox_group.html)

## 概要と責務

同じ質問に対して複数の項目を選べるようにします。

複数の項目の選択と、その件数、グループ全体のエラーを扱う。

<a id="k001"></a>
### K001 使い方と使い分け

同じ質問に対して複数の項目を選べるときに使う。
選択は0・一部・全件のいずれも取れ、項目単位で無効にできる。

## 設計根拠

- 件数は見出しから分ける。
- 未選択・複数選択などの状況の名前は、Variant や Token の状態にしない。

## 適用条件・保証

- 件数は「選択 N 件（変更できない k 件を含む）／全 M 件」と表示する。選べない項目が選択済みのときも件数に含め、変更できない件数を併記する。
- グループ全体のエラーは fieldset に関連付け、項目ごとのエラーと分ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:270）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

Variations の横軸は集合としての代表の状況（未選択・複数選択・無効項目混在・検証エラー）とし、項目の Hover などは Checkbox で確かめる。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択を value・onChange で受け、全体の disabled を加えた（旧 selected・change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　選定案から独立抽出。
