# Text 正規化案 N1 の移行表

[CHG-000083](../change.md) の UI 改定で、Workbench（UI-000021）のデザインシステムの Text（CMP-000034）を N1 案へ移した記録。
比較基準は D 案 trial.27（`04_UI/Definitions/UI-000021/Trials/D/`）で、変更していない。
N1 案は承認前の候補であり、正式な採用ではない。

## 変えた構造

| 項目 | 変更前 | N1 候補 |
|---|---|---|
| 書式 | 14用途の基本形と、99の追加書式（親の名前ごと） | 14用途・27書式（`Default` と許可された強調だけ） |
| 行間 | 書式ごとに固定 | 親が Part ごとに `leading` で選ぶ（8種類、既存の倍率トークンを再利用） |
| 属性 | `data-text`・`data-format` | `data-text`・`data-format`（強調）・`data-leading`（行間） |
| 狭幅の画面名以外のタイトル | 19px のまま | 17px（`text.detail-title` を狭幅条件に追加） |

行間を指定しない場合は、書式ごとの既定の行間を使う。
行間は文字の行高だけを決め、行や操作領域の高さは親が決める。

## 既存の利用先の移行

数値はサイズ（px）／太さ／行間の倍率で、トークンから求めた値。
実画面での表示の確認ではない。

| 利用先 | 旧書式 | N1（書式・行間） | 広幅 | 狭幅 | 変化 |
|---|---|---|---|---|---|
| Avatar | Caption/Standard | Caption/Default・行間 Standard | 12/400/1.65 → 12/400/1.65 | 12/400/1.65 → 12/400/1.65 | 同じ |
| Badge（通常） | Caption/Standard | Caption/Default・行間 Standard | 12/400/1.65 → 12/400/1.65 | 12/400/1.65 → 12/400/1.65 | 同じ |
| Badge（compact） | Caption/Bar | Caption/Default・行間 Standard | 12/400/1.65 → 12/400/1.65 | 11/400/1.65 → 12/400/1.65 | 狭幅 |
| Button（Secondary・Danger・ツールバー） | Label/Control | Label/Default・行間 Compact | 13/400/1.55 → 13/400/1.55 | 12/400/1.55 → 13/400/1.55 | 狭幅 |
| Button（Primary） | Label/Primary | Label/Semibold・行間 Compact | 13/600/1.55 → 13/600/1.55 | 12/600/1.55 → 13/600/1.55 | 狭幅 |
| Button（Ghost） | Label/Medium | Label/Medium・行間 Compact | 13/500/1.55 → 13/500/1.55 | 13/500/1.55 → 13/500/1.55 | 同じ |
| Button（compact） | Label/Compact | Label/Default・行間 Tight | 13/400/1.5 → 13/400/1.5 | 12/400/1.5 → 13/400/1.5 | 狭幅 |
| Button（compact・Primary） | Label/CompactPrimary | Label/Semibold・行間 Tight | 13/600/1.5 → 13/600/1.5 | 12/600/1.5 → 13/600/1.5 | 狭幅 |
| DiffViewer ファイル補足 | Caption/Default | Caption/Default | 12/400/1.55 → 12/400/1.55 | 12/400/1.55 → 12/400/1.55 | 同じ |
| DiffViewer 増減 | Count/Delta | Count/Default | 13/400/1.55 → 12/400/1.55 | 12/400/1.55 → 12/400/1.55 | 広幅 |
| DiffViewer コード | Code/Default | Code/Default | 13/400/1.65 → 13/400/1.65 | 13/400/1.65 → 13/400/1.65 | 同じ |
| ExecutionMonitor 件数 | Count/Monitor | Count/Strong | 14/700/1.65 → 14/700/1.65 | 14/700/1.65 → 14/700/1.65 | 同じ |
| Identifier | Identifier/Default | Identifier/Default | 12.5/500/1.55 → 12.5/500/1.55 | 12.5/500/1.55 → 12.5/500/1.55 | 同じ |
| Link | Label/Medium | Label/Medium・行間 Compact | 13/500/1.55 → 13/500/1.55 | 13/500/1.55 → 13/500/1.55 | 同じ |
| ListRow 名前（パスあり） | List/File | List/Default・行間 List | 14/500/1.45 → 14/500/1.45 | 14/500/1.45 → 14/500/1.45 | 同じ |
| ListRow 名前 | List/Standard | List/Default・行間 Standard | 14/500/1.65 → 14/500/1.65 | 14/500/1.65 → 14/500/1.65 | 同じ |
| ListRow パス | Caption/Path | Caption/Default・行間 List | 12/400/1.45 → 12/400/1.45 | 12/400/1.45 → 12/400/1.45 | 同じ |
| Select Ghost 現在値 | Label/Bar | Label/Medium | 13/500/1.65 → 13/500/1.65 | 12/500/1.65 → 13/500/1.65 | 狭幅 |
| Select（Compact） | Label/Default | Label/Default・行間 Compact | 13/400/1.55 → 13/400/1.55 | 13/400/1.55 → 13/400/1.55 | 同じ |
| Select（標準） | Body/Default | Body/Default | 14/400/1.65 → 14/400/1.65 | 14/400/1.65 → 14/400/1.65 | 同じ |
| Tabs 選択中 | Label/Active | Label/Bold・行間 Compact | 13/700/1.55 → 13/700/1.55 | 12/700/1.55 → 13/700/1.55 | 狭幅 |
| Tabs 未選択 | Label/Tab | Label/Medium・行間 Compact | 13/500/1.55 → 13/500/1.55 | 12/500/1.55 → 13/500/1.55 | 狭幅 |
| Count 件数 | Count/Default | Count/Default | 12/400/1.55 → 12/400/1.55 | 12/400/1.55 → 12/400/1.55 | 同じ |
| Count 選択件数 | Count/Selection | Count/Default・行間 Tight | 12/400/1.5 → 12/400/1.5 | 12/400/1.5 → 12/400/1.5 | 同じ |
| TextArea | Body/Default | Body/Default | 14/400/1.65 → 14/400/1.65 | 14/400/1.65 → 14/400/1.65 | 同じ |
| TextField | Label/Default | Label/Default・行間 Compact | 13/400/1.55 → 13/400/1.55 | 13/400/1.55 → 13/400/1.55 | 同じ |
| Dialog タイトル | Title/Overlay | Title/Default・行間 Standard | 18/600/1.65 → 19/600/1.65 | 16/600/1.65 → 17/600/1.65 | 広幅・狭幅 |
| SCR-000021 グループ名 | Label/Group | Label/Bold・行間 Tight | 13/700/1.5 → 13/700/1.5 | 12/700/1.5 → 13/700/1.5 | 狭幅 |
| SCR-000021 増減 | Count/Delta | Count/Default | 13/400/1.55 → 12/400/1.55 | 12/400/1.55 → 12/400/1.55 | 広幅 |
| SCR-000021 画面名 | PageTitle/Default | PageTitle/Default | 20/700/1.55 → 20/700/1.55 | 16/700/1.55 → 16/700/1.55 | 同じ |
| SCR-000021 状態 | Label/Control | Label/Default・行間 Compact | 13/400/1.55 → 13/400/1.55 | 12/400/1.55 → 13/400/1.55 | 狭幅 |
| SCR-000021 補足 | Caption/Default | Caption/Default | 12/400/1.55 → 12/400/1.55 | 12/400/1.55 → 12/400/1.55 | 同じ |

行間はどの利用先も変更前の倍率を保った。
変化はサイズだけで、狭幅の拡大9件、広幅の縮小2件（増減の件数）、Dialog のタイトルの拡大1件。

## Text から参照しなくなったトークン

削除していない。
削除するかは、参照と生成物への影響を確かめてから判断する。

| トークン | 他の参照 |
|---|---|
| `text.admin-title`・`text.overlay-title`・`text.work-title`・`text.pane-title` | なし |
| `text.micro`・`text.bar-meta`・`text.control-label`・`text.heavy` | なし（`control-label`・`bar-meta` は狭幅条件と、トークンの検査の許可一覧にある） |
| `text.overview-title` | Viewer の比較見本（サマリーの画面名 22px の原本維持案） |
| `text.section`・`text.display` | 基本の CSS と文字の Foundations |
| `text.reading` | DiffViewer、Viewer の CSS と値の一覧 |

## 確認したこと

- `04_UI/Design_System`：typecheck、build、test 30件が成功。
- `04_UI/Definitions`：typecheck、build、test 4件が成功。
- Viewer の契約試験（`ui-review/viewer-contract.test.cjs`）：1件が成功。
- 旧書式名を `data-format` に指定する箇所は、試行の原本と生成物と過去の分析を除いて0件。

## 実画面での比較（2026-12-24）

ローカルの Edge（ヘッドレス、通信なし）で、SCR-000021 の変更前と N1 を同じ条件で撮影し、`data-text` の要素を計測した。
撮影した画像と計測値は `.crdd-tmp/tmp/n1/shots/` に置いた（一時領域）。

| 条件 | 変わった要素 | 内容 |
|---|---|---|
| 1440・1200・881px | 3件 | 増減の件数が 13px から 12px になり、幅が約8%縮む |
| 879・390px、200%拡大 | 22件 | 上部の対象切替、タブ、操作ボタン、状態、グループ名が 12px から 13px（Badge は 11px から 12px）になり、幅が約8%広がる |
| 6テーマ（1440・390px） | テーマごとに同じ件数 | テーマによる違いはない |

- どの条件でも、行数の変化、要素の見切れ、ページの横スクロールの発生はなかった。
- 行や操作領域の高さは変わっていない（タブの高さは親が決めている）。
- 試行の原本（trial.27）は別の実装で `data-text` を持たないため、計測はせず、同じ条件の画像だけを撮った。
- Text の Viewer は、27書式の見本と、書式・行間の選択が表示されることを画像で確かめた。

### 開いた状態とダイアログ

同じ方法で、詳細表示、変更レビュー、コミット履歴、サブモジュール、除外パターン、破棄の確認ダイアログを、1440・879・390px と200%拡大で比べた。
ダイアログは cosmos と snow のテーマでも撮った。
画像と計測値は `.crdd-tmp/tmp/n1/shots-states/` に置いた。

- 変わった要素は、最初の状態と同じ種類（狭幅の操作名・タブ・状態、広幅の増減の件数）と、ダイアログのタイトル（18px から 19px、狭幅は 16px から 17px）だけだった。
- どの状態でも、行数の変化、見切れ、ページの横スクロールはなかった。390px のダイアログの本文も、変更前と同じ3行だった。

## まだ確認していないこと

- 75条件の照合は、試行の原本の計測に基づく数値であり、N1 を原本の画面に当てた比較はしていない（原本は Design System と別の実装のため）。
- コミット履歴の狭幅での詳細表示（コミットを選んだ後の画面）は、操作の手順を組めず撮っていない。

## 人の判断が要ること

- サマリーの画面名を 22px から 20px にするか（Viewer では両方を表示している）。
- 狭幅でボタン・タブ・状態などの操作名が 12px から 13px になること。
- 増減の件数が広幅で 13px から 12px になること。
- Dialog のタイトルが 18px から 19px（狭幅は 16px から 17px）になること。
