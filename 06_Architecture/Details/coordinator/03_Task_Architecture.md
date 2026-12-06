# CoordinatorのTask・Objective管理アーキテクチャ

## 共有Workspaceの単件実行

同じ作業領域の実行枠を同時に使える試行は一件だけとする。単発TaskとObjective配下のTaskは同じ `lifecycle/workspace.ts` の引渡しを使う。Objectiveの調停は、論理的な所有権と依存関係に従って次のTaskを選ぶ。作業領域をまたぐ実行は同じ枠を共有しない。

待機行列はTask IDと試行IDを保持し、試行の状態と結果はTaskが所有する。引渡しの前に、開始できる試行、対象の作業領域、現在の認可を照合する。引渡し・実際の起動・技術回収・終端保存は別の事実として扱い、結果不明を未発行や清掃済みに読み替えない。保存・排他の詳細は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従う。

Provider Homeのファイルハンドルの解放を確認できず、実行プロセスを再利用できないと記録した場合は、同じプロセスでの新規起動を止める。対象の作業領域だけに閉じた不明では停止範囲を広げない。起動済みの試行に対する取消・終端保存・回復は引き続き行える。

## 実行時の変更観測とReviewer読取り

Coordinatorは確定済みのWorkspaceをExecutorへ渡し、終了確認後にReviewerを実行する。開始・終了時にツリー全体の差分を取らない。Executorの許可パスは作業指示であり、隔離はWorkspace全体を境界とする。Workspace内の許可外書込みを事後に全件検査したとは扱わず、Task完了も採用可能性を意味しない。取り込む変更は別のコミット・採用操作で確認する。

Task実行・レビューはCommit、専用Ref、一時Indexを作らず、通常Index、HEAD、進行中のマージを変更しない。旧固定候補のRef・記録は自動で処置しない。Serverの通常コミットの明示マージはTask実行・レビューとは別の操作である。

Gitが対象の作業領域に未解消のマージ競合を記録している間は、所属Objectiveのない単発Taskだけが受付と引渡しを通る。専用のTask種別・API・入力項目は設けない。Objectiveの調停、実行枠、外部送信の許可は変更しない。競合パスは対象のインデックスから取得し、機密検査を通った許可範囲内のパスだけを実行・レビュー・是正の指示へ添える。レビューには、上記に加えて遮蔽した場所を指示にも出さない。実行と是正は書込み範囲にある競合の解消だけを行い、レビューは残存マーカーを確認する。元のマージやインデックスが変わった場合は古い一覧で起動しない。競合の解消は既存のステージとコミットで確定し、自動マージ・中止・再送は行わない。

Reviewerの読取り対象は、Directの選択済み作業ツリーまたはIsolationの選択済みWorkspaceのルート以下とし、個別パス指定で切り替えない。既存の外部送信ポリシーで認められたReviewerに、選択した作業ツリーを読み取り専用で渡す。Gitの無視設定と無関係に、見える範囲を起動前に既存の機密規則で確認する。`.git`・`.crdd`、入れ子のRepository全体、既知の機密パス、本文検査で機密を認識したファイルは、空の同型マウントで覆う。既知の機密を覆えない場合やパス名自体に機密値を認識した場合は起動しない。機密パスと本文の検出で覆った箇所はそれぞれ `withheldFileCount` に数える。ディレクトリを覆う場合は中を開かず1箇所とし、対象外の管理領域や入れ子の別リポジトリは数えない。覆った箇所がある場合もレビューは実行できるが、変更要求から自動是正には進まない。ハードリンクの別名、未知の機密、検査後のホスト編集の固定は保証しない。`readPaths` は計画・既存の実行要求の範囲に使い、Reviewerの対象を選ぶ入力にはしない。Executorの書込み範囲は変更しない。

対象欠測・不正対象では自己所有の空Workspaceへ切り替えない。Executorの変更パスは申告であり、Workspaceの実測`changedPaths`は`null`（未観測）とする。

実行役・独立レビュー役・是正役へ、選択した作業領域の直下にある `/work/AGENTS.md` だけを規則の入口として直接読むよう指示する。参照先はその規則の解釈に使うが、`AGENTS.override.md`、入れ子の `AGENTS.md`、`CLAUDE.md`、プロジェクト設定やフックは別の規則の入口として読み込まない。ルートの規則がない場合も別ファイルへ切り替えない。既存の読取り・書込み・送信許可を広げず、読めなかった文書は結果の要約で報告するよう求める。Claudeのプロジェクト設定・フックを自動で読み込まない設定は維持する。

## 共通定義と実行Admissionの分離 — 2026-10-27

公開受付は、対象のObjectiveと作業領域を指定して調停を始める。計画やTask別の実行入力の一括送信は受け付けない。調停は保存済みの所属と依存関係から進め、各試行はそのTaskの定義を使用する。空のObjectiveを定義として保持できることと、実行可能なTaskがあることは区別する。詳細は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)を参照する。

定義・受付・引渡しを分け、引渡しでは元のTask・試行・割当Workspaceと現在の認可を確認する。開始・再試行・結果から計画や文書を自動更新しない。選定を使う段階では役割を区別し、回復時は元の確定済み試行を別の実行に置き換えない。

Taskの内部Stageも既存要求受付の成功型を直接使用し、受付済み組から担当役割の完全選定を取り出して試行番号とともに同期prepareへ渡す。未知の依存結果と現在Operation・Provider適合は必要な境界で確認する。選定Grantの発行・更新・消費、借戻しHashやMapを持たず、技術投影は同じ完全値からExecutorへ渡す五項目だけを構築する。保存元情報を下位へ渡さない。

選定値は受付で独立捕捉した不変の元計画に保持し、事前確認のCallback後に生要求を読み直さない。別Operation・Provider・役割・試行・Packetの不一致は開始前に拒否する。人工的な選定ID・時計・Map登録を使わず、実Home wx排他、Executorの一回開始・取消、Recoveryと耐久記録を各Ownerで確認する。

各Stageは受付済み選定を再解析せず、役割別に同じ不変値を選ぶ。外部preflight・準備・Packetから返る値の完全照合は維持する。状態表示の進行・品質・優先次操作は、公開投影の生成と外部投影受付で同じ計算を使い、未知入力の構造・件数・到達可能性・相関は各受付で検査する。

[分割保存の契約](../execution-model/03_Repository_Storage.md#分割保存)を定義・判断・受付の正本とする。定義の保存は受付ではなく、受付も起動ではない。Coordinatorは実行の引渡しと終了・回収の観測を担い、Task定義の編集で試行や回収結果を書き換えない。

<a id="task-acceptance-execution-boundary"></a>

## Taskの受付と実行開始

受付は、同じTask IDと試行IDの組を、その作業領域の待機行列へ[分割保存](../execution-model/03_Repository_Storage.md#分割保存)で登録したことを示す。受付は実行枠の取得、外部処理の発行、完了を保証しない。HTTPとMCPでは、受付後の引渡しをServerが担う。引渡しができなくても、確定した受付を取り消さない。通信の切断と試行の明示取消の区別、HTTPとMCPの応答は[Serverの公開契約](../workbench-server/01_Architecture.md)に従う。

応答を受け取れなければ自動で開始を再送せず、Task・試行の状態を照会する。元の試行や資源の状態を確認できなければ、未発行・回収済みとはみなさない。現行の試験義務は[受付と引渡しの検証](../../../07_Quality/Definitions/QA-000003/quality_definition.md#task受付と引渡しの検証)に置く。

## 公開操作とObjectiveの再設計方針 — 2026-10-24

当時の内部配置と検証結果は[再設計計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md)に記録する。当時の回帰結果は、現行の入口・保存・実環境が成立した証拠に使わない。

現在のObjectiveの受付・進行は分割保存へ接続する。再試行は、失敗・取消・中断が確定した末尾の同じTaskを対象とし、新しい試行を登録する。旧再試行・部分再計画の保存経路と未接続の分類器は撤去し、自動再計画や暗黙の定義変更は行わない。

旧受付Fileの全体改名ではなく、実行判断・共有型・Task入力変換を実Ownerへ分配する。`execute.ts`から具体依存組立てへの値逆依存を作らない。型専用の`types.ts`は新しいRuntime初期化や副作用を持たない。

判断は公開入口から分割保存へ接続する。旧単一保存の判断を呼び出す経路は設けず、状態の照会は読み取りとして区別する。

正式APIは[正式API・CLIの責務境界](01_Architecture.md#formal-api-cli)に従う。src/api.tsを正式操作の境界とし、Rootは同じAPIの明示公開だけを持つ。内部Factory・Writer・遷移はRootから除き、Ownerの直接試験と公開操作の結合試験を分ける。

## 保存統合B案の採用 — 2026-10-22

現行のTask・Objective・試行は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)を使う。試行の終端と技術回収を区別し、観測が不明になった場合は元の試行・起動世代・回復参照を保全する。旧単一保存からの自動移行は行わない。

## 統合後の名称 — 2026-10-22

現行Packageと公開TypeScript APIはCoordinatorへ統一する。Task／Objectiveの進行とExecutionの単発実行は同Package内の責務であり、独立Orchestrator Packageは残さない。保存の短期排他は、作業領域の実行枠やHostの起動世代、Provider Homeの排他と区別する。排他の単位・順序は実行モデルの保存設計を正本とする。旧公開名の互換aliasは提供しない。

<a id="consolidated-source-target"></a>

## Coordinatorの実装担当

`40_Develop/coordinator` がTaskの試行、Objectiveの調停と技術回復をつなぐ。公開操作は `src/api.ts`、外部への公開集合は `src/index.ts` で定義する。内部の値検査、Writer、試験用の補助は公開しない。

| 担当 | 実装と接続 |
|---|---|
| 試行と調停 | `lifecycle/workspace.ts` が元のTask・試行・割当先への引渡し、現在認可と取消、後続の選定、終端をつなぐ。独立レビューと是正は `lifecycle/work-review.ts` と同じ試行に結び付ける。 |
| 選定と外部送信 | `lifecycle/selection.ts` と `lifecycle/external-send-policy.ts` が、元の要求と現在の方針に対応する提供元・用途・送信範囲を下位へ渡す。別の利用者同意ストアや実行許可は作らない。 |
| 技術資源と回復 | `lifecycle/host.ts` と `lifecycle/environment.ts` が観測、資源準備、回収と元の回復参照をつなぐ。Provider Homeの実体と物理排他は[Home観測と排他](01_Architecture.md#74-provider-homeの観測と排他)に従う。 |
| 読取りと結果 | `lifecycle/query.ts` が、現在認可された対象の技術回復情報や活動の取得を扱う。Taskの現在状態は実行モデル、活動履歴は実行知が正本であり、履歴を実行や回復の条件にしない。 |
| 作業領域の登録とGit | CRDD Serverが認可と登録操作を接続し、Version ControlがGitの実体を扱う。Coordinatorは確認済みの実行先だけを使い、Hostのパスや内部権限を通信側へ公開しない。 |

<a id="c-integration-three-connections"></a>
<a id="c-integration-entry-boundary"></a>

統合時の起動・保存・同意の旧配置と当時の検証は[統合計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#28-c統合の三接続対応と切替条件)に残す。現行の入口は[正式API・CLI](01_Architecture.md#formal-api-cli)、試行・回収の対応は[詳細設計](04_Task_Detailed_Design.md#workspace接続の実装順序と移管先)を参照する。

成果物種別: Architecture詳細設計
詳細設計領域: coordinator
状態: Candidate

## リポジトリのDocker回復

公開の回復照会・回復処置は、検証済みのリポジトリと保存済みの回復IDを指定する。旧AppDataや旧Snapshotから別の相関IDを探索しない。照会では、記録がない場合と、記録を観測できない場合を区別する。どちらも元Taskの成功・Provider未発行・資源不存在の証明にはしない。

Docker回復は同じ取消Signalを下位へ渡し、元の回復IDで資源・Hostの回収と排他の解放を確認する。技術回復の確定とTask試行の終端は別の結果であり、Hostだけを片付けても試行を完了させない。履歴は回復や試行を確定する条件にしない。

Task試行の中断は元の試行・実行枠と停止したプロセスを照合し、必要な回収を確認してから分割保存へ記録する。差や観測不能があれば、新しい試行を起動したり不明を終端にしたりせず、元の記録を保全する。

旧単一保存での履歴確認や一括更新は、[切替時の旧仕様](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md#legacy-snapshot-storage)に記録する。

2026-10-14の人間判断により、通常実行は[Coordinatorの実行・追跡・配布の三分離](../coordinator/01_Architecture.md#9-通常実行追跡正式配布の分離)へ接続する。CRDD署名済みRuntimeを一回起動するCapabilityの発行・消費・失効は不要とし、現在の要求認可、Repository／用途、元Task／Attemptと取消・結果・回復の相関を保持する。Commit／Hashを新しい実行Capabilityにしない。旧公開組立てのissuer／revokerと署名専用Port／Adapterは撤去済みであり、以下に残る署名閉包・署名実境界の旧記述は現在の通常実行Gateへ使用しない。未署名固定入口・必要Artifact・現在許可と必要な実Provider境界の本番接続・検証は、現在の未完了条件として維持する。

統合前候補ではOrchestratorの意味・公開操作を同名領域へ移す計画だった。現在の物理的な詳細設計領域は`coordinator`へ統一している。既存Semantic Keyと保存契約のIdentityは、物理配置とは分けて保持する。旧版のCoveredや保存切替の検証結果を、新配置の実装接続・実境界の成立証明には用いない。

分割保存の実行と独立レビューの引渡しは`lifecycle/workspace.ts`、技術回復は`lifecycle/environment.ts`が担当する。履歴は実行制御や判断の正本にせず、技術操作の記録とTask試行の結果を別の責務として保持する。共通実行・通知・回復と全利用側の切替は、この担当の整理だけで完了とはしない。

現行のTask・Objectiveと判断の配置は[実行モデルの保存設計](../execution-model/03_Repository_Storage.md#分割保存)に従う。CoordinatorのHost起動と技術回復は、現行の技術記録を対象にする。既存リポジトリの切替と片付けは[運用手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)で扱う。

現行の判断は、CRDD Serverの共通アダプターから`src/api.ts`の`executeRepositoryWorkDecision`に認可済みの対象と主体を渡し、実行モデルの分割保存へ接続する。閲覧、要求、回答、適用、閉鎖をRESTとMCPで揃える。作業領域のGit操作と判断の保存は別の責務であり、判断をGitの状態変更と結び付けない。

## 基本設計との関係

Package Rootの`src/index.ts`は、`src/api.ts`にある正式操作を明示公開する。旧SnapshotのObjective受付・判断・受入・状態照会は再公開せず、REST・MCPは現行の分割保存の操作を利用する。廃止済みの`./application`サブパスや業務中継ファイルは復活させない。内部の構築関数、保存処理、診断の補助関数は公開しない。公開のみの切替は、旧保存や試験を含む全移管の完了ではない。

現在のTaskと試行は実行モデルの分割保存を照会する。受付・引渡し・取消では対象のTaskと試行を照合し、実行枠は作業領域ごとに扱う。旧キューの更新と解放確定は廃止した。現行では終端の保存と実行枠の解放を区別し、解放が未確認なら元の試行を保全して停止する。回復記録を確定できたときは同じ参照を返し、回復記録の保存も未確認なら参照を返さず元の短期ロックを残す。

操作開始・読取り・途中保存・資源未発行の記録は、同じ操作の識別値とRepositoryの遅延観測を共有する。観測はEMの既存の確認時点に行い、結果を保存呼出し間で使い回さない。回復処理は操作の読取り、途中保存、資源未発行の記録をEMの用途固定操作へ直接渡し、読取りを全体状態の取得に広げない。Host固有の記録権限、終端保存用のRepository観測、履歴保持設定の再確認、清掃の確認はこの観測へ置き換えない。

活動履歴の保持設定は実行知の履歴処理で使う。Host記録の保存・回復には履歴の書込みや保持設定を要求しない。

分割保存のDocker技術回復はHost、Provider Homeの順に排他を取る。途中で取れなければ、取得済みの分だけを逆順で解放する。両方の取得後に元の回復記録を読み直せなかった場合は、記録の更新や資源の回収を始めない。Homeの解放が不明でもHostの解放を試み、不明な分は元の回復参照とロック世代を保全する。技術回復だけを根拠に実行枠や試行を終了させない。

分割試行のDocker資源通知は、発行前・作成受領・再観測のいずれも、外側の値を評価せずに取得してから保存へ渡す。資源の中身は実行モデルが検査する。不正な値は元の記録を変更せずに拒否し、同じ操作の後続の正しい通知を妨げない。

再起動の結果が未確定な場合は、Provider Homeの排他が解放済みでも、元のHostと試行を回収済み・終了済みにはしない。元の再起動結果が確定してから同じ参照で技術回復を続け、試行の終了とは別に扱う。

Task・試行・作業領域の相関は分割保存と`lifecycle/workspace.ts`の引渡しが所有する。上位Adapterは現在の認可と対象を渡し、下位の実行権限を生成・保存しない。旧署名資格や旧計画の改訂を現行の起動入力にしない。

人間判断は、要求時の認証済み主体を回答先へ固定し、回答や適用時も現在の認可を別に確認する。継続判断は停止中のTask試行、成果受入は終了したObjectiveの調停と根拠の試行に結び付ける。判断用Bearerは発行せず、保存済みの回答を起動の認可には使わない。判断ごとの保存・再入場は[実行モデルの分割保存契約](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。旧SnapshotのBlocker・Queue・改訂を現行の要求項目として扱わない。

REST・MCP・単発TaskのCLIは同じ分割試行に接続する。Coordinatorは開始時の試行を完了待機中に置き換えず、下位の完了と実資源の回収を、取消応答とは別に照合する。試行の結果を確定できない場合は元の回復参照を保全し、結果を開示できる場合だけ返す。

公開作業領域の入力・認可・Gitへの接続はCRDD Serverの `service/workspace.ts` が担う。作業領域の作成・更新・削除は実行モデルの `work/storage.ts` が[分割保存](../execution-model/03_Repository_Storage.md#分割保存)へ確定する。現行の作業領域操作は旧単一保存へ書き込まない。試行の終端と技術記録の整理は別であり、利用側別の受領集合や受領待ちの区画は持たない。保存側は短期ロック内で対象と現在の版を照合し、書込み・読戻し・解放を確認する。値の検査だけでは処置の成功としない。旧形式の移行は製品が実行しない。

作業領域の実行側は、元の試行と回復参照を技術処理へ渡す。資源の観測・回収は既存のExecutorとDocker隔離、回収後の試行確定は実行モデルの分割保存へ接続する。回収と終端を利用側の受領待ちや履歴で判定しない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | ObjectiveをTaskへ変換し、実行、判断待ち、取消、RecoveryのProject-level lifecycleを所有する。 | Covered |
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | Task、Queue、Decision、Recoveryの現在状態を根拠付きProject Stateへ投影し、Objective Acceptance Decision Port／Recordで明示された受入・差戻し・判断待ちだけを記録する。 | Covered |
| [ARCH-000007](../../Definitions/ARCH-000007/architecture_definition.md) | Execution IntelligenceのReader Portを呼び、読取り専用の実行事実・評価候補を返す。 | Partial |
| [ARCH-000012](../../Definitions/ARCH-000012/architecture_definition.md) | Transport非依存のPublic Application Contractを所有し、MCP等へ同じ意味を提供する。 | Covered |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 純粋な遷移判定と、下位公開APIを呼ぶ業務操作の依存方向を分ける。 | [§3](#3-内部層) |
| Interface Model | Required | Coordinator、保存、実行知、人間判断の担当と閉じた操作結果を固定する。 | [§4](#4-port) |
| Data Flow | Required | ObjectiveからTask状態と公開結果までの意味伝播を示す。 | [§7](#7-公開アプリケーション契約) |
| State Model | Required | Task、Decision、Lease、RecoveryとEffect状態を分ける。 | [§6](#6-状態authority資源) |
| Sequence | Required | 要求、状態更新、Execution Port、結果投影の順序を固定する。 | [§7](#7-公開アプリケーション契約) |
| Failure／Recovery | Required | Effect不明、判断待ち、取消競合、回復待ちを保持する。 | [§6](#6-状態authority資源) |
| Deployment | Required | 独立packageと公開入口、既存CLIからの配送先を示す。 | [§2](#2-package境界) |
| Observability | Required | 公開入口から状態、理由、Recovery Identityを観測できるようにする。 | [§10](#10-完成境界) |
| Security Boundary | Required | CoreがHost AuthorityやProvider Credentialを生成しない。 | [§6](#6-状態authority資源) |
| Implementation Structure | Required | Port具象、状態依存、Task構成、資源Ownerおよび外部実行境界を固定する。 | [§11](#11-implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | Project、Queue、Task、DecisionのLock順序とownerGenerationを固定する。 | [正本節](#6-状態authority資源) |
| Timing | PASS | 観測時点、lease期限、取消待機、再接続を分ける。 | [正本節](#6-状態authority資源) |
| Resource Lifecycle | PASS | Task、Attempt、Lease、Queue、Decision、Recovery義務のOwnerを定義する。 | [正本節](#6-状態authority資源) |
| External Boundary | PASS | 実行、保存、実行知を各担当の公開APIから利用し、結果と観測不能を区別する。 | [正本節](#4-port) |
| Failure／Recovery | PASS | Effectなし／済み／不明、判断待ち、取消競合、回復待ちを分ける。 | [正本節](#6-状態authority資源) |
| State／Consistency | PASS | Task、Decision、Lease、Recovery、Objective Acceptance DecisionとEffect状態を分ける。 | [§6](#6-状態authority資源) |
| Observability | PASS | 公開入口から状態、理由、Recovery Identityを観測できるようにする。 | [§10](#10-完成境界) |
| Security／Trust | PASS | CoreがHost AuthorityやProvider Credentialを生成しない。 | [§6](#6-状態authority資源) |

結果語彙は次の意味に限定する。

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `orchestrator.task-lifecycle` | State Transition／Failure-Recovery | ObjectiveとTask identity | 許可された状態遷移 | 競合、親喪失、取消、Effect不明 | UT／IT | UT: Direct Boundary<br>IT: Adjacent 1 Block | state、owner、recovery ID | lease／resource 0または義務 | なし |
| `orchestrator.candidate-adoption` | Interface／State Transition／Failure-Recovery | Workspace・取込元コミット・現在の取込先・明示認可 | 通常のGitマージはServer／Version Controlが行い、Coordinatorの品質受入はTaskの結果と判断の根拠に基づき、確定マージ記録を要求しない。Task完了・マージ・品質受入は別の結果とする | 対象違い、無認可、Git競合、結果の保存不明 | IT | Related 2 Blocks | Workspace ID、取込元・確定コミット、現在認可、Git結果、保存結果 | 競合はGitに残す。結果不明はGitから再観測し、Task完了だけでCommit・マージ・Pushしない | 認可から実Gitの結果までの結合で確認する。旧候補の単体試験は使わない。実Provider編集E2E②は未完了・保持中 |
| `orchestrator.acceptance-decision` | Interface／State Transition | 対象Objective、終了した調停の根拠、Project運営者の判断 | 回答と適用を分け、適用時に受入条件・試行・根拠を再確認する。受入には全Taskの完了が必要 | 読取りからの書込みAuthority、Task・Provider起動、Git・ロードマップ更新、完了からの受入推定 | UT／IT | Direct Boundary | 対象、判断、根拠、適用結果 | 同じ回答の照会と再送で別の判断や試行を生成しない | 分割保存の判断記録 |
| `orchestrator.public-application` | Interface／Data Flow | 公開DTOとPort | Transport間で同じ意味 | Schemaずれ、内部Path依存 | UT／IT | Adjacent 1 Block | exact result contract | 内部Effectは所有Portだけ | なし |

## 現行実装との照合

現行Sourceと既存試験は本詳細設計の正式入力ではない。本設計候補を固定した後、成立済み能力を失わないよう`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類する。

担当責任者: Qual-Lab
最終更新日: 2026-10-07

Related:
- [責務再編の計画](../../../99_Roadmap/Changes/CHG-000082/Evidence/261007_develop-responsibility-mapping.md)
- [Runtime責務分離](../../../99_Roadmap/Changes/CHG-000063/change.md)
- [MCP Transport](../mcp-server/01_Architecture.md)
- [実行知](../execution-intelligence/01_Architecture.md)
- [Project状態参照とローカルMCP HTTP](../../../99_Roadmap/Changes/CHG-000064/change.md)

## 1. 目的と責務

Coordinatorは、人間が許可したObjectiveの受付・Task実行・判断・統合・受入・回復を調停し、MCP／WorkbenchへTransport非依存の完成操作を提供する。状態・遷移・保存はExecution Model、設定はConfiguration Model、Provider差はAI Adapter、単一試行はExecutor、Docker技術操作はDI、共通の実行観測記録はEIが所有する。独立したOrchestrator Packageや退役PAを経由しない。

純粋な状態・遷移判定はI/Oから独立させる。上位ConsumerはCoordinatorの完成操作へ要求と必要な観測通知を渡す。下位が上位型をimportする逆依存、Port注入Framework、汎用Event Busは追加しない。

Taskの試行・作業領域の待機行列・判断・未解決の回復は、対象のIDで結び付ける。配置は[分割保存の設計](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。変更は選んだ作業ツリーに残り、Gitのコミット・マージはTaskの実行やObjectiveの成果受入とは別の操作である。固定候補の採否・受領・既読の記録は作らない。旧形式の整理はフロントAIの切替手順で扱い、製品は旧記録を読み替えない。

Objectiveの成果受入は、Project運営者の明示判断だけを受け付ける。読取り投影やTaskの完了から権限を生成せず、判断記録は新しいTaskの作成、Provider起動、Git変更、ロードマップ更新を行わない。

## 2. Package境界

```text
40_Develop/coordinator/
├ package.json
├ src/
│  ├ index.ts
│  ├ api.ts
│  ├ cli/
│  ├ configuration/
│  ├ decision/
│  ├ execution/
│  ├ input/
│  ├ objective/
│  ├ selection/
│  ├ state/
│  ├ task/
│  └ workspace/
└ tests/
   ├ unit/
   ├ integration/
   ├ system/
   ├ fixtures/
   └ support/
```

`src/index.ts`は業務操作、要求・結果検査、必要な公開型だけをexportする。内部配置は責務別とし、`src`配下は2階層まで、`internal`、`application`、`core`、`ports`等の汎用置場は作らない。型だけのファイルは`types.ts`とする。利用側は内部Pathを参照しない。単独常駐Serverや不要なLauncherは追加しない。

公開契約はCoordinatorと同じLifecycleを持つ間は本packageが所有する。Transport、Telemetry、Providerまたは管理用の便利な型を追加しない。複数Runtimeから独立版として利用する必要性が実証された場合だけ、別package化を再評価する。

## 3. 内部層

### 内部ブロック図

矢印は依存・呼出しを示す。業務操作は下位の公開APIを直接呼ぶ。状態判定自身はI/Oを呼ばず、下位はCoordinatorへ依存しない。

```text
CLI / MCP Server / Workbench Server
                   ↓ 公開入口
              Coordinator
              ├─ Objective・Task・Queue
              ├─ State・Decision・Candidate
              ├→ 純粋な遷移・相関判定
              ├→ Executor／AI Adapter／DI：単一試行と技術操作
              ├→ Execution Model：状態・遷移・保存
              ├→ Configuration Model：設定
              ├→ Document Model：文書の完成受付
              ├→ 共通Lock：物理排他
              ├→ Version Control：Revision・採用
              └→ Execution Intelligence：Execution／Groupの観測記録
```

各責務Folder内で純粋な判定とI/Oを発行する操作をファイル単位で分ける。図は処理順序や全importの列挙ではない。全Fileの移管は棚卸し表、正確な許可方向は§5に従う。

| 層 | 所有するもの | 所有しないもの |
|---|---|---|
| 公開契約 | Objective／Decision要求、Project結果、読み取り専用投影、closed schema | MCP envelope、CLI option、Provider result、OS Path |
| 業務操作 | Objective受付、Task Graph、実行順、再計画、判断移送、統合、受入、Recoveryの調停 | Provider差、Docker資源制御、下位の内部実装 |
| 純粋な判定 | 状態機械、不変条件、Identity相関、選択・遷移・投影 | I/O、時刻取得、乱数取得、外部待機 |
| 状態保存 | Project StateのSchema・改訂・Queue・判断・未解決参照、保存確定の順序 | 共通Filesystem原語、Coordinatorの実行状態 |
| 下位公開API | 各Ownerが定める必要能力と閉じた結果型 | Coordinatorへの逆依存、fallback、暗黙Authority |

純粋な判定はI/Oを発行しない。業務操作は下位の閉じた結果だけを解釈し、例外、欠落、時刻超過またはProcess終了から成功を推定しない。

## 4. Port

このアンカーは旧文書の参照解決用に保持する。新設計の実体は次の公開操作境界であり、Port Frameworkの実装を要求しない。旧型名の保持と依存方向の保持は別である。

| Port | 必要能力 | 主な実装所有者 |
|---|---|---|
| Execution Port | narrowed Task Authorityで一つのTask Attemptを実行し、exact Identity付き結果を返す | Coordinator公開実行API |
| Task相関と現在許可の確認 | 耐久的な開始準備の後、取消・現在のTask／用途の許可を確認してExecutionへ渡す。別の署名資格を発行せず、署名成功・Commit／Hash一致だけから許可を作らない | Coordinator内のTask Dispatch／単一実行Owner |
| State Port | expected generation付きProject State／Queueの読取り・更新 | Coordinatorの保存接続、EMの状態・履歴保存 |
| Objective Acceptance Decision Port | 対象Identity、根拠Revision、Project運営者の明示Authorityを検証し、受入・差戻し・判断待ちだけを一度記録する。読取りProjection、Task作成およびProvider Effectとは分離する | Coordinatorの判断操作・EMへの保存接続 |
| Leaseの取得・終結 | Project Operation、State、Adoptionの取得・settlementを観測する | CoordinatorのHost処理、共通Lock、EM |
| Workspace操作 | 作業領域を解決し、通常コミットは明示マージへ渡す。不要Refの回収は記録済みの実体と期待OIDを確認する | 管理と判断はCoordinatorのworkspace Owner、Git操作はVC。単一実行Ownerは解決済み実行対象だけを受け取る |
| Decision Port | 一回限りCapabilityの発行、prepare、finalize、失効およびRecovery | Coordinatorの判断の意味、EM保存と既存OwnerのNode.js実体検査 |
| 実行環境の観測 | Repository Root、principal、owner、Process、cleanup、Recoveryの必要観測 | VC、Coordinatorの用途別処理、Executor／DI |
| Execution Intelligence Query Port | 許可された実行記録を読取り、observed／not_observed／unknown、時間的出所、事実と非Authority評価候補を分けて返す | 実行知Reader Adapter |
| 相関ID・内容Hash | 既存のprefix・入力順・区切り・桁数で純粋に生成する。未使用のClock操作は持たない | `lifecycle/validation.ts`のIdentity領域 |
| Process安全状態 | 現在のProcess世代、cleanup不明時の再利用禁止、exact Recovery Identityの生成と照合を一つのModuleで所有する | `lifecycle/host.ts`の実関数 |
| Task回復の接続 | Owner喪失時は元Rootを再観測し、保存済みの回復IDを使って具体回復Ownerへ直接要求し、同じTask・Attempt・Operation・回復参照を確認する。 | Objectiveの実行調停と既存回復Owner。現行の活動診断とは別 |

下位APIは要求、受理、Effect、完了、観測および耐久的確定を区別した結果を返す。未知fieldまたは不明状態を成功・不存在・空集合へ畳まない。必要な実時刻は各Ownerが既存Node.js APIを使い、相関ID・内容Hashは同じ純粋関数へ直接接続する。Clock／ProcessのPort・Factory又は時刻だけのためのHost抽象Frameworkは設けない。

Workspace IDと通常コミットを、取込先の現在のブランチおよびGitのマージ結果に結び付ける。Coordinatorの品質受入はマージとは別に行う。候補専用のコミット固定・採否は行わない。保存済みの結果契約Identityは改名せず維持する。

## 5. 許可する依存

```text
利用側 → Coordinator公開入口 → 責務別業務操作
                             ├→ 純粋な状態・入力判定
                             └→ 下位Ownerの公開API
Coordinator ─×→ MCP／Workbench等の上位Consumer
```

- 純粋な状態・要求・結果判定はNode I/O、Coordinator、MCP、Provider、Platformまたは実行知へ依存しない。
- 業務操作はExecutor、AI Adapter、3モデル、共通Lock、Version Control、Execution Intelligenceの公開APIへ直接依存できる。用途とAuthorityを限定し、他Ownerの内部Pathへ依存しない。
- Coordinatorは上位Transportをimport・構成・再exportせず、単体利用を維持する。
- MCP Server、Workbench Server、CLI配送はCoordinatorの公開入口を利用し、業務操作を重複実装しない。
- 業務操作の公開型と単一実行の通知ハンドラー型は、それぞれCoordinator内の責務Ownerが所有する。上位型を下位へ移すだけの逆依存解消は行わない。

この規則は直接importだけでなく推移的依存へ適用する。静的検査はpackage dependency graphを入口から走査し、filenameの文字列一致だけで判定しない。

<a id="detailed-design-contract"></a>

## 6. 状態、Authority、資源

Task、Objective、QueueおよびDecisionの状態と遷移は本書が上位の意味を、[詳細設計](04_Task_Detailed_Design.md)が不変条件、排他、権限、副作用と失敗時の処置を所有する。実装と試験は[詳細設計の接続表](04_Task_Detailed_Design.md#12-実装検証への接続)と[品質定義](../../../07_Quality/Definitions/QA-000003/quality_definition.md)から追跡し、設計の写しを別のJSONに持たない。保存配置の変更だけで、成功条件、対象の同一性または回復義務を簡略化しない。

Coordinatorは入力や観測だけから実行権限を生成しない。入口で認可したリポジトリと作業領域、対象Taskと試行を結び付け、Objective配下では所属と同じ調停であることも確認する。引渡し後に現在の認可と取消を再確認し、Taskの定義と許可された作業範囲でのみ下位を呼ぶ。通信メタデータ、提供元の出力、保存済み状態や実行知のイベントは、新しい実行権限にならない。

統合結果の基本形は従来のcleanupと手動回復の相関を維持する。外部境界のEffect情報を持つ拡張形では、Effect不明とcleanup未確認を別軸で扱う。Effect不明なら手動回復を必要とし再試行を許可せず、Recovery参照はEffect不明またはcleanup未確認のときだけ許可する。Transportはこの相関を再定義せず、基本形または拡張形をCanonical Inspectorで検査してそのまま搬送する。

業務操作は長時間待機中に短期保存ロックを保持しない。引渡しや段階の切替では、元のTask・試行・操作、起動世代と作業領域の実行枠を、現在の認可・取消とともに照合する。回収や副作用が不明な場合は対象を別の実行へ付け替えず、元の回復義務を保持する。回復結果の保存と通常実行の受付は別操作であり、回復APIから新しい提供元への依頼を発行しない。

### ブロック状態遷移

次表はパッケージをまたぐ処理の流れを示す。成立条件の詳細は[詳細設計](04_Task_Detailed_Design.md)に従い、個別状態の第二正本にはしない。

| ブロック状態 | 契機／事前条件 | Portとの結合 | 次状態 | 終了後条件 |
|---|---|---|---|---|
| Objective受付 | 対象Objectiveと作業領域への現在認可、依存・所属・調停の照合 | 実行モデルの受付と作業領域の待機行列 | 最初の試行を受付／拒否 | 不正入力では実行を発行しない |
| Task準備 | 同じ試行の受付と作業領域の実行枠 | 引渡し保存、現在認可、実行基盤 | 実行中／停止 | 起動前に世代・取消を確認する |
| 実行中 | 段階の結果または取消 | 実行・独立レビュー・回収の観測 | 次の段階／終端／判断待ち／技術回復 | 回収不明を通常の失敗に置き換えない |
| 判断待ち | 同じTaskの停止試行への継続判断 | 判断記録と調停の論理的な所有 | 同じ試行の再開・終端／処置不明 | 待機中に短期保存ロックを保持しない。回答の保存だけでは処置しない |
| Recovery | exact義務とfresh owner観測 | Task Recovery／Platform Observation | 再入場／手動処置 | Identityを置換せず、旧世代を再利用しない |
| 状態投影 | 読取り専用要求 | read-only State | observed／absent／unknown | Effect 0、unknownをabsentへ畳まない |
| Objectiveの成果受入 | 終了した調停、対象Taskの根拠と現在の受入条件、Project運営者の明示判断 | Acceptance Decision | 回答と適用を分け、対象Objectiveにだけ記録 | 受入には全Taskの試行完了が必要。Taskの継続判断、Gitマージ、ロードマップ更新は行わない |

<a id="platform-boundary"></a>

### Platform境界

Coordinatorの純粋判定はOS固有のPath、principal、Filesystem保護、Lock、Process、Console、ContainerまたはRecovery機構を所有しない。業務操作は必要な下位公開APIと用途固定の観測を直接呼ぶ。操作表・汎用Adapter選択を介さず、各Ownerが観測不能と未対応を拒否する。検査母集団はFolder名ではなく次のFile責務で固定する。`src/`相対Pathを示し、波括弧は同じFolder内のFile列挙である。

| 主責務 | File集合 | 境界 |
|---|---|---|
| 純粋判定・値契約 | `lifecycle/validation.ts`、`lifecycle/types.ts`、`lifecycle/work-review.ts` | 入力、観測値、レビューの検査。保存・技術実行・権限発行を所有しない。 |
| 業務操作 | `lifecycle/query.ts`、`lifecycle/external-send-policy.ts` | 照会と外部送信方針の照合。保存と通信制限は専門の所有者へ委譲する。 |
| 接続・組立て | `lifecycle/workspace.ts`、`lifecycle/selection.ts` | 分割試行の受付・引渡し・調停・段階処理と、選定・計画の組立て。 |
| 環境・Host技術接続 | `lifecycle/authentication.ts`、`lifecycle/environment.ts`、`lifecycle/host.ts`、`lifecycle/execution-process.ts` | 認証、実行プロセス、技術記録、回収・回復の接続と実観測。 |
| CLI | `cli/command.ts`、`cli/task.ts` | 引数・入力・取消・結果の搬送と、通常の単発Taskへの接続。 |
| 公開入口 | `index.ts`、`api.ts` | 宣言済みの操作と値契約を公開する。内部の補助処理を公開しない。 |

設定の型と検査は設定モデルの `ai-selection/types.ts`・`ai-selection/validation.ts`、固定済み実行選定の型と検査は実行モデルの `selection.ts` が所有する。保存値の検査を、新規選定・認証・実行許可と混同しない。

分割試行のHost作成を確認する試験では、専用領域の一部が作られた地点で失敗させる。回収が確定した場合は未開始の失敗とし、回収が不明な場合は元の実体・回復参照・実行枠を保全する。両方でマウント準備が拒否され、Docker開始の記録がないことを確認する。

現行Source全数を重複なく照合し、新File・欠測・純粋集合の空集合を拒否する。宣言全体の型専用import／exportは実行時閉包へ数えない。通常宣言のinline type要素は型辺へ分けるが、値要素がなくても型除去後に空import／exportが残るため実行時ロード辺を維持する。型の所有境界は純粋集合内、または他Packageの実在する公開`src/index.ts`に限定し、自Packageの公開entry・業務操作・保存・Adapterへの型依存も純粋集合へ混入させない。Node組込みは型専用でも上表のexact module／symbolだけを許可する。結果契約の固定値と回復開始段階は`lifecycle/types.ts`で宣言し、技術Moduleへの型専用例外は設けない。現行CoordinatorはObjectiveの開始を履歴のGroupへ接続しない。型所有Fileからの値importは拒否し、実行時閉包を拡張しない。`lifecycle/types.ts`の結果配送型は上位のTask調停が受領する三状態と結果参照・終了観測の最小構造を所有し、Coordinator実装の戻り型から逆算しない。Adapterはcastで押し込まず構造適合を型検査する。

`lifecycle/types.ts`は選定を呼び出さず、計画と実行で共有する型契約を参照する。`lifecycle/selection.ts`への値・型参照はともに拒否する。

分割保存の構造と版の検証は実行モデルが所有する。Coordinatorの入口で受ける識別値・結果の検査では、保存を行わない。Hostのパス・実体と起動元の生存は用途ごとのNode.js処理が観測し、物理排他は共通Lockで扱う。Docker実行環境は`lifecycle/environment.ts`からDocker隔離へ明示して渡す。Windowsでの限定確認をLinux／macOS対応の成立へ一般化しない。

| 境界 | Coreが要求する保証 | 技術Ownerの責務 |
|---|---|---|
| Principal／Provider Home | 選択ユーザー、固定Home Identity、所有・書込み主体、non-link | 対象OSのidentityと保護を実観測する |
| Filesystem／Repository | Root、Revision、Path、Identity、原子的更新、隔離 | 境界付きPath解決とreadbackを行う |
| Lock／Lease | OS排他、owner generation、生存観測 | 時刻やfile存在だけで奪取しない |
| Process／取消 | argv、環境、Process tree、終了、owner loss | 要求発行と終了観測を区別する |
| Container Host | 固定image、Network、mount、Process、cleanup | Host接続と終了後不存在を観測する |
| Runtime Root／Recovery | OS管理Root、権限、資源Identity、回復後不存在 | exact Recovery Identityの再入場とsettle後を保証する |

必要な実行環境が成立しない場合は別OSの処理へ切り替えず、その技術操作の発行前に拒否する。すでに取得した資源と観測不能な終了は既存の回復契約で扱う。OS差の吸収は必要な技術Ownerに閉じ、宣言だけで複数OS対応を主張しない。

## 7. 公開アプリケーション契約

対応するHTTPとMCPの入口は、通信と認証の境界を除き、[同じ業務操作](../workbench-server/01_Architecture.md)を使う。単発TaskのCLIも、同じ分割保存と試行の引渡しへ接続する。Objectiveの開始は指定した作業領域で調停を開始し、個別の試行はTask IDと試行IDで取得・取消する。旧Project Stateや独立した実行要求IDによる照会は提供しない。

受付、実行の開始、技術資源の回収、試行の終端は区別する。認可された通常の照会では保存済みの対象だけを取得し、書込み・再実行・回復処置を起動しない。不在を未実行・成功とみなさず、確定記録が読めない場合は不在にも成功にも扱わない。公開入力や通信の識別子は業務操作の認可を代替しない。

### 7.1. 公開操作と現在のSymbolの移管

現在の公開入口はCoordinatorの`src/index.ts`であり、次の表は用途別実装との対応を示す。Package改名だけを理由に操作を再命名しない。

| 操作／現在Symbol | 入力と結果 | 主な利用側 | Authority／Effect |
|---|---|---|---|
| Objectiveの調停 | リポジトリ・Objective・作業領域のID → 受付・進行状況 | Workbench、REST、MCP | 分割保存を使い、Task完了とObjectiveの成果受入を区別する。単一スナップショットの調停は現行の利用者入口に接続しない。 |
| `startWorkspaceWorkAttempt` | 作業領域ID・Task ID・試行ID → 同じ試行の結果または回復参照 | CLIの `run task`、Workbench Server | 分割保存から試行を引き渡し、現在の認可を確認して開始する。受付の確定と実行の結果を区別する。 |
| 登録済み作業領域の操作 | リポジトリと作業領域のID、操作ごとの入力 → 変更一覧・差分またはGit操作結果 | Workbench、許可済みMCP操作 | 分割保存と[作業領域の操作契約](05_Workspace.md)に従う。通常コミットとマージは別操作。 |
| `executeRepositoryWorkDecision` | 現在の認可と判断の一覧／照会／要求／回答／適用／終了 → 分割保存の判断結果 | Workbench Server（REST／MCP） | 成果の受入とTaskの継続判断を種別で区別する。回答と適用は別の操作とし、適用時は保存済みの対象・根拠を照合する。旧単一Snapshotへは戻らない。 |
| 試行とObjectiveの進捗照会 | リポジトリとTask・AttemptまたはObjectiveのID → 保存済みの試行・調停の進捗 | MCP、Workbench Server | 読取りのみ。不存在を未開始・成功へ読み替えない。活動履歴は別に読む。 |

公開入口は上位操作と検査関数を公開し、保存部品やOS補助の内部関数全数をexportしない。開発用依存注入・Fixtureはtestsへ閉じ、本番入口に任意Adapterを差し込むAPIを新設しない。

### 7.2. 通知、取消と保存確定

| 境界 | 必要な順序・観測 | 反証と終了条件 |
|---|---|---|
| Task開始 | Intent・Authority結合保存 → Coordinator呼出し → exact開始通知の検査 → 対応Task状態保存 | Handle返却だけではrunningにしない。状態保存失敗は元の失敗として保持し、実資源の取消・回収を別に観測する。 |
| 登録ハンドラー | Execution所有の通知型をTaskが同じOperation・Attemptへ結合する | 下位は上位の状態型を知らない。ハンドラー完了は耐久保存完了を意味しない。 |
| 遅延・重複 | 現在世代・Operation・通知Identityを再検査し、既処置の通知で二重遷移しない | 旧Attemptの通知で新Attemptを更新しない。不正・観測不能は成功化しない。 |
| 取消 | 要求を記録 → Coordinatorへ通知 → 未使用許可失効・Process停止・資源回収を観測 → 上位状態保存 | cancel要求、Promise解決、Transport切断をcancelledの根拠にしない。保存不明とcleanup不明を別軸に残す。 |
| 親Process喪失 | fresh Owner観測とexact未解決参照で再入場する | PIDや経過時間だけでOwnerを奪取しない。旧Attemptを再実行せず、通常受付は回復確定後に別Identityで行う。 |
| 終了 | 下位の終了観測、Primary Failure、cleanup、上位保存結果を別々に確定する | cleanup失敗で最初の失敗を上書きしない。終了通知だけでQueue・Lease・slotを解放しない。 |

Coordinator内Executionは技術実行、TaskはAttempt進行の事実をExecution Intelligenceへ記録する。同じEventを両側で再発行せず、現在状態・分析履歴・正式Evidenceの目的と保持Ownerを分ける。

上位の`running`は、同じAttemptに結合したProvider接続用実行Processの開始を観測し、その事実を耐久保存した状態とする。下位の開始観測の保証範囲は[Coordinator通知契約](../coordinator/01_Architecture.md#coordinator-task-notification)に従い、AI内部の要求受理を主張しない。登録した上位Operationと下位Runtime Operationを混同せず、初回Executor通知だけで状態を保存する。同じ通知の重複で二重遷移せず、別Identity・旧世代・終端後の通知では現在状態を変更しない。Handle返却後の即時受付確認は実開始通知の代替にしない。正常Fixtureも開始通知を明示し、完了結果だけを上位の実開始根拠にしない。実接続と反証試験は未完了である。

<a id="work-attempt-independent-review"></a>

#### 分割試行の独立レビュー

CLI・REST・MCP、単発Task・Objective配下のTaskは同じ試行処理を使う。試行の初期準備では `resolveRepositoryTaskSelections` が対象リポジトリの設定を一度読み、同じ設定から実行役と独立レビュー役を固定する。別の単発専用の選定入口は持たない。

周回上限には [Repository設定](../configuration-model/01_Architecture.md)の `independentReviewRoundLimit` を使う。試行開始時に読み取り、途中の設定変更で進行中の試行や継続判断の追加幅を変更しない。

| 段階 | 次に進む条件 |
|---|---|
| 編集 | 元の実行役の実行と技術回収が確定しており、取消されていないこと。 |
| 独立レビュー | 選んだ作業領域から機密を除いた読取り専用の投影を作れた場合だけ起動する。開始時のレビューは0周。 |
| 限定是正と再レビュー | 変更要求・指摘あり・除外なしが揃い、上限内なら同じ実行役で是正する。一回の是正許可は直前のレビューに結び付け、再利用しない。資源の回収確認後に投影を作り直して再レビューし、ここまでで1周と数える。 |
| 継続判断 | 上限（既定3周）に達したら試行を一時停止し、対象Taskの既存の継続判断に未解決の指摘を添える。再開は同じ試行に同じ周回数を追加し、終了の選択は `independent_review_not_approved` で失敗を確定する。この待機中の実行枠とObjectiveの所有権は既存の継続判断と同じ扱いにする。 |
| 最終判断 | 承認は `completed`。変更要求でも指摘がない、または投影から除外されたファイルがある場合は、是正せず `independent_review_not_approved` で失敗にする。試行の終端と判定・指摘件数・周回数を一緒に保存する。Objective配下で失敗した場合は後続を起動せず、調停の所有権を維持する。 |

段階間では同じ試行のWorkspace実行枠を保ち、段階ごとのDocker資源とProvider Homeは回収確認後にだけ引き継ぐ。取消は動作中の段階に届け、後続を起動しない。中断では元の回復参照を引き継ぎ、資源の回収確定前に `interrupted` を保存しない。段階の終端記録だけを試行全体の終了根拠にしない。代役を使った[段階接続の試験](../../../40_Develop/coordinator/tests/integration/work-attempt-execution.contract.test.ts)は、同じ試行での限定是正・再レビュー、継続判断の追加周回と終了を確認する。全段階の回復と実Provider・実Dockerの確認結果は[変更記録](../../../99_Roadmap/Changes/CHG-000082/change.md)で区別する。

終端の保存には最後に解放した段階の元参照を使う。古い参照ではHostを回収しない。保存するレビューの判定・指摘件数・周回数は、同じ試行の真正なレビュー終了から導く。同じ完了に結び付いた最後のレビューだけに既存の機密検査を適用し、要約と全指摘が通った場合だけ[試行の本文](../execution-model/03_Repository_Storage.md#分割保存)として渡す。最後の要約だけが機密でも、安全な指摘で継続判断を求められる。本文を通常の実行診断や活動履歴へ流さない。

継続判断をまたぐ再開では、公開の終端要約や人間向けの設問を再実行の入力にしない。既存の判断と同じTask・試行・停止時の起動世代に、検査済みの未解決指摘と周回の続きだけを結び付ける。回答適用後は同じ試行の次の是正へ進み、最初の編集はやり直さない。判断待ちに実行プロセスが残っていない場合は、Serverの再起動だけで待機を失敗や中断に変えない。停止を保存して判断の公開前に中断した場合は、[既存の判断要求](../execution-model/03_Repository_Storage.md#分割保存)で同じ設問の公開だけを補い、再開は回答の適用まで行わない。

単発TaskのCLIは、停止と回収を確認できた場合は継続判断待ちを非終端結果として返して終了する。同じ依頼を再送しても、新しい試行を始めたり判断を適用したりしない。判断の回答・適用はServerの既存操作を使用する。

<a id="activity-read-contract"></a>

### 7.3. 認可済みリポジトリの活動読取り

活動照会は、認可済みリポジトリの実行履歴と出所のみを返す。Task・Objectiveの現在状態は専用の照会を使う。取得による実行・判断・回復・初期化は行わない。

Serverが対象リポジトリと現在の読取り権限を確認し、そのProject ID・リポジトリID・検証済みのRootをCoordinatorへ渡す。Coordinatorは活動観測型、結果検査、履歴の投影と継続位置を所有し、履歴の保存と読取りはExecution Intelligenceが所有する。Root、資格、ロール、管理の紐付けは公開結果に含めない。

| 観測対象 | 規則 | 不成立時の処置 |
|---|---|---|
| 履歴 | 各出所で履歴Readerが観測した範囲（1リポジトリあたり最大10,000件）を結合し、実時刻の降順、同時刻はイベントIDの降順で並べてから全体の `limit` を適用する。 | 履歴が一件でも観測不能、またはイベントIDが重複した場合は `eventState: unknown` とし、部分履歴・継続位置を返さない。 |
| 出所 | `sources` は重複のないリポジトリIDの昇順。各イベントにも出所のリポジトリIDを付ける。 | 応答のProjectや出所が要求と異なれば公開しない。 |
| 継続位置 | `cursor` をProject、正規化した対象リポジトリID集合、前ページ末尾の実時刻とイベントIDに結び付ける。次の要求も現在の認可で処理する。 | 対象集合の変化、Root観測不能、解釈できない `cursor` では継続を拒否する。HEADの変化だけでは止めない。 |

履歴Readerは開始時刻の古い順に観測範囲を切り出す。そのため、保持履歴が1リポジトリで10,000件を超えると、それより新しい履歴は照会に現れない。ページングはこの観測範囲に対するもので、範囲外への継続、全ページ共通の固定スナップショット、削除済み履歴の復元は保証しない。公開入口での認可と取消は[Workbench Serverの活動契約](../workbench-server/01_Architecture.md)および[MCPの活動操作](../mcp-server/01_Architecture.md)に従う。

## 8. 構成Root

`template/tools/crdd-coordinator.ts` は同じCoordinatorの起動入口を一回読み込む。`run task` と診断・認証・回復・保守をCLIからCoordinatorの用途別APIへ接続する。Objectiveの調停はWorkbench・REST・MCPから行う。Coordinatorは上位の通信処理を参照しない。

Task実行のCLIは `src/cli/command.ts` が標準入力・表示・取消を所有し、`src/cli/task.ts` が通常の分割定義の登録、即時受付、既存の試行実行と終端照会をつなぐ。通常の受付と同じTaskを保存し、同一の未引渡し試行だけを再受付する。引渡し前の取消は同じ試行の起動世代がない場合に限り、引渡し後は実行の完了を待つ。CLIは後続の取出しや常時監視を行わない。Task入力は128KiB以下、厳格なUTF-8、重複キーのないJSONとする。旧起動モードの互換配送や作業領域の暗黙のDirect指定は行わない。

```text
配布CLI → Coordinator公開API
MCP Server → Coordinator公開API
Workbench Server → Coordinator公開API
                  ├ 業務の調停（Objective／Task／Decision／State）
                  └ 単一実行の調停（Execution → Executor／AI Adapter／DI）
```

Coordinatorは必要な下位公開APIを既存Ownerで構成する。Transport、外部端末、認可済み利用側の配送は各入口が所有し、独立常駐Serverや余計なLauncherは追加しない。CLI／MCPの入力・出力と取消契約は維持する。

## 9. 移行と検証

初回の書込みは、現行の分割保存がなければ通常の初回準備を行う。単発Taskの受付は同じ未引渡し試行がある場合だけ再受付し、新しい試行とは区別する。Objectiveの調停を一時停止から戻す操作は別である。旧保存は製品が検出・変換せず、必要な引継ぎは[切替手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

単体試験は状態とApplication判断、結合試験は各Portと実Adapter、総合試験はCLI／MCP stdioの公開入口を確認する。正常だけでなく、判断待ち、再計画、取消、Port拒否、Identity不一致、cleanup不明、Recovery再入場およびStore障害を含める。試験カタログはCoordinator変更からMCP、Workbench、下位技術Owner、実行知、traceabilityおよびRuntime実行Identityの利用側を逆向きに選択する。

## 10. 完成境界

Package作成、純粋な判定の試験合格または安全な拒否だけでは再編完了としない。公開APIの実装接続、全利用側、CLI／MCP stdio・HTTP回帰、状態・Authority・Recoveryの意味保持、下位からの逆依存0、内部Path参照0および独立レビューが揃った場合だけ完成とする。詳細設計固定、Source移管、全回帰、未署名固定入口・必要Artifact・現在許可・実Provider境界の通過を別Gateで判定する。

## 11. Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | 公開入口と実行、保存、OS観測の違いが存在する。 | Transport差は各Server、Provider差はAI Adapter、OS差は既存技術Ownerの用途固定Node.js処理へ閉じる。Coordinatorは公開結果を解釈する。 | 純粋な判定は具象Runtime、Transport、OS、保存方式を知らない。 | 個別入口だけがAuthorityや結果意味を変更する。 | `orchestrator.public-application` |
| Common Contract | Required | 複数入口が同じObjective・判断・状態操作を利用する。 | 公開DTOと検査関数、Identity・結果・回復義務を共通化し、同じCoordinator APIへ配送する。 | 共通契約をPort注入Frameworkの採用理由にしない。 | 新入口だけが異なるAuthority、完了、RetryまたはRecovery意味を持つ。 | `orchestrator.public-application`<br>`orchestrator.task-lifecycle`<br>`orchestrator.acceptance-decision` |
| Creation／Selection | Required | Objective要求の分類・明示選択、Authorityと現在状態の照合が必要である。 | Coordinatorは初回だけRepository設定から役割別選定を固定し、再受付は保存値との相関を検査する。下位の技術五項目・実Home排他・開始／取消は各Ownerで評価する。 | 任意Adapterを本番から注入せず、読取り操作から実行能力を構成しない。 | 入力が黙って別選定へ畳まれるか、設定再読で既存選定が変わる。 | `orchestrator.public-application` |
| State-dependent Behavior | Required | この観点を成立させる構造と責務が存在するため。 | Task、Decision、Lease、Recovery、Effect状態が許可する遷移をCoreが所有する。 | 下位完了やProjectionから上位Authorityを生成しない。 | 分散した状態分岐が二重実行や受入推定を起こす。 | `orchestrator.task-lifecycle`、`orchestrator.acceptance-decision` |
| Composition／Recursion | Required | Objectiveが所属Taskの依存と停止条件を調停する。 | 所属Taskを同じ作業領域で引き渡す。Milestoneはロードマップ上の区切りであり、実行の親ではない。 | Taskの完了をObjectiveの成果受入へ自動昇格せず、循環依存を作らない。 | 一部のTaskの完了をObjective全体の完成と誤認する。 | `orchestrator.task-lifecycle`、`orchestrator.acceptance-decision` |
| Lifecycle Ownership | Required | この観点を成立させる構造と責務が存在するため。 | Task、Attempt、Lease、Queue、Decision、Recovery義務を同じCoordinatorの実行Identityへ結ぶ。 | Owner移送、失効またはcleanup確認まで状態を完了にしない。 | LeaseやRecovery義務を失い、同じTaskへ再入場できない。 | `orchestrator.task-lifecycle` |
| External Boundary | Required | 実行、保存、OS、採用の境界が存在する。 | 下位Ownerの公開APIを直接呼び、待機前後で結合・Authority・結果・cleanupを再検査する。 | 下位は上位Authorityを生成せず、通知を上位保存確定へ昇格しない。 | OS／Transport／Provider固有の都合が状態契約を変える。 | `orchestrator.public-application` |

CLIとMCPの入口は共通の試行処理を使い、提供元とOSの差は下位の契約で扱う。Taskへの継続判断とObjectiveへの成果受入は対象と効果が異なる。Milestoneに実行結果の受入判断は設けない。

## 上流UI／SPEC Detailとの関係

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000004、ARCH-000005、ARCH-000007、ARCH-000012のSource Definition | 同Traceability表で上記ARCH-IDへ接続された全Detail ID | Covered | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |

担当Interaction Relation: `PRT-000002.spec-000002`、`PRT-000002.spec-000003`、`PRT-000002.spec-000028`、`PRT-000002.spec-000029`、`PRT-000003.spec-000004`、`PRT-000003.spec-000005`、`PRT-000004.spec-000002`、`PRT-000004.spec-000006`、`PRT-000004.spec-000007`、`PRT-000005.spec-000008`、`PRT-000007.spec-000011`、`PRT-000011.spec-000005`、`PRT-000012.spec-000017`

本領域は上記Relationの配置責務を局所所有する。Detailを新しい要求として解釈せず、対応ARCH-IDが所有する配置・境界・状態・観測の制約として実現する。

## 保存方式の切替確認

保存方式刷新②は本番接続・Repository実切替・限定独立レビューを完了した。[変更記録](../../../99_Roadmap/Changes/CHG-000082/Evidence/261005_project-runtime-phase2.md)で追跡する。その結果は既存保存保証の基準として保持するが、今回のCoordinator整理、全回帰、未署名固定入口・必要Artifact・現在許可・実Provider境界や現版全体の完成を証明しない。

## Checklist

- [x] 関連するARCH-IDと担当する責務断面を明示した
- [x] 10種類の詳細成果物を全数Applicability判定した
- [x] Requiredを実在する節または成果物へ接続した
- [x] N/AにArchitecture上の理由を記録した
- [x] 8種類のEngineering Concernを全数評価した
- [x] PASSを設計済みの意味に限定した
- OPEN: 詳細設計02の保存・状態・全Symbolと通知結果の相関を再編先へ対応する必要がある — Component、Interface、Data／StateおよびSequenceを必要な粒度で具体化した
- [x] Failure／Recovery、ObservabilityおよびSecurity Boundaryを具体化した
- [x] 7種類のImplementation Structure観点を全数Applicability判定した
- [x] 二つ目の具象実装がある責務で、共通契約への昇格または非昇格理由を評価した
- [x] Qualityへ渡す設計項目を局所的な導出キーまたは同等に一意な参照へ接続した
- OPEN: 公開操作・通知・保存・取消の全義務を既存QA項目へ対応する必要がある — Qualityへ対象、正常条件、反証する失敗、観測および終了後条件を渡した
- [x] Human Inputの必要性とOpen／Gapを評価した
- [x] 現行実装との照合をReality Auditとして分離した
- [x] Source構造をCanonical詳細設計へ逆輸入していない
