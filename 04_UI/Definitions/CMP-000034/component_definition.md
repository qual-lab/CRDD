# CMP-000034 Text

成果物種別: 部品定義

- CMP ID: `CMP-000034`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Text`
- 対象資産版: `ds.6`
- 操作見本: [Text](../../Design_System/Components/Text/text.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:34,work-desk:82,daily-summary:116）を照合。用途は対象名・画面タイトル・主題・節・小見出し・本文・説明・一覧・ラベル・補足・件数・指標・コード・識別子の14種。役割と親の選ぶ組版を分け、文字色・整形・操作は親が保持する。個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map) ／ [第2版の文字照合](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#text-d27)。

## 変更履歴

第1版　CMP-000005・CMP-000013・CMP-000016 の責務を再配置。

第2版　画面名と詳細見出し、対象名と指標、本文と長文、一覧名と操作、コードと識別子を独立。表示幅による変化、行高、固定値の継承差を親が指定できるようにした。900の強調と実行数は一律に縮めない。採用は未決。
