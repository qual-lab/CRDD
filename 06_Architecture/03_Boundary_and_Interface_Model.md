# 境界／Interfaceモデル

## 3モデル分離の現在境界 — 2026-11-12

旧domain-modelのSourceは[文書モデル](Details/document-model/01_Architecture.md)・[実行モデル](Details/execution-model/01_Architecture.md)・[構成モデル](Details/configuration-model/01_Architecture.md)へ分離する。型を含むモデル間直接依存は0とし、既存Consumerが必要な値を明示投影する。保存Path・Schema・Lock・CAS・既存の失敗／回復契約は変更しない。旧Domain表記は内容に応じてこの3 Ownerへ対応し、共通Packageや互換Facadeを意味しない。移管は限定確認中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。

## Core APIの境界 — 2026-10-27

[API入出力正本](Details/execution-model/05_Runtime_Domain.md#runtime-domain-api)に従い、検証済みRootと現在の内容認可を区別する。定義編集は全体CASと対象定義Hashを照合し、技術実行状態・Authority・cleanup・受領は入力不可とする。Contextは信頼したHost構成からだけ渡し、HTTP／MCPのJSONから再構成しない。Core状態照会でDocker／Providerを起動せず、Coreと任意実行を同じ公開成功にまとめない。

Workspace新方式の情報境界は[DI共通隔離方針](Details/docker-isolation/01_Architecture.md#workspace-isolation-policy)へ接続する。開発用`.env`の読取りリスクを受容し、本番Secretは通常開発環境へ置かない。Direct／Candidateで同じ安全原則を使うが、用途別RW・Git／内部状態書込み禁止・認証保護・外部送信同意を維持する。全秘密fileの隠蔽や独自Secret管理は要求しない。

Workspace再編では[対象と権限の契約](Details/coordinator/05_Workspace.md#2-方式識別所有境界)を適用する。RepositoryとWorkspaceを相関し、既存の内容領域workspaceId(s)はcontentAreaId(s)へ意味を維持して改名する。閲覧許可をWorkspace操作許可へ転用しない。Workbench／MCPは専門APIへ直接接続する対等な入口で、通常AI実行はCoordinator内Task／Objectiveへ搬送する。具体API・保存Schemaは未決であり、既存通信の変更は未実施。

Status: Candidate (v0.22 responsibility reorganization)
Owner: Qual-Lab
Last Updated: 2026-10-11

旧固定版の履歴: 固定8管理分担、登録解除・通常鍵3分岐の前回限定レビューは履歴として保持する。今回は承認済み初回Host設定をARCH-000013とAccess Management詳細から横断モデル・Workbench／MCP詳細へ候補伝播する。今回の固定12文書は契約・品質の限定独立再レビュー済み・全重大度の残指摘0で、前回Passを流用していない。Quality・Source・具体API／物理保存・本番接続は未完了。Architecture Ready・QA Handoff・実装／実E2E成立は主張しない。

移行前の記録: 通常の鍵提示と初回限定接続を区別して限定レビューした。この結果は外部ログイン・OAuthへ切り替えた現行版の合格根拠ではない。

独立Trust評価器と汎用Trust Policy管理は現在の製品要求・開発残件から外す。導入時は既存Ownerの確認結果・公開根拠・未確認範囲を分けて人間が判断する。既存の内容同一性・認可・隔離・品質確認を維持し、一つの成功を全体信頼や実行許可へ広げない。

## 1. この成果物が所有すること

Component間、外部System、Platform、Repository、Trust境界と、境界を越えるIdentity、State、Authority、Dataの意味を統合する。物理API名やfieldは実装・Schemaが所有し、本書は交換契約と越えてはならない意味境界を所有する。

## 2. 境界表

| 境界 | 呼出し側 | 受け側 | 越えるもの | 越えないもの | 不明時 |
|---|---|---|---|---|---|
| Public Transport | Human／Agent／Client | Public Application Contract | 検証済み入力、相関Identity、構造化結果 | Transport固有のAuthority、内部Path | Effect前に拒否 |
| 接続認可 | 確認済みの現在主体と対象 | Serverとアクセス管理 | 本人の紐付け、現在ロール、登録済みリポジトリ、本人のGitホスト実効権限 | 許可外の内容や対象の存在 | 観測不能を許可や不存在にしない |
| 認可済みContext集約 | Access Managementで許可された要求 | Domain Model | 認可済みRepository集合、Source、Coverage | Credential／Grantの解釈、管理権限からの内容閲覧 | 不完全性を保持し未許可Sourceを補完しない |
| 利用者・ロール・リポジトリ登録管理 | 現在の管理権限 | アクセス管理 | 予定ロール、対象ID、変更前後のロール、登録・解除 | 管理による内容権限の付与や一般ID管理 | 対象・現在認可・期待改訂が不明なら書き込まない |
| Project Execution | Application Contract | Coordinator内Task／Objective | Objective、Task操作、Human Input、取消 | Provider選択、OS操作 | 同じTaskを保持して停止 |
| Project Projection | 許可されたProject Source | Project Management Projection Port | Source、Currentness、Coverage、状態 | 正本変更Authority、受入判断Authority | unknown／partialのまま返す |
| Acceptance Decision | Project運営者の明示判断 | Objective／Milestone Acceptance Decision Port | 対象Identity、受入／差戻し／判断待ち | Task作成、Provider Effect、下位完了からの上位受入推定 | Effect 0で判断待ちを保持 |
| Execution Port | Coordinator内Task／Objective | Coordinator内Execution Adapter | exact Task、Capability、取消要求、結果 | Project状態の所有権 | Effect不明ならRecovery |
| Repository Binding | Runtime／Tool | Version Control Port | 開始Path、検証済みRoot、Repository Identity | commit必須性、別Root Authority | Effect 0 |
| Runtime Data | 各Runtime Component | Runtime Data Contract | Owner、用途、耐久性、Retention、Cleanup条件 | 任意Path、由来不明削除 | 保持して人間判断 |
| External Information | 内部候補 | 外部Provider／外部結果 | 許可済み最小情報、Request Identity、未信頼結果 | Secret、採用Authority | 送信0／候補隔離 |
| Platform | Port | OS／Process／Container／Filesystem | 必要Capability、要求、観測、終了結果 | handle取得だけの成功主張 | unknownで停止 |
| Trust／Rights | Artifact／素材候補 | Evaluator／決定権限者 | 出所、Hash、Publisher、用途、確認 | 利用者判断の自動代替 | 未承認 |

## 3. 型とPortの関係

```text
┌─ Transport Input ──────────────────────┐
│ encoded request / connection context   │
└──────────────────┬─────────────────────┘
                   │ decode・検証
                   ▼
┌─ Public Application Contract ──────────┐
│ Objective / Command / Query             │
│ Result / Stop Reason / Recovery Ref     │
└──────────────────┬─────────────────────┘
                   │ 意味を保持
                   ▼
┌─ Coordinator内Task／Objective ───────────────────────────────┐
│ Project／Task状態・判断待ち・上位再入場・限定受入判断記録     │
└───────┬─────────────────────────────┬────────────────────────┘
        │ 同Package内Execution呼出し          │ 上位状態の保存／照会
        ▼                            ▼
  Coordinator内Execution           Domain API／Store
  実行・Review・取消・資源終了      各Ownerの意味を維持
        │                            ▲
        │ Provider固有契約           │ 明示判断だけを記録
        ▼                            │
  AI Adapter                      Project運営者

Executionが定義する通知関数をTask／Objectiveが登録する。
下位の通知から上位判断・状態確定・cleanup成立を推定しない。
```

`implements`は交換契約の実装候補を示すが、Adapter名や既存FolderをCanonical Componentの根拠にしない。図は現行の責務境界を示し、実装Ownerは単一Coordinatorである。Task／Objectiveが同PackageのExecutionを直接呼び出し、Executionが定義する通知関数を登録する。ExecutionからTask／Objectiveへの逆依存や、上位が所有するPort型を下位へ注入するFrameworkは追加しない。

### 公開入口と共有Serverの境界

| 経路 | 境界を受け持つOwner | 維持する条件 |
|---|---|---|
| Browser → Workbench Server | Workbench表示API | Browser向けREST、認証・入力検証、Process限定操作確認を維持する。 |
| Workbench／共有MCP → 現在認可と専門処理 | Server・アクセス管理・専門Owner | ログインまたはOAuthで確認した主体から操作ごとの許可を求める。Workbenchの管理書込みをMCPへ迂回しない。 |
| AI／Machine → MCP Server | Serverの通信・認可 | 単体はstdio、共有はHTTPとOAuth。管理書込みは公開せず、認可済みの対象だけを処理する。 |
| 信頼端末の管理者CLI → アクセス管理 | Server・アクセス管理 | 検証済み外部主体による初期化・再紐付けのみ。 |
| Repository単体利用 | 検証済みRepository Rootと各能力 | 共有Serverの設定・外部ログインを要求しない。Rootが不明ならEffect前に停止する。 |

共有配置はWorkbench／MCPと内部Capabilityの配置形態であり、新しい公開Serverや自動Repository Deployを追加しない。Remote境界で認可・現在状態が不明な場合は操作を停止し、未許可Sourceの存在・Identityを開示しない。撤去対象が現在提供する操作・認可・終了保証を新経路へ対応付けるまで、置換済みと表示しない。

### 管理と鍵交換の公開境界

現行の管理書込みは、外部ログイン後にWorkbenchで開いた管理セッションだけで受け付ける。操作ごとに現在のロール、対象、期待改訂を確認する。managerはadministratorの表示名とロールを変更できない。登録により内容を自動公開せず、登録解除でもリポジトリ本体は保持する。詳しくは[アクセス管理の公開境界](Details/access-management/01_Architecture.md#public-surface-closure)を参照する。

旧接続鍵・鍵交換は退役済みで、この見出しは既存参照のため残す。旧契約は[変更記録](../99_Roadmap/Changes/CHG-000082/change.md)で追跡する。

### 初回Host設定の境界

Serverの管理者CLIが外部本人確認を行い、アクセス管理には検証済みの発行者と主体を渡す。新規初期化は正本と未確定材料の不存在を確認できた場合に限る。既存の管理者との再紐付けは別の明示操作とする。WebやMCPには初期化を公開しない。詳しくは[管理者CLI](Details/workbench-server/01_Architecture.md#host-admin-cli)を参照する。

## 4. 主要なブロック間シーケンス

### Task受付から完了または回復まで

```text
利用者        Transport       Coordinator Task／Objective   Coordinator Execution   Runtime Data
  │               │                 │                    │                  │
  │ Objective     │                 │                    │                  │
  ├──────────────>│ decode/validate │                    │                  │
  │               ├────────────────>│ Taskを受付         │                  │
  │               │                 ├── intent保存 ────────────────────────>│
  │               │                 ├─ exact Task ──────>│                  │
  │               │                 │                    ├─ 実行Effect       │
  │               │                 │                    ├─ 結果/unknown ───>│
  │               │                 │<──── 結果／停止理由／Recovery ────────┤
  │               │<────────────────┤ 状態を確定         │                  │
  │<──────────────┤ 構造化結果      │                    │                  │
```

### 外部送信と候補採用

```text
内部候補  →  同意範囲確認  →  最小化送信  →  外部結果
   │              │                              │
   │              └ invalid / unknown → Effect 0 │
   │                                             ▼
   └──────── 元Request Identity照合 ← 未信頼候補として帰還
                                  │
                     exact ───────┴────── missing / ambiguous
                       │                          │
                  人間の採否                   隔離
```

## 5. Schema責務

| 情報 | Canonical Owner | Writer | Reader | 所有禁止 |
|---|---|---|---|---|
| Project／Task状態 | Coordinator内Task／Objective | Coordinator内Task／Objective | Projection、Transport | Adapterによる状態生成 |
| Objective／Milestone受入判断 | Objective／Milestone Acceptance Decision Record | Acceptance Decision Port | Coordinator内Task／Objective、Projection | Projectionからの書込み、Task作成、Provider Effect、下位完了からの推定 |
| Public Result | Public Application Contract | Coordinator内Task／Objectiveの結果変換 | Transport、Client | Transport固有意味の追加 |
| 利用者・ロール・リポジトリ登録 | アクセス管理 | 現在認可された管理主体 | 管理操作と内容認可を独立に判定 | 登録からの公開、管理からの内容取得、解除による本体削除 |
| 要求毎の認可済みRepository集合 | Access Managementの認可Query | 非該当（現在状態から要求毎に解決） | Domain Model | 永続Grant化、旧権限固定、DomainによるCredential／Grant解釈と権限再生成 |
| Repository Binding | Binding Resolver | 検証済みVersion Control Port | Runtime、Tool | Path文字列からの再構成 |
| Runtime Data Metadata | Runtime Data Contract | 各Ownerの限定Writer | Recovery、Cleanup | Tool固有Top-levelの無秩序追加 |
| 実行事実読取りProjection | 既存の実行事実Source | 現在責務の外側 | 実行記録読取りProjection | Projectionによる事実生成・保存、既存事実の再解釈 |
| External Candidate | External Information Boundary | Result Receiver | Human Decision、所有正本Adapter | 送信同意からの自動採用 |
| Trust Evaluation | 既存の確認Ownerと導入責任者 | 現在の確認結果と公開文書 | 独立評価ConsumerやPolicy APIの実装待ちは設けず、人間の導入判断へ案内する | Qual-Lab署名だけの一括信頼 |
| Quality State | Quality Center | 各検証結果の統合 | Release判断、Human | 単一試験からの全体Pass |

## 6. Qualityへの引渡し

- 登録解除の片側残存・観測不能から完了を生成しないこと、両除去完了から開始済み取消を推定しないことを反証する。
- 元発行IdentityとCredential ID、元処理の再観測と明示した別交換を境界越しにも区別し、現在認可なしの通常交換・秘密再表示・失効鍵の遅延表示を反証する。

交換の旧失効・新発行・結果記録・提示結果（本人受領は観測外）は別の観測事実とする。後続の提示・引渡し未確認だけで確定済み発行結果を不明へ戻さず、確定していない結果を成功・rollbackへ丸めない。新規発行と独立失効へ交換Recoveryを付けない。物理Schemaや新Storeは本モデルで決定しない。

- 各境界で発行、受理、Effect、完了、観測、耐久確定を別々に反証する。
- CanonicalなPath、Identity、StateをConsumerが再解釈しないことを確認する。
- 外部境界は最小Probeだけでなく、入力から終了後状態までのLifecycleを段階的に結合確認する。
- Transport parityは同じApplication Contractへ同じ意味が届くことを確認し、同じ文字列だけを比較しない。
- restricted、unknown、not_observed、blockedを成功や不存在へ畳まない。
- 現行Role変更・失効が後続要求へ反映され、三可視境界と管理／内容閲覧の分離がすべての入口で維持されることを確認する。
- 共有MCPでは、無資格・無効なOAuth資格・権限外を拒否し、一覧と直接呼出しの両方で管理書込みを公開しない。
- Project Management Projectionから受入判断の書込みAuthorityが生じず、SPEC-000006／SPEC-000007がAcceptance Decision Portへ到達できないことを確認する。
- Acceptance Decision PortはSPEC-000002の明示判断だけを記録し、Task作成・Provider Effect・下位完了からの上位受入推定を行わないことを確認する。

## Checklist

- [x] 交換値、Authority、状態Ownerと実装の直接依存を区別した。
- [x] 同一Processの内部呼出しと別ProcessのMCP境界でも認可を維持した。
- [x] 単体stdioと共有HTTP OAuthの公開境界を区別した。
- [x] Browser向けRESTと廃止した独立共有REST／Gatewayを区別した。
- [x] 9 Role分担行と内容認可、Host交換2操作・MCP鍵非公開を分けた。
- [ ] OPEN: 各公開操作・Callback・取消・終了後条件の詳細対応は段階3、固定設計の独立レビューは段階4で確認する。
