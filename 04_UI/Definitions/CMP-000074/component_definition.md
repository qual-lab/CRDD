# CMP-000074 Markdown Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000074`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/MarkdownViewer`
- 対象資産版: `ds.6`
- 操作見本: [Markdown Viewer](../../Design_System/Components/MarkdownViewer/markdown_viewer.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:229,review-desk:304）を照合。
Variant は Primary だけとする。
解析と描画を分け、解析は置き換えられる内部 module とする。
HTML は実行せず原文のまま示す。
目次データ・アンカーへの移動・検索の一致の強調と前後の移動を提供し、目次と検索欄・原文の切替は利用側に置く。
プレビューと原文の切替や、別の文書から戻ったときは位置を保つ。
見出しは H1〜H3 を Heading Large・Medium・Small、H4〜H6 を Body Large・Medium・Small の太字とし、本文は Body Large、行内のコードは Mono Medium とする。
表は Table で描画し、見た目は Table の定義に従う。
画像は Image、コードブロックは Code Viewer（行番号なし、高さは内容に追従）で描画する。
Mermaid は内部で描画し、描画できないときは原文を示す。
相対パス・アンカー・重複した見出し・明示アンカー・画像の欠損・リンク切れ・権限不足・作業領域外を区別する。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000072](../CMP-000072/component_definition.md) 第1版
- [CMP-000047](../CMP-000047/component_definition.md) 第1版
- [CMP-000035](../CMP-000035/component_definition.md) 第1版
- [CMP-000037](../CMP-000037/component_definition.md) 第1版
- [CMP-000063](../CMP-000063/component_definition.md) 第1版
- [CMP-000060](../CMP-000060/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、解析と描画を分けて目次データ・アンカー・検索・位置の保持を加えた。
内蔵のボタンを撤去し、画像は Image、コードブロックは Code Viewer で描画するようにした。
