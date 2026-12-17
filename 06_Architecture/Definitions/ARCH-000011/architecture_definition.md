# Runtime Dataの配置・保持・清掃のArchitecture定義

成果物種別: Architecture定義
Architecture ID: `ARCH-000011`
状態: Canonical
維持責任者: Qual-Lab

## 1. 責務と境界

Workspace方式のRepository所有・Direct／Isolated配置・保持と一時資源の分離は[Workspace詳細§4〜5](../../Details/coordinator/05_Workspace.md#4-配置とroot解決)で具体化する。継続WorkspaceをtemporaryとしてTask終了時に清掃せず、旧Candidate期限を一律削除期限へ流用しない。Tool RuntimeのCWDへ製品固有情報を集約しない。新配置への移行・参照中成果の保全は未実施。

temporary／durable／recovery_required／cleanup／unknownを用途別に分ける。Repository-local情報を自Repoに集約し、共有Serverが所有する管理状態はOS管理Rootへ分離する。

| 区分 | 内容 |
|---|---|
| 状態Owner | 各Runtimeの業務状態Owner。保存配置・保存処理は文書・実行・構成の各モデルと各保存Ownerが自身で所有する |
| 所有する責務 | Repository-local .crddとOS管理Runtime Rootの用途、Owner、耐久性、保持、清掃 |
| 所有しない責務 | 各Toolの業務データ意味、任意Pathへの書込み、由来不明残存の削除 |
| 主な外部境界 | Filesystem、Repository Root、OS-managed Runtime Root |

文書・実行・構成の3モデルと各保存Ownerが、必要なRepository観測・固定保存・設定処理を自身の内部で所有する。モデル間の型・実装依存は置かず、共通Packageや汎用Helperの公開配布は追加しない。`runtime-data`を汎用の親フォルダまたは全状態のOwnerとして残さない。Coordinator現在状態、実行モデルが保存するObjective／Task・試行、Execution Intelligence履歴、候補本体、認証・署名はそれぞれの意味・保護・保持契約を維持する。共通保存部品が各Ownerの業務状態やAuthorityを再定義しない。
保存先・作業先として受け取るPathは、対応する形式の絶対Pathであることを使う前に確かめ、相対Pathや形式の不明なPathは拒否する。

通常の現在状態は解決済み項目を除く閉集合、通常履歴は時刻付きで保持期間に従う循環記録、正式Evidenceは所有成果物へ残す検証根拠として分ける。保存確定途中の短命ファイルと処理の作業本体も用途を区別する。旧形式の整理はFront AIの移行手順へ渡し、Runtimeへ永久互換Readerや旧形式復活のFallbackを追加しない。

## 2. UI観点の入力

| UI分析 | 守る利用者向けの約束 |
|---|---|
| [UI-000011](../../Analysis/UI-000011/architecture_analysis.md) | 実行時データの保持・清掃 |

## 3. SPEC観点の入力

| SPEC分析 | 守る振る舞い契約 |
|---|---|
| [SPEC-000016](../../Analysis/SPEC-000016/architecture_analysis.md) | 実行時データの配置・保持・清掃を制御する |

## 4. 両観点の統合判断

入力ごとのState Owner、Authority、Effect、失敗およびLifecycleを次表で分ける。同じ責務に統合しても、読取り、分類、書込み、外部Effectまたは再接続を相互流用しない。

| 入力 | 観点 | State Owner | Authority | Effect／非該当 | Failure Boundary | Lifecycle |
|---|---|---|---|---|---|---|
| UI-000011 | UI | Runtime Data Contract | UI契約はAuthorityを発行しない。利用者操作: 保持内容を見る／清掃する／保留する。 | UI契約はEffectを定義しない | subdirectoryや別基点フォルダへ同名データを作る／名前や経過時間だけで由来不明物を削除する | 一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown） / 作業→データ用途→保持判断→清掃→不存在確認 / ；存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） / 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認 / ；存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） / 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消 /  |
| SPEC-000016 | SPEC | Runtime Data Contract | 各領域Ownerに限定した書込みCapability。別用途・別Repositoryへ転用しない | 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。 | 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。 | [作成要求] -> [Root／用途検証] -> [保持中]  -> [清掃可能判定] -> [清掃] -> [不存在確認] |

## 5. 構造と依存方向

```text
[Architecture Responsibility]
├─ UI-000011 (UI)
   一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown） / 作業→データ用途→保持判断→清掃→不存在確認 / ；存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） / 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認 / ；存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） / 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消 / 
└─ SPEC-000016 (SPEC)
   [作成要求] -> [Root／用途検証] -> [保持中]  -> [清掃可能判定] -> [清掃] -> [不存在確認]
```

各入力はSibling contractであり、前の入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。UI契約は利用者へ認識・操作・Feedbackを提供するが、AuthorityやEffectを発行しない。

## 6. データ・状態・Interface

入力が共有するIdentityとDataの関係は、このArchitecture責務が管理する。ただしState Owner、AuthorityおよびEffectは入力単位で分け、責務全体へ一律に拡張しない。

| 入力 | State Owner | Authority | Effect／非該当 |
|---|---|---|---|
| UI-000011 | Runtime Data Contract | UI契約はAuthorityを発行しない。利用者操作: 保持内容を見る／清掃する／保留する。 | UI契約はEffectを定義しない |
| SPEC-000016 | Runtime Data Contract | 各領域Ownerに限定した書込みCapability。別用途・別Repositoryへ転用しない | 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。 |

公開Interfaceは入力IDと対応する契約を保持し、別入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。

## 7. 失敗・回復・観測

- UI-000011: subdirectoryや別基点フォルダへ同名データを作る／名前や経過時間だけで由来不明物を削除する Effect: UI契約はEffectを定義しない
- SPEC-000016: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。 Effect: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。

- 入力が固有Recoveryを定義しない場合、Architectureから追加しない。
- 結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める。

## 8. 品質・保護・運用

| 入力 | 保護する失敗境界 | 検証意図 |
|---|---|---|
| UI-000011 | subdirectoryや別基点フォルダへ同名データを作る／名前や経過時間だけで由来不明物を削除する | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000016 | 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

共通品質を理由に、入力固有の失敗、非該当Effectまたは終了条件を一つの成功状態へまとめない。

### 未確認事項・人間判断・戻り条件

| 入力 | 継承する未確認事項 | 判断者 | 現在判定 | 再評価契機 |
|---|---|---|---|---|
| UI-000011 | REQ-000045: 実行環境の導入・運用者が「実行時データの所有場所と一連の状態変化を理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000045: 実行環境の導入・運用者が「残存資源の由来・保持・清掃・回復を理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 実行環境の導入・運用者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000016 | REQ-000045: 実行環境の導入・運用者が「実行時データの所有場所と一連の状態変化を理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000045: 実行環境の導入・運用者が「残存資源の由来・保持・清掃・回復を理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 実行環境の導入・運用者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |

Architecture固有の追加人間判断はない。これは入力の未確認事項を解消済みとする意味ではない。入力の利用者成果、振る舞い、Authority、Effectまたは失敗境界を変える必要が生じた場合は、その意味を所有するUI／SPEC工程へ戻す。

### 4.1 UI／SPEC Detailの配置制約

Detailは第2・3節のDefinition入力を置き換えず、その意味を実現する配置・操作・状態・観測の具体的制約として扱う。

| Detail Source | Source Definition | SCR／PRT／Interaction／BHV | Relation／N:N | Coverage | 未解決Gap／戻し先 |
|---|---|---|---|---|---|
| [SCR-000011／PRT-000011](../../../04_UI/Details/Areas/configuration-trust/SCR-000011/screen.md) | UI-000011 | Screen／Partの配置、情報優先度、操作、FeedbackおよびState | Source UIとの直接Relation | Covered | v0.22固有LayoutはUI Detailへ戻す |
| [BHV-000016](../../../05_SPEC/Details/BHV-000016/behavior.md) | SPEC-000016 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |

担当Interaction Relation: `PRT-000011.spec-000005`、`PRT-000011.spec-000016`

全体の逆引きと詳細設計領域への配置は[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)を中央統合投影とし、本定義は上記RelationのArchitecture責務を局所所有する。

## 9. 互換性・移行・成立済み能力

| 基準版Capability | 旧Owner／現行照合先 | 新Owner | 保持状態 | Evidence | Gap／移行 |
|---|---|---|---|---|---|
| v0.20.1の.crdd利用とRecovery Store | 各Tool Writer／Runtime Data path resolver | Runtime Data Contract | 保持・再編 | [configuration-model:integration:repository-paths](../../../07_Quality/Registry/test-catalog.json)。旧 `runtime-data:integration:temporary-operation-lifecycle` はRuntime Dataパッケージの撤去で台帳から外れたため根拠に含めない | 全Writer移行は未完了 |

現行設計はこの比較だけに使い、UI／SPECにない望ましい意味を補わない。新規責務は基準版能力や実装Evidenceが存在するように表示しない。

## 10. 実装と検証への引き渡し

- 実装は「Repository-local .crddとOS管理Runtime Rootの用途、Owner、耐久性、保持、清掃」を所有するCoreと、外部境界を扱うPort／Adapterを分ける。
- Root検証→Area選択→書込み→保持判定→cleanup／Recovery→不存在観測を段階的な結合試験で確認する。
- 直下への無秩序配置、tmpの耐久利用、由来不明残存削除、別Repositoryへの書込みを理由別に反証する。
- なし。Filesystem Effectを伴うため完全Lifecycleを必要とする。

## 11. 情報源と現行照合

正式入力は第2・3節のArchitecture分析だけである。次は成立済み能力とGapを照合するためにだけ参照する。

- [現在のState保存](../../Details/execution-model/01_Architecture.md#storage)、[設定保存](../../Details/configuration-model/01_Architecture.md#storage)、[活動保存](../../Details/document-model/01_Architecture.md#storage)。当時のPath・残存量はGit履歴の観測であり、現在の値ではない
- [現行照合先](../../Details/execution-model/03_Repository_Storage.md)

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
