# 現行振る舞い参照

Status: v0.22.0 Candidate
Owner: Qual-Lab
Last Updated: 2026-12-15

## 対象と読み方

本書はv0.22候補の利用者に見える入口、操作結果、停止と回復の意味を整理する。使用する機能の成立や公開を、文書に記載しただけで確定しない。手順は[Server・MCP](../19_Workflows/04_MCP_Server.md)と[実行・管理の手順](../19_Workflows/01_Coordinator_Runtime.md)、状態・排他・復旧方式は[アーキテクチャ](../06_Architecture/01_Architecture.md)、検証結果は[品質の現在状態](../07_Quality/01_Quality_Center.md)を正本とする。

| 観点 | 現行の接続先と利用時の注意 |
|---|---|
| Workbench・REST・MCP | Task、Objective、判断、作業領域は同じServerが受け付ける。単体は起動リポジトリに閉じ、MCPはstdioを使う。共有MCPはHTTPとOAuthを使い、指定リポジトリへの現在の権限を要求ごとに確認する。[起動と認可の条件](../19_Workflows/04_MCP_Server.md#公開入口) |
| 管理・診断 | Serverの管理サブコマンドで、診断、認証、回復、保守を明示的に行う。管理CLIはTaskやObjectiveを作成・開始せず、管理コマンドでServerは起動しない。[現行の起動入口](../19_Workflows/01_Coordinator_Runtime.md#common-launch-entry) |
| 実行前の準備 | 対象と現在認可、Providerの条件、追加通信先および隔離を確認する。通常実行と配布物の検証は別であり、独自の署名資格は通常実行の前提ではない。[通常実行と正式配布の分離](../19_Workflows/01_Coordinator_Runtime.md#通常実行と正式配布の分離) |
| 版切替 | 版の欄を廃止したリポジトリ設定は旧形式を自動変換しない。分割保存の対象と旧データの扱いは、それぞれの[設定の移行手順](../19_Workflows/01_Coordinator_Runtime.md#config-version-field-removal)と[保存の切替手順](../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。 |

## 基本図の処置

| 基本図 | 対象 | 処置 | 現行の参照 | 現在状態と検証の境界 |
|---|---|---|---|---|
| 振る舞い・シーケンス | TaskとObjectiveの受付、試行、判断、結果 | 現行の詳細設計を参照 | [受付と実行の境界](../06_Architecture/Details/coordinator/03_Task_Architecture.md#task-acceptance-execution-boundary)、[一般Taskの主シーケンス](../06_Architecture/Details/coordinator/01_Architecture.md#3-一般taskの主シーケンス) | 受付と実行完了は別。実Providerを使う総合検証の成否は品質記録による |
| 状態・失敗・回復 | 待機、実行、終端、回収不明と再入場 | 保存・回復の正本を参照 | [分割保存](../06_Architecture/Details/execution-model/03_Repository_Storage.md#分割保存)、[リポジトリのDocker回復](../06_Architecture/Details/coordinator/03_Task_Architecture.md#リポジトリのdocker回復) | 取消要求、資源回収、終端保存を区別する。観測不能は完了でない |
| 画面・仕様連携 | 操作可否、結果、未確認の表示 | UI側の対応を参照 | [現行画面の対応](../04_UI/06_Current_Interface_Reference.md#ui-spec-mapping)、[UI／仕様詳細の対応](Details/02_UI_SPEC_Detail_Correspondence.md) | 表示経路と実行境界の検証結果を混同しない |

## 公開Taskの入力・結果・取消

| 操作 | 利用者に返る意味 |
|---|---|
| 作成・選択 | TaskとObjectiveのIDはServerが採番する。タイトルは表示名で変更・重複できる。タイトル変更は定義本文・所属・依存・試行を変えない。作成の応答がなければ一覧で確認してから作り直す |
| 試行の開始 | 作業領域を指定し、登録済みTaskの試行を受け付ける。HTTPではTaskの試行作成、MCPでは `crdd.start_work_attempt` を使う。受付と実際の起動、終端は別。実行中の試行や引渡しの結果が不明な試行を重ねて動かさない |
| 作業領域と結果 | 試行は指定したDirectまたはIsolationで実行し、編集した場合の変更はその作業領域に残る。試行完了はコミット、マージ、送信、作業領域の削除を意味しない。Gitの反映は、現在の対象と認可を照合した別の明示操作で行う |
| レビュー | 編集後に独立レビューを行い、条件を満たす指摘は是正と再レビューに渡す。上限で一時停止した場合は、現在の継続判断を照会する。保存済みの最終判定と周回数は試行の結果で確認できる。要約・指摘の本文は、検査を通って保存された場合だけ、個別または最新の試行の照会で読める |
| 取消と中断 | 書込み権限のある利用者が対象の試行の取消を要求できる。試行の状態や現在の取消先により拒否する場合があり、要求の受付だけで取消完了とはしない。中断を検出して回収中の場合と、資源回収を確認して `interrupted` を保存した場合を区別する。確認不能は成功や資源不存在に置き換えない |

開始者の再確認が不明なら、先へ進める根拠にしない。単体ではリポジトリの一致とGitメールを読めることを確かめ、保存済みの開始者を現在のGitメールで置き換えない。共有の権限と取消後の資源は、別々に確認する。[Serverの現行契約](../06_Architecture/Details/workbench-server/01_Architecture.md)と[Taskの詳細設計](../06_Architecture/Details/coordinator/03_Task_Architecture.md)を参照する。

Objectiveは所属Taskの調停を担う。Milestoneはロードマップ上の区分であり、Objectiveとの関連は任意。成果受入はObjective、継続判断はTaskが対象である。判断を読む権限と、要求・回答・適用・閉鎖する権限を区別する。単発Taskの成功をObjectiveの成果受入やGitの取り込みへ読み替えない。可能な操作は、現在の対象に返った操作一覧と実際の応答で確認する。

## 診断と回復

診断の成功はTaskの成功ではない。既存の状態を読む診断と、隔離資源を使う明示診断を区別する。保存された回復参照は対象を照合するための値で、回復の許可ではない。回収未確認では新しいIDを作らず、現時点で認可された利用者が得た元の回復参照で照会する。[保存された回復記録を確認する](../19_Workflows/01_Coordinator_Runtime.md#保存された回復記録を確認する)。

Docker Desktopの明示再起動は、同じDockerを使う他の実行・回復を停止し、[運用上の前提](../19_Workflows/01_Coordinator_Runtime.md#docker-restart-system-preconditions)を確認してから行う。対象HostやProvider Homeの排他は他のあらゆるリポジトリの非使用を証明しない。診断・照会・停止要求の応答だけで資源回収や復旧の完了を宣言しない。

## 履歴と設定の照会

| 照会・設定 | 読み取れる事実と限界 |
|---|---|
| 操作の履歴 | 確定した操作を `completed`・`rejected`・`conflicted`・`unconfirmed`・`failed`・`cancelled` に分類する。認可・入力・取得の拒否は履歴へ記録しない。リポジトリの現在の読取り権限者は他の利用者の行も読める。保存の詳細は[操作の履歴](../06_Architecture/Details/execution-model/03_Repository_Storage.md#操作の履歴)を参照する |
| AI履歴 | 同じ試行の編集・レビュー・是正等の各段を、RESTの `/ai-history` とMCPの `crdd.list_ai_history`／`crdd.get_ai_history` で照会できる。提供元が報告した使用量だけを観測値とし、欠測を0扱いしない。履歴保存の失敗から試行の失敗を推定せず、取得不能を空一覧へ置き換えない |
| AI設定 | Workbenchの保存は対象をURLで指定し、本文は `{config}` だけ。画面が読んだ改訂は送らない。保存中の競合をServer側で検出し、競合と保存結果未確認を分け、自動再送しない |

<a id="checker-contract"></a>

## Checkerの入力・検査・結果

通常のCheckerは文書を変更せず、Provider認証やDockerを使わない。`--root` の省略時は起動ディレクトリが対象であり、`--scope` による限定検査を全体検査とは扱わない。`--json` は指摘、`--json --summary` は範囲・検査方法・未確認も返す。終了値0でも警告・未確認はあり得る。機械検査は専門品質や準拠を認定しない。[Checkerの手順](../19_Workflows/02_Checker.md)に、参照調査と引数拒否・実行不能の区別を記載する。

## 公開済みの版を調べる

公開済みの契約と旧方式の検証結果は、その版のGit改訂と変更記録を参照する。旧CLI、旧候補ストア、旧調停、旧署名方式の条件や試験結果をこの候補の提供条件・検証結果には使わない。

- [v0.18.1の振る舞い仕様](https://github.com/qual-lab/CRDD/blob/14872bd19c3569a4c06752545a6057b2b4aaf3ab/05_SPEC/01_Behavior_Specification.md)
- [v0.19.0の振る舞い仕様](https://github.com/qual-lab/CRDD/blob/6860418dc6fe869d7ab29bbe0c8063ede2df3623/05_SPEC/01_Behavior_Specification.md)、[当時の変更記録](../99_Roadmap/Changes/CHG-000057/change.md)
- [v0.21.0の現行振る舞い参照](https://github.com/qual-lab/CRDD/blob/e9947d4f733c3c46b90ee9f78c70898d1920bae9/05_SPEC/07_Current_Behavior_Reference.md)
