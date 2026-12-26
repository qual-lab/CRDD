# CMP-000049 Tree Item

成果物種別: 部品定義

- CMP ID: `CMP-000049`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TreeItem`
- 対象資産版: `ds.6`
- 操作見本: [Tree Item](../../Design_System/Components/TreeItem/tree_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:282,work-views:186,work-desk:77,work-graph:102）を照合。
階層の一行。
Primary（Tree）・Grid（Tree Grid）・Timeline（名称の領域と時間の領域）・Base の4つの Variant を持つ。
Base はインデント・開閉・選択の面・Hover・焦点・キーだけを持ち、行の中の配置と、開いたときに行の下に出す内容を利用側が渡す。
Base で開いた行の下の本文は treeitem の外の関連領域（role=region、名前は見出しの行）に置き、図や操作を見出しの treeitem の中に入れない。
葉は開閉の印を出さず、名称の開始位置を子を持つ項目とそろえる。
開閉の印は行の中の別の操作で、押しても選択しない。
閉じた枝の中に選択があるときは、背景を変えずに左端の印だけを残す。
選択中の文字の色と太さは変えない。
Variations は Variant ごとに葉と子を持つ項目の行を作り、選択状態と開閉状態を並べる。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000085](../CMP-000085/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、Base の Variant と、閉じた枝の中の選択の印を追加した。
Base の行の下の本文を treeitem の外の関連領域にし、行の面の無効を data-disabled で示すようにした。
Timeline の行の区切り線と、行の面を透明にして時間の領域へ面を描く決まりを Timeline から Tree Item の Timeline へ移した（Timeline が Tree Item の内部の要素を指定しない）。焦点の位置・開閉の最小の高さ・名称の区切りの太さを Token にした。
