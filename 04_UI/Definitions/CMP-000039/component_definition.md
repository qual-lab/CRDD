# CMP-000039 Form Field

成果物種別: 部品定義

- CMP ID: `CMP-000039`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/FormField`
- 対象資産版: `ds.6`
- 操作見本: [Form Field](../../Design_System/Components/FormField/form_field.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （access-desk:140,topic-desk:274）を照合。Label、必須、説明、エラー、入力との関連付け。単体入力に外枠を強制しない。個別採用と本体移植は未決。
Label は入力欄の上に置き、`htmlFor` と入力の `id` で関連付ける。
必須は Label の後ろに「（必須）」と表示し、入力には `required` を付ける。
説明とエラーは別の行・別の id とし、入力の `aria-describedby` に両方を順に入れる。
未操作の空欄に初期エラーを出さず、検証は確認の操作や入力の後に行う。
無効のときはエラーを表示せず、Disabled を Invalid より優先する。
Form Fieldは自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、幅を持たず置き場所の幅に合わせることを定めた。
