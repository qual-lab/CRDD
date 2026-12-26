# CMP-000063 Divider

成果物種別: 部品定義

- CMP ID: `CMP-000063`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Divider`
- 対象資産版: `ds.6`
- 操作見本: [Divider](../../Design_System/Components/Divider/divider.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:75,app:25）を照合。
Variant は Horizontal（水平）と Vertical（垂直）。
状態は Default だけで、長さは Fill（親いっぱい）と Fixed（指定した長さ）。
色と太さは Base の区切り線の別名を使う。
装飾線と操作用の境界を区別し、操作できる境界は Splitter。
Container の見出し・本文・下部の境界にも使う。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、Variant 名を Primary から Horizontal へ変えて長さ（Fill・Fixed）を追加した。
