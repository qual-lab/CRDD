# CMP-000038 Form Group

成果物種別: 部品定義

- CMP ID: `CMP-000038`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/FormGroup`
- 対象資産版: `ds.6`
- 操作見本: [Form Group](../../Design_System/Products/Standard/Components/FormGroup/form_group.html)

## 概要と責務

関連する入力欄を共通の見出しでまとめます。

見出し（legend）と任意の説明を持つ fieldset で、項目群の整列・列幅・折返しを扱う。
条件分岐は利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 決めること | 使うもの |
|---|---|
| 関連する入力欄を縦に並べる | Form Group の Vertical |
| 関連する入力欄を横に並べる | Form Group の Horizontal |
| 列数・画面幅に応じた配分 | Form Layout |
| 項目の検証やエラー | 各 Form Field |

## 設計根拠

- 狭い幅は表示の条件であり、Variant にしない。
- 外観の Token は共有し、Horizontal が Vertical の値を参照する。
- 外枠・余白・間隔は Form Group の Token が持つ。

## 適用条件・保証

- 横配置は狭い幅で縦に折り返し、項目の幅を固定しない。
- 自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （access-desk:138,work-desk:235,topic-desk:271）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

狭い幅は Preview の表示幅で確かめる。

## 履歴

第1版（候補）　選定案から独立抽出し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
