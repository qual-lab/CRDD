# 変更トレース: 実行知の最小基盤

参照保守（2026-11-11）: EI関連の削除済みSourceリンクは、削除直前に実在したCommitへ固定した参照案内である。各Evidenceの対象改訂版との同一性や現行契約の成立を示さない。当時の検証対象は各Evidenceに従い、本文・過去結論は変更しない。

変更ID: `CHG-000062`
状態: `Released`
担当責任者: Qual-Lab
対象版: `v0.20.0`
リリース: `v0.20.0`（2026-09-11）
変更分類: `feature`
最終更新日: 2026-09-06

## 1. 結論と現在状態

CRDDへ明示的に結合したAI実行を、Project／Milestone／Objective／Task／Attemptの仕事Identityで観測する、Coordinatorから独立した共通基盤を実装した。閉じたmetadata Event、Repository-localでGit管理外の不変Store、欠測を保持する集約、非Authorityの改善候補、およびProject Runtimeからの実Event発行を一つの変更として扱う。保持状態は清掃判断の入力として読み取れるが、真正な耐久Evidence生成元と参照解決器が未成立のため、清掃候補生成と物理削除は公開しない。

現在は決定論的な単体・結合試験を実装済みであり、Single Task Runtimeが返す検証済み実効Executor ProviderもEventへ接続した。独立レビューで露出した入口・観測、永続化、利用側伝播の暗黙依存は、exact Task Identity、検証済みRepository Root能力、Process間排他、不変公開、故障段階別結果、および利用側回帰の逆向き登録として一体で是正した。再レビューで残った実運用配線は、package-local toolchain、本番の非Authority発行診断、および試験levelから独立した利用側静的検査として閉じた。TypeScriptアプリケーション向けには、公開packageからRepositoryへ一度結合できるRecorderと観測値生成補助を追加し、Coordinatorや低水準Store APIを経由せずAI APIのmetadataを記録・読取りできる境界へした。Model、実Providerの利用量、人間の実作業時間、品質受入、Viewer UI、共有Store、運用成果および事業成果は未接続であり、本変更の成立から完成を推定しない。

2026-09-06、v0.19で成立した限定分散実行を作り直さず、予定Task、実Attemptおよび統合後の受入結果を同じ評価へ接続する共通契約を本変更へ追加した。個別Taskの成功を統合受入へ読み替えず、Task、統合結果、Providerおよび効用測定の欠測を保持する。これは新しい分散実行基盤ではなく実行知の評価利用側であるため、独立した変更IDを増やさない。

固定改訂版`ce7c4d3073099926b3302eb9aa8e2c03d18aa699`では、競合しない2 Taskを上限2で実際に同時実行し、Project Runtimeが発行した2件のAttempt Eventを不変Storeから再読取りして、一つの統合受入結果へ接続した。最大同時実行数2、予定Task 2件、観測Attempt 2件、Retry 0件、Conflict 0件および統合受入を確認した。これは統合評価経路の技術的成立を示す限定実測であり、実Provider間の速度、費用、人間作業時間または品質改善は未観測のため主張しない。

## 2. 人間が決定した範囲

- 実行知をv0.20の最初の実装項目とする。
- LLM requestではなく仕事Identityを主Identityにする。
- 取得不能値を0へ補正しない。
- AI API利用量は入力／出力Token、Cache読取り／書込みおよび単位付き費用／Creditへ分け、一部観測を全体欠測へ丸めない。
- 高頻度EventはGit管理外`.crdd/execution/`へ保存し、正本昇格と分ける。
- 改善候補は人間判断前の非Authorityな提案とし、自動自己変更を行わない。
- Raw Prompt／Response、内部推論全文、秘密情報および通常会話を既定収集しない。
- 保持状態の読取りを清掃判断の入力にはできるが、真正な耐久Evidence生成元と参照解決器が成立するまで清掃候補生成と物理削除を公開しない。
- 限定分散の成果単位を個別Taskの合格数ではなく、統合後に受入可能な結果へ到達したかで評価する。

### 影響ファイル

<details>
<summary>全ファイルを表示</summary>

- [`00_Overview.md`](<../../../00_Overview.md>)
- [`01_Principles.md`](<../../../01_Principles.md>)
- [`02_Terminology.md`](<../../../02_Terminology.md>)
- [`03_Documentation.md`](<../../../03_Documentation.md>)
- [`04_Agent_Organization.md`](<../../../04_Agent_Organization.md>)
- [`04_UI/01_User_Interface.md`](<../../../04_UI/01_User_Interface.md>)
- [`05_Autonomous_Operation.md`](<../../../05_Autonomous_Operation.md>)
- [`05_SPEC/01_Behavior_Specification.md`](<../../../05_SPEC/01_Behavior_Specification.md>)
- [`06_Architecture/01_Architecture.md`](<../../../06_Architecture/01_Architecture.md>)
- [`06_Architecture/99_Coding_Standards.md`](<../../../06_Architecture/99_Coding_Standards.md>)
- [`06_Architecture/Details/coordinator/01_Architecture.md`](<../../../06_Architecture/Details/coordinator/01_Architecture.md>)
- [`06_Architecture/Details/coordinator/02_Threat_Model.md`](<../../../06_Architecture/Details/coordinator/02_Threat_Model.md>)
- `06_Architecture/Details/coordinator/03_Project_Runtime_Design.md`（削除または旧Path）
- [`06_Architecture/Details/execution-intelligence/01_Architecture.md`](<../../../06_Architecture/Details/execution-intelligence/01_Architecture.md>)
- [旧参照][`06_Architecture/Details/mcp/01_Architecture.md`](<../../../06_Architecture/Details/mcp/01_Architecture.md>)
- [`06_Architecture/Details/platform-access/01_Architecture.md`](<../../../06_Architecture/Details/platform-access/01_Architecture.md>)
- [旧参照][`06_Architecture/Details/project-runtime/01_Architecture.md`](<../../../06_Architecture/Details/project-runtime/01_Architecture.md>)
- [`07_Quality/01_Quality_Center.md`](<../../../07_Quality/01_Quality_Center.md>)
- [`07_Quality/03_Verification_Design.md`](<../../../07_Quality/03_Verification_Design.md>)
- [`07_Quality/Registry/test-catalog.json`](<../../../07_Quality/Registry/test-catalog.json>)
- `07_Quality/07_Structured_Document_Disposition_Inventory.json`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-06_V020_Public_Runtime_and_Bounded_Integration_Verification.md`（削除または旧Path）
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
- [`19_Workflows/01_Coordinator_Runtime.md`](<../../../19_Workflows/01_Coordinator_Runtime.md>)
- [`19_Workflows/03_Execution_Intelligence.md`](<../../../19_Workflows/03_Execution_Intelligence.md>)
- [`19_Workflows/04_MCP_Server.md`](<../../../19_Workflows/04_MCP_Server.md>)
- [`21_Discovery.md`](<../../../21_Discovery.md>)
- [`22_UX.md`](<../../../22_UX.md>)
- [`23_IA.md`](<../../../23_IA.md>)
- [`24_UI_Behavior_Specification.md`](<../../../24_UI_Behavior_Specification.md>)
- [`25_UI.md`](<../../../25_UI.md>)
- [`26_Behavior_Specification.md`](<../../../26_Behavior_Specification.md>)
- [`27_Architecture.md`](<../../../27_Architecture.md>)
- [`28_Implementation.md`](<../../../28_Implementation.md>)
- [`29_Verification.md`](<../../../29_Verification.md>)
- [`40_Develop/checker/package.json`](<../../../40_Develop/checker/package.json>)
- [旧参照][`40_Develop/verification-runner/src/execution/regression-execution.ts`](<../../../40_Develop/verification-runner/src/execution/regression-execution.ts>)
- [旧参照][`40_Develop/verification-runner/bin/regression-runner.ts`](<../../../40_Develop/verification-runner/bin/regression-runner.ts>)
- `40_Develop/checker/scripts/update-document-disposition-inventory.ts`（削除または旧Path）
- [旧参照][`40_Develop/verification-runner/src/catalog/test-catalog.ts`](<../../../40_Develop/verification-runner/src/catalog/test-catalog.ts>)
- [`40_Develop/checker/tests/integration/crdd-check.contract.test.ts`](<../../../40_Develop/checker/tests/integration/crdd-check.contract.test.ts>)
- [旧参照][`40_Develop/verification-runner/tests/integration/regression-runner.contract.test.ts`](<../../../40_Develop/verification-runner/tests/integration/regression-runner.contract.test.ts>)
- [`40_Develop/checker/tests/integration/tools-naming.contract.test.ts`](<../../../40_Develop/checker/tests/integration/tools-naming.contract.test.ts>)
- [旧参照][`40_Develop/verification-runner/tests/unit/test-catalog.contract.test.ts`](<../../../40_Develop/verification-runner/tests/unit/test-catalog.contract.test.ts>)
- [`40_Develop/checker/tsconfig.json`](<../../../40_Develop/checker/tsconfig.json>)
- [旧参照][`40_Develop/coordinator/bin/coordinator.ts`](<../../../40_Develop/coordinator/bin/coordinator.ts>)
- `40_Develop/coordinator/runtime/project-runtime-design-traceability.json`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/composition/project-runtime-composition-root.ts`](<../../../40_Develop/coordinator/src/composition/project-runtime-composition-root.ts>)
- [`40_Develop/coordinator/src/security/execution-intelligence-adapter.ts`](https://github.com/qual-lab/CRDD/blob/bfe6d43e13c6a484dd58a447bc6f2a9566d3cfc9/40_Develop/coordinator/src/security/execution-intelligence-adapter.ts)
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-execution-authorization-adapter.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-execution-authorization-adapter.ts>)
- `40_Develop/coordinator/src/security/project-runtime-execution.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-objective-intake.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-objective-intake.ts>)
- `40_Develop/coordinator/src/security/project-runtime-public-runtime.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/project-runtime-single-task-adapter.ts`](<../../../40_Develop/coordinator/src/security/project-runtime-single-task-adapter.ts>)
- [旧参照][`40_Develop/coordinator/tests/integration/platform-provisioner-package-filesystem.contract.test.ts`](<../../../40_Develop/coordinator/tests/integration/platform-provisioner-package-filesystem.contract.test.ts>)
- [旧参照][`40_Develop/coordinator/tests/integration/project-runtime-composition-root.integration.test.ts`](<../../../40_Develop/coordinator/tests/integration/project-runtime-composition-root.integration.test.ts>)
- [旧参照][`40_Develop/coordinator/tests/integration/project-runtime-execution.contract.test.ts`](<../../../40_Develop/coordinator/tests/integration/project-runtime-execution.contract.test.ts>)
- [旧参照][`40_Develop/coordinator/tests/integration/project-runtime-platform-independence.contract.test.ts`](<../../../40_Develop/coordinator/tests/integration/project-runtime-platform-independence.contract.test.ts>)
- `40_Develop/coordinator/tests/integration/project-runtime-public-runtime.integration.test.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/tests/integration/project-runtime-replanning-and-decision.contract.test.ts`](<../../../40_Develop/coordinator/tests/integration/project-runtime-replanning-and-decision.contract.test.ts>)
- [旧参照][`40_Develop/coordinator/tests/integration/project-runtime-single-task-adapter.contract.test.ts`](<../../../40_Develop/coordinator/tests/integration/project-runtime-single-task-adapter.contract.test.ts>)
- [旧参照][`40_Develop/coordinator/tests/unit/project-runtime-execution-authorization-adapter.contract.test.ts`](<../../../40_Develop/coordinator/tests/unit/project-runtime-execution-authorization-adapter.contract.test.ts>)
- [`40_Develop/coordinator/tsconfig.strict.json`](<../../../40_Develop/coordinator/tsconfig.strict.json>)
- [`40_Develop/execution-intelligence/.gitignore`](<../../../40_Develop/execution-intelligence/.gitignore>)
- [`40_Develop/execution-intelligence/package-lock.json`](<../../../40_Develop/execution-intelligence/package-lock.json>)
- [`40_Develop/execution-intelligence/package.json`](<../../../40_Develop/execution-intelligence/package.json>)
- `40_Develop/execution-intelligence/README.md`（削除または旧Path）
- [`40_Develop/execution-intelligence/src/application/execution-intelligence-recorder.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/application/execution-intelligence-recorder.ts)
- [`40_Develop/execution-intelligence/src/core/bounded-integrated-result-evaluation.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/core/bounded-integrated-result-evaluation.ts)
- [`40_Develop/execution-intelligence/src/core/execution-intelligence.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/core/execution-intelligence.ts)
- [`40_Develop/execution-intelligence/src/index.ts`](<../../../40_Develop/execution-intelligence/src/index.ts>)
- [`40_Develop/execution-intelligence/src/boundary/plain-data-snapshot.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/boundary/plain-data-snapshot.ts)
- [`40_Develop/execution-intelligence/src/store/execution-intelligence-store.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/store/execution-intelligence-store.ts)
- [`40_Develop/execution-intelligence/src/store/verified-repository-root.ts`](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/store/verified-repository-root.ts)
- [`40_Develop/execution-intelligence/tests/fixtures/execution-intelligence-store-writer.ts`](<../../../40_Develop/execution-intelligence/tests/fixtures/execution-intelligence-store-writer.ts>)
- [`40_Develop/execution-intelligence/tests/integration/execution-intelligence-store.contract.test.ts`](<../../../40_Develop/execution-intelligence/tests/integration/execution-intelligence-store.contract.test.ts>)
- [`40_Develop/execution-intelligence/tests/unit/execution-intelligence.contract.test.ts`](<../../../40_Develop/execution-intelligence/tests/unit/execution-intelligence.contract.test.ts>)
- [`40_Develop/execution-intelligence/tsconfig.json`](<../../../40_Develop/execution-intelligence/tsconfig.json>)
- [旧参照][`40_Develop/mcp/src/adapters/project-runtime-adapter.ts`](<../../../40_Develop/mcp/src/adapters/project-runtime-adapter.ts>)
- [旧参照][`40_Develop/mcp/src/index.ts`](<../../../40_Develop/mcp/src/index.ts>)
- [旧参照][`40_Develop/mcp/src/boundary/plain-data-snapshot.ts`](<../../../40_Develop/mcp/src/boundary/plain-data-snapshot.ts>)
- [旧参照][`40_Develop/mcp/src/protocol/project-runtime-protocol.ts`](<../../../40_Develop/mcp/src/protocol/project-runtime-protocol.ts>)
- [旧参照][`40_Develop/mcp/src/protocol/unambiguous-json-document.ts`](<../../../40_Develop/mcp/src/protocol/unambiguous-json-document.ts>)
- [旧参照][`40_Develop/mcp/src/transports/stdio-transport.ts`](<../../../40_Develop/mcp/src/transports/stdio-transport.ts>)
- [旧参照][`40_Develop/mcp/src/transports/streamable-http-transport.ts`](<../../../40_Develop/mcp/src/transports/streamable-http-transport.ts>)
- [旧参照][`40_Develop/mcp/tests/system/streamable-http-transport.integration.test.ts`](<../../../40_Develop/mcp/tests/system/streamable-http-transport.integration.test.ts>)
- [旧参照][`40_Develop/mcp/tests/unit/project-runtime-adapter.contract.test.ts`](<../../../40_Develop/mcp/tests/unit/project-runtime-adapter.contract.test.ts>)
- [旧参照][`40_Develop/project-runtime/src/application/project-runtime-execution.ts`](<../../../40_Develop/project-runtime/src/application/project-runtime-execution.ts>)
- [旧参照][`40_Develop/project-runtime/src/application/project-runtime-replanning.ts`](<../../../40_Develop/project-runtime/src/application/project-runtime-replanning.ts>)
- [旧参照][`40_Develop/project-runtime/src/index.ts`](<../../../40_Develop/project-runtime/src/index.ts>)
- [旧参照][`40_Develop/project-runtime/src/public-contract/decision-request.ts`](<../../../40_Develop/project-runtime/src/public-contract/decision-request.ts>)
- [旧参照][`40_Develop/project-runtime/tests/unit/public-contract.contract.test.ts`](<../../../40_Develop/project-runtime/tests/unit/public-contract.contract.test.ts>)
- [`51_Document_Audit.md`](<../../../51_Document_Audit.md>)
- [`52_Conformance_Audit.md`](<../../../52_Conformance_Audit.md>)
- [`53_Gap_Impact_Audit.md`](<../../../53_Gap_Impact_Audit.md>)
- `90_Release/Changes/CHG-000061_Test_Levels_and_Automated_Regression.md`（削除または旧Path）
- `90_Release/Changes/CHG-000062_Execution_Intelligence.md`（削除または旧Path）
- `90_Release/Changes/CHG-000063_Runtime_Responsibility_Separation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000064_Project_State_and_Local_MCP_HTTP.md`（削除または旧Path）
- `90_Release/Changes/CHG-000065_Structured_First_Documentation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000069_V0201_Release_State_Propagation.md`（削除または旧Path）
- `90_Release/Changes/README.md`（削除または旧Path）
- `99_Roadmap/01_Product_Roadmap.md`（削除または旧Path）
- [`99_Roadmap/Changes/CHG-000062/change.md`](<../../../99_Roadmap/Changes/CHG-000062/change.md>)
- [`99_Roadmap/Releases/v0.20.0/Evidence/260906_v020-public-runtime-and-bounded-integration-verification.md`](<../../../99_Roadmap/Releases/v0.20.0/Evidence/260906_v020-public-runtime-and-bounded-integration-verification.md>)
- [`CHANGELOG.md`](<../../../CHANGELOG.md>)
- [`README.md`](<../../../README.md>)
- [`template/tools/crdd-check.ts`](<../../../template/tools/crdd-check.ts>)

</details>

## 3. 目指さないこと

- 巨大Dashboard、全Provider監視または109項目の一括Schema。
- 実行成功から品質、人間受入、運用成果または事業成果を推定すること。
- Providerの単純順位づけ、Prompt自動変更またはRuntime Ruleの自己変更。
- 実Provider、署名、外部送信、性能試験または長時間試験の発火。
- Execution StoreをProject State、進捗または変更履歴の第二正本にすること。
- 最初のProducerであるCoordinatorへ共通Event、保存または分析の所有権を持たせること。
- 大規模Worker Pool、Cross-project scheduling、無制限再計画または評価結果による自動Provider切替。

## 4. 実装と責務

- [進捗管理](../../../15_Progress.md#execution-intelligence-observation): CRDD共通の観測、評価、昇格および清掃候補境界。
- [実行知のアーキテクチャ](../../../06_Architecture/Details/execution-intelligence/01_Architecture.md): 共通Event、Store、集約、利用側Adapter、改善候補、保持および完成境界。
- [共通Eventと集約](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/core/execution-intelligence.ts): Provider／Runtime非依存の閉Schema、欠測表現、集約、非Authority改善候補。
- [限定分散の統合結果評価](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/core/bounded-integrated-result-evaluation.ts): 予定Task、実Attempt、統合結果および効用測定を同じ評価Identityへ結合する閉契約。
- [公開入口](../../../40_Develop/execution-intelligence/src/index.ts): CRDD採用Repositoryや各Runtimeの薄いAdapterが利用するexport。
- [組込みRecorder](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/application/execution-intelligence-recorder.ts): TypeScriptアプリケーションをexact Repository Rootへ一度結合し、Event生成・保存・読取りを公開APIだけで扱うFacade。入力生成の拒否だけをEffect 0へ分類し、生成後のStore結果または契約外例外を入力不正へ変換しない。
- [Execution Store](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/store/execution-intelligence-store.ts): Repository-local不変保存、改変検知、bounded読取り。保持期間に基づく物理削除は提供しない。
- [Repository Root検証](https://github.com/qual-lab/CRDD/blob/b8fad5349f3882d89c4dbbc31a86a2cced05f3d8/40_Develop/execution-intelligence/src/store/verified-repository-root.ts): exact worktree RootだけからStoreの実行時能力を発行し、任意Path、linkまたは構造的な偽造を拒否する。
- [Coordinator Adapter](https://github.com/qual-lab/CRDD/blob/bfe6d43e13c6a484dd58a447bc6f2a9566d3cfc9/40_Develop/coordinator/src/security/execution-intelligence-adapter.ts): Single Task Runtime固有結果を共通Eventへ変換する唯一の接続部。
- [旧参照][Project実行](../../../40_Develop/project-runtime/src/application/project-runtime-execution.ts): Task Attempt終了Eventの発行。
- [旧参照][公開Runtime構成](../../../40_Develop/coordinator/src/composition/project-runtime-composition-root.ts): 検証済みRepository RootのStoreへの接続。

## 5. 正常・準正常・異常

| 区分 | 代表例 | 期待する処置 |
|---|---|---|
| 正常 | Project RuntimeでTaskが完了しEventを初回保存 | exact仕事Identityと観測値を保存し集約できる |
| 準正常 | Provider、利用量の一部、人間時間または品質が未観測 | fieldごとに理由付き未観測／非該当として保持し、取得済み値を捨てず0へ補正しない |
| 準正常 | 同じEventを同じbyteで再送 | 二重保存せず冪等に完了する |
| 異常 | 同じEvent IDで内容が異なる | Identity衝突として拒否する |
| 異常 | Event破損、未知field、件数・容量上限超過 | 一部だけを黙って採用せずStore観測を停止する |
| 準正常 | 保持状態を読み取り、Runtime外で清掃要否を検討する | 清掃候補や削除権限へ昇格せず、Event byteは変更しない |
| 異常 | Task結果のIdentity fieldが一つでも不一致 | 結果値を転記せず、観測不能として閉じる |
| 異常 | 並行Writerが同じIdentityへ異内容を発行 | 既存内容を置換せずIdentity衝突として拒否する |
| 異常 | 永続化途中の失敗 | Effect、cleanup、残存Artifactおよび観測不能を分けて返す |
| 正常 | 予定Task全件と統合受入を同じProject／Milestoneで観測 | 評価処理を完了し、Task成功と統合受入を別fieldで返す |
| 準正常 | 統合結果または予定TaskのAttemptが未観測 | 欠測を保持して評価を`incomplete`とする |
| 異常 | 別Project、別Milestone、予定外Task、重複Eventまたは未知fieldが混在 | 対象を推測分割せず入力を拒否する |

## 6. 検証と現在の根拠

[検証設計](../../../07_Quality/03_Verification_Design.md#execution-intelligence-verification)の`EI-UT-*`、`EI-IT-*`、`EI-RT-*`を自動回帰へ登録した。共通コンポーネントの単体試験は閉Schema、Accessor／Proxy拒否、Provider非依存性、欠測、checked集約、限定分散の統合結果評価、非Authorityな改善候補および不正memberを確認する。共通Storeの結合試験はexact Root、worktree／submodule、link拒否、不変保存、Process間並行、冪等再送、Identity衝突、故障注入、残存Lockおよび清掃候補生成・物理削除APIの不存在を確認する。Coordinator結合試験はexact Task Identity、本番公開Runtimeの発行診断および診断失敗時のTask不変を含む専用AdapterからのProject Runtime発行を確認する。

現在の固定候補に対する決定論的な縦断結果は、[v0.20公開Runtimeと限定分散の検証結果](../../Releases/v0.20.0/Evidence/260906_v020-public-runtime-and-bounded-integration-verification.md)へ記録する。以前の独立再レビュー済み範囲を拡張したため、今回追加した組込みRecorder、利用量の部分観測および限定分散評価は、最終一括監査前の独立レビュー対象とする。

実行知Coreの変更影響型回帰は、共通packageの単体・結合試験に加え、CoordinatorのTask実行契約と限定分散全体試験を利用側として選択する。これにより評価契約だけが成功し、実際のProject Runtime発行または統合経路が未確認になる状態を防ぐ。

本変更はCoordinator Runtime Execution Identityを構成するSourceを変更するため、将来の正式Release Candidateでは再署名と影響するRuntime検証を要する。開発中の固定候補確認では、外部Provider、署名および人間入力を発火しない。

## 7. 残る未評価範囲

- Single Task RuntimeからModel、Token、費用を安全に取得する契約。実効Executor Providerは接続済みである。
- 人間の実作業時間を監視化せず観測する方法。
- 実務上の完成時間、費用、人間時間および後工程品質の比較。評価契約は実装済みだが、実Providerを使う限定実測と独立レビューまで改善効果を主張しない。
- 最小Viewer、Project State投影、共有またはRemote Store。
- 運用成果・事業成果の適用先別接続。

これらは未観測を隠さず、独立した価値・情報境界・利用側が成立した変更で段階的に接続する。
