# CMP-000069 Page Header

成果物種別: 部品定義

- CMP ID: `CMP-000069`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/PageHeader`
- 対象資産版: `ds.6`
- 操作見本: [Page Header](../../Design_System/Components/PageHeader/page_header.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:317,review-desk:798）を照合。
画面の見出しの帯で、タイトル（title）・表示の切替（views、例：Tabs）・右側の操作（actions）の3つの領域を並べる。
各領域の中身は差し替えられる。
更新・詳細の開閉・別タブ表示などの操作と、その並び（更新→詳細の開閉→別タブ）は利用側（SCR）が組む。
詳細の全幅／分割の切替は詳細の側の操作とし、ここには置かない。
幅が足りないときは折り返し、右側の操作は行の末尾にそろえる。
個別採用と本体移植は未決。

## 構成部品

なし

## 依存と適用条件

Variant は Primary だけ。
Token は Primary の Header.MinHeight。
各領域の部品（Tabs・Icon Button など）の外観は各部品が持ち、ここで上書きしない。
Relationships は、利用側が Main Content の見出しの領域（Base）に置く。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000006 の責務を再配置し、タイトル・表示の切替・右側の操作の3つの領域を差し替えられるようにした。
