# CMP-000026 Radio Group

成果物種別: 部品定義

- CMP ID: `CMP-000026`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/RadioGroup`
- 対象資産版: `ds.6`
- 操作見本: [Radio Group](../../Design_System/Components/RadioGroup/radio_group.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:599）を照合。候補再取得、現在版、選択変更、グループ単位の操作。親の責任は排他制御。個別採用と本体移植は未決。
Radio Group は見出し・説明・エラーと、項目を囲む枠だけを持つ。
項目単位の背景・不透明度・焦点の Token 6件は Radio Button へ移し、項目の余白と間隔は Radio Button に新設した。
Radio Group の外枠の余白は、ID を変えずに項目の余白からグループの外枠の余白へ意味を変えた。
候補が消えて現在の選択が見つからない場合は、その旨をグループのエラーとして示す。
Variations の横軸は集合としての代表の状況（未選択・選択済み・無効候補・候補消失）とし、項目の Hover などは Radio Button で確かめる。
状況の名前は Variant や Token の状態にしない。
焦点は選択中で有効な項目に入り、選択がない場合は最初の有効な項目に入る。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000041](../CMP-000041/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版　CMP-000026 の責務を再配置。

第2版　項目の焦点を一つの枠で示す。

第1版　選定版D trial.27 の構成要素を再分析して発行。
