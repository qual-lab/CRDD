# CMP-000014 List Item

成果物種別: 部品定義

- CMP ID: `CMP-000014`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ListItem`
- 対象資産版: `ds.6`
- 操作見本: [List Item](../../Design_System/Components/ListItem/list_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:33,topic-desk:98）を照合。
一覧の一行の見た目・構造・操作状態を持つ。
並び・グループ・選択の方式は List、製品固有の内容は Custom 部品が持つ。
Primary（表題と任意の補足）、Compact（密な1行）、Detailed（上の補足・表題・下の補足）、Base（内部の並びを自由に置く）の4つの Variant を持つ。
部位は Container、Leading（Center／Stretch）、Content、Trailing、Chevron、焦点線。
選択は背景と左端の印で示し、選択・Hover で文字の色・太さは変えない。
表題と補足の行間は公開入力（lineSpacing）の Standard（既定）と Tight で選び、利用側は中の要素を指定しない。
押せる行は中の部品へ押せる面の中であることを伝え、Identifier はコピーの操作を出さない。
旧名 List Row から、同じ責務のまま名称を改めた（ID は継承）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版（候補）　責務を再配置し、表題と補足の行間を公開入力（lineSpacing）で選べるようにし、押せる行の中の Identifier がコピーの操作を出さないようにした。
各 Variant が自身の Token で描くようにし、共通の値は Base が持つ向き（Base → Primary・Compact・Detailed）にした。最小の高さは Compact にも明示した（従来は Primary の値が届いていた）。

第2版（候補）　補足色と文字の強弱を維持し、選択とホバーの重なりを区別する。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
