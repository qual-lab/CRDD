# CMP-000039 Form Field

成果物種別: 部品定義

- CMP ID: `CMP-000039`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/FormField`
- 対象資産版: `ds.6`
- 操作見本: [Form Field](../../Design_System/Products/Standard/Components/FormField/form_field.html)

## 概要と責務

入力欄と項目名、必須表示、説明をひとまとまりにします。

Label・必須・説明（補足）・エラーと、入力との関連付けを持つ。

<a id="k001"></a>
### K001 使い方と使い分け

入力欄に、項目名・必須表示・説明・エラーを関連付けて示すときに使う。
単体入力に外枠を強制しない。

## 設計根拠

- Label は入力欄の上に置く。
- 自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 適用条件・保証

- Label は `htmlFor` と入力の `id` で関連付ける。
- 必須は Label の後ろに「（必須）」と表示し、入力には `required` を付ける。
- 説明とエラーは別の行・別の id とし、入力の `aria-describedby` に両方を順に入れる。
- 未操作・未検証の空欄に初期エラーを出さず、検証は確認の操作や入力の後に行う。
- 無効のときはエラーを表示せず、Disabled を Invalid より優先する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （access-desk:140,topic-desk:274）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
