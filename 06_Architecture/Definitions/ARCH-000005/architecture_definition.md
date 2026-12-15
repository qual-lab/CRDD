# Project・Portfolio状態投影と受入判断記録のArchitecture定義

成果物種別: Architecture定義
Architecture ID: `ARCH-000005`
状態: Canonical
維持責任者: Qual-Lab

## 1. 責務と境界

Project／Portfolioの状態を根拠と不完全性付きで読む責務と、Objectiveの成果受入を記録する責務を分ける。読取り投影は正本を変更しない。Taskの完了とObjectiveの成果受入を区別し、Milestoneの進行状態はロードマップから読む。complete／partial／restricted／stale／conflicting／unknownを項目ごとに保ち、Portfolio比較でも不足を一つの健康度へ隠さない。

| 区分 | 内容 |
|---|---|
| 状態Owner | 読取り投影: Project Management Projection。受入判断記録: Objective Acceptance Decision Record |
| 所有する責務 | Project／Milestone／Objective／Task状態と複数Project比較の読取り投影。Project運営者が行ったObjectiveの受入・差戻し・判断待ちの記録 |
| 所有しない責務 | Task作成、Provider Effect、下位完了からの上位受入推定、Meeting候補採用、優先順位の自動決定、受入判断以外の正本更新 |
| 主な外部境界 | Project正本、Quality／Roadmap等の正本、Objective受入判断Port、Workbench／MCP |

責務全体を一つの書込み可能なComponentとして扱わない。公開Portは次の二つに分ける。

実装では読取り投影・Source解決を文書モデル・実行モデル・構成モデルの用途別APIへ、Objectiveの明示判断記録をCoordinatorへ割り当てる。同じ利用者入口やPackage編成でも読取りと書込みの契約を分け、投影の参照・Task完了から受入判断を生成しない。以下のPortは交換契約の区分であり、新しい汎用Port Frameworkの導入を要求しない。

| Port | Owner | 許可する処置 | 禁止する処置 |
|---|---|---|---|
| Project Management Projection Port | Project Management Projection | Project／Milestone／Objective／Task状態と複数Project比較を読取り投影する | Project正本の変更、受入判断の記録、優先順位の自動決定 |
| Objective Acceptance Decision Port | Objective Acceptance Decision Record | 権限を持つ人が終了したObjectiveを判断する。適用時は同じ調停の試行と現在の受入条件を確認し、受入を選んだ場合は全Taskの試行完了を求める。 | 対象Objectiveの判断を記録し、回答と適用を分ける。Task作成、Provider起動、Git変更、ロードマップ更新は行わない。読取り投影およびSPEC-000006／SPEC-000007からは書き込まない |

## 2. UI観点の入力

| UI分析 | 守る利用者向けの約束 |
|---|---|
| [UI-000004](../../Analysis/UI-000004/architecture_analysis.md) | Project・節目・Portfolioの状況把握 |
| [UI-000007](../../Analysis/UI-000007/architecture_analysis.md) | 人間、AI、MCPおよびWorkbenchで同じProject Contextを利用する |

## 3. SPEC観点の入力

| SPEC分析 | 守る振る舞い契約 |
|---|---|
| [SPEC-000006](../../Analysis/SPEC-000006/architecture_analysis.md) | Projectと節目の現在状態を投影する |
| [SPEC-000007](../../Analysis/SPEC-000007/architecture_analysis.md) | 複数Projectを比較可能な投影へ統合する |
| [SPEC-000002](../../Analysis/SPEC-000002/architecture_analysis.md) | Taskの完了から成果受入を推定せず、対象Objectiveへの明示判断だけを記録する |
| [SPEC-000011](../../Analysis/SPEC-000011/architecture_analysis.md) | Consumer固有Storeを作らず同じProject Context結果契約を保つ |

## 4. 両観点の統合判断

入力ごとのState Owner、Authority、Effect、失敗およびLifecycleを次表で分ける。同じ責務に統合しても、読取り、分類、書込み、外部Effectまたは再接続を相互流用しない。

| 入力 | 観点 | State Owner | Authority | Effect／非該当 | Failure Boundary | Lifecycle |
|---|---|---|---|---|---|---|
| UI-000004 | UI | Project Management Projection | UI契約はAuthorityを発行しない。利用者操作: Projectを選ぶ／Task根拠と受入条件を確認する／Objectiveを受け入れる・差し戻す・判断待ちにする／根拠を見る／比較する。 | UI契約はEffectを定義しない | Task完了だけからObjectiveの成果受入を推定する／欠測や古い値を完全な現在値と誤認する／単一Scoreや欠測した集計で健全性を断定する | Task完了とObjectiveの成果受入を区別する / （関連があれば節目→）目的と受入条件→Task根拠→成果受入 / ；complete／partial／開示制限（restricted）／stale／競合あり（conflicting）／不明（unknown） / プロジェクト→現在投影→不足・競合→情報源→次の判断 / ；complete／partial／開示制限（restricted）／stale／競合あり（conflicting） / Portfolio→差→対象範囲（Coverage）→Project→情報源（Source） /  |
| UI-000007 | UI | Project Management Projection | UI契約はAuthorityを発行しない。Consumerは許可された同じRepository Project Contextを読む。 | UI契約はEffectを定義しない | Consumerごとに異なるStoreや意味を作り、Role外Contextを推測表示する | Consumer→同じProject Context→同じ範囲・根拠・不完全性 |
| SPEC-000006 | SPEC | Project Management Projection | Project情報を閲覧できる主体。投影は正本変更Authorityを持たない | 読取り投影だけを返し、Project正本を変更しない。 | 競合・欠測・開示制限を正常値で補完しない。 | [情報源解決] -> [完全／partial／stale／conflicting]  -> [根拠付きProject View] |
| SPEC-000007 | SPEC | Project Management Projection | 各Projectを閲覧できる主体。比較から優先順位の決定を自動発行しない | 読取り投影だけを返し、非開示Projectを探索・変更しない。 | 非開示Projectの存在を漏らさず、異なるCoverageを同等と扱わない。 | [比較対象解決] -> [Project別Coverage保持] -> [比較可能／比較不能] |
| SPEC-000002 | SPEC | Objective Acceptance Decision Record | 権限を持つ人が終了したObjectiveを判断する。適用時は同じ調停の試行と現在の受入条件を確認し、受入を選んだ場合は全Taskの試行完了を求める。 | 対象Objectiveの判断を記録し、回答と適用を分ける。Task作成、Provider起動、Git変更、ロードマップ更新は行わない。 | 対象、同じ調停の試行と根拠、現在の受入条件または認可を確認できない場合は、判断を適用しない。 | Task完了とObjectiveの成果受入を別に記録する |
| SPEC-000011 | SPEC | Project Management Projection | 呼出し元の既存AuthorityとRepository Role内の開示範囲だけを用いる | 同じProject Contextを読取りで返し、Consumer固有Storeや正本変更を発生させない | Consumer固有値で意味を変える、Role外Contextを推測する、競合をCurrentとして返す | Consumer入力→同じProject Context契約→同じ範囲・根拠・不完全性 |

## 5. 構造と依存方向

```text
 [Project Operation Sources]                 [Project運営者の明示判断]
            │ 判断根拠                                  │ Authority
            ▼                                           ▼
 [Project Management Projection]             [Acceptance Decision Port]
       Owner: 読取り投影                  Owner: Objective
       Input: SPEC-000006／000007          Acceptance Decision Record
       Effect: 正本変更なし                Input: SPEC-000002
                    │                     Effect: 受入／差戻し／判断待ち
                    │                             │
                    ▼                             ▼
       [根拠・不完全性付きView]           [対象Identityへ限定記録]
       [Coverageを保った比較]             [Task作成／Provider Effectなし]

       ※ 両PortはAuthorityを共有しない。
       ※ Task完了だけから成果受入を推定しない。Milestoneの状態は更新しない。
```

各入力はSibling contractであり、前の入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。UI契約は利用者へ認識・操作・Feedbackを提供するが、AuthorityやEffectを発行しない。

## 6. データ・状態・Interface

入力が共有するIdentityとDataの関係は、このArchitecture責務が管理する。ただしState Owner、AuthorityおよびEffectは入力単位で分け、責務全体へ一律に拡張しない。

| 入力 | State Owner | Authority | Effect／非該当 |
|---|---|---|---|
| UI-000004 | Project Management Projection | UI契約はAuthorityを発行しない。利用者操作: Projectを選ぶ／Task根拠と受入条件を確認する／Objectiveを受け入れる・差し戻す・判断待ちにする／根拠を見る／比較する。 | UI契約はEffectを定義しない |
| UI-000007 | Project Management Projection | UI契約はAuthorityを発行しない。許可された同じRepository Project Contextを読む | UI契約はEffectを定義しない |
| SPEC-000006 | Project Management Projection | Project情報を閲覧できる主体。投影は正本変更Authorityを持たない | 読取り投影だけを返し、Project正本を変更しない。 |
| SPEC-000007 | Project Management Projection | 各Projectを閲覧できる主体。比較から優先順位の決定を自動発行しない | 読取り投影だけを返し、非開示Projectを探索・変更しない。 |
| SPEC-000002 | Objective Acceptance Decision Record | 権限を持つ人が終了したObjectiveを判断する。適用時は同じ調停の試行と現在の受入条件を確認し、受入を選んだ場合は全Taskの試行完了を求める。 | 対象Objectiveの判断を記録し、回答と適用を分ける。Task作成、Provider起動、Git変更、ロードマップ更新は行わない。 |
| SPEC-000011 | Project Management Projection | 呼出し元の既存AuthorityとRepository Role内の開示範囲だけを用いる | 同じProject Contextを読取りで返し、Consumer固有Storeや正本変更を発生させない |

公開Interfaceは入力IDと対応する契約を保持し、別入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。SPEC-000006／SPEC-000007はProject Management Projection Portだけを使用し、Objective Acceptance Decision Portへ到達できない。SPEC-000002の受入判断記録は、読取り投影を正本更新可能にするAuthorityではない。

## 7. 失敗・回復・観測

- UI-000004: Task完了だけからObjectiveの成果受入を推定する／欠測や古い値を完全な現在値と誤認する／単一Scoreや欠測した集計で健全性を断定する Effect: UI契約はEffectを定義しない
- UI-000007: Consumerごとに異なるStoreや意味を作り、Role外Contextを推測表示する Effect: UI契約はEffectを定義しない
- SPEC-000006: 競合・欠測・開示制限を正常値で補完しない。 Effect: 読取り投影だけを返し、Project正本を変更しない。
- SPEC-000007: 非開示Projectの存在を漏らさず、異なるCoverageを同等と扱わない。 Effect: 読取り投影だけを返し、非開示Projectを探索・変更しない。
- SPEC-000002: 対象、同じ調停の試行と根拠、現在の受入条件または認可を確認できない場合は、判断を適用しない。 Effect: 対象Objectiveの判断を記録し、回答と適用を分ける。Task作成、Provider起動、Git変更、ロードマップ更新は行わない。
- SPEC-000011: Consumer固有値で意味を変える、Role外Contextを推測する、競合をCurrentとして返す。Effect: 同じProject Contextを読取りで返し、Consumer固有Storeや正本変更を発生させない。

- 入力が固有Recoveryを定義しない場合、Architectureから追加しない。
- 結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める。

## 8. 品質・保護・運用

| 入力 | 保護する失敗境界 | 検証意図 |
|---|---|---|
| UI-000004 | Task完了だけからObjectiveの成果受入を推定する／欠測や古い値を完全な現在値と誤認する／単一Scoreや欠測した集計で健全性を断定する | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| UI-000007 | Consumerごとに異なるStoreや意味を作り、Role外Contextを推測表示する | Consumerを変えてもProject Contextの範囲、根拠、不完全性および共有分析が一致することを確認する。 |
| SPEC-000006 | 競合・欠測・開示制限を正常値で補完しない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000007 | 非開示Projectの存在を漏らさず、異なるCoverageを同等と扱わない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000002 | 対象、同じ調停の試行と根拠、現在の受入条件または認可を確認できない場合は、判断を適用しない。 | 同じ調停のTask試行に結び付く根拠を使うこと、明示回答と適用が別であること、同じ判断の再照会が可能なこと、委任受付・Task作成・Git操作から独立していることを確認する。 |
| SPEC-000011 | Consumer固有値で意味を変える、Role外Contextを推測する、競合をCurrentとして返す | 人間、AI、MCPおよびWorkbenchで同じProject Context結果契約と非開示境界を確認する |

共通品質を理由に、入力固有の失敗、非該当Effectまたは終了条件を一つの成功状態へまとめない。

### 未確認事項・人間判断・戻り条件

| 入力 | 継承する未確認事項 | 判断者 | 現在判定 | 再評価契機 |
|---|---|---|---|---|
| UI-000004 | REQ-000003: プロジェクト運営者／PMが「目的と受入条件で節目を委ねる」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000007: プロジェクト運営者／PMが「プロジェクトの現在地を根拠と不完全性付きで理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000020: プロジェクト運営者／PMが「複数リポジトリを不完全性付きで一つのプロジェクトとして見る」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000013: 経営・管理層が「複数プロジェクトを根拠付きで比較する」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| UI-000007 | Project ContextのConsumer間同値性、更新負担および実利用時の理解負担 | 開発者を代表する利用者とQual-Lab。 | Workbench Pilotで確認する。 | Workbench Pilot、Consumer間の同値性確認、または更新負担の実測時。 |
| SPEC-000006 | REQ-000003: プロジェクト運営者／PMが「目的と受入条件で節目を委ねる」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000007: プロジェクト運営者／PMが「プロジェクトの現在地を根拠と不完全性付きで理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000020: プロジェクト運営者／PMが「複数リポジトリを不完全性付きで一つのプロジェクトとして見る」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000007 | REQ-000013: 経営・管理層が「複数プロジェクトを根拠付きで比較する」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 経営・管理層を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000002 | REQ-000002: プロジェクト運営者／PMが「複数AIへ任せる範囲と権限を理解する」を行う際の判断基準、許容負担、利用環境および失敗後の選択／REQ-000003: プロジェクト運営者／PMが「目的と受入条件で節目を委ねる」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | プロジェクト運営者／PMを代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000011 | Project Contextの物理構造、生成方式、機械可読構造およびConsumer API | 開発者を代表する利用者とQual-Lab。 | Workbench Pilotで確認する。 | Workbench PilotまたはConsumer APIの設計時。 |

Architecture固有の追加人間判断はない。これは入力の未確認事項を解消済みとする意味ではない。入力の利用者成果、振る舞い、Authority、Effectまたは失敗境界を変える必要が生じた場合は、その意味を所有するUI／SPEC工程へ戻す。

### 4.1 UI／SPEC Detailの配置制約

Detailは第2・3節のDefinition入力を置き換えず、その意味を実現する配置・操作・状態・観測の具体的制約として扱う。

| Detail Source | Source Definition | SCR／PRT／Interaction／BHV | Relation／N:N | Coverage | 未解決Gap／戻し先 |
|---|---|---|---|---|---|
| [SCR-000004／PRT-000004](../../../04_UI/Details/Areas/project-context/SCR-000004/screen.md) | UI-000004 | Screen／Partの配置、情報優先度、操作、FeedbackおよびState | Source UIとの直接Relation | Covered | v0.22固有LayoutはUI Detailへ戻す |
| [BHV-000002](../../../05_SPEC/Details/BHV-000002/behavior.md) | SPEC-000002 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |
| [BHV-000006](../../../05_SPEC/Details/BHV-000006/behavior.md) | SPEC-000006 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |
| [BHV-000007](../../../05_SPEC/Details/BHV-000007/behavior.md) | SPEC-000007 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |

担当Interaction Relation: `PRT-000004.spec-000002`、`PRT-000004.spec-000006`、`PRT-000004.spec-000007`

全体の逆引きと詳細設計領域への配置は[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)を中央統合投影とし、本定義は上記RelationのArchitecture責務を局所所有する。

## 9. 互換性・移行・成立済み能力

| 基準版Capability | 旧Owner／現行照合先 | 新Owner | 保持状態 | Evidence | Gap／移行 |
|---|---|---|---|---|---|
| 基準版なし | なし（v0.22新規） | Project Management Projection／Objective Acceptance Decision Record | 新規 | 成果受入は現行の分割保存とServer結合試験へ接続 | Workbenchの受入操作は未接続。読取り投影の検証とは区別する |

現行設計はこの比較だけに使い、UI／SPECにない望ましい意味を補わない。新規責務は基準版能力や実装Evidenceが存在するように表示しない。

## 10. 実装と検証への引き渡し

- 実装は「Project／Milestone／Objective／Task状態と複数Project比較の読取り投影」を所有するCore、Objectiveの受入判断だけを記録するPort、および外部境界を扱うAdapterを分ける。
- 対象解決→Source観測→項目別投影→必要時に比較→結果返却を段階的な結合試験で確認する。
- 受入判断Portは、終了した調停・対象Objective・判断者の権限を確認し、明示回答と適用を別に記録する。受入時は全Taskの試行完了と同じ調停に属する根拠を確認する。読取り投影、Task作成、Provider起動、Git操作、ロードマップ更新はこの判断の責務に含めない。
- 受入段階の混同、欠測の正常化、Restricted Sourceの存在漏洩、古い値の現在値化を理由別に反証する。
- 取消・cleanup・Recoveryは非該当。再観測は新しい読取りとして扱う。

## 11. 情報源と現行照合

正式入力は第2・3節のArchitecture分析だけである。次は成立済み能力とGapを照合するためにだけ参照する。

- [現行照合先](../../Details/document-model/02_Activity_Context.md)
- [現行認可の照合先](../../Details/access-management/01_Architecture.md)
- [現行照合先](../../Details/coordinator/03_Task_Architecture.md)
- [現行照合先](../../Details/mcp-server/01_Architecture.md)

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
