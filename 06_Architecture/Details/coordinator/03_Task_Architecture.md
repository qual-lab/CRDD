# CoordinatorのTask・Objective管理アーキテクチャ

## 共有Workspaceの単件実行

同じ作業領域の実行枠を同時に使える試行は一件だけとする。単発TaskとObjective配下のTaskは同じ `lifecycle/workspace.ts` の引渡しを使う。Objectiveの調停は、論理的な所有権と依存関係に従って次のTaskを選ぶ。作業領域をまたぐ実行は同じ枠を共有しない。

待機行列はTask IDと試行IDを保持し、試行の状態と結果はTaskが所有する。引渡しの前に、開始できる試行、対象の作業領域、現在の認可を照合する。引渡し・実際の起動・技術回収・終端保存は別の事実として扱い、結果不明を未発行や清掃済みに読み替えない。保存・排他の詳細は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従う。

Provider Homeのファイルハンドルの解放を確認できず、実行プロセスを再利用できないと記録した場合は、同じプロセスでの新規起動を止める。対象の作業領域だけに閉じた不明では停止範囲を広げない。起動済みの試行に対する取消・終端保存・回復は引き続き行える。

## 実行時の変更観測とReviewer読取り

Coordinatorは確定済みのWorkspaceをExecutorへ渡し、終了確認後にReviewerを実行する。開始・終了時にツリー全体の差分を取らない。Executorの許可パスは作業指示であり、隔離はWorkspace全体を境界とする。Workspace内の許可外書込みを事後に全件検査したとは扱わず、Task完了も採用可能性を意味しない。取り込む変更は別のコミット・採用操作で確認する。

Task実行・レビューはCommit、専用Ref、一時Indexを作らず、通常Index、HEAD、進行中のマージを変更しない。旧固定候補のRef・記録は自動で処置しない。Serverの通常コミットの明示マージはTask実行・レビューとは別の操作である。

Gitが対象の作業領域に未解消のマージ競合を記録している間は、所属Objectiveのない単発Taskだけが受付と引渡しを通る。専用のTask種別・API・入力項目は設けない。Objectiveの調停、実行枠、外部送信の許可は変更しない。競合パスは対象のインデックスから取得し、機密検査を通った許可範囲内のパスだけを実行・レビュー・是正の指示へ添える。レビューには、上記に加えて遮蔽した場所を指示にも出さない。実行と是正は書込み範囲にある競合の解消だけを行い、レビューは残存マーカーを確認する。元のマージやインデックスが変わった場合は古い一覧で起動しない。競合の解消は既存のステージとコミットで確定し、自動マージ・中止・再送は行わない。

Reviewerの読取り対象は、Directの選択済み作業ツリーまたはIsolationの選択済みWorkspaceのルート以下とし、個別パス指定で切り替えない。当該依頼で認可され、AI選択でProviderとモデルを明示したReviewerに、選択した作業ツリーを読み取り専用で渡す。Gitの無視設定と無関係に、見える範囲を起動前に既存の機密規則で確認する。ただし、ルート直下の `.crdd-tmp` は覆わず、内容も検査しない。`.git`・`.crdd`、入れ子のRepository全体、既知の機密パス、本文検査で機密を認識したファイルは、空の同型マウントで覆う。配置の確認で観測したサブモジュールは入れ子のRepositoryとして扱わず、子の中身を同じ機密規則で確認して見せ、子の `.git` だけを覆う。既知の機密を覆えない場合やパス名自体に機密値を認識した場合は起動しない。機密パスと本文の検出で覆った箇所はそれぞれ `withheldFileCount` に数える。ディレクトリを覆う場合は中を開かず1箇所とし、対象外の管理領域や入れ子の別リポジトリは数えない。覆った箇所がある場合もレビューは実行できるが、変更要求から自動是正には進まない。ハードリンクの別名、未知の機密、検査後のホスト編集の固定は保証しない。`readPaths` は計画・既存の実行要求の範囲に使い、Reviewerの対象を選ぶ入力にはしない。Executorの書込み範囲は変更しない。

対象欠測・不正対象では自己所有の空Workspaceへ切り替えない。Executorの変更パスは申告であり、Workspaceの実測`changedPaths`は`null`（未観測）とする。

実行役・独立レビュー役・是正役へ、選択した作業領域の直下にある `/work/AGENTS.md` だけを規則の入口として直接読むよう指示する。参照先はその規則の解釈に使うが、`AGENTS.override.md`、入れ子の `AGENTS.md`、`CLAUDE.md`、プロジェクト設定やフックは別の規則の入口として読み込まない。ルートの規則がない場合も別ファイルへ切り替えない。既存の読取り・書込み・送信許可を広げず、読めなかった文書は結果の要約で報告するよう求める。Claudeのプロジェクト設定・フックを自動で読み込まない設定は維持する。

<a id="task-acceptance-execution-boundary"></a>

## Taskの受付と実行開始

受付は、同じTask IDと試行IDの組を、その作業領域の待機行列へ[分割保存](../execution-model/03_Repository_Storage.md#分割保存)で登録したことを示す。受付は実行枠の取得、外部処理の発行、完了を保証しない。HTTPとMCPでは、受付後の引渡しをServerが担う。引渡しができなくても、確定した受付を取り消さない。通信の切断と試行の明示取消の区別、HTTPとMCPの応答は[Serverの公開契約](../workbench-server/01_Architecture.md)に従う。

応答を受け取れなければ自動で開始を再送せず、Task・試行の状態を照会する。元の試行や資源の状態を確認できなければ、未発行・回収済みとはみなさない。現行の試験義務は[受付と引渡しの検証](../../../07_Quality/Definitions/QA-000003/quality_definition.md#task受付と引渡しの検証)に置く。

公開受付は、対象のObjectiveと作業領域を指定して調停を始める。計画やTask別の実行入力の一括送信は受け付けない。調停は保存済みの所属と依存関係から進め、各試行はそのTaskの定義を使用する。空のObjectiveを定義として保持できることと、実行可能なTaskがあることは区別する。[分割保存の契約](../execution-model/03_Repository_Storage.md#分割保存)を定義・判断・受付の正本とし、定義の保存は受付ではなく、受付も起動ではない。Task定義の編集で試行や回収結果を書き換えない。

引渡しでは元のTask・試行・割当Workspaceと現在の認可を確認する。開始・再試行・結果から計画や文書を自動更新しない。回復時は元の確定済み試行を別の実行に置き換えない。

各段階は受付で固定した不変の選定から担当役割の完全選定を取り出し、試行番号とともに同期準備へ渡す。受付済みの選定を再解析せず、事前確認の後に生の要求を読み直さない。別Operation・Provider・役割・試行・Packetの不一致は開始前に拒否する。選定の許可tokenや借戻し用のHash・Mapは持たず、技術投影は同じ完全値からExecutorへ渡す五項目だけを構築する。外部の事前確認・準備・Packetから返る値の完全照合と、実Homeの排他、Executorの一回開始・取消、回復と耐久記録は各Ownerで確認する。

<a id="consolidated-source-target"></a>

## Coordinatorの実装担当

`40_Develop/coordinator` がTaskの試行、Objectiveの調停と技術回復をつなぐ。公開操作は `src/api.ts`、外部への公開集合は `src/index.ts` で定義する。内部の値検査、Writer、試験用の補助は公開しない。

| 担当 | 実装と接続 |
|---|---|
| 試行と調停 | `lifecycle/workspace.ts` が元のTask・試行・割当先への引渡し、現在認可と取消、後続の選定、終端をつなぐ。独立レビューと是正は `lifecycle/work-review.ts` と同じ試行に結び付ける。 |
| 選定と外部送信 | `lifecycle/selection.ts` が、Task定義と改訂の固定を前提に、元の要求に対応する提供元・用途・送信範囲と追加通信先を下位へ渡す。別の利用者同意ストアや実行許可は作らない。 |
| 技術資源と回復 | `lifecycle/host.ts` と `lifecycle/environment.ts` が観測、資源準備、回収と元の回復参照をつなぐ。Provider Homeの実体と物理排他は[Home観測と排他](01_Architecture.md#74-provider-homeの観測と排他)に従う。 |
| 読取りと結果 | `lifecycle/query.ts` が、現在認可された対象の技術回復情報とAI履歴の取得を扱う。Taskの現在状態は実行モデル、AI履歴は実行知が正本であり、履歴を実行や回復の条件にしない。 |
| 作業領域の登録とGit | CRDD Serverが認可と登録操作を接続し、Version ControlがGitの実体を扱う。CoordinatorはServerが組み立てたリポジトリ環境を通して確認済みの実行先だけを使い、Hostのパスや内部権限を通信側へ公開しない。 |

実行判断・共有型・Task入力変換はそれぞれの所有者に置く。試行の引渡しを担う `lifecycle/workspace.ts` から上位の公開入口や通信の組立てへ逆依存させない。共有型の `lifecycle/types.ts` は実行や初期化を行わない。正式APIは[正式API・CLIの責務境界](01_Architecture.md#formal-api-cli)に従い、Rootは同じAPIの明示公開だけを持つ。内部Factory・Writer・遷移はRootから除き、Ownerの直接試験と公開操作の結合試験を分ける。Task・Objectiveの進行とExecutionの単発実行は同じPackageの責務であり、独立したOrchestrator Packageや旧公開名の互換aliasは提供しない。

Objectiveの再試行は、失敗・取消・中断が確定した末尾の同じTaskを対象とし、新しい試行を登録する。自動再計画や暗黙の定義変更は行わない。判断は公開入口から分割保存へ接続し、状態の照会は読み取りとして区別する。保存の短期排他は、作業領域の実行枠、Hostの起動世代、Provider Homeの排他と区別し、単位・順序は実行モデルの保存設計に従う。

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

詳細設計領域は`coordinator`とする。意味カバレッジでは、基本設計の `coordinator.*` とTask詳細設計の `coordinator-task.*` を区別する。旧Orchestrator由来の意味・検証関係は改名して維持し、保存契約のIdentityにはこの改名を適用しない。旧版のCoveredや保存切替の検証結果を、現配置の実装接続・実境界の成立証明には用いない。

分割保存の実行と独立レビューの引渡しは`lifecycle/workspace.ts`、技術回復は`lifecycle/environment.ts`が担当する。履歴は実行制御や判断の正本にせず、技術操作の記録とTask試行の結果を別の責務として保持する。共通実行・通知・回復と全利用側の切替は、この担当の整理だけで完了とはしない。

現行のTask・Objectiveと判断の配置は[実行モデルの保存設計](../execution-model/03_Repository_Storage.md#分割保存)に従う。CoordinatorのHost起動と技術回復は、現行の技術記録を対象にする。既存リポジトリの切替と片付けは[運用手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)で扱う。

現行の判断は、CRDD Serverの共通アダプターから`src/api.ts`の`executeRepositoryWorkDecision`に認可済みの対象と主体を渡し、実行モデルの分割保存へ接続する。閲覧、要求、回答、適用、閉鎖をRESTとMCPで揃える。照会はリポジトリの読取り権限者、要求・回答・適用・閉鎖は書込み権限者が行う。作業領域のGit操作と判断の保存は別の責務であり、判断をGitの状態変更と結び付けない。

## 基本設計との関係

Package Rootの`src/index.ts`は、`src/api.ts`にある正式操作を明示公開する。旧SnapshotのObjective受付・判断・受入・状態照会は再公開せず、REST・MCPは現行の分割保存の操作を利用する。廃止済みの`./application`サブパスや業務中継ファイルは復活させない。内部の構築関数、保存処理、診断の補助関数は公開しない。公開のみの切替は、旧保存や試験を含む全移管の完了ではない。

現在のTaskと試行は実行モデルの分割保存を照会する。受付・引渡し・取消では対象のTaskと試行を照合し、実行枠は作業領域ごとに扱う。旧キューの更新と解放確定は廃止した。現行では終端の保存と実行枠の解放を区別し、解放が未確認なら元の試行を保全して停止する。回復記録を確定できたときは同じ参照を返し、回復記録の保存も未確認なら参照を返さず元の短期ロックを残す。

操作開始・読取り・途中保存・資源未発行の記録は、同じ操作の識別値とRepositoryの遅延観測を共有する。観測はEMの既存の確認時点に行い、結果を保存呼出し間で使い回さない。回復処理は操作の読取り、途中保存、資源未発行の記録をEMの用途固定操作へ直接渡し、読取りを全体状態の取得に広げない。Host固有の記録権限、終端保存用のRepository観測、履歴保持設定の再確認、清掃の確認はこの観測へ置き換えない。

AI履歴の保持設定は実行知の履歴処理で使う。Host記録の保存・回復には履歴の書込みや保持設定を要求しない。

明示診断の初回準備で元の初期化ロックなどの保全が必要な場合は、回復記録を作れなくても手動回復が必要と案内する。確認できた回復IDだけを表示し、IDがなくてもProbe Hostを発行しない。

Hostの観測が不明になったことは内部のエラー型で判定し、確定できないまま後続処理を進めない。未知の例外のプロパティやプロトタイプを評価して分類しない。Hostの失敗を包み直す際にも、元の例外に結び付く別責務のDocker回復情報は失わない。公開結果に旧Hostの付帯台帳は持たず、解放を確認できなかったロックと元の保存記録を保全する。回復の利用者は、現在の認可と元の回復参照で保存された記録を照会する。

Host作成の失敗は、元の例外と後片付けの結果をエラー自身に保持する。作成に失敗しただけでは、保存やロック解放を観測できなかったとは判定しない。観測の不明が元の例外にある場合だけ引き継ぐ。

通常のHost清掃結果は、元の操作と所有者を照合するための情報を結果自身に保持する。清掃前に捕捉した照合は、清掃に伴い管理権限が失効しても元の結果だけを受け入れる。別Host、複製した結果、Proxyは清掃確定の根拠にしない。Host単独の終端確認も、元の清掃結果にのみ結び付け、公開の結果には含めない。

分割保存のDocker技術回復はHost、Provider Homeの順に排他を取る。途中で取れなければ、取得済みの分だけを逆順で解放する。両方の取得後に元の回復記録を読み直せなかった場合は、記録の更新や資源の回収を始めない。Homeの解放が不明でもHostの解放を試み、不明な分は元の回復参照とロック世代を保全する。技術回復だけを根拠に実行枠や試行を終了させない。

分割試行のマウントの現在性確認は、その試行のHostの内部状態にだけ置く。回復で取得したHost世代は、元の回復参照の非公開フィールドに保持する。参照を複製しても世代は移らない。解放では元の世代を一回だけ取り出して失効させ、失効後に同じ参照から状態を読んだりロックを解放し直したりしない。永続記録や公開結果にこれらの内部値を追加しない。

認証準備、Docker再起動準備、是正許可、Hostの操作、Taskパケット、Task定義と改訂の固定に使う各参照は、`lifecycle/capability.ts` の弱参照表一つで、元のオブジェクトと用途の組に結び付ける。参照の複製や別用途では取得できず、呼び出し側が手放した参照を表だけで保持しない。Hostの関連参照とTaskパケットの制御・使用参照は、それぞれ同じ失効状態を共有し、別名の一覧を持たない。一回消費は対象との照合後に行い、照合中に同じ参照が消費・失効・差替えされた場合は取得を拒否する。認可、送信範囲、回収の確定は引き続き各操作の所有者が確認する。

分割試行のDocker資源通知は、発行前・作成受領・再観測のいずれも、外側の値を評価せずに取得してから保存へ渡す。資源の中身は実行モデルが検査する。不正な値は元の記録を変更せずに拒否し、同じ操作の後続の正しい通知を妨げない。

再起動の結果が未確定な場合は、Provider Homeの排他が解放済みでも、元のHostと試行を回収済み・終了済みにはしない。元の再起動結果が確定してから同じ参照で技術回復を続け、試行の終了とは別に扱う。

Task・試行・作業領域の相関は分割保存と`lifecycle/workspace.ts`の引渡しが所有する。上位Adapterは現在の認可と対象を渡し、下位の実行権限を生成・保存しない。旧署名資格や旧計画の改訂を現行の起動入力にしない。

人間判断は、判断を求めた本人を記録に残すが、回答・適用の照合には使わない。回答と適用はそれぞれの時点の現在の書込み権限で確認する。適用には、上位が認可済みの本人から組み立てた適用者が必須で、認可済みの本人と一致しなければ拒否する。再開を適用した場合は、停止した試行（起動済みを含む）とObjectiveの開始者を適用者へ置き換え、適用者を判断に記録する。判断の内容の開示判定とレビュー所見の機密検査は維持する。継続判断は停止中のTask試行、成果受入は終了したObjectiveの調停と根拠の試行に結び付ける。判断用Bearerは発行せず、保存済みの回答を起動の認可には使わない。判断ごとの保存・再入場は[実行モデルの分割保存契約](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。旧SnapshotのBlocker・Queue・改訂を現行の要求項目として扱わない。

RESTとMCPは同じ分割試行に接続する。単発TaskのCLIは撤去した。Coordinatorは開始時の試行を完了待機中に置き換えず、下位の完了と実資源の回収を、取消応答とは別に照合する。試行の結果を確定できない場合は元の回復参照を保全し、結果を開示できる場合だけ返す。

公開作業領域の入力・認可・Gitへの接続はCRDD Serverの `service/workspace.ts` が担う。作業領域の作成・更新・削除は実行モデルの `workspace/crud.ts` が[分割保存](../execution-model/03_Repository_Storage.md#分割保存)へ確定する。現行の作業領域操作は旧単一保存へ書き込まない。試行の終端と技術記録の整理は別であり、利用側別の受領集合や受領待ちの区画は持たない。保存側は短期ロック内で対象と現在の版を照合し、書込み・読戻し・解放を確認する。値の検査だけでは処置の成功としない。旧形式の移行は製品が実行しない。

作業領域の実行側は、元の試行と回復参照を技術処理へ渡す。資源の観測・回収は既存のExecutorとDocker隔離、回収後の試行確定は実行モデルの分割保存へ接続する。回収と終端を利用側の受領待ちや履歴で判定しない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | Objectiveの所属と依存から同じ作業領域でTaskを調停し、試行の引渡し、判断待ち、取消、技術回復をつなぐ。 | Covered |
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | 試行の完了とObjectiveの成果受入を区別し、明示判断の回答・適用を実行モデルの分割保存に接続する。 | Covered |
| [ARCH-000007](../../Definitions/ARCH-000007/architecture_definition.md) | 実行知の履歴を出所付きで読む。現在の試行状態や判断の正本にはしない。 | Partial |
| [ARCH-000012](../../Definitions/ARCH-000012/architecture_definition.md) | ServerのRESTとMCPが同じ意味で利用できる実行・判断の操作を提供する。通信の処理はServerが担当する。 | Covered |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 純粋な遷移判定と、下位公開APIを呼ぶ業務操作の依存方向を分ける。 | [§3](#3-内部層) |
| Interface Model | Required | Coordinator、保存、実行知、人間判断の担当と閉じた操作結果を固定する。 | [§4](#4-port) |
| Data Flow | Required | ObjectiveからTask状態と公開結果までの意味伝播を示す。 | [§7](#7-公開アプリケーション契約) |
| State Model | Required | Task、Decision、Lease、RecoveryとEffect状態を分ける。 | [§6](#6-状態authority資源) |
| Sequence | Required | 受付・引渡しの確定、実行と通知、回収、終端・公開の順序を固定する。 | [§7](#7-公開アプリケーション契約) |
| Failure／Recovery | Required | Effect不明、判断待ち、取消競合、回復待ちを保持する。 | [§6](#6-状態authority資源) |
| Deployment | Required | 独立packageと公開入口、既存CLIからの配送先を示す。 | [§2](#2-package境界) |
| Observability | Required | 公開入口から状態、理由、Recovery Identityを観測できるようにする。 | [§10](#10-完成境界) |
| Security Boundary | Required | CoreがHost AuthorityやProvider Credentialを生成しない。 | [§6](#6-状態authority資源) |
| Implementation Structure | Required | 所有者間の接続、状態依存、Task構成、資源の所有者および外部実行境界を固定する。 | [§11](#11-implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 対象記録の短期ロックと作業領域の実行枠を分け、元の起動世代に限って処置する。 | [正本節](#6-状態authority資源) |
| Timing | PASS | 観測時点、取消と回収の待機、同じ回復参照による再入場を分ける。経過時間だけで枠を回収しない。 | [正本節](#6-状態authority資源) |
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
| `coordinator.task-lifecycle` | State Transition／Failure-Recovery | ObjectiveとTask identity | 許可された状態遷移 | 競合、親喪失、取消、Effect不明 | UT／IT | UT: Direct Boundary<br>IT: Adjacent 1 Block | state、owner、recovery ID | lease／resource 0または義務 | なし |
| `coordinator-task.candidate-adoption` | Interface／State Transition／Failure-Recovery | Workspace・取込元コミット・現在の取込先・明示認可 | 通常のGitマージはServer／Version Controlが行い、Coordinatorの品質受入はTaskの結果と判断の根拠に基づき、確定マージ記録を要求しない。Task完了・マージ・品質受入は別の結果とする | 対象違い、無認可、Git競合、結果の保存不明 | IT | Related 2 Blocks | Workspace ID、取込元・確定コミット、現在認可、Git結果、保存結果 | 競合はGitに残す。結果不明はGitから再観測し、Task完了だけでCommit・マージ・Pushしない | 認可から実Gitの結果までの結合で確認する。旧候補の単体試験は使わない。実Provider編集E2E②は未完了・保持中 |
| `coordinator.acceptance-decision` | Interface／State Transition | 対象Objective、終了した調停の根拠、Project運営者の判断 | 回答と適用を分け、適用時に受入条件・試行・根拠を再確認する。受入には全Taskの完了が必要 | 読取りからの書込みAuthority、Task・Provider起動、Git・ロードマップ更新、完了からの受入推定 | UT／IT | Direct Boundary | 対象、判断、根拠、適用結果 | 同じ回答の照会と再送で別の判断や試行を生成しない | 分割保存の判断記録 |
| `coordinator.public-application` | Interface／Data Flow | 公開DTOとPort | Transport間で同じ意味 | Schemaずれ、内部Path依存 | UT／IT | Adjacent 1 Block | exact result contract | 内部Effectは所有Portだけ | なし |

## 現行実装との照合

現行の公開入口、下位の接続、試験を、以下の責務と[詳細設計の接続表](04_Task_Detailed_Design.md#12-実装検証への接続)に照合する。既存試験の成功だけでは、未検証の実行環境や公開境界の成立を意味しない。

担当責任者: Qual-Lab
最終更新日: 2026-12-15

Related:
- [責務再編の計画](../../../99_Roadmap/Changes/CHG-000082/Evidence/261007_develop-responsibility-mapping.md)
- [Runtime責務分離](../../../99_Roadmap/Changes/CHG-000063/change.md)
- [MCP Transport](../mcp-server/01_Architecture.md)
- [実行知](../execution-intelligence/01_Architecture.md)
- [Project状態参照とローカルMCP HTTP](../../../99_Roadmap/Changes/CHG-000064/change.md)

## 1. 目的と責務

Coordinatorは、人間が許可したObjectiveの調停、Task試行の進行、判断と技術回復の接続を担い、通信方式に依存しない操作を提供する。状態・遷移・保存は実行モデル、設定は設定モデル、提供元の差はAI Adapter、各実行段階はExecutor、Docker技術操作はDocker隔離、実行観測記録は実行知が所有する。作業領域管理とGit操作はServerとVersion Controlが担う。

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
│  └ lifecycle/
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

矢印は依存・呼出しを示す。作業領域管理や試行照会はServerが下位の公開操作へ直接接続する。Coordinatorは上位のServerを読み込まない。

```text
Server（管理CLI） / MCP Server / Workbench Server
                   ↓ 公開入口（リポジトリ環境を渡す）
              Coordinator
              ├─ Objectiveの調停・試行の引渡しと段階管理
              ├─ 判断・技術回復・AI履歴照会への接続
              ├→ Executor／AI Adapter／Docker隔離：実行段階と技術操作
              ├→ Execution Model：Objective・Task・試行・判断・待ち行列の保存と遷移
              ├→ Configuration Model：設定
              ├→ Document Model：文書の完成受付
              ├→ 共通Lock：物理排他
              ├→ リポジトリ環境：Serverが組み立てたリポジトリと作業領域のGit観測
              └→ Execution Intelligence：Execution／Groupの観測記録
```

各責務Folder内で純粋な判定とI/Oを発行する操作をファイル単位で分ける。図は処理順序や全importの列挙ではない。全Fileの移管は棚卸し表、正確な許可方向は§5に従う。

| 層 | 所有するもの | 所有しないもの |
|---|---|---|
| 公開契約 | Objective／Decision要求、Project結果、読み取り専用投影、closed schema | MCP envelope、CLI option、Provider result、OS Path |
| 業務操作 | Objective受付と調停、Task試行の引渡しと段階管理、判断と技術回復の接続 | 自動再計画、Gitマージ、提供元の差、Docker資源制御 |
| 純粋な判定 | 状態機械、不変条件、Identity相関、選択・遷移・投影 | I/O、時刻取得、乱数取得、外部待機 |
| 状態保存 | Objective・Taskの試行・判断・作業領域の待ち行列・技術回復記録、保存確定の順序（実行モデル） | 共通Filesystem原語、Coordinatorの進行中の段階 |
| 下位公開API | 各Ownerが定める必要能力と閉じた結果型 | Coordinatorへの逆依存、fallback、暗黙Authority |

純粋な判定はI/Oを発行しない。業務操作は下位の閉じた結果だけを解釈し、例外、欠落、時刻超過またはProcess終了から成功を推定しない。

<a id="4-port"></a>

## 4. 所有者間の接続

各所有者の公開操作へ直接接続する。接続のためだけに別の抽象層や権限を発行しない。

| 接続 | 必要な保証 | 主な実装所有者 |
|---|---|---|
| 試行の引渡しと実行 | 元の作業領域・Task・試行・起動世代を照合し、一件の結果または元の回復参照を返す | Coordinatorの公開実行操作とExecutor |
| Task相関と現在許可の確認 | 耐久的な開始準備の後、取消・現在のTask／用途の許可を確認してExecutionへ渡す。別の署名資格を発行せず、署名成功・Commit／Hash一致だけから許可を作らない | Coordinator内のTask Dispatch／単一実行Owner |
| 分割保存の照会・書込み | 保存先の実体と現在の認可を確認する。書込みでは対象の版と短期ロックを保存側で照合し、利用者が送る世代条件は要求しない | 実行モデルの保存と、Server／Coordinatorの利用側 |
| Objectiveの成果受入 | 終了した同じ調停、根拠の試行、受入条件、書込み権限者の回答と明示適用を照合する。Taskの起動やGitマージは行わない | Coordinatorの判断入口と実行モデルの判断保存 |
| 作業領域の実行枠 | 元の作業領域・試行に限って取得・解放し、確認不能なら同じ起動の枠を保全する | 実行モデルの引渡し、共通Lock、Coordinatorの回収接続 |
| 作業領域とGit | 管理とGit操作はServerの作業領域操作へ接続し、Coordinatorは受け取ったリポジトリ環境で同じ実行対象の配置を確認する | Server、Version Control、実行モデル |
| Taskの継続判断 | 元の停止試行と保存された判断を照合し、適用者を記録する。回答者は判断を求めた本人に限らない。回答だけで起動せず、適用も元の試行だけを進め、再開した試行の開始者は適用者に置き換わる | Coordinatorの判断入口、実行モデルの保存・送達、Serverの起動接続 |
| 実行環境の観測 | Repository Root、principal、owner、Process、cleanup、Recoveryの必要観測 | リポジトリ環境（Serverが組み立てる）、Coordinatorの用途別処理、Executor／DI |
| Execution Intelligence Query Port | 許可された実行記録を読取り、observed／not_observed／unknown、時間的出所、事実と非Authority評価候補を分けて返す | 実行知Reader Adapter |
| 相関ID・内容Hash | 既存のprefix・入力順・区切り・桁数で純粋に生成する。未使用のClock操作は持たない | `lifecycle/validation.ts`のIdentity領域 |
| プロセスの観測と分類 | 観測した元プロセスの起動世代から、生存・中断・観測不能を区別する | OS観測は `lifecycle/execution-process.ts`、状態への分類は実行モデルの `attempt/transition.ts` |
| Task回復の接続 | 元の保存先・試行・操作・回復参照を照合し、対象が確認できない場合に別の実行を始めない | Coordinatorの用途別回復入口と、実行モデル・Docker隔離の各技術記録。単発試行も対象で、活動照会とは別 |

下位APIは要求、受理、Effect、完了、観測および耐久的確定を区別した結果を返す。未知fieldまたは不明状態を成功・不存在・空集合へ畳まない。必要な実時刻は各Ownerが既存Node.js APIを使い、相関ID・内容Hashは同じ純粋関数へ直接接続する。Clock／ProcessのPort・Factory又は時刻だけのためのHost抽象Frameworkは設けない。

Gitのコミット・マージは[作業領域の操作契約](05_Workspace.md)を参照する。Objectiveの成果受入はマージ結果を要件としない。

## 5. 許可する依存

```text
利用側 → Coordinator公開入口 → 責務別業務操作
                             ├→ 純粋な状態・入力判定
                             └→ 下位Ownerの公開API
Coordinator ─×→ MCP／Workbench等の上位Consumer
```

- 純粋な状態・要求・結果判定はNode I/O、Coordinator、MCP、Provider、Platformまたは実行知へ依存しない。
- 業務操作はExecutor、AI Adapter、3モデル、共通Lock、Execution Intelligenceの公開APIへ直接依存できる。Version Controlへは依存せず、利用側が組み立てたリポジトリ環境だけを使う（Version Controlは試験の開発依存に限る）。用途とAuthorityを限定し、他Ownerの内部Pathへ依存しない。
- Coordinatorは上位Transportをimport・構成・再exportせず、単体利用を維持する。
- MCP Server、Workbench Server、Serverの管理CLIはCoordinatorの公開入口を利用し、業務操作を重複実装しない。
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
| 純粋判定・値契約 | `lifecycle/capability.ts`、`lifecycle/validation.ts`、`lifecycle/types.ts`、`lifecycle/work-review.ts` | 入力、観測値、レビューの検査、プロセス内の参照の用途照合。参照を現在認可の代わりにしない。保存・技術実行は行わない。 |
| 業務操作 | `lifecycle/query.ts`、`lifecycle/retry.ts` | 照会、終端保存の継続と読み戻しの方針。短期ロックの競合の判定・待ち直しは実行モデルを使う。 |
| 接続・組立て | `lifecycle/workspace.ts`、`lifecycle/selection.ts` | 分割試行の受付・引渡し・調停・段階処理と、選定・計画の組立て。 |
| 環境・Host技術接続 | `lifecycle/authentication.ts`、`lifecycle/environment.ts`、`lifecycle/host.ts`、`lifecycle/execution-process.ts` | 認証、実行プロセス、技術記録、回収・回復の接続と実観測。 |
| 管理CLI | `crdd-server/src/cli/admin.ts`（Coordinator外） | 診断・認証・回復・保守の引数、取消通知と結果の搬送。Task実行には接続しない。 |
| 公開入口 | `index.ts`、`api.ts` | 宣言済みの操作と値契約を公開する。内部の補助処理を公開しない。 |

設定の型と検査は設定モデルの `ai-selection/types.ts`・`ai-selection/validation.ts`、固定済み実行選定の型と検査は実行モデルの `task/selection.ts` が所有する。保存値の検査を、新規選定・認証・実行許可と混同しない。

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

対応するHTTPとMCPの入口は、通信と認証の境界を除き、[同じ業務操作](../workbench-server/01_Architecture.md)を使う。Objectiveの開始は指定した作業領域で調停を開始し、個別の試行はTask IDと試行IDで取得・取消する。旧Project Stateや独立した実行要求IDによる照会は提供しない。

受付、実行の開始、技術資源の回収、試行の終端は区別する。認可された通常の照会では保存済みの対象だけを取得し、書込み・再実行・回復処置を起動しない。不在を未実行・成功とみなさず、確定記録が読めない場合は不在にも成功にも扱わない。公開入力や通信の識別子は業務操作の認可を代替しない。

### 7.1. 公開操作と現在のSymbolの移管

現在の公開入口はCoordinatorの`src/index.ts`であり、次の表は用途別実装との対応を示す。Package改名だけを理由に操作を再命名しない。

| 操作／現在Symbol | 入力と結果 | 主な利用側 | Authority／Effect |
|---|---|---|---|
| Objectiveの調停 | リポジトリ・Objective・作業領域のID → 受付・進行状況 | Workbench、REST、MCP | 分割保存を使い、Task完了とObjectiveの成果受入を区別する。単一スナップショットの調停は現行の利用者入口に接続しない。 |
| `evaluateWorkspaceHead` | リポジトリ環境・作業領域ID・取消信号・開始者の判定 → 先頭の評価結果、起動した試行の完了または回復参照 | Workbench Serverの取り出し役 | 分割保存の先頭を一回評価し、保存済みの開始者を判定してから引き渡して開始する。受付の確定と実行の結果を区別する。 |
| 登録済み作業領域の操作 | リポジトリと作業領域のID、操作ごとの入力 → 変更一覧・差分またはGit操作結果 | Workbench、許可済みMCP操作 | 分割保存と[作業領域の操作契約](05_Workspace.md)に従う。通常コミットとマージは別操作。 |
| `executeRepositoryWorkDecision` | 現在の認可と判断の一覧／照会／要求／回答／適用／終了 → 分割保存の判断結果 | Workbench Server（REST／MCP） | 成果の受入とTaskの継続判断を種別で区別する。回答と適用は別の操作とし、適用時は保存済みの対象・根拠を照合する。旧単一Snapshotへは戻らない。 |
| 試行とObjectiveの進捗照会 | リポジトリとTask・AttemptまたはObjectiveのID → 保存済みの試行・調停の進捗 | MCP、Workbench Server | 読取りのみ。不存在を未開始・成功へ読み替えない。活動履歴は別に読む。 |

公開入口は上位操作と検査関数を公開し、保存部品やOS補助の内部関数全数をexportしない。開発用依存注入・Fixtureはtestsへ閉じ、本番入口に任意Adapterを差し込むAPIを新設しない。

### 7.2. 通知、取消と保存確定

| 境界 | 必要な順序・観測 | 反証と終了条件 |
|---|---|---|
| Task開始 | 引渡しで `dispatching` と起動世代を先に保存 → 実行基盤の準備と現在認可の確認 → 同じ試行の開始観測 | 保存や制御参照の返却だけでは起動したとは扱わない。起動の観測、回収、終端保存を区別する。 |
| 登録ハンドラー | Execution所有の通知型をTaskが同じOperation・Attemptへ結合する | 下位は上位の状態型を知らない。ハンドラー完了は耐久保存完了を意味しない。 |
| 遅延・重複 | 元の試行・起動世代・操作と現在の段階を照合する | 遅延通知や再送を別試行の起動・終端の根拠にしない。不正・観測不能を成功にしない。 |
| 取消 | 要求を記録 → Coordinatorへ通知 → 未使用許可失効・Process停止・資源回収を観測 → 上位状態保存。実行中の試行の取消は開始者本人に限らず同じリポジトリの書込み権限者が要求でき、取消先は参照・ディレクトリの実体・`repositoryId` で照合する | cancel要求、Promise解決、Transport切断をcancelledの根拠にしない。保存不明とcleanup不明を別軸に残す。 |
| 親Process喪失 | fresh Owner観測とexact未解決参照で再入場する | PIDや経過時間だけでOwnerを奪取しない。旧Attemptを再実行せず、通常受付は回復確定後に別Identityで行う。 |
| 終了 | 下位の終了観測、Primary Failure、cleanup、上位保存結果を別々に確定する | cleanup失敗で最初の失敗を上書きしない。終了通知だけでQueue・Lease・slotを解放しない。 |

分割保存の引渡し後、認可が有効なうちに回収のための確認を結び付け、Host作成にはまだ着手していない場合、元の保存先と実行枠を照合して終端を保存し、実行枠を解放する。取消信号が届いていれば `cancelled`、それ以外は `failed` とし、失効した呼出元には結果や回復参照を返さない。回収のための確認を結び付ける前に失効した場合は、既存の未確定の終端処理で元の実行枠を保全し、終端確定や回収済みとは扱わない。

通常の試行では、引渡しの後、Hostを作る前に[Docker環境の通常起動](../docker-isolation/01_Architecture.md#停止を伴わない通常起動)を一度呼ぶ。受付時の認可に基づき、起動の境界では取消・現在の実行先・元の実行枠を確認する。起動待ちに短期保存ロックを持ち越さない。Dockerが利用可能になった後に本人を再確認し、別の待機を挟まず実行先と実行枠を再確認してHostを作る。

利用可能にならなかった場合は下位の固定理由で止め、利用可能でも現在の境界が成立しなければ `docker_environment_start_boundary_unconfirmed` で止める。認可を失った呼出元には詳細を開示しない。いずれもHostは作らず、上記の既存の終端処理を使う。Docker側の後片付けが未確認、または起動要求を未発行と確認できないときは、Taskの終端と別に手動確認が必要とする。この処置に新しい回復IDは作らない。Doctorと明示回復は環境を勝手に変えないよう、通常起動の対象にしない。

Dockerの開始記録・途中記録・Home解放の保存では、[実行モデルの短期ロック待ち](../execution-model/03_Repository_Storage.md#分割保存)を使う。短期ロックは待つ前に放し、開始記録は最初に組み立てた内容、途中記録とHome解放は元の通知と保存版を使う。発行前の通知は保存が確定するまで外部操作へ進めない。発行済み資源の受領・回収とHome解放の保存は利用者の取消で中断せず、Home解放の保存が確定するまで次段階の起動やHost清掃へ進まない。版の衝突、認可失効、書込み・解放の結果不明は短期競合として再試行しない。

試行内のDocker開始記録は、未保存、保存中、保存確定、結果不明を区別する。書込み前の拒否が確定した場合だけ元の段階に戻す。結果不明は未保存に戻さず、元の回復参照を維持する。保存確定だけではExecutorを起動できず、元の作業領域と、Task定義と改訂の固定が有効かどうかを再確認する。起動前の読戻しで結果不明になった場合は、その確認結果を元の記録に対応付け、起動しない。

試行は、処理中の段階と、その段階に必要な元の情報を一組（`AttemptRun`）として保持する。段階間の移行で、試行IDや実行枠を取り直さない。

| 段階 | 外部への効果 | 後始末・終端 | 実行枠 |
| --- | --- | --- | --- |
| 引渡し済み → 本人確認済み | 起動境界を確認してDockerの利用を待つ。本人の再確認は待機後に行う | Hostが未発行なら、その事実を使って失敗・取消を確定する。確かめられない場合は保全する | 保持 |
| Host作成着手 → Host作成済み → マウント着手 → マウント確定 | 元の実行先へHostとマウントを一度だけ結び付ける | 着手前の拒否と着手後の不明を区別する。Dockerが未発行なら、Hostだけを清掃して終端へ進む | 保持 |
| Docker開始記録の保存 → 起動準備・受付 → 編集・レビュー・是正・再レビュー | 最初の開始記録と最新の保存版を区別する。同じ準備から二度起動せず、開始通知の接続とExecutorによる受付を区別する | 取消は元の受付を確認した制御先へ一度だけ届ける。記録不明・観測不能では起動しない | 保持 |
| 実行資源の回収 → 段階のHome解放 | 同じ通知と保存版から回収結果を記録する | Home解放が確定してから、次のレビュー・是正の起動またはHost清掃へ進む。同じレビュー結果からの是正の使用は一度に限る | 段階間も保持 |
| Host清掃済み → Docker終端確定 | Hostを清掃し、元のDocker終端を確定する | 清掃済みの段階はマウントと物理Hostの回復参照を持たない。読戻しに使う元の完了だけを残し、清掃をやり直さない | 保持 |
| 試行保存済み、または保全 | 元の結果を保存する。継続判断待ちの保存も含む | 終端保存が確定しないときは元の試行を保全する。回復参照は未解決のDocker、未回収のHost、試行終端の順。認可失効は後始末を止めず、参照の公開だけを止める | 確定時に解放、不明なら保全 |

Dockerの保存応答には現在の保存版との照合を保持し、新しい保存応答で前のものを失効させる。終結用の参照には元の通知、Home解放の保存結果、終端の状態を保持する。いずれも複製した応答では代用できない。Hostは次の段階の開始記録を保存する間、前段階のHome解放をHost清掃の根拠に使わない。保存しなかったことを確認できる拒否では前段の解放を復元し、保存が不明なときは復元しない。これらはプロセス内の状態であり、回復と再照会の正本は既存の保存記録とする。

Docker記録が未確認なら、元のHostで受け取った実行モデルの結果を、その処理の未確認結果に保持する。開始記録の再確認で失敗した場合は、以前の成功結果を変えず、今回の確認結果を使う。回復参照は同じHostと現在認可のもとで、元の結果から[保存契約](../execution-model/03_Repository_Storage.md)に従って確認する。結果別の登録表は置かず、複製や公開応答を回復参照の根拠にしない。

試行の終端保存は、短期ロックが競合した場合に限り、直ちに一度確認した後で同じ間隔を使う。サーバーが待機を持つ場合だけ、以後も1秒間隔で、競合が解消するかサーバーが停止するまで元の結果を待ち直す。利用者の取消は終端保存の待機を止めない。確定が不明なDocker終端の読戻しはこの競合待ちと分け、元の終端記録だけを短い猶予で確認する。いずれも起動や清掃をやり直さない。

Objectiveの後続を選ぶための試行ID・実行世代と作業領域の照合は、元の試行が完了として確定したときだけ、その結果から調停へ直接渡す。調停は後続を選ぶ前に、元の作業領域・現在の認可・調停の取消を確かめる。失敗・取消・判断待ち・確定不明から後続を起動せず、単発試行の公開結果に調停用の情報は含めない。

後続の保存を呼び出す前の取消は、待ち直しと新しい受付を止める。保存中に取り消された場合は同じTask・Queueへの登録を閉じ、後続は起動しない。認可や元の保存先が確認できない場合は、保存側の既存の中断・保全および開示の規則に従う。

Coordinator内Executionは技術実行、TaskはAttempt進行の事実をExecution Intelligenceへ記録する。同じEventを両側で再発行せず、現在状態・分析履歴・正式Evidenceの目的と保持Ownerを分ける。

`dispatching` は引渡しが保存された状態で、提供元のプロセス開始を示さない。開始が確認された場合の通知は同じ試行の観測として扱い、Taskの保存状態を更新しない。通知の保証範囲は[Coordinator通知契約](01_Architecture.md#coordinator-task-notification)に従い、制御参照の返却や提供元の内部応答の推測を開始の根拠にしない。終端は資源の回収と元の保存先を確認して確定する。

<a id="work-attempt-independent-review"></a>

#### 分割試行の独立レビュー

CLI・REST・MCP、単発Task・Objective配下のTaskは同じ試行処理を使う。試行の初期準備では `resolveRepositoryTaskSelections` がリポジトリ環境から対象リポジトリの設定を一度受け取り（読取りと技術カタログによる検査はServerが構成モデルで行う）、同じ設定から実行役と独立レビュー役を固定する。別の単発専用の選定入口は持たない。

周回上限には [Repository設定](../configuration-model/01_Architecture.md)の `independentReviewRoundLimit` を使う。試行開始時にリポジトリ環境から受け取り（読取りはServerが構成モデルで行う）、途中の設定変更で進行中の試行や継続判断の追加幅を変更しない。

| 段階 | 次に進む条件 |
|---|---|
| 編集 | 元の実行役の実行と技術回収が確定しており、取消されていないこと。実行役が作業を完了できなかったと報告した（`status: "failed"`）場合は、レビュー・是正へ進めず、同じ試行を `failed` で確定する（下の「実行役の失敗の報告」）。 |
| 独立レビュー | 選んだ作業領域から機密を除いた読取り専用の投影を作れた場合だけ起動する。開始時のレビューは0周。レビュー役への指示では、ファイルを読めない・必要な道具やコマンドを実行できない等で検証できない受入条件を承認させず、`changes_requested` と `verification_defect` の指摘で理由を書かせる（レビュー役の結果に失敗の値は設けない）。 |
| 限定是正と再レビュー | 変更要求・指摘あり・除外なしが揃い、上限内なら同じ実行役で是正する。一回の是正許可は直前のレビューに結び付け、再利用しない。資源の回収確認後に投影を作り直して再レビューし、ここまでで1周と数える。 |
| 継続判断 | 上限（既定3周）に達したら試行を一時停止し、対象Taskの既存の継続判断に未解決の指摘を添える。再開は同じ試行に同じ周回数を追加し、終了の選択は `independent_review_not_approved` で失敗を確定する。この待機中の実行枠とObjectiveの所有権は既存の継続判断と同じ扱いにする。 |
| 最終判断 | 承認は `completed`。変更要求でも指摘がない、または投影から除外されたファイルがある場合は、是正せず `independent_review_not_approved` で失敗にする。試行の終端と判定・指摘件数・周回数を一緒に保存する。Objective配下で失敗した場合は後続を起動せず、調停の所有権を維持する。 |
| 実行役の失敗の報告 | 編集・是正の段で実行役が `failed` を返した場合、その段の技術回収を確定した後、レビューを起動せずに試行を `failed` で確定し、公開理由を `executor_reported_failure` とする。是正の段の場合は、直前のレビューの判定・件数・周回数を一緒に保存する。Objective配下では後続を起動せず、調停の所有権を維持する（他の失敗と同じ。継続はObjectiveの継続から新しい試行を作る）。起動前の失敗理由（`failureReason`）とは別の値で区別する。 |

段階間では同じ試行のWorkspace実行枠を保ち、段階ごとのDocker資源とProvider Homeは回収確認後にだけ引き継ぐ。取消は動作中の段階に届け、後続を起動しない。中断では元の回復参照を引き継ぎ、資源の回収確定前に `interrupted` を保存しない。段階の終端記録だけを試行全体の終了根拠にしない。代役を使った[段階接続の試験](../../../40_Develop/coordinator/tests/integration/work-attempt-execution.contract.test.ts)は、同じ試行での限定是正・再レビュー、継続判断の追加周回と終了を確認する。全段階の回復と実Provider・実Dockerの確認結果は[変更記録](../../../99_Roadmap/Changes/CHG-000082/change.md)で区別する。

実行役の失敗の報告はAIの自己申告であり、それだけで道具の故障や作業領域の状態を確定しない。理由の本文（`summary`）はAIが書いた文字列として扱い、既存の機密検査（`containsRecognizedSecretMaterial`）と制御文字の検査を通った場合だけ試行に保存する。通らない場合は報告の事実だけを保存し、本文は保存しない。保存した本文は、レビューの本文と同じく認可済みの個別・最新照会（`executorFailureDetails`）だけに返し、一覧・調停進捗・実行診断・活動履歴には流さない。保存側は、同じ試行の最後の段階が失敗を報告した編集段であることと本文のHashを、同じプロセスでDocker段階の終端の保存を確定した元の応答に結び付けた照合情報と照らしてから受理する。このHashは永続の技術記録には保存しない（[保存設計](../execution-model/03_Repository_Storage.md)）。生の出力は保存しない。

終端の保存には最後に解放した段階の元参照を使う。古い参照ではHostを回収しない。保存するレビューの判定・指摘件数・周回数は、同じ試行の真正なレビュー終了から導く。同じ完了に結び付いた最後のレビューだけに既存の機密検査を適用し、要約と全指摘が通った場合だけ[試行の本文](../execution-model/03_Repository_Storage.md#分割保存)として渡す。最後の要約だけが機密でも、安全な指摘で継続判断を求められる。本文を通常の実行診断や活動履歴へ流さない。

継続判断をまたぐ再開では、公開の終端要約や人間向けの設問を再実行の入力にしない。既存の判断と同じTask・試行・停止時の起動世代に、検査済みの未解決指摘と周回の続きだけを結び付ける。回答適用後は同じ試行の次の是正へ進み、最初の編集はやり直さない。判断待ちに実行プロセスが残っていない場合は、Serverの再起動だけで待機を失敗や中断に変えない。停止を保存して判断の公開前に中断した場合は、[既存の判断要求](../execution-model/03_Repository_Storage.md#分割保存)で同じ設問の公開だけを補い、再開は回答の適用まで行わない。

停止と回収を確認できた場合、試行の照会は継続判断待ちを非終端結果として返す。同じ開始を再送しても、新しい試行を始めたり判断を適用したりしない。判断の回答・適用はServerの既存操作を使用する。

<a id="activity-read-contract"></a>

### 7.3. 認可済みリポジトリのAI履歴読取り

AI履歴の照会は、認可済みリポジトリ一件のAI実行の各段と試行だけを返す。Task・Objectiveの現在状態は専用の照会を使う。取得による実行・判断・回復・初期化は行わない。

Serverが対象リポジトリと現在の読取り権限を確認し、検証済みのリポジトリ環境をCoordinatorへ渡す。Coordinatorは結果の型・検査・投影を所有し、履歴の保存と読取りはExecution Intelligenceが所有する。Root、資格、ロール、管理の紐付け、自由文の診断は公開結果に含めない。

| 照会 | 規則 | 不成立時の処置 |
|---|---|---|
| 一覧（`listAiHistory`） | 段（実行）を開始時刻の新しい順に `limit`（1〜100）件返す。`cursor` は前頁の `nextCursor`。状態・Provider・Model・役割・期間（`from` 以上 `to` 未満）で絞り込む。続きの有無は `nextCursor` で示し、無言で切り捨てない | 条件・`cursor` の不正は `ai_history_query_invalid`、保存の観測不能・記録の不整合は `ai_history_unavailable`。保存先が未作成なら空の一覧 |
| 詳細（`getAiHistory`） | 試行（Group）の状態・時刻と全段を開始の古い順で返す | 記録が無ければ `null`。IDの不正・観測不能は一覧と同じ |
| 項目 | 役割・周回・Provider・Model・推論量・開始／終了時刻・経過時間・状態・失敗の分類・入力／出力／キャッシュ読取り／キャッシュ書込みのトークン `inputTokens`・`outputTokens`・`cacheReadTokens`・`cacheWriteTokens`、Provider報告の所要時間 `providerDurationMs`、費用 `cost`（いずれもProviderが報告した値だけ、未観測は `null`） | 分類値の形式に合わない値は公開しない |

試行のGroupは、試行がどの経路で終端しても同じ分類で一度だけ閉じる（中断は `blocked`）。経路と分類は[Coordinator詳細](01_Architecture.md)のAI履歴の記述に従う。確定した操作の履歴（結果に取り込みの競合 `conflicted` を含む）はAI履歴と別であり、Serverと実行モデルが記録・照会する（[Workbench Serverの契約](../workbench-server/01_Architecture.md)）。Coordinatorは操作の履歴を記録しない。

複数リポジトリの合成、Projectの相関Hash、集計の入口は持たない。公開入口での認可と取消は[Workbench Serverの契約](../workbench-server/01_Architecture.md)および[MCPの操作](../mcp-server/01_Architecture.md)に従う。

## 8. 構成Root

`template/tools/crdd-server.ts` の管理サブコマンド（`doctor`・`recovery`・`maintenance`・`auth`・`capabilities`・`help`）が、診断・認証・回復・保守をCoordinatorの用途別APIへ接続する。Coordinator自身のCLI入口は撤去した（判断H11）。TaskとObjectiveはRESTとMCPで作成する。Workbenchの実行操作は、登録済みの対象を選び同じServerへ接続する。Coordinatorは上位の通信処理を参照しない。

Taskの作成・試行の受付と結果照会はサーバーが扱う。管理CLIは診断・認証・回復・保守に限り、Taskを受け付けない。試行の取消はサーバーから同じ試行へ届ける。管理CLIの終了や取消の検証は、サーバーによる試行の取消の根拠としない。

```text
Serverの管理CLI（診断・認証・回復・保守） → リポジトリ環境の準備 → Coordinator公開API
REST／MCP → Serverの共通サービス
             ├ 試行の引渡し・実行／調停／判断 → リポジトリ環境の準備 → Coordinator公開API
             └ 照会・定義や作業領域の操作 → 実行モデル／Version Control
Coordinator → 実行モデル・Executor・AI Adapter・Docker隔離
```

Coordinatorは必要な下位公開APIを既存Ownerで構成する。Transport、外部端末、認可済み利用側の配送は各入口が所有し、独立常駐Serverや余計なLauncherは追加しない。CLI／MCPの入力・出力と取消契約は維持する。

## 9. 移行と検証

初回の書込みは、現行の分割保存がなければ通常の初回準備を行う。単発Taskの受付は、同じTaskに未完了の試行があれば `task_in_use` で拒否する。Objectiveの調停を一時停止から戻す操作は別である。旧保存は製品が検出・変換せず、必要な引継ぎは[切替手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

単体試験は状態と判定、結合試験は所有者間の接続と実ファイル、総合試験はCLI／MCP stdio／RESTの公開入口を確認する。正常だけでなく、判断待ち、取消、現在認可の失効、対象の不一致、回収不明、同じ回復参照による再入場、保存の競合や観測不能を含める。試験台帳はCoordinator変更からServer、Workbench、下位技術所有者、実行知の利用側を逆向きに選択する。

## 10. 完成境界

Package作成、純粋な判定の試験合格または安全な拒否だけでは再編完了としない。公開APIの実装接続、全利用側、CLI／MCP stdio・HTTP回帰、状態・Authority・Recoveryの意味保持、下位からの逆依存0、内部Path参照0および独立レビューが揃った場合だけ完成とする。詳細設計固定、Source移管、全回帰、未署名固定入口・必要Artifact・現在許可・実Provider境界の通過を別Gateで判定する。

## 11. Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | 公開入口と実行、保存、OS観測の違いが存在する。 | Transport差は各Server、Provider差はAI Adapter、OS差は既存技術Ownerの用途固定Node.js処理へ閉じる。Coordinatorは公開結果を解釈する。 | 純粋な判定は具象Runtime、Transport、OS、保存方式を知らない。 | 個別入口だけがAuthorityや結果意味を変更する。 | `coordinator.public-application` |
| Common Contract | Required | 複数入口が同じObjective・判断・状態操作を利用する。 | REST・MCPは共通サービスから、操作に応じて同じ所有者の公開操作へ接続する。試行の引渡しと実行はCoordinator、照会・定義・作業領域は§8の接続に従う。 | 共通契約のためだけに汎用の接続層を作らない。 | 入口ごとに認可・完了・再試行・回復の意味が変わる。 | `coordinator.public-application`<br>`coordinator.task-lifecycle`<br>`coordinator.acceptance-decision` |
| Creation／Selection | Required | Objective要求の分類・明示選択、Authorityと現在状態の照合が必要である。 | Coordinatorは初回だけRepository設定から役割別選定を固定し、後続の受付は保存値との相関を検査する。下位の技術五項目・実Home排他・開始／取消は各Ownerで評価する。 | 任意Adapterを本番から注入せず、読取り操作から実行能力を構成しない。 | 入力が黙って別選定へ畳まれるか、設定再読で既存選定が変わる。 | `coordinator.public-application` |
| State-dependent Behavior | Required | 保存上の状態と実行中の段階が別に進むため。 | 実行モデルはTask・判断・作業領域の保存と遷移を所有する。Coordinatorは試行内の段階を進め、回収の結果を保存の所有者へつなぐ。 | 下位完了や読取り投影から新しい権限を生成しない。 | 別試行への適用や二重実行、下位の完了からの成果受入推定が起こる。 | `coordinator.task-lifecycle`、`coordinator.acceptance-decision` |
| Composition／Recursion | Required | Objectiveが所属Taskの依存と停止条件を調停する。 | 所属Taskを同じ作業領域で引き渡す。Milestoneはロードマップ上の区切りであり、実行の親ではない。 | Taskの完了をObjectiveの成果受入へ自動昇格せず、循環依存を作らない。 | 一部のTaskの完了をObjective全体の完成と誤認する。 | `coordinator.task-lifecycle`、`coordinator.acceptance-decision` |
| Lifecycle Ownership | Required | 実行プロセスが終わっても、判断・回復の責務が残るため。 | 試行、作業領域の待ち行列と実行枠、判断、回復記録はそれぞれの所有者へ置く。実行中は同じ試行IDと起動世代を照合する。 | 所有者の喪失や認可の失効だけでは完了にせず、回収・保存・実行枠の確認が不明なら元の義務を保全する。 | 別試行の資源を回収したり、同じ試行への再入場に必要な参照を失ったりする。 | `coordinator.task-lifecycle` |
| External Boundary | Required | 実行、保存、OS、採用の境界が存在する。 | 下位Ownerの公開APIを直接呼び、待機前後で結合・Authority・結果・cleanupを再検査する。 | 下位は上位Authorityを生成せず、通知を上位保存確定へ昇格しない。 | OS／Transport／Provider固有の都合が状態契約を変える。 | `coordinator.public-application` |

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
