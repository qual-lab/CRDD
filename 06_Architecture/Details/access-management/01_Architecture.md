# ユーザー・資格・認可の詳細設計

## 内容認可結果の型Ownerとモデル接続試験 — 2026-11-14

要求内の内容認可結果はAM内部のRepositoryContentAccessが所有し、EM型をimportしない。七操作・Targetの二項目・readonly・検証済みRepositoryと既存の五許可／二拒否を維持する。新型はRootへ再exportせず、変換を挟まない構造適合をWorkbenchの実AM→EM保存試験で双方向に確認する。

実Writer初期化・Plan保存と、実本文ReaderからPortfolioへの接続試験はWorkbenchの既存ITが所有する。AM自身は認証・現在版・取消・解放不明の拒否を検証する。登録の条件は「Manifestがあり読めて、そのRepository IDが要求のIDと一致すること」だけである（判断H13）。Manifestの読取り・検査はServerが構成モデルで行い、AMは呼出し側の観測が返す宣言のIDを照合する。PROJECT_CONTEXT.mdの解析とProject ID・Repository Roleとの照合は登録条件から外した（文書の整合はCheckerの責務）。AMの本番依存はlockだけであり、構成モデル・文書モデルへ依存しない。

## 3モデル分離への接続 — 2026-11-12

当時の配置・公開数・保存領域の比較であり、現行の公開契約は[公開境界](#public-surface-closure)を参照する。

当時のAMの公開集合は30関数・27型（FilesystemStoreRootの正本移管による1型追加を含む）だった。`AuthorizedRepository`・`RepositoryAccessCollectionResult`は、呼出し側が読んだManifestの型を型引数で受け取る。AMのFilesystemStoreRoot・Host Root初期化・管理状態の所在はAM自身が正本となる。MCP／WorkbenchはAMの型を参照し、旧DMの汎用Root Factory／Lock Helperを経由しない。構成モデルの私有config Rootとは交換しない。認証・認可・Lock・元失敗情報は不変更で、Project Contextを読むConsumerはManifest全文でなく文書モデルへ3期待Identityを投影する。

移管後の限定回帰・独立確認は実施中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。保存Schema・Path・Lock・既存の公開失敗情報を変更したとは扱わない。

## 内部保存容量制限の撤去 — 2026-11-12

管理状態の正本・pending・replaceの16／17MiB固定上限と、User・Role・資格発行・交換・初期化の容量予約を撤去した。登録時のmanifest／PROJECT_CONTEXTの1MiB上限も撤去した（現在、AMは登録時に固定Fileを読まない）。容量だけによる拒否理由を残さず、元操作・現在認可・Schema・Revision・Hash・Lock・実体・保存／読戻し・Secret提示の条件は維持する。HTTP・MCP・CLIの受信上限は今回変更しない。通常の蓄積を異常にせず、OS／Node.jsのメモリ不足やI/O失敗を成功に読み替えない。詳細は[管理状態とAPI](02_Management_State_and_API.md)を正本とする。

<a id="public-surface-closure"></a>

## Root公開境界の整理 — 2026-11-11

Rootは利用側が必要とする操作と型だけを既存実装から直接公開する。公開項目の完全な集合は `src/index.ts` とRootの契約試験を参照する。中間Facade、互換alias、別の共通型Fileは追加しない。旧接続鍵の発行・照合・管理・初回確認は公開・内部経路ともに撤去した。旧保存は読み替えず、検知した未確定材料も保全して停止する。

外部ログインで認証済みの通常管理操作は、利用者が一覧を読んだ時点の改訂を入力に取らない。同期操作は保存排他内で現在の権限・対象・操作IDを確認し、その時点の状態を更新の基準にする。共有リポジトリ登録では外部照会前にサーバーが取得した改訂を保存時に再照合し、一致しなければ `management_revision_conflict` として保存を見送る。競合では現在の改訂番号・対象・内部状態を返さない。不許可・対象不成立・直近の操作IDの再送は通常の拒否とし、排他解放不明は競合と断定しない。

共有リポジトリの各登録行には、提供元・ホスト・提供元のリポジトリIDと提供元固有値からなる `hostedRepository` が必要である。登録、保存の読取り、認可済み対象のすべてで同じ契約を使う。第4版の保存でも欠けた行が一件あれば、管理状態全体を不適合として扱い、読めた行だけを利用しない。確認済みの登録行を持つ利用者がGitホストに未連携の場合は、管理状態の破損とは区別し、本人の実効権限が取れない内容操作だけを許さない。

| 区分 | 操作・型 | 現在の配置と利用 |
|---|---|---|
| 撤去 | 旧接続鍵の発行・失効・交換・提示・初回確認・管理読取り | 公開CLIやServerに入口を残さない。現行保存形式は旧鍵の項目を持たない |
| Root非公開 | `prepareHostInitializationRoot`、`HostRootPreparationResult`、`HostPreviousInputObservation` | initialization/rootに維持。明示初期化の内部段階と、自己生成Hostの試験準備だけで利用する |
| 撤去 | 旧個別発行Reader・専用投影・専用観測結果型 | 元発行ID指定の単件APIと旧鍵管理読取りを公開しない |
| 撤去 | 旧鍵による通常認証・初回限定資格 | 旧状態の保全と拒否は、合成の旧形式を使って試験する |
| Root維持 | 現在認可・管理・リポジトリ・ユーザー状態 | 現行のGitホスト認可・対象照合と、本人による管理操作の入力・結果を維持する。旧鍵・旧範囲による内容アクセスは提供しない |
| Root維持 | Host通常起動・明示初期化 | `resolveHostRootInput`／`readExistingHostRoot` と `initializeAdministratorFromHost`／`readHostInitializationState` を分離。旧鍵の初期化は行わない |

公開型は認証・管理・認可済みリポジトリ・初期化の入力と結果に限定する。利用側が使わなくなった旧鍵の操作型を外し、代わりの互換型は設けない。保存形式・排他・期待改訂・保存不明の扱いはこの変更では変えない。

既存RFD-UT-020で実行時の関数集合とSourceの明示型集合を別々に完全一致検査する。本番利用側はRootから接続し、AM内部試験は非公開にした操作の宣言元を参照する。新しいPackage subpathは追加しない。

### 内部の型正本と不要経路の整理 — 2026-11-11

以下は当時の内部整理の履歴であり、公開範囲は上の[現行公開境界](#public-surface-closure)を参照する。`ManagementOperationOutcome`／`ManagementReadOutcome`／`CurrentAccessOutcome`はpermission/typesに構造を明示し、authorization側の投影関数へ戻り型を付けた。型定義から実装関数のReturnTypeを参照せず、実装が契約を満たす方向へ固定した。`KeyExchangeSnapshot`はcredential/typesへ移し、Rootへは公開していない。

本番未使用だった`readCredentialIssuance`／`projectCredentialIssuance`／`CredentialIssuanceObservation`は撤去する。`CredentialIssuanceSnapshot`は現役の管理一覧の構成型なので保持する。旧Readerの4試験は、現在管理者だけの一覧取得、提示三状態・失効、非認可時の情報非開示、初回途中・保存／清掃／解放不明の拒否を現役Readerへ接続する。発行ID／User ID指定による単件不存在・不正引数の判定は廃止した専用APIだけの契約であり、引数を持たない管理一覧へ偽装しない。管理者が現在一覧から整理済み対象の不存在を確認できることと、非認可者へ対象を開示しないことを区別する。

Role形式検査は既存permission/validationの`isAccessRole`を共用し、authorization内の完全重複だけを削除する。認証結果と交換結果の古い未接続コメントも現在のWorkbench／MCP／Host接続へ追従する。保存Schema、現在認可、鍵発行・提示・失効・交換、Lockと回復条件は変更しない。

## Source構造の再編 — 2026-10-19

当時の配置と公開面は[変更履歴](../../../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に記録する。現行の公開項目と所有元は[現行公開境界](#public-surface-closure)を参照する。

### 公開と内部利用の区別

通常保存と本人・管理読取りは公開入口に置き、完全な保存状態、Parser、材料の処置とLockはパッケージ内部で扱う。Serverは外部本人確認とGitホストの実効権限の観測を所有し、アクセス管理の内部状態や保存処置を引き取らない。

公開する通常管理5操作と本人／管理読取りは、公開入口で既存の非秘密投影を一回だけ適用し、利用側へ型付き結果を直接返す。役割別内容権限とリポジトリ公開範囲の更新は公開しない。`projectManagementOperationResult`等は内部の共用変換として維持するがRootから公開しない。Workbench／MCPは再投影しない。公開status・reason・対象別field・主失敗・出版／清掃結果は従来のSurface結果と同じにし、内部の自由理由やBindingを追加しない。内部保存結果を検証する試験だけが同じFileの`save*`／`read*State`等を直接利用する。

| Root公開API | 返すもの／用途 |
|---|---|
| `registerUser`、`updateUserName`、`updateUserRole` | 非秘密の`ManagementOperationOutcome`。拒否と保存後不明を分離 |
| `registerRepository`、`unregisterRepository` | 同じ公開管理結果。登録は本人の内容アクセスを保証しない |
| `checkSharedRepositoryRegistration` | 外部照会前のServer内部向け事前判定。非秘密の可否・改訂競合のみを返し、許可でも保存時の再認可と改訂照合を省略しない。同改訂の準備時に限り既存の短命材料を確認・清掃する |
| `readCurrentAccess`、`readManagementState` | `CurrentAccessOutcome`／`ManagementReadOutcome`。種類外情報・内部Bindingを除外 |
| `evaluateManagementPermission` | 固定Role分担と操作別の管理可否 |
| `readSharedAccessCandidates`、`resolveSharedAccessDirectories`、`resolveSharedAccessCollection` | 本人と登録の照合、Gitホストで確認済みの対象のディレクトリと集合。外部DTOではない。結果は[読取り結果の三形](02_Management_State_and_API.md#repository-read-result)にそろえる |
| `onAccessStatePublication` | 同じProcess・同じ保存ルートで管理状態の置換を試みたあと、現在認可を再照合する合図を同期の購読者へ渡す。保存成功・認可・取消完了を示さず、保存内容や資格を搬送しない |
| `observeSharedExecutionBinding` | 開始済み実行の元の本人紐付けと登録を照合する。新しい要求の受付や本文の公開には使わない |
| `initializeAdministratorFromHost`、`readHostInitializationState`、`resolveHostRootInput`、`readExistingHostRoot` | 外部本人確認による管理者設定と通常の保存先検証を分離する |
| `observeSharedGitHubExecutionTarget` | 受付済みの試行が固定した元のGitHub連携とリポジトリ登録を、現在の管理状態で観測する。新しい要求の受付や本文の公開には使わない |
| `updateGitHubAccountLink` | OAuthで確認済みのGitHubアカウントIDと連携IDを保存・解除する。トークンは受け取らない |

購読表は、呼び出し側から渡された同じ保存ルートのオブジェクトを鍵にする。弱参照を使い、購読表が呼び出し側のルートの寿命を延ばさないようにする。パス名が同じ別のオブジェクトとは購読を共有しない。

これは未ReleaseのPackage内部APIの破壊的整理を含むため、旧内部SymbolのRoot importを利用側・試験で同時に変更する。通信／保存Schemaの移行とは区別し、互換aliasを新設しない。Source移管の回帰結果と初回実Host／人間UATの未完了は別に追跡する。

### 保存境界と移管時の反証

`storage/lock.ts`は既存の`locked`と固定Lock名を所有し、取得・同じ回復参照による回収・解放結果をDomainの既存排他部品へ接続する。`storage/store.ts`は現在値読取り、pending照合、出版・読戻し・清掃を所有し、必要な排他を`lock.ts`から直接利用する。各操作も`lock.ts`を直接利用し、その一回のLock内で現在認証・期待改訂・対象検査を行う。`lock.ts`は保存本体に依存せず、内部の結果型だけを共有する。公開readの後に別Lockでupdateする構造へ分解せず、新Store・Lock・取引Frameworkを作らない。Bindingは純粋なHash導出に留め、`store → parse → binding`から業務操作へ戻る依存を作らない。Package Rootの公開API、保存形式、Lock名と取得・回復・解放条件は変更しない。

検証では、非認可入力、現在のロール・紐付けに従う拒否、改訂競合、短命材料と現在値の不一致、保存後の読戻し・清掃・ロック解放が不明な場合、登録と内容認可の分離を確認する。

この節の旧パス・旧範囲を含む配置は当時の設計履歴である。現行の公開境界と[保存形式](02_Management_State_and_API.md#現行の保存形式)を優先する。過去の検証記録は変更しない。

共有のWorkspace操作は、所属リポジトリに対する本人の現在のGitホスト権限と、要求された操作の読み取り／書き込み区分に従う。Workspace IDや管理ロールだけで内容を許可しない。実行先と世代の確認は[Workspaceの所有境界](../coordinator/05_Workspace.md#2-方式識別所有境界)に従う。

成果物種別: Architecture詳細設計
詳細設計領域: access-management
状態: Candidate（Source再編・利用側回帰・限定独立レビュー完了。実Host ST／人間UAT・正式191項目の全体評価は未完了）
維持責任者: Qual-Lab

管理API・内部状態・物理保存方式の比較・移行・出版後故障の具体化候補は[管理APIと現在状態の保存設計](02_Management_State_and_API.md)が所有する。本文は責務と意味・処理境界を所有し、具体化候補から実装Readyや保存保証の成立を推定しない。

内容操作は[MCP詳細の現在認可構成](../mcp-server/01_Architecture.md#現在認可による内容操作の新owner接続--2026-10-12)とWorkbenchの専門API直接接続へ実装済み。AMは要求時の現在許可集合と実Root／manifestを返し、内容CRUDと同ProjectのRelation判定はDomainが担当する。旧共有バックエンドとREST経路は撤去済みだが、実Host ST／人間UATと最終Gateを未確認のままAM全体完成としない。本文の候補時点の未実装・未成立表示は接続前の履歴であり、現在の接続状態は本冒頭と現在の検証結果を優先する。

## 基本設計との関係

| 正式入力 | 担当する断面 | Relation状態 |
|---|---|---|
| [ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md) | 利用者・ロール・外部紐付け・登録状態、現在の管理認可、初回設定と再紐付け | Partial |
| [SCR-000008](../../../04_UI/Details/Areas/configuration-trust/SCR-000008/screen.md)／`PRT-000008.spec-000012` | 現在の管理対象と許可された操作の表示、初回設定・復旧と通常操作の区別 | Partial |
| [BHV-000012](../../../05_SPEC/Details/BHV-000012/behavior.md) | 要求ごとの現在認可、管理状態の変更、書込み前の拒否、結果不明と現在状態の区別 | Partial |

UIは見え方と操作、SPECは成立条件、本文は実装の所有者・情報・順序と失敗境界を所有する。各関係はPartialである。現行の保存や公開入口の局所確認を、全体回帰、実アカウント・実Hostでの確認、人間受入の成立とみなさない。意味を変更する場合は上流へ戻す。

## 1. Componentと責務

### Host保存先の通常読取りと初回準備

以下の通常Launcher接続は候補実装済みである。共用API・MCP／Workbench公開Process・HTTPの局所試験は実施済みだが、実Hostからの初回縦断と人間UAT、最終Gateは未完了である。

アクセス管理は、OSユーザーの標準領域に固定された [共有Serverの保存配置](../workbench-server/01_Architecture.md) を初期設定、管理者復旧、通常Launcherに共通して解決する。通常Launcherは`readExistingHostRoot`で既存Directoryと親chainの非Link・realpath・実体Identityを検証するだけで、mkdirや初期化を行わない。不在または観測不能なら起動を拒否し、未初期化の正常状態とは区別する。

`prepareHostInitializationRoot`による不足Directoryの作成は明示的なHost初回設定だけが使用する。Rootの検証成功は保存内容の正規性、初回設定完了、通常認証または認可の成立ではない。各利用側は既存保存Ownerから現在の管理状態を読み、破損・旧形式・未解決出版等を成功へ読み替えない。非秘密の管理状態をリポジトリに保存しない。

| 責務 | アクセス管理が所有すること | 利用側が所有すること |
|---|---|---|
| 利用者・ロール・外部紐付け | 安定ID、表示名、一つの管理ロール、確認済み外部主体の紐付けと招待 | Serverの本人確認・ブラウザーセッション・MCP OAuth |
| 管理認可と登録 | 現在の管理ロールによる操作別の可否、リポジトリの登録と結び付け | Workbenchの操作表示・通信、Serverの配置とGitホストの検証 |
| 内容要求の対象解決 | 確認された本人、登録、対象の結び付きと現在性の照合 | Gitホストの本人権限の照会、内容の操作・横断表示、Taskの許可と進行 |
| 保存 | 期待改訂と状態の照合、更新の確定、観測不能の区別 | Serverの待受と長期起動ロック、実行の取消と回復 |

## 2. データ関係と保存保証

保存する情報、改訂と書込み・読戻し・解放の契約は[管理APIと現在状態の保存設計](02_Management_State_and_API.md)を正本とする。表示名や対象IDだけで権限を付与しない。データベース相当の新しい状態庫や保存ロックは追加しない。

## 3. 要求毎の認証・認可

Serverが確認した主体を受け取り、現在の本人紐付けとロール、登録状態を照合する。管理の分担から内容の許可を生成せず、登録対象とGitホスト上の本人の読み取り／書き込み権限をServerと照合する。明示した対象に必要な許可がない場合や観測不能では、内容を公開せず新しい変更を始めない。

<a id="4-通常管理と独立失効"></a>

## 4. 通常管理

現行の管理書込みはWorkbenchの管理セッションに限る。developerは管理不可。managerはdeveloper／managerの登録・表示名変更・ロール変更とリポジトリの登録／解除ができるが、administratorの表示名とロールを変更できない。administratorの登録・変更はadministratorに限る。各操作で現在の権限と対象を確認し、基準改訂は保存側が取得する。登録は内容を公開せず、解除はリポジトリ本体や作業内容を削除しない。認可要求の7種別は[管理の計数単位](02_Management_State_and_API.md#管理の計数単位)を参照する。

<a id="5-鍵交換のsequencestate"></a>

## 5. 管理者の初回設定と復旧

Serverの信頼端末CLIが確認済み外部主体を渡し、アクセス管理が初回保存または既存管理者の再紐付けを確定する。既存保存を初回設定で上書きしない。旧方式の鍵交換、限定接続と証跡は[切替前の変更履歴](../../../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に分離する。

## 6. Failure・再入場

非許可、観測不能、改訂競合は書込み前に止める。保存後に確認できなくなった場合は、既知の確定と不明な応答・清掃結果を区別し、暗黙の再保存を行わない。現在の管理状態は再照会できるが、それだけで元の要求の完了や実行取消・資源の回収を証明しない。

## 7. 配置・秘密・観測境界

共有ServerだけがOSユーザーの固定保存先を使い、単体は検証済み起動リポジトリを対象とする。通信のTLS／Origin、セッション、切断と終了はServerが所有する。秘密、内部保存パス、許可のない対象の存在は画面・MCP応答・ログや証跡に含めない。

## Qualityへの引渡し

以下は現行契約の検証意図であり、実行結果や合格ではない。試験段階と外部境界の対応は品質保証の正本で評価する。

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `access-management.current-authorization` | Authority／State | 現在の管理・内容認可 | 現在の管理ロールと対象に対するGitホスト実効権限を区別 | 不許可の管理操作、管理ロールからの内容権限付与 | UT／IT／ST | Direct Boundary | 現在の対象と判定を照合 | 許可外変更なし | 現行固定候補の実境界 |
| `access-management.visibility` | Security／Visibility | 本人、管理、リポジトリ内容の公開 | 許可された対象・情報だけを公開 | 非許可・観測不能時の対象の存在や秘密の開示 | IT／ST／UAT | User Acceptance | 公開結果、画面の識別 | 許可外情報なし | 現行の実画面での受入 |
| `access-management.host-initialization` | State／Lifecycle | 初回設定・管理者の再紐付け | 確認済みの主体と確定保存がそろった場合だけ完了 | 既存値の上書き、観測不能からの初期化、未確認の完了扱い | IT／ST／UAT | User Acceptance | 保存前後、対象ユーザーと紐付け | 初回は一人だけ確定、復旧は同じ利用者IDを維持 | 実アカウントと人間受入 |
| `access-management.persistence-outcome` | Failure／Recovery | 期待改訂、短期排他、書込みと応答 | 古い改訂を拒否し、保存後の公開不明と未保存を区別 | 古い改訂での書込み、応答喪失からの暗黙再実行 | IT | Direct Boundary | 期待改訂と実保存、公開結果 | 対象外変更と暗黙再送なし | 固定候補の故障時確認 |

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 責務の分担 | [§1](#1-componentと責務) |
| Interface Model | Required | 公開される入力と結果 | [§3](#3-要求毎の認証認可) |
| Data Flow | Required | 管理データの流れ | [§2](#2-データ関係と保存保証) |
| State Model | Required | 保存と現在値の区別 | [管理状態とAPI](02_Management_State_and_API.md#現行の保存形式) |
| Sequence | Required | 初回設定と再紐付けの順序 | [§5](#5-管理者の初回設定と復旧) |
| Failure／Recovery | Required | 競合・確定後不明と再入場 | [§6](#6-failure再入場) |
| Deployment | Required | 共有・単体の配置 | [§7](#7-配置秘密観測境界) |
| Observability | Required | 処置と観測の切り分け | [§7](#7-配置秘密観測境界) |
| Security Boundary | Required | 秘密と許可外情報の非開示 | [§7](#7-配置秘密観測境界) |
| Implementation Structure | Required | 局所責務と依存方向 | [構造](#implementation-structure) |

## Engineering Concern評価

- `PASS`: 詳細設計上、必要条件を定義した。
- `N/A`: Architecture上、そのConcern自体が存在しない。
- `OPEN`: 未解決の設計事項または未評価の境界がある。
- `FAIL`: 必須設計と矛盾する。

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | OPEN | 短期排他と期待改訂を維持。最終回帰で競合と解放を確認する | [保存設計](02_Management_State_and_API.md#現行の保存形式) |
| Timing | OPEN | 要求ごとに現在値を照合。実アカウントの有効期限・失効を確認する | [§3](#3-要求毎の認証認可) |
| Resource Lifecycle | OPEN | 保存材料とServerの待受・ロックの終了は個別に確認する | [§7](#7-配置秘密観測境界) |
| External Boundary | OPEN | 実アカウント、公開接続、Host対話は限定の合成試験で代替しない | [§7](#7-配置秘密観測境界) |
| State／Consistency | OPEN | 現在状態と未確定材料を分け、観測不能は空集合としない | [保存設計](02_Management_State_and_API.md#現行の保存形式) |
| Failure／Recovery | OPEN | 管理状態の確定、応答、回復完了を分ける | [§6](#6-failure再入場) |
| Observability | OPEN | 非秘密の対象と結果の相関だけを公開し、証拠採取は品質計画に接続する | [§7](#7-配置秘密観測境界) |
| Security／Trust | OPEN | 管理と内容の許可を分け、固定候補で境界を再確認する | [§3](#3-要求毎の認証認可) |

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | 管理と内容は判定根拠が異なる | 現在ロール／Gitホスト実効権限 | 管理から内容を付与しない | 権限の過大付与 | `access-management.current-authorization` |
| Common Contract | Required | 複数の通信入口で現在の管理認可を使う | AM公開操作 | UIは分担を複製しない | 一覧と実行の不一致 | `access-management.current-authorization` |
| Creation／Selection | Required | 初回は既存値がないときだけ選ぶ | Host CLIとAM初期化 | 既存値の上書き禁止 | 二重作成 | `access-management.host-initialization` |
| State-dependent Behavior | Required | 保存前・確定・不明で処置が異なる | 短期排他と改訂 | 不明の成功化禁止 | 重複保存 | `access-management.persistence-outcome` |
| Composition／Recursion | Required | 認可済み対象だけを投影する | AMと機能所有者の接続 | 非許可対象の非開示 | 許可外の混入 | `access-management.visibility` |
| Lifecycle Ownership | Required | 起動と短期保存の寿命が異なる | Server起動ロックとAM保存ロック | 同じ責務へ混ぜない | 解放・終了不明 | `access-management.persistence-outcome` |
| External Boundary | Required | 通信・OS・保存の所在が異なる | ServerとAMの境界 | 秘密と内部パスを公開しない | 非開示違反 | `access-management.visibility` |

## 現行実装との照合

現行の入口と責務は[公開境界](#public-surface-closure)に記載する。限定の実装接続と、全体回帰・実アカウント・人間受入を区別する。過去の保存・鍵方式の比較と証跡は[変更履歴](../../../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)に置き、今の合格根拠にしない。

| 現行対応表 | 担当Source Definition | 担当Detail | 状態 | 戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000013 | SCR-000008／PRT-000008／BHV-000012 | Partial | 意味変更はUI-000008／SPEC-000012へ、配置変更はARCH-000013へ戻す |

担当Interaction Relation: `PRT-000008.spec-000012`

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
