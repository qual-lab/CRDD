# 構成モデルの責務と設定保存契約

成果物種別: Architecture詳細設計
詳細設計領域: configuration-model

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | 実行前のProvider・Model・Effortの希望を検査し、最終選定はCoordinatorに残す | Covered |
| [ARCH-000009](../../Definitions/ARCH-000009/architecture_definition.md) | ManifestのProject・Repository・Roleを検査し期待Identity照合へ投影する | Covered |
| [ARCH-000011](../../Definitions/ARCH-000011/architecture_definition.md) | 設定自身の固定所在と保持日数を扱い、実行State・資源清掃は所有しない | Covered |
| [ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md) | 登録対象の宣言Identityを上位へ渡し、認証・認可はAMに残す | Covered |
| [ARCH-000016](../../Definitions/ARCH-000016/architecture_definition.md) | 設定本文の内容同一性と現在Snapshotを扱い、過去選択を現在許可にしない | Covered |

Coveredは局所責務の設計接続を表し、ARCH全体や実動作の合格ではない。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 責務Ownerと禁止依存を固定する | [現行契約](#model-boundary) |
| Interface Model | Required | 完成操作と部分結果を区別する | [現行契約](#public-api) |
| Data Flow | Required | 受付から結果までの搬送を明示する | [現行契約](#consumers) |
| State Model | Required | 現在版・候補・未確認を区別する | [現行契約](#storage) |
| Sequence | Required | 検査・保存・終了の順を維持する | [現行契約](#storage) |
| Failure／Recovery | Required | 拒否・部分成立・不明と再入場を区別する | [現行契約](#storage) |
| Deployment | Required | Repository内所在とConsumer配置を固定する | [現行契約](#storage) |
| Observability | Required | 理由・出典と未評価を失わない | [現行契約](#verification) |
| Security Boundary | Required | 受付と認可を別Ownerにする | [現行契約](#consumers) |
| Implementation Structure | Required | 意味Ownerと保存部品を分離する | [現行契約](#implementation-structure) |

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 改訂・期待Identity・共通Lockを別の保証として維持する | [既存の設計処置](#storage) |
| Timing | PASS | 受付・現在観測・保存の時点と上位の許可を混同しない | [既存の設計処置](#consumers) |
| Resource Lifecycle | PASS | 自分のLock・一時物・descriptorの終了と残存を結果に保持する | [既存の設計処置](#storage) |
| External Boundary | PASS | VC・Filesystemの不存在と観測不能を区別する | [既存の設計処置](#storage) |
| State／Consistency | PASS | 局所値の受付とモデル横断・上位判断の成立を区別する | [既存の設計処置](#model-boundary) |
| Failure／Recovery | PASS | 不明を補完せず、自動再試行・移行・未知物削除を追加しない | [既存の設計処置](#storage) |
| Observability | PASS | 内容モデル・理由・Issueと保存のEffect／終了相関を保持する | [既存の設計処置](#public-api) |
| Security／Trust | PASS | 受付成功を現在認可・外部実行Authorityへ昇格しない | [既存の設計処置](#consumers) |

- `PASS`: 詳細設計上の処置を記載した状態。試験・実境界・全体QAの合格ではない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。
- `OPEN`: 未解決の設計事項がある状態。
- `FAIL`: 必須設計と矛盾する状態。

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | モデル種別で受付条件が異なる | 型・規則の宣言Ownerごとに局所化 | 一律Readerや差替えFrameworkへ統合しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-contracts` |
| Common Contract | Required | 完成操作の結果相関を維持する | Rootから宣言元を直接公開 | 3モデル共通の結果Facadeは作らない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.package-boundary` |
| Creation／Selection | Required | 固定対象と入力種別を照合する | 明示した入力から対象を構成 | 上位の認可・実行先を選ばない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-contracts` |
| State-dependent Behavior | Required | 現在版により受理できる更新が異なる | 局所遷移と改訂照合 | 読取り成功を保存・実行許可にしない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-contracts` |
| Composition／Recursion | Required | 複数の値と整合条件を組み合わせる | 既存の完成操作内で必要な値だけを合成 | 他モデルを直接参照しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-contracts` |
| Lifecycle Ownership | Required | 自分の保存資源を所有する | Lockと一時物の終了処置 | 未知・不明時の保全を維持する | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-storage` |
| External Boundary | Required | Filesystem・VC・共通Lockを利用する | 専門Ownerの技術契約へ接続 | 外部事実をモデルだけから捏造しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `configuration-model.configuration-storage` |

## 入力・状態・保存境界の接続

希望値を受付し、固定設定を観測し、期待IdentityとCASを照合して保存結果を返す。実行選定・認可はConsumerに残す。 不正入力・競合は後続Effectを開始せず、Effect後の不明は元の相関と残存を保持する。通常の読取りを暗黙更新へ変換せず、現在の保存形式・公開集合・期限・安全判定は変更しない。
状態: 内部責務整理の実装・限定検証・独立再レビュー済（全体回帰未実施。検証手順逸脱と観測限界はEvidenceへ別記）
担当責任者: Qual-Lab
最終更新日: 2026-12-15

<a id="model-boundary"></a>
## 1. 責務と依存

構成モデル（configuration-model）はRepository Manifest、AI選択の希望設定、Network Policy、Coordinator／EIの保持設定と、それら自身の読取り・保存を所有する。実行選定結果・Task担当相関・State／History／Recovery判断・認証・共有アクセス認可・一括Runtime領域管理は所有しない。

文書・実行モデルとの型・実装・再export・deep import・dynamic import・package直接依存は0とする。VC／Lock／Node.jsを直接使い、必要な専門型は正本を参照する。共通保存Package・Facade・Manager・Storeや便利HelperのRoot配布を追加しない。

<a id="public-api"></a>
## 2. 公開入口

`40_Develop/configuration-model/src/index.ts`は明示公開23 Symbol。関数と型・定数を含み、業務操作数ではない。値・Schemaの正本と利用側は[採用設計](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md#9-indextsの移管候補)で追跡する。

公開集合は7関数・1定数・15型である。AI Selectionの役割別希望設定・Catalog投影・設定全体の検査・読取り／保存、Manifestの固定File読取り（宣言検査は内部）、Network Policy読取り、Coordinator／EI設定読取りが対象。外部送信方針の読取りは撤去した（[撤去](#external-send-policy-read)）。未接続のTrust宣言検査と型を撤去し、`readRepositoryManifest`／`RepositoryManifestReadResult`へ公開契約を対応付ける。`inspectRepositoryManifest`は外部本番ConsumerがないためRootから公開せず、Manifest読取りと局所試験が内部の宣言検査を利用する。ExecutionSelectionとTask担当組・Hashは[実行モデル](../execution-model/01_Architecture.md#public-api)が所有する。Provider／ModelSelection／ReasoningEffortはAD正本をConsumerが直接参照する。

Sourceは14 Fileとし、`index.ts`、`ai-selection/`・`network-policy/`・`manifest/`各領域の`crud.ts`／`validation.ts`／`types.ts`、`tool-settings/`の`crud.ts`／`types.ts`、保存共通部品`storage/store.ts`／`storage/lock.ts`に責務を閉じる。`tool-settings/`は履歴本文を保存せず、Coordinator／EIの設定の読取りと値検査だけを所有する。旧configuration・plain-data・snapshot等の別名Facadeは残さない。

Manifest読取りはVC検証済みRootを受け取り、`ready`では検証済みManifestと復号後の全文のSHA-256、`missing`では真正不存在、`blocked`では内容不正と実体・I/O観測不能を区別する。Identityは読み取ったbyte列のSHA-256であり、正常なUTF-8では従来の復号後全文のHashと同じ値になる。読取り条件は下記の共通の設定File読取りに従う。取得成功は認証・認可・実行Authorityではない。

<a id="consumers"></a>
## 3. Consumerの投影

Consumerが設定とADの結果から実行Inputへ必要fieldを投影する。文書ReaderへはManifest全文でなくprojectId／repositoryId／repositoryRoleだけを渡す。履歴設定はその処理が消費する場面だけ実行Inputへ運び、上位の既存revalidateで現在ready・同値を確認する。通常Queryや非履歴分岐へ設定ガードを追加しない。

構成の検査成功を実行Authority・認証・現在認可へ読み替えない。既知Role・選定元・内容Hash等の相関を別モデルへの型参照で共有せず、受け手が自分のInputを検査する。

構成モデルを直接利用する本番の利用側はServer（crdd-server）だけである（判断H13）。CoordinatorとAccess Managementは構成モデルへ依存しない。Serverは、Coordinatorへ渡すリポジトリ環境の設定操作（Manifest・AI選択・追加通信先・Coordinator／EIの保持設定）を呼出しごとに構成モデルで読み・検査し、Coordinatorの入力型へ変換して渡す。AI選択の検査には同じ時点のADの技術カタログを使う。AMの登録・認可済み集合へは、Serverが読んだManifestの宣言（照合に使うRepository ID）を渡す。

<a id="storage"></a>
## 4. 保存とRoot境界

設定は既存`.crdd/config/`に保存し、ai-selection.json・network-policy.json・coordinator.json等の名前、CAS・Lock Identityを維持する。Manifestの既存正本も配置を維持する。退役したTrust検査の代替Reader・保存形式・互換処理は追加しない。

<a id="no-version-field"></a>
構成モデルが読む設定ファイル5つ（`repository-manifest.json`・`ai-selection.json`・`coordinator.json`・`execution-intelligence.json`・`network-policy.json`）は版の欄（`schema`・`contract`＋`revision`・`schemaRevision`・`version`）を持たない。閉じたキー集合の検査は維持するため、版の欄を含む旧形式は未知キーとして各設定の不正（`repository_manifest_invalid`・`ai_selection_config_invalid`・`tool_runtime_config_invalid`・`network_policy_invalid`）で止まる。旧形式の自動変換・読み替えはしない。AI選定の内容Identityも版の欄を含まない正規化値から計算する。アクセス管理・実行モデル・Execution Intelligenceの保存形式の`schemaRevision`と、Docker隔離の通信方針Hashは設定ファイルの版の欄ではなく、この対象に含めない。このほか、Serverが共有モードの起動時だけ読む任意の`mcp-server.json`・`workbench-server.json`（公開Originだけ）があり、これらも版の欄を持たない閉じたキー集合である（構成モデルの所有ではない。[Server設計](../workbench-server/01_Architecture.md)）。

`coordinator.json` は任意の `independentReviewRoundLimit` を持つ。正の安全な整数だけを受け付け、省略時は3周とする。不正な値は設定不正を返し、既定値へ読み替えない。`historyRetentionDays` の読み方と `execution-intelligence.json` の契約は変えない。設定をいつ確保し、試行にどう適用するかは[Coordinator設計](../coordinator/03_Task_Architecture.md#work-attempt-independent-review)が所有する。

`coordinator.json` は必須の `technicalRecordRetentionDays` も持つ。終了が確定した技術記録を残す日数で、`historyRetentionDays` と同じく、設定ファイルがあれば必須とし、同じ規則（正の安全な整数で、ミリ秒に換算しても安全な整数）で検査する。設定ファイルがなければ14日とする。欠けた値・不正な値は設定不正を返し、既定値へ読み替えない。`execution-intelligence.json` には置けない。この値は削除の許可ではない。Serverの見回りが巡回のたびに読み、どの記録をいつ消すかは[実行モデル](../execution-model/01_Architecture.md)が所有する。

読取り・保存は呼出し側が確認した絶対ディレクトリを受け、固定の設定所在を選ぶ。構成モデルはGit配置を再確認せず、Gitの識別値を受け取らない。AI選定設定の保存前に、CRDD Serverが認可と入力を確認してGit除外登録と設定領域の準備を行う。構成モデルは準備済み領域だけで、ディレクトリとファイルの実体確認、排他、現在値と期待値の照合、保存時の再認可、保存・回収が不明な場合の元参照を扱う。

設定領域の一回の観測では、各ディレクトリの正規パスを一度だけ求めて指定パスと照合し、その正規パスの実体を改めて確認する。所在確認の結果を別の読取り・保存段階に流用しない。

AMのHost RootはAM自身の初期化・保存・FilesystemStoreRoot型が正本。共有Serverで使う保存場所の検証もアクセス管理が担当する。AM Rootと構成の私有Rootを相互交換しない。AI選定のdata-property・Proxy／accessor検査はAI選定契約へ局所化する。AMの既存保存I/O・JSON条件はこの整理で変更しない。

<a id="configuration-file-read"></a>
Manifest・AI選定・Network Policy・Coordinator／EI設定の4つの読取りは、`storage/store.ts`の`readConfigurationFile`を共通に使う。各読取りの親ディレクトリの確認は従来どおり各読取りに残す。共通の読取りは次の条件を最も厳しい側でそろえる。

| 条件 | 扱い |
|---|---|
| 実体 | bigintのlstatで読取り前後のdev・ino・birthtimeNs・size・mtimeNs・ctimeNsを比べ、違えば変化として観測不能にする |
| 種別 | 通常File以外、symlink、hardlink（nlinkが1でない）は拒否する |
| 本文 | UTF-8をfatalで復号し、BOMは不正とする。JSONの重複Keyは拒否する |
| 空File | 各設定の内容不正として扱う |
| Identity | 読み取ったbyte列のSHA-256 |

<a id="network-policy"></a>
追加通信先（Network Policy）は `.crdd/config/network-policy.json` で指定する。ファイルがない場合だけ、`DEFAULT_NETWORK_POLICY` の3件（`registry.npmjs.org`、`pypi.org`、`files.pythonhosted.org`）を使う。`allowedHosts` に明示した一覧は既定の3件をすべて置き換え、`{"allowedHosts":[]}` は追加先なしを示す。提供元の固定通信先には影響しない。不正な設定や読取り不能をファイルの欠落として扱わない。

<a id="external-send-policy-read"></a>
外部送信方針（`external-send-policy.json`）とその読取り（`readExternalSendPolicy`・`EXTERNAL_SEND_POLICY_RELATIVE_PATH`）はv0.22で撤去した。Providerへの送信は、Serverの認可、Task定義の固定、認識済みの秘密（Secret）の拒否、Docker隔離と追加通信先（Network Policy）で扱う。旧ファイルが残っていても読まず、未知のファイルとして止めない。

各読取りの結果型・理由コードと、Fileがない場合の既定の扱いは変えない。この統一でManifestのhardlink（観測不能）・重複Key・不正UTF-8（内容不正）、Network PolicyのBOM、保持設定の空File・不正UTF-8・重複Keyを新たに拒否する。

汎用Area enum、全Runtime Path配布、汎用ensure／FromWorkingDirectory Wrapper、汎用Lock／Snapshot Helperは公開しない。State保存・一時Operation・保護Mount・Lease／EI領域・検証Rootの準備は当該Ownerが直接行う。

<a id="ui-spec-detail-placement"></a>
## 上流UI／SPEC Detailの局所分担

[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)のARCH-000009について、Repository Manifestの固定File読取りと宣言値の検査を担当する。

担当Interaction Relation: `PRT-000006.spec-000010`

利用側は確認した絶対ディレクトリをManifest読取りへ渡し、結果のprojectId／repositoryId／repositoryRoleだけを文書モデルのContext照合へ投影する。構成モデルは文書モデル・実行モデル・VCを参照せず、Contextの解析、実行対象の選定、Git操作、認証・認可の判断を行わない。設定読取りの成立を対象へのAuthorityや全Binding成立へ読み替えない。旧Domain Modelの共通Root機能を汎用Readerとして復活させず、Git差分選択・Commit・Pushも担当しない。

<a id="verification"></a>
## 5. 検証と未確認

宣言・設定検査、AI設定CAS、同値／競合／途中変更、部分出版・File変化・Lock／Cleanup失敗を既存試験で確認する。新Schema・自動移行・Quota復活・保護Policy緩和は行わない。

Source移管や型検査を設定保存・全Consumer接続の成立と同一視しない。限定回帰・独立確認は[変更計画](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md)へ記録する。全体回帰・実AI・Docker・過去保持物の操作は今回実施しない。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `configuration-model.package-boundary` | Interface／State／Failure | 公開29項目・モデル間直接依存0 | 既存の完成操作・Owner・結果相関を保持 | 未知公開・逆依存・Owner不明Helper | UT | N/A | RCM-UT-014の公開集合・import・禁止依存 | 純粋受付はEffect 0、保存は元対象の確定または未確認を保持 | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |
| `configuration-model.configuration-contracts` | Interface／State／Failure | Manifest・AI希望・Network・保持設定の受付 | 既存の完成操作・Owner・結果相関を保持 | 既知値の混同、未設定の暗黙補完、不正結果の成功化 | UT | N/A | RCM-UT-002のManifest／希望設定の正常対照・不正入力・独立捕捉 | 純粋受付はEffect 0、保存は元対象の確定または未確認を保持 | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |
| `configuration-model.configuration-storage` | Interface／State／Failure | 固定config所在の観測・保存・競合拒否 | 既存の完成操作・Owner・結果相関を保持 | 実体変化・CAS差・部分出版・終了不明 | IT | Direct Boundary | RDL-IT-001は固定配置・非作成Reader、RCM-IT-005はAI選定CAS・部分出版・回収不明 | Readerは保存Effect 0。保存は元対象の確定または部分出版・終了不明を保持 | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |

## 現行実装との照合
上記導出キーは現在の責務と既存試験の接続であり、今回の試験実施結果ではない。実装・限定検証と変更経緯は[既存変更計画](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md)で追跡する。旧Domainの一括公開・共通Helper・結果の四状態を3モデルへ複製しない。配布launcherとReleaseの全Consumer閉包は上位Ownerの未完了義務として保持する。

## Checklist

- [x] 関連するARCH-IDと担当する責務断面を明示した
- [x] 10種類の詳細成果物を全数Applicability判定した
- [x] Requiredを実在する節または成果物へ接続した
- [x] N/AにArchitecture上の理由を記録した
- [x] 8種類のEngineering Concernを全数評価した
- [x] PASSを設計済みの意味に限定した
- [x] Component、Interface、Data／StateおよびSequenceを必要な粒度で具体化した
- [x] Failure／Recovery、ObservabilityおよびSecurity Boundaryを具体化した
- [x] 7種類のImplementation Structure観点を全数Applicability判定した
- [x] 二つ目の具象実装がある責務で、共通契約への昇格または非昇格理由を評価した
- [x] Qualityへ渡す設計項目を局所的な導出キーまたは同等に一意な参照へ接続した
- [x] Qualityへ対象、正常条件、反証する失敗、観測および終了後条件を渡した
- [x] Human Inputの必要性とOpen／Gapを評価した
- [x] 現行実装との照合をReality Auditとして分離した
- [x] Source構造をCanonical詳細設計へ逆輸入していない
