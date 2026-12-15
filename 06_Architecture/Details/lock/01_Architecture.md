# 共通Lockの技術設計

成果物種別: Architecture詳細設計
詳細設計領域: lock
状態: Candidate（協調する単一Hostの契約。全体QA・実運用切替の成立とは分ける）
Owner: Qual-Lab
Last Updated: 2026-12-15

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | 実行資源を使うOwnerが指定したScopeの技術排他。Task判断・取消・業務状態は所有しない | Covered |
| [ARCH-000006](../../Definitions/ARCH-000006/architecture_definition.md) | Topic／Meetingの改訂確認から保存・削除までの排他機構。Lifecycleと採否はDomainに残す | Covered |
| [ARCH-000008](../../Definitions/ARCH-000008/architecture_definition.md) | 取得拒否、初期化残存、descriptor終了不明、解放不明の区別 | Covered |
| [ARCH-000011](../../Definitions/ARCH-000011/architecture_definition.md) | Owner確定済みDirectory内のLock Fileの短命保持とCrash残存 | Covered |
| [ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md) | AMの保存区間の排他機構。認証・認可は発行しない | Covered |
| [ARCH-000018](../../Definitions/ARCH-000018/architecture_definition.md) | EI履歴の並行出版を直列化する排他機構。Event保存と再送判断はEIに残す | Covered |

Coveredは上記の局所責務の設計接続を表す。各ARCH全体の完成や試験合格を表さない。Repositoryの発見・Binding、Artifact Trust、送信・候補採用の責務は本領域へ移さない。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | Lock PrimitiveとScopeを決めるOwnerを分ける | [責務](#責務と公開契約) |
| Interface Model | Required | 取得結果と保持handleの終了契約を区別する | [公開契約](#責務と公開契約) |
| Data Flow | Required | 指定対象から元取得参照、保持と解放結果へ相関を保つ | [状態と順序](#状態と順序) |
| State Model | Required | 未取得、取得済み、残存、終了不明を分ける | [状態と順序](#状態と順序) |
| Sequence | Required | wx、初期化、close、照合、削除、事後観測の順を固定する | [状態と順序](#状態と順序) |
| Failure／Recovery | Required | Crash・初期化・close・実体差を成功へ補完しない | [失敗と回復](#失敗と回復) |
| Deployment | Required | 単一Host・ローカルFilesystem・全Consumer同時切替を限定する | [運用制約](#信頼境界と運用制約) |
| Observability | Required | 原因、元参照、descriptor終了とFile残存を別々に返す | [状態と順序](#状態と順序) |
| Security Boundary | Required | 協調前提と非協調置換の保証対象外を明示する | [信頼境界](#信頼境界と運用制約) |
| Implementation Structure | Required | 共通取得・所有照合・解放と各Ownerの保存を分ける | [実装構造](#implementation-structure) |

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 同一Pathのwx競合は一方だけ取得し、正規Callerは保持中に置換しない | [運用制約](#信頼境界と運用制約) |
| Timing | PASS | PID・経過時間を自動奪取に使わない。外部待機を含む保持区間はOwnerが決める | [保護対象](#接続する保護対象) |
| Resource Lifecycle | PASS | descriptorと元Fileの終了を分け、close不明時は削除しない | [失敗と回復](#失敗と回復) |
| External Boundary | PASS | Filesystem要求の発行と不存在確認を区別する | [状態と順序](#状態と順序) |
| State／Consistency | PASS | Lock保持と業務CAS・保存確定を相互代替しない | [責務](#責務と公開契約) |
| Failure／Recovery | PASS | 不明時は保全し、Primitive自身は回復しない。一般処置は停止下。試行の長期ロックは対象を照合できる場合に限り実行モデルが引き継ぐ | [失敗と回復](#失敗と回復) |
| Observability | PASS | 元世代参照とcleanupConfirmed／descriptorClosedを保持する | [状態と順序](#状態と順序) |
| Security／Trust | PASS | 任意Path清掃・自動回復・認可の発行を提供しない | [信頼境界](#信頼境界と運用制約) |

- `PASS`: 詳細設計上の処置が記載された状態。実装・実境界・全体QAのPassではない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。
- `OPEN`: 未解決の設計事項がある状態。
- `FAIL`: 必須設計と矛盾する状態。

## 責務と公開契約

`acquireLock({ directory, name, identity })`は、Ownerが確定した既存Directory内の固定Fileをwx作成する。`directory`は正規の絶対Pathとし、実体の正規Pathと大文字小文字まで一致しなければ拒否する。Windowsでも大文字小文字を区別したまま照合する（安全側）。表記の正規化は呼出し側の責務である。Directory探索・作成、PID生存判断、残存削除、Recovery実施判断は行わない。公開型は`LockRequest`、`LockReference`、`Lock`、`LockResult`。参照は非Authorityで、取得前のOwner／Generationと取得後のFile／親Directoryの実Identityを結ぶ。

`observeLockGeneration`は同じ固定名とIdentityに対し、記録された世代、観測時点の不存在、観測不能を区別する読取り専用の操作である。記録を取得・更新・削除せず、世代の観測を所有権や解放完了の証明に使わない。

取得結果は非取得と初期化失敗を区別する。新規File作成後に書込み・同期・closeが失敗した場合、同じ取得参照、File残存、descriptor終了確認を返す。Fileが空でも自動回復しない。CurrentStateと共有Homeの利用側は取得結果をnullへ畳まず、既存の失敗結果・手動回復表示へ投影する。公開結果には生PathやRecordを追加せず、CurrentStateは既知の場合だけ取得世代へ結合した非Authority参照を返す。marker処置でも取得の元理由を保持する。

取得失敗では業務処理を開始せず、同じScopeは残存Fileによって再取得を拒否する。descriptor終了不明を正常解放へ変えず、自動再試行やFile削除をしない。これだけを理由にWorkbench／MCP全体を終了する新機構は設けない。Coordinatorの既存停止方針は各Ownerの責務として保持する。明示回復では、失敗した取得元を含む全関係Processを停止する。

`lock.assertLive()`と一回限りの`lock.release()`は、Lock Identity・Owner・GenerationのRecord、保持descriptor、PathのFile実体と親Directoryを照合する。不一致・不明なら削除しない。close失敗も削除せず、正常解放後の正当な次世代を再削除しない。

Recordは版を持たない形式名`crdd-lock`、Identity、Owner、Generationの一行JSONである。旧形式（`crdd-lock/v1`）のFileは他の未知の形式と同じく観測不能として扱い、変換・削除・奪取をせず、残存Fileとして同じ名前の再取得を拒否する。

未完了の操作を終える場合は次のとおりとする。`release()`は従来どおり元取得の実体・世代を照合してFileを削除する。`release(true)`は同じ取得を一回終端化し、descriptorを閉じたうえでLock Fileを保全する。元実体不一致・close失敗はfalse、再解放はfalse、終了後の`assertLive()`もfalseとする。保全の成功はFile不存在や対象操作のcleanup成功ではない。残存Fileによる再取得拒否と、全利用Process停止下での明示回復は従来どおり維持する。正規Callerは保持中のFileを置換・清掃せず、非協調Processとの最終照合後の置換競合は保証対象外である。

排他作成には読書き可能な`wx+`を使う。保持中は親Directoryの通常型と実体IDを一回の観測で照合し、Pathとdescriptorが同じFileを指すことを確認してから、取得済みdescriptorで先頭からRecordを照合する。PathのFile確認後に非協調ProcessがPathを差し替える競合は保証対象外である。解放時はdescriptorを閉じた後にPathからRecordまで改めて照合し、保持中の結果で代用しない。

## 接続する保護対象

| 保護対象 | 所在・IdentityのOwner | wxの所在 |
|---|---|---|
| AM状態 | Access Management | 検証済みStoreの固定Lock。現行値の確認から保存・読戻しと終了処置まで |
| 分割保存の初回準備・初回準備の明示回復 | 実行モデル | Repository内`.crdd/lock/execution-model.state.lock`。Directの初期配置・待ち行列・保存領域を確定する短期区間。通常の読取り・更新・技術回復は対象別の排他を使う |
| Provider Home | Executorが所有する共有Homeの所在・安定Home Binding | 既存ProviderHomes親Directoryの`executor.provider-home.<binding>.lock`。Repository横断で共通。Home使用前から技術終了条件の確認まで、不明なら解放成功にしない。親はWindowsでは`LOCALAPPDATA`、Linux（未検証）では`XDG_STATE_HOME`または`$HOME/.local/state`の配下。Windowsの名前・Bindingは変えない |
| Host操作の作成・回復 | Coordinator | Repository内`.crdd/lock/coordinator.host-operation.<operationId>.lock`。同じ操作の作成と回復で同じ名前を使い、子Root清掃後まで保持 |
| EI履歴Writer | Execution Intelligence | 既存履歴Directoryの`execution-intelligence.history.lock`。日ごとFileの読取り・記録の照合から、当日Fileへの追記・保持日数を過ぎた日Fileの削除まで保持。取得できなければ待たずに記録しない |
| 操作の履歴Writer | 実行モデル | Repository内`.crdd/lock/execution-model.history.lock`。当日Fileへの一行追記と保持日数を過ぎた日Fileの削除の間だけ保持。競合は短い間隔で取り直し、待つ間ずっと同じ取得が残る場合は競合（`history_contended`）と区別して`history_lock_retained`で記録しない。残存は自動で解除せず、全利用者停止下の明示回復の対象とする |
| Topic／Meeting | Document Model | `.crdd/lock/document-model.<topic|meeting>.<id>.lock`。改訂確認から保存／削除・読戻しまで保持 |

AI履歴、Topic／Meeting、Host操作、Provider Homeも同じ`acquireLock`を利用する。別のFile排他方式・PID判定だけの自動奪取を持たない。各OwnerにはScope、保持区間、保存・世代・一次失敗と終了不明の合成を残す。固定名は既存の有効ID域を維持するため大文字・先頭dot・途中の連続dotを許す。単一ASCII basenameの255文字上限、`.lock`終端、先頭の二連dot・区切り文字拒否と固定親境界を維持する。

旧署名Temporary Operationの`.operations`排他・業務文書・staging公開と再入場APIは、a04ecb703で本番Callerが撤去された後の未接続機能として退役する。以前のwx移管・専用検証はその当時の成立記録であり、現在の共通Lock Consumer一覧へ含めない。既存の未知・由来不明残存物は今回操作せず、共通Lockによる新たな自動回復・移行を追加しない。

旧Pipe／Worker／Supervisor取得API、子起動・ready往復・喪失Promiseは撤去する。代わりの監視Promiseや自動回復は作らない。Hostの通常取消とDI Completionは維持し、Effect前・待機後に上位が保持を確認する。待機中の能動的喪失通知は提供しない。File保持が不明ならHost破壊的清掃へ進まず、回復記録を保全する。

## Source構成

| Source | 責務 |
|---|---|
| `src/index.ts` | `acquireLock`・`observeLockGeneration`・`releaseRetainedLockGeneration`の3関数と4型の公開 |
| `src/types.ts` | 入力、取得参照、保持handle、取得結果 |
| `src/operations.ts` | wx取得、元世代の保持確認、一回解放 |

## Lockの名前と所在

Repository内は`.crdd/lock/<責務パッケージ名>.<保護対象>.lock`へ配置する。対象が複数なら安定識別子を保護対象名の一部に含める。同じ資源の全Consumerは責務Ownerが定めた同一名を使い、取得Owner・Generationは本文で区別する。

| 責務Owner・保護対象 | 名前・所在 |
|---|---|
| 実行モデルの初回準備 | `.crdd/lock/execution-model.state.lock`（識別値 `current-state:<binding>` は維持） |
| 実行モデルの操作の履歴 | `.crdd/lock/execution-model.history.lock`（識別値 `history:<binding>`） |
| 構成モデルのAI選定 | `.crdd/lock/configuration-model.ai-selection.lock` |
| 文書モデルのTopic／Meeting | `.crdd/lock/document-model.<topic|meeting>.<id>.lock` |
| EI履歴・AM状態 | Repository非依存の明示Store内で`execution-intelligence.history.lock`・`access-management.state.lock` |
| 共有Home | 現在の共有Home親内で`executor.provider-home.<binding>.lock`。Coordinatorも同名を使用 |
| Host操作の作成・回復 | `.crdd/lock/coordinator.host-operation.<operationId>.lock` |
| 実行モデルの対象別の排他 | `.crdd/lock/execution-model.<種別>.<対象IDの小文字のSHA-256>.lock`。種別は `objective`・`task`・`work-topology`・`queue`・`dispatch`・`workspace-admission`・`workspace-registration`・`technical-retention`・`technical-lock`・`host-record`・`docker-admission`・`docker-home`。大文字小文字だけが異なるIDにも同じ物理Fileを割り当てる |
| 元の技術札の解放 | 上記の `technical-lock` 種別。試行とTaskの組。通常解放と同じ札を引き継ぐ回収側の照合・解放に限る |
| Desktop | 現在の共有設定基点で`docker-isolation.desktop.lock` |

共通Lockは親ディレクトリを探索・作成せず、各Ownerが検証した既存の親を受け取る。明示StoreやRepository横断資源のRootをRepositoryから推測しない。旧名と新名の並走は相互排他しないため、保護対象ごとに全利用者を停止して一括切替する。

AppDataの旧`RuntimeState`共有排他は撤去した。通常のタスク回復はHost操作とProvider Homeの排他を使用する。Docker Desktop操作同士はDIのDesktopロックで排他するが、別リポジトリ・別Homeの実行や資源回復はこれで止まらない。[再起動前の運用条件](../../../19_Workflows/01_Coordinator_Runtime.md#docker-restart-system-preconditions)に従う。旧フォルダや残存ロックの探索・自動清掃は行わない。

切替前には、移行元の各Ownerが使用したexact所在・Identityで旧名Lockと未解決義務を照合する。旧Ownerの手順による処置が完了した保護対象だけ、新名を有効化する。不明・未解決の残存があれば切替を停止する。代表的な旧所在はEMの`.crdd/current-state.<hash>.lock`、構成モデルの`.crdd/config/ai-selection.lock`、Coordinatorの`.crdd/tmp/orchestrator-leases/<identity>.lock`である。新コードがこれら旧所在のLock本体を自動検出して拒否する保証はなく、旧Crash残存に対するFail Closedを新名の取得だけから推定しない。

過去残存物の移動・削除、自動移行、旧新の二重取得は追加しない。保存途中の`domain-model/state.lock` markerは別の保存簡素化で撤去した。この旧保存markerの残存は未知Fileとして保全停止し、共通Lockへ変換しない。Source接続・試験成功・Commit／Pushは、実利用者の停止・旧残存の処置・切替完了を意味しない。

## 状態と順序

| 段階 | 処理と観測 | 次段階／終了条件 |
|---|---|---|
| 未取得 | 入力・既存Directory・canonical Pathを検査し、Ownerと取得Generationを用意 | 拒否では業務処理へ渡さない。Directoryを新設しない |
| 取得要求 | 固定Pathをwx作成しdescriptorとFile Identityを取得 | EEXISTは非取得。新規作成後の失敗は同じ参照へ残存を結ぶ |
| 初期化 | 非秘密Recordを書込み、fsync、元実体と親を再照合 | 完全に成立した場合だけacquiredを返す |
| 保持 | descriptorを所有しassertLiveでRecord・File・親の一致を観測 | 生存監視は行わない。保持不明を業務続行の根拠にしない |
| 解放 | 一回だけ元実体を確認しclose、再照合、元Path削除、事後観測 | 元File不存在、または異なる正当な次世代を確認した場合だけtrue。次世代は削除しない |
| 失敗・Crash | 初期化残存、close不明、差替え、解放不明を保全 | 通常再取得は拒否。停止下明示回復は別の操作でありreleaseの再送ではない |

取得結果の参照は対象照合用の非Authorityである。Path・PID・Generation単独から削除許可や業務上の実行許可を生成しない。releaseのbooleanはLockだけの終了結果であり、Task・保存・Docker回収成功ではない。

## 失敗と回復

| 失敗地点 | 結果・保持 | 禁止する補完 |
|---|---|---|
| 入力不正・作成前観測不能 | 非取得の固定理由。確認できない参照を推測しない | 不明を不存在として新規作成しない |
| EEXIST | lock_existsで停止。既存bytesは保全 | 自動待機・時刻/PIDによるstale判定・奪取なし |
| wx後の書込み／sync／初期照合失敗 | lock_initialization_failed、同じ取得参照、残存とdescriptor終了の個別結果 | 空Fileを安全な不存在へ読み替えない |
| close失敗 | 元Fileは削除せずfalse／descriptor終了不明を保持 | 未知descriptorを再closeしない |
| 元File・Record・親の不一致 | 保持を肯定せず、解放時もPathを削除しない | 同名の別世代を自己資源として扱わない |
| 削除失敗・事後観測不能 | release=false。Ownerが業務結果と別に回復必要を保持 | 削除要求の成功を不存在確認へ読み替えない |
| Crash残存 | 再取得はEEXIST。一般処置は全利用者停止下。試行の長期ロックの例外は下記の分割保存を参照 | Owner PID不在だけで回復許可を生成しない |

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | N/A | OS別・VCS別の差替えは提供しない | 固定wx実装 | 単一Host・ローカルFilesystem限定 | 新環境採用時は保証から再評価 | N/A |
| Common Contract | Required | 複数Ownerが同じ排他を利用する | LockRequest／LockResult／Lock | 保存SchemaとScopeは各Owner | 取得結果の搬送を全Consumerで確認 | `lock.cooperative-file-lifecycle` |
| Creation／Selection | N/A | Directory・Scope選択を上位へ残す | Owner確定値を受け取る | 自動探索・Registryなし | 新ScopeはOwnerで保持区間を評価 | N/A |
| State-dependent Behavior | Required | 取得・保持・解放を区別する | 短命handle内の状態 | 一回解放、終了後の旧世代操作拒否 | 原因・残存の相関を保持 | `lock.cooperative-file-lifecycle` |
| Composition／Recursion | N/A | 複数Lockの合成・順序管理を提供しない | 一対象ごとの取得 | 複合保存やTask調停を所有しない | 複数Scopeの順序はOwnerが確認 | N/A |
| Lifecycle Ownership | Required | Fileとdescriptorを所有する | 元参照・保持descriptor・終了確認 | 不明なら保全。一般の回復は停止下。試行の長期ロックの限定引継ぎは保存設計に従う | 短期ロックや取得を照合できない残存は運用停止を要する | `lock.cooperative-file-lifecycle` |
| External Boundary | Required | Filesystemとの実境界がある | wx・実体照合・close・削除観測 | 非協調置換を保証しない | 境界変更は実Process回帰が必要 | `lock.cooperative-file-lifecycle` |

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `lock.cooperative-file-lifecycle` | Interface／Sequence／Resource | 一対象の協調wx取得・保持・解放 | 一Ownerだけが取得し元世代を一回解放 | 二重取得、別世代削除、初期化・close不明の成功補完、自動奪取 | IT | Direct Boundary | 実Process競合・終了、File/親Identity、元bytes、descriptorと解放結果 | 通常は元File不存在、異常は同じ参照と残存を保持。自己生成fixtureのみ回収 | 実運用の全利用者停止下切替、非協調Process、共有Filesystemは成立未評価／対象外 |

既存QA-000006のERB-IT-003へ接続する。Scope・CAS・業務結果の組合せは各Ownerの既存検証項目に残し、このPrimitiveの成功から全8保護対象の業務完成を推定しない。実AI・Docker・既存Home・過去保持物は試験対象に含めない。

## 現行実装との照合

Source接続と過去の検証結果は[変更トレース](../../../99_Roadmap/Changes/CHG-000082/lock-boundary-design.md#16-整理後候補の全体回帰--2026-11-07)で照合する。共通Lock14件と利用側回帰は確認済みだが、実運用の一括切替・全体QA・Release判断を代替しない。設計のCoveredやConcern PASSを実装試験の評価へ転記しない。

## 信頼境界と運用制約

全Consumer・Recovery・清掃Toolが共通の協調プロトコルを守り、保持中に置換・奪取しないことが前提である。wxは作成の排他性を提供するが、最終所有確認とPath指定削除は原子的な条件付き操作ではない。非協調Processによる最終照合後の置換は保証しない。共通Lock自体のRecovery APIは提供せず、一般の明示処置は全関係Processを停止し再起動も防止した状態に限定する。

単一Host・ローカルFilesystemの保証であり、ネットワーク共有・複数Hostへ拡張しない。Crash後の通常再取得は残存Fileで拒否する。Server所有の試行で元の取得を照合できる長期ロックだけは、[分割保存の中断回収](../execution-model/03_Repository_Storage.md)の手順により引き継ぐ。短期ロック、`shared-server.lock`、旧記録や観測不能はこの例外に含めない。PIDや時刻を削除許可へ昇格しない。保存CAS、Home排他の取得区間、Effect前記録とDIの終了確認は各Ownerに残す。

旧方式と新方式の間では相互排他が成立しないため、実利用での切替は全利用者停止下で一括実施する。この変更作業で既存Process・過去保持物の停止、回収、移行、有効化を実施したとは扱わない。手順は[Runtime Workflow](../../../19_Workflows/01_Coordinator_Runtime.md#wx-lock-stopped-recovery)、基準Capabilityと検証履歴は[変更トレース](../../../99_Roadmap/Changes/CHG-000082/lock-boundary-design.md)が所有する。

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
