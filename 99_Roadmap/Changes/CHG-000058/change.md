# 変更トレース: 推論コンテキストと設計意図

変更ID: `CHG-000058`
- 状態: `Released`
- 決定権限者: Qual-Lab
- 判断日: 2026-09-02
- 対象: 成果物へ吸収されて失われる工程内の判断根拠を、再利用・変更・検証可能なコンテキストとして保持するCRDD工程強化
- 対象リリース: `v0.19.0`
- 変更分類: `breaking`
- `migration_required`: `true`。現在または再開対象の専門判断、認知意図および外部コミュニケーションだけを適用判定し、完了済み履歴の遡及改稿や専用ファイルの新設は要求しない
- リリースレベル: `MINOR`
- リリース: `v0.19.0`（2026-09-05）

正本: [旧参照][CRDD自身のDiscovery](../../../01_Discovery/Analysis/EXP-000009/exploration.md)、[スキル](../../../11_Skill.md#23-expert-exploration-and-convergence-contract)、[課題探索・要求形成](../../../21_Discovery.md#34-decision-changing-evidence)、[UX](../../../22_UX.md#transformation-contract)、[IA](../../../23_IA.md#transformation-contract)、[UI](../../../25_UI.md#transformation-contract)、[外部コミュニケーション](../../../17_Communication.md#3-外部コミュニケーションのコンテキスト)、[検証](../../../29_Verification.md#27-プロダクトコンテキストと体験の検証)

## 1. Triggerと人間の判断

工程構造、成果物責務および工程間Contextが成熟しても、熟練者が成果物を作る前に行った根拠、仮説、代替、意図およびトレードオフが成果物へ吸収されると、後続AIが「なぜこの構造なのか」を再現できないことが分かった。人間の決定権限者は、推論全文を保存するのではなく、判断を再利用・変更・検証するために必要な推論コンテキストをv0.19で強化する方向を採用した。

## 2. 確認したCurrent State

- `11_Skill.md`は専門探索・比較・批評・収束の骨格を持つが、工程間で再利用する推論要素の境界は明示していなかった。
- Discoveryは事実、解釈、仮説、確信度を分けるが、複数の機会候補から対象・位置づけ・解決方向を選ぶ理由の接続が弱かった。
- UX、IA、UIおよびCommunicationは認知、情報優先度、視覚表現の責務を持つが、現在状態から判断可能な状態へ至る意図と必要な根拠／情報の連鎖は明示されていなかった。
- 検証は認知負荷、情報優先度および視覚品質を扱うが、認知意図を仮説として観測結果へ戻す経路は明示されていなかった。

### 影響ファイル

<details>
<summary>全ファイルを表示</summary>

- [`00_Overview.md`](<../../../00_Overview.md>)
- `01_Discovery/01_CRDD_Product_Discovery.md`（削除または旧Path）
- [`01_Principles.md`](<../../../01_Principles.md>)
- [`02_Terminology.md`](<../../../02_Terminology.md>)
- [`02_UX/01_User_Experience.md`](<../../../02_UX/01_User_Experience.md>)
- [`03_Documentation.md`](<../../../03_Documentation.md>)
- [`03_IA/01_Information_Architecture.md`](<../../../03_IA/01_Information_Architecture.md>)
- [`04_Agent_Organization.md`](<../../../04_Agent_Organization.md>)
- [`04_UI/01_User_Interface.md`](<../../../04_UI/01_User_Interface.md>)
- [`05_Autonomous_Operation.md`](<../../../05_Autonomous_Operation.md>)
- [`05_SPEC/01_Behavior_Specification.md`](<../../../05_SPEC/01_Behavior_Specification.md>)
- [`06_Architecture/Details/coordinator/01_Architecture.md`](<../../../06_Architecture/Details/coordinator/01_Architecture.md>)
- [`06_Architecture/Details/coordinator/02_Threat_Model.md`](<../../../06_Architecture/Details/coordinator/02_Threat_Model.md>)
- `06_Architecture/Details/coordinator/03_Project_Runtime_Design.md`（削除または旧Path）
- [`07_Quality/01_Quality_Center.md`](<../../../07_Quality/01_Quality_Center.md>)
- [`07_Quality/03_Verification_Design.md`](<../../../07_Quality/03_Verification_Design.md>)
- `07_Quality/Verification_Results/2026-09-02_Communication_Closure_Verification.md`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-03_Project_Runtime_Final_Signed_E2E.json`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-03_Project_Runtime_Final_Signed_E2E.md`（削除または旧Path）
- [`10_Agent.md`](<../../../10_Agent.md>)
- [`11_Skill.md`](<../../../11_Skill.md>)
- [`12_Change.md`](<../../../12_Change.md>)
- [`13_Release.md`](<../../../13_Release.md>)
- [`14_Workflow.md`](<../../../14_Workflow.md>)
- [`15_Progress.md`](<../../../15_Progress.md>)
- [`16_Quality_Assurance.md`](<../../../16_Quality_Assurance.md>)
- [`17_Communication.md`](<../../../17_Communication.md>)
- [`18_Context_Dependency.md`](<../../../18_Context_Dependency.md>)
- [`19_Maintenance.md`](<../../../19_Maintenance.md>)
- [`21_Discovery.md`](<../../../21_Discovery.md>)
- [`22_UX.md`](<../../../22_UX.md>)
- [`23_IA.md`](<../../../23_IA.md>)
- [`24_UI_Behavior_Specification.md`](<../../../24_UI_Behavior_Specification.md>)
- [`25_UI.md`](<../../../25_UI.md>)
- [`26_Behavior_Specification.md`](<../../../26_Behavior_Specification.md>)
- [`27_Architecture.md`](<../../../27_Architecture.md>)
- [`28_Implementation.md`](<../../../28_Implementation.md>)
- [`29_Verification.md`](<../../../29_Verification.md>)
- [旧参照][`40_Develop/coordinator/bin/coordinator.ts`](<../../../40_Develop/coordinator/bin/coordinator.ts>)
- `40_Develop/coordinator/runtime/project-runtime-design-traceability.json`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/core/project-runtime-design-traceability.ts`](<../../../40_Develop/coordinator/src/core/project-runtime-design-traceability.ts>)
- [旧参照][`40_Develop/coordinator/src/security/claude-docker-runtime-adapter.ts`](<../../../40_Develop/coordinator/src/security/claude-docker-runtime-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/codex-docker-runtime-adapter.ts`](<../../../40_Develop/coordinator/src/security/codex-docker-runtime-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/coordinator-task-runtime.ts`](<../../../40_Develop/coordinator/src/security/coordinator-task-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-process-controller.ts`](<../../../40_Develop/coordinator/src/security/docker-process-controller.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-runtime-internal.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-runtime-internal.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-runtime.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-runtime.ts>)
- `40_Develop/coordinator/src/security/mcp-project-runtime-adapter.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/mcp-project-runtime-stdio.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-package-filesystem.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-package-filesystem.ts>)
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-durable-foundation.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-durable-foundation.ts>)
- `40_Develop/coordinator/src/security/project-runtime-execution.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-objective-intake.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-objective-intake.ts>)
- `40_Develop/coordinator/src/security/project-runtime-public-runtime.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-single-task-adapter.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-single-task-adapter.ts>)
- `40_Develop/coordinator/src/security/project-runtime-state.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-runtime.contract.test.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/tests/fixtures/project-runtime-lease-race-probe.ts`](<../../../40_Develop/coordinator/tests/fixtures/project-runtime-lease-race-probe.ts>)
- `40_Develop/coordinator/tests/mcp-project-runtime-adapter.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/mcp-project-runtime-stdio.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-durable-foundation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-execution.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-full-flow.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-integration.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-objective-intake.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-public-runtime.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-queue-priority.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/project-runtime-state.contract.test.ts`（削除または旧Path）
- [`51_Document_Audit.md`](<../../../51_Document_Audit.md>)
- [`52_Conformance_Audit.md`](<../../../52_Conformance_Audit.md>)
- [`53_Gap_Impact_Audit.md`](<../../../53_Gap_Impact_Audit.md>)
- `90_Release/Changes/CHG-000057_Minimum_AI_Native_Project_Runtime.md`（削除または旧Path）
- `90_Release/Changes/CHG-000058_Reasoning_Context_and_Design_Intent.md`（削除または旧Path）
- `90_Release/Changes/CHG-000059_Dogfooding_Assurance_Route_and_Readability.md`（削除または旧Path）
- `90_Release/Changes/CHG-000060_CRDD_Brand_Icon_Adoption.md`（削除または旧Path）
- `90_Release/Changes/README.md`（削除または旧Path）
- `99_Roadmap/01_Product_Roadmap.md`（削除または旧Path）
- [`99_Roadmap/Changes/CHG-000058/change.md`](<../../../99_Roadmap/Changes/CHG-000058/change.md>)
- [`AGENTS.md`](<../../../AGENTS.md>)
- [`CHANGELOG.md`](<../../../CHANGELOG.md>)
- [`README.md`](<../../../README.md>)
- [`template/80_Communication/01_Communication.md`](<../../../template/80_Communication/01_Communication.md>)
- [`template/AGENTS.md`](<../../../template/AGENTS.md>)

</details>

## 3. Change Intent

根拠、解釈、仮説、代替、意図、不確実性、制約、トレードオフ、判断、判断理由、観測結果および学びを、複数工程で再利用できる推論要素の候補として定める。各工程は必要な要素だけを用い、v0.19では認知推論（Cognitive Reasoning）と選択推論（Choice Reasoning）の2経路で有用性、粒度、検証可能性および記録負荷を自己適用する。

## 4. 責務境界

- 認知推論はUX、IA、UIおよびCommunicationで、現在状態、障壁、不確実性、必要な認知変化、必要な根拠／情報、目標状態、判断／行動および観測結果を接続する。
- 選択推論はDiscovery、プロダクト方向およびCommunicationとの境界で、機会候補、判断状況、比較観点、根拠／確信度、代替、トレードオフ、対象選択、位置づけ仮説、採用する解決方向および人間判断を接続する。
- Discoveryは市場、対象状況、既存代替、価値、機会および差別化根拠を所有する。Communicationは外部で用いる比較枠、形成したい理解、主張、メッセージ、成果物および媒体を所有する。位置づけは両者の第二正本ではない。
- UXは認知意図、IAは必要な根拠／情報の関係・開示・構造、UIは注意・視覚階層・操作・フィードバックへの具体化を所有する。

## 5. 目指さないこと

- 認知推論をCRDD全体の唯一のReasoning Modelにしない。
- 全工程へ固定Schema、固定点数、固定質問票、固定数の代替案または専用ファイルを要求しない。
- 内部推論全文、個人の内面、根拠のない認知状態またはAI推定を正本へ保存しない。
- クリック、転換、完了、AI／VLM評価等の単一指標から、意図した理解や因果関係を成立済みと推定しない。
- Architecture、Quality、Operationその他の推論パターンを、代表2経路の根拠なしにv0.19の必須Scopeへ追加しない。
- 新しいReasoning Database、工程または第二正本を作らない。


## 6. 検証義務

代表ケースで少なくとも次を確認する。

| 経路 | 正常 | 準正常・境界 | 異常・判定不能 |
|---|---|---|---|
| 認知推論 | 認知意図から必要な根拠／情報、IA、UI、観測へ接続できる | 一部要素だけで判断を再現でき、不要な項目を省略できる | 根拠なしの認知断定、情報欠落を強調で代替、単一指標から成立推定を拒否 |
| 選択推論 | 複数候補から比較観点、根拠、代替、トレードオフ、人間判断を追跡できる | 固定Scoreなしで対象固有の比較観点を選べる | PositioningがDiscoveryを上書き、未採用案がRequirementへ昇格、判断権限不明では確定しない |
| 変更利用 | 後続AIが上位意図を保持して成果物を変更できる | 必要なReasoningだけを既存成果物へ統合できる | Template埋めが増えるだけ、内部推論全文が必要、第二正本化する場合は不成立 |
| 学び | 観測結果を仮説の支持・反証・更新へ戻せる | 測定不能範囲と再評価契機を示せる | 行動指標だけで原因・理解・価値を確定しない |

適用境界は、非自明な候補選択、成果物だけで変更理由を再構成できない変更、利用者の理解・判断が成果を左右する設計、観測後に仮説を更新する対象を発火例とする。誤字、一意な変換、判断を変えない機械更新、成果物自身で理由が足りる変更を非発火例とする。不足時はReasoningを生成して埋めず、判断所有者または必要根拠へ戻す。

履歴検証では、当時の仮説・判断、新しい観測、更新後の仮説および現在有効なIntentを上書きせず区別する。AI利用検証では、対象成果物へ関係する上位Intent、Decision／Trade-off、Evidenceおよび現在有効なHypothesisだけを投影し、全量投入、古い仮説の現在値化、競合の無断統合、情報不足の生成補完を拒否する。使用したReasoningと対象改訂版を追跡できることを確認する。

有用性は、AIによる変更判断の改善、工程間の伝播漏れ、判断の逆方向追跡、後工程Finding、必要な記録量および再利用価値から評価する。文書量や記入率を成功指標にしない。

## 7. CHG-000057との関係

本変更はv0.19のProject Runtimeと同じRelease候補に含まれるが、Project Runtimeの実装Stepではない。工程方法論として独立して採否・検証でき、移行・利用側・失敗影響も異なるため、CHG-000057へ吸収しない。Project Runtimeの自己適用は本変更の代表検証先になり得るが、Runtime完成を推論コンテキストの成立証明へ読み替えない。

Release Gateも分離する。CHG-000057が成立し本変更だけが未成立の場合、Project RuntimeのRelease候補を自動的に停止させず、本変更を対象Releaseから外して後続版へ再計画できる。本変更が成立しProject Runtimeが未成立の場合も、推論コンテキストだけの収載可否を独立に判断できる。どちらの場合も対象Version、CHANGELOG、移行および配布内容を人間が確定し、未成立の変更を部分的にReleaseへ混入させない。

## 8. 現在状態と次のGate

2つの提案文書を、共通推論要素、認知推論、選択推論、責務境界、目指さないことおよび検証義務へ統合した。最初の自己適用として、Project Runtimeの「Milestoneを委ねる」UXに根拠付き設計仮説としての現在状態・障壁・目標状態・必要な根拠／情報・意図する判断を置き、IAの意味階層とUIの注意優先度まで伝播した。選択推論は、本変更をProject Runtimeの実装Stepへ吸収せず、独立採否可能なCHGとして分ける判断へ適用した。

Communication関連正本、利用側、ひな型、QA、監査、READMEおよびAI入口は一つの固定候補へ収束し、Issue #30の6候補も§9で責務別に分類した。固定改訂版`3d446c4`では全体Checker、独立レビュー、必要な監査、指摘是正および再確認を完了し、Communication Closureが成立した。IssueにもCHG-000058、固定改訂版および終了理由を記録して対応完了として閉じた。現在残るのはCHG-000058全体の別Release Gateである。選択推論と認知推論はCRDD内の代表ケースで継続確認する。

同じ情報を再記入させず、既存正本から必要最小限を選択・圧縮して利用できるかを継続観測する。

## 9. Communication固定候補とIssue #30の責務別再評価

Communication固定候補では、正本だけに存在していた認知意図を利用側ひな型、AI入口、品質保証、3監査および代表検証へ伝播した。発火、非発火、判定情報不足、履歴更新、AIへ投影する現在有効な推論コンテキストを分け、Communicationの全対象へ認知状態や専用成果物を要求しない。

発火境界の代表例は、承認済み事実の指定済み受け手への不変送信を非発火、新しい受け手の比較・判断向けに再構成し成果物だけでは構成理由を再現できない場合を発火、受け手・意図・根拠が不明な場合を判定情報不足として扱う。AIが不足情報を補って境界を確定しない。

2026-09-02に公開Issue #30を再取得した。IssueはOpen、コメント0件であり、旧CHG-000012を参照するが、現在有効な履歴IDはCHG-000013である。候補を現在の正本へ次のように分類した。

| Issue候補 | 現在の責務と処置 | 固定候補での状態 |
|---|---|---|
| セグメント比較・優先順位 | Discoveryの選択推論、判断を変える根拠、対象固有の比較観点 | 対応済み。固定Scoreや共通優先順位表は追加しない |
| 人間対象調査と説得倫理 | Discoveryが根拠品質・調査安全、Communicationが外部接触・説得・公開利用を所有 | 対応済み。固定審査や同意書は追加しない |
| ダークパターン、対象者別リスク、広告・推薦表示 | Communicationの人間公開判断と、必要時の法務・プライバシー・ブランド・アクセシビリティ専門判断 | 対象別リスク、表示の識別可能性、重要条件、選択・拒否・訂正、不利益を追加。媒体別分類は固定しない |
| 商業性 | Discoveryまたは責務を持つ戦略・事業正本 | 価格・支払意思、提供・支援費用、獲得費用、継続可能性を判断レンズとして明確化。Communicationは反応から自己確定しない |
| 個別の市場調査・実験手法 | Discovery／Communicationの判断を変える根拠と検証設計 | 対応済み。方法は学ぶ必要に応じて選び、固定手法一覧を作らない |
| 採用後の価値実現 | Discovery、UX、仕様、運用、事業その他の責務正本。Communicationは観測と還流 | 初回価値・継続・支援負荷を原因へ短絡せず還流する境界を明確化。共通ファネルや専用Databaseは追加しない |

以上によりIssue #30の候補は、現在必要な規範へ吸収したものと、既存責務で十分なものへ分類できた。独立レビューと監査は、この分類、利用側伝播および過剰適用が成立していることを確認した。固定改訂版と終了理由を[公開コメント](https://github.com/qual-lab/CRDD/issues/30#issuecomment-5497944493)へ記録し、Issueを対応完了として閉じた。新しい事故、法令・契約・組織規則・外部サービス条件の変更、または実運用で現在の境界が不足した場合は、新しい根拠から再評価する。

## 10. Communication Closure

固定改訂版`3d446c4793f30e44c3c02be34bc5567f89813d07`では、全体Checkerが394文書、2,749リンク、946アンカーを確認し、Error 0、Warning 0、終了Code 0だった。Communication／Reasoning専門レビュー、文書監査、Conformance／Gap・Impact確認は、初回指摘の是正後にすべてPass、残Finding 0となった。[対象、是正、結果および限界](./Evidence/260902_communication-closure-verification.md)を参照する。

これによりCommunicationのv0.19固定候補はClosure条件を満たし、Issue #30の外部記録とクローズも完了した。人間の決定権限者は本変更をv0.19.0へ収載し、公開することを承認した。実Communication成果物での追加有用性評価は、公開済み規範の成立条件ではなく後続の学習対象である。
