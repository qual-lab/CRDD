# CoordinatorのTask状態・資源詳細設計

最終更新日: 2026-12-15

現行の保存先・更新・技術回復記録は[実行モデルの分割保存](../execution-model/03_Repository_Storage.md#分割保存)が所有する。本書は、Coordinatorでの試行の引渡し・段階処理・終了確認と、その検証への接続を説明する。

## 起動元の中断と技術回復

起動元の停止、技術資源の回収、試行の終端保存、作業領域の実行枠の解放は別の確認である。同じTask・試行・起動世代に結び付け、元プロセスや資源を確認できなければ、元の作業領域の実行枠を再利用しない。その枠に回復不明が残ることだけを理由に、別の作業領域の試行は停止しない。回復処置だけでTaskの成功、次のTaskの開始、他の作業領域の終了を確定しない。

停止・回収・保存の結果が不明なら、照合できた元の回復参照と未解決の記録を保全する。回復参照は対象の特定に使うが、処置の認可はその時点で別に確認する。記録の欠測や履歴から、資源の不存在や再実行の許可を推定しない。

## リポジトリのAI選定

新しい試行はリポジトリの設定から実行担当・独立レビュー担当を解決する。同じ実行と是正では同じ実行担当を使い、レビューの継続判断から戻る場合は元の試行に保存した選定を使う。現在の既定値へ差し替えず、担当・実行に必要な条件を確認できなければ開始しない。技術記録に結び付ける値は[操作識別情報](01_Architecture.md#docker-operation-identity)を参照する。

<a id="unified-storage-lifecycle"></a>
<a id="task-attempt-storage-facts"></a>
<a id="compact-runtime-storage"></a>

旧単一保存の設計・検証は[当時の仕様と撤去計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md#legacy-snapshot-storage)に記録する。現行の保存条件や回帰の根拠には使わない。

## Related

- [Task Architecture](03_Task_Architecture.md)
- [責務再編の計画](../../../99_Roadmap/Changes/CHG-000082/Evidence/261007_develop-responsibility-mapping.md)
- [Orchestrator責務分離](../../../99_Roadmap/Changes/CHG-000063/change.md)
- [検証設計](../../../07_Quality/03_Verification_Design.md)

<a id="historical-design-reference"></a>

### 過去版の参照

本書は現在の設計だけを更新する。v0.19.0時点の詳細設計と当時の件数は、現行文書へ上書きせず、`Git tag v0.19.0:06_Architecture/Details/coordinator/03_Project_Runtime_Design.md`で参照する。現在の契約は本書から取得し、過去版の件数を現在値として利用しない。

## 1. 目的と所有範囲

### Workspace接続の実装順序と移管先

作業領域（Workspace）には直接作業領域（Direct）と独立作業領域（Isolation）がある。どちらも同じ試行・待機行列・実行枠を使う。Git上の実体と登録の境界は[作業領域の設計](05_Workspace.md)、保存場所と更新は[実行モデル](../execution-model/03_Repository_Storage.md#分割保存)、入口と応答は[Workbench Server](../workbench-server/01_Architecture.md)を正本とする。

| 境界 | 所有者と確認 |
|---|---|
| 公開入口 | Serverがリポジトリ、主体、作業領域を認可する。HTTPとMCPは同じ業務操作を呼ぶ。管理CLI（`crdd-server` のサブコマンド）は診断・認証・回復・保守に限り、単発Taskの試行を受け付けない。 |
| 対象の配置 | Version Controlが登録と作業ツリーを照合し、ServerがVersion Controlからリポジトリ環境を組み立ててCoordinatorへ渡す。保存先のリポジトリと実際に編集する作業ツリーは分け、Coordinatorは環境で確認済みの対象へだけ引き渡す。 |
| 定義と試行 | 実行モデルがObjective、Task、試行、待機行列、判断と保存上の回復を扱う。 |
| 実行と回復 | CoordinatorがTaskの引渡し、調停、段階の順序、同じ操作への回復を扱い、ExecutorとDocker隔離がProcess・環境・資源を実際に処置する。 |

<a id="detailed-design-contract"></a>
## 2. Interface

Coordinatorは受付、引渡し、論理終端、技術資源の回収を一つの成功として扱わない。実行基盤からの開始・終了の通知は技術処理の観測であり、試行の確定保存や実行枠の解放ではない。上位の公開操作・通知・依存方向は[Taskのアーキテクチャ](03_Task_Architecture.md)に従う。実行知（Execution Intelligence）は読取り側の観測・履歴であり、実行や受入を許可しない。

### 2.1. Workspaceのマージと品質受入

Serverが認可された明示マージの対象・取込元コミットを確認し、Version ControlがGitを操作する。競合は作業ツリーに残す。結果が不明なら自動で再送せず、Gitの状態を確認する。CRDDの専用マージ回復記録は作らず、マージはPushを伴わない。成果受入はGit操作の結果から決めない。

## 3. 永続Record

| 対象 | 正本と境界 |
|---|---|
| ObjectiveとTask | Objectiveは調停と作業領域の論理的な所有を管理する。Taskは自身の定義と試行を管理し、Objectiveに独立した試行は作らない。 |
| 引渡し | 作業領域ごとの待機行列はTask IDと試行IDを持つ。試行の定義・実行結果・回復を複製しない。外部実行を発行する前に、元の試行と技術操作の記録を照合できるようにする。 |
| 判断 | 一つの判断に要求・回答者・回答・適用者・適用結果を保存する。Taskへの適用で生じる試行・調停・待機行列の更新は、それぞれ元の対象に記録する。 |
| 技術回復 | 元のHostやDockerの技術操作に結び付ける。途中の保存を終端と扱わず、対応や観測が不明な場合は元の回復参照と未解決の記録を保全する。 |
| 操作履歴 | 照会用であり、起動・再送・回復・終端の前提にしない。 |

保存の詳細は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従う。現行保存がなければ通常の初回として扱い、旧領域を観測・変換しない。必要な旧データの扱いは[切替手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

## 4. 資源と終了条件

### 分割保存の実行枠

実行枠は作業領域単位で、一つの試行を元のTask・試行ID・起動世代に結び付ける。回収や終了の観測が不明ならその枠を再利用しない。別の作業領域は独立して終端を確定できる。

Objectiveが同じ作業領域で論理的な所有権を保持していても、判断待ちの間に物理的な実行枠を保持し続ける必要はない。別のObjectiveや単発Taskを実行できるかは、実行枠の物理的な空きだけでなく、論理的な所有も照合して判断する。

## 5. Lock

短期保存の排他と実行枠を区別する。短期ロック内にはAIやDockerの外部待機を持ち込まない。試行と待機行列が別々に確定する場合は、同じ試行を照合して処理を続ける。別の試行を採番して欠けた操作を埋めない。取得順と所在は[保存設計](../execution-model/03_Repository_Storage.md#分割保存)と[Lock設計](../lock/01_Architecture.md)を正本とする。

## 6. Authority

- 受付時と処置時に、元のリポジトリ、作業領域、試行、許可された操作の範囲を照合する。登録や保存が成功したことを、新しい外部実行の許可に使わない。
- 継続判断は停止中のTaskとその試行に結び付ける。Objective配下なら同じ調停と末尾試行を確認する。成果受入は現在の対象Objectiveと終了済みの調停に対する、権限を持つ人の明示判断だけを使う。
- 判断の照会はリポジトリの読取り権限者、要求・回答・適用・閉鎖は書込み権限者が行う。判断を求めた本人は記録に残すが照合には使わない。適用には上位が認可済みの本人から組み立てた適用者が必須で、一致しなければ拒否する。再開では停止した試行（起動済みを含む）とObjectiveの開始者を適用者へ置き換える。判断の内容の開示判定と所見の機密検査は維持する。
- 実行中の試行の取消は、開始者本人に限らず同じリポジトリの書込み権限者が行える。取消先は参照・ディレクトリの実体・`repositoryId` で照合する。
- 単体の起動直前の判定は、Gitのメールを読めることとリポジトリの一致だけを確かめ、試行の名義は保存済みの開始者を維持する。
- MCPの通信情報やAIの申告から本人の判断権限を作らない。回復参照は技術上の対象指定であり、現在の処置・開示の認可を代替しない。

## 7. Effect

実行役と是正役は許可された作業領域で編集する。レビュー役は既存の機密検査で識別したファイルを除いた読取り専用の投影だけを受け取る。投影を準備できない場合はレビューを起動しない。次の段階の起動には元の試行、現在の認可と取消、前段階の回収の確認が必要である。段階診断の発行だけで試行の終端や回収を成立扱いにしない。

## 8. 状態機械と遷移

| 対象 | 遷移と成立条件 |
|---|---|
| 試行 | 受付・引渡し・実行を区別する。取消はその時点の段階に届けて後続を起動しない。停止した元の起動と回収を確認できた場合だけ、中断として確定する。 |
| Objective | 依存を満たしたTaskを同じ作業領域へ送る。判断や失敗で止まった場合は、未処理のTaskを自動で開始しない。調停の明示終了と成果の達成は別である。 |
| 待機行列 | 受付確定後の同じ試行を引き渡す。書込み中断後は元の試行だけを再照合し、引渡し後で結果不明の試行を未発行と推測しない。 |
| 判断 | 要求、回答、適用、閉鎖を区別する。回答を保存しただけでは処置しない。適用は対象と元の回答に結び付け、成果受入では試行と待機行列を変更しない。 |

## 9. 遷移と保証の対応

継続判断の適用は、元の停止に対する処置の開始記録、試行側の再開・取消、処置確認後の適用確定を区別する。同じ停止に結び付かない場合は処置せず、既に確定した要求は再処置しない。段階をまたいだ処置の結果が不明なら、元の処理IDと得られた回復参照を保持し、再送で最初から動かさない。適用中の判断を確定し直す専用回復は設けていない。状態・排他・公開の保証は[判断の保存設計](../execution-model/03_Repository_Storage.md#分割保存)を参照する。

## 10. 不変条件

- 実行、再開、取消、技術回復は元の試行と起動世代だけに作用する。古い停止の判断で同じ試行の新しい起動を処置しない。
- 同じ作業領域に二重に引き渡さない。異なる作業領域は、元の枠に残る回復義務だけを理由に止めない。
- 取消要求の到着、Process終了、回収、試行の結果保存、実行枠の解放を別々に確認する。
- 保存不明や読取り異常を不存在に変えない。同じ記録の確定を補える場合と、元の回復参照で止める場合を区別する。

## 11. 失敗注入

| 反証 | 観測する結果 |
|---|---|
| 試行の引渡し前に待機行列の反映に失敗 | 同じTask・試行IDだけを再照合し、実行の二重発行は起きない。 |
| 判断の適用開始の保存が不明 | 試行に処置を送らない。待機行列の反映で不明になった場合は元の回復参照を返し、要求の再送で処置し直さない。 |
| 判断の回答確定後に応答を失う | 同じ記録を返し、再び書き込まない。別の回答は元の回答を上書きしない。 |
| 取消、提供元の終了不明、回収または保存の失敗 | 元の参照と確定した観測を保全し、未確認の資源不存在や論理終端を成功としない。 |
| 明示マージの競合または観測不能 | 競合はGitに残す。新しい操作を自動発行せず、Gitの状態から調べる。 |

## 12. 実装・検証への接続

応答・実装・試験は責務の境界ごとに照合する。試験の存在は全体成功の証拠ではない。実リポジトリの保存とGit、合成の外部実行、実OSのProcessの確認を分け、代役の成功を実Providerや実Dockerの確認に数えない。

| 境界 | 実装担当 | 対応する試験 |
|---|---|---|
| 定義、受付、引渡しと排他 | 実行モデルの `definition/crud.ts`、`attempt/crud.ts`、`attempt/handoff.ts`、`store/lock.ts` | [受付と再入場](../../../40_Develop/execution-model/tests/integration/work-admission.contract.test.ts)、[引渡し](../../../40_Develop/execution-model/tests/integration/work-handoff.contract.test.ts)、[ファイルの排他](../../../40_Develop/lock/tests/integration/file-lock.contract.test.ts) |
| 判断の要求・回答・適用・照会 | 実行モデルの `decision/crud.ts` が判断の受付・記録・回答・成果受入の適用・閉鎖・照会を、`attempt/continuation.ts` が継続判断の適用を担う。Coordinatorは現在認可した操作を渡す。 | [同じ回答の再送と待機行列の不明](../../../40_Develop/execution-model/tests/integration/work-admission.contract.test.ts)、[HTTPの契約](../../../40_Develop/crdd-server/tests/integration/http-execution-definition.contract.test.ts) |
| 試行と調停、レビュー、取消 | Coordinatorの `lifecycle/workspace.ts`、`lifecycle/work-review.ts` | [試行、判断待ち、回収](../../../40_Develop/coordinator/tests/integration/work-attempt-execution.contract.test.ts)、[公開入口から並行試行](../../../40_Develop/crdd-server/tests/system/work-attempt-parallel.integration.test.ts) |
| 回復・診断 | Coordinatorの `lifecycle/environment.ts`、`lifecycle/query.ts`、実行モデルの `attempt/settlement.ts` | [回復・応答不明](../../../40_Develop/coordinator/tests/integration/docker-probe-completion.contract.test.ts)、[管理CLIの回復](../../../40_Develop/crdd-server/tests/integration/coordinator-management-cli.contract.test.ts)、[回復の公開操作](../../../40_Develop/coordinator/tests/system/recovery-matrix.contract.test.ts)、[段階通知](../../../40_Develop/coordinator/tests/integration/workspace-task-diagnostic.contract.test.ts) |
| Workbench、HTTP、MCPの共通入口 | CRDD Serverの `service/attempt.ts` と各通信入口 | [MCPの契約](../../../40_Develop/crdd-server/tests/integration/mcp-protocol.contract.test.ts)、[stdioの公開操作](../../../40_Develop/crdd-server/tests/system/stdio-transport.integration.test.ts) |
| 作業領域とGit操作 | CRDD Server、Version Control | [作業領域の公開操作](../../../40_Develop/crdd-server/tests/integration/workspace-operation.contract.test.ts)、[作業ツリーの実Git試験](../../../40_Develop/version-control/tests/integration/worktree-management.integration.test.ts) |

## 13. 完了条件

- 現行の公開入口から状態の確定・中断・回復まで、同じTaskと試行で照合できる。
- 上位アーキテクチャ、保存設計、公開契約、実装と検証結果が同じ境界を表す。
- 実環境を含む未実施の試験を、試験の存在、上位の部分接続、代役の成功で埋めない。

## 14. 機械生成する意味要素

次の表はSemantic IR Pilotの入力である。表から抽出できない意味を生成器やAIが補完しない。Semantic Keyと種別はPilot用であり、[Semantic Coverage基盤](../semantic-coverage/02_Semantic_IR_and_Relation_Design.md)の評価後に固定する。

| Semantic Key | 種別 | 要求する意味 | Architecture定義 | 検証要否 | 根拠節 | N/A理由 |
|---|---|---|---|---|---|---|
| `coordinator-task.objective-task-lifecycle` | `lifecycle` | Objectiveの調停とTaskの試行を分け、依存を満たしたTaskを同じ作業領域で引き渡す。判断待ち・取消・回復は元の試行と調停に結び付ける。 | `ARCH-000004` | `Required` | `## 8. 状態機械と遷移` | — |
| `coordinator-task.acceptance-decision-authority` | `authority` | Objectiveの成果受入、差戻し、判断待ちをProject運営者の明示判断として記録し、下位完了やProjectionから受入Authorityを生成しない。 | `ARCH-000005` | `Required` | `## 6. Authority` | — |
| `coordinator-task.task-authority-narrowing` | `authority` | リポジトリと作業領域、対象Taskと試行、Objective配下なら所属と調停の関係で実行権限を絞り、引渡し後に範囲を広げない。 | `ARCH-000004` | `Required` | `## 6. Authority` | — |
| `coordinator-task.durable-before-effect` | `persistence` | Task Effectまたは判断適用の前に、Intent、Authority結合、Operation Identityおよび必要なRecovery情報を耐久化する。 | `ARCH-000004` | `Required` | `## 3. 永続Record` | — |
| `coordinator-task.queue-lease-lifecycle` | `resource` | 作業領域ごとのQueueと実行枠を元の試行・起動世代に結び付け、回収が不明なら再利用せず、別の作業領域は止めない。 | `ARCH-000004` | `Required` | `### 分割保存の実行枠` | — |
| `coordinator-task.recovery-obligation` | `recovery` | 処置や回収を確認できなければ元の技術回復参照または適用中の判断の処理IDを保持し、別の実行に付け替えない。 | `ARCH-000004` | `Required` | `## 11. 失敗注入` | — |
| `coordinator-task.transport-neutral-application-contract` | `boundary` | CLI、MCPその他のTransportがProject Authorityや成功意味を新設せず、Core所有の公開Application Contractを同じ意味で提供する。 | `ARCH-000012` | `Required` | `## 2. Interface` | — |
| `coordinator-task.execution-intelligence-read-model` | `projection` | Execution Intelligenceを読取り専用Portとして利用し、実行事実と評価候補をProjectのAuthorityや受入判断へ変換しない。 | `ARCH-000007` | `Required` | `## 2. Interface` | — |
| `coordinator-task.candidate-adoption` | `authority` | 明示マージの認可、Workspaceの取込元コミット、Serverが確定した取込先と操作の相関を確認する。結果未確定はGitを再観測し、処置なしとはみなさない。マージはPushを伴わない。 | `ARCH-000004` | `Required` | `### 2.1. Workspaceのマージと品質受入` | — |
- 正常・準正常・異常および実境界の検証が、対象CapabilityのLifecycleを閉じる。
- 現行設計の変更時は本書を更新し、旧版の別文書を現行Treeへ追加しない。

## 過去Effect・現在の安全性・新規実行許可の分離

Effect履歴（Effect History）は過去の観測事実を保持する。実行安全性（Execution Safety）は旧実行の現在・将来のEffect能力を評価する。実行許可（Execution Authority）は新しい操作を許可する。この三つを単一の状態値で代用しない。

| 判断 | 既存の根拠 | 使ってはならない代替 |
|---|---|---|
| 過去に何が起きたか | 送信前の `providerStart`（`not_started`）と `externalSend`・`sharedWrite`（`not_issued`）。送信に進んだ後は各項目が `unknown` | Process開始・正常出力・cleanupから開始・送信・書込みの成立を推測すること |
| 旧実行が今後Effectを発行できるか | 同じ操作のProcess・全資源・Mount・Home排他・Ownerの終了確認、未解決義務 | 過去のEffectがunknownであることだけを現在の実行能力ありと扱うこと |
| 新規試行を開始してよいか | 生存中の同じTask Owner、現在のPacket／Selection／Homeの相関と送信直前のServerによる認可の再確認、現在のレビュー結果とその周の是正許可 | 資源不存在・保存候補の妥当性・attempt番号だけを実行許可と扱うこと |

同じTask・同じHostの通常継続では、旧技術実行の終端と次の実行許可、入力・Workspaceと前結果の整合を別々に検査する。正常な編集→レビュー→限定是正→再レビューを対象とし、三値のunknownと旧Identityは変更しない。Owner喪失後の未発行stage再開、結果不明・取消不明の自動再送、別Task／別Host、未解決の資源・排他・回復義務へ適用しない。通常継続の実装接続と検証はCHG-000082で追跡し、この原則の採用だけを実装済みとは扱わない。

| Source Owner | この境界での責務 |
|---|---|
| Executor lifecycle/attempt.ts | 元Process・資源・終了結果を同じ試行に相関する。実行許可を作らない |
| lifecycle/validation.ts | 利用可否の観測とTask完了の上位投影。技術証拠Mapを二重保持しない |
| lifecycle/authentication.ts | Provider認証・Home排他・認証回復。履歴unknownを成功へ変えない |
| Executor attempt/execute.ts・attempt/result.ts | 一試行の技術構成・実行・内容解析・清掃後結果の搬送。上位の準備値消費・Task段階の順序・是正許可発行は持たない |
| `lifecycle/workspace.ts`、`lifecycle/work-review.ts` | 同じ試行内の実行・レビュー・是正の順序、レビュー結果の受理、後続段階の停止と取消を扱う。 |
| `lifecycle/selection.ts`、`lifecycle/environment.ts` | 選定側が指示・送信範囲と試行計画を、環境側が元の技術記録の照合・回収・回復への接続を担う。記録の存在だけを後続段階の開始根拠にしない。 |
| 実行モデルの分割保存と各記録の所有者 | 過去事実・現在状態の耐久保存、構造と相関。遷移判断は各責務Ownerが所有し、保存成功から実行Authorityを作らない |

これは責務の明確化であり、新Manager・Registry・永続State・観測Frameworkを追加する指示ではない。

## 回復開始の停止と回復参照

回復開始の失敗は、固定理由と照会可能な元の回復参照を開始結果で返す。照合できない参照を補わず、例外本文・パス・資格情報は返さない。開始記録の書込みや資源の状態が不明であれば元の操作を保全し、開始をやり直さない。開始失敗のための追加通知は発行せず、試行段階・境界終了の診断とは分ける。

## Task段階の限定診断

編集・レビューの段階が正常に完了し、同じ結果と提供元の作業領域（Provider Home）の排他解放を照合・保存した後で、ローカルの受動通知 `coordinator_task_stage_observed` を一回出す。操作ID・試行ID・提供元・役割・周回を結び付け、初回は0、以後は是正の周回番号とする。編集は申告パス件数 `reportedPathCount`（欠測なら `null`）と既存の非秘密実行観測だけを、レビューは判定・指摘件数・分類別件数だけを伝える。分類順は受入条件未達、実装不備、検証不備、セキュリティ・権限不備。パス・コマンド・本文・生の提供元出力を渡さない。取消・終了不明は正常な段階の通知にせず、終端保存の再試行で通知を重ねない。段階通知はHostの回収や試行全体の終端を表さない。

Executorの提供元境界診断 `coordinator_provider_boundary_configured`／`coordinator_provider_boundary_settled` は、同じ操作・提供元・役割に結合し、後者はその段階の元の回復参照にも照合して搬送する。確定できなかった観測は成功扱いにしない。いずれもローカルの受動通知であり、再起動・回復の根拠にせず、通知失敗で結果・取消・回収を変更しない。

段階の診断は `lifecycle/validation.ts` の `createTaskStageDiagnostic` が組み立てる。AI Adapterが内部検査を終えた観測を、Executorの `CompletionResult` から段階結果・診断・最終投影まで型を維持して受け渡し、同じProcess内でProvider観測を再検査する公開APIには依存しない。編集の型付き観測と申告パス件数、レビューの判定と件数の相関検査は維持する。

試験用の診断受信は `coordinator/tests/support/workspace-task-diagnostic.ts` が担い、診断名・型・相関、JSONの重複キーと深さを確認する。受信できなかった通知も元の出力を変えない。これは試験用の観測であり、製品の実行許可や回復条件には使わない。

## Checklist

- [x] 現行の実装・検証対応を固定差分の独立確認で照合した。
- [ ] 対象版の回帰と未実施の実環境試験を、対応する[変更記録](../../../99_Roadmap/Changes/CHG-000082/change.md)で区別する。
