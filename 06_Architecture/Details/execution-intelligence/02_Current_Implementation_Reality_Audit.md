# Execution Intelligence基準版Capabilityの監査記録

## 2026-10-06の変更候補と基準版の区別

以下はv0.20.1／v0.21及び2026-10-06時点のCapabilityとEvidenceを保全する監査記録である。本文の「現在」「現行」は各基準版の時点を指し、現v0.22のAPI・配置・成功件数を案内するものではない。現在の契約は[詳細設計](01_Architecture.md#executionとexecutiongroup)、現在の結果・未実施範囲は[変更計画](../../../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md#ei-execution-group-realignment)を参照する。[2026-10-06のEvidence](../../../99_Roadmap/Changes/CHG-000082/Evidence/261006_execution-intelligence-phase3.md)を新方式の検証根拠へ転用しない。

| 意味 | v0.22変更候補 | 確認状態 |
|---|---|---|
| 保存 | `.crdd/execution-intelligence/history.jsonl`、単一Writer Lock、短命pendingと原子的公開 | 全82回帰と直接利用側確認、独立再レビューPass。署名・実Provider E2Eは含めない。 |
| 保持 | Tool別Git管理設定、既定30日。回復未確認は期限整理から保護 | 設定と保護条件の試験・独立確認済み。別途是正したRuntime Data閉包6指摘は、全38契約と独立再レビューで解消を確認した。 |
| 対象 | Taskと一般Operationを区別し、実績割当・安全診断・部分使用量を保持 | 型・反証・独立確認済み。実際に未接続のProducerを観測済みとしない。 |
| 移行 | 旧Readerを作らず、フロントAIが正当性を確認して変換・清掃 | 新形式へ33件を保存しID・内容一致を確認。10件の回収未確認状態を新履歴で保護。人間指示により移行済み旧領域を清掃し、新Readerの33件保持と旧領域不存在を確認した。移行結果の独立確認済み。 |

基準版本文にある不変の個別Event File方式、保持APIの不存在、当時のCapability制限は歴史的な確認内容であり、新方式の現在契約として使用しない。

成果物種別: Architecture Reality Audit
対象領域: execution-intelligence
状態: 基準版Capabilityの照合対象

## 照合対象の基本設計

| Architecture定義 | 照合する基準版Capability | 位置づけ |
|---|---|---|
| [ARCH-000007](../../Definitions/ARCH-000007/architecture_definition.md) | Query／Store Readerによる既存実行記録の読取り | Canonical詳細との後段照合。Event発行・Writer・保存方式は正式責務外 |
| [ARCH-000016](../../Definitions/ARCH-000016/architecture_definition.md) | Eventの観測時点、Source Revisionと評価候補の時間的出所 | Canonical詳細との後段照合 |

本表はARCH-IDとのCanonical Relationや`Covered`状態を宣言しない。Writer／Storeはv0.20.1の成立済みCapabilityとして保持し、v0.21の読取り専用責務へ逆輸入しない。

## 基準版Capabilityの確認観点

| 確認観点 | 対象 | 理由 | 参照節／成果物 |
|---|---|---|---|
| Component Model | Required | Publisher、Writer、Reader、Aggregatorを分け、ARCH-000007はReader側だけに接続する。 | [§1](#1-目的と責務) |
| Interface Model | Required | EventとQuery結果の閉Schemaを分ける。 | [§2](#2-最小event) |
| Data Flow | Required | 発行・保存経路と読取り・評価経路を別Flowとして示す。 | [§5](#5-集約改善候補正本昇格) |
| State Model | Required | Eventの準備、発行、保存、読取りと欠測を区別する。 | [ブロック状態遷移](#ブロック状態遷移) |
| Sequence | Required | 主処理と観測失敗を分離しつつ順序を相関させる。 | [§3](#3-発行と失敗境界) |
| Failure／Recovery | Required | 保存失敗、欠測、改変、再送を別結果にする。 | [§4](#4-保存と改変検知) |
| Deployment | N/A | 本領域はTS API／package契約であり、独立Process配置を成立条件にしない。 | [§1](#1-目的と責務) |
| Observability | Required | 欠測、観測済み、評価候補と出所を返す。 | [§7](#7-検証と完成境界) |
| Security Boundary | Required | 検証済みRepository Rootと改変検知境界を保つ。 | [§4](#4-保存と改変検知) |

この表はCanonical詳細成果物の適用判断ではない。基準版Capabilityを失わずReality Auditする観点を示す。

## 基準版Capabilityの既存保証

| Concern | 既存設計 | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | 照合対象 | 並行Writerはimmutable publishと衝突時再読取りで処理する。 | [§4](#4-保存と改変検知) |
| Timing | 照合対象 | 発生時点、観測時点、評価時点を分ける。 | [§5](#5-集約改善候補正本昇格) |
| Resource Lifecycle | 照合対象 | 一時File、lock、Event byteの所有と清掃候補を分ける。 | [§6](#6-保持と清掃候補) |
| External Boundary | 照合対象 | Repository Root、Filesystem、利用側packageを公開入口で分離する。 | [§7](#7-検証と完成境界) |
| Failure／Recovery | 照合対象 | 観測失敗を主処理失敗へ昇格せず、欠測として保持する。 | [§3](#3-発行と失敗境界) |

この結果はv0.21のCanonical詳細設計に対する`PASS`ではない。Reality Auditで再確認する既存設計とEvidenceを示す。

## Qualityへの参考Evidence

| 検証単位 | 対象 | 正常条件 | 反証する失敗 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|
| 読取りProjection | 既存Event集合 | 事実／欠測／評価候補を分離 | 別Attempt混入、欠測補完、評価の事実化 | Source、observed_at、分類 | 書込みEffect 0 | 外部Viewerは未接続 |
| 保存境界 | Event byteとRepository Root | 不変publish | 並行衝突、改変、段階別失敗 | hash、collision reason | handle／lock 0または清掃候補 | ARCH-000007の正式責務外 |

## 現行実装との照合

現行Sourceと既存試験はCanonical詳細設計の正式入力ではない。本Reality Auditは、Canonical設計候補を固定した後、成立済み能力を失わないよう現行実装を`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類するための比較資料である。

担当責任者: Qual-Lab
最終更新日: 2026-12-14

## 1. 目的と責務

実行知（Execution Intelligence）は、CRDDへ明示的に結合した仕事について、実行時に観測できた事実をProject、Milestone、Objective、TaskおよびAttemptへ接続し、改善判断に使える形で保持する。Coordinator専用品ではなく、AI APIを利用するTypeScriptアプリケーションや別Runtimeから組み込めるProvider非依存ライブラリを第一の利用境界とする。LLM監視製品、会話履歴、推論全文、Project Stateの第二正本または自動最適化機構は作らない。

[進捗管理](../../../15_Progress.md#execution-intelligence-observation)がCRDD共通の意味と評価境界を所有する。本書は実行知そのもののEvent、保存、集約、保持、利用側Adapterおよび完成境界を所有する。以下はEI再構成前のSource参照としてCommit f78c3bdcaへ固定した案内であり、各基準版監査の対象改訂版又はEvidenceとの同一性を示すものではない。当時の対象版は各Evidenceに従う。再構成前の配置参照は[公開入口](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/execution-intelligence/src/index.ts)、[Event構築](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/execution-intelligence/src/record/event.ts)、[記録検査](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/execution-intelligence/src/record/validation.ts)、[集約](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/execution-intelligence/src/record/summary.ts)、[Repository-local Store](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/execution-intelligence/src/storage/store.ts)である。この配置案内は過去の評価・件数・Evidenceを新版の検証根拠へ更新するものではない。CoordinatorのTask／Objective担当は[実行記録接続](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/coordinator/src/task/dispatch.ts)と[保存接続](https://github.com/qual-lab/CRDD/blob/f78c3bdca5c403df3369bff74bd9b9105f235835/40_Develop/coordinator/src/objective/composition.ts)から接続し、共通SchemaへSingle Task Runtime固有の意味を持ち込まない。

```text
Coordinator / MCP / HTTP / 外部AI APIを使う採用Repository
  ↓ 利用側Adapter
Execution Intelligenceの共通Event契約
  ├ 集約
  ├ 非Authority改善候補
  └ Repository-local Store
```

最初のProducerがCoordinatorであることを、実行知の所有権とは扱わない。別Runtimeまたは採用Repositoryは、明示的な仕事Identityと実際に観測したmetadataを同じ公開入口へ渡せる。共通コンポーネントはProvider SDK、Coordinator状態、MCP Protocol、HTTP session、認証方式または外部送信Authorityを所有しない。

TypeScriptアプリケーションは`@qual-lab/crdd-execution-intelligence`の公開入口からRepositoryへ結合したRecorderを一度生成し、`recordTaskAttempt`、`recordEvent`および`read`だけを利用できる。Recorderは検証済みRepository Root能力を内部に保持し、呼出側へFilesystem Path能力を渡さない。`recordTaskAttempt`は、Effect前のCanonical Event生成と、その後のStore公開を別の境界として扱う。入力生成の拒否だけを`execution_event_invalid / no_effect / cleanupConfirmed`へ分類し、生成後にStoreが返す故障段階別結果を変更しない。Store境界から契約外例外が出た場合も入力不正へ偽装せず、利用側はEffect不明・cleanup未確認として閉じる。Eventだけを扱う利用側は生成・検査・集約APIを単独利用でき、Repository-local保存を必須にしない。package数に合わせたProcess Launcherは追加せず、非TypeScriptまたはProcess外の利用要求が成立した場合だけ、情報分類・認証・backpressure・再送を持つ独立取込Adapterを別に設計する。

### 内部ブロックと依存

下図は公開入口の内側を責務で分けたものであり、処理全体を常に直列実行する意味ではない。Eventだけの利用は保存経路を通らない。

```text
利用側Adapter（Coordinator／採用アプリケーション）
  ↓ 明示した仕事Identityと観測metadata
公開入口 src/index.ts
  ├→ Recorder [application/]
  │     ├→ Event生成・検査 [core/]
  │     └→ Repository検証・不変保存／読取り [store/]
  │                    └→ Event検査 [core/]
  └→ Event生成・検査／集約／統合結果評価 [core/]
                       └→ plain-data snapshot [internal/]

store/ → GitによるRoot確認・Filesystem → .crdd/execution/<operation-id>/events/
core/  → 非Authorityな集約・改善候補（自動実行へは接続しない）
```

### ブロック状態遷移

| 現在状態 | 契機／事前条件 | 処理と観測 | 次状態 | 終了後条件 |
|---|---|---|---|---|
| 未観測 | 仕事Identity付きEvent候補 | plain-data化、Schema、Identityを検証 | 正規Event／拒否 | 拒否時はStore Effect 0 |
| 正規Event | 検証済みRepository Root | Process間排他と一時fileを取得 | 公開準備／失敗残存 | Lockと一時fileの所有者が一意 |
| 公開準備 | flush済みbyte | immutable publishとreadback | 保存済み／不明 | 上書き0、衝突時は既存byteを再観測 |
| 保存済み | 集約要求 | 欠測を保持して集約 | 集約済み | Event byte不変、Authority発行0 |
| 失敗残存 | exact Artifactを観測 | 再試行／清掃候補を分類 | 再入場／保持 | 物理削除せず、残存と不明を区別 |

RecorderがEventを作れたこととStoreが耐久公開したことを同一状態にしない。改善候補、保持期限または清掃候補は、Project状態、採用判断、実行許可または削除Authorityへ昇格しない。

| 内部ブロック | Source群 | 所有する処理 |
|---|---|---|
| 公開入口 | `src/index.ts` | 利用側に公開するAPIの選択。内部Pathへの直接依存を不要にする |
| Recorder | `src/application/` | Repository結合、Event生成と保存の接続、結果の返却 |
| Event・評価 | `src/core/` | 閉Schema、欠測、集約、統合結果評価、非Authority改善候補 |
| 保存境界 | `src/store/` | Git Root検証、不変公開、排他、読戻し、失敗残存 |
| 入力snapshot | `src/boundary/` | Accessor／Proxyを評価せずplain dataを検査・固定する |

Provider SDKの自動計測、独立した取込サーバー、ViewerおよびEvent物理削除は、この内部構成へ接続済みとは扱わない。各境界の条件と未接続範囲は以下の節が所有する。

## 2. 最小Event

v0.20の最小Eventは、一つのTask Attemptが終了した観測である。

| 区分 | 必須内容 | 境界 |
|---|---|---|
| 仕事Identity | Project、Milestone、Objective、Task、Attempt、Operation | LLM requestを主Identityにしない |
| 発生 | Event ID、種別、観測時刻 | 同じAttempt／OperationのEvent IDは決定論的である |
| 実行 | Role、Provider、Model、入力戦略参照、所要時間、利用量、人間の実作業時間 | 取得不能値を0へ補正しない。入力／出力Token、Cache読取り／書込み、費用／Creditを個別に観測する |
| 結果 | status、reason、Effect、cleanup、手動回復、Process再起動 | Task結果を再解釈しない |
| 品質 | 受入または拒否とEvidence参照 | Task終了時点では非該当とし、実行成功を受入へ昇格しない |

観測値は`observed`、`not_observed`、`not_applicable`のいずれかで表す。`observed`は値とSource、その他は理由を必須とする。利用量は一括した観測にせず、入力Token、出力Token、Cache読取りToken、Cache書込みTokenおよび費用／Creditの各fieldへ同じ三状態を適用する。費用／Creditは非負の量と単位を組にし、単位が異なる値を集約側で暗黙変換しない。未知field、Raw Provider出力、Prompt、Response、Credential、Capabilityおよび内部推論はEvent Schemaへ入れない。

RoleとProviderは特定のCoordinatorまたはProvider名へ固定せず、安定した識別子として検証する。各Adapterは実効値を観測できた場合だけ`observed`を構成する。当時のCoordinator Adapterは、Single Task結果から検証済みの実効Executor Providerを取得できる場合だけ記録した。Model、Token、費用および人間時間は返さないため未観測だった。v0.22の現行の記録項目（Provider報告の使用量を含む）は[詳細設計](01_Architecture.md)を正本とする。要求されたProviderを実効Providerとして代用しない。入力戦略はOrchestratorが実際に構成したSingle Task Request契約への参照、時間はAttempt委譲の前後で観測した値だけを記録する。

## 3. 発行と失敗境界

```text
OrchestratorがTask Attemptを予約
  ↓
Single Task Runtimeへ委譲
  ↓
Attempt、Operation、Authority Binding、Repository Revisionを確定
  ↓
結果を同じexact Identityで検証
  ↓
Task Attempt終了Eventを構成
  ↓
Repository-local Storeへ記録
  ↓
Project Stateのsettlementを継続
```

Event発行は非Authorityの観測であり、Task Authority、採用、回復、Project Stateまたは正本変更を生成しない。仕事Identityは結果取得後に組み直さず、Task結果の検証とEvent生成へ同じsnapshotを使用する。Event IDはそのcanonicalな仕事Identity全体から決定論的に導出し、外部から与えられたIDまたは文法だけ合うIDを受理しない。公開入力、入れ子IdentityおよびEvent検査の各段階でAccessor／Proxyを実行せず、検査時と保存時に異なる値を読めるlive objectをStoreへ渡さない。一項目でも一致しない結果からstatus、reason、Providerまたはcleanupを転記せず、観測不能として閉じる。

Event Storeの失敗をTask成功へ見せかけず、同時に測定不能だけを理由に本来のTask結果を失敗へ変更しない。発行結果は同期的に観測し、未設定、拒否、例外および成功を区別する。Coordinatorは失敗結果を専用の活動診断へ接続する。公開DTO、Task結果またはAuthorityへ診断を追加せず、診断処理自身の失敗もTask結果を変更しない。分析側はEvent不存在を実行0件と推定せず、観測対象とStoreの利用可能性を別に確認する。

CRDD採用Repositoryや別Runtimeは公開入口`@qual-lab/crdd-execution-intelligence`へ薄いAdapterを接続できる。AdapterはProvider SDKまたはRuntimeの結果から実際に観測したmetadataだけをEventへ写し、Work Identity、情報分類、同意および外部EffectのAuthorityを自身の境界で確認する。公開入口はProvider SDKを透過監視せず、通常会話やPrompt／Responseを自動収集しない。

公開入口は観測済み、未観測および非該当を作る補助関数を提供するが、Provider固有Resultを自動解釈しない。AI API呼出しの開始・完了・失敗、実効Provider／Model、利用量および時間のどれを観測できたかは利用側Adapterが決める。API呼出し要求、HTTP応答受信、stream終了、利用量Receipt取得および業務上の受入を同一視しない。

## 4. 保存と改変検知

保存先は検証済みRepository Root直下のGit管理外`.crdd/execution/<operation-id>/events/`である。Operation IDを親Directoryとして、同じOperationに属するEventだけをその`events/`へ置く。Mutation Lockも同じOperation Directoryが所有する。Tool配下、親Directory、兄弟Repositoryまたは任意の一時Directoryへ同名Rootを作らない。保存APIは任意のPath文字列を受け取らず、固定した`git -C <candidate> rev-parse --show-toplevel`の結果が候補の実Pathと完全一致し、Directory種別、link不使用および`.git`境界を確認した実行時能力だけを受け取る。`.git`という名前のfileまたはDirectoryが存在するだけではVersion Control Rootとみなさない。この能力は公開型と同じ構造の値を作るだけでは成立せず、各読取り・書込み操作の入口で同じ観測をやり直す。能力発行後に`.git`が消失、置換または偽装された場合は`.crdd`を作らずEffect 0で停止する。通常Repository、linked worktreeおよびsubmoduleは、それぞれのexact Rootだけを許可する。

Eventは一つずつ不変JSONへ保存する。Process間の変更はStore専用Lockで直列化し、所有不明または残存Lockを時刻だけで奪取しない。同じEvent IDと同じbyteの再送は冪等、同じEvent IDと異なる内容はIdentity衝突として拒否する。一時fileを排他的に作成して書込みとflushを行い、既存targetを置換しない公開操作の後にexact byteを再読取りする。open、write、flush、publish、readback、一時file回収、Lock初期化およびLock解放の失敗では、EventのEffect、cleanup、再試行可否、手動回復要否およびexactな残存Artifactを分けて返す。Effect不明、cleanup未確認またはRecovery参照ありのいずれかなら手動回復を必要とし、cleanup済みだけをEffect解決の根拠にしない。この相関は書込みと読取りの両方でRuntime Data境界から最終結果まで保持する。読み取りはEvent件数10,000件、合計32 MiBを上限とし、未知file、Schema不正、filenameとEvent IDの不一致または破損を黙って除外せず、Store全体を観測不能として停止する。

Event内容の署名、共有Database、全Eventのグローバル順序およびRaw情報保持は現行範囲外である。現在の不変file方式は、同一Filesystem上の複数Process writerについて、同じEvent IDの上書きを禁止し、同一byteを冪等、異内容を衝突として扱う。Process停止やOS障害をまたぐ耐久性は、実環境で証明していない範囲まで主張しない。

## 5. 集約、改善候補、正本昇格

集約は実行結果、観測できた所要時間および各指標の観測件数を別々に返す。未観測値を分母へ混ぜず、観測件数0の合計は`null`とする。実行効率、成果物品質、人間受入、運用成果および事業成果を一つのScoreへ畳まない。

改善候補は`proposal`、`authorityConferred: false`、`automaticChangeAllowed: false`を必須とする。現在は非完了Attemptの調査とProvider Identity観測の改善だけを候補化する。Provider順位、Runtime Rule変更、Prompt変更、正本更新または外部Effectは自動発行しない。

限定分散実行の評価では、対象Project／Milestone、予定Task集合、Task Attempt EventおよびOrchestratorが観測した統合結果を同じ評価Identityへ結合する。全Taskの成功を統合受入へ読み替えず、統合結果と予定TaskのAttemptがともに観測できた場合だけ評価を完了する。別Project、別Milestone、予定外Task、重複Eventまたは未知fieldは混在したまま集約しない。Provider別件数は実効Providerを観測できたAttemptだけから算出し、欠測を推定配分しない。

完成時間、人間の実作業時間、Review Loop、是正、再試行、統合競合および統合後Findingは、実測できた値とSourceを持つ観測だけを使う。未観測値は0へ補正しない。評価は非Authorityであり、統合受入、再実行、Provider変更、追加課金または正本更新を生成しない。

Git管理外のEventをCRDD正本へ昇格する場合は、元Eventの集約、判断、比較条件および限界を確認し、通常の変更契約を用いる。Event fileをそのままGitへ移さない。

## 6. 保持と清掃候補

v0.20はEventの保持状態を読み取れるため、Runtime外で非Authorityな清掃候補を検討する入力にはできるが、清掃候補の生成APIや物理削除APIを公開しない。呼出側が提示するEvidence IDや空の未解決参照一覧は、耐久Evidenceの存在または参照不存在の証明ではないためである。真正な昇格・集約Receiptの生成元と、全参照を権威的に解決する仕組みが揃うまではEvent byteを変更しない。

物理削除は将来候補としてQual-Labが所有し、耐久的な昇格／集約Receipt Producerと権威的なReference Resolverが成立した時点で再評価する。保留中はStore容量が自動回収されないため、利用者はRepository-local `.crdd`の容量を観測し、必要な場合はRuntime外の明示運用として扱う。書込み途中の一時file、Mutation Lock、失敗時rollbackおよび残存Artifactの回収はStore操作自身のcleanupであり、この保留対象には含めない。

## 7. 検証と完成境界

共通コンポーネントの単体試験は閉Schema、Accessor／Proxy拒否、Provider非依存性、欠測、checked集約、限定分散の統合結果評価および非Authorityな改善候補を確認する。同コンポーネントの結合試験はexact Repository Root、通常Repository／worktree／submodule、link拒否、不変保存、並行Writer、再送、Identity衝突、各永続化段階の失敗、残存資源、および清掃候補生成・物理削除APIが存在せずEvent byteが不変であることを確認する。Coordinator側の結合試験はexact Task Identity、発行診断および公開RuntimeからAdapterを経た実Event発行を確認する。

共通コンポーネントのSource、公開入口、保存契約またはtoolchainが変わった場合は、試験台帳に登録した利用側契約と利用側の静的検査も同じ自動回帰計画へ含める。利用側の静的検査は、実行する試験levelを限定した場合も除外しない。利用側契約試験自体は指定levelへ従い、指定外の試験まで実行しない。実行知の静的検査は自身のpackageと固定lockfileが所有するtoolchainで実行し、Coordinatorの開発依存へfallbackしない。利用側は共通コンポーネントの内部Pathではなく公開入口だけを使用する。登録外の新しいProducer Pathは、既知の利用側契約全件へ安全側に閉じる。実Provider、人間時間、品質受入、共有Store、Viewer UI、運用成果および事業成果は未接続であり、本変更の完成から推定しない。

v0.20の本変更が成立するのは、共通Event、Git管理外Store、欠測を保持する集約、非Authorityな改善候補、Orchestrator発行、および清掃候補生成・物理削除が公開されていないことが、決定論的な試験と独立レビューを通過した場合である。
