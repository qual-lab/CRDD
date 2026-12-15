# Coordinator Runtimeの利用・回復・検証手順

Status: Candidate (v0.22.0)
Owner: Qual-Lab
Last Updated: 2026-12-15

## 目的と適用範囲

Task・Objectiveを利用する人は[CRDD Serverの起動と接続](04_MCP_Server.md)から始める。本書は実行前の確認、管理担当者の診断・認証・回復、版の切替、開発時の検証を扱う。利用者向けの契約は[現行振る舞い参照](../05_SPEC/07_Current_Behavior_Reference.md)、資源と回復の設計は[Coordinator詳細](../06_Architecture/Details/coordinator/01_Architecture.md)、検証済みの範囲と残件は[品質の現在状態](../07_Quality/01_Quality_Center.md)を参照する。手順を実行しただけで準拠・採用・リリースは成立しない。

## 現行の実行準備と保存形式

Coordinatorは現在Operation、完全選定・役割・試行、Packetと観測済みHome四値を同期prepareへ渡し、返された計画を直接開始へ接続する。選定／Home Grant、Prepared専用Store・消費操作・期限を手順として要求しない。実Homeのwx排他、Executorの一回開始・取消・終了待機、DIの資源回収、元Recovery記録を別々に確認する。

新規の技術記録と再入場には[操作識別情報](../06_Architecture/Details/coordinator/01_Architecture.md#docker-operation-identity)を使う。現行の保存先にある不正・欠落記録は補完して再実行しない。廃止した保存先は検査・読取り・変更・削除せず、互換Readerや自動移行は行わない。

外部Providerへの送信は、Serverの認証・認可、Task定義の固定、認識済みの秘密（Secret）の拒否、Docker隔離と追加通信先（`.crdd/config/network-policy.json`）で扱う。Repository-localの外部送信方針（`.crdd/config/external-send-policy.json`）はv0.22で撤去した（[設定の撤去](#config-field-removal)）。

依頼前に作業領域全体の情報分類を確認する。追加通信先は各段のTask Packet発行時に読み直す。ファイルがない場合の追加通信先は `registry.npmjs.org`、`pypi.org`、`files.pythonhosted.org` の3件とする。`{"allowedHosts":[]}` は追加先なしを示す。提供元の固定先は残る。明示した一覧は既定の3件を置き換える（[構成モデルの追加通信先の設定](../06_Architecture/Details/configuration-model/01_Architecture.md#network-policy)）。不正または読取り不能なら設定を直すまで起動できない。リポジトリへの書込み権限を持つ人の変更は、プルなどで取り込むと設定に反映される。Serverホスト上でこのファイルに書き込める人も直接変更できる。試行中に変更すると、同じ試行でも後続の段には変更後の追加通信先が適用される。

<a id="config-version-field-removal"></a>
v0.22では、構成モデルが読む設定ファイル5つ（`repository-manifest.json`・`ai-selection.json`・`coordinator.json`・`execution-intelligence.json`・`network-policy.json`）から版の欄（`schema`・`contract`と`revision`・`schemaRevision`・`version`）を廃止した（[構成モデル](../06_Architecture/Details/configuration-model/01_Architecture.md#no-version-field)）。旧形式は自動変換せず、版の欄を未知キーとして既存の不正理由で止まる。共有モードの起動時だけServerが読む任意の`mcp-server.json`・`workbench-server.json`（公開Originだけ）は版の欄を持たない形のままで、この移行の対象外。移行は次の順で行う。

| 順 | 処置 |
|---|---|
| 1 | 旧版の固定コミットを基点に受け付けた未完了の試行・Objectiveは、移行前に終えるか、移行後に作り直す |
| 2 | 対象Repositoryの`.crdd/config/`の5ファイルから版の欄だけを削除し、他の値は変えずにコミットする。下の[設定の撤去](#config-field-removal)も同じコミットで行う |
| 3 | 子（サブモジュール）が自分の設定を持つ場合は、子でも同じ削除をコミットし、親が固定する子のコミットを更新する |
| 4 | 版の欄を削除したコミットができるまで、そのRepositoryでは外部送信とTask・Objectiveの実行を開始しない |

<a id="config-field-removal"></a>
v0.22では、使われていない設定と欄も撤去した。旧形式は自動変換しない。

| 対象 | 変更 | 移行 |
|---|---|---|
| `external-send-policy.json` | 撤去。新版は読まず、残っていても未知のファイルとして止めない | 不要になったファイルは、決定権限者の確認後に削除してよい（任意） |
| `repository-manifest.json` | `displayName`・`capabilities`・`contextSurfaces`・`externalSendPolicy`の4欄を撤去し、`projectId`・`repositoryId`・`repositoryRole`だけを持つ | 4欄を削除してコミットする。残っていれば`repository_manifest_invalid`で止まる |
| `ai-selection.json` | 役割`coordinator`・`result_integration`を撤去し、`executor`・`independent_reviewer`だけを持つ | `roleDefaults`と`overrides`から2役割を削除する。残っていれば`ai_selection_config_invalid`で止まる |

## 通常実行と正式配布の分離

現在の方針は[Coordinator詳細の三分離](../06_Architecture/Details/coordinator/01_Architecture.md#9-通常実行追跡正式配布の分離)に従う。CRDD独自署名、署名Manifest、署名Runtime Capabilityは通常Task・認証・回復の事前準備にしない。通常入口は選択Checkout／Package・現在の要求認可・必要Artifactの同一性を確認する。正式配布の真正性検査は必要時の別手順とし、通常実行許可を発行しない。

廃止した方式と公開済みの版は[リリースと過去版の参照](#リリースと過去版の参照)で区別する。現行候補の実行可能範囲は、同じ候補で確認した結果だけから判断する。

## 合成Repositoryの設定保存前提

状態Reader・Workspace回収等がLock用Workerを生成する確認は、Repository内に保存した通常のTypeScript／JavaScript Fileを`node <file>`で起動する。`node --input-type=module -e`の引数はFile Workerへ継承されると起動不適合になるため、この確認経路には使用しない。Lock取得不能から残存Lockや競合を推定せず、通常File入口での既存Reader確認と区別する。Lock Fileの削除、排他解除、新しいLock機構で代替しない。

フロントAIが検証用Repositoryを`git init --template=`で新規作成する場合、空templateでは`.git/info`も生成されない。検証入口自身が所有する新品fixtureに限り、`.git/info/`と空の`exclude`を明示準備してから正式な設定保存APIを呼ぶ。既存の`verify-workspace-ai.ts`のfixtureもこの準備を行っている。製品の保存処理へGit管理領域の自動補修や除外登録の迂回を追加しない。

Workbench経由の合成Contextは、Metadataと見出しだけでなく、現行Project Context Readerが要求する各節の表も用意する。実AIの入口を開く前に`readLocalProjectContextDocument`で同じ合成Project IDを読めることを非AIで確認する。`project_context_table_missing`をProvider失敗と扱わず、Readerの条件を緩めて代替しない。

- 準備不足で保存が拒否された場合は、固定語彙の`status`・`reason`と既存の`setupFailure`によるEffect・回収状態を区別する。成功値だけをassertして元の拒否理由を失わない。
- `.gitignore`への`.crdd/`・`.crdd-tmp/`記述だけを、正式なRepository-local除外登録の成立と扱わない。
- 合成保存・読戻しを外部AIなしで確認し、拒否・unknown時はAIを起動しない。既存Repositoryや由来不明のGit領域を、このfixture準備の対象へ広げない。
- 正常・失敗時とも今回のexact試験物だけを非使用・非link・外部Worktreeなしの確認後に回収し、不明な回復参照や残存を強制削除しない。

準備不足の拒否と明示準備後の保存は、既存`RCM-IT-005`の[AI選択Store契約試験](../40_Develop/configuration-model/tests/integration/ai-selection-store.contract.test.ts)で照合する。この局所確認は実AI・認証・Dockerの成立を示さない。

### 作業領域の検証で確認できる範囲

[作業領域の手動検証](../40_Develop/crdd-server/tests/system/manual/verify-workspace-ai.ts)の `--preflight` は、合成リポジトリの分割保存と作業領域の操作を確認する。AIを実行せず、Docker資源も作成・起動・再起動しないが、試験の前後に既存Dockerの一覧と状態を読み取る。開始前に観測できない場合や稼働中のコンテナがある場合は停止する。

編集と独立レビューの組合せを一つずつ指定する。`--external-send-confirmed` はCodexで編集してClaudeでレビューし、`--external-send-confirmed-claude-executor` はClaudeで編集してCodexでレビューする。いずれも外部送信の明示承認後だけ、Direct／Isolationでそれぞれ一つの分割試行を起動して終了を待つ。試行ごとに初回の実行・レビューと追加の是正・再レビュー1周までとし、継続判断は適用しない。役割ごとの提供元、Task正本、各段階の回収を確認し、元のリポジトリ・Gitの変更と照合してから試験先を片付ける。取消後に再送せず、観測不能・継続判断待ちでは試験先と得られた回復参照を保持する。代役での確認は実Provider・実Dockerの確認を代替しない。

実行役の説明文を端末へ表示する専用の診断は撤去した。AI Adapter内部の解析を試験側で再実行していたためである。実行役・レビュー役の出力が正式な解析入口へ届くことは、Executorの試験で確認する。

## 開発計測

Coordinatorの開発計測Script（旧`scripts/benchmark.ts`）は撤去した。性能の開発計測は[MCP Serverの手順](04_MCP_Server.md#http-apiとmcp-stdioの性能計測)を使う。旧方式の計測結果は現行方式の性能根拠に使わない。

## 通常回復NamespaceのNode境界試験

通常回復Namespaceは、承認済みのNode中心Policyに従い、Coordinatorの既存Directory生成処理を使う。専用Native保護Toolとfixture、旧observe／initialize modeは退役した。SID／DACL・祖先Handleの同等性は主張しない。専用TEMP保護はOS設定・運用の前提で、共有・保護不明ACLをNodeが自動拒否する保証はない。Provider Homeの保護と、実行モデルによるリポジトリ内の保存排他は別契約として維持する。AppDataの旧共有ロックは使用しない。

通常の反復確認はCoordinatorのhost-recovery-namespace.integration.test.tsとhost-recovery-record.contract.test.tsを使い、新品Repository-local領域で生成・再利用・不適合拒否・部分失敗・記録照合を確認する。各試験の自己生成領域だけを元実体・非使用確認後に回収し、不明・失敗時はexact対象を保持する。既存の共有Namespace、過去保持物、旧runの名前や時刻を削除根拠にしない。

## 実行前の確認

1. 対象Repository、固定配布版、実行Node、選択ユーザー、許可された目的・送信先・情報範囲を確認する。
2. 選択したclone／submodule／作業Checkoutと固定公開入口を確認し、基準Commit／Treeと実際の差分、必要CLI・Image・設定の同一性を追跡する。CRDD署名の欠測だけを通常実行の拒否理由にしない。未確認Publisher・開発branch・変更済みCheckoutを公式真正性確認済みと表示しない。
3. `capabilities --json`と診断結果を確認し、必要な準備が不成立なら止める。Helpに存在しないcommandを推測しない。
4. 許可範囲内のTaskを実行し、結果と回収状態を確認する。Workspaceの変更は検証してから明示固定・採用・不採用を判断し、正本への採用は人間の決定権限に従う。
5. 不明な残存、Identity差、失効または手動回復要求では通常Taskを再試行せず、仕様が示すexact IDと専用回復手順へ戻す。
6. 実行結果はCHGまたは品質保証の記録へ返す。日々のログをこの手順へ累積しない。


<a id="common-launch-entry"></a>

## 毎回の起動方法を組み立てない

TaskとObjectiveはサーバーのREST・MCP、またはWorkbenchから操作します。診断・認証・回復・保守は、同じServer入口（`template/tools/crdd-server.ts`、開発Checkoutでは `40_Develop/crdd-server/bin/crdd-server.ts`）の管理サブコマンド `doctor`・`recovery`・`maintenance`・`auth` で行います。旧Coordinator CLI（`template/tools/crdd-coordinator.ts`）は撤去しました。オプションと終了値は維持し、JSONの出力項目は下表の現行契約に従います。検証済みNodeと同じ配布物を使い、利用可能な管理操作は `crdd-server capabilities --json`、一覧は `crdd-server help` で確認してください（`crdd-server --help` はServerの起動オプションを表示します）。管理サブコマンドはServerを起動しません。
対象→操作の同じ入口へ必要な--jsonを指定する。旧interactive／automationと検証Script用の起動モードは受理しない。固定検証Scriptは上記の直接入口を使う。Coordinator専用の`sign-release`／`promote-release`は廃止した。通常Taskの準備として署名・Manifest昇格を行わない。正式配布の署名が必要なら、配布Ownerが独立した汎用Artifact署名の適用を判断する。

通常の試行は、Docker Desktopが休止していれば、資源を作らない一覧問い合わせへの応答を待つ。起動が必要なときだけ起動し、利用可能を確認してから試行用Hostを作る。試行の結果に起動失敗の理由と `manualRecoveryRequired: true` があり、回復IDがない場合は、Docker Desktopとその起動状態を人が確認する。存在しない試行用の技術回復を試みない。Doctorと明示回復ではDocker Desktopを自動起動しない。承認後の単段Provider検証も、個別の試験領域を作る前に同じ起動確認を行う。

サブモジュールを含むリポジトリでは、子を実行役へ読取り専用で渡す。子の扱いはDirectとIsolationで同じで、試行の開始の直前に子を展開・変更しない。

| 子の状態 | 試行の開始 | 利用者の対処 |
|---|---|---|
| 子の追加・削除が未コミット（他の子の状態より先に判定） | `workspace_submodule_uncommitted` で止まる | 親で子のパスと `.gitmodules` をステージしてコミットするか、追加・削除を取り消してから開始し直す |
| gitlinkどおり | 始める | なし |
| 版違い | 始める。戻さずに渡す | なし |
| 未展開（`.git` があってもHEADのない子を含む） | `workspace_submodule_unexpanded` で止まる | 作業領域の子を手動で展開してから開始し直す |
| 未展開で、記録された版が手元にない | `workspace_submodule_fetch_required` で止まる | 子のリポジトリの権限がある人が子をリモートから取得（`POST …/submodules/fetch`、`crdd.fetch_workspace_submodule`）し、手動で展開してから開始し直す |

理由は受付時に返る。

子の状態は `GET …/workspaces/{workspaceId}/submodules`、`crdd.list_workspace_submodules`、Workbenchの作業領域パネルの「子（サブモジュール）」で確認する。手動の展開は `POST …/submodules/expand`、`crdd.expand_workspace_submodule`、または同じ欄の「記録された版へ展開」で、子1件ずつ行う。

- 展開は通信せず、手元のコピーだけを使う。親でステージ・コミットはしない。記録された版が手元になければ、先に子を取得する。子の取得はDirectの手元のコピー（`.git/modules/<名前>`）へ書き、どの作業領域から操作しても同じ手元のコピーを使う。
- 版違いの子とHEADのない子も記録された版へそろえる。ただし子に未コミットの変更や未追跡のファイルがあると確かめた場合は触らず、409 `workspace_submodule_changed` を返す。変更を退避または破棄してからやり直す。`workspace_submodule_changed` は変更を確かめた場合だけ返る。
- 子の変更の有無を確かめられない場合と、Directで子の `.git` がディレクトリ形式（従来形式）の子（版違い・HEADなしとも）は、変更がなくても展開せず、503 `workspace_submodule_unconfirmed` を返す。DirectとIsolationで同じ扱いである。人が子を直してからやり直す。
  - 従来形式の子を直す例：子のディレクトリで記録された版（gitlink）へ `git checkout --detach <gitlink>` する。または子を作り直す（子の中の変更・コミットは先に退避する）。
- Directでは、作業ツリーの `.gitmodules` とIndexのgitlinkがHEADと同じ場合だけ展開する。違う場合は503 `workspace_submodule_unconfirmed` を返す。Indexを戻すかコミットしてからやり直す。
- 版違いの子をそろえると、子のどのブランチにも属さないコミットはGitの操作履歴（reflog）からしか戻せない（人間判断J1で受容）。
- 展開が途中で止まった場合は、同じ操作で続きから行える。版違いの子があっても作業領域を破棄できる。ただし、Isolationの子のcheckoutの途中で止まり、子の中に `.git` 以外のファイルが残った場合は、開始も破棄も止まる（残存リスク）。その子のディレクトリから `.git` 以外を削除してからやり直す。

子の追加・版の切替え・外すと、作業領域どうしの取り込み・上流のプルの手順は[MCP Serverの手順](04_MCP_Server.md)に従う。いずれもステージ・コミットしない。子を追加・外した作業領域は、ステージ・コミットするまで試行を始めない。子を外すと、子の作業ツリー（子の中の無視されたファイルを含む）とその作業領域の手元のコピーが一緒に消える（未コミットの変更・未追跡のファイルがあれば外さない）。子の手元のコピーにだけある送っていないコミットは失われ得る。取り込み・プル・コミットで子の宣言が消えた場合も、その操作の中で手元のコピーを消し、結果の `retiredSubmodules` で知らせる。Directで子を外すと、同じ子を宣言したままのIsolationは、次の展開・取得でリモートから取得し直す。Isolationで追加・削除した子があっても、作業領域は破棄できる。

受付の後に引渡しや起動の直前で止まった場合も、受付時と同じ理由を使う。止まり方は理由の種類で分かれる。

| 理由の種類 | 試行の扱い | 利用者への見え方 |
|---|---|---|
| 待機の理由（`workspace_busy`、`attempt_not_next`、`objective_paused`） | 受付済みのまま、Serverの取り出し役が次のきっかけ（受付・待機中の取消・継続・判断の適用・試行の終了・見回り）で評価し直す | 試行の照会とObjectiveの進捗に `waitingReason` が付く。照会時に待機行列・所有Objective・実行枠から求め、保存しない |
| 保存先を使えない | 受付済みのまま | 照会自体が503となる |
| 開始者の権限を判定できない（引渡しの前） | 受付済みのまま、次の評価に任せる | 待機中として表示される |
| 上記以外（子の理由、`workspace_unavailable`、`workspace_changed`、`start_authorization_lapsed`、`start_authorization_unobservable`、Docker開始の理由等） | 起動せず `failed` で終端し、`failureReason` を保存する | 試行の照会とObjectiveの進捗に `failureReason` が付く |

- 開始した利用者の権限が失効した場合は、起動を引き継いだServerが `start_authorization_lapsed` で閉じる。失効した利用者からの照会は401／403になる。
- 引渡しの後、起動を確定する前に開始した利用者または作業領域・権限を再確認できなかった場合は、`start_authorization_unobservable` で閉じる。権限の失効と確定したわけではないため、Gitの設定、共有の接続、作業領域を確認してから開始し直す。
- 引渡しの後に閉じて呼出元へ結果を返さなかった場合、同じ作業領域の次の試行は次のきっかけか見回り（前の巡回の終了から1分後）で取り出す。
- Objectiveの後続を作る段階で開始した利用者の権限が失効していた場合は、後続を作らずにObjectiveが一時停止になり、進捗の `pauseReason` に `start_authorization_lapsed` が付く。本人が継続すれば続きから進む。続けない場合は明示終了で作業領域を解放する。権限を判定できない場合は一時停止にせず据え置く。
- 開始待ちだったObjectiveの先頭が失敗した場合、Objectiveは開始前（`idle`）へ戻り、作業領域を解放する。進捗には各Taskの最後の試行と理由が表示される。原因を直してから開始し直す。
- 実行中のObjectiveの後続が失敗した場合は、Objectiveの継続で同じTaskの新しい試行を作る。
- 判断で再開した試行も、引渡しで止まれば同じく失敗で閉じる。前回起動の書込み回復が残る、または判断の適用を確認できない場合は閉じずに保留する。

子の中に孫やシンボリックリンクがある場合、Isolationでは子を展開できず、作成時は未展開のまま残り、試行の開始は止まる。Directで子を未展開にしたまま、作業ツリーの `.gitmodules` をHEADと違う内容にしている場合も、子を初期化せずに試行の準備で止まる。これらの準備の停止は受付時には理由として返らない（残存リスク）。Isolationの版違いの子を戻すとき、子の無視対象のFileが新しい版の追跡対象と同じパスにあれば上書きされる（残存リスク）。

DirectのAIの実行役には、子の作業ツリー全体が読取り専用で見える。子の中に人が置いた入れ子の `.git`（孫の管理情報や埋め込みのリポジトリ）がある場合、その内容も読める（残存リスク）。子の `.git` 自体は覆う。機密を含む入れ子のリポジトリを子の中に置かない。

子の内容が一度サーバーへ展開されると、そのリポジトリの共有利用者は全員が読める（受容済みのリスク）。子のリポジトリの権限は、Task開始・AIの読取り・表示の時点では確認しない。権限が限られる子を扱う場合は、共有する利用者の範囲を先に確認する。

マージでgitlinkが変わった場合、マージ前にgitlinkどおりだったDirectの子だけを、手元のコピーから新しい版へ追従させる。手元に新しい版がない子、子の設定に `filter.<名前>.smudge`／`process` がある子は追従しない。追従しなかった子はマージ結果の `staleSubmodules` とWorkbenchの通知に表示されるため、必要なら手で取得・版合わせを行う。

作業規則は選択した作業領域の直下の `AGENTS.md` に置く。実行・独立レビュー・是正は同じ規則を読むよう指示される。詳細は[作業規則を含む実行時の読取り境界](../06_Architecture/Details/coordinator/03_Task_Architecture.md#実行時の変更観測とreviewer読取り)を参照する。

対話が必要な検証ではstdoutをfileやpipeへ転送しない。ログ採取を優先して端末を失わせない。出力採取が必要な自動処理と人間の対話を同じ一時wrapperで兼用しない。ウィンドウが必要な場合はホスト側が可視端末を用意し、終了後も読める状態を保持する。共通入口自体は追加ウィンドウや終了待ちEnterを作らない。

Coordinator固有の署名用端末補助・準備・昇格Script、閉包検査・専用設定は物理撤去した。撤去後の全体回帰・実境界の検証は未完了である。過去の署名ManifestやEvidenceは当時の記録として保持し、新Runtimeの許可や成立へ読み替えない。

起動入口の端末結合だけを再確認する場合は、検証済みNodeから`40_Develop/crdd-server/tests/fixtures/coordinator-launch-terminal-probe.ts`を実端末で直接実行する。`crdd-server`のhelp・管理操作の一覧と用途不一致の拒否を確認するもので、秘密入力・Provider・Docker・Repository変更は行わない。通常の契約試験と併用し、この確認だけで正式E2Eを合格にしない。

### 検証画面を閉じた後の結果確認

固定Workerの復旧検証では、対象リポジトリの`.crdd-tmp/tests/<UUID>/`を確認する。`started.json`、`result.json`、`complete.json`のID・種別・開始時刻が一致し、全てをJSONとして読み取れ、完了記録の`resultSha256`と結果fileのSHA-256が一致することを確認する。開始時リポジトリ改訂版を実行配布版と取り違えず、終了記録が保持する検証結果の版情報と対象を照合する。完了記録なし、部分書込み、組合せ／ハッシュ不一致、未知値や不完全表示は未確認とする。作業領域の手動検証では、出力された試験先の`result.json`と、同じ試行の結果・回収を確認する。

この記録には会話、確認コード、passphrase、Provider生出力は残らない。未知の停止理由は`unknown`となるため、完全な調査ログの代替ではない。自動的な再実行・回復・署名承認に使わない。画面を閉じた後に結果を読むための一時記録であり、正式Evidenceや永久保管場所ではない。Runtimeは容量超過時にも古い記録を削除しない。Gitは非追跡とし、旧署名配布物にはこの保存機能を継ぎ足さない。

フロントAIは検証終了時に結果を受理し、必要な根拠を対象CHG／Releaseの`Evidence/`へ記録するか、不要の理由を確定する。原Artifactのbytesが必要ならその本体も正式保持先へ保存する。その後、現行入力・未解決参照・実行中利用がないことを確認し、一時作業物・診断を清掃して不存在を確認する。中断した実行は次回開始時に確認する。保持の設計は[Runtime Dataの終了契約](../06_Architecture/Details/execution-model/03_Repository_Storage.md#311-試験結果の受理と清掃)に従い、完了記録だけで清掃を許可しない。これは年齢による自動削除機能ではない。

一回の検証のたびに恒久Launcherや診断Directoryを増設しない。繰り返し使用する検証は正式な実装・試験入口へ接続し、一時的な組立て物は所有Operationの作業領域へ置いて終端で回収する。旧固定Path入力を移行途中で保全する場合は、その有限集合、責任者と再評価契機を記録し、同じ場所へ新しい物を追加しない。古いScriptを保管場所へ移しただけで、現在の再実行入口として案内しない。

以下の直接entrypoint一覧は通常CLIの契約を説明する。開発用検証ScriptはCLI配送とは別の直接入口である。共通入口が含まれない旧署名配布物へ新ファイルを継ぎ足さず、旧版は旧手順のまま扱う。

<a id="split-work-storage-cutover"></a>
## 分割保存へ切り替える

旧状態を変換して実行途中から引き継ぐ手順ではない。版を更新するフロントAIが、利用者の許可のもとで切替を担当する。**新版は旧単一保存を読み込まない。** 旧ディレクトリの存在や本文を検査せず、変更・削除もしない。現行の保存が未作成なら通常の初回として扱うため、旧版の停止、未解決の回復、必要な定義・成果・証跡の引継ぎは新版の初回操作より前に行う。必要な回復処置の接続・検証が完了するまでは、実データに適用しない。

UUIDと表示名を分離する前の分割保存も自動移行しません。旧版の `.crdd/works/` と `.crdd/recovery/`、対応する待機行列を当時の版で確認し、回復と実行を終結させてください。必要な定義と成果を保存したうえで、明示的な許可のある旧データだけを活動領域から外します。旧定義や所有者を判別できない回復ファイルが残っている場合、新版は新規初期化や削除を確定しません。回復参照から旧ファイルを自動改名・変換する機能はありません。

v0.22の記録形式変更前に作られた次の記録は、新版では確認不能として保全し、自動変換も削除もしない。切替前に旧版で、待機に戻したObjectiveを再開または終了し、Docker修復の保持判断と未完了の修復、レビュー待ちの試行を解決する。

- `released` がオブジェクトのObjective、`reviewAfter` を含むDocker修復の保持記録、`messageSha256` を含むレビュー指摘
- `docker_task` の撤去した状態値または `lifecycle` 更新を含む記録、`docker_repair` の `primaryFailure.stage` が `repair` 以外の記録

実行モデル・実行知の履歴は、版欄を持つ旧データと自動では混在させない。切替前に関係するプロセスを止め、当時の版で必要な回復を確定する。残す記録・対象範囲・保全先を利用者と確認してから、承認された正確なファイルだけを現行の保存領域から外す。旧実行知の `history.jsonl` は、日次記録の領域に残る間は履歴を取得できない。記録の所属や変換の意味を確認できない場合は、新しい履歴に混ぜない。リポジトリ外の状態を使う共有アクセス管理は、[専用の切替手順](04_MCP_Server.md#shared-access-storage-cutover)に従う。

技術カタログは形式名と版欄を含まない本文でハッシュを求めるため、同じモデル群でも旧版とはハッシュが異なる。Gitの論理リポジトリと作業領域の実体を照合するハッシュも、版を含まない区切りに変わる。旧版で開始した試行や途中の段階を新版の選定や観測値で継続せず、旧版で実行・回復を確定してから切り替える。保存したハッシュは手で書き換えない。ServerとWorkbenchの配布物は同じ版に切り替え、開いたままの画面は再読み込みする。

Executorの試行結果・回復記録に含まれる理由コードも、現行の持ち主を示す名前に切り替える。旧版で終端した `.crdd/recovery/docker-task.*.json` も、旧理由を含んでいれば新版による同じProvider Homeの開始を止めることがある。旧版で記録と対応する資源・回復参照を照合し、`.pending` や未解決の処置が残るうちは切り替えない。停止下で必要な証跡と対応する記録を保全し、承認された正確なパスだけを現行領域から外す。新版は旧値を読み替えず、回復ID、元のロック、発行済み処置も改変しない。[新旧の対応](../99_Roadmap/Changes/CHG-000082/Evidence/261213_review-identifier-map.md#executor-attempt-reason-cutover)を参照する。

判断の適用者（`appliedBy`）を記録する前の版で適用を始めた、又は適用した継続判断（レビュー上限からの再開を含む）は、新版では適用者を確認できない。新版はその判断から試行を起動・取消せず、適用結果は確認不能として止まる。切替前に当時の版で、その判断に続く試行を終結させる。対象は[識別子の切替対応表](../99_Roadmap/Changes/CHG-000082/Evidence/261213_review-identifier-map.md#legacy-applied-decision)に記載する。

操作ごとのフォルダ `.crdd/coordinator/<操作ID>/`（作業領域・Provider Home・投影・管理の子を持つ）を使っていた版のHost操作記録（`.crdd/recovery/host-operation.*.json` のうち操作フォルダと子の実体を持つもの）は、新版が変換せず確認不能として扱う。新版は操作の一時領域 `.crdd-tmp/tmp/<操作ID>/` の実体だけを記録する。切替前に当時の版でその試行の回収を終え、残った `.crdd/coordinator/` は利用者の許可を得て当時の版の手順で片付ける。新版はこのフォルダを作らず、読まず、消さない。

表示名が必須になる前の開発版で登録した独立作業領域も、自動移行しない。切り替える前に、必要な未コミット変更とコミットを利用者が保全し、当時の版で実行と回復を終結してから退役させる。その後、新版で表示名を指定して登録し直す。名前のない旧作業領域は、新版の一覧には載らず、自動削除もされない。

| 段階 | 確認・処置 | 進めない条件 |
|---|---|---|
| 対象確定 | 検証済みRepository Root、旧版・新版の固定版、起動主体、元の正本・保全先・保持期限を確定する。旧Server・CLI・回復処理の新規受付を停止し、旧版の再起動経路を閉じる | 別のWriterや停止対象を特定できない。Gitのルート、版、保全先が不明 |
| 旧版で終結 | 当時のReaderと回復入口で、旧Queue、保存途中、ロック、未解決回復ID、実Worktree・ブランチ、Host・Docker資源を照合する。必要な定義・成果・履歴を担当する成果物へ残す。未完了実行を新規Taskとして再送しない | pending・資源・ロックの所有、結果や回復義務が不明。旧データを有効なまま引き継ぐ必要がある |
| 全処理を停止 | 旧版での終結後、退避前に新旧のWriter・CLI・回復処理が終了し、対象へのハンドルとロックが解放されたことを確認する | 受付停止しか確認できない。書込み元、解放状態、再起動の遮断が不明 |
| 正本を保全 | 許可済みの正確なパスだけを保全する。旧 `.crdd/execution-model/`、残存する `.crdd/domain-model/` に加え、旧理由を含むことと終端を確認した `.crdd/recovery/` の対象は、依存する記録と分けず、長さ・SHA-256・由来版を照合して現行領域から外す。設定、資格、共有ロック領域、正式Evidence、Worktree・Refは対象名だけで移動しない | 新旧混在、途中記録・未解決記録、リンク、書込み先変更、内容不一致、観測不能 |
| 新版の最初の定義を登録 | フロントAIが上段の切替条件を確認した後、新版で引き継ぐObjectiveか単発Taskを作成する。現行の保存先は最初の作成で準備される。作成成功後、同じ版・権限で `GET …/workspaces` とTask／Objective一覧を読み、`direct` と新しい定義を確認する | 初回準備の失敗・不明、現行の `direct.pending`。旧版用コマンドで代替しない |
| 開始・確認 | 引き継ぐ定義だけを新契約で登録する。必要ならGit作業領域を新しい登録操作で作る。実行開始・進捗・取消・回復照会を切替候補で確認し、旧版・新規書込み・未解決事項を変更記録に返す | 既存資源の正当な引継ぎが不明、必要な回復処置が未接続、利用者入口を切り替えられない |

切戻し時はまず両版を停止する。**新版の初期化を含め一度も書き込んでいないと確認できる場合だけ**、保全した旧正本を元の場所へ戻し、内容と元の実体対応を確認して旧版を再開できる。新版による途中・確定の保存だけでなく、初期化時のGit共通領域の除外設定（`info/exclude`）への書込みもこの境界に含む。観測不能もこの停止側に分類する。新旧を合成したり、新保存を削除して空だったことにしたりせず、同じ新版での回復か、別途承認された逆移行を選ぶ。

退役する旧記録は、現行のどの処置からも参照されないこと、保全期限と削除の対象・権限が揃うことを確認して後日処置する。`crdd-server recovery inspect` は記録の照会であり、処置や資源不存在の証明ではない。

新しい分割保存の技術記録は、Serverが起動直後と各巡回の終了から1分後に確認し、試行の終了が確定して保持日数を過ぎた記録だけを整理する。完了したDocker修復の退避記録（`.crdd/recovery/docker-repair.<nonce>.json`）も、完了時刻から同じ日数を過ぎたら整理する。保持日数は `.crdd/config/coordinator.json` の `technicalRecordRetentionDays`（正の整数）で指定し、次の巡回から反映される。`coordinator.json` があればこの値は `historyRetentionDays` と同じく必須で、設定ファイルがなければ14日とする。値が欠けている・不正な場合は設定不正としてどの記録も消さない。既存の `coordinator.json` には、版を更新する前にこの値（従来と同じなら14）を追加する。整理した後は、その記録の回復参照を照会しても未記録となる。Taskの結果や回復に必要な記録・旧データは、この整理では消さない。

## コマンドの構文と利用状態

TaskとObjectiveは[REST・MCP](04_MCP_Server.md)で作成し、Workbenchでは登録済みの対象を選んで実行します。作成入力は表示名 `title` を指定し、照会や実行には応答のUUIDを使います。表示名は重複できるため、作成応答が不明なら一覧で内容を確認し、推測で再送しません。 `recovery resume` は実行の継続ではなく、技術資源の回復処置です。

以下はコマンドの構文を含む一覧であり、全項目が通常利用可能という意味ではない。目的から入口を選び、候補段階の操作を通常Taskの準備として試し続けない。

| 目的・担当 | 使用する入口 | 成立条件と次の確認 |
|---|---|---|
| 利用者・呼出し元が準備を調べる | `doctor`／`doctor --json` | Providerを起動せず、診断用のHost記録や一時実行領域も作らない。表示された候補を認証・隔離・実行許可の成立へ読み替えない |
| 呼出し元が利用可能な入口を調べる | `capabilities --json` | 単体環境の管理コマンドと対象APIの目録をJSONで返す。形式名や改訂番号は含まず、実行許可は発行しない |
| 単発Taskを作成・実行する | 作成はREST／MCP、実行はWorkbench／REST／MCP | 作成応答のTask IDに実行を結び付ける。CLIでは実行しない |
| 作業領域を作成・削除し、変更の確認やマージを行う | Workbench／MCPの作業領域の操作 | 実行対象にする場合は、Task／Objectiveの開始時に登録済みの作業領域を指定する。差分確認とGitマージは別操作 |
| 復旧担当が保存結果または残存資源を処置する | `recovery resume <id>` | 同じ回復IDと元の所有・状態を確認できる場合だけ。Taskを自動再試行しない。分割保存では、未反映の確定済み結果の反映と、Docker未発行の技術回収を区別する |
| Directの初回初期化の途中状態を確定する | `recovery finish-direct-initialization --json` | 対象リポジトリの正本で実行する。標準形式の空Queueの途中版を照合できる場合だけ引き継ぐ。候補がなければ領域は作らない。他の途中の書込み・不明なファイル・残存ロックでは停止し、削除・強制回収をしない。今回の取得世代を `lockGeneration` で返した場合も、再試行や削除の許可ではない |
| 保守担当が隔離を検証する | `doctor --isolation` | Docker／一時Filesystemの効果を伴う固定Fake診断。実Provider利用・実Provider取消の証明ではない |
| 開発・配布担当が検証する | [作業領域の検証](#workspace-task-verification)と[リリース準備](#リリースと過去版の参照) | 実行結果の確認と配布物の検証を分ける。通常利用の準備に署名操作を含めない |

`doctor --json` の `providerLifecycle` は認証・課金・専用Homeの方針です。今回の隔離Probeが実施されたかは `fakeProviderLifecycle` で確認します。受動診断では `not_evaluated` になり、Providerの認証や開始ができるという意味ではありません。

分割保存の技術回収は、Docker開始記録がなければ `host-operation.*` で元のHost領域だけを片付けます。Docker開始記録があっても要求が未発行と確認できれば、元の `docker-task.*` からHostの片付けと技術記録の確定を行います。`technicalRecoveryCompleted: true` は、技術回収が済んだことだけを示します。

発行意図が残る場合も、同じ `docker-task.*` で元のDocker資源を観測・回収します。元の実行権限を閉じ、Docker資源とHostの片付けが確定して物理ロックも解放できた場合に `technicalRecoveryCompleted: true` となります。

技術回収後、同じ起動のプロセスが中断し、作業領域の実行枠を新しく取得できた場合は、同じ試行を中断として確定し、`taskRecoveryCompleted: true` を返します。Dockerの記録がないHost単独の回収でも、同じ試行・Hostを確認し、確定・途中いずれのDocker記録もない場合に同じ処置を行います。`false` は試行の終了を確認できなかったことを示します。Taskを再実行したり、Queueを書き換えたりはしません。途中で止まった場合は同じIDを使い、観測できない資源や残存ロックを推測で消しません。

Server所有の試行では、初回の明示回復で取り直した実行枠も解放し、同じ親で枠がないことを確認してから終了証跡を保存します。終了証跡が既にあり、試行の最終保存だけが中断した場合は、証跡に記録した同じ回復IDで続けます。元の起動と回収の世代、途中版があればその候補を照合し、資源処置や実行枠を取り直さずに保存を続けます。元の終了時刻は変えません。

Hostが回収済みでも、試行の終了保存や、その際に取り直した実行枠の解放が確認できなければ `taskRecoveryCompleted: false` のままです。保存領域の回復参照 `workRecoveryId` が返った場合は、`crdd-server recovery inspect <workRecoveryId>` で元の試行と残存ロックの記録を確認します。Hostの回復IDと保存領域の回復IDは別です。

CRDDを `00_CRDD` に配置した採用リポジトリでは、対象のルートを現在ディレクトリにして、同じ配布物の診断・認証・回復の入口を使います。文書だけのコピーではなく、公式の版に固定した完全なcloneまたはsubmoduleが必要です。

以下の絶対Node placeholderは、version 24.12.0以上と実体を確認したNodeへ置き換える。管理サブコマンドは未対応Nodeを対話入力・処置の前に拒否し、PATH上の別Nodeへ切り替えない。試験をpackage scriptから動かす場合は、npmだけでなくscript内の`node`と子プロセスも同じ検証済みNodeを使うことを確認する。現在ディレクトリを対象リポジトリとして使う公開契約を除き、実行するソースと試験はモジュール基準の絶対パスを指定する。


```powershell
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\crdd-server\bin\crdd-server.ts" doctor
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\crdd-server\bin\crdd-server.ts" doctor --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\crdd-server\bin\crdd-server.ts" doctor --isolation --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\crdd-server\bin\crdd-server.ts" capabilities --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\crdd-server\bin\crdd-server.ts" recovery resume <recovery-id> --json
```

実行Pathを表す各placeholderは同じ保守sessionで検証した絶対Pathへ置き換える。保護操作をsession変数、PATH上の裸の`node`、相対entrypoint、または内部で別Runtimeを再選択するpackage aliasへ置き換えない。廃止したRelease manifest署名を通常手順へ戻さない。

`doctor --isolation` は分割保存に診断のHost操作を記録します。Taskは作りません。現行の保存がなければ通常の初回準備を行います。現行の保存先を観測できない、または準備を確定できない場合は `docker_probe_storage_unavailable` で新しい診断を始めません。旧データの存在や内容を調べず、自動で移行・削除しません。処置が不明で回復参照が返った場合は、新しい診断を繰り返さず、その参照で `recovery inspect` と `recovery resume` を使います。

受動・能動どちらの診断でも、結果の `dockerTaskRecovery` は分割保存の準備状態だけを示します。利用可能と表示されても、個別試行の受付、回復の成立、実行中の資源やロックがないことまでは示しません。

保存用Workerを利用するAPIの局所診断も、通常の`.ts`ファイルとして起動する。`node --input-type=module -e`からimportすると、親の`--input-type`がファイル型Workerへ継承され、`ERR_INPUT_TYPE_NOT_ALLOWED`で起動できない。これを保存競合・記録破損と決めつけず、まず通常入口の起動条件へ戻す。診断用の短命ファイルはRepository-localの一時領域に置き、結果記録後に回収する。製品の排他・保存条件を緩めて代替しない。


<a id="workspace-task-verification"></a>

### 選択したCheckoutによる一般Task・経路別検証

作業領域の手動検証はCRDD署名を要求しない。事前確認と実行は、選択した検証済みのCheckoutを現在ディレクトリにして、同じCheckout内の検証スクリプトで行う。検証結果の `crddCommit` と `crddTree` は開始時のGit改訂を示す。終了時にその改訂と観測範囲内のソースが一致しなければ成功としない。組合せごとの確認を同一版の結果として扱う場合は、Checkout全体の変更状態も別に照合する。

実行は承認された組合せのコマンドだけを選ぶ。承認前に、提供元、合成ファイルと試験指示の送信、1組合せにつきDirect／Isolationの合計最大8起動、失敗・回復不明・取消を受けた場合の停止条件を示す。事前確認はProviderを起動しないがDockerの状態を読むため、利用環境のDocker確認に関する許可を適用する。終了コード0に加え、両作業領域の試行の完了、役割・提供元の一致、試験先の片付けと資源回収を確認する。非0または結果不明なら元の結果と回復参照を保持し、無条件に繰り返さない。

試行の正常終了を終了証跡で確認した後、`claudeUsage` に同じ試行のClaude段の報告値を記録する。対象はトークン、キャッシュ、Claudeが報告したAPI所要時間と費用（米ドル）である。`reported` は少なくとも一項目を観測できた場合、`not_reported` は段を確認できたが対象の数値がない場合、`unconfirmed` は履歴を読めないか、終了証跡との一致を確認できない場合である。値0と未報告（`null`）は区別する。事前確認ではこの照合を行わず、照合だけのために外部へ追加送信することもない。この結果では、個々のAPI応答の合計や実際の請求額は照合しない。

途中で止めるにはCtrl+Cを押す。起動済みなら同じ試行へ取消を送り、元の結果を待つ。別の作業領域の試行・新しいマージ・残る試験先の削除には進まない。取消や終了シグナルの解除を確認できない場合も成功として扱わず、出力に元の結果、得られた回復参照、取消または監視解除の不明を記録する。

```powershell
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\tests\system\manual\verify-workspace-ai.ts" --preflight
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\tests\system\manual\verify-workspace-ai.ts" --external-send-confirmed
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\tests\system\manual\verify-workspace-ai.ts" --external-send-confirmed-claude-executor
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\tests\system\manual\verify-workspace-ai.ts" --external-send-confirmed-failure-paths
```

失敗経路の検証（`--external-send-confirmed-failure-paths`）はDirectだけで、実行役をCodex、独立レビュー役をClaudeに固定する。入力ファイルの欠落（A、最大1起動）と受入条件の検証不能（B、最大4起動）を順に確認する。レビュー上限では継続判断に「取消」を適用して停止する。想定外の結果では試験先を保持し、両方の期待結果と回収を確認した場合だけ終了コード0を返す。

`<absolute-preverified-node-24.12+-executable>`は、絶対Path、version 24.12.0以上および実体を直前に確認したNode実行ファイルで置き換える。手動検証はServerと同じ版判定を使い、未対応または版不明ならリポジトリやDockerを調べる前に停止する。PATH上の別のNodeへ切り替えない。検証スクリプトは上記のとおり直接起動する。自動試験がスクリプトを読み込むだけでは、検証・外部通信・試験領域の作成は始まらない。


<a id="fixed-worker-recovery-verification"></a>

### 固定Workerの回復Matrix検証

固定Workerの復旧検証であり、実Providerの認証・通信を使う試験ではない。CRDD署名は不要で、選択したCheckoutの既存Node／隔離・Host境界を使う。固定Workerの準備は現行のDoctorと同じ分割保存に記録し、親プロセス喪失や回収不明からは、記録された元の回復IDで公開の回復処理を使う。未達・回収不明なら残るIDと影響を保持し、回復成立と扱わない。現行の結果改訂は3。既存の結果識別子・内部子のroleに残る `signed` は機械契約として維持し、署名検証済みの意味には使わない。

自動試験では検証器を直接読み込み、Nodeの事前確認、固定7シナリオの報告、子の終了確認と元の回復IDの保持を調べる。代役で確認する分岐と、固定の実Node子で確認する出力・終了は区別する。どちらもこの手順で行うDocker上の回復検証そのものではない。

取消シナリオが不成立なら、後続の清掃・親プロセス喪失シナリオは開始しない。結果と検証記録には、当該シナリオから渡された `manualRecoveryRequired` を保持する。`recoveryId` は元の保存先を確認できる場合だけ返し、確認できない場合はIDを伏せる。下位で後片付けが済んでいる場合は新しいIDを作らない。失敗結果に返る回復IDは手掛かりであり、回復を実行する許可ではない。

手動検証はWindowsで実Dockerを使用する。対象のチェックアウトと実行範囲を確認して、別途実行許可を得る。試験資源・検証記録・回復処置の対象はスクリプトの所在ではなく開始時の作業ディレクトリで決まる。下のように、検証済みの同じチェックアウトを両方に指定する。

```powershell
$root = "<selected-verified-checkout-root>"
Push-Location -LiteralPath $root -ErrorAction Stop
try {
  & "<absolute-preverified-node-24.12+-executable>" (Join-Path $root "40_Develop\coordinator\tests\system\manual\verify-recovery-matrix.ts")
} finally {
  Pop-Location
}
```


## 入力搬送の維持

対話境界を、PowerShellのtext pipeline、`ConvertTo-Json`、一時request file、長い`Start-Process ... -Command`または入れ子Shellへ再構成してはならない。Windows PowerShell 5.1とPowerShell 7ではprocess標準入力API、既定encodingおよび引数再構成が異なり、正しいTaskが実行前に壊れるためである。Providerの公式対話ログインは、公式CLIと外部ブラウザーを使う。対話端末を取得できない場合は別搬送へ切り替えず停止する。

通常のTaskにはServerの認可とTask定義の固定を適用する。手動検証から実Providerへ送信する場合は、送信内容と範囲を示して人間の明示承認を得た後、検証器の対応する確認引数を指定する。引数だけを承認の代わりにしない。

## Providerの認証状態確認・公式対話ログイン

選択Checkout／Packageと必要Artifactの同一性、専用Homeの現在保護を確認する。通常Taskから認証を自動起動せず、APIキーや別課金方式へfallbackしない。状態確認・ログインとも、実施前に対象Provider・操作・通信有無と試験範囲を人間へ示す。現在の実認証・固定Image確認は後続の人間試験へ保持しており、この手順から実行許可を推定しない。

### 新形式へ切り替える前のフロントAI確認

1. 旧`Recovery/claude-subscription-authentication`と、`Recovery/provider-authentication`の形式名・版欄がある正本・途中版を確認する。書込み元を止め、旧版の手順で対象Homeと資源の状態を確認する。旧版で回復・清掃と対象記録の不存在を確かめてから新入口を使う。版欄だけを手で消して通さない。
2. active・in-flight・不明なら停止し、元回復参照を保持する。新操作から旧資源を推測清掃せず、旧記録の強制書換え・削除もしない。
3. 保持②と歴史Evidenceは移行・清掃対象外。旧形式を新Readerへ通す互換機構は作らない。
4. 新記録は`Recovery/provider-authentication/<provider>.<home-hash>.json`の一つだけ。操作は記録内容と回復参照に含まれ、別操作のactiveがある場合は元操作の参照で停止する。

### 明示操作

構文は`auth status <provider> [--json]`と`auth login <provider>`。loginに`--json`を付けると実行前に64で停止する。対話loginはProviderの端末出力と最後の固定結果を表示し、stdout全体をJSON-onlyの搬送路とは扱わない。注意文はstderrへ表示する。

```powershell
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\bin\crdd-server.ts" auth status codex --json
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\crdd-server\bin\crdd-server.ts" auth login claude
```

- Providerは`codex`又は`claude`。statusは非対話・通信なし・Home読取り専用のProbe一件で確認する。JSONに形式名や改訂番号は含めず、認証状態は `authenticationStatus` で読む。`unconfirmed`と`unknown`を区別し、未知出力・非0を未認証と決めつけない。
- loginは外部端末のstdin／stdout TTYが必要。表示された公式手順だけを完了し、認証用URL・code・token・email・Home実Path・生出力を記録又はチャットへ貼付しない。code入力が求められた場合は一度だけ入力してEnterを押し、終了まで再入力しない。
- loginの成功は`status: completed`、`authenticationConfirmed: true`、`cleanupConfirmed: true`を同じ結果で確認する。認証成功だけから回収成功を推定しない。
- 取消後も実行Ownerの終了と回収を待つ。blocked／unknown／cleanup不明は再試行せず、同じ回復参照を保持する。記録を手動削除・改名しない。
- 同操作のactive／idleだけが既存のexact回収後に再入場できる。in-flight又は別操作のactiveなら新Docker Effectは発行しない。
- settledの正常記録は次回に同じHomeのfresh Lock下で原子的に置換する。世代別Directoryを追加しない。正本／pending不一致・観測不能は停止する。

Repository・Workspace・追加通信Allowlistは認証へ接続しない。実CLIの認証手順・端末対話・固定Imageの動作は合成試験から成立とせず、最後の実境界確認で別に評価する。


## 保存された回復記録を確認する

処置前に`crdd-server recovery inspect <exact-recovery-id> --json`で現在の分割保存の記録を取得できる。照会はDocker資源の現在状態を観測又は操作しない。`not_recorded`でも資源不存在・回復完了とは判断せず、`unknown`では停止理由を確認する。旧形式の記録だけがある場合は、このCLIで読み替えず、[切替手順](#split-work-storage-cutover)に従い当時の版で確認する。保存済みの資源観測は現在の実体証明ではなく、回復時の既存Ownerによる再照合を省略しない。

`recovery resume` は、技術資源の回収と元の試行の終端確定を分けて表示する。回復対象を確認できず `coordinator_recovery_current_operation_unconfirmed` で止まった場合は、表示された回復IDで記録を照会し、同じ処置を繰り返さない。旧保存は調べず、Taskも再実行しない。

Objectiveの受付・一時停止・継続・終端に関する `work-write` の回復IDを照会すると、対象のObjective IDが分かる。受付ではWorkspace IDも示す。調停操作では遷移の記録がある場合に限り、Workspace IDと遷移先（`intendedState`）を示す。遷移先は現在状態の確認結果ではなく、照会は処置や再開を行わない。

分割保存のHost・Dockerの記録は、対応するHost記録に元の試行が結び付いている場合、`attempt` にTask ID・Attempt ID・Workspace IDを表示する。Dockerの終端・回収済みの表示だけで、Taskの終端保存やWorkspace実行枠の解放を推定しない。照会ではTaskの更新、ロックの削除、再実行は行わない。

同じ照会の `dispatch` は、元の起動にひも付く実行枠の現在の観測を返す。同じ世代が見つかった場合だけ、`.crdd/lock/` 内のファイル名と世代を表示する。不存在・別世代・観測不能は区別する。該当する世代が存在しても、稼働中か残存か、削除できるかは判断しない。停止下の処置は[既存の明示回復手順](#wx-lock-stopped-recovery)に従う。

分割保存のTaskでDocker開始記録がないと確認できる場合は、`host-operation.*` の元の回復参照で、専用Host領域を回収できる。Dockerの確定記録・途中記録、排他競合、元の領域との不一致や観測不能があれば処置しない。Host回収だけではTaskの終了を示さない。同じ回復コマンドによる試行の中断確定とは区別し、待機行列や残存する実行枠は変更しない。

診断Probeの新規起動は `crdd.executor.probe` を使う。明示回復は、元の参照と保存済みの完全なラベルを、既存の認可・実体照合の下で使う。ラベルの貼り替え、保存の自動変換、記録だけの削除は行わない。通常試行・認証の新しい資源は `crdd.executor.runtime`・`crdd.executor.authentication` を使う。旧ラベル（`crdd.coordinator.runtime`・`crdd.coordinator.authentication`）の資源と旧契約名で保存した記録は、新版が自動で認識・移行・削除しない。新版を実環境で起動する前に、人間の許可を得て、旧版の手順で棚卸し・回収する（[識別子の対応表](../99_Roadmap/Changes/CHG-000082/Evidence/261213_review-identifier-map.md#legacy-label-cleanup)）。

分割保存でDocker・Hostの終端と清掃が確定し、その結果が試行全体の終端を表すがTaskに未反映の場合は、リポジトリの正本作業ツリーから `crdd-server recovery resume <exact-recovery-id> --json` を実行する。Taskには同じTask・Attempt・Workspace・起動世代の結果だけを反映し、同じ結果が保存済みなら書き直さない。条件が揃えば技術記録の完了証跡を保存する。編集やレビューなど個別段階の回収済み記録から、試行全体の結果は確定しない。元の実行枠が残っている場合は解除せず停止する。Docker・AIの再実行、実行履歴の書込み、後続Taskの投入は行わない。

中断した独立作業領域の破棄は、Coordinatorの回復コマンドではなく、Workbenchの「破棄を再試行」、同じRESTのDELETE、または同じ `crdd.delete_workspace` で続けます。手順は[共有ServerとMCP](04_MCP_Server.md)を参照してください。残存ロックの点検・回復は別に行います。

<a id="docker-restart-system-preconditions"></a>
## Dockerを明示再起動する前の確認

同じDockerを使う他の実行・回復は、別リポジトリ・別Provider Homeも含めて止め、再起動が完了するまで新規開始しない。Docker全体への停止影響を含む許可範囲を確認する。他のTaskやCLIが残っている、排他が成立しない、または確認できない場合は再起動せず、他の対象を勝手に終了・削除しない。

Coordinatorは対象操作とProvider Homeを保護し、Docker IsolationはDesktop操作同士を排他する。分割保存で同じリポジトリの新しいDocker開始と修復は抑止されるが、別リポジトリの処置や既に始まった資源回復は止まらない。再起動が成功しても、元の試行の回復が完了したことにはならない。

再起動が確定した失敗で終わった場合も、元の回復参照で技術回収を続けられる。再起動結果と試行の結果は変えず、元の資源を処置する。再起動の結果や回収が未確定な間は、その参照での技術回収は進めない。

再起動が必要な場合は、現行のDocker回復参照を指定して `crdd-server recovery resume <docker-task-recovery-id> --restart-docker --json` を実行する。再起動とその後片付けが確認できたら、同じ回復IDで通常の回復を行う。理由が `docker_restart_record_recovered` の場合、確定したのは途中の保存だけであり、Dockerは再起動していない。同じIDを `recovery inspect` で確認し、結果不明の要求を繰り返さない。

## 保存領域がないリポジトリで初めて修復するとき

保存領域がまだないリポジトリで `crdd-server maintenance repair` を初めて実行すると、Serverがリポジトリ環境の準備で既存のGit除外（Root直下だけに効く `/.crdd/`・`/.crdd-tmp/`）を登録し、Coordinatorが分割保存を初期化する。途中の準備・残存ロック・技術回復記録があれば修復を開始しない。JSONに `workRecoveryId` がある場合はDocker修復を発行する前の保存領域の回復参照なので、`crdd-server recovery inspect <id>` で確認する。途中のDirect初期化の再開は `crdd-server recovery finish-direct-initialization` を使い、修復コマンドの再実行で旧状態を上書きしない。

## 現在の修復で退避領域を保持するとき

通常の不要な退避物は安全確認後に回収し、調査用に明示保持した退避物は利用者管理へ引き渡す。明示保持では判断時刻（`decidedAt`）と対象（`targets`）だけを保存する。初回保存時と再入場時に元記録の三用途ごとに対象の同一性を照合し、判断時刻の7日後を見直し期限として算出する。日付が範囲外の場合や旧形式の `reviewAfter` がある場合は受理せず、既存の記録を確認不能として保全する。期限の到来だけでは破棄を許可しない。期限時に利用者が削除・延長を判断する。実環境での成立をCLIの表示だけで判断しない。Image・Volume・認証領域は対象外。実装上の条件は[修復退避物の後続処置](../06_Architecture/Details/coordinator/01_Architecture.md#repair-directory-disposition)を正本とする。

現在の修復が保持判断待ちになり、その退避物を残すと人間が判断した場合は、同じRepositoryで`crdd-server maintenance repair --retain <exact-repair-id> --json`を実行する。修復が返した現在形式のIDをそのまま指定し、別IDや任意Pathを補完しない。他のdoctor操作と混在させない。

明示保持では、修復の技術処理を再開せず、退避物も削除しない。保持と終端が修復記録で確定し、CLIの後片付けも済めば「保持引渡し完了」／終了コード0となる。履歴への書込みは完了条件ではなく、Task回復の完了を意味しない。開始前の取消では判断を保存せず、保存後の取消で既存判断を巻き戻さない。保存や現在状態が不明なら同じIDを保ち、記録を手動編集したり新しい修復で上書きしたりしない。再開・保持は、指定した現行記録が確認できる場合だけ進める。切替前の記録は[切替手順](#split-work-storage-cutover)に従い保全する。

## Coordinator固有署名方式の廃止

現在の配布・実行では、Coordinator専用の鍵生成、署名Manifest、配布Treeの署名検証を準備手順にしない。[汎用の成果物署名パッケージ](../06_Architecture/Details/artifact-signing/01_Architecture.md)も退役済みであり、代わりのCRDD署名手順は提供しない。実行時の認可、必要な公式CLI・イメージの出所と同一性、Docker隔離は、それぞれの現行契約で確認する。内容ハッシュだけでは発行元や実行許可を証明しない。

旧 `.env-crdd`、署名作業領域、秘密鍵は現行Runtimeが読み込まない。旧資材を処置する際は、対象の実体・非使用・参照と保全の要否を確認し、利用者が許可した対象に限る。旧版の署名・ハッシュ・検証結果を新しい配布の根拠に置き換えない。

## リリースと過去版の参照

現在のCRDDのリリース準備は、[保守手順](../19_Maintenance.md#53-release-readiness)と[リリース規則](../13_Release.md)に従う。検証した改訂と公開する配布物を照合し、未実施や観測不能を成功に含めない。統合は公開の承認ではない。対象版、公開・延期、残存リスクの受容は決定権限を持つ人間が判断する。[公開状況と版ごとの検証記録](../99_Roadmap/03_Releases.md)を参照する。

旧署名版の作業順と最終候補で変更を許可したファイル一覧は、当時の手順を参照する。現在の変更許可や実行前提としては使わない。

- [v0.19.0の発行手順](https://github.com/qual-lab/CRDD/blob/6860418dc6fe869d7ab29bbe0c8063ede2df3623/19_Workflows/01_Coordinator_Runtime.md)
- [v0.20.0の発行手順](https://github.com/qual-lab/CRDD/blob/d8d64e7290d7a43517ab3ab4a6f374d47af247e4/19_Workflows/01_Coordinator_Runtime.md)
- [v0.21.0の発行手順](https://github.com/qual-lab/CRDD/blob/e9947d4f733c3c46b90ee9f78c70898d1920bae9/19_Workflows/01_Coordinator_Runtime.md)

## 開発者確認

### 自動試験と開発確認

以下は検証済みリポジトリRootから実行する。試験Runnerが一時領域を必要とする場合は、Repository-localの`.crdd-tmp/tests/<run-id>/`を所有し、実行単位別の分離が必要な場合だけ`.crdd-tmp/tests/<run-id>/<execution-unit>/`を使う。入力・出力・診断をRun単位で分離して全終端経路で清掃する。保全中の旧固定入力は今回移動しない。呼出し元が旧共通一時Directoryへ`TEMP`／`TMP`をまとめて上書きせず、OS全体や永続ユーザー環境の値も変更しない。

```shell
npm test --prefix 40_Develop/coordinator
npm run development-e2e:verify --prefix 40_Develop/coordinator
npm run typecheck --prefix 40_Develop/coordinator
```

[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md#21-実装言語と実行境界)で固定したNode.jsとTypeScriptの実行境界を使う。上記の`typecheck`は製品・試験の型検査であり、実行や他の検査軸の合格を代替しない。

`npm run development-e2e:verify --prefix 40_Develop/coordinator` は検証結果、隔離実行計画、取消、回復などを実Providerに接続せず検査する。分割保存の編集と独立レビューは、Server側の作業領域検証の契約試験と組み合わせて確認する。実Providerの検証は、機械確認を通過した固定版と許可された送信範囲で行う。

LintとFormatterの版、設定および依存境界は[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md#21-実装言語と実行境界)に従う。Coordinatorは`npm run lint --prefix 40_Develop/coordinator`、`npm run format:check --prefix 40_Develop/coordinator`および`npm run check --prefix 40_Develop/coordinator`で確認し、意図的な書換え時だけ`npm run format --prefix 40_Develop/coordinator`を使う。

Coordinatorの通常試験は `test:portable`、OSを限定しない子プロセス試験は `test:host`、Windows専用試験は `test:windows` を使う。 `test:all` は静的検査からこの順に実行し、明示許可で実行する `test:docker-host` は含めない。通常試験の成功を、配布の真正性や実Docker・実Providerを使う検証の成功へ読み替えない。リポジトリ全体の実行方法と台帳は[Checkerの手順](02_Checker.md#開発試験は別の操作)を参照する。

### Task実Provider検証の実行Source

[作業領域の手動検証](#workspace-task-verification)はServerのTask作成・受付と分割試行の処理を合成リポジトリに対して呼び出し、同じTask・試行の結果と回収を確認する。公開MCPの通信は通らないため、その検証には代用しない。公開入口で確認する場合は同じ試行を照会し、通信のEOFを受付済み試行の取消として使わない。実Providerへ送信する場合は、固定した実行元、対象、認証、送信内容・回数、利用者の許可を確かめてから開始する。

Checkerの実装配置と配布境界は[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md)に従う。Checker packageの開発確認は次を使用する。

```shell
npm run test --prefix 40_Develop/checker
```

Checkerの`test`はFormatter確認、型検査、Lint、package rootから`../..`を明示するCRDD公式Repository全体Checker、Checker回帰試験本体をこの順に実行する。個別の`check`、`verify:repository`、`test:run`は原因を限定する内部入口であり、単独結果を全回帰完了としない。採用Repositoryの実行方法、外部package配布、CRDD準拠条件またはRelease手順ではない。

<a id="wx-lock-stopped-recovery"></a>

## wx Lockの切替と停止下の明示Recovery（v0.22）

対象は[共通Lock設計](../06_Architecture/Details/lock/01_Architecture.md)でwx接続済みとしたScopeのみ。Crash後にFileが残った場合、通常の再取得は拒否する。Server所有の試行の長期ロックには、[分割保存の中断回収](../06_Architecture/Details/execution-model/03_Repository_Storage.md)が定める限定的な引継ぎがある。未切替のPipe／Supervisorと新wxのProcessを同じ保護対象で並走させない。今回のSource変更だけで既存Runtimeを再起動・回復済みとは扱わない。

Serverに接続できないことだけを、回収・ロック削除が可能という意味にしない。見回りは取得記録を照合できた元のHost・Provider Homeのロックだけを引き継ぐ。複数のDocker段階がある場合は、解放済みの段階を確認し、必要な末尾の資源を回収してから試行を確定する。Workbenchが回収中を表示する間は同じ作業を再実行しない。自動回収を確認できない場合は、認可のある管理担当者が停止を確認し、`crdd-server recovery inspect <recoveryId>` で同じ回復参照を確認してから明示回復へ進む。試行IDを回復IDの代わりに指定しない。回収に必要な短期ロックと `shared-server.lock` の残存は対象外。

元の起動と技術記録を照合できた場合は、試行の照会とWorkbenchに回復IDを表示する。このIDだけでは処置は許可されない。表示されない場合は、試行IDを管理担当者に伝えて対応する記録の確認を依頼する。

回収中の保存が途切れて短期ロックが残った場合も、停止下で正規手順に従って札を処置する。途中版は消したり確定版へ上書きしたりしない。再起動後の見回りが、同じ回収の途中版と照合できた場合に限って処理を再開する。照合できなければ回収未確認のまま保全する。

現行のDocker CLIは固定の設定パスを使い、操作ごとの設定や管理領域を作らない。旧版が操作ごとのフォルダ（`.crdd/coordinator/<操作ID>/`）に残した設定・管理領域は新版が認識せず、片付けもしない。旧形式のHost記録（操作フォルダと子の実体を持つもの）は変換せず確認不能として扱うため、切替前に旧版の手順で回収を終える（[分割保存への切替手順](#split-work-storage-cutover)）。認証の回復記録の隣に旧版が残した管理領域（`<provider>.<fullHomeHash>.management` 系）も新版は認識せず、その認証の受付を止める。変換・削除はしないため、切替前に旧版の手順で片付ける。実行枠を、経過時間やサーバーへ接続できないことだけで処置しない。

試行の実行枠、Host操作、Provider Homeのロックは、元の試行と取得世代を照合する。短期ロックや `shared-server.lock`、取得世代を確認できないファイルはこの処置に含めない。確認できない場合は元ファイルと回復参照を保全し、停止下での明示回復へ進む。[分割保存の回復設計](../06_Architecture/Details/execution-model/03_Repository_Storage.md)を参照する。

| 理由 | 利用者への意味と処置 |
|---|---|
| `lock_exists`／`filesystem_store_lock_exists` | Lock Fileが存在するため停止した。稼働OwnerかCrash残存かはこの結果だけでは判断できない。自動削除・再試行をしない |
| `lock_initialization_failed`／`filesystem_store_lock_recovery_required` | 新しい取得の初期化に失敗し、同じ所在・取得参照の処置が未確認。Fileとdescriptor終了の結果を別に保持する |
| `coordinator_state_lock_initialization_failed`／`coordinator_state_lock_descriptor_close_unconfirmed`等の利用側理由 | 業務操作は未開始。該当Scopeを停止し元の取得参照と残存を保全する。descriptor終了不明でも取得を再試行せず、取得元を含む全関係Process停止後にだけ回復する。参照欠測を推測で補って削除しない |
| `lock_observation_unknown`／`filesystem_store_lock_observation_unknown` | 対象・実体・旧清掃義務等を安全に確認できない。不存在や解放済みにしない |
| `filesystem_store_lock_operation_completed_cleanup_unknown`／`filesystem_store_lock_operation_failed_cleanup_unknown` | 操作の成立／元失敗とは別にLock解放が未確認。保存を再発行せず、元の結果と取得世代を保持する |
| `history_lock_retained` | 操作の履歴のロック（`execution-model.history.lock`）が、再試行の待ちの間ずっと同じ取得世代のまま残った。他の書込みとの一時的な競合（`history_contended`）と区別する。その履歴の行は記録されず、自動では解除しない。下の手順で、全処理を停止したうえで明示的に回復する |

手動処置は次の順で行う。ここで人間の停止確認を自己申告booleanのオンラインAPIへ置き換えない。

1. 対象Repository／Store、共有Home等のScope、exact Lock Pathと取得参照を特定し、作業担当者と処置許可を確認する。未知の所在や世代は推測で補完しない。
2. 関連するCoordinator・Workbench・MCP Server・Worker・Provider子Process・検証Script・清掃Tool等、対象資源を使う全利用者を停止する。共有Homeは全Repositoryが対象。停止中の新規起動も抑止する。OwnerのPID不存在だけを全停止の証明にしない。
3. 停止確認を維持したまま、親DirectoryとFileが意図した非Link実体であること、Lock Identity・Owner・Generation・File Identityが取得参照と一致することを確認する。Record未完成、旧形式、所在差、別世代、複数Link、観測不能は保全して調査へ戻す。
4. 対象資源の終了・保存の現状態も確認する。Lock Fileを消してもProvider終了・Docker回収・保存成立の証明にはならない。未解決なら再開しない。
5. 許可したexact取得のFileだけを処置し、結果を再観測する。不明なら停止を維持する。Directory一括削除・名前検索による削除・時刻／PIDによるStale判定は行わない。本変更は過去保持物の削除許可ではない。
6. 同じ保護対象のReader・Writer・Recovery・清掃・検証入口を同じ新方式へ切り替えたことを確認してから再開する。取得失敗時に旧Pipeへfallbackしない。別世代・新しい未知物が見つかったら再び停止する。

この手順は単一Host・ローカルFilesystemの協調運用を対象とする。ネットワーク共有や複数Hostでは別方式の評価が必要である。非協調Processの最終照合後置換に対する原子的保護を、この手順の存在だけで保証しない。
