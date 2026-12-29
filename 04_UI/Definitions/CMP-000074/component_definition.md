# CMP-000074 Markdown Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000074`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/MarkdownViewer`
- 対象資産版: `ds.6`
- 操作見本: [Markdown Viewer](../../Design_System/Products/Standard/Components/MarkdownViewer/markdown_viewer.html)

## 概要と責務

見出しに沿って文書を読み、関連資料を参照します。

目次データ・アンカーへの移動・検索の一致の強調と前後の移動を提供する。
目次の表示・検索欄・原文の切替は持たず、利用側に置く。

<a id="k001"></a>
### K001 使い方と使い分け

見出しに沿って文書を読み、関連資料を参照する場面で使う。
Variant は Primary だけとする。
文書の中の要素は、次の部品と文字で描く。

| 要素 | 描き方 |
|---|---|
| 見出し H1〜H3 | Heading Large・Medium・Small |
| 見出し H4〜H6 | Body Large・Medium・Small の太字 |
| 本文 | Body Large |
| 行内のコード | Mono Medium |
| 表（見出し行と区切り行を持つもの） | Table。見た目は Table の定義に従う |
| 画像 | Image |
| コードブロック | Code Viewer（行番号なし、高さは内容に追従） |
| Mermaid | 簡易の内部描画 |

## 設計根拠

解析と描画を分け、解析は置き換えられる内部 module とする。

## 適用条件・保証

- HTML は実行せず、原文のまま示す。
- Mermaid を描画できないときは、原文を示す。
- プレビューと原文の切替や、別の文書から戻ったときは、位置を保つ。
- 相対パス・アンカー・重複した見出し・明示アンカー・画像の欠損・リンク切れ・権限不足・作業領域外を区別する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:229,review-desk:304）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、解析と描画を分けて目次データ・アンカー・検索・位置の保持を加えた。
内蔵のボタンを撤去し、画像は Image、コードブロックは Code Viewer で描画するようにした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
状態を status・onStatusChange にした（旧 state・status）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
見出しへの移動・検索・位置の取得と復元を、置いた側から呼べる jump・find・position・restore として公開した（旧 control）。
位置は memoryId（覚える単位の名前）で保つ（旧 memory）。
