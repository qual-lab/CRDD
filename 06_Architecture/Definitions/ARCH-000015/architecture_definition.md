# 外部送信・結果帰還・候補採用のArchitecture定義

成果物種別: Architecture定義
Architecture ID: `ARCH-000015`
状態: Canonical
維持責任者: Qual-Lab
最終更新日: 2026-12-15

## 1. 責務と境界

v0.22では、Taskの外部送信を認証・認可済みの依頼と固定したTask定義・Repository改訂に結び付ける。結果は元の試行に対応付ける。Repository固有の外部送信方針、専用の確認コード、永続同意、送信Grantは使わない。

- 人間の決定権限者は依頼前に、目的と操作に照らして作業領域全体の情報分類、契約条件、提供元（Provider）の保持・削除条件を確認し、送信の可否を判断する。
- 作業指示（Task Packet）には目的、受入条件、役割、追加通信先など、依頼に必要な最小限の情報を明示する。実行役に示す変更可能なパス（`allowedPaths`）と読取り対象（`readPaths`）は作業指示であり、ファイルへのアクセスを制限しない。
- AIは選択した作業ツリーを読める。管理領域（`.git`・`.crdd`）を遮蔽し、確認役には入れ子のリポジトリ（確認済みのサブモジュールを除く）と既知の機密パス、認識済みの秘密を含むファイルも見せない。ルートの `.crdd-tmp` は覆わず、内容も検査しない。
- 選択したProvider・モデル、固定したTask定義・リポジトリ改訂との一致を確認し、不一致や確認不能なら送信しない。認識済みの秘密を含む入力を拒否し、送信直前にServerが当該依頼の認可を再確認する。
- Dockerの通信先はProviderの固定先と追加通信先に限る。表示は参考情報とし、各段のTask Packetを発行するたびに `network-policy.json` を読む。ファイルがない場合の既定値と明示した一覧の扱いは[構成モデルの追加通信先の設定](../../Details/configuration-model/01_Architecture.md#network-policy)に従う。不正または読取り不能なら起動しない。
- リポジトリへの書込み権限を持つ人の変更は、プルなどで取り込むと設定に反映される。Serverホスト上でこのファイルに書き込める人も直接変更できる。残存リスクとして、試行中に変更すると、同じ試行でも後続の段には変更後の追加通信先が適用される。
- 未知の秘密がないことやProvider側での契約履行は自動で保証しない。

[Workspace方式](../../Details/coordinator/05_Workspace.md)では、作業領域のコード変更を通常のGitコミットとして扱い、明示のマージで取り込む。送信許可や試行の結果をコミット・マージの書込み許可へ流用しない。旧Workspace候補の固定・採否・終了・回復入口は廃止した。Topic／Meetingの提案や判断候補は各業務契約に従い、旧Workspace候補やGitコミットに読み替えない。

送信許可、実際の外部送信、結果の受領、正本への反映は別々に判断する。Taskの結果が返っただけではGitの変更を取り込まず、業務上の採否も確定しない。

| 区分 | 内容 |
|---|---|
| 状態Owner | External Information Boundary |
| 所有する責務 | 目的に限った送信、必要最小限の情報、元の試行への結果相関、書込み権限との分離 |
| 所有しない責務 | 内蔵の相談、Git操作、業務上の採否、外部AIへの決定権限移譲 |
| 主な外部境界 | 外部の提供元、情報の正本、Task試行、作業領域、人間の判断 |

CoordinatorはTask実行を調整し、AI Adapterは提供元ごとの搬送・結果の抽出、Docker Isolationは隔離資源と通信の制御、Version ControlはGitの技術操作を担当する。AI AdapterはRepositoryの書込み権限を発行しない。Workbenchに相談用の依頼・結果の入口はなく、対話はMCPクライアントが所有する。

Taskの実行指示を元の操作、選定、許可済みの範囲に結び付け、結果は元の試行へ返す。結果に含まれる記述や参照は新しい実行指示でも読取り権限でもない。結果不明を未送信とみなさず、外部処理を自動再送しない。

以下のUI／SPEC対応表にある「候補」「採用」は、各入力が扱う一般の外部結果と業務判断を示す。退役したWorkspace候補の保存、専用の採否API、内蔵相談、またはそれらの実装済み判定を表さない。

## 2. UI観点の入力

| UI分析 | 守る利用者向けの約束 |
|---|---|
| [UI-000016](../../Analysis/UI-000016/architecture_analysis.md) | 外部送信の許可・持帰り・採否 |

## 3. SPEC観点の入力

| SPEC分析 | 守る振る舞い契約 |
|---|---|
| [SPEC-000021](../../Analysis/SPEC-000021/architecture_analysis.md) | 送信先・範囲・認可を確認して外部へ送信する |
| [SPEC-000026](../../Analysis/SPEC-000026/architecture_analysis.md) | 外部処理の結果を元の仕事へ持ち帰る |
| [SPEC-000027](../../Analysis/SPEC-000027/architecture_analysis.md) | 持ち帰った候補を所有正本へ昇格する |

## 4. 両観点の統合判断

入力ごとのState Owner、Authority、Effect、失敗およびLifecycleを次表で分ける。同じ責務に統合しても、読取り、分類、書込み、外部Effectまたは再接続を相互流用しない。

| 入力 | 観点 | State Owner | Authority | Effect／非該当 | Failure Boundary | Lifecycle |
|---|---|---|---|---|---|---|
| UI-000016 | UI | External Information Boundary | UI契約はAuthorityを発行しない。利用者操作: 依頼前に今回の送信を許可する／送信を止める／候補を採用・却下・保留する。 | UI契約はEffectを定義しない | 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する | 未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / ；未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない /  |
| SPEC-000021 | SPEC | 外部送信Controller | 当該依頼の認可は許可範囲内の送信Effectに限り、結果受領や候補採用へ流用しない | 許可範囲内で送信し、要求、外部Effect、結果を元の依頼識別情報・試行・送信範囲に対応付ける。 | 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。認可の失効・取消・確認不能を含む。 | [送信候補] -> [送信先・範囲・認可の確認]   ├ invalid／unknown --------------------------> [Effect 0]   └ valid -> [送信要求発行] -> [要求受理]                                   │                                   ├ Effect成立を観測不能                                   │      -> [Effect不明]                                   │                                   └ [外部Effect成立] -> [結果搬送]                                                            ├ 搬送失敗 -> [Effect成立・結果不明]                                                            └ 結果受領 -> [送信済み] |
| SPEC-000026 | SPEC | 外部結果受領・相関Resolver | 外部結果を受領して元の仕事へ返せる主体。新規送信と候補採用のAuthorityは含まない | 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。 | 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 | [外部応答] -> [依頼Identity照合]   ├ exact -> [未信頼候補として帰還]   └ missing／ambiguous -> [隔離・採用不可] |
| SPEC-000027 | SPEC | 候補採用Controller | 所有正本の決定権限者だけが採用できる。送信許可（当該依頼の認可）や結果受領を流用しない | 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。 | 結果受領や送信許可を候補採用Authorityへ流用しない。 | [未信頼候補] -> [人間判断]   ├ 採用 -> [所有正本更新]   ├ 却下 -> [候補履歴]   └ 保留 -> [判断待ち] |

## 5. 構造と依存方向

```text
[Architecture Responsibility]
├─ UI-000016 (UI)
   未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / ；未許可（not_authorized）／許可済み（authorized）／要求済み（requested）／受理済み（accepted）／Effect不明（effect_unknown）／Effect成立（effect_established）／Effect成立・結果不明（effect_established_result_unknown）／送信済み（sent）／返却済み（returned）／候補（candidate）／採用（adopted） / 送信候補→境界確認→最小情報→要求→受理→Effect不明なら成立を推測せず同じ依頼を再観測／Effect成立なら結果観測／Effect成立・結果不明なら成立済みEffectを保持して結果搬送または再観測→出所付き結果→採否。採用は候補が所有正本へ反映された状態、却下・保留は同じ候補と出所へ結合した判断（Decision）の結果値として示し、Candidate状態へ追加しない。自動再送は行わない / 
├─ SPEC-000021 (SPEC)
   [送信候補] -> [送信先・範囲・認可の確認]   ├ invalid／unknown --------------------------> [Effect 0]   └ valid -> [送信要求発行] -> [要求受理]                                   │                                   ├ Effect成立を観測不能                                   │      -> [Effect不明]                                   │                                   └ [外部Effect成立] -> [結果搬送]                                                            ├ 搬送失敗 -> [Effect成立・結果不明]                                                            └ 結果受領 -> [送信済み]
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
| UI-000016 | External Information Boundary | UI契約はAuthorityを発行しない。利用者操作: 依頼前に今回の送信を許可する／送信を止める／候補を採用・却下・保留する。 | UI契約はEffectを定義しない |
| SPEC-000021 | 外部送信Controller | 当該依頼の認可は許可範囲内の送信Effectに限り、結果受領や候補採用へ流用しない | 許可範囲内で送信し、要求、外部Effect、結果を元の依頼識別情報・試行・送信範囲に対応付ける。 |
| SPEC-000026 | 外部結果受領・相関Resolver | 外部結果を受領して元の仕事へ返せる主体。新規送信と候補採用のAuthorityは含まない | 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。 |
| SPEC-000027 | 候補採用Controller | 所有正本の決定権限者だけが採用できる。送信許可（当該依頼の認可）や結果受領を流用しない | 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。 |

公開Interfaceは入力IDと対応する契約を保持し、別入力のAuthority、EffectまたはLifecycleを暗黙に継承しない。

## 7. 失敗・回復・観測

- UI-000016: 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する Effect: UI契約はEffectを定義しない
- SPEC-000021: 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。認可の失効・取消・確認不能を含む。 Effect: 許可範囲内で送信し、要求、外部Effect、結果を元の依頼識別情報・試行・送信範囲に対応付ける。
- SPEC-000026: 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 Effect: 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。
- SPEC-000027: 結果受領や送信許可を候補採用Authorityへ流用しない。 Effect: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。

- 入力が固有Recoveryを定義しない場合、Architectureから追加しない。
- 結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める。

## 8. 品質・保護・運用

| 入力 | 保護する失敗境界 | 検証意図 |
|---|---|---|
| UI-000016 | 接続済みを包括許可とする、Effect不明またはEffect成立・結果不明を未送信と誤認して二重送信する、外部反応や依存新版を要求・因果・方針へ自動昇格する | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000021 | 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。認可の失効・取消・確認不能を含む。 | 選択と固定したTask定義・改訂の不一致で送信せず、結果を元の依頼・試行・送信範囲に対応付け、結果不明でも自動再送しないことを確認する。 |
| SPEC-000026 | 送信時の識別情報へ結合できない結果は採用可能な候補へしない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |
| SPEC-000027 | 結果受領や送信許可を候補採用Authorityへ流用しない。 | 正常、境界、失敗、判断不能および対応関係を、具体的な試験手順を先取りせず観測可能な意味で確認する。 |

共通品質を理由に、入力固有の失敗、非該当Effectまたは終了条件を一つの成功状態へまとめない。

### 未確認事項・人間判断・戻り条件

| 入力 | 継承する未確認事項 | 判断者 | 現在判定 | 再評価契機 |
|---|---|---|---|---|
| UI-000016 | REQ-000040、REQ-000041: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000021 | REQ-000040、REQ-000041: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000026 | REQ-000040、REQ-000041: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |
| SPEC-000027 | REQ-000040、REQ-000041: 外部へ渡す情報の所有者が「送信範囲を理解し帰還結果を候補として扱う」を行う際の判断基準、許容負担、利用環境および失敗後の選択 | 外部へ渡す情報の所有者を代表する利用者とQual-Lab。 | 後続の実利用確認が必要。現在のUC定義をCanonical化する判断を止める事項ではない。 | 対象利用者による実利用確認、前提変更、または後続工程でこの未確認事項が成立条件へ影響すると判明した時。 |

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
| v0.20.1の外部送信同意・結果隔離 | 基準版の外部送信受付とWorkspace候補の保存 | Task実行時の外部送信境界とVersion Controlの通常Git操作 | 送信と書込みの権限分離を保持。内蔵相談とWorkspace候補の専用処理は退役 | [試験台帳](../../../07_Quality/Registry/test-catalog.json)の通信方針と作業領域の試験 | 旧処理の試験は現行機能の成立に算入せず、共有MCP経由の外部Agentは未検証 |
| リポジトリ単位の送信停止 | 旧外部送信方針の `enabled: false` | 当該依頼の認可はServerが担当 | 退役（2026-12-15に利用者が了承） | [CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)の送信許可（D2） | 旧設定では停止できない。依頼前に人間が送信の可否を確認する |

現行設計はこの比較だけに使い、UI／SPECにない望ましい意味を補わない。新規責務は基準版能力や実装Evidenceが存在するように表示しない。

## 10. 実装と検証への引き渡し

- 現在の送信許可、情報の最小化、提供元への搬送、元のTask試行への結果相関を別々に確認する。
- 通常のGitコミットと明示のマージを、外部送信や結果搬送から独立した操作として検証する。Topic／Meetingなどの業務上の判断は、それぞれの契約で確認する。
- 秘密情報の送信、送信許可の目的外流用、別試行への結果混入、結果を根拠とする無断の正本更新を理由別に反証する。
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
