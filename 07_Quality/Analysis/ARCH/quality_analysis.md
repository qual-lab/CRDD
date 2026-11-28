# Architecture工程のQuality分析

## Workspace保存値のUT導出 — 2026-11-06

ARCH-000009／`arch-000009.qa-000007`のRepository／Workspace識別と、候補の業務要求・保存DTOをDomainが所有する境界から、QA-000007／RFD-UT-030を導出する。同Workspaceへの保存相関、要求の閉形式、Commit形式・選択Path・表示名・関連CHGの受理条件は、Git実体を作らずに反証すべき条件。実GitのIT-029、公開export集合、Domain共通Outcomeや管理状態Schemaとは入力・Oracleが異なるため統合しない。承認済み追加UT一件として既存二Caseへ接続し、局所結果と正式評価を分離する。保存・Git・採否・回収の実境界は既存IT／STへ維持する。

## Core独立契約からの追加導出 — 2026-10-27

ARCH-000004の責務確認により、文書群のMilestone／Roadmap／WBSとRuntime集約を区別する。Callerが計画分解・文書反映を所有する境界をQA-000003のPRL-IT-008／012へ導出し、自動同期を検証対象Capabilityとして新設しない。現行の機械的包装を分解済みTask Graph受付の成立と扱わない。

[実行モデル正本](../../../06_Architecture/Details/execution-model/01_Architecture.md#verification)のruntime-domain.core-independent／definition-boundary／current-access／selectionをQA-000003へ、atomic-preservation／publication／migration-gateをQA-000008へ、一回性は両Ownerの既存項目へ接続する。ARCH-000004の定義・実行分離、ARCH-000008の観測・真正証拠、ARCH-000011の保存／排他を検証する。

正常・境界・異常・回復の各反例はQA定義の追加シナリオを正本とする。設計反映と試験結果を分け、全件Not Run。新Local Itemや新しい試験総数を導出していない。

成果物種別: Quality分析（ARCH観点）
分析Origin: `ARCH`
状態: Canonical
維持責任者: Qual-Lab

## Workspace方式からの追加導出（2026-10-17）

秘密区分の人間判断は[DI共通方針](../../../06_Architecture/Details/docker-isolation/01_Architecture.md#workspace-isolation-policy)へ反映する。`docker-isolation.workspace-borrowing`からQA-000006へ導くのはDirect／Candidate共通のHost／Git／内部状態／認証境界と用途別RW・終了後確認であり、開発用`.env`の全隠蔽ではない。本番資格の外部既存管理と開発資格の権限・期限は運用確認とし、値の試験で実権限を証明しない。既存Local Item集合を増やさず追加条件を更新し、実装・実境界未実施をPassへ変更しない。

入力は[Workspace横断契約](../../../06_Architecture/Details/coordinator/05_Workspace.md#7-qualityへの引渡し)。旧Sourceから要求を逆生成せず、人間の採用方針を具体化したARCH責務・状態・外部境界から導出する。以下は新方式の義務であり、既存試験の再利用可否や実行Passは未確定。

| Source／導出キー | 成功の意味と反証する失敗 | 統合先・処置 | 必要段階 |
|---|---|---|---|
| ARCH-000004／000012、`orchestrator.workspace-task-target` | 同じTaskモデルで対象結合・並行・取消・再入場。Merge後分析と対象Commit・分析資料を相関し、分析失敗時の元Merge巻戻し・自動修正・Merge再発行を拒否。別Workspace混同、二重取得、終了時の成果消失を拒否 | QA-000003既存Local Itemへ追加条件。分析資料の保存はQA-000008へ | UT／IT／ST／UAT |
| ARCH-000015、`orchestrator.workspace-code-candidate` | コード成果だけを固定Gitへ、採否は人間。Direct編集・固定Commit・取込と旧Context採用を混同しない | QA-000005既存Local Itemへ方式別条件。旧Oracleの無条件継承を禁止 | UT／IT／UAT |
| ARCH-000009、`version-control.git-workspace-lifecycle` | 実Git作成・取込・除去と部分成立の再入場。読取りだけの合格、共有Ref競合、参照中成果消失を拒否 | QA-000007／RFD-IT-029をNew。他Root・Snapshot・読取りは既存項目へ | IT（実Git）。公開経路はPRL-ST-001等 |
| ARCH-000011／000009、`domain-model.workspace-placement` | 所属Repositoryと継続／短命を区別。Tool Runtimeへの集約、nested `.crdd`、探索混入、期限による無断削除を拒否 | QA-000008既存項目へ追加条件 | UT／IT／ST／UAT |
| ARCH-000013、`access-management.workspace-content-separation` | 内容領域の改名と現在認可を維持。閲覧許可をWorkspace操作Authorityへ転用しない | QA-000007既存項目へ追加条件 | UT／IT／ST／UAT |
| ARCH-000008、`docker-isolation.workspace-borrowing` | 最小Mountと実資源回収。Worktreeを隔離と誤認せず、取消時も継続成果を保持 | QA-000006既存項目へ追加条件 | UT／IT／ST |

判定は全件Not Run。Source／Schema／許可／UI具体化の未決はOwner契約へ戻す。新項目1件により集合は13定義・198 Local Itemとなるが、関係・実装・実行・Evidenceの成立数は増やさない。以下の従来集合は基準時点の分析である。

## 1. 目的

Architecture工程が定義した成立条件を全件処置し、成功の意味、失敗またはRisk、検証義務および統合候補を、後から推測せずQuality Integrationへ渡す。

## 2. 全件Coverage Index

この表はCanonical IDの処置漏れを防ぐ索引であり、意味分析の正本ではない。Source固有の成立条件、失敗、RiskおよびLocal Itemとの関係は第3章で示す。

| Source ID | 成功の意味 | 検証義務 | 統合先の検証目標 | 試験段階 | 試験種別 | 処置状態 |
|---|---|---|---|---|---|---|
| [ARCH-000001](../../../06_Architecture/Definitions/ARCH-000001/architecture_definition.md) | 機械検査と文書検査のArchitecture定義 | 決定論的検査と人間の意味理解・採否を分け、必要図の無言欠落と形式だけの完成表示を拒否する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md)<br>[成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | UT／IT／ST／UAT | Contract／Human Understanding | Mapped |
| [ARCH-000002](../../../06_Architecture/Definitions/ARCH-000002/architecture_definition.md) | 契約移行と利用側閉包のArchitecture定義 | 「契約移行と利用側閉包のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | IT | Contract／Traceability | Mapped |
| [ARCH-000003](../../../06_Architecture/Definitions/ARCH-000003/architecture_definition.md) | 変更・監査・試験・品質の閉包のArchitecture定義 | 「変更・監査・試験・品質の閉包のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | IT／ST／UAT | Governance／Traceability | Mapped |
| [ARCH-000004](../../../06_Architecture/Definitions/ARCH-000004/architecture_definition.md) | Project実行のArchitecture定義 | 「Project実行のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md)<br>[外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | UT／IT／ST | Lifecycle／Fault | Mapped |
| [ARCH-000005](../../../06_Architecture/Definitions/ARCH-000005/architecture_definition.md) | Project・Portfolio状態投影と受入判断記録のArchitecture定義 | 読取り投影とObjective／Milestone受入判断記録を別Owner・別Port・別Effectとして保ち、投影から判断Authorityを生成せず、明示的な人間判断だけをexactな対象へ一度記録する | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md)<br>[投影と出所](../../Definitions/QA-000004/quality_definition.md) | UT／IT／ST／UAT | Lifecycle／Authority／Information／State | Mapped |
| [ARCH-000006](../../../06_Architecture/Definitions/ARCH-000006/architecture_definition.md) | Topic・Meeting Lifecycleと正本への引渡しのArchitecture定義 | Topic／MeetingのOwner、Relation、Outcome処置および安全な削除境界が設計どおり成立することを確認する | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | IT／ST／UAT | Workflow／Authority／Relation | Mapped |
| [ARCH-000007](../../../06_Architecture/Definitions/ARCH-000007/architecture_definition.md) | 実行事実と評価候補の取得のArchitecture定義 | 「実行事実と評価候補の取得のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／UAT | Information／State | Mapped |
| [ARCH-000008](../../../06_Architecture/Definitions/ARCH-000008/architecture_definition.md) | 実行境界の診断のArchitecture定義 | 「実行境界の診断のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | UT／IT／ST | External Boundary／Fault | Mapped |
| [ARCH-000009](../../../06_Architecture/Definitions/ARCH-000009/architecture_definition.md) | Repository境界とBindingのArchitecture定義 | Repository境界、Binding、差分選択、Commitおよび確認済み通常Pushの責務・Authority・Effect・故障／回復が設計どおり成立することを確認する | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | IT／ST | Identity／Security／External Effect／Recovery | Mapped |
| [ARCH-000010](../../../06_Architecture/Definitions/ARCH-000010/architecture_definition.md) | Tool CapabilityとAIモデル構成のArchitecture定義 | 「Tool CapabilityとAIモデル構成のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md)<br>[外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | UT／IT／ST | Contract／Traceability／External Boundary／Fault | Mapped |
| [ARCH-000011](../../../06_Architecture/Definitions/ARCH-000011/architecture_definition.md) | Runtime Dataの配置・保持・清掃のArchitecture定義 | 「Runtime Dataの配置・保持・清掃のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | IT | State／Recovery | Mapped |
| [ARCH-000012](../../../06_Architecture/Definitions/ARCH-000012/architecture_definition.md) | 公開Transportの意味同一性のArchitecture定義 | 「公開Transportの意味同一性のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | IT／UAT | Transport／Security | Mapped |
| [ARCH-000013](../../../06_Architecture/Definitions/ARCH-000013/architecture_definition.md) | 接続主体・Role権限・資格とRepository FederationのArchitecture定義 | 外部本人確認と現在認可、管理書込みと内容へのアクセス、信頼端末の管理者初回設定・再紐付けを分ける。観測不能と応答不明を成功にしない。 | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md)<br>[外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | UT／IT／ST／UAT | Identity／Security／Recovery | Mapped — Not Run（初回5項目への定義接続、実行未完了） |
| [ARCH-000014](../../../06_Architecture/Definitions/ARCH-000014/architecture_definition.md) | 実行物の確認根拠と導入判断のArchitecture定義 | 「実行物の確認根拠と導入判断のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [成果物IntegrityとTrust](../../Definitions/QA-000010/quality_definition.md) | UAT | Integrity／Security | Mapped |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | 外部送信・結果帰還・候補採用のArchitecture定義 | 「外部送信・結果帰還・候補採用のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [候補の昇格](../../Definitions/QA-000005/quality_definition.md)<br>[外部送信とTransport](../../Definitions/QA-000009/quality_definition.md)<br>[外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | UT／IT／ST／UAT | Workflow／Authority／Transport／Security | Mapped |
| [ARCH-000016](../../../06_Architecture/Definitions/ARCH-000016/architecture_definition.md) | 過去情報と現在有効な意図のArchitecture定義 | 「過去情報と現在有効な意図のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | IT／UAT | Information／State | Mapped |
| [ARCH-000017](../../../06_Architecture/Definitions/ARCH-000017/architecture_definition.md) | 公式素材の権利・用途確認のArchitecture定義 | 「公式素材の権利・用途確認のArchitecture定義」の責務・境界・状態Owner・故障／回復が設計どおり成立することを確認する | [公式AssetのGovernance](../../Definitions/QA-000011/quality_definition.md) | IT／ST／UAT | Governance／Rights Review | Mapped |
| [ARCH-000018](../../../06_Architecture/Definitions/ARCH-000018/architecture_definition.md) | 実行事実の記録のArchitecture定義 | 記録Writer、不変Store、記録AttemptのOwner、Authority、並行公開、Effect不明時の回復と終了後資源を確認する | [実行記録の公開と再利用](../../Definitions/QA-000012/quality_definition.md) | UT／IT／ST | Persistence／Concurrency／Recovery | Mapped |

## 3. 検証目標への統合

| Source ID | Obligation Key | 導出元 | 検証目標 | 保持する固有条件 | 試験段階 | 外部境界の段階 | 対応Local Item |
|---|---|---|---|---|---|---|---|
| [ARCH-000001](../../../06_Architecture/Definitions/ARCH-000001/architecture_definition.md) | `arch-000001.qa-000001` | Architecture Definition（責務・境界・状態・故障） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | 機械で確定できる不備だけをCheckerが返し、解釈を要する内容は対象と改訂版を保ったまま意味レビューへ渡す。文書の読みやすさや図の意味を、見出しの存在だけから合格としない。所有する責務: 決定論的なRepository検査、文書構造検査、意味レビューへの案内。所有しない責務: 意味の採否、独立レビュー、工程移行・Release判断。主な外部境界: Repository正本、Checker利用者、独立レビュー。SPEC-000001: 入力不備、対象不明、検査不能を成功へ畳まず、変更を発生させない。Effect: Repository内容を変更しない読取り検査。SPEC-000023: Checklistの並びを章構成へ強制せず、必要図の無言欠落を許さない。Effect: 読取り検査だけを行い、文書内容や工程状態を自動変更しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT | UT: N/A<br>IT: Direct Boundary | `RCM-UT-001`、`RCM-UT-002`、`RCM-IT-005` |
| [ARCH-000001](../../../06_Architecture/Definitions/ARCH-000001/architecture_definition.md) | `arch-000001.qa-000013` | Architecture Definition（責務・境界・状態・故障） | [成果物の理解と工程引継ぎ](../../Definitions/QA-000013/quality_definition.md) | 機械で確定できる不備だけをCheckerが返し、解釈を要する内容は対象と改訂版を保ったまま意味レビューへ渡す。文書の読みやすさや図の意味を、見出しの存在だけから合格としない。所有する責務: 決定論的なRepository検査、文書構造検査、意味レビューへの案内。所有しない責務: 意味の採否、独立レビュー、工程移行・Release判断。主な外部境界: Repository正本、Checker利用者、独立レビュー。SPEC-000001: 入力不備、対象不明、検査不能を成功へ畳まず、変更を発生させない。Effect: Repository内容を変更しない読取り検査。SPEC-000023: Checklistの並びを章構成へ強制せず、必要図の無言欠落を許さない。Effect: 読取り検査だけを行い、文書内容や工程状態を自動変更しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `AUH-ST-005`、`AUH-IT-003`、`AUH-UAT-001` |
| [ARCH-000002](../../../06_Architecture/Definitions/ARCH-000002/architecture_definition.md) | `arch-000002.qa-000001` | Architecture Definition（責務・境界・状態・故障） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | 変更ファイルではなく移動した意味契約から利用側集合を導出し、宣言集合と実ソース集合を比較する。CanonicalなPath・Identity・StateをConsumer側で再解釈させない。所有する責務: 責務移動時の旧Owner、新Owner、Producer、全Consumer、派生物、署名・Release経路の閉包。所有しない責務: 各Consumerの業務処理、移行完了の人間判断。主な外部境界: 変更正本、実ソース、公開入口、配布・署名経路。SPEC-000019: 代表経路だけのPassや旧処理の推測削除を許さない。Effect: 検査は読取り専用。Consumer集合不一致では旧処理削除やRelease Effectを許さない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT | IT: Direct Boundary | `RCM-IT-003`、`RCM-IT-004`、`RCM-IT-005` |
| [ARCH-000003](../../../06_Architecture/Definitions/ARCH-000003/architecture_definition.md) | `arch-000003.qa-000002` | Architecture Definition（責務・境界・状態・故障） | [変更と品質状態](../../Definitions/QA-000002/quality_definition.md) | レビュー件数や試験件数を品質へ読み替えず、同じ固定改訂版に対する必須確認がすべて終わった時だけ工程状態を更新する。所有する責務: 同じ改訂版に対する指摘、是正、試験Evidence、未確認範囲、現在Gateの統合。所有しない責務: 各監査の専門判断、リスク受容、Release判断。主な外部境界: CHG、監査結果、試験結果、Quality Center。SPEC-000020: 試験件数や一部監査完了から全体Passを推定しない。Effect: 評価記録は更新できるが、Pass表示から統合・Release Effectを自動発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CQS-IT-001`、`CQS-IT-004`、`CQS-IT-002`、`CQS-ST-005`、`CQS-UAT-006` |
| [ARCH-000004](../../../06_Architecture/Definitions/ARCH-000004/architecture_definition.md) | `arch-000004.qa-000003` | Architecture Definition（責務・境界・状態・故障） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | 委任、状態照会、再試行／回復選別、清掃、引継ぎを同じRequest／Task／Recovery Identityへ結ぶ。ただし受付、実行、Recovery、清掃は独立した状態機械と終了条件を持つ。所有する責務: Objective／Task受付、Project-level状態、判断待ち、取消、Recovery義務、再入場、結果。所有しない責務: Provider選定、OS操作、Transport、人間の採用判断。主な外部境界: Coordinator Execution Port、状態Store、人間判断。SPEC-000002: 不足・競合・未承認範囲はEffect前に停止し、暗黙に補完しない。Effect: 受理前はEffect 0。受理後はTask作成だけを許し、Provider Effectは別状態とする。SPEC-000003: 観測不能や古い状態を進行中・完了へ推定しない。Effect: 読取り専用。TaskやProvider Processを変更しない。SPEC-000004: 古い権限、曖昧な識別情報、作用不明では再発行を拒否する。Effect: 本SPECは次の行動を分類する。実際の回復Effectは別のCapability取得後に限る。SPEC-000005: 由来不明、参照中、観測不能は削除せず、義務を保持する。Effect: 対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0。SPEC-000017: 応答喪失を未実行とみなさず、別依頼として再発行しない。Effect: 許可時だけ情報搬送または結果取得を行う。応答喪失後はProvider Effectを再発行しない。SPEC-000028: 取消要求の受理を終了とみなさず、競合完了と終了観測不能を区別する。Effect: exactなTask／Attemptへ取消を一度だけ発行し、新規Provider実行は0。SPEC-000029: 古い世代、別判断点、重複または競合を成功へ丸めない。Effect: 判断を一度記録して同じTaskへ再開可能通知を渡し、新規Task／Attemptは作らない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | ST | ST: System/E2E | `PRL-ST-004`、`PRL-ST-001`、`PRL-ST-003` |
| [ARCH-000005](../../../06_Architecture/Definitions/ARCH-000005/architecture_definition.md) | `arch-000005.qa-000003` | Architecture Definition（責務・境界・状態・故障） | [Orchestrator lifecycle](../../Definitions/QA-000003/quality_definition.md) | Objective／Milestoneの受入、差戻し、判断待ちを、検証済みProject・対象・世代・判断Authorityへ一度だけ記録する。読取り投影、Task完了、Provider結果または下位状態から上位受入を推定しない。所有する責務: 公開判断操作、Decision記録、競合・重複・古い世代の拒否。所有しない責務: Task作成、Provider Effect、Projection生成、受入結果の自動決定。主な外部境界: Project運営者、Coordinator、Execution ModelのState Writer。SPEC-000002だけが限定した記録Effectへ到達し、SPEC-000006／SPEC-000007の読取り要求からは到達できない | UT／IT／ST／UAT | UT: N/A<br>IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PRL-UT-007`、`PRL-IT-008`、`PRL-ST-009`、`PRL-UAT-010` |
| [ARCH-000005](../../../06_Architecture/Definitions/ARCH-000005/architecture_definition.md) | `arch-000005.qa-000004` | Architecture Definition（責務・境界・状態・故障） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | Task完了、Objective受入、Milestone受入を分け、complete／partial／restricted／stale／conflicting／unknownを項目ごとに保つ。Portfolio比較でも不足を一つの健康度へ隠さない。所有する責務: Project／Milestone／Objective／Task状態と複数Project比較の読取り投影。所有しない責務: 受入判断記録、正本更新、Meeting候補採用、優先順位の自動決定。主な外部境界: Project正本、Quality／Roadmap等の正本、Workbench／MCP。SPEC-000006／SPEC-000007は読取りPortだけを使用し、判断Authority、Acceptance Decision Port、Task作成またはProvider Effectへ到達しない | UT／IT／ST／UAT | UT: N/A<br>IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `PPR-UT-006`、`PPR-IT-002`、`PPR-IT-001`、`PPR-ST-005`、`PPR-UAT-007` |
| [ARCH-000006](../../../06_Architecture/Definitions/ARCH-000006/architecture_definition.md) | `arch-000006.qa-000005` | Architecture Definition（責務・境界・状態・故障） | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | Topic／MeetingのIdentity・改訂版・Relation・Lifecycle、Outcome処置、Action追跡先、安全な物理削除を同じ整合境界で所有する。候補採否、所有正本更新、物理削除のAuthorityを分け、正当な履歴を削除しない | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `CPR-IT-001`、`CPR-IT-004`、`CPR-IT-008`、`CPR-UAT-003`、`CPR-ST-005`、`CPR-UAT-007`、`CPR-IT-010`、`CPR-IT-011`、`CPR-IT-012` |
| [ARCH-000007](../../../06_Architecture/Definitions/ARCH-000007/architecture_definition.md) | `arch-000007.qa-000004` | Architecture Definition（責務・境界・状態・故障） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 利用可能な実行記録だけを読取り、observed／not_observed／unknownを区別して、事実と評価候補を別結果として返す。記録生成・保存方式は所有しない。所有する責務: 利用可能な実行記録の解決、欠測を保つ読取り集約、非Authority評価候補。所有しない責務: 実行記録の生成・永続化、Task状態の更新、Provider実行、評価の自動採用、故障修復。主な外部境界: 既存の実行記録Source、読取りPort、利用側。SPEC-000008: 欠測を正常値へ補完せず、評価を観測事実として返さない。Effect: 読取り専用。実行記録、対象Task、Providerを変更しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `PPR-IT-001`、`PPR-IT-004`、`PPR-IT-003`、`PPR-UAT-008` |
| [ARCH-000008](../../../06_Architecture/Definitions/ARCH-000008/architecture_definition.md) | `arch-000008.qa-000006` | Architecture Definition（責務・境界・状態・故障） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | 境界ごとのavailable／blocked／unknownと相関IDを返し、診断成功をTask成功へ読み替えない。観測手段に許可された最小Probeだけを使う。所有する責務: 外部境界ごとの到達、受理、開始、結果搬送、終了状態の観測。所有しない責務: Provider Task、Docker修復、再起動、結果採用。主な外部境界: OS Process、Docker、Network、外部CLI。SPEC-000009: 一つの失敗から全機能停止や原因を断定しない。Effect: 許可された小規模Probeだけを実行し、Provider仕事や修復Effectを発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT／ST | UT: Pure Value<br>IT: Direct Boundary<br>ST: System/E2E | `ERB-UT-038`、`ERB-IT-004`、`ERB-IT-001`、`ERB-ST-005`、`ERB-UT-034`、`ERB-UT-036` |
| [ARCH-000009](../../../06_Architecture/Definitions/ARCH-000009/architecture_definition.md) | `arch-000009.qa-000007` | Architecture Definition（責務・境界・状態・故障） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | verified／unverified／ambiguous／unavailableを分け、local／cross-sourceの対象範囲を明示する。GitはAdapterの一実装であり、通常作業全体へCommitを要求しない。所有する責務: Repository Root検証、Repository／Project Identity、Binding、選択差分のStage／Commit／確認済み通常Push。所有しない責務: Force Push、Branch作成、Merge、Rebase、Remote設定管理。読取りと変更Effectを分け、Stage、Commit、Remote反映および結果不明を個別に観測する | IT／ST | IT: Direct Boundary<br>ST: System/E2E | `RFD-IT-001`、`RFD-ST-004`、`RFD-IT-002`、`RFD-IT-005`、`RFD-UT-006`、`RFD-IT-009`、`RFD-IT-014`、`RFD-ST-015` |
| [ARCH-000010](../../../06_Architecture/Definitions/ARCH-000010/architecture_definition.md) | `arch-000010.qa-000001` | Architecture Definition（責務・境界・状態・故障） | [Repositoryと契約移行](../../Definitions/QA-000001/quality_definition.md) | Toolのavailable／unavailable／unverified／blockedと、モデル構成のvalid／invalid／selectedを分ける。同梱技術CatalogはAI Adapter、Repository別希望設定・保存は構成モデル、選定と実行判断はCoordinatorが所有する。所有する責務: Repositoryに適合するTool能力の発見、AIモデル構成の検証・選択理由。所有しない責務: Tool実行、Provider利用可能性の捏造、Repository Binding。主な外部境界: Repository設定、Tool Package、Provider Preflight。SPEC-000014: Tool一覧の閲覧だけで実行Authorityを発行しない。Effect: 読取り専用で候補を返し、Toolまたは配布物を実行・変更しない。SPEC-000015: 未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。Effect: 採用時だけ構成を保存する。選択はProvider実行Effectを発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT | UT: N/A<br>IT: Direct Boundary | `RCM-UT-002`、`RCM-UT-001`、`RCM-IT-005`、`RCM-IT-010` |
| [ARCH-000010](../../../06_Architecture/Definitions/ARCH-000010/architecture_definition.md) | `arch-000010.qa-000006` | Architecture Definition（責務・境界・状態・故障） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | Toolのavailable／unavailable／unverified／blockedと、モデル構成のvalid／invalid／selectedを分ける。同梱技術CatalogはAI Adapter、Repository別希望設定・保存は構成モデル、選定と実行判断はCoordinatorが所有する。所有する責務: Repositoryに適合するTool能力の発見、AIモデル構成の検証・選択理由。所有しない責務: Tool実行、Provider利用可能性の捏造、Repository Binding。主な外部境界: Repository設定、Tool Package、Provider Preflight。SPEC-000014: Tool一覧の閲覧だけで実行Authorityを発行しない。Effect: 読取り専用で候補を返し、Toolまたは配布物を実行・変更しない。SPEC-000015: 未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。Effect: 採用時だけ構成を保存する。選択はProvider実行Effectを発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT／ST | UT: N/A<br>IT: Direct Boundary<br>ST: System/E2E | `ERB-UT-016`、`ERB-IT-017`、`ERB-IT-004`、`ERB-ST-005`、`ERB-IT-003`、`ERB-IT-006`、`ERB-UT-033` |
| [ARCH-000011](../../../06_Architecture/Definitions/ARCH-000011/architecture_definition.md) | `arch-000011.qa-000008` | Architecture Definition（責務・境界・状態・故障） | [Runtime Data lifecycle](../../Definitions/QA-000008/quality_definition.md) | temporary／durable／recovery_required／cleanup／unknownを用途別に分ける。Repository-local情報を自Repoに集約し、共有Serverが所有する管理状態はOS管理Rootへ分離する。所有する責務: Repository-local .crddとOS管理Runtime Rootの用途、Owner、耐久性、保持、清掃。所有しない責務: 各Toolの業務データ意味、任意Pathへの書込み、由来不明残存の削除。主な外部境界: Filesystem、Repository Root、OS-managed Runtime Root。SPEC-000016: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。Effect: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT | IT: Direct Boundary | `RDL-IT-001`、`RDL-IT-003`、`RDL-IT-004` |
| [ARCH-000012](../../../06_Architecture/Definitions/ARCH-000012/architecture_definition.md) | `arch-000012.qa-000009` | Architecture Definition（責務・境界・状態・故障） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | 受付前／受付済／Effect前後の失敗／結果ありを入口間で同じ意味に保つ。Transport固有Schemaを公開意味契約として再定義しない。所有する責務: decode／encode、接続Lifecycle、公開Application Contractへの搬送。所有しない責務: Orchestratorの意味契約、Authority追加、Provider実行。主な外部境界: CLI、MCP stdio、localhost HTTP、将来のWorkbench。SPEC-000011: Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。Effect: Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `EST-IT-001`、`EST-IT-002`、`EST-IT-004`、`EST-UAT-007`、`EST-IT-014` |
| [ARCH-000013](../../../06_Architecture/Definitions/ARCH-000013/architecture_definition.md) | `arch-000013.qa-000007` | Architecture Definition（責務・境界・状態・故障） | [RepositoryとFederation](../../Definitions/QA-000007/quality_definition.md) | アクセス管理は利用者・外部紐付け・登録・現在の管理認可と保存を所有する。Serverは通信と本人のGitホスト実効権限の確認を所有し、認可済み対象だけを投影する。Host CLIの初期化・再紐付けと、MCPの管理書込み非公開を確認する。 | UT／IT／ST／UAT | UT: N/A（純粋判定に外部境界なし。初回UT義務はRFD-UT-023へ定義接続／Not Run、RFD-UT-020非流用）<br>IT: Related 2 Blocks<br>ST: System/E2E<br>UAT: User Acceptance | `RFD-ST-003`、`RFD-ST-004`、`RFD-IT-013`、`RFD-ST-016`、`RFD-IT-017`、`RFD-IT-018`、`RFD-IT-019`、`RFD-UAT-007`、`RFD-UT-020`、`RFD-IT-021`、`RFD-ST-022`<br>初回設定: `RFD-UT-023`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |
| [ARCH-000014](../../../06_Architecture/Definitions/ARCH-000014/architecture_definition.md) | `arch-000014.qa-000010` | Architecture Definition（責務・境界・状態・故障） | [成果物IntegrityとTrust](../../Definitions/QA-000010/quality_definition.md) | 各根拠の確認状態と人間の判断を区別し、製品が総合Trustを判定する契約を設けない。公式版・派生版・手元版の利用判断は導入責任者が行い、専用Policy評価機能は要求しない。所有する責務: 既存Ownerの確認根拠と人間の導入判断の分離。所有しない責務: 利用者に代わる信頼判断、外部送信、候補採用。主な外部境界: 既存Ownerの確認結果、公開文書、導入責任者。SPEC-000018: 一要素のPassから全体信頼を推定せず、不明を許可へ畳まない。Effect: 既存根拠の案内だけを行い、総合評価・Policy保存・実行Capability発行は行わない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UAT | UAT: User Acceptance | `AIT-UAT-006` |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | `arch-000015.qa-000005` | Architecture Definition（責務・境界・状態・故障） | [候補の昇格](../../Definitions/QA-000005/quality_definition.md) | not_authorized→authorized→sent→returned→candidate→adoptedを別AuthorityとEffectにし、送信、受領、採用を相互流用しない。所有する責務: 目的限定の送信同意、最小化送信、同じ依頼への結果帰還、候補隔離、採否。所有しない責務: 送信同意からの結果採用、外部AIへの決定権限移譲、所有正本の無断更新。主な外部境界: 外部AI／API／MCP、Candidate Store、所有正本、人間判断。SPEC-000021: 期限切れ・範囲変更・不明な同意ではEffect 0で停止する。Effect: 許可範囲の外部送信Effectを発行し、送信時の依頼識別情報と同意範囲を結果へ結合する。SPEC-000026: 送信時の識別情報へ結合できない結果は採用可能な候補へしない。Effect: 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。SPEC-000027: 結果受領や送信許可を候補採用Authorityへ流用しない。Effect: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `CPR-IT-001`、`CPR-IT-004`、`CPR-UAT-002` |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | `arch-000015.qa-000009` | Architecture Definition（責務・境界・状態・故障） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | not_authorized→authorized→sent→returned→candidate→adoptedを別AuthorityとEffectにし、送信、受領、採用を相互流用しない。所有する責務: 目的限定の送信同意、最小化送信、同じ依頼への結果帰還、候補隔離、採否。所有しない責務: 送信同意からの結果採用、外部AIへの決定権限移譲、所有正本の無断更新。主な外部境界: 外部AI／API／MCP、Candidate Store、所有正本、人間判断。SPEC-000021: 期限切れ・範囲変更・不明な同意ではEffect 0で停止する。Effect: 許可範囲の外部送信Effectを発行し、送信時の依頼識別情報と同意範囲を結果へ結合する。SPEC-000026: 送信時の識別情報へ結合できない結果は採用可能な候補へしない。Effect: 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。SPEC-000027: 結果受領や送信許可を候補採用Authorityへ流用しない。Effect: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／ST／UAT | IT: Direct Boundary<br>ST: System/E2E<br>UAT: User Acceptance | `EST-ST-003`、`EST-IT-004`、`EST-IT-001`、`EST-UAT-006` |
| [ARCH-000016](../../../06_Architecture/Definitions/ARCH-000016/architecture_definition.md) | `arch-000016.qa-000004` | Architecture Definition（責務・境界・状態・故障） | [投影と出所](../../Definitions/QA-000004/quality_definition.md) | 過去情報を消さず、現在有効な意図と区別する。Gitで再現できる全量Inventoryを永続化せず、必要なサマリーと参照Hashを保持する。所有する責務: 情報の出所、発生時点、対象改訂版、current／historical／superseded／unknownの解決。所有しない責務: 履歴参照からの現在方針採用、内容の正しさの自動判断。主な外部境界: Git履歴、Communication、Decision、現在正本。SPEC-000022: 古い判断を現在方針へ自動昇格せず、Commit SHAだけを成立条件にしない。Effect: 読取り解決だけを行い、Gitで再現可能な状態を重複保存・変更しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／UAT | IT: Direct Boundary<br>UAT: User Acceptance | `PPR-IT-001`、`PPR-IT-002`、`PPR-IT-003`、`PPR-UAT-009` |
| [ARCH-000017](../../../06_Architecture/Definitions/ARCH-000017/architecture_definition.md) | `arch-000017.qa-000011` | Architecture Definition（責務・境界・状態・故障） | [公式AssetのGovernance](../../Definitions/QA-000011/quality_definition.md) | candidate／approved／restricted／withdrawnを区別し、生成手段や見た目だけから公開・再配布権を推定しない。所有する責務: 素材の出所、権利確認、許可用途、対象版、決定権限者の記録。所有しない責務: 法的判断の自動化、確認だけからの収載・再配布、用途外利用。主な外部境界: 素材提供者、決定権限者、公式Repository、公開成果物。SPEC-000024: 生成手段だけで権利を推定せず、用途外利用を許可しない。Effect: 人間が既存の素材文書を更新する。製品による自動保存・収載・配布は行わず、実際の収載・配布は別の変更・Release Authorityを必要とする。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／ST／UAT | IT: N/A<br>ST: System/E2E<br>UAT: User Acceptance | `OAG-UAT-001`、`OAG-UAT-002`、`OAG-ST-003`、`OAG-UAT-004`、`OAG-IT-005` |
| [ARCH-000018](../../../06_Architecture/Definitions/ARCH-000018/architecture_definition.md) | `arch-000018.qa-000012` | Architecture Definition（責務・境界・状態・故障） | [実行記録の公開と再利用](../../Definitions/QA-000012/quality_definition.md) | 異なる実行基盤またはTypeScriptアプリから受け取った観測事実をCanonical契約で検査し、並行書込みと途中失敗を安全に扱って不変に公開する。所有する責務: Canonical Event検査、同一性、並行公開、衝突再読取り、Effect不明時の回復参照。所有しない責務: Provider実行、Task状態更新、評価採用、読取りProjection、保存内容からの品質断定。SchemaまたはIdentity不一致と許可外情報はEffect前に拒否する。並行Writerは完成記録を上書きせず、途中失敗では一時物を公開しない。Effect不明では自動再発行せず、同じExecution IdentityとAttemptで再観測する。完了時はWriter handle、lock、一時物が残らない | UT／IT／ST | UT: N/A<br>IT: Direct Boundary<br>ST: System/E2E | `ERP-IT-001`、`ERP-IT-002`、`ERP-IT-003`、`ERP-ST-004`、`ERP-IT-005`、`ERP-UT-006`、`ERP-IT-006`、`ERP-IT-008` |
| [ARCH-000004](../../../06_Architecture/Definitions/ARCH-000004/architecture_definition.md) | `arch-000004.qa-000006` | Architecture Definition／詳細設計（Provider結果境界） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | Provider固有出力の解釈をAI Adapterへ分離し、正規化だけをTask・実行・回収の完成へ昇格しない | UT／IT | UT: N/A<br>IT: Adjacent 1 Block | `ERB-UT-032`、`ERB-IT-001`、`ERB-IT-002` |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | `arch-000015.qa-000006` | Architecture Definition／詳細設計（結果と公開境界） | [外部Runtime境界](../../Definitions/QA-000006/quality_definition.md) | 曖昧な構造化結果を拒否し、生Provider出力を公開しない。共通結果判定とProvider固有解析を分ける | UT | UT: N/A | `ERB-UT-032` |
| [ARCH-000013](../../../06_Architecture/Definitions/ARCH-000013/architecture_definition.md) | `arch-000013.qa-000009` | Architecture Definition（公開境界） | [外部送信とTransport](../../Definitions/QA-000009/quality_definition.md) | MCPに旧接続鍵の発行・交換・初回確認と、管理状態の内部読取り・管理書込み・Host初期化を公開しない。共有MCPは現在のOAuth認可で許可された非管理操作と管理読取りだけを受け付ける | ST | ST: System/E2E | `EST-ST-015` |

## 4. 必要義務と定義済み項目の差分

| 区分 | 件数 | 対象 | 処置 |
|---|---:|---|---|
| Required - Defined | 0（今回追加義務） | ARCH-000013の初回設定に関する複合義務 | 初回5項目へ定義接続。既存全体の意味監査・実行Passではない |
| Defined - Required | 0（既存集合） | 既存定義済み項目 | 初回義務は定義接続済み。既存集合の0やNot Runを新義務の充足へ流用しない |
| 試験段階Coverage | 定義接続済み／Not Run | 初回追加義務 | IT／ST／UAT、ARCHだけUTを同段階の初回項目へ接続。外部境界と実測は別に評価 |
| Relation未接続 | 0（今回追加義務） | 初回追加義務 | Source・QA定義・初回5項目とEST-ST-015へ接続。RFD-UT-023の候補接続を除きSource／Test・実行は未完了。正式評価はNot Run |

## 5. 未解決事項

既存Canonical集合の分析は処置済みで、初回追加義務も定義接続済みだが、RFD-UT-023の候補接続を除きSource／Test・実行は未完了。正式評価はNot Run。誤った対応を除いた意味レビュー母集団は198対応行である。上流定義から合否を組み立てられない場合はQuality側で補完せず、該当工程を再開する。

## 鍵の期限なし方針の接続 — 2026-10-11

期限なし方針の現在導出（2026-10-11）: ARCH-000013から、資格照合と現在認可の境界を別に観測し、時間だけで自動失効・交換・発行を行わない。新Timer／Workerを導出しない。既存QA-000007／RFD-ST-003／RFD-IT-013へ統合し、新Local ItemやUTを追加しない。更新項目の正式評価はNot Run、Source・Store・本番資格接続と新Evidenceは未成立。

## 前段の初回Host設定の追加導出 — 2026-10-11

以下の未定義OPENは分析段階の履歴。現在の定義接続は次節と主表を参照する。初回分析の限定Passを今回の定義レビューへ流用しない。

ARCH-000013の現在の正本から、初回設定の義務を追加導出する。これは通常鍵管理とは別の義務である。既存185 Local Itemは定義済み集合の件数であり、初回設定の充足件数ではない。未定義の義務はOPENであり、定義済み項目の実行状態であるNot Runへ置き換えない。

| 観点 | 必要な確認 | 引渡し先・現在状態 |
|---|---|---|
| 工程固有の成立 | 元試行相関確定後・作成／発行／記録中・確定後配送／受領前のProcess喪失を刺激し、新Processで同じ非秘密元試行と既知／不明を読戻す。現在の信頼されたログイン済みHost操作者を再照合し、追加Credential認証・OS昇格は要求しない。別UUID・追加鍵・自動再初期化・Secret保存／再表示0を別観測する。同一Processの再呼出しだけでは充足しない。Access Managementが既存管理領域で初回試行とユーザー・鍵を所有し、Host入口、Workbench案内、MCP非公開を分離する。最初のUUID／鍵Effect前に元の非秘密試行を保存・読戻しし、各段階の結果・失敗・再入場を相関する。 | QA-000007候補／Definition・Local Item未接続OPEN |
| 正常・境界・準正常・異常・回復 | 管理状態と進行中初回記録の両方が未初期化と確認できた場合だけ開始する。欠落一件、読取り不能、破損、Lock使用中、既存ユーザー、部分状態、確認不能を未初期化へ畳まない。発行／記録不明では元試行だけ再観測し、発行・記録確定後の受け渡しまたは受領不明では作成済み管理者の既存Host指定交換へ別の明示操作として渡す。秘密再表示・自動再発行・自動再初期化を行わない。 | QA-000007候補／通常Host交換二操作への条件付き引渡し。初回設定を第三の回復操作にしない |
| 公開・権限境界 | 初回設定とその状態照会をMCPの一覧・Schema・登録・dispatchへ出さず、遠隔Workbenchも実行しない。追加認証、Repository登録・公開、内容権限の暗黙付与を追加しない。 | QA-000009候補／MCP負境界と状態照会非公開はDefinition・Local Item未接続OPEN |
| 試験段階 | UTは初回条件・状態・失敗分岐の純粋判定、ITは保存・相関と実境界、STはHost入口から結果と次操作、UATは状態・次の行動の理解。RFD-UT-020は固定8管理操作用であり流用しない。 | 必要段階の導出候補。Same／New／Mergeと項目数は次段階で確定 |
| 対象外・未評価 | 新しいStore・認可Framework、秘密の複製、暗黙登録・公開・内容付与を要求しない。初回Sourceに性能要求がないためPT／LTはN/A。Root準備の既知Filesystem EffectをEffect 0と表示しない | API・保存方式・RFD-UT-023の候補接続を除きSource／Test・実行・新Evidenceは未完了。正式評価はNot Run |

差分はこのSourceに由来する1複合義務として数える。担当はQual-Lab、再評価契機は次段階のQA-000007／QA-000009定義更新。従来のLocal Item／Testから新義務を逆算せず、既存項目に同じ保証があるかを確認してから統合・分割・追加を決める。今回の分析は契約・品質の限定独立再レビュー済み、全重大度の残指摘0。初回義務の定義・実行や全体Quality Readyを示さない。

## 前回の鍵管理・認可契約の限定再導出 — 2026-10-11

以下の限定レビュー結果は初回Host設定の追加前の通常管理義務に限る。初回追加義務のDefinition接続・実行・完成の根拠にはしない。

上記の対象SourceからQA-000007へ義務を再導出した。MCP一覧・Schema・登録・dispatchの鍵操作非公開はQA-000009／EST-ST-015が所有する。通常発行・独立失効・交換を混同せず、交換4組の事前表示と3組だけの確認を維持する。新規・変更Local ItemはNot Runであり、旧Evidenceを新契約のPassへ流用しない。固定8操作の担当Roleは採用済みであり、今回の通常管理義務を再導出した。内容権限の具体語彙、具体API・Schema・Store、Source／Test／実行接続はOPEN。Profile管理のRoleは別途OPEN。
追加公開境界の導出: `ARCH-000013`のMCP鍵操作非公開を`arch-000013.qa-000009`としてQA-000009／EST-ST-015（ST、System/E2E）へ渡す。鍵権限・EffectのQA-000007と重複所有せず、Not Runとする。

最新追加判断の検証義務は、上記の工程固有条件からQA-000007／RFD-IT-021（登録解除の保存・両読戻し）、RFD-ST-022（現在認可から結果表示まで）、RFD-IT-017／RFD-ST-016（元発行不明と別交換の相関）、RFD-UAT-007（結果と次の行動の理解）へ接続する。Architectureの純粋判定だけRFD-UT-020を維持し、全SourceへUTを追加しない。MCPではQA-000009／EST-IT-010が非鍵結果搬送、EST-ST-015が鍵操作・鍵回復参照を含む一覧／Schema／登録／dispatch非公開の負境界を所有する。185 Local Itemを増やさず、更新項目はNot Run・今回の契約・品質限定独立レビュー済み・残指摘0。RFD-UT-020とRFD-UT-023のみSource／Test Symbol接続済みで、候補試験の局所実行は成功した。正式Local Item結果／Evidence評価はNot Runで、他ItemのSource／Test／実行／新Evidence接続とQuality全体完成は未成立。


## 初回Host設定のLocal Item接続 — 2026-10-11

| 引渡し先 | 定義接続 | 状態・限界 |
|---|---|---|
| QA-000007 | `RFD-UT-023`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` | Not Run。工程固有条件を保持し、ARCH以外へUTを追加しない |
| QA-000009 | EST-ST-015 | 初回設定と状態照会のMCP四面非公開をSame統合、Not Run |

前段の未接続差分は定義接続の範囲だけ解消した。Local Itemの具体的な刺激・観測・Oracle・終了後条件は各QA定義が所有する。初回5項目は既存通常管理項目の流用ではなく、同じ意味を工程ごとに重複発行しない。RFD-UT-023のSource／Test Symbolと候補局所実行だけ接続済みで、正式Local Item／Evidence評価はNot Run。物理保存・受領・清掃の具体観測、他初回項目のSource／Test・実行・新EvidenceはOPEN。今回13文書の定義接続は契約・品質の限定独立レビュー済み・残指摘0であり、実装や全体品質の成立ではない。

## AM状態Schemaの純粋検査導出 — 2026-10-12

ARCH-000013の完全Snapshot・byte容量・現在／歴史参照・初回／交換の段階相関は、保存ITとは別の純粋UT義務としてQA-000007／RFD-UT-028へNew導出する。Source ModelはAccess Management詳細§4.5と純粋Schema具体化。入力はUTF-8 bytes、外部境界はN/A: I/Oなし。管理判定UT-020と初回観測判定UT-023へ混入しない。候補Source／Test接続と正式Not Runを分け、保存・認可・配送成立は既存IT／STへ残す。

初回義務は定義へ接続したが、実行Passとは区別する。

DefinitionとDetailの現行Relation集合の照合は未完了である。Definition由来の成立条件とDetail由来の具体的観測条件の区別を、現在の接続先と再照合する。

## Checklist

- [x] 対象工程の全Canonical IDを一件以上処置した
- [x] 各Source固有の成功、境界、失敗、Riskおよび観測不能を分析した
- [x] 表題や共通定型句ではなくSource固有の検証義務を記録した
- [x] 意味の近い義務を統合してもSource固有条件を失っていない
- [x] 各Sourceと検証目標、試験段階およびLocal Itemを接続した
- [x] 必要検証義務を既存Local ItemやTestから逆算していない
- [x] Required／Definedの集合差、Level不一致およびRelation不明を評価した
- [x] 上流の未確認事項をUAT、OPEN義務または上流再開へ処置した
- [x] 現行Source、TestまたはEvidenceから検証義務を逆算していない
- [x] 未解決事項、判断者および再評価契機を明示した
