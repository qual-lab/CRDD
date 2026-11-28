# Component／責務モデル

## 3モデル分離の現在境界 — 2026-11-12

旧domain-modelのSourceは[文書モデル](Details/document-model/01_Architecture.md)・[実行モデル](Details/execution-model/01_Architecture.md)・[構成モデル](Details/configuration-model/01_Architecture.md)へ分離する。型を含むモデル間直接依存は0とし、既存Consumerが必要な値を明示投影する。保存Path・Schema・Lock・CAS・既存の失敗／回復契約は変更しない。旧Domain表記は内容に応じてこの3 Ownerへ対応し、共通Packageや互換Facadeを意味しない。移管は限定確認中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。

## Core独立の責務差分 — 2026-10-27

業務計画の正本はCRDD文書、計画とTask分解はCaller、渡されたTaskの実行調整はCoordinatorとする。Domainの実行依頼モデルを文書側Milestone／Roadmap／WBSモデルへ拡張しない。[用途境界](Details/execution-model/05_Runtime_Domain.md#document-and-execution-ownership)を参照する。

[Runtime Domain契約](Details/execution-model/05_Runtime_Domain.md)を目標Owner分担とする。Domainは定義・局所CRUDと共通保存、Coordinatorは選択・Claim／再試行の横断調停、Executorは単一試行を所有する。ExecutorはLibraryであり、新しい常駐Process・Queue・Domain Storeを持たない。既存DI／PA・AI Adapter・VC・Access Managementの技術責務は再実装しない。この差分は設計であり本番移管は未完了。

Workspace再編の状態Owner・所有禁止・依存方向は[横断契約§3](Details/coordinator/05_Workspace.md#3-packageの責務と依存方向)へ接続する。物理統合後は単一CoordinatorがWorkspace・Task・採用判断と単発Executionを別責務として所有する。Git操作はVersion Control、隔離資源の技術操作はDocker Isolationが所有する。以下の旧構成のCandidate Store・Workbench専用AI処理・二Package図は移行元の比較対象であり、現行構成や新版の検証根拠ではない。

Status: Candidate (v0.22 responsibility reorganization)
Owner: Qual-Lab
Last Updated: 2026-10-11

独立Trust評価器と汎用Trust Policy管理は現在の製品要求・開発残件から外す。導入時は既存Ownerの確認結果・公開根拠・未確認範囲を分けて人間が判断する。既存の内容同一性・認可・隔離・品質確認を維持し、一つの成功を全体信頼や実行許可へ広げない。

## 1. この成果物が所有すること

18件のArchitecture定義を、共同してシステムを成立させるComponentと責務の関係として統合する。個別契約の詳細は各[Architecture定義](01_Architecture.md#architecture定義台帳)が正本であり、本書はComponent間の関係、状態Owner、所有禁止およびQualityが検証単位を選ぶためのまとまりを所有する。

## 2. 全体ブロック図

```text
                        利用者／Chat Agent／Coding Agent
                                      │
                   ┌──────────────────┼──────────────────┐
                   ▼                  ▼                  ▼
          ┌ 公開入口 ───────┐ ┌ 接続・利用範囲 ┐ ┌ 利用能力 ──────┐
          │ MCP／CLI搬送    │ │ 現在認可・     │ │ Tool発見／     │
          │ 意味を変えない  │ │ 許可集合解決   │ │ Model構成      │
          └────────┬────────┘ └────────┬───────┘ └────────┬───────┘
                   └──────────────────┼──────────────────┘
                                      ▼
                         ┌ Project Application ──────────┐
                         │ Project実行／判断待ち／取消   │
                         │ Recovery／結果                │
                         └───────────┬───────────────────┘
                                     │
                    ┌────────────────┼─────────────────┐
                    ▼                ▼                 ▼
            ┌ 状態投影 ────┐ ┌ 実行境界 ─────┐ ┌ 運用Context ───┐
            │ Project／    │ │ 実行事実取得  │ │ Meeting候補    │
            │ Portfolio    │ │ 境界診断      │ │ 正本への引渡し │
            └──────┬───────┘ └───────┬────────┘ └───────┬────────┘
                   └─────────────────┼──────────────────┘
                                     ▼
                     ┌ Repository／Runtime基盤 ─────────┐
                     │ Binding／Runtime Data Lifecycle  │
                     └──────────────────────────────────┘

   横断して守る責務
   ├─ Artifact Trust                 ├─ 外部情報Lifecycle
   ├─ 時点と出所                     ├─ 公式素材の権利
   ├─ 契約移行と利用側閉包           ├─ 変更・品質閉包
   └─ 機械検査と文書検査
```

箱は同じ状態Ownerと責務境界を持つ論理Component、矢印は許可された要求または情報の流れを表す。横断責務は上位Controllerではなく、対象Componentが公開した契約と根拠を固有Authorityを増やさず評価する。

## 3. Component責務表

| Component | 含むArchitecture定義 | 状態Owner | 所有すること | 所有しないこと |
|---|---|---|---|---|
| 公開入口 | [公開Transportの意味同一性](Definitions/ARCH-000012/architecture_definition.md) | MCP／CLI Transport Adapter | decode／encode、接続、Application Contractへの搬送 | 業務意味、Provider実行、Authority追加 |
| 利用範囲・接続管理 | [接続主体・管理権限とリポジトリの集約](Definitions/ARCH-000013/architecture_definition.md) | アクセス管理: 現在の利用者・ロール・外部紐付け・登録状態。Server: セッション・OAuth・Gitホスト連携。ドメインモデル: 認可済みContextの集約 | 現在の管理権限と本人のGitホスト上の実効権限を分離し、許可済み対象だけを集約する | 汎用ID管理、Gitホストの権限設定、リポジトリ内部ACL、Taskの進行・取消 |
| 利用能力 | [Tool CapabilityとAIモデル構成](Definitions/ARCH-000010/architecture_definition.md) | Capability Registry、Model Configuration Resolver | Tool候補、構成検証、選択理由 | Tool実行、利用可能性の捏造 |
| Project Application | [Project実行](Definitions/ARCH-000004/architecture_definition.md) | Coordinator内Task／Objective | Objective／Task、判断待ち、取消、Recovery、結果 | Provider選定、Transport、OS操作、人間判断 |
| Project状態投影／受入判断記録 | [Project・Portfolio状態投影と受入判断記録](Definitions/ARCH-000005/architecture_definition.md) | Project Management Projection<br>Objective／Milestone Acceptance Decision Record | 投影: 正本を変えない現在状態・比較View<br>判断記録: Project運営者が明示したObjective／Milestoneの受入・差戻し・判断待ちの限定記録 | 投影: 受入判断の記録、その他の正本更新、優先順位の自動決定<br>判断記録: Task作成、Provider Effect、下位完了からの上位受入推定、読取りProjectionからのAuthority生成 |
| 実行観測 | [実行事実と評価候補の取得](Definitions/ARCH-000007/architecture_definition.md)<br>[実行境界の診断](Definitions/ARCH-000008/architecture_definition.md)<br>[実行事実の記録](Definitions/ARCH-000018/architecture_definition.md) | 実行記録Writer／Store、読取りProjection、Platform Access診断Port | Canonical記録、不変公開、欠測を保つ事実取得、境界別診断 | Task更新、Provider実行、修復、評価採用 |
| 運用Context | [Topic・Meeting Lifecycleと正本への引渡し](Definitions/ARCH-000006/architecture_definition.md) | Project Operation Context | Topic／Meeting CRUD、Outcome処置、Action移管、Relation整合、安全な削除 | Meeting本文の意味決定、自動採用、正当な履歴の物理削除 |
| Repository／Runtime基盤 | [Repository境界とBinding](Definitions/ARCH-000009/architecture_definition.md)<br>[Runtime Dataの配置・保持・清掃](Definitions/ARCH-000011/architecture_definition.md) | Binding Resolver、Runtime Data Contract | Root／Identity／Binding、配置・保持・清掃 | Tool選択、任意Path書込み、由来不明残存の削除 |
| Trust | [実行物の確認根拠と導入判断](Definitions/ARCH-000014/architecture_definition.md)<br>[公式素材の権利・用途確認](Definitions/ARCH-000017/architecture_definition.md) | 既存の確認Ownerと導入責任者、素材収載判断 | 完全性・Publisher・利用者Policy・権利記録 | 利用者に代わる信頼判断、法的判断自動化 |
| 外部情報 | [外部送信・結果帰還・候補採用](Definitions/ARCH-000015/architecture_definition.md) | External Information Boundary | 送信同意、最小化、相関、候補隔離、採否 | 送信同意からの採用権限生成 |
| 時点と出所 | [過去情報と現在有効な意図](Definitions/ARCH-000016/architecture_definition.md) | Context Provenance Resolver | 出所、時点、対象改訂版、有効性分類 | 履歴からの現在方針採用 |
| 変更・品質 | [契約移行と利用側閉包](Definitions/ARCH-000002/architecture_definition.md)<br>[変更・監査・試験・品質の閉包](Definitions/ARCH-000003/architecture_definition.md) | Consumer Closure契約、Quality Center | 利用側集合、同じ改訂版の是正・Evidence・Gate統合 | 各Consumer処理、リスク受容、Release判断 |
| 検査 | [機械検査と文書検査](Definitions/ARCH-000001/architecture_definition.md) | Checker CoreとCRDD現行Profile | 決定論的検査、意味レビューへの案内 | 意味採否、独立レビュー、工程移行判断 |

## 4. 依存方向

```text
利用者入口
  Workbench Server ／ MCP Server ／ 運用CLI
      │               │
      │ 編成要求      └── 認可済みの機能とドメインAPI
      ▼
  Coordinator（単一Package）
    Task／Objective
      │ 同Package内の実行呼出し
      ▼
    Execution ◀── 単発実行の入口
      │ Provider固有契約
      ▼
  AI Adapter

用途を限定して利用する基盤
  Document Model        文書・成果物・Context・文書保存
  Execution Model       実行状態・判断・回復記録・単一保存
  Configuration Model   設定・宣言・設定保存
  Version Control       Root／Revision検証・明示Git操作
  Platform Access       OS固有のProcess／Filesystem保証
  Execution Intelligence 実行観測の記録・読取り

禁止: Coordinator内Execution → Task／Objectiveの値依存・業務状態の所有
禁止: Domain CRUD → Git Commit／Pushの自動発行
禁止: 評価・読取り → 業務Authorityの新規発行
```

意味を定義するCoreはAdapter、OS、外部Providerまたは特定Transportを参照しない。Applicationは必要な公開APIを直接呼び出せる。両者を混同して、Applicationの呼出しまで逆向きのPort注入へ変更しない。Adapterは交換契約を実装できるが、Coreの意味契約を再定義しない。

### v0.22で採用する実装Ownerと直接依存

次の表は論理責務を現行実装Ownerへ割り当てる。18 ARCH-IDの統合・増設や、一つのPackageへの全業務状態の集約を意味しない。Task／ObjectiveとExecutionは単一Coordinatorへ物理移管済みだが、保存統合・実境界・全体QAの完成は別に評価する。

| 実装Owner | 担当する論理責務 | 境界・所有禁止 |
|---|---|---|
| `workbench-server` | Browserの表示API、純粋CSR用データ、利用者操作と明示確認 | Browser向けRESTは維持する。共有専用の独立REST／Gatewayを所有しない。 |
| `mcp-server` | Machine向け搬送、単体stdio、共有OAuth付きHTTP、認可された共有操作 | SPEC-000011の入力範囲を無断拡張しない。共有認可はARCH-000013との共同契約である。 |
| `coordinator` | Task／Objectiveの編成・状態・判断記録・候補採用・再入場と、単発Execution・Review・取消 | 人間判断を自動生成しない。ExecutionはTask／Objective状態・候補採用を所有せず、Task／ObjectiveはProvider固有CLI・Docker資源の技術処置を所有しない。 |
| `ai-adapter` | Profile解決・管理、Provider別CLI／入力／出力／認証差 | 実行Authority、Docker資源、共通実行履歴Writerを所有しない。 |
| `document-model` | Artifact／Context／Topic／Meeting／品質確認結果の意味と文書CRUD | 設定・実行モデルへ型を含め直接依存せず、認可済み期待値をConsumerから受ける。 |
| `execution-model` | Objective／Task／Attempt／Queue／Workspace・Blocker・State／Historyと局所遷移・保存 | 設定取得・技術実行・Schedulingは所有せず、確定済み入力を検査する。 |
| `configuration-model` | 宣言・AI希望設定・Network Policy・Runtime設定と設定保存 | 他モデルへの依存や汎用保存Helperの配布は行わない。 |
| `access-management` | 利用者、ロール、外部主体の紐付け、リポジトリ登録、現在の管理認可 | 通信、Gitホスト上の権限、Task実行は所有しない。 |
| `execution-intelligence` | 用途非依存のExecution／Groupの記録・検索・欠測を保つ集計 | CoordinatorがCRDD IDと最終診断をmetadataへ投影する。品質評価・改善提案・Task状態は現EIの責務外。上位評価義務の成立は別に扱う。 |
| `version-control` | Root／Revisionの検証と明示されたGit操作 | Domainの保存をCommitへ自動変換しない。 |
| `platform-access` | OS固有のProcess・Filesystem・ACL・Protocol保証 | Nodeで成立する共通処理やCoordinatorの業務状態を移管しない。 |

現行実行の直接依存は、単一Coordinator内の `Task／Objective → Execution → AI Adapter` とする。Task側はExecutionが定義した通知関数を登録し、Executionが実行事実を通知する。通知は上位状態の更新完了や資源回収完了そのものではなく、各Ownerが確定した結果へ接続する。新しいEvent Bus、DIまたは汎用Port Frameworkは追加しない。

WorkbenchとMCPはServerの別の入口であり、認可済みの操作を専門パッケージへ直接接続する。WorkbenchからMCPを呼ばない。管理書込みはWorkbenchだけに公開する。[境界モデル](03_Boundary_and_Interface_Model.md#管理と鍵交換の公開境界)を参照する。

固定の管理分担はアクセス管理が所有する。Workbenchは現在認可で管理書込みを行い、MCPにその書込みを出さない。Serverは登録とGitホストでの本人の読み取り／書き込み権限を確認する。登録は公開を意味せず、解除でも本体は残る。ドメインモデルへ渡すのは認可済みの集合だけとする。[現行の管理APIと保存設計](Details/access-management/02_Management_State_and_API.md#管理の計数単位)を参照する。

### 初回Host設定の所有者

信頼端末で実行するServerの管理者CLIが、外部ログインと対話を所有する。アクセス管理は未初期化の確認、管理者と外部主体の紐付け、保存の確定を所有する。Workbench・MCPに初期化経路を置かない。詳しくは[管理者CLI](Details/workbench-server/01_Architecture.md#host-admin-cli)を参照する。

## 5. QAへ渡す検証単位

旧固定版の履歴: 固定8管理分担、登録解除・通常鍵3分岐の前回限定レビューは履歴として保持する。今回は承認済み初回Host設定をARCH-000013とAccess Management詳細から横断モデル・Workbench／MCP詳細へ候補伝播する。今回の固定12文書は契約・品質の限定独立再レビュー済み・全重大度の残指摘0で、前回Passを流用していない。Quality・Source・具体API／物理保存・本番接続は未完了。Architecture Ready・QA Handoff・実装／実E2E成立は主張しない。


| 検証候補 | 主な対象 | 反証すること | 適する粒度候補 |
|---|---|---|---|
| Component内部契約 | 状態Owner、判定、変換、不変条件 | 隣接責務やAuthorityの混入 | UT／Component |
| Port契約 | Coreと外部実装の交換値 | Canonical値の再解釈、unknownの正常化 | Contract／IT |
| 横断評価 | Trust、Provenance、Closure、Quality | 評価から業務Authorityが生えること | Component／IT |
| Public Application | TransportからCoordinator内Task／Objective | Transportごとの意味差、未接続操作 | IT／ST |
| Repository／Runtime基盤 | Root、Binding、Data Lifecycle | 別Root書込み、残存誤削除 | 実境界IT |

Qualityはこの表を試験ID台帳として使わず、各検証設計で対象ARCH定義、境界、状態および終了条件へ接続する。

## Checklist

- [x] 18 ARCH-IDの意味を維持し、論理責務と実装Ownerを区別した。
- [x] Coordinator内Task／ObjectiveからExecutionへの直接依存とExecution責務の単独利用を明示した。
- [x] Provider差、実行Authority、業務状態、記録Writerを分離した。
- [x] Browser RESTの維持と旧共有REST／Gatewayの撤去を区別した。
- [ ] OPEN: 詳細API・全利用側への伝播は段階3、固定設計の独立レビューは段階4で確認する。Source移管・実境界成立は未評価である。
