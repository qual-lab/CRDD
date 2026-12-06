# 配置／実行モデル

## 3モデル分離の現在境界 — 2026-11-12

旧domain-modelのSourceは[文書モデル](Details/document-model/01_Architecture.md)・[実行モデル](Details/execution-model/01_Architecture.md)・[構成モデル](Details/configuration-model/01_Architecture.md)へ分離する。型を含むモデル間直接依存は0とし、既存Consumerが必要な値を明示投影する。保存Path・Schema・Lock・CAS・既存の失敗／回復契約は変更しない。旧Domain表記は内容に応じてこの3 Ownerへ対応し、共通Packageや互換Facadeを意味しない。移管は限定確認中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。

## Core独立の配置条件 — 2026-10-27

定義の読み書きと状態照会のためにProvider認証・Docker起動を要求しない。Executorはライブラリであり、独立した常駐サービスではない。[分割保存](Details/execution-model/03_Repository_Storage.md#分割保存)への更新手続は[切替手順](../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)を参照する。新版は旧保存の有無を検査・変更・削除しない。既存データの処置は切替を担当する側の明示操作であり、この設計は許可を代替しない。

[Workspaceの配置契約](Details/coordinator/05_Workspace.md#4-配置とroot解決)によりTool Runtimeと製品Repositoryを分離する。単体起動は共有資格初期化を必須にせず、共有配置では各操作を現在認可する。WorkbenchとMCPは独立Processで同じPackage APIを使い、共通Memory QueueやMCP常時起動を仮定しない。製品固有状態は対象Repositoryへ保持。linked worktreeからも所属Repositoryを検証し、Tool Runtimeやnested worktree配下へ暗黙保存しない。Multi-host共有排他は対象外。

Status: Candidate (v0.22 responsibility reorganization)
Owner: Qual-Lab
Last Updated: 2026-10-11

旧固定版の履歴: 固定8管理分担、登録解除・通常鍵3分岐の前回限定レビューは履歴として保持する。今回は承認済み初回Host設定をARCH-000013とAccess Management詳細から横断モデル・Workbench／MCP詳細へ候補伝播する。今回の固定12文書は契約・品質の限定独立再レビュー済み・全重大度の残指摘0で、前回Passを流用していない。Quality・Source・具体API／物理保存・本番接続は未完了。Architecture Ready・QA Handoff・実装／実E2E成立は主張しない。

現在の提示先は通常Workbenchと初回／Host交換端末に固定し、Package改名や初回接続確認のために保存Root・Process・Serverを追加しない。初回確認用接続の配置・Protocol・通常認証への移行は詳細設計OPEN。今回配置差分は限定再レビュー済み（最小鍵提示方式の伝播差分、全重大度0）。

## 1. この成果物が所有すること

Canonical責務を実行時に分離する論理単位、Resource、並行性および終了条件を示す。特定OS、既存Folder、Process数またはFrameworkは、UI／SPECから確定しない限り固定しない。

## 2. 論理配置図

```text
┌─ Client Surface ─────────────────────────────────────────────┐
│ Human / Chat Agent / Coding Agent / Workbench候補            │
└─────────────────────────┬────────────────────────────────────┘
                          ▼
┌─ Transport Boundary ─────────────────────────────────────────┐
│ MCP / CLI Adapter                                            │
└─────────────────────────┬────────────────────────────────────┘
                          ▼
┌─ Application Runtime ─────────────────────────────────────────┐
│ Public Application Contract                                  │
│ Coordinator内Task／Objective / Projection / Acceptance Decision│
└──────────────┬──────────────────────┬─────────────────────────┘
               ▼                      ▼
┌─ Execution Boundary ────────┐  ┌─ Data Boundary ──────────────┐
│ Execution Port              │  │ Repository-local Runtime Data│
│ Provider／Process Adapter   │  │ OS-managed Runtime Data      │
└──────────────┬──────────────┘  └──────────────┬───────────────┘
               ▼                                ▼
┌─ External / Platform Boundary ────────────────────────────────┐
│ AI Provider / OS / Process / Container / Filesystem / Network│
└───────────────────────────────────────────────────────────────┘
```

各箱は別Processを意味しない。別Process化の要否は、Trust境界、Failure Isolation、並行性、Resource Owner、資格情報、配置先または独立更新の必要性から決める。図のWorkbench候補は採用済みWorkbench Serverへ、Task／ObjectiveとExecutionの実装Ownerは単一Coordinatorへ具体化する。公開SurfaceはWorkbench ServerとMCP Serverの二系統であり、CLIは運用入口として維持するが第三のServer Runtimeを新設しない。

### Localと共有配置

単体は信頼できる個人PCでWorkbenchとローカルMCP（stdio）を使う。共有は同じServerのWorkbenchとOAuth付きMCP HTTPを使う。単体のHTTPではMCPを公開しない。廃止した接続鍵や公開範囲に依存する配置例は現行の起動条件ではない。

| 配置形態 | 公開入口 | 内部接続 | 検証・未評価の境界 |
|---|---|---|---|
| Repository単体Local | Workbench、Repository単体MCP／CLI | 検証済みRootの能力を利用する。共有Serverの設定は不要である。 | Rootと書込み範囲、取消・終了を確認する。 |
| 共有モード | Workbenchの外部ログイン、MCPの共有HTTP OAuth | 同じServerで現在認可を判定し、対象を専門Ownerへ直接渡す。 | 管理書込みはWorkbenchのみ。内容はGitホスト上の本人の実効権限を使う。 |
| Linux等の共有Host | 同じServerのWorkbenchとMCP HTTP | リバースプロキシとHTTPSで公開する。 | Linux実配置、証明書運用、特定Proxyをloopbackや模擬Headerで確認済みとしない。 |


共有専用の独立RESTサービスやGatewayは設けない。共有CRDD ServerのWorkbench・MCPと内部機能が、認可・Origin・TLS境界・各操作・終了保証を所有する。共有HostへのRepository自動Deploy／Clone／Backup機能は追加しない。

単体／共有は起動時に明示選択し、設定済みであることだけで自動切替しない。単体は起動Repository一つを扱い、MCPは標準入出力に限る。共有はMCPのHTTP要求をOAuthと現在認可で照合し、許可された集合を扱う。初回Host設定と管理者の紐付け復旧はローカルHostの明示操作に限る。`--shared`や設定Fileの存在を開始許可・Host Authority・自動初期化の根拠にしない。外部ログインとOAuthの通信はServer、確認済み主体・管理状態はアクセス管理が所有する。保存Root・秘密保護は既存契約を維持する。

現行CoordinatorはTask／Objective管理と単発Executionを同じPackageへ統合する。Provider差はAI Adapter、実Docker資源の技術操作・回収はDocker Isolation、OS固有保証はPlatform Accessが所有する。Docker CLIを使うことだけで全処理をNativeへ移管しない。通常実行の署名依存は撤去済みであり、必要な成果物同一性の確認と各Toolの実行・試験環境を区別する。

### 初回Host設定の配置制約

| 利用形態 | 初回設定の扱い |
|---|---|
| 単体Repository | 外部ログイン不要。起動だけで共有Serverの保存領域や初期ユーザーを作らない |
| ローカルHostの明示初期化 | 既存OSユーザー管理Root／Pathを検証し、双方未初期化確認からAccess Managementへ接続する候補 |
| 同一／別Process Workbench | Host操作の案内だけ。初期化・初期SecretのWorkbench搬送をBackendで実行しない |
| MCP・Remote Client・自動起動 | 初期化・状態照会は非公開。未初期化を別Root・単体fallbackで回避しない |

論理OwnerやPackage改名を理由に秘密値をRepositoryへ移動しない。具体保存Schema・Root準備・atomic publication・公開入口・Source接続は未完了で、配置候補から本番成立を推定しない。

## 3. 実行単位とResource

| 論理単位 | 主なResource | 並行性の境界 | 終了条件 |
|---|---|---|---|
| Transport Session | connection、request stream | Session／Request | response完了、connection cleanup |
| Project Task | Task state、decision wait、cancel token | Project／Task／Generation | resultまたはRecovery義務の確定 |
| Execution Attempt | child process／provider request／container | Attempt、Provider、外部Resource | process／request終了と結果搬送 |
| Projection Query | Source snapshot、coverage | Query／snapshot | 同じ観測時点の結果返却 |
| Acceptance Decision Operation | 対象Identity、根拠Revision、明示判断 | Objective／Milestone／判断者 | 受入・差戻し・判断待ちの限定記録またはEffect 0 |
| 接続認可Query | 現在主体、登録済み対象、本人のGitホストでの実効権限 | 要求単位 | 許可された集合だけを返す。接続の終了は通信側が確認する |
| 認可済みFederation Query | 許可済みRepository集合、Source snapshot、Coverage | Query／対象集合 | Domain Modelが根拠と不完全性を返す。管理権限から内容閲覧を生成しない |
| 通常管理Operation | 利用者の予定ロール・現在ロール、対象ID、リポジトリ登録／解除 | Workbenchの管理セッションと現在の操作別認可 | 更新・公開可否・開始済み実行の停止を分ける。登録は内容を公開せず、解除でも本体は保持する |
| 初回Host設定 | 検証済みの外部主体、確定した管理領域 | 信頼端末での明示操作と未初期化確認 | 既存・不明な状態を上書きせず、保存を確定できたときだけ完了とする。 |
| 新規資格発行Operation | 既存対象userId、発行・記録・提示結果 | 操作／対象userId／同一Process Workbenchの現行administrator | 操作administrator画面へ一度提示し、本人受領は観測しない。旧失効0・交換Recoveryなし。提示失敗だけで確定発行を不明化しない |
| 独立失効Operation | exact対象資格IdentityとuserIdへの結合、失効結果 | 操作／資格Identity／同一Process Workbenchの現行administrator | 確定した失効資格の後続要求を拒否、不明は既知状態と確認先を返す。範囲拡大・新発行・Secret・交換再入場0、Task取消非証明 |
| External Information Request | consent scope、payload、returned candidate | Request Identity | 候補隔離または採否への引渡し |
| Runtime Data Operation | lease、lock、temporary artifact | Owner／Repository Root | publish、cleanupまたはRecovery記録 |
| Verification Run | fixed revision、test resource、evidence | Run／test class | 全対象終了、未実施範囲の記録 |

## 4. 段階的な結合単位

```text
Port／Adapterと一つの実境界
        ↓
Coreと隣接Port
        ↓
状態・Identity・Authorityが続く一つ先のComponent
        ↓
公開Application Contractまで
        ↓
複数Capabilityを通すSystem Test／E2E
```

| 段階 | 主な目的 | 対象境界 |
|---|---|---|
| L0 Component | 判定・変換・不変条件 | 状態遷移、構成検証、相関判定 |
| L1 実境界 | 外部APIの実際の意味 | Process起動・終了、Docker lifecycle、Git Root検証 |
| L2 隣接結合 | 値と終了条件の受渡し | Runtime→Execution Port→Process Adapter |
| L3 Application | 公開操作の接続 | Transport→Application→Result／Recovery |
| L4 System | Capability間の共同成立 | 署名済み経路、Federation＋Projection |

一段または二段で原因を局所化できるようにし、L1／L2不足を最終E2Eで初めて発見しない。L4をすべての変更で機械的に実行せず、変更した意味と残る不確実性から選ぶ。

## 5. Reality Auditへの引渡し

Canonical Architectureが独立レビューで閉じた後に、次を照合する。照合で見つかった差はCanonical設計を実装都合で上書きせず、実装不足、成立済み能力、上流不足または設計変更候補へ分類する。

| 照合対象 | 確認すること | 参照先 |
|---|---|---|
| Coordinator | Task／ObjectiveのApplication Contract・状態・回復と、ExecutionのProvider編成・取消・技術回復を責務分離して照合 | [Execution](Details/coordinator/01_Architecture.md)、[Task／Objective](Details/coordinator/03_Task_Architecture.md) |
| MCP／CLI | Transport parity、接続Lifecycle | [MCP](./Details/mcp-server/01_Architecture.md) |
| Execution Intelligence | 実行事実の生成・保存と読取りPort | [実行知](Details/execution-intelligence/01_Architecture.md) |
| Platform Access | OS／Process／Containerの意味、診断、回復 | [Platform Access](Details/platform-access/01_Architecture.md) |
| Version Control | Root検証、Binding、差替え可能なPort | [Version Control](Details/version-control/01_Architecture.md) |
| 旧Artifact Signing（廃止） | 専用Package・署名機能は廃止。通常Runtimeの配置要素ではない | [署名Packageの退役案内](Details/artifact-signing/01_Architecture.md) |
| Checker | Generic Core、現行Profile、終了・回帰 | [Checker](Details/checker/01_Architecture.md) |
| 共有Serverの認可／Context操作 | 現在認可、横断表示、候補Lifecycle | [Access Management](Details/access-management/01_Architecture.md)、[文書モデル](Details/document-model/01_Architecture.md)、[実行モデル](Details/execution-model/01_Architecture.md)、[構成モデル](Details/configuration-model/01_Architecture.md)、[Context操作](Details/document-model/02_Activity_Context.md) |
| Source／Tests | Canonical責務との対応、未実装、旧Owner残存 | `40_Develop/**`、`template/tools/**`、`07_Quality/**` |


## 6. Qualityへの引渡し


- 実行単位ごとにResource Owner、並行性、timeout、取消、cleanup、Recoveryを確認する。
- L1の実境界確認とL2のLifecycle結合を、最終E2E前のIntegration Testへ含める。
- Acceptance DecisionはProjection Queryと別実行単位として、明示Authority、限定書込み、非推定、Task／Provider Effect 0をL0からL3まで段階確認する。
- 同じProcessやstreamを複数役割で使う場合、役割ごとの所有者と終了条件を反証する。
- OS／Runtime／外部CLIのVersion差は、危険な意味変化を検出して停止する。無関係なHash差やVersion差だけで恒久拒否しない。
- Physical deploymentが未確定な箇所は未確認として保持し、CanonicalなProcess数や配置を捏造しない。

## Checklist

- [x] 論理Component、PackageとProcess配置を区別した。
- [x] 二つの公開Serverと運用CLIを区別し、Shared Serverを配置形態として扱った。
- [x] 同一Processと別Processの共有接続・認可境界を明示した。
- [x] Linux・TLS実運用の未評価を既存Local試験で代替していない。
- [ ] OPEN: 詳細配置・設定・配布入口の対応は段階3、設計レビューは段階4、移管後の実境界確認は段階6／7に残る。
