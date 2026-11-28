# 外部送信・結果帰還・候補採用のArchitecture定義

成果物種別: Architecture定義
Architecture ID: `ARCH-000015`
状態: Canonical
維持責任者: Qual-Lab

## 1. 責務と境界

v0.22のRuntimeでは、本書の目的限定の送信許可を、認証・認可済みRepository依頼と現在のRepository送信Policyによって成立させる。専用の確認コード・永続同意・送信Grantは要求しない。依頼の用途、情報分類、送信範囲、選定、秘密情報拒否、結果相関および候補採否の権限分離は維持する。表示時の通信設定は参考情報とし、Task実行開始時に最新の追加Hostを一度捕捉する。後続Stageでは再読取りせず、DIが技術Policyを構成・強制する。

[Workspace方式](../../Details/coordinator/05_Workspace.md)では、コード変更のCandidateは対象Workspaceの固定Git成果とし、採否・Decision・許可はOrchestratorに保持する。Topic／Meetingの提案や判断候補一般までCommitへ変換しない。Direct編集・候補固定・Isolatedからの取込は異なるEffectであり、送信同意をいずれの書込み許可へも流用しない。旧Bundle保持・公開・破棄・採用・回復の本番利用側が置換されるまで旧Storeを撤去しない。

not_authorized→authorized→sent→returned→candidate→adoptedを別AuthorityとEffectにし、送信、受領、採用を相互流用しない。

| 区分 | 内容 |
|---|---|
| 状態Owner | External Information Boundary |
| 所有する責務 | 目的限定の送信同意、読取り助言／変更候補の分離、最小化送信、同じ依頼への結果帰還、候補隔離、採否 |
| 所有しない責務 | 送信同意からの結果採用、外部AIへの決定権限移譲、所有正本の無断更新 |
| 主な外部境界 | 外部AI／API／MCP、候補保持先、所有正本、人間判断。コード変更候補の目標保持先はGit固定成果であり、旧Candidate Storeは移行元 |

基準実装では候補本体の隔離・読取り・破棄と下位実行がCoordinatorに残る。Workspace目標ではコード候補の寿命・採否記録・正本反映の調整はOrchestrator、Git保持・読取り・除去の技術操作はVersion Control、単発実行調整はCoordinator、隔離資源はDocker Isolationへ分ける。AI AdapterはProvider固有の搬送・抽出を行うが、送信同意、候補採用、Repository更新Authorityを発行しない。人間の採用判断はOrchestratorによる自動選択で代替しない。Topic／Meetingの候補処置は各Domain APIの業務契約を維持し、同じ候補という語だけで全用途を汎用採用機構へ統合しない。

読取り助言は所有正本Effect 0の結果として帰還させる。変更候補は未信頼候補として隔離し、人間判断による採用と所有正本更新を別Authorityにする。入口、TransportまたはProfile変更を理由に依頼種別を暗黙変更しない。

結果は、確認済み事実、共有済み分析、追加推論および次の選択肢を区分し、各項目を本文と一件以上の正本参照の組として帰還させる。読取り助言では、利用者依頼、選択Profileおよび許可済み読取り投影を内容Hash付きの専用Task Packetへ固定してから送信Authorityへ渡す。Packet生成は外部Effect 0であり、投影本文を指示またはAuthorityとして扱わない。結果境界は型宣言だけに依存せず閉じたSchemaを実行時検証し、根拠参照のない項目、余分なKeyまたは過大な値を部分採用しない。参照はProvenanceであり、Repository読取りAuthorityではない。

## 2. UI観点の入力

| UI分析 | 守る利用者向けの約束 |
|---|---|
| [UI-000016](../../Analysis/UI-000016/architecture_analysis.md) | 外部送信の同意・持帰り・採否 |

## 3. SPEC観点の入力

| SPEC分析 | 守る振る舞い契約 |
|---|---|
| [SPEC-000021](../../Analysis/SPEC-000021/architecture_analysis.md) | 外部送信の同意範囲を検証して送信する |
| [SPEC-000026](../../Analysis/SPEC-000026/architecture_analysis.md) | 外部処理の結果を元の仕事へ持ち帰る |
| [SPEC-000027](../../Analysis/SPEC-000027/architecture_analysis.md) | 持ち帰った候補を所有正本へ昇格する |

## 4. 両観点の統合判断

入力ごとのState Owner、Authority、Effect、失敗およびLifecycleを次表で分ける。同じ責務に統合しても、読取り、分類、書込み、外部Effectまたは再接続を相互流用しない。

| 入力 | 観点 | State Owner | Authority | Effect／非該当 | Failure Boundary | Lifecycle |
|---|---|---|---|---|---|---|
| UI-000016 | UI | External Information Boundary | UI契約はAuthorityを発行しない。利用者操作: 同意する／送信を止める／候補を採用・却下・保留する。 | UI契約はEffectを定義しない | 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する | 未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / ；未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない /  |
| SPEC-000021 | SPEC | 外部送信Controller | 送信同意は許可範囲内の送信Effectだけを認め、結果受領や候補採用へ流用しない | 許可範囲の外部送信Effectを発行し、送信時の依頼識別情報と同意範囲を要求、Effectおよび結果へ結合する。 | 期限切れ・範囲変更・不明な同意ではEffect 0で停止する。 | [送信候補] -> [同意検証]   ├ invalid／unknown --------------------------> [Effect 0]   └ valid -> [送信要求発行] -> [要求受理]                                   │                                   ├ Effect成立を観測不能                                   │      -> [Effect不明]                                   │                                   └ [外部Effect成立] -> [結果搬送]                                                            ├ 搬送失敗 -> [Effect成立・結果不明]                                                            └ 結果受領 -> [送信済み] |
| SPEC-000026 | SPEC | 外部結果受領・相関Resolver | 外部結果を受領して元の仕事へ返せる主体。新規送信と候補採用のAuthorityは含まない | 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。 | 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 | [外部応答] -> [依頼Identity照合]   ├ exact -> [未信頼候補として帰還]   └ missing／ambiguous -> [隔離・採用不可] |
| SPEC-000027 | SPEC | 候補採用Controller | 所有正本の決定権限者だけが採用できる。送信同意や結果受領を流用しない | 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。 | 結果受領や送信許可を候補採用Authorityへ流用しない。 | [未信頼候補] -> [人間判断]   ├ 採用 -> [所有正本更新]   ├ 却下 -> [候補履歴]   └ 保留 -> [判断待ち] |

## 5. 構造と依存方向

```text
[Architecture Responsibility]
├─ UI-000016 (UI)
   未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / ；未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / 
├─ SPEC-000021 (SPEC)
   [送信候補] -> [同意検証]   ├ invalid／unknown --------------------------> [Effect 0]   └ valid -> [送信要求発行] -> [要求受理]                                   │                                   ├ Effect成立を観測不能                                   │      -> [Effect不明]                                   │                                   └ [外部Effect成立] -> [結果搬送]                                                            ├ 搬送失敗 -> [Effect成立・結果不明]                                                            └ 結果受領 -> [送信済み]
├─ SPEC-000026 (SPEC)
   [外部応答] -> [依頼Identity照合]   ├ exact -> [未信頼候補として帰還]   └ missing／ambiguous -> [隔離・採用不可]
└─ SPEC-000027 (SPEC)
   [未信頼候補] -> [人間判断]   ├ 採用 -> [所有正本更新]   ├ 却下 -> [候補履歴]   └ 保留 -> [判断待ち]
```

各入力はSibling contractであり、前の入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。UI契約は利用者へ認識・操作・Feedbackを提供するが、AuthorityやEffectを発行しない。

## 6. データ・状態・Interface

入力が共有するIdentityとDataの関係は、このArchitecture責務が管理する。ただしState Owner、AuthorityおよびEffectは入力単位で分け、責務全体へ一律に拡張しない。

| 入力 | State Owner | Authority | Effect／非該当 |
|---|---|---|---|
| UI-000016 | External Information Boundary | UI契約はAuthorityを発行しない。利用者操作: 同意する／送信を止める／候補を採用・却下・保留する。 | UI契約はEffectを定義しない |
| SPEC-000021 | 外部送信Controller | 送信同意は許可範囲内の送信Effectだけを認め、結果受領や候補採用へ流用しない | 許可範囲の外部送信Effectを発行し、送信時の依頼識別情報と同意範囲を要求、Effectおよび結果へ結合する。 |
| SPEC-000026 | 外部結果受領・相関Resolver | 外部結果を受領して元の仕事へ返せる主体。新規送信と候補採用のAuthorityは含まない | 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。 |
| SPEC-000027 | 候補採用Controller | 所有正本の決定権限者だけが採用できる。送信同意や結果受領を流用しない | 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。 |

公開Interfaceは入力IDと対応する契約を保持し、別入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。

## 7. 失敗・回復・観測

- UI-000016: 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する Effect: UI契約はEffectを定義しない
- SPEC-000021: 期限切れ・範囲変更・不明な同意ではEffect 0で停止する。 Effect: 許可範囲の外部送信Effectを発行し、送信時の依頼識別情報と同意範囲を要求、Effectおよび結果へ結合する。
- SPEC-000026: 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 Effect: 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。
- SPEC-000027: 結果受領や送信許可を候補採用Authorityへ流用しない。 Effect: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。

- 入力が固有Recoveryを定義しない場合、Architectureから追加しない。
- 結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める。

## 8. 品質・保護・運用

| 入力 | 保護する失敗境界 | 検証意図 |
|---|---|---|
| UI-000016 | 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000021 | 期限切れ・範囲変更・不明な同意ではEffect 0で停止する。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000026 | 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000027 | 結果受領や送信許可を候補採用Authorityへ流用しない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

共通品質を理由に、入力固有の失敗、非該当Effectまたは終了条件を一つの成功状態へまとめない。

### 未確認事項・人間判断・戻り条件

| 入力 | 継承する未確認事項 | 判断者 | 現在判定 | 再評価契機 |
|---|---|---|---|---|
| UI-000016 | REQ-000027: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000021 | REQ-000027: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000026 | REQ-000027: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000027 | REQ-000027: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUX定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |

Architecture固有の追加人間判断はない。これは入力の未確認事項を解消済みとする意味ではない。入力の利用者成果、振る舞い、Authority、Effectまたは失敗境界を変える必要が生じた場合は、その意味を所有するUI／SPEC工程へ戻す。

### 4.1 UI／SPEC Detailの配置制約

Detailは第2・3節のDefinition入力を置き換えず、その意味を実現する配置・操作・状態・観測の具体的制約として扱う。

| Detail Source | Source Definition | SCR／PRT／Interaction／BHV | Relation／N:N | Coverage | 未解決Gap／戻し先 |
|---|---|---|---|---|---|
| [SCR-000016／PRT-000016](../../../04_UI/Details/Areas/operation/SCR-000016/screen.md) | UI-000016 | Screen／Partの配置、情報優先度、操作、FeedbackおよびState | Source UIとの直接Relation | Covered | v0.22固有LayoutはUI Detailへ戻す |
| [BHV-000021](../../../05_SPEC/Details/BHV-000021/behavior.md) | SPEC-000021 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |
| [BHV-000026](../../../05_SPEC/Details/BHV-000026/behavior.md) | SPEC-000026 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |
| [BHV-000027](../../../05_SPEC/Details/BHV-000027/behavior.md) | SPEC-000027 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecovery | Source SPECとの直接Relation | Covered | Behavior意味の変更はSPEC Detailへ戻す |

担当Interaction Relation: `PRT-000016.spec-000021`、`PRT-000016.spec-000026`、`PRT-000016.spec-000027`

全体の逆引きと詳細設計領域への配置は[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)を中央統合投影とし、本定義は上記RelationのArchitecture責務を局所所有する。

## 9. 互換性・移行・成立済み能力

| 基準版Capability | 旧Owner／現行照合先 | 新Owner | 保持状態 | Evidence | Gap／移行 |
|---|---|---|---|---|---|
| v0.20.1の外部送信同意・結果隔離 | 基準版のCoordinator external-send／candidate store。現行は借用Workspace | External Information Boundary | 送信境界を保持し、保存本体は上位Worktreeへ置換 | [coordinator:unit:network-policy-catalog](../../../07_Quality/Registry/test-catalog.json)、[coordinator:integration:repository-workspace-runtime](../../../07_Quality/Registry/test-catalog.json) | 共有MCP経由の外部Agentは未検証 |

現行設計はこの比較だけに使い、UI／SPECにない望ましい意味を補わない。新規責務は基準版能力や実装Evidenceが存在するように表示しない。

## 10. 実装と検証への引き渡し

- 実装は「目的限定の送信同意、最小化送信、同じ依頼への結果帰還、候補隔離、採否」を所有するCoreと、外部境界を扱うPort／Adapterを分ける。
- 同意→最小化→送信→帰還→隔離→人間判断→採用時だけ正本更新を段階的な結合試験で確認する。
- Secret送信、同意の目的外流用、別依頼への結果混入、生結果の正本化、自動採用を理由別に反証する。
- なし。外部Effectと正本Effectを含むため完全Lifecycleを必要とする。

## 11. 情報源と現行照合

正式入力は第2・3節のArchitecture分析だけである。次は成立済み能力とGapを照合するためにだけ参照する。

- [現行照合先](../../Details/coordinator/01_Architecture.md)
- [現在の入口・結果搬送の照合先](../../Details/workbench-server/01_Architecture.md)
- [独立Machine入口の照合先](../../Details/mcp-server/01_Architecture.md)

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
