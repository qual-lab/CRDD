# CMP-000038 Form Group

成果物種別: 部品定義

- CMP ID: `CMP-000038`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/FormGroup`
- 対象資産版: `ds.6`
- 操作見本: [Form Group](../../Design_System/Components/FormGroup/form_group.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （access-desk:138,work-desk:235,topic-desk:271）を照合。項目群の整列・列幅・折返し。縦横は Variant、列数は Form Layout。条件分岐は利用側。個別採用と本体移植は未決。
Form Group は見出し（legend）と任意の説明を持つ fieldset とし、Variant は Vertical（縦）と Horizontal（横）の二つとする。
外観の Token は共有し、Horizontal が Vertical の値を参照する。
狭い幅は表示の条件であり Variant にせず、Preview の表示幅で確かめる。
横配置は狭い幅で縦に折り返し、項目の幅を固定しない。
Form Groupは自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。
外枠・余白・間隔は Form Group の Token が持ち、項目の検証やエラーは各 Form Field が持つ。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、幅を持たず置き場所の幅に合わせることを定めた。
