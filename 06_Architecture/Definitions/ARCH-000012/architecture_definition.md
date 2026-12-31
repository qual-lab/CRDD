# 公開Transportの意味同一性のArchitecture定義

成果物種別: Architecture定義
Architecture ID: `ARCH-000012`
状態: Canonical
維持責任者: Qual-Lab

## 1. 責務と境界

受付前／受付済／Effect前後の失敗／結果ありを入口間で同じ意味に保つ。Transport固有Schemaを公開意味契約として再定義しない。

| 区分 | 内容 |
|---|---|
| 状態Owner | 意味状態は専門Package。CRDD ServerのHTTP・MCPと運用CLIは搬送だけを所有する |
| 所有する責務 | decode／encode、接続Lifecycle、公開Application Contractへの搬送 |
| 所有しない責務 | 専門Package（Coordinator等）の意味契約、Authority追加、Provider実行 |
| 主な外部境界 | CLI、MCP stdio、localhost HTTP、Workbench表示API |

単体MCPはstdio、共有MCPはOAuth付きHTTPを提供する。共有の認可・非開示・TLS／OriginはARCH-000013との共同成立条件とし、単体の境界からRemote公開を派生させない。CRDD ServerのHTTPとMCPは別の公開入口で、各専門パッケージのAPIを利用する。Workbench UIはServerのHTTP入口だけへ接続する。独立した共有専用REST／Gatewayは追加しない。

## 2. UI観点の入力

| UI分析 | 守る利用者向けの約束 |
|---|---|
| [UI-000007](../../Analysis/UI-000007/architecture_analysis.md) | 入口をまたぐ共通依頼・結果 |

## 3. SPEC観点の入力

| SPEC分析 | 守る振る舞い契約 |
|---|---|
| [SPEC-000011](../../Analysis/SPEC-000011/architecture_analysis.md) | 複数入口で同じ依頼・結果契約を保つ |

## 4. 両観点の統合判断

入力ごとのState Owner、Authority、Effect、失敗およびLifecycleを次表で分ける。同じ責務に統合しても、読取り、分類、書込み、外部Effectまたは再接続を相互流用しない。

| 入力 | 観点 | State Owner | Authority | Effect／非該当 | Failure Boundary | Lifecycle |
|---|---|---|---|---|---|---|
| UI-000007 | UI | MCP／CLI Transport Adapter | UI契約はAuthorityを発行しない。利用者操作: 依頼する／結果を受け取る／別入口で続ける。 | UI契約はEffectを定義しない | 通信方式によって入力・権限判断・状態・結果の意味が変わる | 受付前／受付済み／作用前失敗／作用後失敗／結果あり / 入口→同じ公開要求→Runtime→同じ結果 /  |
| SPEC-000011 | SPEC | MCP／CLI Transport Adapter | 呼出し元の既存Authorityだけを搬送する。TransportはAuthorityを追加しない | Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。 | Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。 | [stdio／localhost HTTP入力] -> [同じApplication Request]  -> [同じ状態／結果／失敗分類] |

## 5. 構造と依存方向

```text
[Architecture Responsibility]
├─ UI-000007 (UI)
   受付前／受付済み／作用前失敗／作用後失敗／結果あり / 入口→同じ公開要求→Runtime→同じ結果 / 
└─ SPEC-000011 (SPEC)
   [stdio／localhost HTTP入力] -> [同じApplication Request]  -> [同じ状態／結果／失敗分類]
```

各入力はSibling contractであり、前の入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。UI契約は利用者へ認識・操作・Feedbackを提供するが、AuthorityやEffectを発行しない。

### CRDD Server共通入口の公開契約

HTTPとMCPは同じCRDD機能への別の公開入口とする。共通接続だけをCRDD Serverが所有し、認証・認可と業務規則・保存の正本は既存パッケージに残す。先行接続中の起動方式と公開経路は、既存の[Workbench](../../Details/workbench-server/01_Architecture.md)と[MCP](../../Details/mcp-server/01_Architecture.md)の契約を維持する。

`service/` は通信形式に依存しない機能別の接続を担当する。同じ操作はHTTPとMCPから同じ実装に接続し、機能を両方へ一律に公開することまでは要求しない。HTTP応答の構築と型はServerが持ち、Workbench固有の受信・表示前検査は `workbench-ui` が持つ。

Workbenchの画面の設計を確かめる試験は、`40_Develop/workbench-ui/tests/`が持つ。
Builderとの分担は、[Design System Builderの設計書](../../Details/design-system-builder/01_Architecture.md#test-owners)に従う。

製品のコマンド起動は `./cli` が指す [`bin/crdd-server.ts`](../../../40_Develop/crdd-server/bin/crdd-server.ts) が受け付ける。パッケージのルートは [クライアント向け応答型](../../../40_Develop/crdd-server/src/index.ts) だけを公開する。MCPのToolは既存のMCP通信入口から利用する。HTTPおよびMCPの実装を直接インポートするパッケージ入口は設けない。

サーバーのSourceは `src/<責務>/<ファイル>` までとする。両通信方式は[実行操作の対象と権限](../../../40_Develop/crdd-server/src/session/access.ts)を共用し、[実行定義](../../../40_Develop/crdd-server/src/service/definition.ts)、[Task試行の受付・記録照会と実行管理](../../../40_Develop/crdd-server/src/service/attempt.ts)、[判断](../../../40_Develop/crdd-server/src/service/decision.ts)、[認可済みプロジェクト](../../../40_Develop/crdd-server/src/service/project-context.ts)の各所有元を直接使う。起動組立ては `app.ts`、Expressルート・操作別受付・Workbench静的配信・HTTP接続と取消は `transport/http.ts`、開発用のOpenAPIとSwagger UIは `transport/openapi.ts` が所有する。ブラウザーセッション・Git連携・管理の経路は `transport/catalog.ts` に置く。HTTP登録と外部認証の戻り先生成で同じ定義を参照し、外部認証の戻り先はGET専用でWorkbenchの経路型に含めない。ログイン・ログアウトとGit連携の処置は `session/api-session.ts` に置く。OpenAPIで公開する操作は、Express登録で使う操作行からHTTPメソッド、Path、説明、入出力および失敗の意味を取り出す。MCPに共通する操作の名前・説明・スキーマも操作表を参照する。OpenAPI側で操作別の契約を再定義せず、公開用の経路への結合と共有403の補足だけを行う。入力検査や認可は生成しない。MCPの共通受付・Tool配送は `transport/mcp.ts`、HTTPと標準入出力の搬送はそれぞれの入口、共有OAuthの発行と保存は `session/` が所有する。Workbenchが受信する応答の検査からServerの起動や保存処理へ実行依存しない。通信方式に固有の認可・取消・応答は各入口に残す。公開Subpathには物理配置を露出しない。

| 共通の内部操作 | 利用側と結果 |
|---|---|
| `inspectServerPublicOrigin` | 起動時の非秘密な公開Originを検査する。未指定はなし、不正は既存入口ごとの固定拒否。 |
| `readServerTransportConfiguration` | 起動Repositoryの固定設定ファイルだけを読み取る。明示不存在と境界不正・観測不能を区別する。 |
| `resolveTopicMeetingAccess` | 要求時の許可集合と指定Repositoryから、同じProjectの既存Topic／Meeting操作を構成する。新しい認可を発行せず、操作の構成時に保存しない。 |

共通操作は次の単位で対応させる。画面向けの集約とプロトコル固有の入力形式は入口で扱い、サービス側へ同じ操作を別名で作らない。

| 操作単位 | HTTP受付 | MCP受付 | 共通接続の所有者 |
|---|---|---|---|
| 実行定義 | リポジトリ直下の `/objectives`・`/tasks` とその個別リソース | Objective・Taskの一覧、登録、取得、更新、削除の個別Tool | `service/definition.ts`、ObjectiveとTaskの応答は `service/objective.ts`・`service/task.ts` |
| 調停・Task試行・判断 | Objectiveの開始・停止・再開・終了・進捗、Task配下の `/attempts`、リポジトリ配下の `/decisions`。ProjectはManifestで確定 | `crdd.start_objective`、`crdd.start_work_attempt` などの操作別Tool、判断の個別Tool | 受付・記録照会と実行管理の `service/attempt.ts`、`service/decision.ts` とCoordinator／実行モデル |
| AI履歴 | `GET /api/repositories/{repositoryId}/ai-history` と `/ai-history/{attemptId}` | `crdd.list_ai_history`・`crdd.get_ai_history` | `service/activity.ts` とCoordinator |
| 操作の履歴 | `GET /api/repositories/{repositoryId}/history` | `crdd.list_history` | 確定した操作の追記と照会は `service/history.ts`、保存は実行モデル |
| マイルストーン | `/api/repositories/{repositoryId}/milestones` の一覧・個別・現在 | 一覧と個別取得。現在は個別取得の `current` | `service/roadmap.ts` とDocument Model |
| Project | `/api/projects` と横断詳細 `/api/projects/{projectId}`、リポジトリ個別の `/context` | Project一覧・指定リポジトリの文脈取得 | `service/project-context.ts` とDocument Model |
| 作業領域（Workspace） | 一覧・作成・破棄・差分・マージは `/api/repositories/{repositoryId}/workspaces` と下位リソース。Workbenchも同じ入口を使う。個別取得・改名は `/workspaces/{workspaceId}`、変更一覧は `/workspaces/{workspaceId}/changes` を使い、保留は公開しない。作成確定は `201`、競合は `409`、操作結果未確定は `503` | `crdd.list_workspaces`、`crdd.delete_workspace` など、操作別のツール | `service/workspace.ts` とCoordinator |
| Topic／Meeting | `/api/repositories/{repositoryId}/topics`・`/meetings` のリソース別HTTP | Topic・Meetingの個別Tool | `service/topic.ts`・`service/meeting.ts`、共通の `session/access.ts`、Document Model |
| アクセス管理 | `GET /api/access/me`、`GET /api/users`、`GET /api/repositories`。管理書込みは短命の管理セッションを使うHTTPのみ | 本人の現在権限、管理権限で許可された利用者一覧・登録済みリポジトリ一覧。管理書込みなし | `session/access.ts` とAM |

Workbench内蔵の相談用RESTは提供しない。作業領域の編集はTaskの試行へ接続する。AI選定は `/api/repositories/{repositoryId}/ai-selection` のGET／PUTに残す。HEADはGETと同じ対象・認可を確認し、本文を返さない。セッション操作などブラウザー専用の経路をMCPに公開しない。入力とTool引数の検査は各受付に置く。

概要、記録、AI履歴は別々の資源から取得する。リポジトリ単位の `/ai-history` の結果は概要に含めない。入力と継続位置は各資源の契約に従う。記録の書込み結果は各操作の応答で返し、Meeting Outcomeの処置は `/treat` へのPOSTで開始する。改名前の入口やJSON形式に対する互換受付は設けない。

作業領域を明示するファイルツリー・差分・ステージ・解除・コミット・送信は、RESTとMCPで同じ操作とする。共有ではRESTと `crdd.push_workspace` が同じGit送信処理を使い、登録済みの `origin` に本人のGitホスト資格で送信する。単体ではRESTとMCPが同じ送信処理を使い、送信先を作業領域の同名の上流に固定する。RESTとWorkbenchは送信ごとの明示の確認を求め、MCPは1回の呼出しで送信する。MCPへ画面の選択状態は持ち込まない。横断のProject詳細、変更記録と所有成果物の画面用投影は、MCPの文脈・記録操作と区別する。

設定領域の実体観測とHTTP／MCPの内部受付は公開しない。CLIは [内部の起動本体](../../../40_Develop/crdd-server/src/app.ts) からHTTPおよびMCPへ接続する。Workbenchの表示前検査は [UIの応答検査](../../../40_Develop/workbench-ui/src/api/response.ts) が所有し、応答型はパッケージの型専用ルートからだけ参照する。Serverの `./browser` 公開は設けない。ReactとViteは `workbench-ui` が所有し、Serverは生成済みBundleのみ固定URLで配信する。

配布入口は [crdd-server](../../../template/tools/crdd-server.ts) に一本化する。単体は信頼できる個人PC向けに、`127.0.0.1` でHTTP API・Workbenchを提供し、`--mcp-stdio` 指定時だけMCPを標準入出力に接続する。共有では同じ待受に `/mcp` を追加し、OAuth認証とアクセス管理（AM）の現在認可を経て公式SDKへ渡す。共有の公開Originは両方未指定または同じHTTPS Originの場合だけ起動する。他のInterfaceを直接bindしない。

`--mcp-stdio` は単体でHTTP APIとWorkbenchを維持し、MCPを標準入出力にだけ接続する。標準出力はProtocol専用で、診断は標準エラーへ送る。stdin EOF・出力故障・終了シグナルでは進行中要求を既存契約に従って止め、同ProcessのHTTP待受も閉じる。共有とstdioは併用しない。各モードの利用手順と引数の一覧は[利用手順](../../../19_Workflows/04_MCP_Server.md)が所有する。

[開発確認](../../../19_Workflows/04_MCP_Server.md#開発確認)では、単体localhost起動で明示した場合だけHTTPのOpenAPIとSwagger UIを公開する。OpenAPIの `operationId` は `camelCase` とする。対応するMCPツールがある場合は、ツール名から `crdd.` を除き、例えば `crdd.get_task` を `getTask` にする。HTTPだけの操作にも同じ命名を使う。HEADは対応するGETの操作IDの先頭を大文字にして `head` を付ける（例：`headGetTask`）。MCPツール名自体は変更しない。操作IDは仕様書内で一意とし、URLや要求本文に含む同名の識別子とは区別する。通常・統合起動は既存の公開面を維持し、仕様書は実行・認可の正本にならない。固定Pathと同一Originの資産だけを返し、Swagger UIに操作送信・外部検証・資格保持を許可しない。MCP Inspectorは外部開発クライアントであり、製品の実行依存には含めない。

## 6. データ・状態・Interface

入力が共有するIdentityとDataの関係は、このArchitecture責務が管理する。ただしState Owner、AuthorityおよびEffectは入力単位で分け、責務全体へ一律に拡張しない。

| 入力 | State Owner | Authority | Effect／非該当 |
|---|---|---|---|
| UI-000007 | MCP／CLI Transport Adapter | UI契約はAuthorityを発行しない。利用者操作: 依頼する／結果を受け取る／別入口で続ける。 | UI契約はEffectを定義しない |
| SPEC-000011 | MCP／CLI Transport Adapter | 呼出し元の既存Authorityだけを搬送する。TransportはAuthorityを追加しない | Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。 |

公開Interfaceは入力IDと対応する契約を保持し、別入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。

## 7. 失敗・回復・観測

- UI-000007: 通信方式によって入力・権限判断・状態・結果の意味が変わる Effect: UI契約はEffectを定義しない
- SPEC-000011: Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。 Effect: Transport自体は意味を変更しない。下流Effectは同じApplication契約で制御する。

- 入力が固有Recoveryを定義しない場合、Architectureから追加しない。
- 結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める。

## 8. 品質・保護・運用

| 入力 | 保護する失敗境界 | 検証意図 |
|---|---|---|
| UI-000007 | 通信方式によって入力・権限判断・状態・結果の意味が変わる | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000011 | Transport固有値を意味契約へ混入せず、未対応入口を成立済みと表示しない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

共通品質を理由に、入力固有の失敗、非該当Effectまたは終了条件を一つの成功状態へまとめない。

### 未確認事項・人間判断・戻り条件

| 入力 | 継承する未確認事項 | 判断者 | 現在判定 | 再評価契機 |
|---|---|---|---|---|
| UI-000007 | REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 開発者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000011 | REQ-000052: 開発者が「stdioとHTTPで同じ意味の操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000052: プロジェクト運営者／PMが「入口が違っても同じプロジェクト操作を行う」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000014: 開発者が「入口が違っても同じCRDD正本と判断境界を使う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 開発者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |

Architecture固有の追加人間判断はない。これは入力の未確認事項を解消済みとする意味ではない。入力の利用者成果、振る舞い、Authority、Effectまたは失敗境界を変える必要が生じた場合は、その意味を所有するUI／SPEC工程へ戻す。

### 4.1 UI／SPEC Detailの配置制約

Detailは第2・3節のDefinition入力を置き換えず、その意味を実現する配置・操作・状態・観測の具体的制約として扱う。

| Detail Source | Source Definition | SCR／PRT／Interaction／BHV | Relation／N:N | Coverage | 未解決Gap／戻し先 |
|---|---|---|---|---|---|
| [SCR-000007／PRT-000007](../../../04_UI/Details/Areas/operation/SCR-000007/screen.md) | UI-000007 | Screen／Partの配置、情報優先度、操作、FeedbackおよびState | Source UIとの直接Relation | Covered | v0.22固有LayoutはUI Detailへ戻す |
| [BHV-000011](../../../05_SPEC/Details/BHV-000011/behavior.md) | SPEC-000011 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |

担当Interaction Relation: `PRT-000007.spec-000011`

全体の逆引きと詳細設計領域への配置は[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)を中央統合投影とし、本定義は上記RelationのArchitecture責務を局所所有する。

## 9. 互換性・移行・成立済み能力

| 基準版Capability | 旧Owner／現行照合先 | 新Owner | 保持状態 | Evidence | Gap／移行 |
|---|---|---|---|---|---|
| v0.20.1のMCP stdio／localhost HTTP | MCP stdio／Streamable HTTP Adapter | MCP／CLI Transport Adapter | 保持・拡張 | [crdd-server:system:stdio](../../../07_Quality/Registry/test-catalog.json)、[crdd-server:system:streamable-http](../../../07_Quality/Registry/test-catalog.json) | Workbench／Remote MCPは未実装 |

現行設計はこの比較だけに使い、UI／SPECにない望ましい意味を補わない。新規責務は基準版能力や実装Evidenceが存在するように表示しない。

## 10. 実装と検証への引き渡し

- 実装は「decode／encode、接続Lifecycle、公開Application Contractへの搬送」を所有するCoreと、外部境界を扱うPort／Adapterを分ける。
- 接続→decode→Application呼出し→encode→切断／終了観測を段階的な結合試験で確認する。
- Transport別Schema差、stderr混入、切断後の重複実行、閉じた結果fieldの欠落を理由別に反証する。
- Application固有Recoveryは所有しない。再取得可能な参照を意味変更せず搬送する。

## 11. 情報源と現行照合

正式入力は第2・3節のArchitecture分析だけである。次は成立済み能力とGapを照合するためにだけ参照する。

- [現行照合先](../../Details/mcp-server/01_Architecture.md)
- [現行照合先](../../Details/coordinator/03_Task_Architecture.md)

## Checklist

- [x] UI分析とSPEC分析だけを正式入力として統合した
- [x] UI ContractとSPEC Contractを入力別に保持した
- [x] 独立したArchitecture Responsibilityを説明できる
- [x] 所有する責務、所有しない責務およびBoundaryを明示した
- [x] Major Component、Interfaceおよび依存方向を明示した
- [x] Data／State Ownershipを明示した
- [x] Authority、EffectおよびLifecycleを入力別に評価した
- [x] Failure Boundary、Recovery責任および観測を明示した
- [x] Security／TrustとQuality Constraintを評価した
- [x] Human Inputの必要性とOpen／Gapを評価した
- OPEN: 基本責務と検証意図は提示済み。新Ownerの詳細API・利用側対応は段階3で確認する — DetailsへのHandoffを明示した
- [x] Qualityへ渡すVerification Intentを明示した
- [x] 現行Sourceや実装構造から意味を逆輸入していない
- [x] 上流の観測可能な振る舞いをArchitectureで変更していない
