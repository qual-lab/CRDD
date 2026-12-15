# 作業領域と実行基盤の責務設計

成果物種別: Architecture詳細設計（横断契約）
詳細設計領域: coordinator
状態: Candidate（現行契約を記述。全体回帰・実データ切替・実AI・実Dockerの確認とは区別）
維持責任者・決定権限: Qual-Lab
最終更新日: 2026-12-15
対象: ARCH-000004／ARCH-000008／ARCH-000009／ARCH-000011／ARCH-000012／ARCH-000013／ARCH-000015

## 1. 目的と適用範囲
作業領域（Workspace）は一つのリポジトリに所属し、人間とAIが変更を扱う場所である。通常作業（Direct）と独立作業（Isolation）のどちらも、作業領域ごとに待機行列（Queue）を一つ持つ。待機行列はTask IDと試行IDを順に持ち、Task定義や実行結果を所有しない。

Gitの作業ツリーを分けることと、AI実行環境の隔離は別である。DirectとIsolationは同じ実行・取消・回復の契約に従う。開発用 `.env` と本番の秘密、Provider Homeの保護は[Docker Isolationの共通方針](../docker-isolation/01_Architecture.md#workspace-isolation-policy)に従う。`allowedPaths` は指示・確認に使い、OSによる書込み制限の代わりにしない。

作業領域の再編に至った棚卸し・試作・実測は[変更計画](../../../99_Roadmap/Changes/CHG-000082/workspace-parallel-execution-plan.md)に残す。現在の実装・品質の判定に過去の候補固定や専用AI経路の結果を流用しない。

## 2. 方式・識別・所有境界

| 方式 | IDと作業場所 | 寿命 |
|---|---|---|
| 通常作業（Direct） | `direct`。既存の作業ツリー・現在の未コミット変更を使う。 | リポジトリの通常作業ツリー・ブランチを作成・破棄の対象にしない。 |
| 独立作業（Isolation） | 小文字UUID。専用ブランチ `crdd/workspace/<uuid>` と `.crdd/workspaces/<uuid>/worktree/`。 | 指定のコミットから作成する。複数のTaskやコミットを保ち、試行の終了・取消や期限だけでは破棄しない。 |

所属リポジトリと作業領域を照合する。IDや起動位置だけで実体・認可を決めず、別の作業領域へ代替しない。共有では対象に対する現在のGitホスト権限を確認し、閲覧許可・管理ロールだけを実行や書込みの許可にしない。

## 3. Packageの責務と依存方向

| 担当 | 所有すること |
|---|---|
| CRDD Server | WorkbenchとMCPの共通操作、リポジトリと現在の本人の認可、作業領域の登録・Git操作の入口、受付後の引継ぎ。Workbenchは同じServerのHTTPを使い、MCPを経由しない。 |
| Coordinator | 選択された作業領域での実行・独立レビュー・回収とObjectiveの調停。元の試行に相関した結果を保存担当と上位へ渡す。 |
| 実行モデル（Execution Model） | リポジトリ内の定義・試行・作業領域登録・待機行列・判断・技術記録と、対象別の短期保存排他。 |
| Version Control | 作業ツリー・ブランチ・変更一覧・差分・ステージ・コミット・マージ・送信のGit処置。Taskの採否や認可を所有しない。 |
| Executor／Docker Isolation／AI Adapter | 提供元の計画と実行、環境・実行資源の技術的な隔離、取消、回収。借りた作業ツリーの寿命やGit採否は扱わない。 |
| Access Management | 共有での主体・登録・ロールの管理。Gitホストでの内容権限とは区別する。 |

CoordinatorはServerを参照しない。Workbench Serverが公開受付と引継ぎを担当する。Coordinator CLIは診断・認証・回復・保守の操作を扱う。

## 4. 配置とRoot解決

検証済みリポジトリ直下の `.crdd/workspaces/` を使い、名前と削除中の印は `workspace.json`、待機行列は `queue.json` を正本とする。Directで表示名をまだ保存していなければ既定名を使う。Task・Objectiveや技術記録の詳しい配置は[分割保存の正本](../execution-model/03_Repository_Storage.md#分割保存)に従い、インストール先、現在のカレントディレクトリ、別のWorktreeを保存先にしない。

新規作成は `baseBranch` と `baseCommit` を照合し、指定したコミットから専用資源を作る。元ツリーのステージ済み・未ステージ・無視対象外の未追跡変更は引き継がない。対象に未コミット変更があれば、引き継がないことを明示した場合だけ作成を認め、元ツリーと通常インデックスを操作しない。サブモジュールの準備・破棄とGit実体の確認は[Version Controlの作業ツリー契約](../version-control/01_Architecture.md#git-worktree管理の実装契約)に従う。子の固定コミットがDirectの手元のコピーにない場合も作成は成功し、子は未展開のまま残る。未展開の子は、Task試行の引渡し時に手元のコピーから展開する。手元にない場合は試行を受け付けず、権限のある人の取得を待つ。受付・引渡し・起動直前は同じ配置の確認（`assessWorkspacePlacement`）を使う。受付後に止まった場合、待機の理由なら試行を受付済みのまま残し、それ以外は起動せず理由付きで失敗にする。保存の契約は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)、利用者への返し方は[Workbench Server](../workbench-server/01_Architecture.md)に従う。作業領域の一覧・個別取得は子の状態を返さない。子の状態の表示は、サブモジュールの追加・削除・版の切替え（D8）で扱う。

作業領域の管理領域はGit追跡・Checkerの一般探索・AIの自動収集・通常のビルドから除外する。管理された `.crdd/` と使い捨ての一時領域 `.crdd-tmp/` のローカルGit除外は、書込みを伴うリポジトリ環境をServerが用意するときに、Root直下だけに効く2行（`/.crdd/`・`/.crdd-tmp/`）としてVersion Controlへ一回で登録し、Coordinatorは登録しない（判断H11。登録後に除外が消されてもCoordinatorは気づかない）。当初の `.crdd/` だけの登録は、一時領域の `.crdd-tmp/` への分離（R1の是正）と、部分成功を防ぐ一括登録の是正（第3回再レビュー）で置き換えた。登録の手順は[Server設計](../workbench-server/01_Architecture.md)に従う。実行とレビューでの作業領域の扱い、Git管理領域、資格、機密の保護は[隔離契約](../docker-isolation/01_Architecture.md#workspace-isolation-policy)と[試行の設計](03_Task_Architecture.md#work-attempt-independent-review)に従う。

## 5. 状態・競合・終了条件

| 操作・状態 | 排他と終了後条件 |
|---|---|
| 作成 | 対象の実行枠を使用し、共有Git登録の変更だけを別の作業領域とも排他する。Git登録と実体が確認できた後に待機行列を公開する。途中の名前だけでは登録済みとしない。 |
| 試行・書込み・改名 | 対象の作業領域の実行枠を使う。別の作業領域には業務上の排他を拡張しない。Provider Home、共有Git登録などの資源は各担当の競合規則に従う。 |
| 保存 | Task・Objective・待機行列の対象別の短期保存ロックを使い、GitやProvider・Dockerを待つ間は保持しない。論理上の調停所有権、物理実行枠、保存のロックを区別する。 |
| 破棄 | Directは拒否する。Isolationは実行・受付との競合を確認し、対象の `workspace.json` に `deleting: true` を置く。同じ破棄操作で確認できる残りの専用Git資源・保存だけを処置し、無関係なファイルを削除しない。別の削除記録・削除済みIDは持たない。 |
| 取消・失効・親プロセスの喪失 | 試行の結果・回復参照を保全し、観測不能を不存在・成功・再実行許可にしない。借用ツリーや既存の未コミット変更を削除・resetしない。 |

同じHostのプロセス間での保存と排他を扱う。複数Hostでの共有Filesystem利用を保証しない。現在の記録がない場合は旧保存へ戻らず、[版の切替手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

#### 作業領域どうしの取り込み

ステージとステージ解除、コミット、マージ、プッシュは別の明示操作とする。コミットはステージ済みの内容を確定する。マージは取り込み先と取り込み元の作業領域（DirectとIsolationのどちらも）とコミットを指定し、通常のGitマージを行う。両方の実行枠を待たずに取得し、競合は取り込み先の作業ツリーに残す。専用Ref・候補記録・シミュレーションは作らない。Gitマージの成立はObjectiveの成果受入を意味しない。

取り込み・プル・コミットで宣言から外れた子（サブモジュール）の手元のコピーは、その操作の中で整理する（[Version Controlの整理](../version-control/01_Architecture.md#workspace-submodule-retire)）。CoordinatorとTaskはコミットしない（Git内部状態への書込みは隔離で拒否する）ため、この整理はServerの明示操作だけで起きる。

詳細な公開契約は[Workbench Server設計](../workbench-server/01_Architecture.md)を参照する。過去の候補固定と採否の実装・判断は[変更記録](../../../99_Roadmap/Changes/CHG-000082/workspace-runtime-inventory.md#採用git統合のsource接続と実git確認)に残す。

#### Workbench／MCPの公開接続契約

両入口は同じServerの処理へ接続し、試行の実行はCoordinator、Git操作はVersion Controlへ渡す。Coordinatorへは、ServerがVersion Controlから組み立てたリポジトリ環境を渡す。Root・保存との結び付け・現在認可はServerが扱い、外部入力へ露出しない。共有では対象に対する本人の読み取り／書き込み権限を操作別に要求し、管理ロールだけ、失効、対象差、観測不能では許可しない。単体は起動時に検証した固定Rootを維持し、共有の拒否から単体へ切り替えない。

一覧は上限と継続位置を持ち、登録済み作業領域のIDと名前を返す。待機行列のID・保存世代・絶対パス・資格・保存領域全体は公開しない。変更確認は現在のファイルの差分を返す。取り込む変更は通常のステージとコミットで確定する。削除・バイナリ・欠測・切詰めを全文確認済みへ変換しない。

作成・改名・破棄・通常コミットのマージは別々の明示操作とし、保留の設定・解除は提供しない。実行先は開始時に作業領域のIDで指定する。作業領域ごとに待機行列を一つ持ち、別の待機行列への割当は行わない。改名・破棄では対象の実行と競合しないことを内部の排他で確認する。採用済みや参照解除済みという外部申告を判定の代用にしない。Taskの完了から自動でコミット・マージしない。Serverは本人認証を人間の個別指示の証明とはみなさない。

送信前取消はOwner処置0。Ownerへ開始後は同期Git／Writerの終端まで待ち、取消・応答喪失をRollback・未処置へ丸めない。明示再観測・同操作再入場を利用し、自動再送しない。公開時にも現在許可とSignalを再確認する。Source切替・実公開結合・人間UATの成立範囲を別に記録する。

### 単発Taskの試行と回復

単発TaskもObjective配下のTaskも、指定した作業領域で通常の試行として扱う。RESTとMCPは同じサーバーの実行サービスへ渡す。専用の相談・編集依頼は設けない。受付後の照会と取消はTask ID・試行IDを使い、作業領域の待機行列にはその二つだけを入れる。保存の正本は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)、公開結果は[Serverの契約](../workbench-server/01_Architecture.md)に従う。

開始と再入場は、所属リポジトリ・作業領域の配置と現在の認可を確認する。実行対象は選んだ作業領域のツリーであり、所属リポジトリや起動位置へ暗黙に切り替えない。実行枠は作業領域ごとに取り、終了確認前の別の実行を許可しない。取消の受理、実行の終了、資源の回収、終端保存は別に判定する。結果不明なら元の試行・回復参照を保ち、観測できない停止を不存在として扱わない。失効した利用者へ結果や回復参照を返さない。

Taskの定義と試行の結果はTaskが持ち、実行の読取り投影や生のProvider応答を別の依頼台帳へ複製しない。照会できないことを空の結果とせず、応答不明を理由とする自動再送はしない。Taskの完了は、作業領域の削除・Gitのコミットやマージを発行しない。変更の確認は現在の作業領域を読む専用操作で行う。

### Objectiveの作業領域と成果受入

Objectiveは調停を始めるときに作業領域を一つ指定し、配下のTaskはすべてその作業領域で実行する。依存関係がなくても同じ作業領域には同時に編集を発行しない。別のObjectiveや単発Taskは受け付けられるが、先のObjectiveが論理的な所有を終えるまで同じ作業領域では実行しない。停止中や判断待ちには論理的な所有を保ち、実行していない間まで物理的なロックを保持しない。別の作業領域の実行は妨げない。

Directでは現在の作業ツリーに、Isolationでは指定した独立ツリーに変更を残す。次のTaskがそのツリーを引き継ぐ。Taskごとの作業ツリーは作らず、試行の正常終了・再入場・回収だけでコミット・マージ・作業領域の破棄は発行しない。Git操作は[Serverの契約](../workbench-server/01_Architecture.md)に従う。

後続のTaskは、今回の調停に属する直前の試行の終了・回収を確認してから選ぶ。照会と回復は保存済みのTask・試行を対象にし、不明を理由に新たな試行を起動しない。成果受入は終了した調停とその試行の根拠を対象にする。GitのHEADやマージ記録は受入条件にせず、成果受入によってGitを変更しない。状態・判断・実行枠の照合規則は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。

## 7. Qualityへの引渡し

| 導出キー | ARCH | 必要な保証 | 試験段階・実境界 | 主なQA |
|---|---|---|---|---|
| `coordinator.workspace-task-target` | 000004／000012 | 共通Task、対象結合、複数Process・取消・再入場 | UT／IT／ST／UAT、実保存・公開入口 | QA-000003 |
| `coordinator.workspace-code-candidate` | 000015 | 固定Git成果、明示採用、元変更保全、非コード提案との区別 | UT／IT／UAT、実Git・正本書込み | QA-000005 |
| `version-control.git-workspace-lifecycle` | 000009 | 作成・登録・Branch・Merge・除去、dirty・共有Ref・部分成立 | IT、実Gitの取得から終了まで | QA-000007・新RFD-IT-029 |
| `domain-model.workspace-placement` | 000011／000009 | 所属Repository、追跡／探索除外、保持・清掃 | UT／IT／ST／UAT、実Filesystem | QA-000008 |
| `access-management.workspace-content-separation` | 000013 | 内容領域と作業対象の分離・要求ごとの認可・非開示 | UT／IT／ST／UAT、保存・公開入口 | QA-000007 |
| `docker-isolation.workspace-borrowing` | 000008 | 最小Mount、終了後の実行資源回収、継続成果保全 | UT／IT／ST、実Mount・Process・取消 | QA-000006 |

正式項目の判定と試験IDは各品質定義が所有する。実Git・実保存・実子プロセスを使った結果と、代役による隔離・AIの確認を区別する。旧候補や既存の基準試験の結果を、現行の全体回帰・実AI・実Docker・利用者受入へ繰り越さない。
