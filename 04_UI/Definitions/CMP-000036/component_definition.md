# CMP-000036 Badge

成果物種別: 部品定義

- CMP ID: `CMP-000036`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Badge`
- 対象資産版: `ds.6`
- 操作見本: [Badge](../../Design_System/Components/Badge/badge.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:72,work-desk:83）を照合。
種類（Variant）は Outlined・Filled・Dot・Plain、状態（State）は Neutral・Accent・Success・Warning・Error・Muted の24通り。
部位は全種類の Container・Text（Plain の Container は独自の値を持たないため Token を作らない）、Filled だけの Background、Outlined だけの Border、Dot だけの Mark。
Outlined と Filled は BodySmall、Dot と Plain は BodyMedium。
原本と異なる Filled の 13px・太さ600 は 12px・太さ500 へ、Outlined の角丸5px は 3px へ正規化した。
Neutral は意味の色を持たず、置いた場所の文字色を受け継ぐ（帯の上でも、親から色を指定しない）。
Accent・Success・Warning・Error・Muted の意味の色は帯の上でも保つ。
Outlined の行高 1.65 は是正前の値を維持した。
業務状態の変換は利用側。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　CMP-000013 の責務を再配置し、Neutral を置いた場所の文字色の継承に変えて帯に置く Select からの色の指定を撤去した。
