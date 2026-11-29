# Coordinator Runtimeの利用・検証・発行手順

## 3モデル分離の現在境界 — 2026-11-12

旧domain-modelのSourceは[文書モデル](../06_Architecture/Details/document-model/01_Architecture.md)・[実行モデル](../06_Architecture/Details/execution-model/01_Architecture.md)・[構成モデル](../06_Architecture/Details/configuration-model/01_Architecture.md)へ分離する。型を含むモデル間直接依存は0とし、既存Consumerが必要な値を明示投影する。保存Path・Schema・Lock・CAS・既存の失敗／回復契約は変更しない。旧Domain表記は内容に応じてこの3 Ownerへ対応し、共通Packageや互換Facadeを意味しない。移管は限定確認中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。

v0.22現在、Platform Access・Rust crate・固定Native exeと専用Build／coverage入口は退役した。旧手順の本文は現行Workflowへ残さず、当時の実行根拠はCHG／EvidenceとGit履歴で参照する。現在のOwnerと保証差は[PA退役案内](../06_Architecture/Details/platform-access/01_Architecture.md)を参照する。既存cacheや過去保持物をこの退役だけで清掃しない。

Status: Candidate (Coordinator固有署名方式は物理撤去済み。撤去後の全体回帰・実境界検証は未完了)
Owner: Qual-Lab
Last Updated: 2026-10-24

## 現行の実行準備と保存形式

Coordinatorは現在Operation、完全選定・役割・試行、Packetと観測済みHome四値を同期prepareへ渡し、返された計画を直接開始へ接続する。選定／Home Grant、Prepared専用Store・消費操作・期限を手順として要求しない。実Homeのwx排他、Executorの一回開始・取消・終了待機、DIの資源回収、元Recovery記録を別々に確認する。

新規記録と再入場のOperation Identityはv5であり、旧v4 IdentityとgrantRefを含む保存記録は現行Readerで拒否し、旧mountLeaseReleasedを終了成立の証拠には使わない。過去保持物は今回操作せず、互換Readerや自動移行を追加しない。旧未完了記録があれば新Schemaへ補完して再実行せず、人間の判断に戻す。限定回帰の成功は全体回帰・実AI・実Dockerの完了を意味しない。

外部Providerへの送信では、対象Repositoryの決定権限者がサンプルを基に外部送信Policy（`.crdd/config/external-send-policy.json`）の改訂3を確認し、対象コミットに固定する。改訂2と、そのハッシュは現在の送信許可に使わない。Workspace候補の保存・保持・削除を指定する3項目は廃止したが、送信先のProvider側の保持・削除条件、情報分類、送信目的、現在の依頼の認証・認可は維持する。既存の有効な改訂2を自動で書き換えず、決定権限者が改訂3を用意するまでは当該Repositoryの外部送信を開始しない。

## 通常実行と正式配布の分離

現在の方針は[Coordinator詳細の三分離](../06_Architecture/Details/coordinator/01_Architecture.md#9-通常実行追跡正式配布の分離)に従う。CRDD独自署名、署名Manifest、署名Runtime Capabilityは通常Task・助言・候補生成・認証・回復の事前準備にしない。通常入口は選択Checkout／Package・現在の要求認可・必要Artifactの同一性を確認する。正式配布の真正性検査は必要時の別手順とし、通常実行許可を発行しない。

通常Task・CLI・Workbench助言／候補・Orchestratorの旧署名資格引数・三API、専用静的検査・署名Tool・Manifest設定は撤去済みである。認証入口の実測、撤去後の全体回帰・実Provider／全体E2Eは未完了であり、以下の手順だけから現候補全体の実行可能を推定しない。過去Evidence・署名・Hashは変更しない。

## 合成Repositoryの設定保存前提

状態Reader・Workspace回収等がLock用Workerを生成する確認は、Repository内に保存した通常のTypeScript／JavaScript Fileを`node <file>`で起動する。`node --input-type=module -e`の引数はFile Workerへ継承されると起動不適合になるため、この確認経路には使用しない。Lock取得不能から残存Lockや競合を推定せず、通常File入口での既存Reader確認と区別する。Lock Fileの削除、排他解除、新しいLock機構で代替しない。

フロントAIが検証用Repositoryを`git init --template=`で新規作成する場合、空templateでは`.git/info`も生成されない。検証入口自身が所有する新品fixtureに限り、`.git/info/`と空の`exclude`を明示準備してから正式な設定保存APIを呼ぶ。既存の`verify-workspace-ai.ts`のfixtureもこの準備を行っている。製品の保存処理へGit管理領域の自動補修や除外登録の迂回を追加しない。

Workbench経由の合成Contextは、Metadataと見出しだけでなく、現行Project Context Readerが要求する各節の表も用意する。実AIの入口を開く前に`readProjectViewData`で同じ合成Project IDを読めることを非AIで確認する。`project_context_table_missing`をProvider失敗と扱わず、Readerの条件を緩めて代替しない。

- 準備不足で保存が拒否された場合は、固定語彙の`status`・`reason`と既存の`setupFailure`によるEffect・回収状態を区別する。成功値だけをassertして元の拒否理由を失わない。
- `.gitignore`への`.crdd/`記述だけを、正式なRepository-local除外登録の成立と扱わない。
- 合成保存・読戻しを外部AIなしで確認し、拒否・unknown時はAIを起動しない。既存Repositoryや由来不明のGit領域を、このfixture準備の対象へ広げない。
- 正常・失敗時とも今回のexact試験物だけを非使用・非link・外部Worktreeなしの確認後に回収し、不明な回復参照や残存を強制削除しない。

準備不足の拒否と明示準備後の保存は、既存`RCM-IT-005`の[AI選択Store契約試験](../40_Develop/configuration-model/tests/integration/ai-selection-store.contract.test.ts)で照合する。この局所確認は実AI・認証・Dockerの成立を示さない。

## 開発実測入力の新方式への移行

開発計測は通常の`runTask`二件を外側から計測する。フロントAIは旧実測packetを互換読込みさせず、現在Sourceと通常操作に合わせて入力を作り直す。`40_Develop/coordinator/scripts/benchmark.ts --describe-source`は読取りだけでScopeと`expectedSourceSha256`を返し、設定保存・Task・Docker・Provider準備を行わない。

- 新設定は`projectId`、`principalId`、`expiresAtMs`、`expectedSourceSha256`、`tasks`の五項目を明示する。
- `tasks`は別の`requestId`を持つ通常SingleTaskCommand二件とする。通常の`choice`、Workspace、送信確認等の契約を使用し、旧内部Task要求から変換しない。
- 主体は起動した信頼済みローカル利用者が明示する。CoordinatorにOS主体やAM主体を推測させず、この入口をRemote認証へ流用しない。
- Source変更後は期待Hashを再取得する。観測不能時にHashを補完しない。Source照会を実行許可へ昇格しない。
- 計測結果は改訂4で、`sourceBefore`・`sourceAfter`と各Taskの最終結果・経過時間を確認する。Root・内部実体Hash・Promptを別途記録しない。
- 専用Session・段階別Timing・四回／八回の会計・各段階のSource失効は提供しない。期限又は取消は通常Taskへ配送し、回収・終了待機を省略しない。
- unknown、取消、回収未確認、回復参照又は終了失敗がある場合は二件目を開始せず、元結果とexact回復参照に従う。同じTaskの再送、Docker再起動、自動修復は行わない。
- 旧packet・過去結果・保持物をScriptが自動移行・削除しない。処置が必要なら参照・非使用・所有実体と個別の許可を確認する。

Source前後一致は連続不変性、ロード済みModuleとの原子的一致、Publisher真正性を証明しない。今回の限定確認と、未実施の実AI・Docker・全体回帰を分ける。

<a id="native-build-output"></a>

## 退役Native手順の参照

PA専用のビルド・Clippy・coverage手順は退役した。旧参照Anchorは案内のために維持するが、再現用の実行手順はここへ残さない。現在のNode.js・共通Lock・DI／Executorへの接続は[Coordinator実行設計](../06_Architecture/Details/coordinator/01_Architecture.md)を正本とし、過去の根拠は[責務整理の変更記録](../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)から参照する。

## 通常回復NamespaceのNode境界試験

通常回復Namespaceは、承認済みのNode中心Policyに従い、Coordinatorの既存Directory生成処理を使う。専用Native保護Toolとfixture、旧observe／initialize modeは退役した。SID／DACL・祖先Handleの同等性は主張しない。専用TEMP保護はOS設定・運用の前提で、共有・保護不明ACLをNodeが自動拒否する保証はない。Provider Homeの保護と、実行モデルによるリポジトリ内の保存排他は別契約として維持する。AppDataの旧共有ロックは使用しない。

通常の反復確認はCoordinatorのhost-recovery-namespace.integration.test.tsとhost-recovery-record.contract.test.tsを使い、新品Repository-local領域で生成・再利用・不適合拒否・部分失敗・記録照合を確認する。各試験の自己生成領域だけを元実体・非使用確認後に回収し、不明・失敗時はexact対象を保持する。既存の共有Namespace、過去保持物、旧runの名前や時刻を削除根拠にしない。

## 目的・対象・実行前条件

この手順は、CRDD参照Runtimeを診断・実行・検証し、必要な場合に配布を発行する担当者向けである。一般利用者にRelease秘密鍵やpassphraseは不要である。機能の成立条件と未対応範囲は[振る舞い仕様](../05_SPEC/01_Behavior_Specification.md)、資源・権限・復旧方式は[アーキテクチャ](../06_Architecture/01_Architecture.md)、検証計画・現在品質は[品質確認](../07_Quality/01_Quality_Center.md)を正本とし、手順の実行だけで採用・Releaseを成立させない。

1. 対象Repository、固定配布版、実行Node、選択ユーザー、許可された目的・送信先・情報範囲を確認する。
2. 選択したclone／submodule／作業Checkoutと固定公開入口を確認し、基準Commit／Treeと実際の差分、必要CLI・Image・設定の同一性を追跡する。CRDD署名の欠測だけを通常実行の拒否理由にしない。未確認Publisher・開発branch・変更済みCheckoutを公式真正性確認済みと表示しない。
3. `capabilities --json`と診断結果を確認し、必要な準備が不成立なら止める。Helpに存在しないcommandを推測しない。
4. 許可範囲内のTaskを実行し、結果と回収状態を確認する。Workspaceの変更は検証してから明示固定・採用・不採用を判断し、正本への採用は人間の決定権限に従う。
5. 不明な残存、Identity差、失効または手動回復要求では通常Taskを再試行せず、仕様が示すexact IDと専用回復手順へ戻す。
6. 実行結果はCHGまたは品質保証の記録へ返す。日々のログをこの手順へ累積しない。


<a id="common-launch-entry"></a>

## 毎回の起動方法を組み立てない

ローカル要求主体はGitメール由来の`local.email.<user.email>`であり、本人認証の証明ではない。フロントAIが対象Repositoryを現在Directoryにして、VCの読取り専用binからメールを取得する。Coordinatorは自動取得・補完せず、未設定・不正なら停止する。メールを変更すると別主体になり、既存記録へ自動再帰属しない。名前は表示用でIDには使わない。AM接続ではこのローカル方式へfallbackせず、認証済みAMユーザーIDを入口から渡す。

通常操作は、検証済みNodeから同じ配布物の`template/tools/crdd-coordinator.ts`を起動する。MCP Clientの接続は別の公開入口`template/tools/crdd-server.ts`と[MCP Serverの利用手順](04_MCP_Server.md)を使う。AIが実行ごとにwrapper、JSON pipeline、出力転送または別の入力readerを作り直さない。一般TaskはCoordinatorの第一級の`run task`入口を使う。利用可能なCoordinator入口は`capabilities --json`から取得し、MCPや準備commandをCoordinatorのsubcommandとして推測しない。以下は絶対Pathの置換だけを行い、Shell文字列へ組み立て直さない。

```powershell
$gitUser = & "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\version-control\bin\version-control.ts" read-git-user --json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $gitUser.status -ne "completed" -or [string]::IsNullOrWhiteSpace($gitUser.email)) { throw "Git user.emailを確認してください。" }
$principalId = "local.email.$($gitUser.email)"
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\bin\coordinator.ts" run task --request-stdin --json --principal-id $principalId
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\bin\coordinator.ts" doctor --json
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-route-matrix.ts"
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-recovery-matrix.ts"
```

一般Taskでは構造化stdinをバイト列のまま渡し、stdoutを機械向けに受け取る。対象→操作の同じ入口へ必要な--jsonを指定する。旧interactive／automationと検証Script用の起動モードは受理しない。固定検証Scriptは上記の直接入口を使う。対話同意を自動入力せず、不足時は停止結果を処置する。Coordinator専用の`sign-release`／`promote-release`は廃止した。通常Taskの準備として署名・Manifest昇格を行わない。正式配布の署名が必要なら、配布Ownerが独立した汎用Artifact署名の適用を判断する。

対話・4経路検証ではstdoutをfileやpipeへ転送しない。ログ採取を優先して端末を失わせない。出力採取が必要な自動処理と人間の対話を同じ一時wrapperで兼用しない。ウィンドウが必要な場合はホスト側が可視端末を用意し、終了後も読める状態を保持する。共通入口自体は追加ウィンドウや終了待ちEnterを作らない。

Coordinator固有の署名用端末補助・準備・昇格Script、閉包検査・専用設定は物理撤去した。撤去後の全体回帰・実境界の検証は未完了である。過去の署名ManifestやEvidenceは当時の記録として保持し、新Runtimeの許可や成立へ読み替えない。

起動入口の端末結合だけを再確認する場合は、検証済みNodeから`40_Develop/coordinator/tests/fixtures/coordinator-launch-terminal-probe.ts`を実端末で直接実行する。実CLIのhelpと用途不一致の拒否を確認するもので、秘密入力・Provider・Docker・Repository変更は行わない。通常の契約試験と併用し、この確認だけで正式E2Eを合格にしない。

### 検証画面を閉じた後の結果確認

新形式の結果保存に対応した配布物の4経路／復旧検証では、対象Repositoryの`.crdd/tests/<UUID>/`を確認する。`started.json`、`result.json`、`complete.json`のID・種別・開始時刻が一致し、全てをJSONとして読み取れ、完了記録の`resultSha256`と結果fileのSHA-256が一致することを確認する。開始時Repository改訂版を実行配布版と取り違えず、終了記録が保持する検証結果の版情報と対象を照合する。完了記録なし、部分書込み、組合せ／hash不一致、未知値や不完全表示があれば、その範囲は未確認のまま残す。旧配布物が保存した`verification/`の場所・版・Hashを、新しい実行結果へ読み替えない。

この記録には会話、確認コード、passphrase、Provider生出力は残らない。未知の停止理由は`unknown`となるため、完全な調査ログの代替ではない。自動的な再実行・回復・署名承認に使わない。画面を閉じた後に結果を読むための一時記録であり、正式Evidenceや永久保管場所ではない。Runtimeは容量超過時にも古い記録を削除しない。Gitは非追跡とし、旧署名配布物にはこの保存機能を継ぎ足さない。

フロントAIは検証終了時に結果を受理し、必要な根拠を対象CHG／Releaseの`Evidence/`へ記録するか、不要の理由を確定する。原Artifactのbytesが必要ならその本体も正式保持先へ保存する。その後、現行入力・未解決参照・実行中利用がないことを確認し、一時作業物・診断を清掃して不存在を確認する。中断した実行は次回開始時に確認する。保持の設計は[Runtime Dataの終了契約](../06_Architecture/Details/execution-model/03_Repository_Storage.md#311-試験結果の受理と清掃)に従い、完了記録だけで清掃を許可しない。これは年齢による自動削除機能ではない。

一回の検証のたびに恒久Launcherや診断Directoryを増設しない。繰り返し使用する検証は正式な実装・試験入口へ接続し、一時的な組立て物は所有Operationの作業領域へ置いて終端で回収する。旧固定Path入力を移行途中で保全する場合は、その有限集合、責任者と再評価契機を記録し、同じ場所へ新しい物を追加しない。古いScriptを保管場所へ移しただけで、現在の再実行入口として案内しない。

以下の直接entrypoint一覧は通常CLIの契約を説明する。開発用検証ScriptはCLI配送とは別の直接入口である。共通入口が含まれない旧署名配布物へ新ファイルを継ぎ足さず、旧版は旧手順のまま扱う。

<a id="現在利用できるコマンド"></a>

## 実行記録の保存方式を刷新するとき

<a id="runtime-domain-storage-migration"></a>
### 共通保存先をRuntime Domainへ切り替える

現行の保存先はRepository直下の`.crdd/execution-model/`である。Sourceの切替と実データ操作の許可を区別する。以下はフロントAIが、対象Root・版・exact Pathと操作範囲の許可を得て行う手順であり、製品の自動Migrationではない。今回の実保持物・過去EvidenceはこのSource作業では操作しない。

| 順序 | 確認・処置 | 停止又は切戻し条件 |
|---|---|---|
| 1 | 同じRepositoryの旧新版受付・Task Ownerを止め、固定版、Root、未解決義務・配送・履歴・保存途中材料を確認する | Owner生存、資源・権限・相関が不明なら切替しない。Docker等の処置は別許可で既存入口を使う |
| 2 | 旧 `.crdd/coordinator/` 内の状態・旧 `.crdd/domain-model/` と新 `.crdd/execution-model/` を一組として確認する。state、history、pending、state.lockを勝手に取捨選択しない。旧 `.crdd/operations/` があれば実行ごとの資源と未解決参照も確認する | 新旧競合、内容不一致、未知Schema、link、Root外、観測不能は保全停止。新側の不存在を新品の根拠にしない |
| 3 | 同じRootに結合した現行Schemaの内容だけを、許可された一時領域へ保全・コピーし、全対象のbytes／長さ／Hashと現在Readerの相関を確認する | pendingやmarkerを「不要」と推測して除去しない。変換・再入場の成立が未確認なら有効化しない。真正Mapや生きたLock handleはコピーしない |
| 4 | 旧Writerが停止したまま、確認済みの全対象を新領域へ確定し、正本の読戻しと保持設定値を確認する。旧 `.crdd/coordinator/` 内の状態・履歴・保存途中ファイル・旧Lockは、対象と内容を照合して許可された保全先へ移すか明示処置し、作業領域からなくなったことを確認してから新版を起動する | `.gitkeep` と確認済みの実行資源以外が作業領域に残る場合は起動しない。`.crdd/config/coordinator.json`は名前・値を維持。二重Writer・旧版の再起動は禁止。未知を成功へ書き換えない |
| 5 | 新しい版で最初の書込み前なら、全Owner停止と旧正本不変を確認して旧版へ戻せる。最初の書込み後は逆移行を別判断・別許可で行う | 新履歴を持つ状態でSourceだけ旧版へ戻さない。自動Merge・旧側への再送・単純上書きで切戻さない |
| 6 | 切替後に退役を処置できるのは現行作業領域の外に保全した旧物だけとし、参照・非使用・実体・保持期限と削除許可を確認して、要約を既存CHGへ返す | 現行の `.crdd/coordinator/` 自体は退役させない。過去保持物、正式Evidence、Credential、Workspaceを一括清掃しない。保持は既存の期限契約へ結び、無期限の移行書庫を作らない |

新規初期化では新領域の真正不存在と旧 `.crdd/domain-model/` の不存在を確認する。`.crdd/coordinator/` の有無では拒否しないため、切替前にフロントAIがそこに残る旧状態の移行・保全を判断する。ひな型の `.gitkeep` や新領域の不存在は移行済みの証拠ではない。製品に旧形式の読取り、移行台帳や自動移行は組み込まない。

旧 `.crdd/operations/` に未回収の作業資源がある場合は、原則として旧版の既存回復で終結してから切り替える。引き継ぎが必要なら、全Owner停止下で元の実行・回復ID、移動元と移動先の実体、保存済みの相対Pathとの対応を確認する。資源の移動と実行モデルの記録更新の片方だけしか確認できない場合は、新版を起動しない。資源を終結した場合も、引き継ぐ状態に旧相対Pathが残っていないことを新版のReaderで確認する。記録の文字列だけで資源の移動・回収成立とみなさない。

今回の保存構成刷新全体（Coordinator、Orchestrator、Execution Intelligence、設定、ログ、候補、署名準備、一時領域と試験結果）では、実装は採用済みの最新構成だけを扱う。旧配置探索、移行目的の旧Reader／Writer、二重書込みやFallbackは組み込まない。旧構成の棚卸し、必要情報のOwnerへの移行、停止・非使用確認後の清掃はフロントAIが担当する。旧署名の真正性確認など、移行とは別に成立が必要な現行Capabilityを互換処理と混同して削除しない。

Coordinator／Orchestrator／Dockerの短命な実行記録は、長期の互換資産として扱わない。今回の新版保存へ切り替える際は、フロントAIが以下を実施する。具体的な新入口が接続・検証されるまで切替を実行せず、この手順の存在だけで②完了としない。

1. 対象Repository Root、旧版と新版、掃除するexact Pathを確認し、新しいTask受付を止める。旧Runtimeと同じ保存先へ新版を同時接続しない。
2. Coordinator／Orchestratorの現在処理と、その処理が所有するDocker資源を確認する。通常終了・回収できるものは既存入口で終了する。Docker永続データ、他用途のContainer／Network、認証Homeをこの整理で削除しない。共有Dockerを停止・再起動する必要がある場合は、影響を示して承認を得る。
3. 候補Patch、未完了の採用・結果保存、有効な保護判断と正式Evidenceを確認する。必要な成果物をそれぞれのOwnerへ保全し、仕事の終了と記録清掃を区別する。旧記録をそのまま新Snapshotの有効仕事として復元しない。
4. 停止・非使用と範囲を確認した旧実行記録・世代File・一時作業物を回収する。削除前に実体Pathが許可した用途別Root内であることを確認し、alias、用途不明、参照中または観測不能の対象は残して理由を返す。単に名前がCoordinator／Dockerに似ているという理由で消さない。
5. 検証済みRepositoryで`run objective`の`operation: "start"`を実行する。有効な計画・選定の初回State保存で既存Writerが内部初期化するため、`project init`は使わない。同じ実行ID・内容の再送は保存状態だけを返し、途中継続は`operation: "resume"`で依頼する。未知IDの再開、旧形式・pending・破損・観測不能は停止し、CLI／MCPの状態照会は初期化しない。旧Reader／Writer／Fallbackを再接続せず、初回保存、Queue受付、途中停止からの再入場と終了後整理を確認する。
6. 実施要約、保全対象、清掃対象、未処置と新しい版を既存の変更記録へ返す。清掃のための新しい恒久Directoryや移行台帳を増やさない。

認証、署名秘密鍵、送信同意、候補本体と正式Evidenceは、実行記録の一括清掃から除外する。Repository外の対象は、既存の用途限定許可を確認できなければexact Rootと目的を示して人間判断へ戻す。掃除は旧形式の全世代変換や永続的な互換Readerの代わりであり、過去の不明なEffectを成功へ変更する処置ではない。

## コマンドの構文と利用状態

`run objective`のJSON要求は`operation: "start"`で新規受付し、同じIDの再送では保存状態だけを確認する。中断後のTask継続を明示的に依頼する場合は、同じID・同じ内容で`operation: "resume"`を指定する。操作区分以外を変更した再開、存在しないIDの再開は拒否する。`recovery resume`は技術資源の回復であり、このTask継続とは異なる。受付世代の取得・指定と`project init`は不要で、旧fieldは互換補完せず拒否する。

`run task`／`run advice`のJSON要求には`requestId`を必須とする。呼出し元は新しい依頼を作るときにIDを一度確定し、応答喪失時の再送では同じID・同じ内容を使う。同ID・同内容は保存済み受付を返し、異内容は実行前に拒否する。終了記録を再利用しても本文を復元できるとは限らず、`resultAvailable: false`は実行失敗を意味しない。別の依頼は別IDとする。

以下はコマンドの構文を含む一覧であり、全項目が通常利用可能という意味ではない。目的から入口を選び、候補段階の操作を通常Taskの準備として試し続けない。

| 目的・担当 | 使用する入口 | 成立条件と次の確認 |
|---|---|---|
| 利用者・呼出し元が準備を調べる | `doctor`／`doctor --json` | Providerを起動しない事前診断。一時領域の生成・回収を伴う。表示された候補を認証・隔離・実行許可の成立へ読み替えない |
| 呼出し元が利用可能な入口を調べる | `capabilities --json` | Local Personalで成立する公開commandだけを機械可読に返す |
| 許可された一般Taskを実行する | `run task --request-stdin --json --principal-id <local-principal-id>` | 選択したCheckout・Repository・同意・Authority・Providerの各検査が必要。CRDD署名は不要。候補と回収結果を確認する |
| 読取り専用の助言を依頼する | `run advice --request-stdin --json --principal-id <local-principal-id>` | 同じ単発受付へ`mode: "read_only_advice"`、`allowedPaths: []`、`workspaceId: null`を渡す。編集用途との不一致は実行前に拒否する。結果と回収状態を分けて確認する |
| Workspaceを作成・廃棄し、候補を固定・採用・不採用にする | Workbench／MCPのWorkspace操作 | CRDD Serverが既存排他と回復を利用する。実行対象としてWorkspaceを指定する場合もWorkbench／MCPから開始する。固定とGit統合・採用は別操作。 |
| 復旧担当が残存資源を処置する | `recovery resume <id>` | exact IDと所有・状態が一致する場合だけ。通常Taskの自動再試行にしない。作成結果不明のDocker Taskは、後発の検証済みDocker Desktop再起動を明示結合できる専用形だけを使う |
| 保守担当が隔離を検証する | `doctor --isolation` | Docker／一時Filesystemの効果を伴う固定Fake診断。実Provider利用・実Provider取消の証明ではない |
| 開発・配布担当が検証する | 下記の固定Task検証と任意配布検査 | 日常開発と公式署名を分ける。一般利用者にRelease鍵を要求しない |

CRDDを`00_CRDD`へ配置した採用Repositoryでは、Project Rootを現在Directoryにして`00_CRDD\40_Develop\coordinator\bin\coordinator.ts run task --request-stdin --json --principal-id $principalId`を使用する。`40_Develop`を含まない文書だけのコピーではRuntimeは利用できないため、公式Release tagへ固定した完全なcloneまたはsubmoduleを用意する。

以下の絶対Node placeholderは、version 24.12.0以上と実体を確認したNodeへ置き換える。Coordinator CLI、Release鍵生成、Release manifest署名および正式署名一般Task Runnerは、未対応Nodeを対話入力、Release検証またはEffectより前に拒否し、PATH上の別Nodeへfallbackしない。package scriptを使う検証では、親のnpmだけでなくscript内の`node`とその子Processも同じ検証済みNodeへ解決されることを確認する。親だけを絶対Pathで起動し、子がPATH上の旧Nodeへ戻る状態を検証済みと扱わない。Sourceや試験のPathは、現在DirectoryをRepository Identityとして意図的に使う公開契約を除き、module基準の絶対Pathへ固定する。


```powershell
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" doctor
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" doctor --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" doctor --isolation --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" capabilities --json
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" recovery resume <recovery-id> --json
$gitUser = & "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\version-control\bin\version-control.ts" read-git-user --json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $gitUser.status -ne "completed" -or [string]::IsNullOrWhiteSpace($gitUser.email)) { throw "Git user.emailを確認してください。" }
$principalId = "local.email.$($gitUser.email)"
& "<absolute-preverified-node-24.12+-executable>" "<absolute-crdd-source-root>\40_Develop\coordinator\bin\coordinator.ts" run task --request-stdin --json --principal-id $principalId
```

実行Pathを表す各placeholderは同じ保守sessionで検証した絶対Pathへ置き換える。保護操作をsession変数、PATH上の裸の`node`、相対entrypoint、または内部で別Runtimeを再選択するpackage aliasへ置き換えない。現在の診断は検証済みRootから既存Git観測と局所診断へ接続する。診断が作る一時領域と回収も確認し、厳密なEffect 0とは扱わない。廃止したRelease manifest署名を通常手順へ戻さない。

保存用Workerを利用するAPIの局所診断も、通常の`.ts`ファイルとして起動する。`node --input-type=module -e`からimportすると、親の`--input-type`がファイル型Workerへ継承され、`ERR_INPUT_TYPE_NOT_ALLOWED`で起動できない。これを保存競合・記録破損と決めつけず、まず通常入口の起動条件へ戻す。診断用の短命ファイルはRepository-localの一時領域に置き、結果記録後に回収する。製品の排他・保存条件を緩めて代替しない。


### 選択したCheckoutによる一般Task・経路別検証

一般Task・四経路Matrix・二経路Reviewer検証はCRDD署名を要求しない。Script名と公開識別子の` signed `はTool群移行中の暫定名であり、署名成立を示さない。Runnerの固定Source範囲とGit改訂を開始前／全settlement後に確認し、異なるSourceの経路結果を成功として集約しない。

入力元は選択したCheckoutと許可された検証対象Repositoryである。期待結果は対象契約の`completed`と終了コード0、Source照合、検証用Workspaceの破棄と資源回収の成立。非0または結果不明なら、その固定版の結果を保持して原因・必要な回復を確認し、同じ操作を無条件に繰り返さない。Sourceの観測状態と作業対象Repositoryの変更・ProviderのEffect観測は別の情報として読む。

この固定検証では、上記の汎用stdin入口へShellからJSONを組み立てて渡さない。対象Repositoryを現在Directoryにした対話端末から、選択したCheckout内の固定Runnerを直接起動する。実Providerへの依頼には、その対象・送信について別途許可が必要である。

```powershell
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-general-task.ts"
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-general-task.ts" --route reverse
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-general-task.ts" --route same-codex
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-general-task.ts" --route same-claude
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-route-matrix.ts"
```

`<absolute-preverified-node-24.12+-executable>`は、絶対Path、version 24.12.0以上および実体を直前に確認したNode実行ファイルで置き換える。PATH上の裸の`node`、version判定不能または未対応Nodeを使用しない。Runner自身はNode versionをPackage／Release検証とTask開始より前に再確認する。独立したconsole availability preflightは行わず、初回同意が必要な場合だけTask Runtimeが[設計に定める単一Console lifecycle](../06_Architecture/Details/coordinator/01_Architecture.md#14-consoletask内部搬送回収の実装契約)を実行する。有効な同意の再利用時はconsoleを要求しない。


### 固定Workerの回復Matrix検証

固定Workerの復旧検証であり、実Providerの認証・通信を使う試験ではない。CRDD署名は不要で、選択したCheckoutの既存Node／隔離・Host境界を使う。期待結果は全要求シナリオの成立と回収確認。未達・回収不明なら残るIDと影響を保持し、回復成立と扱わない。結果改訂2は署名不要を明示する。Script名は`verify-recovery-matrix.ts`へ整理した。既存の結果識別子・内部子のroleに残る` signed `は機械契約として維持し、署名検証済みの意味には使わない。

```powershell
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\tests\system\manual\verify-recovery-matrix.ts"
```


## 入力搬送の維持

対話境界を、PowerShellのtext pipeline、`ConvertTo-Json`、一時request file、長い`Start-Process ... -Command`または入れ子Shellへ再構成してはならない。Windows PowerShell 5.1とPowerShell 7ではprocess標準入力API、既定encodingおよび引数再構成が異なり、正しいTaskが実行前に壊れるためである。Release鍵生成／署名は既存のdirect TTY command、外部送信承認はRuntime所有のconsole challenge、OAuth bootstrapは公式Provider CLIと外部system browserをそれぞれ唯一の対話入口とする。対話端末を取得できない場合は別搬送へfallbackせず停止する。

## Providerの認証状態確認・公式対話ログイン

選択Checkout／Packageと必要Artifactの同一性、専用Homeの現在保護を確認する。通常Taskから認証を自動起動せず、APIキーや別課金方式へfallbackしない。状態確認・ログインとも、実施前に対象Provider・操作・通信有無と試験範囲を人間へ示す。現在の実認証・固定Image確認は後続の人間試験へ保持しており、この手順から実行許可を推定しない。

### 新形式へ切り替える前のフロントAI確認

1. 旧`Recovery/claude-subscription-authentication`の対象記録について、既存Owner・exact Home Identityと実状態を確認する。真正不存在又は旧Ownerのsettledを確認できたものだけ新入口へ進む。
2. active・in-flight・不明なら停止し、元回復参照を保持する。新操作から旧資源を推測清掃せず、旧記録の強制書換え・削除もしない。
3. 保持②と歴史Evidenceは移行・清掃対象外。旧形式を新Readerへ通す互換機構は作らない。
4. 新記録は`Recovery/provider-authentication/<provider>.<home-hash>.json`の一つだけ。操作は記録内容と回復参照に含まれ、別操作のactiveがある場合は元操作の参照で停止する。

### 明示操作

構文は`auth status <provider> [--json]`と`auth login <provider>`。loginに`--json`を付けると実行前に64で停止する。対話loginはProviderの端末出力と最後の固定結果を表示し、stdout全体をJSON-onlyの搬送路とは扱わない。注意文はstderrへ表示する。

```powershell
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\bin\coordinator.ts" auth status codex --json
& "<absolute-preverified-node-24.12+-executable>" "<selected-verified-checkout-root>\40_Develop\coordinator\bin\coordinator.ts" auth login claude
```

- Providerは`codex`又は`claude`。statusは非対話・通信なし・Home読取り専用のProbe一件で確認する。結果の`unconfirmed`と`unknown`を区別し、未知出力・非0を未認証と決めつけない。
- loginは外部端末のstdin／stdout TTYが必要。表示された公式手順だけを完了し、認証用URL・code・token・email・Home実Path・生出力を記録又はチャットへ貼付しない。code入力が求められた場合は一度だけ入力してEnterを押し、終了まで再入力しない。
- loginの成功は`status: completed`、`authenticationConfirmed: true`、`cleanupConfirmed: true`を同じ結果で確認する。認証成功だけから回収成功を推定しない。
- 取消後も実行Ownerの終了と回収を待つ。blocked／unknown／cleanup不明は再試行せず、同じ回復参照を保持する。記録を手動削除・改名しない。
- 同操作のactive／idleだけが既存のexact回収後に再入場できる。in-flight又は別操作のactiveなら新Docker Effectは発行しない。
- settledの正常記録は次回に同じHomeのfresh Lock下で原子的に置換する。世代別Directoryを追加しない。正本／pending不一致・観測不能は停止する。

Repository・Workspace・追加通信Allowlistは認証へ接続しない。実CLIの認証手順・端末対話・固定Imageの動作は合成試験から成立とせず、最後の実境界確認で別に評価する。


## 正常なDockerで作成結果不明のTaskを回復するとき

処置前に`coordinator recovery inspect <exact-recovery-id> --json`で現在の保存記録を取得できる。Probeでは保存記録と所在・Directory実体も照合するが、Docker資源の現在状態は観測又は操作しない。`not_recorded`でも資源不存在・回復完了とは判断せず、`unknown`では停止理由を確認する。保存済みの資源観測は現在の実体証明ではなく、回復時の既存Ownerによる再照合を省略しない。

この経路のv0.20.0における正式4経路E2EとRecovery Matrixは当時の方式の履歴であり、新経路の成立根拠へ流用しない。現在の設計は選択Checkout／Packageの固定入口と必要Artifact同一性、現在の介入許可、同じexact Recovery Identity、現在のDocker状態および下表の段階的完了を再確認する。Source切替と新経路の実測は未完了である。全Docker Desktop版、全OSおよび任意の破損状態を一般保証せず、観測不能または契約外の状態ではEffect 0で停止する。状態と必要な観測は[取消と回復の設計](../06_Architecture/Details/coordinator/01_Architecture.md#7-cleanup依存順)を参照する。

| 順序 | 操作 | 完了の意味 |
|---|---|---|
| 1 | `recovery resume <docker-task-recovery-id> --restart-docker --json` | 同じ対象のための停止・起動・記録確定。Task回復完了ではない |
| 2 | `recovery resume <same-docker-task-recovery-id> --json` | 現在状態の同じ再起動checkpointと対象資源を再確認し、Task固有の回復を行う |

- 順序1の前に、同じDockerを使う別リポジトリ・別Provider Homeを含む他の実行・回復を停止し、再起動の完了まで新しく開始しない運用を確保する。Docker全体への停止影響を含む許可範囲を確認する。該当する他Taskや残存CLIがある、排他が成立しない、または確認できない場合は再起動せず、他の対象を勝手に終了・削除しない。
- Coordinatorは対象操作とProvider Homeを保護し、DIはDesktop操作同士を排他する。AppDataの旧`RuntimeState`共有ロックは使わず、別リポジトリ・別Homeの資源回復との重複を自動拒否する保証はない。
- 順序1の`restartCompleted`と`cleanupConfirmed`がともに成立した場合だけ順序2へ進む。旧障害修復の引数と混在させない。
- 記録後専用flagは廃止し、通常の回復入口へ統一する。旧flagは引数不正として処置前に拒否し、旧記録の互換入口として受理しない。
- 正常なrun Directoryを退避・削除しない。署名鍵入力や元Taskの再実行は、この操作に含まない。
- 途中失敗では同じ回復IDと記録を保持する。初回操作を繰り返すことで未知のEffectを再発行せず、停止理由に従って再入場条件を確認する。
- 旧署名形式の部分記録は現在の回復へ採用せず、フロントAI移行表へ戻す。旧記録の手動修正・削除、旧Release chainの機械コピーで再開しない。移行未確認・観測不能ではEffect 0で停止し、元のunknownと未解決参照を保持する。
- 正常停止は公式Desktop CLIを使い、強制停止・detach・旧障害修復へのfallbackはしない。子Processの取消・回収とDocker全体の停止確認は別々に判定する。

## 現在の修復で退避領域を保持するとき

採用済みの目標は、通常の不要な退避物を安全確認後に回収し、調査用の明示保持だけ既定7日で利用者管理へ引き渡す方式である。期限時は削除・延長を判断し、期限だけで自動削除しない。物理回収と期限付き引渡しは現在未実装であり、以下の現行CLIを引渡し完了の操作と解釈しない。Image・Volume・認証領域は対象外。実装上の条件は[修復退避物の後続処置](../06_Architecture/Details/coordinator/01_Architecture.md#repair-directory-disposition)を正本とする。

現在の修復が保持判断待ちになり、その退避物を残すと人間が判断した場合は、同じRepositoryで`coordinator maintenance repair --retain <exact-repair-id> --json`を実行する。修復が返した現在形式のIDをそのまま指定し、別IDや任意Pathを補完しない。他のdoctor操作と混在させない。

この操作は修復技術Sessionを再取得せず、必要な既存metadataの出版とstate marker清掃を確定した上で、保持判断と既存履歴を保存する。Docker／Native技術処置を再取得せず、退避物を削除しない。保持確認と履歴確認が成立しても「保持済み・終了整理待ち」／exit 2であり、退避物の引渡し・状態除去・Task回復の完了ではない。開始前取消では判断を保存せず、保存成立後の取消で既存判断を巻き戻さない。保存や現在状態が不明なら同じIDを保持し、記録の手動編集や新しい修復で上書きしない。

## 実行モデルの保存形式を切り替えるとき

確定マージ専用の記録に切り替えた物理保存形式は `.crdd/execution-model/state.json` の `crdd-execution-model/state/v12`。開発中に作成した旧 `state/v11` 以前は読み込まず、自動移行・上書きもしない。旧データが不要と確認したうえで、旧保存領域を現行の処理から分離し、新規に初期化する。Coordinatorが使う内部投影の `project-snapshot/v9` とは別の版番号である。仕様は[実行モデルの保存設計](../06_Architecture/Details/execution-model/03_Repository_Storage.md)を正本とする。旧 `state/v6` は過去版の形式であり、以下の旧署名に関する記録を現行手順へ流用しない。

同じ保存先の `state/v9` は新版では読めず、空の状態として再初期化もしない。切替の前に対象Repositoryと新旧版を固定し、受付を停止して、旧版で未解決の実行・回復・履歴確定を処置する。所有者の生存や資源の所在、元Queueとの相関が不明なら切り替えない。全Writerを停止した状態で、終了済みQueueのID・要求照合値、未解決参照、履歴と必要な結果を保持できる別途承認済みの移行だけを行う。形式名の書換え、空状態への置換、新旧Writerの併用は行わない。

新版の初回書込み前なら、全Writerの停止と旧正本が不変であることを確認して旧版へ戻せる。書込み後は旧版をそのまま再起動せず、新版の履歴を保全したうえで逆移行を別判断とする。状態照会・未知IDの `resume` から初期化しない。既存保存物の変換・退避・削除はこの実装の承認に含めず、合成試験の成功を実移行済みの根拠にしない。

## Docker Desktopの旧復旧記録（当時の手順）

以下は旧署名・Docker復旧のための運用履歴であり、現行の保存形式の切替には使用しない。[当時の縮小設計の処置表](../06_Architecture/Details/coordinator/01_Architecture.md#正常復帰後の検証付き再起動)に対応する。現行版に旧形式Reader、旧Release chain採用または旧Container再利用は追加しない。

| 順序 | 移行時の確認・処置 | 停止条件 |
|---|---|---|
| 1 | 対象Repository Rootと、現在の操作・Owner・未確定要求を確認する。対象に新規受付を行わせない。 | Root、対象集合または稼働状態を確認できない。 |
| 2 | 対象Process／Container／Network等を現在の実境界で確認し、必要な通常回収を行う。旧Workspaceを新試行から参照させない。 | 不存在と観測不能を区別できない、遅延要求が残る、別の稼働Ownerと競合する。 |
| 3 | 未受理結果、候補Patch、認証情報、署名鍵／Manifest、正式Evidenceと未解決参照を識別する。新Runtimeへ必要な設定値だけを検証する。 | 保全対象や結果受理の状態を判断できない。 |
| 4 | 終了を確認できた旧Runtime状態・通常ログ・一時物をexactな対象ごとに清掃する。旧Snapshotや回復chainを新形式へ機械コピーしない。 | 参照中・由来不明・実体Identity差・削除後不存在の観測不能。 |
| 5 | `.crdd/coordinator/`だけを新形式で明示初期化し、Tool別設定を新Pathへ適用する。旧`.crdd/orchestrator/`は段階1〜4で非使用・保全／清掃対象として処置し、新形式の保存先として初期化しない。保持すべき未受理結果や未解決参照がある場合は、その処置を先に確定する。 | 未解決情報を捨てなければ初期化できない。人間判断へ戻し、空stateで覆い隠さない。 |
| 6 | 新しいWriter・公開入口・設定Readerで読戻しと通常操作を確認し、旧Path探索・旧Workspace再利用・暗黙再送がないことを確認する。 | 保存、結果搬送、資源回収または利用側の接続が未確認。 |

フロントAIの移行完了は、実RuntimeのRecovery成功または過去unknownの解消を意味しない。過去に不明だった事実は終了要約に必要最小限で保持する。移行先が未実装の間はこの表を実処置へ使わず、段階5の固定候補と必要な独立確認後に適用する。

### 切替前Runtimeの運用履歴（比較専用・現在実行禁止）

この小節のadopt／Release chain／継続closeは旧Runtimeの比較記録である。旧修復本体・Record Store・Continuation Store・hardlink出版は現行Sourceから撤去済みであり、記載commandを現在の運用手順として実行しない。現在の処置は直前のフロントAI移行表へ限定し、移行未確認または観測不能ならEffect 0で停止する。旧全域Inventory自体は撤去済みであり、旧領域を現在保存形式として読み込まない。現在修復はRepository内のstate／historyとDocker Isolationの技術処理を使い、旧履歴の自動変換は行わない。

当時のDocker Desktop最終復旧の起動環境と旧記録の処置は、[専用のHome・作業Directoryと検証境界](../06_Architecture/Details/coordinator/01_Architecture.md#22-docker-desktop最終復旧時の起動環境)に従った。署名配布Rootを作業Directoryとして継承させず、旧版の復旧記録は、対象IDと発行元の署名済み配布Rootを明示する旧adopt入口で由来を検証し、既存ID・記録・退避物を保持して引き継いだ。これはDocker Taskの生成元Root指定や過去のEffectの再実行ではなかった。現在binaryではこの入口と署名Root引数を廃止しており、実行しない。現在の移行は本節前のフロントAI移行手順に従う。

旧Runtime当時は、旧記録のsettledな起動Effectが新しい失敗世代を作っていた場合、当時の署名版が同じ修復IDへ追記専用の継続記録を作った。現在binaryではこの記録作成を行わず、以下は当時の比較説明に限る。対象は`Docker/run`と`docker-secrets-engine`の既知2領域だけであり、各領域のIdentityとlockを別々に確認する。個別socketを削除せず、各Directoryを同一親へ段階退避し、両方の結果を耐久化した後にDesktopを一回だけ再起動する。

各退避と再起動の直前には、Engine停止、Docker Desktop Process不在、対象Identity、lock、退避先不存在および先行Effectの結果をfreshに再確認する。意図記録後にDockerが再起動した場合もEffectを発行しない。途中で閉じた端末、intent後中断、部分退避または起動結果不明では、同じコマンドの反復でEffectを盲目的に再発行せず、同じ修復IDと停止理由を保持する。

当時の回復済み表示と明示closeは、実行Releaseへ結合した継続記録、3 Effectのconfirmed settlement、両領域の退避済み旧世代と別Identityの新世代、Engine readyおよびProcess安全性を再確認した。一領域の新世代欠落、部分記録、改変または別Release結合ではcloseせず、全条件が成立した場合だけ当時の明示close入口で履歴を保持して終了した。現在binaryではこの入口を廃止しており、実行しない。開発実装の試験と、実機の中断記録への適用・正式E2Eは別の根拠として扱う。

以下も旧Runtime当時の専用処置であり、現在binaryでは実行できない。Docker資源の作成要求を耐久化した後、結果を受け取る前にProcessを失ったTaskは、空のDocker一覧だけでは回復済みにしない。そのTaskより後に開始され、署名済みの元配布から由来を確認でき、Process世代を切る停止とEngine再起動を完了して明示終了したDocker Desktop復旧記録がある場合だけ、上記の専用形を使える。RuntimeはTaskと復旧の順序、同じ選択ユーザー・保護Root・Policy、終了済み復旧記録および対象名のexactな不存在を再確認し、不存在確認をTask自身の耐久記録へ残してから通常回復を続ける。これは元Taskの自動再実行、旧配布への実行Authority付与、任意のDocker再起動による義務消去または保護記録の手動削除を許可しない。


## Coordinator固有署名方式の廃止

Coordinator固有のRelease鍵生成、Manifest準備・署名・昇格と配布Tree固定検査は撤去した。`sign-release`／`promote-release`は現在の起動modeではなく、通常実行・認証・回復・E2Eの前提にしない。必要Artifactの固定出所・Hash、実行時の認可とDocker隔離は各Ownerの現在契約で確認する。

汎用の成果物署名Packageは維持するが、CoordinatorのManifest生成を代替する公開手順は設けない。正式配布の真正性が必要になった場合は、対象配布物とConsumerを確認して別の配布判断を行う。

旧`.env-crdd`と署名作業領域は現行Runtimeが読み込まない。フロントAIが現在参照・非使用・所有実体を確認して移行・清掃し、秘密鍵や既存のLocal設定を機械的に削除しない。過去の正式Evidence・署名・Hashは当時の条件のまま保持する。

以下の版別Commit C許可Pathは過去の判断記録であり、現在の署名方式・実行許可・変更許可へ流用しない。

### v0.19.0のCommit C許可Path

v0.19.0では、Bの署名済みRuntimeに対する最終E2Eと人間のRelease判断後、次のexact PathだけをCommit Cで変更できる。新規検証結果2件は、Provider生出力、確認値、秘密、Host PathまたはRecovery Authorityを保存せず、閉じた結果と根拠Hashだけを記録する。

- 最終E2E記録: `99_Roadmap/Releases/v0.19.0/Evidence/260903_project-runtime-final-signed-e2e.md`、`99_Roadmap/Releases/v0.19.0/Evidence/260903_project-runtime-final-signed-e2e.json`
- 公開入口と履歴: `README.md`、`CHANGELOG.md`、`99_Roadmap/02_Changes.md`、`99_Roadmap/01_Roadmap.md`
- 品質・手順: `07_Quality/01_Quality_Center.md`、`07_Quality/03_Verification_Design.md`、`19_Workflows/01_Coordinator_Runtime.md`
- Orchestratorの利用・設計表示: `02_UX/01_User_Experience.md`、`03_IA/01_Information_Architecture.md`、`04_UI/01_User_Interface.md`、`05_SPEC/01_Behavior_Specification.md`、`06_Architecture/Details/coordinator/03_Task_Architecture.md`
- Release対象CHG: `99_Roadmap/Changes/CHG-000057/change.md`、`99_Roadmap/Changes/CHG-000058/change.md`、`99_Roadmap/Changes/CHG-000059/change.md`、`99_Roadmap/Changes/CHG-000060/change.md`
- v0.19.0のCandidateからStableへ機械的に遷移するCRDD正本: `00_Overview.md`、`01_Principles.md`、`02_Terminology.md`、`03_Documentation.md`、`04_Agent_Organization.md`、`05_Autonomous_Operation.md`、`10_Agent.md`、`11_Skill.md`、`12_Change.md`、`13_Release.md`、`14_Workflow.md`、`15_Progress.md`、`16_Quality_Assurance.md`、`17_Communication.md`、`18_Context_Dependency.md`、`19_Maintenance.md`、`21_Discovery.md`、`22_UX.md`、`23_IA.md`、`24_UI_Behavior_Specification.md`、`25_UI.md`、`26_Behavior_Specification.md`、`27_Architecture.md`、`28_Implementation.md`、`29_Verification.md`、`51_Document_Audit.md`、`52_Conformance_Audit.md`、`53_Gap_Impact_Audit.md`

正本の機械的遷移は`Status: Candidate`を`Status: Stable`へ変え、`Released Baseline`行を削除し、Release日だけを更新する。Orchestrator固有文書はCandidate／未実装表示をStable／利用可能範囲の表示へ変える。CHGは`Released`と対象tagへ、Roadmapは完了項目の除去と残件だけの表示へ、CHANGELOGとREADMEは候補表示から公開版・公開日へ変える。ここにない本文変更、規範追加、実装変更または新しい成果物はCommit Cへ含めない。

### v0.20.0のCommit C許可Path

v0.20.0では、Bの署名済みRuntimeに対する最終E2Eと人間のRelease判断後、次のexact PathだけをCommit Cで変更できる。新規検証結果2件はProvider生出力、確認値、秘密、Host PathまたはRecovery Authorityを保存せず、閉じた結果と根拠Hashだけを記録する。

- 最終E2E結果: `07_Quality/Verification_Results/2026-09-06_V020_Final_Signed_E2E.md`、`07_Quality/Verification_Results/2026-09-06_V020_Final_Signed_E2E.json`
- 品質と手順: `07_Quality/01_Quality_Center.md`、`07_Quality/03_Verification_Design.md`、`19_Workflows/01_Coordinator_Runtime.md`
- v0.20の候補からStableへ機械的に遷移するCRDD正本: `00_Overview.md`、`01_Principles.md`、`02_Terminology.md`、`03_Documentation.md`、`04_Agent_Organization.md`、`05_Autonomous_Operation.md`、`10_Agent.md`、`11_Skill.md`、`12_Change.md`、`13_Release.md`、`14_Workflow.md`、`15_Progress.md`、`16_Quality_Assurance.md`、`17_Communication.md`、`18_Context_Dependency.md`、`19_Maintenance.md`、`21_Discovery.md`、`22_UX.md`、`23_IA.md`、`24_UI_Behavior_Specification.md`、`25_UI.md`、`26_Behavior_Specification.md`、`27_Architecture.md`、`28_Implementation.md`、`29_Verification.md`、`51_Document_Audit.md`、`52_Conformance_Audit.md`、`53_Gap_Impact_Audit.md`
- v0.20のTool表示: `04_UI/01_User_Interface.md`、`05_SPEC/01_Behavior_Specification.md`、`06_Architecture/01_Architecture.md`、`06_Architecture/99_Coding_Standards.md`、`06_Architecture/Details/coordinator/01_Architecture.md`、`06_Architecture/Details/coordinator/02_Threat_Model.md`、`06_Architecture/Details/execution-intelligence/01_Architecture.md`、`06_Architecture/Details/mcp-server/01_Architecture.md`、`06_Architecture/Details/platform-access/01_Architecture.md`、`06_Architecture/Details/coordinator/03_Task_Architecture.md`
- Release対象CHG: `99_Roadmap/Changes/CHG-000061/change.md`、`99_Roadmap/Changes/CHG-000062/change.md`、`99_Roadmap/Changes/CHG-000063/change.md`、`99_Roadmap/Changes/CHG-000064/change.md`、`99_Roadmap/Changes/CHG-000065/change.md`
- 公開案内と残件: `README.md`、`CHANGELOG.md`、`99_Roadmap/02_Changes.md`、`99_Roadmap/01_Roadmap.md`

正本とTool表示の機械的遷移はCandidate表示をStableへ変え、`Released Baseline`を除去し、Release日または最終更新日だけを更新する。CHGは`Released`と対象tagへ、Roadmapはv0.20完了項目を除去してv0.21以降の残件だけへ、CHANGELOGとREADMEは候補表示から公開版・公開日へ変える。ここにない本文変更、規範追加、実装変更、manifest変更、Runtime実行集合変更または新しい成果物はCommit Cへ含めない。

### v0.21.0のCommit C許可Path

v0.21.0では、Bの署名済みRuntimeに対する最終Recovery Matrix、4経路E2E、独立レビューおよび人間による最終Release候補Cの作成許可後、次のexact PathだけをCommit Cで変更できる。Cを作成・監査してfeature branchからmainへ統合し、main上のexact Identityと全Release Gateを確認した後に、人間が最終Release判断を行い、同じIdentityへtagを付ける。C作成前の許可やBに対する判断を、Cの最終Release判断へ流用しない。検証結果はProvider生出力、OAuth URL、認証code、秘密、Host PathまたはRecovery Authorityを保存せず、固定結果、件数、公開可能なIdentityおよび根拠Hashだけを記録する。

- 最終E2E記録: `99_Roadmap/Releases/v0.21.0/Evidence/260923_engineering-completeness-final-signed-e2e.md`、`99_Roadmap/Releases/v0.21.0/Evidence/260923_engineering-completeness-final-signed-e2e.json`
- 公開入口と履歴: `README.md`、`CHANGELOG.md`、`99_Roadmap/01_Roadmap.md`、`99_Roadmap/02_Changes.md`、`99_Roadmap/03_Releases.md`
- 品質とReality Audit: `07_Quality/01_Quality_Center.md`、`07_Quality/02_Quality_Strategy.md`、`07_Quality/03_Verification_Design.md`、`07_Quality/05_Current_Implementation_Reality_Audit.md`
- 利用・検証手順: `19_Workflows/01_Coordinator_Runtime.md`、`19_Workflows/04_MCP_Server.md`
- 工程の候補表示: `02_UX/01_User_Experience.md`、`02_UX/02_Personas.md`、`02_UX/03_Experience_Map.md`、`02_UX/04_Service_Blueprint.md`、`02_UX/05_Quality_Expectations.md`、`03_IA/01_Information_Architecture.md`、`04_UI/01_User_Interface.md`、`05_SPEC/01_Behavior_Specification.md`
- v0.21の候補からStableへ機械的に遷移するCRDD正本: `00_Overview.md`、`01_Principles.md`、`02_Terminology.md`、`03_Documentation.md`、`04_Agent_Organization.md`、`05_Autonomous_Operation.md`、`10_Agent.md`、`11_Skill.md`、`12_Change.md`、`13_Release.md`、`14_Workflow.md`、`15_Progress.md`、`16_Quality_Assurance.md`、`17_Communication.md`、`18_Context_Dependency.md`、`19_Maintenance.md`、`21_Discovery.md`、`22_UX.md`、`23_IA.md`、`24_UI_Behavior_Specification.md`、`25_UI.md`、`26_Behavior_Specification.md`、`27_Architecture.md`、`28_Implementation.md`、`29_Verification.md`、`51_Document_Audit.md`、`52_Conformance_Audit.md`、`53_Gap_Impact_Audit.md`
- v0.21の候補表示を持つ工程成果物: `04_UI/06_Current_Interface_Reference.md`、`05_SPEC/07_Current_Behavior_Reference.md`、`06_Architecture/01_Architecture.md`、`06_Architecture/02_Component_and_Responsibility_Model.md`、`06_Architecture/03_Boundary_and_Interface_Model.md`、`06_Architecture/04_Runtime_and_Data_Flow_Model.md`、`06_Architecture/05_Failure_Recovery_and_Resilience_Model.md`、`06_Architecture/06_Deployment_and_Execution_Model.md`、`06_Architecture/99_Coding_Standards.md`、`06_Architecture/Details/coordinator/02_Threat_Model.md`、`06_Architecture/Details/document-model/02_Activity_Context.md`、`06_Architecture/Details/domain-model/04_Storage_Path_Reality_Audit.md`
- Release対象CHG: `99_Roadmap/Changes/CHG-000066/change.md`、`99_Roadmap/Changes/CHG-000068/change.md`、`99_Roadmap/Changes/CHG-000070/change.md`、`99_Roadmap/Changes/CHG-000071/change.md`、`99_Roadmap/Changes/CHG-000072/change.md`、`99_Roadmap/Changes/CHG-000073/change.md`、`99_Roadmap/Changes/CHG-000074/change.md`、`99_Roadmap/Changes/CHG-000075/change.md`、`99_Roadmap/Changes/CHG-000076/change.md`、`99_Roadmap/Changes/CHG-000077/change.md`、`99_Roadmap/Changes/CHG-000078/change.md`、`99_Roadmap/Changes/CHG-000079/change.md`、`99_Roadmap/Changes/CHG-000080/change.md`

正本と工程成果物の機械的遷移は、v0.21.0のCandidate表示をStableへ変え、`Released Baseline`を除去し、Release日または最終更新日だけを更新する。CHGは`Released`と対象tagへ、Roadmapはv0.21完了項目を除去してv0.22以降の残件だけへ、CHANGELOGとREADMEは候補表示から公開版・公開日へ変える。QualityとReality Auditは、実行済みEvidenceへ接続した項目、未観測のまま残す項目およびv0.22へ移管した項目を分け、未実行項目をPassへ変更しない。ここにない本文変更、規範追加、実装変更、manifest変更、Runtime実行集合変更または新しい成果物はCommit Cへ含めない。

### リリース状態の利用側閉包

exact Path一覧は変更許可の上限であり、状態利用側の完全な台帳として扱わない。最終候補を`Stable`へ遷移した後は、Repository全体Checkerを同じ固定改訂版へ実行し、次を一つの相関したRelease状態として確認する。

| 利用側 | 必須状態 |
|---|---|
| CRDD正本 | 同じVersionで全件`Stable`、`Released Baseline`なし |
| 現行Markdown入口 | 同じVersionの`Candidate`表示なし |
| README | 正本と同じVersion、Candidate／Released Baseline表示なし |
| CHANGELOG | 英日両区分に同じVersionと同じ公開日の日付付き見出しがある |
| 対象CHG | Commit Cの監査時は`Ready for Release Handoff`。main統合・最終Release判断・tag付与後の公開状態投影でだけ`Released`、対象tagおよび公開日へ接続する |
| Quality Center | Release Gate完了と未評価範囲を区別する |
| Roadmap | 公開済み項目を未完了作業として残さない |

Checkerが残存表示または相関不一致を返す間は、PR統合、tag作成または公開へ進まない。実行順序の説明、手書き一覧、監査合格または人間のRelease判断だけから閉包成立を推定しない。

v0.20.0ではこの機械的遷移を実行しないまま公式tagを作成した。v0.20.1は公開状態の表示と検査だけを是正し、v0.20.0のRuntime実行集合と署名済みIdentityを維持する。

これにより、公式tagへ固定したcloneまたはsubmoduleは別archiveを取得せず通常Runtimeを利用できる。GitHub Releaseへ同じ内容の独自ZIPを追加しない。GitHubが自動生成するSource archiveもRuntime配布契約または検証対象にしない。



## 開発者確認

<a id="terminal-interaction-check"></a>

### 端末の表示・入力確認（退役）

旧確認コード・固定端末Probeは、本番Consumerがないため2026-11-06に実装・専用試験とともに退役した。旧四scenarioの起動手順は現在利用しない。認証loginの対話入出力はDIの既存技術契約に残り、一般Taskの実行成功や承認をこの旧Probeから推定しない。

### 自動試験と開発確認

以下は検証済みリポジトリRootから実行する。試験Runnerが一時領域を必要とする場合は、Repository-localの`.crdd/tests/<run-id>/`を所有し、実行単位別の分離が必要な場合だけ`.crdd/tests/<run-id>/<execution-unit>/`を使う。入力・出力・診断をRun単位で分離して全終端経路で清掃する。保全中の旧固定入力は今回移動しない。呼出し元が旧共通一時Directoryへ`TEMP`／`TMP`をまとめて上書きせず、OS全体や永続ユーザー環境の値も変更しない。

```shell
npm test --prefix 40_Develop/coordinator
npm run development-e2e:verify --prefix 40_Develop/coordinator
npm run typecheck --prefix 40_Develop/coordinator
```

[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md#21-実装言語と実行境界)で固定したNode.js、TypeScriptおよびRustの実行境界を前提とする。上記の`typecheck`はproductionとtestの型検査を実行するが、Runtime実行や他の検査軸の合格を代替しない。

日常の開発反復ではRelease manifestを作り直さない。`npm run development-e2e:verify --prefix 40_Develop/coordinator`が、4経路、一般Task、Candidate、独立Review、一回是正およびRecovery Matrixのproduction契約を固定Fake／契約・結合試験で検査する。この入口はRelease鍵、passphrase、実Provider、Provider Credential、Network EffectまたはRelease Authorityを使わない。実Provider E2Eは、機械確認を通過した固定候補と許可済みの送信範囲で実施する。Coordinator固有の署名を挟むデバッグ手順は使用しない。正式配布の署名は必要時に配布Ownerが別判断し、通常Runtimeや一般利用者へRelease鍵を要求しない。

LintとFormatterの版、設定および依存境界は[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md#21-実装言語と実行境界)に従う。Coordinatorは`npm run lint --prefix 40_Develop/coordinator`、`npm run format:check --prefix 40_Develop/coordinator`および`npm run check --prefix 40_Develop/coordinator`で確認し、意図的な書換え時だけ`npm run format --prefix 40_Develop/coordinator`を使う。

Coordinator固有の署名・配布Tree固定AST／body SHA検査と専用試験入口は撤去した。通常portableと回帰Runnerは旧署名試験名による除外を持たず、Windows専用の実Process段階だけを既存の二接頭辞で分離する。子Process入口の入力拒否、Package依存境界、保存Workerの構築、Native検証Toolの起動・Artifact選択・close待機は現在の責務Ownerの試験へ接続する。通常試験の成功を正式配布の真正性検証や実Docker／Provider E2Eの成功へ読み替えない。撤去後の全体検証と実境界の未完了範囲は変更計画で追跡する。

### Task実Provider検証の実行Source

`verify-task-real-providers.ts`は自身を含むCheckoutの公開MCP入口を使い、別の署名配布Root引数は受け取らない。送信範囲・認証・実行許可と検証対象Repositoryの準備を確認した後、そのRepositoryを作業Directoryとして次を実行する。

```shell
node <selected-verified-checkout-root>/40_Develop/crdd-server/tests/system/manual/verify-task-real-providers.ts
```

対応範囲はWindowsでの固定実Provider試験であり、このコマンド自体が外部送信の許可を与えるものではない。結果改訂13では対象Repositoryの改訂を`executionIdentity`、実行Sourceの観測を`runtimeSource`に分ける。Source／入口の欠測は最初のMCP起動前に拒否し、終了時不一致は既知の回収事実を変更せず検証不成立とする。入口Hashは既存Readerが返したUTF8文字列のHashである。旧署名結果を新版のE2E根拠として扱わない。

フロントAIは実行前に、対象Repositoryの既存AI設定へ検証分類`verification-codex`と`verification-claude`を用意する。両分類の`independent_reviewer`上書きはそれぞれClaude、Codexとし、既定Reviewerからの補完で済ませない。ToolはCodex `gpt-5.5 / medium`、Claude `opus / medium`を明示選択し、起動前に既存ReaderとResolverで二つのProvider対を確認する。Tool自身は設定を作成・更新しない。実行中は設定を編集しない。

終了時の`aiSelectionObservationStatus`は`matched / changed / unavailable`だけを返す。前後で同じ設定を確認できない場合は検証不成立にするが、Task・取消・回復の一次結果、exact参照、cleanup観測は上書きしない。これは前後二時点の確認であり、途中で変更して元へ戻した場合の検出や、全実行中のModel／Effortの原子的固定を保証するものではない。

Checkerの実装配置と配布境界は[内部ツール・コーディング規約](../06_Architecture/99_Coding_Standards.md)に従う。Checker packageの開発確認は次を使用する。

```shell
npm run test --prefix 40_Develop/checker
```

Checkerの`test`はFormatter確認、型検査、Lint、package rootから`../..`を明示するCRDD公式Repository全体Checker、Checker回帰試験本体をこの順に実行する。個別の`check`、`verify:repository`、`test:run`は原因を限定する内部入口であり、単独結果を全回帰完了としない。採用Repositoryの実行方法、外部package配布、CRDD準拠条件またはRelease手順ではない。

Rust packageを移設した後は、旧配置から持ち越した`target`を検証の根拠に使わない。コンパイル時に埋め込まれた絶対Pathが残り、コードを変更していなくても試験用binaryを起動できない場合がある。検証したcrate Rootの`target`配下に新しい実行専用Directoryを選び、そのProcessの`CARGO_TARGET_DIR`へ設定して、固定toolchain・`--frozen --offline`で再ビルドと試験を行う。既存キャッシュや署名配布物の削除は必要ない。生成物はGit非追跡のまま保持し、同じPathの古い試験結果を新配置の合格へ流用しない。

<a id="wx-lock-stopped-recovery"></a>

## wx Lockの切替と停止下の明示Recovery（v0.22）

対象は[共通Lock設計](../06_Architecture/Details/lock/01_Architecture.md)でwx接続済みとしたScopeのみ。Crash後にFileが残り自動再開しないことは意図的な運用制約である。未切替のPipe／Supervisorと新wxのProcessを同じ保護対象で並走させない。今回のSource変更だけで既存Runtimeを再起動・回復済みとは扱わない。

Coordinatorの長期Task／採用Leaseは、既存のOwner喪失回復経路を維持する。取得Intent・Owner明示不在・同一世代・fresh Queue／終了証拠を確認し、同じDomain保存排他内で元File回収・不存在・記録確定を行う専用プロトコルである。一般のLock残存にPID判定だけで適用しない。解放失敗時は元Fileと回復IDを保持してdescriptorを閉じ、失敗Leaseを再利用せず既存回復へ進む。確認できない場合は停止を維持する。条件・検証は[長期Lease設計](../06_Architecture/Details/coordinator/01_Architecture.md#long-lease-common-lock)を参照する。

| 理由 | 利用者への意味と処置 |
|---|---|
| `lock_exists`／`filesystem_store_lock_exists` | Lock Fileが存在するため停止した。稼働OwnerかCrash残存かはこの結果だけでは判断できない。自動削除・再試行をしない |
| `lock_initialization_failed`／`filesystem_store_lock_recovery_required` | 新しい取得の初期化に失敗し、同じ所在・取得参照の処置が未確認。Fileとdescriptor終了の結果を別に保持する |
| `coordinator_state_lock_initialization_failed`／`coordinator_state_lock_descriptor_close_unconfirmed`等の利用側理由 | 業務操作は未開始。該当Scopeを停止し元の取得参照と残存を保全する。descriptor終了不明でも取得を再試行せず、取得元を含む全関係Process停止後にだけ回復する。参照欠測を推測で補って削除しない |
| `lock_observation_unknown`／`filesystem_store_lock_observation_unknown` | 対象・実体・旧清掃義務等を安全に確認できない。不存在や解放済みにしない |
| `filesystem_store_lock_operation_completed_cleanup_unknown`／`filesystem_store_lock_operation_failed_cleanup_unknown` | 操作の成立／元失敗とは別にLock解放が未確認。保存を再発行せず、元の結果と取得世代を保持する |

手動処置は次の順で行う。ここで人間の停止確認を自己申告booleanのオンラインAPIへ置き換えない。

1. 対象Repository／Store、共有Home等のScope、exact Lock Pathと取得参照を特定し、作業担当者と処置許可を確認する。未知の所在や世代は推測で補完しない。
2. 関連するCoordinator・Workbench・MCP Server・Worker・Provider子Process・検証Script・清掃Tool等、対象資源を使う全利用者を停止する。共有Homeは全Repositoryが対象。停止中の新規起動も抑止する。OwnerのPID不存在だけを全停止の証明にしない。
3. 停止確認を維持したまま、親DirectoryとFileが意図した非Link実体であること、Lock Identity・Owner・Generation・File Identityが取得参照と一致することを確認する。Record未完成、旧形式、所在差、別世代、複数Link、観測不能は保全して調査へ戻す。
4. 対象資源の終了・保存の現状態も確認する。Lock Fileを消してもProvider終了・Docker回収・保存成立の証明にはならない。未解決なら再開しない。
5. 許可したexact取得のFileだけを処置し、結果を再観測する。不明なら停止を維持する。Directory一括削除・名前検索による削除・時刻／PIDによるStale判定は行わない。本変更は過去保持物の削除許可ではない。
6. 同じ保護対象のReader・Writer・Recovery・清掃・検証入口を同じ新方式へ切り替えたことを確認してから再開する。取得失敗時に旧Pipeへfallbackしない。別世代・新しい未知物が見つかったら再び停止する。

この手順は単一Host・ローカルFilesystemの協調運用を対象とする。ネットワーク共有や複数Hostでは別方式の評価が必要である。非協調Processの最終照合後置換に対する原子的保護を、この手順の存在だけで保証しない。
