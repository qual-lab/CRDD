# CMP-000024 Segmented Control

成果物種別: 部品定義

- CMP ID: `CMP-000024`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/SegmentedControl`
- 対象資産版: `ds.6`
- 操作見本: [Segmented Control](../../Design_System/Components/SegmentedControl/segmented_control.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:201,work-views:114）を照合。日／週と幅の小中大。排他選択と濃淡・フォーカス。Segmentは既存Button等を再利用できるか確認。個別採用と本体移植は未決。
Variant は Primary（日／週、外寸 36px）と Compact（小／中／大、外寸 30px）の二つとする。
選択中の項目は強調色で塗り、文字は太さ 700、選んでいない項目は 500 とする。
無効は項目ごとに input の `disabled` で示し、焦点の枠は項目の外側に描く。
焦点は選択中で有効な項目にあり、矢印キーで選択と一緒に動く（選択中の項目が無効なら最初の有効な項目に入る）。
Variations で焦点を重ねる枠も同じ項目に描き、Hover・Pressed を付ける比較の項目（日・中）とは分ける。
外枠の角丸は共通の操作の角丸（6px）を使う。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版　CMP-000024 の責務を再配置。

第1版　選定版D trial.27 の構成要素を再分析して発行。
