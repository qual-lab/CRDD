# MCP Transportアーキテクチャ

## CRDD Server共通操作への接続

既存MCP入口はToolとstdio／Streamable HTTPの契約を維持する。[CRDD Serverの標準入口](../../Definitions/ARCH-000012/architecture_definition.md#crdd-server共通入口の公開契約)に非秘密配置設定とTopic／Meetingの操作対象構成を委譲し、MCPへの認証・Tool入力検査・応答分類はTransportとToolのOwnerに残す。許可集合を要求間で再利用しない。

接続時の `server/discover` では、公式SDKの `instructions` に、構成済みの作業管理・試行・レビュー中の継続判断・Git操作の流れを案内する。Git操作の案内は、ステージ・コミット、取り込み（`workspaceId` が取り込み先、`sourceWorkspaceId` が取り込み元）、上流の取得とプル（外部と通信するため依頼されたときだけ使い、自動で再送しない）、子の一覧・取得・展開・追加・版の切替え・外す（子の作業ツリーと手元のコピーを一緒に消す）、取り込み・プル・コミットで宣言から外れた子の整理（`retiredSubmodules`）、子の版を切り替えた後の手順（親で子のパスをステージ・コミットし、親側の手直しは同じ作業領域の通常の単発Task（追従Task）で行う）、送信を含む。ツール名は公開操作の定義を参照する。送信は、共有では現在の本人のGitホスト資格で登録済みの送信先へ送り、単体では1回の呼出しで作業領域の上流（同名の上流ブランチ）へ送り、依頼されたときだけ使うと案内する。共有でアクセス管理が構成されている場合だけ、`crdd.get_current_access`（現在の本人・権限・Gitホスト連携の確認。単体にはない）を案内し、単体では案内しない。案内は秘密を持たない固定文であり、リポジトリの参照、権限の付与、試行・外部送信の発行は行わない。共有では従来どおり認証の通過後に応答する。

作業領域どうしの取り込みは `crdd.merge_workspace` を使う。リポジトリ、取り込み先の `workspaceId`、取り込み元の `sourceWorkspaceId` とその先端の `sourceCommit` を指定する。HTTPと同様に競合時は待機・自動再送せず停止する。ToolはStage・Commit・Pushを発行せず、Task完了から自動で取り込まない。取り込み先・認可と結果確認は[Workbench Serverのマージ契約](../workbench-server/01_Architecture.md)と共通とする。

共有MCPの組込みOAuthでは、発行側がインスタンスごとに一つの有界な一時状態を生成・所有する。起動設定はクライアント・署名材料等だけを渡し、新しい発行側は同じ設定でも古い認可状態を引き継がない。検証側は標準のトークン照会を使い、内部状態を直接読まない。リポジトリへの現在認可はアクセス管理が判定し、OAuthの照会結果だけで許可しない。

配布CLIで共有OAuthを起動するには、管理状態の初期設定が完了し、現在の管理者にGoogleの紐付けが一件以上あることを要する。アクセス管理が既存の起動時観測と同じ排他内で確認する。未設定・初期設定途中・観測不能では、認可サーバーとListenerを起動せず、鍵方式へ自動で戻らない。起動時の確認は利用者の現在認可に代わらない。

Git利用では、MCPは認可済みの対象と操作を搬送する。Gitコマンド・事前観測・失敗後の再入場は独自に持たず、[CRDD ServerのGit利用](../workbench-server/01_Architecture.md#server-git-lifecycle)と[Coordinatorの実行・回復境界](../coordinator/01_Architecture.md#coordinator-git-lifecycle)に接続する。

## Objectiveの新規・再開区分

Objectiveの調停とTaskの実行を分ける。Objectiveの開始・継続はObjective IDを、試行の個別照会と取消はTask IDと試行IDを使う。試行の開始はTask IDと作業領域を使う。同じTaskに未完了の試行があれば新しい試行を受け付けず、`isError` の応答で `task_in_use` を返す。受付済みの試行はServerの取り出し役が起動し、実行中や引渡し後に結果が不明な試行は重ねて起動しない。保存と処置はRESTと共通の責務を持つ実装へ委譲し、MCPは独自の台帳や自動再送を持たない。試行照会とObjective進捗は、RESTと同じく、回収未確認の `executionObservation: "interrupted"` と回収後に確定した終端の `outcome: "interrupted"` を区別する。

設定済みのローカル・共有入口は、計画をCoordinatorの正式なObjective受付に一度だけ渡す。受付成功時に限りServerが対象を選び、現在認可と必要なWorkspace観測を行う。機密検査などの待機後は、取消確認・現在認可・Workspace観測を実行直前に続けて行う。応答の公開前にも共有認可を再確認する。不正計画は対象の選択や保存へ進まない。

保存境界の公開Runtime停止は、既存の単純停止と`recoveryIds`を持つ閉形式を区別して捕捉する。後者は密な文字列配列・ID文法・一意性を検査し、IDありでは`unknown`・回収未確認・明示対応必要を必須とする。新しいkindを推測しない。ObjectiveのTask回復IDと義務の集合一致、Process再起動・投影相関の検査は変更しない。

## 実Objective結果のWorkspace観測搬送 — 2026-11-14

runtime-activity-adapter ITは、実Coordinator受付・保存・有限Providerから返った二TaskのWorkspace観測を、実MCP結果Parserへ一続きで接続する。合成Projectionへの差替えで代用せず、全観測・Git HEAD不変・Queue状態の確認を維持する。実Git／保存の共通準備とexact Root清掃は下位Coの既存workspace-surface fixtureを一意に使い、MCPへ構築規則を複製しない。この限定試験は実AI・Docker・公開MCP Process E2Eの成立ではない。

## 配布入口のSource接続検査 — 2026-11-14

既存のruntime-activity-adapter ITは、開始済みReaderの終了待機に加えて、配布MCP入口がCoordinator公開Rootへ直接接続するSource検査を所有する。PRL-IT-012の既存義務から移管し、対象Pathと一致条件を変更しない。この読取りだけの確認は実MCP疎通・認可・Reader完了の検証と区別する。

## 公開MCP実行の検証Tool所有 — 2026-11-14

公開MCPの実Provider検証はMCP側が所有する。分割保存では、通信の応答と、同じTask試行の実行・資源回収・再入場を別々に確認する。旧スナップショット用の検証脚本は現行入口には接続せず、結果を現在の実環境検証に流用しない。Coordinatorは下位の業務実行を担当し、MCPの公開結果の解析には依存しない。

Reportの契約ID・改訂13・試験対象Repositoryの固定marker Path・取消／回復順序と期限は維持する。CoordinatorはSource観測と開発計測の入口を持たない（旧`scripts/benchmark.ts`は撤去）。検証記録に残るSource観測のScopeは過去結果の投影としてだけ読み、新しいSource観測をMCPで組み立てない。旧Hashを補完・変換しない。正本は[Coordinator設計](../coordinator/01_Architecture.md)とする。性能の開発計測は[MCP Serverの手順](../../../19_Workflows/04_MCP_Server.md#http-apiとmcp-stdioの性能計測)を使う。公開にはHashと非秘密の改訂情報だけを返し、内部実体情報・Source本文は返さない。新規Objectiveを構築する検証Tool自身が`operation: "start"`を明示し、受付側に省略補完を追加しない。

有限試験は起動対象の代役と固定Node子を使い、実Provider検証の実行経路は起動しない。ただし、Import解決と処置前拒否の確認では、不正引数だけを付けた新品Node Processで正式入口を起動する。検証未開始・MCP子未開始の既存拒否結果と終了を確認し、この起動確認や合成値のScope検査を実AI・実Dockerの成立へ拡張しない。

## 3モデル分離への接続 — 2026-11-12

MCPはdocument-model／execution-model／configuration-modelを各操作のOwnerとして個別利用し、Model間のFacadeを設けない。AM RootはAM正本型を参照し、文書の期待値は3Identityへ投影する。生JSONの重複キー拒否と通信・操作ごとの閉じたスキーマ検査は既存Transport／入力処理へ局所化し、設定不正を非履歴Query／Recovery全体の停止へ広げない。

移管後の限定回帰・独立確認は実施中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。保存Schema・Path・Lock・既存の公開失敗情報を変更したとは扱わない。

## 回復結果の集合搬送 — 2026-11-12

Coordinatorの正常な回復ID／義務の集合は、公開結果の捕捉で独自128件上限を設けず全件返す。個々のID形式、義務種別、未知field・Getter／Proxy拒否、一意性、両集合のexact対応と結果のCleanup／Effect相関は維持する。これは結果DTOの件数拒否の撤去であり、MCP受信量・Tool要求Schema・認証／認可の拡大ではない。

## 判断の保存と適用

`crdd.request_decision`、`crdd.answer_decision`、`crdd.apply_decision`、`crdd.close_decision` はRESTと同じ分割保存の判断を扱う。要求にはリポジトリ・対象・根拠の試行・質問を指定し、回答・適用・閉鎖には保存済みの判断IDを使う。元の起動世代はServerが保存済みの試行から確定する。回答だけでは実行を再開せず、初回適用で再開を受け付けた場合だけ同じ試行を引き渡す。適用済みの再送では実行を再発行しない。現在の本人と認可を基準に結果を公開する。

分割保存の `crdd.list_decisions` と `crdd.get_decision` は読取り専用で、RESTのリポジトリ直下の判断一覧・個別取得と同じ結果を返す。対象の指定、状態、ページングの意味、本人以外の個別取得を不存在と区別しない規則も共通とする。内部の起動世代や適用IDはTool結果に含めない。

`crdd.request_decision` では、継続判断は停止した試行のTaskに付ける。Objective配下の試行でも対象はTaskで、`basis.taskId` は対象のTask IDと一致する。独立レビュー上限のために停止した試行では、RESTと同じく、元の回答者が同じTask・試行を指定すると現在の停止に保存された判断と設問を返す。入力の設問で置き換えず、前の周の判断は再度開かない。Objectiveに要求できる判断は成果受入だけとする。

## Core実行依頼定義の直接接続 — 2026-10-28

配布入口 `template/tools/crdd-server.ts` は、単体stdioと共有HTTPで、Taskの実行試行の受付・照会・取消と、Objective実行・判断送信・実行状態照会を提供する。単体は起動リポジトリとローカル主体、共有は明示された `repositoryId` に対する開発権限と、MCP OAuthトークンに結び付いたアクセス管理上の主体を使う。Nodeの既存24.12.0下限は当入口の現在プロセスで検査し、Coordinator診断の読込みを必要としない。

分割保存によるObjectiveの開始Tool `crdd.start_objective` は、リポジトリ・Objective・Workspaceを指定し、先頭Taskの待機行列登録だけを結果に返す。読取り専用の `crdd.get_objective_progress` は、同じ対象の現在の調停と各Task試行をHTTPと同じ形で返す。旧Objective経路の状態照会・判断操作や、単発試行の再開を分割Objectiveへ流用しない。`crdd.cancel_work_attempt` は現在実行中のObjective配下の試行にも使える。別のTaskや同じ試行の古い起動への通知を、新しい起動へ届けない。

`crdd.pause_objective` はリポジトリとObjectiveのみを指定し、HTTPと同じ権限で新しいTaskの引渡しを一時停止する。引渡し済みのAttemptと待機順は変えない。

`crdd.resume_objective` は同じ項目で継続を受け付ける。元の調停と末尾を使用し、先頭からはやり直さない。成功の結果は受付のみを示し、進捗ToolがTaskの状態を返す。

`crdd.end_objective` は `repositoryId` と `objectiveId` だけを受け、HTTPの明示終了と同じ結果を返す。今回の試行に未完了がなければ作業領域の論理所有を解放する。試行の取消、結果の書換え、成果の達成・受入判断は行わない。確認不能を成功にせず、元の回復参照は現在認可の範囲に限る。

Objective配下の失敗・取消・中断で終端確定した末尾のやり直しは `crdd.resume_objective` で受け付ける。HTTPと同じ調停処理で末尾を特定し、同じ作業領域に新しい試行を登録する。回収未確認の中断観測だけでは継続しない。結果は進捗で確認する。単発Taskのやり直しは `crdd.start_work_attempt` で新しい試行を開始する。

読取り専用の `crdd.list_workspaces` は、同じリポジトリ認可で、実行先として指定するWorkspace IDと表示名の一覧を取得する。任意の `limit`・`cursor` と結果はRESTの `GET …/workspaces` にそろえ、保存方式がまだ作られていないと確認できる場合だけ、準備せずDirectだけの一覧を返す。`crdd.create_workspace` はRESTと同じ条件で、最初の独立作業領域の登録時に必要な保存先を準備する。旧Queue一覧や実行可否は返さない。

`crdd.get_workspace` はDirect・IsolationのIDと表示名、`crdd.update_workspace` は同じ対象の表示名だけを扱う。作業ツリーや待機行列は更新しない。改名時に作業領域の実行枠が使用中か、破棄中なら同じ理由で拒否する。

登録済みのDirect・Isolationの変更は、読取り専用の `crdd.list_workspace_changes` と `crdd.get_workspace_diff` で確認する。DirectはWorkspace IDに `direct` を指定する。差分にはリポジトリ、Workspace、相対パス、`working` または `committed` を指定する。比較基準と応答はRESTと共通で、Directは未コミット分を自身のHEADと比較する。認可や観測を確認できないときはファイル情報を返さない。

`crdd.merge_workspace` はリポジトリ、取り込み先と取り込み元のWorkspace、取り込む `sourceCommit` を指定して、RESTと同じ通常のGitマージを行う。未コミットの変更は取り込まず、競合は取り込み先の作業ツリーに残す。競合を単発Taskで直す場合も通常の `crdd.start_work_attempt` を使う。Objectiveに属するTaskでは開始できない。解消後は競合していたファイルをステージし、通常のコミットでマージを確定する。マージで宣言から外れた子は、このコミットの成功後に整理され、`crdd.commit_workspace` の結果の `retiredSubmodules` で返る。

`crdd.stage_workspace_files` と `crdd.unstage_workspace_files` は、リポジトリ・作業領域・相対パス `path` を指定して、RESTと同じGitインデックス操作を行う。対象は `direct` または登録済みIsolationとし、コミットやプッシュは行わない。

`crdd.list_tasks` はリポジトリを指定し、Task IDと所属ObjectiveのIDを返す。既定20件・最大50件で、`continuation` を次の `cursor` に使う。定義本文・試行・待機行列は含めない。認可と保存観測は同じRESTの一覧と共通とする。

Task・Objectiveの一覧は、作成途中の行と観測できない確定済み行を区別する。どちらの通信入口も[実行モデルの一覧規則](../execution-model/03_Repository_Storage.md)に従う。

分割保存の `crdd.list_objectives`、`crdd.create_objective`、`crdd.create_task`、`crdd.get_objective`、`crdd.get_task` は、RESTと同じ保存操作・定義項目・認可・公開結果を使う。作成Toolは対象リポジトリ・表示名 `title`・定義値を受け取り、採番したUUIDを返す。呼出側が作成IDを指定する入口はない。照会・変更・削除はそのUUIDで対象を指定し、タイトルの重複を許す。保存先は最初のObjective・単発Task作成が必要に応じて準備する。作成では現在の書込み認可、一覧と個別取得では現在の読取り認可が必要で、結果の公開前にも確認する。Objective一覧のカーソルと件数はRESTと同じで、旧計画・Queue IDを入力に取らない。

`crdd.update_objective` と `crdd.update_task` は対象IDと `definition` の部分更新を受け付ける。ID・所属・Graph・試行・Queueは変更せず、使用中の定義はRESTと同じ理由 `definition_in_use` で拒否する。

ObjectiveとTaskの一覧はRESTと同じ `milestoneId` を受け取る。省略時は全件、版ラベルはObjectiveの保存値との一致、`none` は未割当だけとし、`current` は拒否する。Taskは所属Objectiveの値を使い、絞り込みはページ分割の前に行う。版ラベルの登録・更新はObjectiveだけで行い、`definition.milestoneId` の部分更新時の `null` は割当解除を表す。

ロードマップの版は `crdd.list_milestones` と `crdd.get_milestone` で照会する。リポジトリを明示し、個別取得では `milestoneId` に版ラベルまたは `current` を指定する。`current` はロードマップの現在指定を読む。リリース計画は指定と対象IDが一致するときだけ応答に含める。RESTと同じ権限・データで照会し、読めない場合を空の一覧に置き換えない。

`crdd.get_workspace_diff` はRESTと同じ作業領域の差分を返す。`staging` はステージ済み差分と未ステージ差分、`working` は現在HEAD基準の正味、`committed` はIsolationのコミット済み差分を表す。未追跡ファイルの本文は返さない。単体では、Workbench・REST・MCPのいずれも、Objective・Task・試行・判断・作業領域の操作（読取り・書込みとも）にManifestとローカルGitのメールを求める。ない場合、MCPは `{status:"blocked", reason}` で `repository_manifest_missing` または `git_principal_unavailable` を返す。

定義の受信量は通信の制約として別に扱う。MCPはJSON-RPCメッセージ全体128KiBを上限とし、RESTの分割定義のJSON本文4MiBとは異なる。

`crdd.create_workspace` と `crdd.delete_workspace` は、RESTと同じ作業領域の作成・削除を同じ書込み認可で呼ぶ。作成は新しい作業領域のID・表示名・基点のブランチとコミットを受け付け、同じIDが削除中なら拒否する。削除は指定IDの独立作業領域を未コミット変更ごと消す。Direct、旧Queue ID、Project IDは指定しない。拒否と結果不明は `isError: true` と共通の固定理由で返し、現行の認可を失った呼出元へ内部パスや回復参照は返さない。

登録が途中で止まった作業領域も、[保存設計](../execution-model/03_Repository_Storage.md)に従い対象を確認できれば `crdd.delete_workspace` で破棄できる。破棄自体が中断したときは同じ `repositoryId` と `workspaceId` で明示的に再送する。いずれもRESTのDELETEと同じ処理を使い、残存ロックの回収や自動再送は行わない。

Task試行のToolは `transport/mcp.ts` が持ち、実行はRESTと同じServer所有者へ渡す。受付はQueueへの保存確定までを表し、Tool応答後のSDK終了やJSON-RPCの取消をTask取消に変えない。明示取消は同じTask・Attemptに限り、実行中は通知と停止確定を区別する。Tool結果の本人・対象は公開直前にも確認する。

Objectiveの個別取得・進捗、Taskの個別取得、個別・最新の試行取得で返す `availableActions` はRESTと共通とする。保存状態と、本人・対象・試行を照合した実行の状態から案内できる操作を含め、書込み不可なら空配列とする。Taskの `start` は作業領域を指定する前の新規試行の案内であり、試行の `start` は観測時点で待機中の同じ試行の引渡しを案内する。開始要求はその時点での認可、状態、作業領域を確認し、そのときに同じ試行の引渡しか新規開始かを決める。

Task・Objectiveの `rename` は既存の更新Toolに `title` だけを渡す操作、`update` は `definition` を含む操作を指す。本文だけが使用中であれば、改名の案内は残る。削除の案内である `delete` も、[RESTと同じ前提確認](../workbench-server/01_Architecture.md)を使う。案内によって認可や受付を予約することはない。

`crdd.get_work_attempt` と `crdd.get_latest_work_attempt` は、終端の試行に保存された最後のレビューの要約と指摘を、現在の読取り認可に従って `reviewDetails` に返す。成功結果の出力スキーマは `transport/catalog.ts` で[公開HTTP契約](../workbench-server/01_Architecture.md#work-attempt-review-details)と共用し、本文を返さない条件も同じとする。Objective進捗は判定・指摘件数・周回数だけを返す。

実行を引き継ぐ管理機能が未構成でも、定義・試行の公開Tool集合は同じとする。起動を伴う操作はHTTPと同じ保存前の拒否を返す。保存済みの新しい試行を引渡し登録できなかった場合は、公開可能なら元の受付結果と同じ試行IDを返す。

RESTとMCPに公開する同じ業務操作では、入力の意味・既定値・対象認可・状態遷移・公開結果を共用する。状態競合・観測不能について処置に使える詳細があるときは、認可済みの同じ固定理由と公開可能な回復情報を、RESTは `details`、MCPは失敗したToolの結果に載せる。試行だけでなく、Task・Workspace登録の一覧と登録済み作業領域の変更・差分にも適用する。通信形式の検査・要求の取消と、公開時の認可失効は、この変換の前に処理する。

対象と本人の解決はRESTと共用する。観測不能を権限がないという確定結果にせず、調停の内部完了も今回の受付・照会の成功に読み替えない。

試行の公開直前の現在認可もRESTと共用する。受付済みかどうかを示せない場合は、元の結果や回復参照を公開せず、詳細のない確認不能のTool結果を返す。要求の取消は別に扱う。

MCPの起動・discover・Tool一覧はCoordinator／Executorを読み込まない。判断・Task試行・作業領域のToolは `transport/mcp.ts` からHTTPと共通の業務操作へ接続する。待機後は取消を確認し、現在の主体とリポジトリを下位操作へ結び付ける。調停・試行の実行を受け付けた後はServerが引き継ぎ、Tool応答は実行の完了まで待たない。業務操作を読み込めない場合は、その呼出しだけ非開示の失敗とし、別の実行経路へ切り替えない。

共有では `repositoryId` をMCP受付で分離し、アクセス管理が確認した本人の紐付け・登録先と、Gitホストにおける本人の実効権限を要求のProjectに結び付ける。状態照会は読み取り、判断・開始・再開・取消は書き込みの許可を確認する。同じ対象を処置前と公開前に再確認し、対象不明に起動Repositoryや旧認可を代用しない。開始済みの共有Objectiveは、受付資格の寿命とは分けて[共通の実行受付](../workbench-server/01_Architecture.md)が監視する。失効や取消要求から、既に行った処置の巻戻しや回復完了を推定しない。

判断の要求・回答・適用・閉鎖、Objectiveの調停とTask試行、実行定義、認可済みプロジェクト一覧は、対応するHTTP APIと同じ業務操作へつなぐ。対象・主体の確認、Coordinatorへの委譲、応答公開前の再確認を二重実装しない。通信上の入力・認証・要求取消とJSON-RPC応答はMCPの責務とする。利用者とリポジトリの管理一覧・書込みはWorkbenchのHTTPに限る。

Objective・Taskの定義、試行、判断のツール名・説明と入力の形は、HTTPと同じ `transport/catalog.ts` の操作表を参照する。MCPはそこで選んだ操作を既存の業務処理へ渡し、ツール名の並びから認可や回復の可否を推定しない。OpenAPIも同じ操作表の説明・入出力・失敗定義を使う。MCPの入口は、操作表やサービスを経由してもREST受付・OpenAPI配信を読み込まない。

公開ツールの固定スキーマは、Serverの起動時にSDKへ登録できる形へ変換する。要求ごとに同じ変換をやり直さず、公開名・説明などの固定情報だけを使い回す。誰にどの操作を出すか、現在の主体・対象・認可は要求ごとに確認し、共有しない。マイルストーンの一覧・個別取得は `transport/catalog.ts` の公開定義をHTTPと共用する。`current` は個別取得の入力であり、別ツールは置かない。

単体MCPのAI履歴・マイルストーン・Topic／Meetingは、[Workbench Serverの単体の認可](../workbench-server/01_Architecture.md)と同じManifest・Gitのメールを確認する。本文の `PROJECT_CONTEXT.md` では認可を代用しない。AI履歴の対象を省略した場合も、起動リポジトリのManifestから対象を確定する。

作業領域のツール名・入力の形・説明は `transport/catalog.ts` の操作表でHTTPと共用する。 `transport/mcp.ts` は、ツールを `service/workspace.ts`・`service/git.ts`・`service/submodule.ts` の共通操作へ接続する。登録先と本人のGitホスト権限・実体の再照合はHTTPと同じ `session/access.ts` を使う。Pushの入力は両配置で同じだが、単体では送信の確認案内、共有では本人の資格による登録済み上流への送信であり、一覧の説明と注記にも区別を反映する。取消・エラー応答は通信側、作業領域の操作・Git処置の調停はServer、記録・状態遷移はExecution Modelが担当する。

MCPはHTTPと同じ実行定義の受付を経由する。Objective・Taskの一覧・登録・個別取得・部分更新・削除は分割保存を使う。`crdd.delete_objective` と `crdd.delete_task` は `repositoryId` と対象IDだけを受け付け、成功時は対象IDを返す。拒否・結果不明はRESTと同じ理由または回復参照をTool結果として返す。共有では本人とGitホストの実効権限を確認し、GitHubではAppの権限も確認する。外部照会は保存ロックの前に完了し、結果は現在の接続と対象を再確認した後に返す。

中断したObjectiveの削除も `crdd.delete_objective` を使い、対象IDだけを指定する。応答が失われた場合は先に `crdd.list_objectives` を確認する。削除中の行は現在の書込み権限を持つ利用側だけに、`objectiveId` と `deleting: true` を返す。対象の有無と削除中の印の扱いはRESTと同じで、同じIDを再登録した後の要求は現在の対象に作用する。

応答はDomain結果を`structuredContent`と表示用textへ同じ内容で搬送する。unknown、競合、公開可能なexact回復参照を保持し、通信失敗を無保存又は再送許可に変換しない。独立する定義・照会系Toolの動作と、実行系Toolの呼出し・結果を別々に確認する。実Provider検証Toolは同じ配布入口を `--mcp-stdio` で起動する。

## Core API接続の目標 — 2026-10-27

定義・判断のToolは[実行モデルの公開契約](../execution-model/01_Architecture.md#public-api)に接続する。MCPは確認済みのリポジトリと現在の主体・操作認可を別々に確認し、Host専用情報をTool入力から再構成しない。定義・照会だけの操作ではProviderやDockerを起動しない。試行を受け付けるToolと完了状態の照会は分け、Transport以外の処理はHTTPと共通とする。

## 公式SDK移行の実装境界 — 2026-10-20

### Coordinator統合後の通信名 — 2026-10-22

Taskの状態照会は `crdd.get_work_attempt` または `crdd.get_latest_work_attempt` に接続する。照会と調停・試行の操作は別のToolとし、対象や実行条件を推定して補完しない。

MCP内部の診断reasonは`mcp_*`へ統一する。ただし、Coordinatorから返る保存契約・Task結果reasonは別の移行単位として維持する。旧通信名の撤去は、保存Schemaや保持中の回復参照を変更する根拠にはしない。

[移行対応表](../../../99_Roadmap/Changes/CHG-000082/mcp-server-sdk-structure.md)に従い、ProtocolとTransportを公式SDK v2へ移す。固定依存はServer `2.3.1`、Node HTTP接続`2.1.1`。AMのSource・公開API・保存・認証・ACLは変更しない。AM内部結果の投影検証はAM自身のUnit、MCPは型付き公開Outcomeの搬送を検査し、内部関数へPackage間deep importしない。

HTTPは公式SDKへ接続する。要求別の認証と受信量・重複キーの検査を経て、標準のJSON-RPC外枠と元のパラメーターをSDK Node接続へ渡す。SDKは対応版と所定のヘッダー一致を確認する。通信の包絡や未登録ToolはProtocolエラー、登録済みToolの引数・実行の失敗はTool結果で返し、JSON-RPC応答全体を二重格納しない。`server/discover` は通信能力の照会だけで、初回接続の確定や保存を行わない。

HTTPとstdioは `server/discover` 方式の対応版を公式SDKに委ね、CRDD独自の版一覧を持たない。v0.22で採用したSDKはこの方式では `2026-07-28` に対応する。旧 `initialize` は有効にしない。SDKの版違い応答は対応版の案内を保ち、版名に見せた任意文字列は返さない。共有HTTPの本番認証はOAuthの一経路とし、合成照会は試験側で構成して同じSDKのBearer検証と要求搬送に接続する。

SDKとの境界再確認（2026-10-21）: Content-Typeの意味判定はSDK公開`isJsonContentType`を使用する。Bearer、Origin、TLS終端Headerのexact相関と重複拒否、生JSONの重複key拒否、fatal UTF-8とbyte上限、公開methodの閉集合、取消・join・no-storeはCRDD側が所有する。CRDDはAcceptと、Tool以外で提示された `Mcp-Name` を確認する。プロトコル版と、SDKが定める必須ヘッダーおよび包絡の一致はSDKが検査する。初回確認保存が存在した切替前の構成とは区別する。

公開Server識別名は`crdd-mcp`とし、要求別SDK Server二経路と応答metadataで同じ内部定数を使う。Tool結果の`crdd-coordinator/...`等の既存契約namespace、Protocol版、Tool名、Release版の判断はこの識別名訂正へ含めない。

通常要求は要求ごとのHandlerと現在ACLを使い、Serverの再利用でPrincipalをcacheしない。SDKの標準Handlerを持つことだけでping、旧Initialize、通知等の公開範囲を拡張しない。stdioでも待機byte総量、逐次意味実行、EOF取消とjoinをSDK接続へ保持する。HTTP接続だけでstdio・Source全移管・旧Router撤去・Client互換の完了とは表示しない。

終了では従来の要求Controllerと未終了処理の集合を使い、SDKの終了だけで下位処理の終了を判断しない。HTTP切断は当該要求の取消をTool callbackへ伝える。ただし、最初のTaskが認可された共有Objectiveは、切断だけを理由に停止しない。Server終了は実行の監督を含め、開始済み処理とSDK資源の回収を待つ。

MCPの内部組立て、Tool登録・配送、共通の要求受付とSDK接続、それらの共用型は `transport/mcp.ts` が所有する。HTTPの搬送は `transport/mcp-http.ts`、標準入出力の搬送は `transport/mcp-stdio.ts` に分ける。OAuth発行と保存は `session/mcp-oauth.ts` と `session/mcp-oauth-store.ts`、MCPの主体の読み取りは `session/access.ts` が担当する。MCPのHTTP入口は、起動側からOriginの共通検査と本文拒否後の接続処理だけを受け取り、REST受付を読み込まない。一度受理したTool名・引数を各操作へ渡す。HTTPとstdioは共通のJSON-RPC形式、一要求のSDK接続、開始済みOwnerを待ってからSDKを閉じる処理を共用する。HTTPのBearer／Originと切断時の非開示、stdioの有界逐次処理・EOF取消・出力完了は区別し、継承型のTransportを追加しない。Task試行、作業領域、Topic／MeetingのToolはHTTPと同じ機能所有元へ接続する。Topic／Meetingの一覧入力不正は文書モデルの結果で判定し、例外の文言と照合しない。

HTTPとstdioでは、SDKが対応版を判定してから、`transport/mcp.ts` の共通受付で受付条件を確認する。`tools/call` のCRDD独自検査は非対応の `params` キーを拒否するところまでとし、`_meta` の型や必須項目はSDKだけが検査する。通常要求の外枠とメタデータの未知キーは使わず、重複キーは `transport/parse-json.ts` が先に拒否する。識別子の入力書式は同じ純粋部品から取得し、RESTと共用する。`tools/list` は現在の認可で得た全件を一度に返し、カーソルを使わず `nextCursor` を発行しない。この取扱いはページ分割するTool自体の引数に適用しない。`createMcpServerFactory` は検査済み要求・現在の取消・開始済み処理の観測先を要求別SDK Serverへ結び付け、外枠を再検査しない。一要求のServerや認可結果は後続要求へ再利用しない。許可済みToolと実行先を公式の `McpServer` へ登録し、公開スキーマの検査はSDK、業務上の整合と実行時の認可は既存の処理が担う。本番Toolの契約試験も同じ受付とFactoryを使う。

RESTのすべての経路をMCPのToolにはしない。AI選定と作業領域のGit状態はWorkbenchのHTTPで提供する。`crdd.commit_workspace` とRESTは、単体・共有ともに作業領域のコミットを同じ処理へ渡す。共有の `crdd.push_workspace` は、RESTと同じく、登録済みのHTTPS `origin` へ本人のGitホスト資格で送信する。単体の `crdd.push_workspace` も送信を実行する。1回の呼出しで、作業領域の上流（同名の上流ブランチ）へRESTの単体送信と同じ処理で送る。送信先の識別（`destinationIdentity`）は入力しない（2026-12-11の判断H7、[Workbench Serverの送信契約](../workbench-server/01_Architecture.md)）。`crdd.fetch_workspace`・`crdd.pull_workspace`・`crdd.add_workspace_submodule`・`crdd.update_workspace_submodule`・`crdd.delete_workspace_submodule`・`crdd.fetch_workspace_submodule` は単体・共有ともにRESTと同じServerの操作へ渡し、拒否の分類もRESTと同じとする。外部と通信し得るToolには `openWorldHint: true`、子を外す操作と取り込み・プルには `destructiveHint` を付ける。`crdd.get_current_access` は共有モードだけで提供する。公開名の総数は69種で、単体モードの一覧は68種、共有モードの一覧は69種となる。相談の会話はMCPクライアントが所有し、Serverは相談用の履歴や専用セッションを持たない。横断Project詳細・変更記録・公開対象文書は画面用であり、MCPには認可済み一覧と指定RepositoryのProject Contextを公開する。

共有のコミットで書込みは許可されても本人の名義を確認できない場合は、`git_commit_identity_unavailable` をTool失敗の理由に返し、コミットしない。

共有のリポジトリ個別Toolは、入力・CRDDログイン確認の後、有効なGitHub連携がないときに `isError: true` と `reason: "git_host_link_required"` を返す。要求のIDや登録の有無によって応答を変えず、GitHubへの権限照会も行わない。リポジトリ横断の一覧は未連携なら従来どおり空を返す。

通常のJSON-RPC要求では、最上位と `_meta` の未知項目と、メソッド別の `params` を区別する。前者は処理に使わない。後者の非対応項目は `-32602` で拒否する。`tools/call` ではSDKの検査後に `_meta` の内容や `clientCapabilities` の必須性を再検査しない。取消通知でも未知のメタデータは無視する。版の照合は維持し、進捗・ログ通知は生成しない。

登録済みToolへ渡す入力はSDKが正規化し、公開スキーマで確認した値とする。SDKが正規化時に捨てる `__proto__` がTool引数の直下にある場合は、登録済みToolを呼び出さず固定の `-32602`／`Invalid params` を返す。通常要求の外枠やメタデータの未知項目はこの特例の対象ではない。スキーマ不適合は `isError: true` と固定文言 `Invalid arguments` で返し、SDKの検査詳細や入力値を公開しない。検査の内部故障や実行中の内部例外も固定のTool失敗に変換する。固定SDKは未登録名をProtocolエラー本文へそのまま入れるため、未登録・権限外は公開一覧と同じ集合に基づいて固定の `-32602`／`Tool unavailable` を返す。認可の結果をキャッシュせず、公開していないToolの存在も区別しない。

認可済みの操作結果はTool結果として返し、操作が非成功なら `isError: true` とする。RESTが同じ結果を `details` で返す場合、構造化Tool結果の中身は同じであり、`reason` が共通の判定鍵となる。RESTの固定コード `error` はMCPに割り当てない。

SDKのスキーマを通ったWork操作で、Git書込みや判断の引数の意味が不正なら、同じ `invalid_request` を `{status:"blocked", reason:"invalid_request"}` のTool失敗として返す。JSON-RPCの包絡やSDKで検出する引数形式の不正とは区別する。作業領域の業務処理は起動時に接続し、接続できない構成では要求を受け付けない。Coordinatorの機密判定は認可済み要求に渡す。判定を確かめられず未発行の場合は `workspace_unavailable` のTool失敗とし、取消や発行後の結果不明とは区別する。

分割保存の書込みで処置を始める前に短期ロックが競合したときは `reason: "lock_contended"` のTool失敗とする。実行中などの状態衝突や元の回復参照を持つ結果不明とは区別する。RESTの `Retry-After` はHTTPの案内であり、Tool結果の項目やMCP通信の失敗には変換しない。

試行の開始・取消、Objectiveの一時停止・終了・再開では、短期ロック競合と状態の衝突のTool失敗の詳細を、同じ操作のREST応答の `details` と揃える。共有MCP HTTPの本文受信枠が埋まった場合は、Toolを呼び出す前の通信エラーとして扱う。

共有OAuthの保護対象メタデータ（Protected Resource Metadata）は、事前に確認した対象と認可サーバーのURLから公式SDKで生成する。対象は `/mcp`、利用できるスコープとヘッダーでのBearer搬送の案内は従来どおりである。公開情報の生成は、トークン照会や現在認可とは別の処理である。組込み認可サーバーの通信・発行・照会は `session/mcp-oauth.ts`、要求で共有する保存部品・同意・失効は `session/mcp-oauth-store.ts` が所有し、保存部品を二重に作らない。

共有HTTPのBearer検証と認証エラー応答は公式SDKに委譲する。Authorizationの重複・余剰語はSDKの解釈前に拒否する。照会側は有効なBearer、正しい発行者、単一かつ完全一致する `/mcp` 宛先、期限、外部クライアントと主体を確認し、SDKがスコープを判定する。SDKの資源照合で許可できる子パス、末尾スラッシュ違い、複数宛先をCRDDの許可範囲に広げない。トークンの拒否は401、スコープ不足は403で、認証の案内に保護対象メタデータのURLを付ける。照会サービスの障害は500とし、資格が無効だったとは扱わない。認証結果は当該SDK要求だけに渡し、Toolの実行前にSDKコンテキストの主体と現在認可に用いる主体を照合する。アクセス管理・Gitホストによる操作ごとの現在認可と、実行開始後の監視は別に維持する。

共有HTTPは、認証とアクセス管理による本人の受付判定を本文読取り前に行う。SDKはその要求の認証結果からServerを新規に組み立てる。トークンをキーにハンドラーや認可結果を保持しない。Server生成中に終了を開始した場合はToolを実行せず、生成物を閉じるまで待つ。非POSTと未対応Content-Typeは本文を待たずに405・415を返し、405には `Allow: POST` を付ける。通常はSDKの応答を使い、Fetch Requestに変換できない `CONNECT`・`TRACE`・`TRACK` だけはHTTP受付で405を返す。

本文前の照合では、OAuth主体が現在もCRDDの利用者に結び付いているかを確認する。本文を受け取った後も一覧と本人照会の現在の主体を確認するが、管理ロールで登録するToolは増やさない。受信待ちの間に紐付けやロールが変わり得るため、本文前の結果を一覧・実行の許可として使い回さない。未認証の本文を先に読む方式にも変更しない。

HTTPとstdioの受付はFactoryのみを受け取り、一般の関数を低水準SDKへ接続する本番分岐を持たない。通信故障の試験に必要な合成ハンドラーは、試験側でFactoryに適合させる。合成の低水準SDK応答を、本番Toolの応答契約の証明には用いない。

作業領域（Workspace）の操作は[横断契約](../coordinator/05_Workspace.md)へ接続する。登録・一覧・個別取得・改名・差分・マージ・破棄は分割保存の契約を使い、保留や破棄完了を別に確定するツールは設けない。入力はRepository IDと操作別の欄に限り、`operation`、`command`、Root、認可関数、参照解放の自己申告を受け取らない。競合は保存側で検査し、利用者に世代の指定を求めない。

通常Launcherは固定RepositoryのManifest、共有HTTPは要求ごとの現在の開発権限から対象を決める。Objectiveに指定されたWorkspaceが確認できない場合はDirectへ切り替えない。GitHub照会は実行Lease・保存Lockの取得前に行い、既存の再認可ではAM・連携・配置と接続先を同期で確認する。認可喪失で応答の公開を止めても、確定済みの意図と回復義務は残す。公開接続の実装・検証中であり、実Providerでの成立を示すものではない。

切替前の横断Relationでは、構成が認可済み同Project集合を選び、Domainの`federateTopicMeetingRelations`へ渡していた。現在の共有MCPは、この旧公開範囲を使う横断経路へ接続しない。

共有MCPのTopic／Meetingの一覧・詳細と書き込みは、Gitホスト連携を使う共有HTTPと同じ操作へ接続する。詳細の関連情報は明示されたRepository内に限定し、`relationScope: "repository"` を返す。不正入力・事前取消では外部照会に進まない。SDKツールの取消を外部照会まで伝え、待機後は本文取得と結果公開を止める。書き込みは本人の実効書込み権限を要求し、GitHubではAppの権限も確認する。指定Rootの作業ツリーだけを変更する。Access ManagementのLockを保持したまま記録Lockを取らない。記録Lock内の確定直前はローカルの認可・実体・接続先だけを再照合し、外部通信を行わない。確定後に公開できない結果から未保存を推定しない。旧公開範囲による許可は使わない。

### SDK移行後の公開入口と互換範囲

| 用途 | 公開API・起動入口 | 結果・境界 |
|---|---|---|
| Tool構成 | `createMcpServerFactory`、`McpServerDependencies`、`McpServerFactory` | 要求ごとのSDK Server。現在認可と元入力を後続要求へ共有しない |
| 現在認証 | `createOAuthMcpResolver` | トークンの確認結果から要求別の処理を解決する。現在認可を満たさない要求には対象を開示しない |
| stdio | `runMcpStdio` | 有界の逐次受付。通信の取消通知は実行中の要求へ別に渡す。EOFでは進行中の要求を取り消して終了を待つ。受付確定済みのTaskの取消にはならず、外部の入出力ストリームは破棄しない |

Serverの管理停止は通常のstdio EOFと区別する。管理停止ではまだ発行していない要求を処理せず、発行済みの要求には取消を届け、終了を待つ。発行済みの処置は応答を送らなかったことだけで取り消し済みとみなさない。HTTPとstdioを同時に提供する起動では、stdioの終了も待受停止の前に待つ。相手が出力を読まず送信が残る場合は、製品CLIが自分の標準出力を閉じる。出力先の閉鎖を送信成功とみなさない。
| HTTP | `createMcpHttpRequestHandler` | 共有Serverの待受へ接続する認証付き要求処理。Origin・現在認可・切断取消・終了待ち |
| 構成・終了 | `readMcpServerConfiguration`、CRDD Serverの起動処理 | 共有HTTPと同じ待受の停止・取消・終了待ち。単独のHTTP MCP起動処理は持たない |
| Tool契約 | `transport/mcp.ts`の明示公開定義と専門Ownerへの接続 | 専門Ownerの既存入力・結果を維持。汎用Protocol補助は内部のみ |
| 配布コマンド | `crdd-server [--port <port>]`、`--shared`、`--mcp-stdio` | HTTPは常にloopback。stdioは単体に限りMCPだけを切替 |

判断Toolは、起動時に指定したローカルRepositoryか、共有認証で許可されたRepositoryだけを対象とする。RESTと同じ `session/access.ts` で対象と権限を結び、`service/decision.ts` からCoordinatorの `executeRepositoryWorkDecision` へ渡す。正式な判断の検査と保存は実行モデルが所有する。判断が確定させた再開だけを `service/attempt.ts` に引き渡す。旧単一Snapshotの判断操作は呼ばない。Transportは保存物を直接読まず、共有接続では結果の公開前に現在認可と同じ保存先を確認する。

`routeMcpRequest` と `McpRequestRoutingDependencies` は撤去し、互換Routerを残さない。実行定義の入力欄、Task詳細・試行詳細・Objective進捗の共通出力スキーマは `transport/catalog.ts`、MCPの共通通信入力の検査は `transport/mcp.ts` が所有する。定義操作と操作案内の投影、試行の受付・照会と実行管理にはRESTと同じ `service/definition.ts`、`service/objective.ts`、`service/task.ts`、`service/attempt.ts` を使う。生JSONの重複キー拒否は維持する。同一プロセスの直接呼び出しはJSON相当の値を渡す契約とし、getter・Proxyを呼ばずに拒否する保証は持たない。待機後まで使う値だけを操作側で確定する。認証結果および下位からの結果の検査は別境界で維持する。

公式Client `2.3.1`は試験用の開発依存だけに固定する。対応対象はProtocol `2026-07-28`を明示したmodern Clientであり、既定legacy Initializeや購読・汎用pingの互換を新設しない。stdioの取消通知は現在のIDだけへ結合し、不明・完了済みIDを次要求へ流用しない。Owner終了、SDK応答生成、外部出力callback、内部資源回収を分けて確認する。

成果物種別: Architecture詳細設計
詳細設計領域: mcp-server
状態: Candidate

MCPの通信・受付の実装は `crdd-server/src/transport` に置く。MCPはAI専用ではなくMachine向け公開境界である。WorkbenchとMCPは対等な独立入口であり、WorkbenchはLocal／共有配置とも同Hostの専門Package APIへ接続し、MCP Clientにはならない。Portfolio、AI履歴・操作の履歴、Topic／Meetingの既存能力は実Ownerの公開契約へ接続する。現在認証・認可と接続解決はAccess Management、認可済みContextの意味解析・集約は文書モデルが所有する。鍵管理とRepository登録はMCPの公開能力に含めない。現行Source・試験の成立範囲と正式評価は区別する。

## 基本設計との関係

### 公開起動入口の利用形態 — 2026-10-13

配布入口は既定単体と `--shared` を区別する。単体では `--mcp-stdio` を指定した場合に限りMCPを開始し、HTTPの `/mcp` は公開しない。共有HTTPは起動時に既存Host管理状態とOAuth設定を検証し、Host管理Rootを作らない。Googleログインを有効にした統一起動でMCP用OAuthの設定がない場合は、旧Bearer方式へ切り替えず起動を拒否する。要求ごとにMCP向けOAuthトークンと現在認可を照合する。AI設定管理と鍵操作をMCPに公開しない。

`--shared` と `--mcp-stdio` は併用できない。共有の初期設定はServerのHost管理CLIで行い、公開MCPから初回設定や確認保存を行わない。管理ルートが不明でも単体に切り替えない。終了時は既存のHTTP取消・終了待ち・待受の清掃を使い、確定済みの処置を取消で巻き戻さない。

旧Bearer方式のSource切替と局所公開Process試験では、初回限定→通常接続、administrator本人、同鍵失効後拒否、managerの旧四Tool拒否、不正mode・未設定／破損管理状態の拒否を評価した。これは当時の記録であり、現在の共有OAuthの成立証拠には用いない。

### Topic／Meetingの現在認可前の入力境界 — 2026-10-12

Routed Adapterは明示Repository IDを分離し、共通Adapterへ要求専用の遅延Resolverを渡す。各操作の完全な純粋Schema検査→取消確認→Resolver一回→取消再確認→Domain操作の順を固定する。Resolverの同期観測中に取消された場合も保存へ進まない。不正入力・開始前取消はResolver 0回、対象拒否nullは既存Invalid params、解決例外は秘密を含まないInternal errorへ閉じる。直接TopicMeetingAccessを渡す既存入口の正常CRUD・改訂競合・保存故障分類は維持する。

これはAM接続の事前条件の是正である。manifest Project拘束とDomain Relation移管を利用した実HTTP接続は下記構成へ接続済みで、公開Launcher・Workbench直接接続と旧REST撤去を実施した。正式評価と後続E2Eは別Gateとして維持する。保存開始後の取消からrollback・Effect 0を推定しない。

取消は、受付前なら `-32800` で対象Readerを呼ばない。同期Readerの実行中に検出した場合は当該Readerの終了を待ち、応答可能なら固定文言のTool失敗を返す。本文を公開せず、後続Readerを起動したり暗黙に再実行したりしない。

### 現在認可による内容操作の新Owner接続 — 2026-10-12

以下は旧Bearer方式での接続を確認した時点の記録である。現行の配布入口と認証方式は[公開起動入口の利用形態](#公開起動入口の利用形態--2026-10-13)に従う。

旧 `createAccessMcpResolver` は、旧接続鍵を照合して要求別Handlerを構成していた。現行Serverからはこの入口・照合分岐を撤去した。現行のOAuthでは、検証済みの主体を現在のアクセス管理と結び付け、許可済みの資料だけを公開する。文書未確認・競合を認可済み資料の失敗として区別し、認可未確認を正常な空集合に読み替えない。

Bearerは当該HTTP要求の認可と、受付済みTask試行の元資格を検査する内部処理だけに保持する。他の要求や試行の認可に使い回さず、保存・応答・下位例外本文へ渡さない。文字列の消去保証は主張しない。開始前取消では集合・本文を読まず、同期Reader開始後は読取り終了を待って結果公開を止める。HTTP終了の資源所有・joinは既存Transportを利用し、新Session・State・Lockを追加しない。

この構成の公開ToolはProject Context一覧・取得とTopic／Meetingの既存12操作である。Topic／Meetingは完全入力検査と開始前取消の後に現在許可集合を取得し、指定Repositoryが非許可なら固定Invalid params、集合・Root・構成不明なら固定Internal errorへ閉じる。同Projectの全RootをVersion Control公開入口で再観測し、manifest Project拘束付きDomain操作とRelation判定へ渡す。構成中に保存せず、書込みは指定Sourceだけ、Relation探索は同Project許可集合だけとする。一件不明でも部分集合へ後退しない。

AI履歴（`crdd.list_ai_history`・`crdd.get_ai_history`）と操作の履歴（`crdd.list_history`）も同Resolverへ接続する。完全入力検査と開始前取消の後、指定リポジトリ1件の現在の読取り認可を確かめてから読み、結果をRPCへ引き渡す前にも対象と認可を照合する。旧活動取得（`crdd.get_execution_activity`）は撤去した。

AI選定の管理と利用者・登録の管理書込みはMCPへ公開しない。2026-10-13の旧共有パッケージからの移管は切替前の履歴であり、現行の本人確認・認可には使わない。現行Toolは共有OAuthと現在の権限で評価する。本人や管理状態の非開示を維持し、旧Toolの件数と結果を現行の合格根拠にしない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | 標準Project Contextから得た読取り専用のProject／Portfolio ProjectionをMCP DTOへ写し、五つの観点、欠測・制限・根拠を失わず返す。Transportは独自のProject状態StoreやObjective受入判断Authorityを生成しない。 | Partial |
| [ARCH-000012](../../Definitions/ARCH-000012/architecture_definition.md) | stdioとHTTPを同じPublic Application Contractへ接続し、Transport間の意味同一性を保つ。 | Covered |
| [ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md) | Access Managementが現在認証・認可した要求だけを実Ownerへ渡し、許可範囲をTransportで拡張しない。鍵操作は一覧・Schema・登録・dispatchの全てで非公開とする。 | Partial |
| [ARCH-000015](../../Definitions/ARCH-000015/architecture_definition.md) | 外部情報の入力・結果をMCP wireへ運ぶが、送信許可や候補採用Authorityは所有しない。 | Partial |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | stdio、HTTP、Schema Adapter、LauncherをTransport責務へ限定する。 | [§2](#2-package境界) |
| Interface Model | Required | 公開DTOとCoordinatorのTask／Objective契約の変換を一方向にする。 | [§4](#4-authorityと情報境界) |
| Data Flow | Required | Client入力からApplication結果までTransportが意味を所有しない流れを示す。 | [§3](#3-依存と所有権) |
| State Model | Required | 接続、Request、取消、切断、Server終了を分ける。 | [§5](#5-transport-lifecycle) |
| Sequence | Required | 認証、変換、Application実行、結果搬送、終了joinの順序を固定する。 | [§5](#5-transport-lifecycle) |
| Failure／Recovery | Required | framing、認証、切断、Application失敗を理由別に返す。 | [§6](#6-正常準正常異常) |
| Deployment | Required | stdio Processとlocalhost HTTP Serverの配置差を示す。 | [§2](#2-package境界) |
| Observability | Required | wire、Request、Application、shutdownを相関して観測する。 | [§7](#7-検証と完成境界) |
| Security Boundary | Required | 認証、Origin、情報分類をTransport接続だけから生成しない。 | [§4](#4-authorityと情報境界) |
| Implementation Structure | Required | 設計責務を具象差、選択、状態依存、構成、資源Ownerおよび外部境界へ分解する。 | [§Implementation Structure](#implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | RequestごとのApplication実行を独立させ、Server終了時に取消してjoinする。 | [正本節](#5-transport-lifecycle) |
| Timing | PASS | 接続、Request、取消、Server終了の待機を別に観測する。 | [正本節](#5-transport-lifecycle) |
| Resource Lifecycle | PASS | stream、listener、Application実行を接続／Request Ownerへ結ぶ。 | [正本節](#5-transport-lifecycle) |
| External Boundary | PASS | stdio、共有HTTP、Origin、認証を独立境界として扱う。 | [正本節](#51-localhost-streamable-http) |
| Failure／Recovery | PASS | 切断、取消、framing不正、Application失敗を理由別に返す。 | [正本節](#6-正常準正常異常) |
| State／Consistency | PASS | 接続、Request、取消、切断、Server終了を分ける。 | [§5](#5-transport-lifecycle) |
| Observability | PASS | wire、Request、Application、shutdownを相関して観測する。 | [§7](#7-検証と完成境界) |
| Security／Trust | PASS | 認証、Origin、情報分類をTransport接続だけから生成しない。 | [§4](#4-authorityと情報境界) |

結果語彙は次の意味に限定する。

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `mcp.stdio-transport` | Interface／Lifecycle Ownership | JSON-RPC byte stream | framingを保った応答 | UTF-8分割、EOF、取消競合 | IT／ST | Direct Boundary | wire bytesとexit | listener／request 0 | なし |
| `mcp.localhost-http-transport` | Interface／Lifecycle Ownership | 認証済みHTTP request | stdioと同じApplication意味 | Origin、token、payload、shutdown | IT／ST | Direct Boundary | HTTP statusとcontract result | server／listener／request 0 | 実OS signalは未評価 |

共有の管理書込みはMCPに公開しない。現在認可と許可外の情報を開示しない条件は[アクセス管理のQuality引渡し](../access-management/01_Architecture.md#qualityへの引渡し)を参照する。新しいQA Local Itemは本書で推測採番しない。

導出キーは本領域内でQualityが同じ設計項目を反復参照するための局所参照であり、CRDD全体の安定コンテキストIDではない。

## 公開境界の補足説明

| 対象 | 反証と観測 | 段階・終了後条件 | 未確認 |
|---|---|---|---|
| 共有MCPの管理境界 | 現在のOAuth資格で本人照会を提供し、管理ロールによって公開Toolを増やさない。管理一覧・管理書込み・内部管理状態・Host初期化は公開しない。 | 未登録操作の直接呼出しで内容返却・保存変更0。全ロールの本人照会を正対照とする。 | 実クライアント検証と正式な品質評価は別に記録する。 |
| 認可Ownerの分離 | AMが現在認可した集合だけをDomainへ渡す。管理可否から内容参照を生成せず、DomainのCredential／Role／Grant解釈0を反証 | IT／ST、Direct Boundary。非許可Source読取り・情報開示0。単体の検証済み一Repositoryは資格不要 | 具体公開型、保存Schema、本番構成 |

## 現行実装との照合

現行Sourceと既存試験は本詳細設計の正式入力ではない。本設計候補を固定した後、成立済み能力を失わないよう`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類する。

担当責任者: Qual-Lab
最終更新日: 2026-12-15

Related:
- [Runtime責務分離](../../../99_Roadmap/Changes/CHG-000063/change.md)
- [Task／Objective管理](../coordinator/03_Task_Architecture.md)
- [MCP Serverの利用手順](../../../19_Workflows/04_MCP_Server.md)
- [Project状態参照とローカルMCP HTTP](../../../99_Roadmap/Changes/CHG-000064/change.md)

## 1. 目的と責務

MCP Serverは、Protocolのrequest、response、通知、接続とTransport lifecycleを、Coordinator、文書モデル・実行モデル・構成モデルおよびAccess Managementの公開契約へ搬送する。Objective／Taskの意味、Provider、Repository成果物またはAuthorityの所有者ではない。AI／Machine Clientの種類から意味・権限を生成しない。Workbenchは独立したHuman入口でありMCP経由で操作しない。

v0.20の責務分離では既存MCP stdioを独立packageへ移し、MCP Streamable HTTPを同じCoordinator公開契約へ接続する別Transportとして追加する。HTTPはstdio実装またはCoordinator内部moduleを再利用して意味契約を作らない。

利用者向け起動入口は`template/tools/crdd-server.ts`を維持し、本体の起動へ配送する薄い入口とする。構成RootはMCP Server自身が所有し、Coordinator、文書モデル・実行モデル・構成モデル、Access Management等の実Ownerの公開APIだけから必要能力を構成する。Coordinator内部、Provider、Nativeや署名秘密を直接構成せず、Coordinator CLIもMCPをsubcommandとして所有しない。

## 2. Package境界

```text
40_Develop/crdd-server/
├ package.json
├ src/
│  ├ index.ts
│  └ mcp/
│     ├ core.ts
│     ├ request/
│     ├ tools/
│     └ transport/
└ tests/
   ├ unit/
   ├ integration/
   ├ system/
   ├ fixtures/
   └ support/
```

- `protocol`は通常要求のJSON-RPC必須項目・IDと、CRDD固有のメタデータ・Tool受付条件を確認する。通常要求の外枠に追加された未知キーは使わない。対応版はSDKが判定し、重複キーはJSONの解析時に拒否する。JSON-RPCエラーの構成は同じ関数をHTTPとstdioから使用する。Coordinatorへ依存しない。
- `adapters`はMCP入力をCoordinatorのTask／Objective公開要求へ変換し、公開結果をMCP結果へ投影する。Project Context参照では固定Markdownの意味契約を利用し、MCP固有の状態要約を正本化しない。
- `transports`はstdio、localhost HTTP等のbyte framing、fatal UTF-8、容量、header、socketおよびSession lifecycleを所有する。
- 共通操作は `src/service/` の内部処理とする。外部利用側にはCLIから起動するMCP通信だけを公開する。単体MCPの実行系Toolは通常一覧に含み、呼出しまで実行処理を読み込まない。パッケージのルートでは内部サービスを再公開しない。
- `composition`はServerの構成・起動を所有する。旧Shared ServerのREST／Gateway構成は撤去し、認可済み内部能力の接続だけを保持する。`boundary`は閉じた入力snapshotを所有し、`internal`という雑多な置場を作らない。src配下のFolderは二階層以内とする。
- `template/tools/crdd-server.ts`は配布用の薄い起動入口であり、本体構成や意味処理を再定義しない。

## 3. 依存と所有権

### 内部ブロック図

矢印は要求の搬送・呼出しを示す。結果は逆方向に返る。ProtocolはTransport間で共有し、Projectの意味契約を再定義しない。

```text
配布Launcher：構成と起動
  ↓
Transport（transports/）
  ├─ stdio：標準入出力・framing
  └─ localhost HTTP：認証・header・body・socket
       │
       ├→ Protocol（protocol/）
       │    JSON文書・MCP envelope・method・error
       ↓
Application Adapter（adapters/application-adapter.ts）
  │ Tool一覧と専門AdapterへのRoutingだけを所有
  ├→ Task／Objective入力・結果のAdapter
  │    │ MCP要求と実行要求・結果の変換
  │    ↓ 公開入口だけを利用
  │  Coordinator公開API【Task／Objective管理】
  │
  └→ Project Context Adapter
       │ 一覧・取得要求を許可済みPortfolioへ変換
       ├→ Repository Project Context Reader【単一Repository】
       └→ 文書モデルの認可済みPortfolio集約【複数Repository】
            ↑ Access Managementが現在認可したRepository集合だけ

終了制御（transports/process-signal-*）
  → 受付停止・要求取消・Application終了待ち・Transport回収

純粋な入力snapshot（boundary/）
  → 各利用箇所の入力を固定。実行権限は発行しない
```

`src/transport/mcp.ts` はMCP受付を構成する内部ファイルである。HTTPとstdioの受付は要求別のSDK Serverを構築する `McpServerFactory` に依存し、Task／ObjectiveまたはProject Contextの意味処理を直接所有しない。Coordinator、文書モデルのContext Reader／Portfolio集約およびAccess Managementとの具体的な組合せはLauncher／Server Composition Rootが所有し、MCP内部にProvider実行・Repository書込み・Workspace Grant判定のブロックを置かない。

MCPの実行操作は単一CoordinatorのTask／Objective公開API、Repository成果物操作と認可済みContext集約は文書モデル、要求毎の認証・認可と接続解決はAccess Managementの公開入口へ依存する。CoordinatorのPackage Rootは利用できるが、Execution等の内部Path、Provider、Candidate Store、Windows Adapter、実行知Storeを直接importしない。Topic／Meetingの本文CRUDは文書モデル、許可済みRepository Bindingの解決はAccess Management、MCP wire変換は本Serverが所有し、同じ処理をTransport別に複製しない。

CoordinatorのTask状態、Identity、Recovery、判断または結果fieldをMCP Schemaで独立再定義しない。MCP固有Envelopeは保持するが、そのpayloadはCoordinatorのcanonicalな公開契約を一つの変換規則で投影する。公開契約変更時はMCP利用側試験を変更影響型runnerが必ず選択する。

Project Contextを返す場合も同じ原則を適用する。`crdd.list_projects`は現在の接続から参照できるProject ID、統合状態および許可済みの参照元（`sources` の各要素は `repositoryId` と `state`）だけを返し、`crdd.get_project_context`は指定ProjectのSource Coverageと各Repositoryが投影した五場面を返す。MCPは現在地、Risk・停止要因、人間の判断待ち、理由・根拠および次の一手を搬送するが、Repository内正本、共有分析および対話時の追加推論を混同しない。Repository Role外のContextを補完せず、項目別`Observed At`、Project Context固有IDまたはLive環境状態をMCPだけの都合で追加しない。

単体stdioは起動時に検証したリポジトリを対象とし、共有ログインを要求しない。共有MCPはOAuthで本人を確認し、現在認可されたリポジトリだけを横断表示へ渡す。MCPの表示で権限を追加せず、投影にないProjectは `project_context_not_available` とする。

共有MCPでは、要求のBearerをMCP宛てOAuthトークンとして照会し、検証済みの主体だけをアクセス管理へ渡す。MCPはCRDDが以前発行した接続鍵を照合しない。現在の利用者・紐付け・ロールを操作に応じて確認し、内容操作は対象Gitホストにおける本人の現在の実効権限へ接続する。

要求別HandlerはOAuth照会と現在の主体の確認に成功した場合だけ構成する。Tool一覧と本人照会は、同じ主体に対する現在のアクセス管理を使い、管理ロールによってToolを追加しない。本文待機後に権限を確認し、認可未確認を成功として公開しない。

本段落は公開入口切替前の局所確認履歴である。現在の公開入口接続と旧MCP Resolver／Shared Host撤去は§3を参照する。この接続は`createAccessMcpResolver`の実HTTP搬送契約で段階確認する。現在はContext二操作、Topic／Meeting十二操作と活動一操作に、Catalog構成時のProfile四操作を加えた局所候補であり、現在Role／Exposure／失効、固定拒否、manifest Project拘束と同Project Relationへ接続する。先行段階のContext専用・十四Tool・活動を含む十五Tool構成と、現在の条件付き十五／十九Tool候補を区別する。Catalog依存を構成した局所候補ではmanager／administratorが19 Tool、developerが15 Tool、Catalog未構成時は15 Toolとする。旧Resolver／Shared Hostは公開Launcher／Workbenchを含む全能力の本番代替が成立するまで撤去せず、新旧認証のfallback合成は行わない。鍵は非公開、Profileは現在AM認可と実HTTPの局所候補に接続済み。本番Launcher／Workbenchへの切替は未完了。Root能力・Token・内部Path・管理改訂を公開結果へ追加せず、同期Reader開始後の取消をI/O中断やEffect 0と表示しない。要求前の取消は内容読取りを開始せず、開始後は同期処理の終了を待って結果公開を停止する。本段落は本番切替済み・AM全体完成の表示ではない。

Objectiveの調停進捗とTask試行の状態は別のToolで取得する。Project Contextは `crdd.list_projects` と `crdd.get_project_context` で取得し、実行結果の応答型は再利用しない。

Repository単体MCPでは、Topic／Meetingの一覧、取得、登録、編集、削除およびMeeting Outcome処置ToolをProject Operationの共通Application契約へ接続する。一覧は同契約の検索、状態、Owner、期間、Relation、未処置Outcome、並び順およびID Cursor Paginationをそのまま搬送する。削除では対象を指定し、理由・確認フラグ・期待改訂は受け付けない。保存側は他の記録から参照されている対象を削除しない。Topic／Meetingの更新・昇格・Outcome処置も利用者の期待改訂を受け付けず、保存側が排他内で判定する。Outcome処置は完了・移管・昇格・理由付き不採用を区別し、全件処置済みの場合だけ同じCommandでMeetingを閉じられる。

### 単体と共有の対象選択

単体は起動時に確認したリポジトリに固定し、兄弟リポジトリを探索しない。共有は有効なMCP OAuth資格と、登録済みの対象についてGitホストが返す本人の実効権限を使う。管理ロールは内容の権限にならない。明示指定を要求する操作では、そのIDだけを使い、別リポジトリへ切り替えない。対象IDは配送情報であり、提示だけで読取りを許可しない。設定不正や初期化不明で共有を単体へ切り替えない。

共有モードの初回管理者はHostの対話操作で外部ログイン主体と紐付ける。未初期化、管理者の紐付けなし、OAuth設定不足では共有を起動しない。単体stdioに共有の資格は要求せず、`--shared --mcp-stdio` は受け付けない。共有のOAuthトークンはHTTPの認証ヘッダーで受け、Tool引数には含めない。本文受信後にトークンと同意がまだ有効か共有Server内の状態で確認する。本人照会では待機後と結果公開前にも確認し、別の外部照会はしない。開始済み実行の監督は、この受付資格の寿命から分離する。

AI設定の管理はWorkbenchからリポジトリ別の専門APIを使い、MCPには公開しない。管理ロール用の登録一覧と、個人に許可された内容の一覧は別に扱う。旧構想の独立した `crdd.list_repositories` は現行の公開Toolではない。

共有のTopic／Meeting詳細は指定リポジトリの中だけで関連先を確認し、`relationScope: "repository"` を返す。切替前に検討した同Project内のリポジトリ横断は現行の詳細取得では行わず、関連先本文を複製しない。関連情報を別リポジトリの書込み許可に使わない。

### 3.1. 共有機能を搬送する閉じた操作契約

以下はMCPの公開能力契約である。Tool名はProtocol正本で定義し、一覧・Routing・入力／結果検査・Machine Clientと契約試験を同じ改訂へ接続する。Workbenchの直接APIとは利用側を分離し、任意commandを受ける汎用Toolへまとめない。

| 操作 | 設計候補の入力 | 構造化結果とOwner | 認可・反例 |
|---|---|---|---|
| `crdd.list_ai_history` | 共有は`repositoryId`が必須。単体は省略時に起動リポジトリを使い、指定時も起動リポジトリだけを許可する。任意`limit`（既定20、1〜50の整数）、`cursor`、`status`、`provider`、`model`、`role`、`from`、`to`。未知項目は拒否する。 | `{repositoryId, stages, nextCursor}`。段は開始の新しい順で、分類値・ID・数値だけ。使用量（`inputTokens`・`outputTokens`・`cacheReadTokens`・`cacheWriteTokens`・`providerDurationMs`・`cost`）はProvider報告の値だけで、未観測は `null`。対象・認可が無ければTool失敗の `unavailable` と `ai_history_unavailable`。 | RESTの `/ai-history` と同じ読取りを使う。条件・`cursor` の不正は「Invalid arguments」、観測不能は固定のTool失敗。履歴の観測不能を空の成功へ変えない。 |
| `crdd.get_ai_history` | `attemptId` が必須。`repositoryId` は一覧と同じ。 | 試行の状態・時刻と全段（開始の古い順）。記録が無ければ `unavailable`。 | RESTの `/ai-history/{attemptId}` と同じ読取りを使う。 |

設定の読取り・保存・同時更新検査はRepository別AI設定のOwnerが担う。MCPは新規ObjectiveのworkType／choiceを既存Coordinatorへ搬送するだけで、設定を暗黙更新しない。開始済み実行の固定選定を現在設定から補完・差替えない。

Project一覧・Context取得とTopic／Meetingの既存Tool名・安定IDは維持する。Host管理者CLIの初期化と再紐付けはMCPから実行しない。新しい管理操作を一部登録しただけで共有アクセス管理全体を完成としない。

AI履歴の公開名・説明・条件は `transport/catalog.ts` に置き、RESTとMCPで共用する。単体・共有の製品経路は、対象と現在認可をServerで確定し、[CoordinatorのAI履歴読取り](../coordinator/03_Task_Architecture.md#activity-read-contract)が結果を投影する。Readerの差替え入口は設けない。共有で対象のリポジトリIDが省略された要求は受理しない。資格・管理ロール・紐付けを観測結果へ渡さない。旧 `crdd.get_execution_activity` は撤去した。

操作の履歴（`crdd.list_history`）は、RESTの `GET /api/repositories/{repositoryId}/history` と同じ実行モデルの記録を同じ投影で返す。入力は `repositoryId`（単体は省略可、共有は必須）、`limit`（1〜50）、`cursor`（前頁の `continuation`）で、新しい順に `entries` と `continuation` を返す。各行は記録ID・時刻・操作した主体ID（`principalId`）・操作・結果（`completed`・`rejected`・`conflicted`・`unconfirmed`・`failed`・`cancelled`）・対象のIDだけを持ち、本文・パスを含めない。リポジトリの読取り権限者には他の利用者の行も返す。照会は同じProcessで先に受け付けた同じリポジトリの記録の追記を待ってから読む。

### 3.2. Portfolioの一覧・詳細契約

`crdd.list_projects` は空Objectを受け取り、その要求で許可されたProject概要を一括で返す。検索、状態指定、ページ幅、CursorはToolに公開しない。ページ分割が必要なWorkbenchはHTTPの `GET /api/projects` を使う。旧MCPページ分割案は現行契約ではない。

`crdd.get_project_context` はProject IDを受け、共有ではリポジトリIDも必須とする。現在認可は要求ごとに判定し、一覧時の許可集合を使い回さない。許可外または未検出の内容を公開せず、取得できた対象だけ五場面とSource Coverageを返す。

### 3.3. 鍵管理のMCP非公開境界

共有MCPで受け付ける認証はMCP宛てOAuthだけとする。アクセス管理で公開するのは現在の本人照会だけで、利用者・リポジトリの管理一覧・管理書込みや旧鍵の発行・提示・失効・交換は公開しない。初回の管理者登録と再紐付けはServerのHost管理CLIが担当する。

以下四段落は非鍵管理の公開接続前に固定した契約の履歴であり、当時の「未確定」「今回Source不変更」「公開接続・QA未実行」を現在状態へ流用しない。現在の公開API・Tool／Schema・dispatch・本番Consumer接続は§3.3.1に従う。

初回Host設定はAccess Managementの承認済み別開始契約であり、MCPへ公開しない。MCP起動やRemote CallからBootstrapしない。ユーザー管理、Role内容設定、Repository登録、Exposureの担当RoleはARCH-000013の9 Role分担行に従いAccess Managementへ委譲する。manager／administratorが許可される非鍵管理と、administrator専用のadministrator Role付与・解除・変更／内容設定を区別し、Role内容設定で管理権限をON／OFF・再委譲しない。具体公開API・Tool／Schema・登録・dispatch・本番Consumerは未確定で、担当Roleの採用から新Toolの公開や接続済みを推定しない。Profile管理等の既存非鍵能力の採否も変更しないが、旧`systemAdmin`等の実装語彙を新しいRole権限契約として採用しない。

非鍵管理の要求はAM詳細§4の操作別入力と変更前の現在固定管理認可へ結合する。登録は予定Role・表示名、既存Role変更は対象userId・前後Role、名前変更は対象userId・新表示名、Role内容設定は対象Role・内容、Repository管理は対象ID・現在登録／公開状態・変更内容を搬送する。managerはadministratorの名前だけ変更可でRole変更不可。managerの正常管理へadministrator存在を要求しない。管理拒否と自身表示・許可内容拒否を区別し、登録≠公開、解除≠データ削除、更新受理≠内容取得を保つ。内容取得は次要求の現行Role・Exposure・実アクセスを再評価する。

Repository登録解除の非鍵結果は、同じ受理済み操作・採用改訂による対象登録と対応Exposureの除去および両読戻しを区別して搬送する。両確認時だけ完了を投影し、片側残存・観測不能を完了にしない。対象外登録・Exposureと対象Repository本体・Product Dataを保持し、両除去の完了から開始済み操作の取消・過去Effect0・実資源終了を生成しない。解除後の内容要求は現在認可とExposure・実アクセスを再評価し、旧許可集合を再利用しない。

入力・現在認可・必要状態不明の拒否と、保存後の読戻し／応答不明を別結果として投影する。後者から未保存・rollback・Effect0や完了を生成せず、通常管理へ交換Recoveryを足さない。これらは公開能力の制約であり、今回SourceのTool集合やProtocolを変更しない。Qualityは既存AMの認可・可視性・通常管理の導出キーから、要求搬送と許可外情報／Effect0、固定分担、解除の両読戻し・保持範囲・取消非証明、結果軸の保持を具体化する。鍵は一覧・Schema・登録・dispatchと鍵Recovery参照0だけを負観測し、鍵処置をMCPの試験対象操作として新設しない。固定8分担・登録解除・通常鍵3分岐の前回伝播候補は契約・品質の限定独立レビュー済み・残指摘0で、公開接続・QA実行済みではない。

<a id="mcp-current-access"></a>

#### 3.3.1. 現在の本人照会

通常接続は、全ロールに本人照会 `crdd.get_current_access` を提供する。HTTPの本人照会と同じ本人・現在ロール・改訂を返し、他の利用者・資格・管理操作候補・リポジトリの内容権限・保存先は返さない。

本人照会の公開名・説明・入力は、`transport/catalog.ts` のHTTP本人照会と同じ操作行に置く。MCPの登録は共有接続に限り、管理操作のHTTP経路をMCPへ登録しない。

本人照会の入力は空オブジェクトとし、現在の本人確認の結果を `structuredContent` に返す。読取り前と公開前に現在の資格と取消を確認する。保存先、資格、内部例外は公開しない。利用者一覧と登録リポジトリ一覧を含む管理操作は、管理ロールであってもMCPに登録せず、直接指定しても未登録Toolと同じ `-32602 / Tool unavailable` を返す。Workbenchの管理操作と、本人のGitホスト権限に基づく開発操作は維持する。

### 3.4. 初回Host設定の非公開境界

旧初回資格の限定接続は切替前の仕様であり、MCPからは撤去した。共有MCPではOAuthの同意を使い、旧資格で通信能力の照会やツール一覧を送っても、接続確認の保存を行わない。[AM保存設計§2.5](../access-management/02_Management_State_and_API.md#25-初回限定接続の具体契約)にある旧方式の保存契約は、切替前の検証と内部実装の撤去対象として区別する。

現行の[管理者の初回設定と復旧](../access-management/01_Architecture.md#5-管理者の初回設定と復旧)は信頼端末のServer CLIから行う。MCPには初期化・再紐付けのToolを公開しない。

MCP起動・`--shared`・設定File存在・Remote要求は初回設定の明示開始やHost Authorityではない。未初期化・破損・観測不能では既存起動契約に従い停止し、自動Bootstrap、別Root、新資格、単体fallbackを生成しない。未認証／非許可Clientへ管理ユーザーや試行の存在を結果・エラー・件数等で開示しない。独立したWorkbenchにも初期化操作・初回秘密提示を追加せず、Hostの操作はローカル対話入口で扱う。

旧非公開候補の限定Passは当時の固定版の履歴。最小鍵提示方式の限定レビューと、当時の専用Handler／AMによる初回確認の試験は、現行の共有OAuthの成立証拠に用いない。現行MCPには初回設定・状態照会・鍵操作のツールを登録しない。

## 4. Authorityと情報境界

### AI設定管理の非公開境界

`createAccessMcpResolver(root)`は現在認証・Repository認可と内容操作だけを接続する。AI設定の保存Ownerや管理操作を受け取らず、Tool定義・一覧・dispatch・専用公開APIを持たない。旧四Toolがmanager／administratorでも不在であること、呼出しが既存の未知Tool拒否へ閉じることを確認する。Credential・Role管理、Context・Topic／Meeting、Workspace、Objectiveの既存能力と要求ごとの現在認可を維持する。過去のProfile管理実測は旧方式の履歴であり、新方式の完成根拠にしない。

MCP Client、Session、connection、tool名またはmetadataからProject Authority、人間判断Authority、Repository操作権限、Recovery Authorityまたは成功を生成しない。認証・認可の結果は構成Rootから明示入力され、Adapterは対象Project、主体および要求へ結合したままCoordinatorへ渡す。

Raw Provider出力、Credential、Capability、内部Path、Host Path、内部Task logまたは実行知の非公開EventをMCP結果へ追加しない。公開結果は許可された主体と情報分類に対して必要最小限とする。

## 5. Transport lifecycle

Transportは要求受理、Application呼出し、結果生成、response書込み、切断、取消要求、Application側取消完了および資源回収を区別する。

```text
request bytes received
  → MCP envelope validated
  → public request constructed
  → application accepted or rejected
  → public result obtained
  → MCP result encoded
  → response write completed or unknown
  → transport resources settled
```

connection切断やstdio EOFをTask終了とみなさない。取消を要求した場合も、CoordinatorのTask管理が対象Taskと資源のsettlementを返すまで取消完了と表示しない。response書込み不明時は同じrequest identityによる再取得へ接続し、新しいObjectiveを発行しない。

<a id="51-localhost-streamable-http"></a>

### 5.1 共有のStreamable HTTP

HTTP Transportは一つの`/mcp` endpointでPOSTを受け、対応版を公式SDKで判定する。旧版のGET streamとTransport Session IDは持たない。

サーバー情報は開発版 `0.22.0-development` をHTTPとstdioで共用する。既存クライアントが送る有効な旧ログ水準と、通常要求の標準進捗項目 `progressToken` は受け流す。後者は文字列または有限の数値だけを認め、認可や業務処理、応答には使わない。stdioの取消通知は非対応の `params`、不正な既知のメタデータ、要求IDや版の不一致を従来どおり拒否し、未知の `_meta` 項目は無視する。ログ通知・進捗通知は追加しない。

公式SDKの `McpServer` に要求ごとにToolを登録する。discoverは一覧変更通知を提供しないことを `listChanged: false` で明示する。一覧とdiscoverのキャッシュ指定は `ttlMs: 0`、`cacheScope: private` を維持する。認証・入力の包絡・未登録Toolの拒否は通信段階で行う。共有HTTPで未登録Toolを呼ぶとHTTP 200内の `-32602` を返す。Tool引数や実行の失敗は `isError: true` と固定文言で返す。入口の取消はProtocolエラー、Tool実行中に応答可能な取消は固定文言のTool失敗とし、接続切断時は応答を送らない。取消後も開始済み処理を待ち、回復結果と片付けの観測を欠落させない。

- listenerは`127.0.0.1`だけへbindし、`0.0.0.0`、LAN AddressまたはInternetへfallbackしない。
- `--shared` の待受にだけMCP HTTPとOAuthの案内を接続する。単体起動のHTTPはWorkbenchとHTTP APIを提供するが、MCPを提供しない。単体MCPは `--mcp-stdio` で利用し、HTTP用の固定トークンは使用しない。
- `Origin`がない非ブラウザークライアントを許可し、ある場合は構成上許可したOriginとの完全一致を要求する。Originは本人確認の代用にしない。
- 対応するプロトコル版、および `MCP-Protocol-Version`、`Mcp-Method`、`tools/call` の `Mcp-Name` の必須・一致判定はSDKが行う。CRDDのHTTP受付では、Tool呼出し以外に付いた `Mcp-Name` を確認する。不一致や不正な能力情報の応答には入力値も検査詳細も含めない。
- `application/json`のfatal UTF-8かつ128 KiB以下の単一JSON-RPC文書だけを受理し、ClientはJSONとSSEの双方をAcceptに示す。
- JSON本文はトークンと現在の本人の確認後に受け付ける。Workbenchの共有書込みと同じ本人ごとの受信枠（同時2件）を使い、満杯はHTTP 503とする。受信枠を接続していないHTTP受付は起動前に拒否する。JSONの入れ子上限は128層。本文処理の終了後に枠を解放し、Tool実行の認可と結果公開前の再確認は別に行う。
- 確認画面の記録は全体256件・各5分とし、本人ごとの件数上限は設けない。既に置き換えられた画面は表示枠に数えず、古い画面からは同意できない。
- 有効な同意がまだない認可サーバーのセッションも5分で失効し、再保存で延長しない。同意確定済みのセッションと同意記録の期限は30分のままとする。
- 応答の切断は当該要求だけを取り消す。最初のTaskを認可済みの共有Objectiveは受付から独立して継続する。Server終了はHTTPとMCPの共通起動処理が所有し、新規受付を止め、処理中の要求と監督中の実行を取り消し、その終了を待つ。CLIは重複する終了イベントを別の終了操作へ展開しない。合成イベントの試験は、OSやコンソールからの実際の通知配送を証明しない。
- HTTP接続、Bearer tokenおよびheaderはTransport認証・相関情報であり、Project AuthorityまたはRecovery Authorityではない。

<a id="52-shared-mcp-project-context"></a>

### 5.2 共有MCPの認証・認可

共有MCPは、単体stdioと同じ機能の正式APIへ接続するが、通信の認証と対象の認可を別途行う。

- 共有MCPはCRDD Serverの認可サーバーを案内し、`/mcp` 宛ての有効なOAuthアクセストークンだけを受け付ける。ログイン用のCookieや旧接続鍵は代用しない。受け付けられないトークンでは401を返す。
- 事前登録するMCPクライアントのHTTPリダイレクト先だけは、ホストが `127.0.0.1` または `localhost` の場合に許可する。登録したURLはポートとパスを含めて照合し、両ホストは同一視しない。認可サーバー、MCP資源の公開Origin、外部ログインのコールバックの許可範囲は変更しない。
- 認可途中の操作と、本人の有効な同意がまだないセッションは、確立済みのセッション・同意・発行済みコードやトークンと別の枠に置く。途中の枠は256件とし、本人未確定の新規受付は、期限切れを除いても満杯なら503とする。本人とクライアントが分かる同意前の操作を保存するときだけ、同じ組の未回答の操作を置き換える。セッションは置き換えず、保存枠には本人単位の上限を新設しない。確立済み側は全体で2,048件、同じCRDD利用者につき64件、そのうち認可コードとアクセストークンを合計32件までとする。確立済み側の入替は同じ利用者の古い発行記録だけを対象とし、他の利用者の記録や確定した同意を追い出さない。入替を開始済み実行の停止理由にはしない。
- アクセス管理は現在の本人と連携登録を照合する。内容操作は、対象への本人のGitホストでの実効権限で決め、ロール別の内容範囲や公開範囲では判定しない。
- `tools/list` は現在許可された操作を表示し、`tools/call` は呼出し時の現在認可を別途確認する。MCPにはアクセス管理の書込みを公開しない。
- 共有配置でもListenerはloopback限定とする。許可された外部TLS終端からは`/mcp`へ直接配送する。旧共有RESTの`/v1/...`と専用Shared Gatewayは設けない。統合CLIの`--shared`ではWorkbenchとMCPの公開Originを同値または双方省略とし、HTTPとMCPの資格受付は分ける。
- `mcp-server.json`のHTTPS公開Originと公開Host、TLS終端の確定Header、許可Originを検証する。TLS終端はClient由来のForwarded Headerを除去して上書きし、内部接続からの偽装を防ぐHost配置が確認できない場合は公開しない。認証後はAccess Managementが要求毎の現在認可を確認し、Local直接呼出しと同じ制約を用いる。鍵操作を除く公開能力だけを接続する。
- 非秘密設定は起動Repositoryの`.crdd/config/mcp-server.json`。現在の閉Schemaは任意の`publicOrigin`文字列だけで、空ObjectまたはFile不存在はlocalhost既定とする。`--shared`明示時だけ読み、Host設定や資格を含めない。例は[配布設定](../../../template/.crdd/config/mcp-server.example.json)。16KiBの独自容量拒否と固定Bufferを撤去し、開いたFileの観測sizeまで全量を読み取る。重複・余剰field、不正UTF-8、Directory／File link、取得時File Identity不一致、Descriptorのsize・mtime不一致、read／close異常は固定拒否にする。通常localhostとstdioは設定の存在で共有へ切り替えない。portは既存CLI引数が所有する。公開Originは案内URL、内部Listener URLは運用・試験の観測用として区別する。これは起動時Snapshotの検査で、取得後のPath／Directory不変を保証しない。HTTP／MCP受信量・Credential形式・許可Originは変更しない。配置Ownerが設定変更と再起動を管理する。
- Bearer TokenはRequest Headerからだけ受け取り、CLI引数、環境変数、共有設定、Repositoryまたはlogへ保存しない。公開証明書の管理はTLS終端の運用責務であり、MCP Transportは証明書Authorityを所有しない。
- 共有MCPはCRDD Serverと同じ待受で終了する。外部TLS終端自体はServerの終了対象ではない。`--mcp-stdio` ではMCPを標準入出力に切り替え、停止時は併設HTTPも終了する。

### ブロック状態遷移

| 現在状態 | 契機／事前条件 | 処理と観測 | 次状態 | 終了後条件 |
|---|---|---|---|---|
| 未開始 | 単体stdioまたは共有OAuthの起動構成 | 入出力／待受を取得 | 待受中／拒否 | 拒否時はアプリケーション呼出し0 |
| 待受中 | 認証・protocol一致の要求 | decodeし公開契約へ一回搬送 | 実行中／要求拒否 | transport metadataをAuthorityへしない |
| 実行中 | 結果、切断、parent EOF、signal | encode、取消、進行要求join | 待受中／終了中 | 切断を成功へ補正しない |
| 終了中 | shutdown開始 | 新規受付を止め、要求・socket・listenerを閉じる | 終了／不明 | listener不存在、進行要求0、listener解除 |
| 不明 | close／joinを確認不能 | 閉じた失敗結果を返す | 終了待ち | Application成功やcleanup完了を主張しない |

Transport再接続は新しい接続Lifecycleであり、切断した要求のAuthorityや未確定結果を暗黙継承しない。stdio EOF、HTTP切断、Process signalを同じ通知名だけで同一のOS Evidenceにしない。

## 6. 正常・準正常・異常

Topic／Meetingの公開名・説明・入力スキーマはHTTPと同じ `transport/catalog.ts` の操作表から得る。共通の入力組立てから `service/topic.ts`・`service/meeting.ts` の種別固有の検査を使い、対象照合と書込み前後の認可は `session/access.ts` が担う。MCPは対象IDを引数で指定し、共有ではリポジトリIDも必須とする。ID書式、`limit` 1〜50、`states` 最大4は配送前に検査し、利用者から期待改訂を受け取らない。検索条件やカーソルの意味は文書モデルが検査する。入力拒否と未知の実行故障を区別し、公開が許される書込み結果には共通の固定理由を返す。例外本文・パス・秘密値を公開せず、内部エラーだけで未保存や後片付けの成立を主張しない。この義務は`QA-000005`／`CPR-IT-012`へ接続する。

昇格先CHGと、Outcomeの移管先Topic／CHGは固定ID書式を配送前に照合する。owner／none参照へID制約を足さない。create／updateのMarkdownはDomain公開Parserを純粋な入力検証として用いる。Parserの拒否は入力のTool失敗として返し、保存呼出し以降の例外は実行のTool失敗とする。正常結果・競合・対象不存在の操作結果は維持する。

| 区分 | 代表例 | 期待する処置 |
|---|---|---|
| 正常 | 正しいMCP requestをstdioまたはlocalhost HTTPから受信 | CoordinatorのTask／Objective公開要求へ変換し、canonical結果をMCP responseへ投影する |
| 準正常 | 同じrequest identityを切断後に再送 | 新しいObjectiveを生成せず現在結果を返す |
| 準正常 | Coordinatorが判断待ちまたはRecovery要求を返す | 状態を保持して必要な次操作を返し、失敗または成功へ丸めない |
| 異常 | 未登録Tool、メソッド別 `params` の非対応項目、過大本文、不正な通信形式 | Coordinatorを呼び出さず通信段階で拒否する。通常要求の最上位と `_meta` の未知項目は拒否理由にしない |
| 異常 | 登録済みToolの不正な引数 | Coordinatorを呼び出さずTool失敗として返す |
| 異常 | MCPクライアントから管理書込みを要求する | 呼出し元のロールを問わず、公開していないToolとして拒否し、管理状態を変更しない |
| 異常 | 認証、Project BindingまたはAuthorityが不明 | Effect 0で拒否する |
| 異常 | connection切断またはresponse書込み不明 | Application結果を捏造せず、再取得可能なIdentityを保持する |
| 異常 | MCPとCoordinatorの結果Schemaが不一致 | 閉じた変換で拒否し、部分結果を公開しない |
| 異常 | HTTP認証、Originまたはmirror headerが不一致 | Applicationを呼ばずHTTP／Protocol errorで停止する |
| 異常 | Content-Length途中、slow body、idle keep-aliveまたはApplication実行中にServer終了 | 新規acceptを停止し、body reader、Application、handler、socketを回収してから終了を確認する。Node.jsが重複Signal eventを受領してもlistenerを先に解除せず、終了失敗を成功へ変えない。OS／ConsoleからのSignal配送は別の実行環境検証とする |

## 7. 検証と完成境界

単体試験はProtocolと変換、結合試験はstdio byte、UTF-8、framing、取消、切断、再送および結果投影、総合試験は実ProcessからCoordinator公開Applicationまでを確認する。Coordinatorの正常、判断待ち、Recovery、取消、Identity不一致および結果Schema変更を利用側回帰へ含める。

MCP packageの作成、stdio／HTTP起動またはtool一覧取得だけでは完成としない。認証済み主体からObjective、Decision、Project Stateの公開結果までの縦断、Authority非生成、切断時取消、資源回収、内部Path参照0、およびCoordinatorとMCPのSchema対応を確認する。HTTPはlocalhost限定、認証、Origin、mirror header、payload境界、Server終了時のApplication取消・join、Node.js Signal event受領後に終了確定までlistenerを保持する単一の公開Launcher配線、およびServer終了結果の観測が揃った場合だけ現行範囲を完成とする。実OS／Consoleから公開ProcessへのSignal配送と、その操作中のApplication終了は未評価として分離する。

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | この観点を成立させる構造と責務が存在するため。 | Qualityへの引渡しで責務差を別の設計項目として固定する。 | 具象差を一つの分岐へ畳まず、各導出キーの正常条件と反証条件を保つ。 | 新しい具象を追加した場合、対応する導出キーと利用側の再確認が必要になる。 | `mcp.stdio-transport`<br>`mcp.localhost-http-transport` |
| Common Contract | Required | この観点を成立させる構造と責務が存在するため。 | stdioとlocalhost HTTPを、同じTool、認証済みSession、構造化結果および取消契約を運ぶTransport契約へ揃える。 | TransportはDomain意味やAuthorityを作らず、framing、接続、切断と結果搬送だけを所有する。 | Transport追加によりTool挙動、情報公開、取消またはError語彙が変わる。 | `mcp.stdio-transport`<br>`mcp.localhost-http-transport` |
| Creation／Selection | Required | この観点を成立させる構造と責務が存在するため。 | Authority、入力または配置条件を満たした後にだけ具象・処理経路を選ぶ。 | 選択前の検証と選択後のIdentityを分け、未確認時はEffect 0とする。 | 選択条件の変更はTrust、Authorityまたは利用側契約へ波及する。 | `mcp.stdio-transport` |
| State-dependent Behavior | Required | この観点を成立させる構造と責務が存在するため。 | 入力・処理中・完了・失敗・観測不能を区別して振る舞いを決める。 | 状態を空値や成功へ畳まず、同じIdentityで終了条件まで追跡する。 | 状態追加・統合はRecoveryと観測契約へ波及する。 | `mcp.stdio-transport` |
| Composition／Recursion | Required | この観点を成立させる構造と責務が存在するため。 | 複数の局所責務を公開結果へ合成し、部分成立と全体成立を分ける。 | 各局所結果を保持し、必要な全要素が揃うまで上位完成を表示しない。 | 構成要素の追加時は完成条件と全Consumerを再確認する。 | `mcp.stdio-transport`<br>`mcp.localhost-http-transport` |
| Lifecycle Ownership | Required | この観点を成立させる構造と責務が存在するため。 | Process、Handle、一時物、秘密または公開SnapshotのOwnerと終了条件を固定する。 | 成功・失敗・取消の全経路で資源回収または同一Identityの回復義務を残す。 | Owner変更は取消、Recovery、終了後条件へ波及する。 | `mcp.localhost-http-transport` |
| External Boundary | Required | この観点を成立させる構造と責務が存在するため。 | 外部境界ごとに要求、受理、Effect、結果搬送および終了後状態を分ける。 | 境界の成功を要求発行だけから推定せず、段階に応じた観測を必須にする。 | 境界変更は直接境界からSystem／E2Eまでの検証範囲へ波及する。 | `mcp.localhost-http-transport` |

同じ責務へ二つ目の具象実装を追加する場合は、共通契約へ昇格するかを評価する。昇格しない場合は、同じ責務ではない、または局所分岐の方が単純で影響が小さい理由を記録する。特定のDesign Pattern名は必須にしない。

## 上流UI／SPEC Detailとの関係

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000005、ARCH-000012、ARCH-000013、ARCH-000015のSource Definition | 同Traceability表の担当Detail ID（次行の鍵断面を除く） | Covered（既存対応。今回再評価せず、現在実装の証明ではない） | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |
| 同Traceability | ARCH-000013、UI-000008／SPEC-000012 | SCR-000008／BHV-000012の`PRT-000008.spec-000012`におけるMCP鍵操作非公開境界だけ | Partial | 非公開契約は§3.3。具体公開API・全Consumer・Quality・Source照合と新しい実境界検証は未完了。鍵意味・Host処理はAccess Management、通常表示はWorkbenchへ戻す |

担当Interaction Relation: `PRT-000004.spec-000002`、`PRT-000004.spec-000006`、`PRT-000004.spec-000007`、`PRT-000007.spec-000011`、`PRT-000008.spec-000012`、`PRT-000016.spec-000021`、`PRT-000016.spec-000026`、`PRT-000016.spec-000027`

本領域は上記Relationの配置責務を局所所有する。Detailを新しい要求として解釈せず、対応ARCH-IDが所有する配置・境界・状態・観測の制約として実現する。

Checklist評価根拠: 既存の非鍵能力、二ModeのRepository指定とTransport設計を保持した。旧Credential Tool候補は撤回し、鍵断面は非公開境界だけをPartialで担当する。下のチェック済み項目は既存設計範囲の評価であり、新Owner接続・現在Source・Quality・実境界の完成を意味しない。既存QA-000001／004／007／009およびstdio ST-012／HTTP ST-013の過去判定を新境界へ流用しない。鍵非公開の新しい検証義務は本書の「Qualityへの引渡し」からQualityが具体化する。

最新固定8分担の限定独立レビューは当時の範囲だけに適用する。登録解除結果と鍵非公開境界の詳細伝播は候補反映・今回の契約・品質の限定独立レビュー済み・残指摘0である。旧観測・Checklistは当時の限定範囲を維持し、Quality・Source・本番接続・実境界の完成根拠へ流用しない。

## Checklist

- [x] 関連するARCH-IDと担当する責務断面を明示した
- [x] 10種類の詳細成果物を全数Applicability判定した
- [x] Requiredを実在する節または成果物へ接続した
- [x] N/AにArchitecture上の理由を記録した
- [x] 8種類のEngineering Concernを全数評価した
- [x] PASSを設計済みの意味に限定した
- [x] Component、Interface、Data／StateおよびSequenceを必要な粒度で具体化した
- [x] Failure／Recovery、ObservabilityおよびSecurity Boundaryを具体化した
- [x] 7種類のImplementation Structure観点を全数Applicability判定した
- [x] 二つ目の具象実装がある責務で、共通契約への昇格または非昇格理由を評価した
- [x] Qualityへ渡す設計項目を局所的な導出キーまたは同等に一意な参照へ接続した
- [x] Qualityへ対象、正常条件、反証する失敗、観測および終了後条件を渡した
- [x] Human Inputの必要性とOpen／Gapを評価した
- [x] 現行実装との照合をReality Auditとして分離した
- [x] Source構造をCanonical詳細設計へ逆輸入していない
