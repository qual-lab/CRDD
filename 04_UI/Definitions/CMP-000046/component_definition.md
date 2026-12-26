# CMP-000046 List

成果物種別: 部品定義

- CMP ID: `CMP-000046`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/List`
- 対象資産版: `ds.6`
- 操作見本: [List](../../Design_System/Components/List/list.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:98,review-desk:391）を照合。
集合・順序・グループ・選択の方式を持つ。
Primary（一つの並び）と Section（見出し付きのグループの並び）の2つの Variant を持つ。
選択なし・単一・複数は Variant ではなく、利用側が指定する振る舞いとして扱う。
範囲選択、グループ内の一括選択、絞り込み外の選択の区別を共通に持つ。
Section の見出しは名前・件数（絞り込み中は表示件数と総数）・補足・開閉を持ち、グループごとに0件を示せる。
0件の表示は State View を利用側が渡し、畳んだグループを0件と扱わない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000008](../CMP-000008/component_definition.md) 第4版
- [CMP-000085](../CMP-000085/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　構成部品を自身が直接使う部品に限った（children の List Item と empty の State View は受け取る入力で、組み立てる側の直接利用として数える）。

第1版　PAT-000001 の責務を再配置。
