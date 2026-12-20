# QA-000005 候補と正本への引き渡しの検証定義

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

分割前の利用者成果の検証範囲は[旧番号との対応](../../Analysis/UX/quality_analysis.md#既存の検証目標との対応)で確認する。現行UCへのリンクは旧検証結果の引き継ぎを意味しない。

最終更新日: 2026-12-15

## 保存規則とCoordinator接続の試験Owner（2026-11-11）

現行のWorkspaceマージは `http-execution-definition.contract.test.ts` の登録済み作業領域のマージで検証する。指定コミットだけが取り込まれること、競合をGitに残すこと、実行枠で競合する要求や開始前に取り消された要求が変更を加えないことを確認する。マージを計画・Queue・成果受入の条件にはしない。`workspace-operation.contract.test.ts` ではDirect・Isolationの実マージ競合中に、レビュー用の準備と元Hostの回収が索引、`MERGE_HEAD`、競合のある本文、Git参照を変えないことを確認する。

`work-attempt-parallel.integration.test.ts` は、Directへの取り込みをRESTとMCP stdioそれぞれで競合させる。Objectiveの調停は始まらず、通常の単発Taskで代役が本文を直して独立レビューが承認する。作業領域のロックを解放してから通常のステージ・コミットを操作し、Gitに元の二親と解消した本文が残り、`MERGE_HEAD` と未解決のインデックスが消えることを確認する。実Git、実保存、実Coordinatorを使い、DockerとProviderだけを代役にする。

## Objectiveを同じ作業領域で続ける場合の検証条件

[Objectiveの作業領域と成果受入](../../../06_Architecture/Details/coordinator/05_Workspace.md#objectiveの作業領域と成果受入)について、次を確認する。

- 同じ作業領域の二つのTaskは順に開始し、後続が先の変更を引き継ぐ。他の作業領域とは並列に実行できる。Taskの終了だけではコミット・マージ・破棄を発行しない。
- 終了・回収が不明なら元の試行と回復参照を保全し、同じ作業領域で再発行しない。別プロセスで読み直したときも、先の試行の結果・作業領域と別の試行を取り違えない。
- 成果受入は終了した調停と同じTaskの根拠を使い、調停が進行中なら適用しない。受入でGitを変更せず、Gitマージの結果だけで成果受入済みにしない。
- DirectとIsolationの配置・書き込み権限を確認できないときは、別のツリーへ切り替えずに止まる。既存の変更・作業ツリー・ブランチは取消や技術回収では変更しない。

Gitの変更確認・コミット・明示マージの検証と試行の検証を分ける。合成の依存先で確認した結果を、実Provider・実Docker・利用者受入れの成立に読み替えない。

## 単発Taskと作業領域の検証条件

[単発Taskの試行と回復](../../../06_Architecture/Details/coordinator/05_Workspace.md#単発taskの試行と回復)に従い、単発Taskの開始・照会・取消が同じTask・試行・作業領域へ結び付くことを確かめる。現在認可の失効、二重開始、応答喪失、古い試行への遅延応答、取消と完了の競合、終端保存不明を区別する。後着の通知で別試行を起動・解放せず、観測不能では元の回復参照を保全する。明示マージは `CPR-IT-006` に接続し、Task完了だけでコミット・マージ・破棄が発行されないことは試行の側で観測する。独立レビューの入力と回収は[外部実行境界](../QA-000006/quality_definition.md)の `ERB-IT-004` で扱い、候補の保存・採否とは分ける。

この節の条件と実行結果は区別する。実Git・実保存と有限代役での成立は、実Provider・実Docker・実ブラウザーの操作や利用者受入れを保証しない。

## 通常マージの検証条件

通常マージは、認可済みリポジトリ・対象作業領域・指定コミットを照合して一度発行する。内容競合はGitに残し、応答を失った場合はGitの状態を確認する。取り込み済みの同じコミットを再びマージせず、Taskの終端や成果受入から自動発行しない。公開入口の結合、実Git、作業領域の保全、結果の照会は別々に確認する。

旧候補固定・採否の試験条件と結果は[当時の変更記録](../../../99_Roadmap/Changes/CHG-000082/workspace-runtime-inventory.md#採用git統合への着手整理)に残す。`CPR-UT-009` は退役した旧方式の識別子であり、現行の回帰対象に含めない。現行のマージは `CPR-IT-006`、Taskの成果と利用者判断はそれぞれの現行項目に従う。

成果物種別: Quality定義
Quality ID: `QA-000005`
検証目標: 観測した情報を候補として隔離し、人間の採否後だけ所有正本へ引き渡すこと
主な試験段階: Integration／System／User Acceptance
状態: Canonical
維持責任者: Qual-Lab

MCPのCPR-IT-012局所試験では、公開全12 Toolの完全入力検査・開始前取消をRepository解決より前へ接続する。不正入力／開始前取消はResolver 0回、正規入力は1回、Resolver内取消はDomain操作0を確認する。対象を確定できない結果と解決処理の例外は区別し、内部詳細を返さない。共有HTTP／MCPでは、現在の本人、対象リポジトリでのGitホストの実効権限、manifestのProject拘束を照合する。対象外の登録／更新は保存0とし、登録解除・実効権限喪失・本人の紐付け解除を次の要求に反映する。Root欠測は成功に補完しない。旧公開範囲方式の局所結果は現行認可の証拠に流用せず、既存直接CRUDと保存後故障分類は維持する。保存開始後取消から巻戻し完了を推定しない。

一覧条件ではDomain既存の純粋検査を共用し、状態・並び順・関係・日付・種別固有条件・カーソル構造と検索条件の結合が不正ならResolver 0回で拒否する。Resolverの例外を例外文の一致だけでDomain入力エラーとみなさない。SDK移行後の公開応答は[MCPの設計](../../../06_Architecture/Details/mcp-server/01_Architecture.md)に従い、入力不正と内部故障の区分を検証する。

## 1. 情報源と網羅条件

共有Browserの既存Topic／Meeting Formは`CPR-ST-005`へ接続する。Main／Detailからの一回送信、指定Repository維持、確認付き削除後の同Repository一覧遷移、Topic昇格、二件のOutcomeの早期Close拒否・未選択false一件・全件処置後Closeを観測する。保存後GET故障は既知保存と現在内容未確認を分け、Detail旧本文／Formを非表示にしてGETだけで再取得する。blocked＋GET故障は保存済み通知へ丸めず、保存応答保留中の対象切替ではSignal取消・遅延応答採用0・POST再送0を確認する。自己生成Rootと本番Bundleの局所反例であり、Git／本文入口・公開Launcher・同Local Item全体と正式191項目の完成へ拡張しない。

Workbenchの記録操作では、`CPR-IT-010` で指定リポジトリのTopic／Meeting登録・期待改訂付き更新・競合・本文なしの削除・同Projectの関係を検証する。`CPR-IT-012` ではメソッドとURLの対象、JSONの重複キー・未知項目・対象の指定不正、現在認可と公開直前の再確認を検証する。昇格とOutcome処置はDocument Modelの条件を維持する。保存後の認可失効・応答喪失・取消では、保存済みの処置を未保存として扱わず、成功本文と再配送を抑止する。局所HTTP試験をブラウザー・Git・公開起動全体の成立に拡張しない。

`CPR-IT-010`のRelation確認は、認可済み同Project集合の構造検査、両種別からTopic／Meeting／CHGへの0／1／複数Owner解決、既存Owner値の非流用と探索例外の全体停止へ接続する。不整合時は操作呼出し0、Relation以外はSource操作参照を保持し、通常CRUDは実Repositoryへ到達する。これは認可自体・AM本番Resolver・全公開操作母集合の完成根拠ではない。

CPR-IT-010／011では、期待Projectを指定したTopic／Meeting両種別の正常保存と、foreign本文の登録・更新・取得・一覧・削除・昇格・Outcome拒否を実Filesystemで照合する。incoming Relation由来のforeign本文も固定例外へ閉じ、内容とPathを公開しない。期待値不正はRoot観測前、保存契約注入との併用は生成前拒否。これはDomain拘束の局所検証であり、AM認可から本番Consumerへの搬送成立ではない。

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
|---|---|---|---|---|
| [REQ-000053](../../../01_Discovery/Definitions/REQ-000053/requirement.md) | `req-000053.qa-000005` | Requirement Definition（成立条件・失敗・検証意図） | Meetingの時点記録を保ったまま候補を抽出できる。既存Topicへの統合、新規Topic、正式正本更新、不採用を人間が区別できる。採用後は所有正本を更新し、候補や投影を第二正本にしない。既存Topicと重複する候補、新規論点、決定候補、不採用候補を処理し、時点記録、判断、正本反映を観測する | IT／ST | `CPR-IT-001`、`CPR-IT-004`、`CPR-ST-005` |
| [REQ-000040](../../../01_Discovery/Definitions/REQ-000040/requirement.md) | `req-000040.qa-000005` | Requirement Definition（成立条件・失敗・検証意図） | 外部作用（Effect）の前に送信先、目的、操作、情報分類、許可範囲を確定する。外部内容を指示、決定権限、要求、因果へ自動昇格せず出典付き観察として戻す。新しい要求や方針変更は人間採用判断を経て所有正本へ反映する。許可／不許可情報、外部指示、矛盾情報、公開反応、依存更新を与え、外部送信による作用と内部昇格を観測する | UAT | `CPR-UAT-002`、`CPR-UAT-003` |
| [REQ-000053](../../../01_Discovery/Definitions/REQ-000053/requirement.md) | `req-000053.qa-000005` | Requirement Definition（成立条件・失敗・検証意図） | TopicとMeetingの一通りの操作、Meeting候補の全件処置、Actionの追跡先移管、正当な履歴と誤登録削除を区別する。削除前に参照影響・失われる内容・復旧可能性を示し、明示確認後もDangling Relationや暗黙の連鎖削除を残さない | IT／ST／UAT | `CPR-IT-006`、`CPR-IT-008`、`CPR-ST-005`、`CPR-UAT-007` |
| [REQ-000041](../../../01_Discovery/Definitions/REQ-000041/requirement.md) | `req-000041.qa-000005` | Requirement Definition（成立条件・失敗・検証意図） | 外部内容を指示、決定権限、要求、因果へ自動昇格せず出典付き観察として戻す。新しい要求や方針変更は人間採用判断を経て所有正本へ反映する。外部指示、矛盾情報、公開反応を含む外部内容を与え、内部昇格を観測する（2026-12-15にREQ-000040から分けた条件） | UAT | `CPR-UAT-002`、`CPR-UAT-003` |
| [UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md) | `uc-000034.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | 会話・観察・仮説・候補・決定を区別し、既存Topicとの関係を根拠付きで判断して所有正本へ戻せる。重要場面「候補を採用または却下する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。会話の自動採用と文字列一致だけの統合・分割を反証する | IT／UAT | `CPR-UAT-002`、`CPR-IT-001` |
| [UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md) | `uc-000068.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | 外部の情報・反応・依存新版を出典付きの候補として受け取り、人が採否を決められる。重要場面「外部から結果を受け取り、採否を決める時」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。外部反応・依存新版の要求／因果／方針への自動昇格を反証する | IT／UAT | `CPR-UAT-003`、`CPR-IT-001`、`CPR-UAT-002` |
| [UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md) | `uc-000035.qa-000005` | UC Definition（利用者成果・重要場面・重要な失敗） | TopicとMeetingを登録・編集・取得・一覧・終了・訂正でき、Meeting候補を全件処置して未完了Actionを追跡先へ渡せる。誤登録削除の直前に損失・Relation・復旧可能性を理解し、正当な履歴や関連対象を失わない | IT／ST／UAT | `CPR-IT-006`、`CPR-IT-008`、`CPR-ST-005`、`CPR-UAT-007` |
| [IA-000010](../../../03_IA/History/IA-000010/ia_definition.md) | `ia-000010.qa-000005` | IA Definition（情報・関係・状態・見つけ方） | 会話を自動採用せず、候補を既存論点と比較して所有正本へ戻す。UC-000034: 観測済み（observed）／候補（candidate）／採用（adopted）／却下（rejected）。会話と正本を分ける | IT | `CPR-IT-001`、`CPR-IT-004` |
| [IA-000017](../../../03_IA/History/IA-000017/ia_definition.md) | `ia-000017.qa-000005` | IA Definition（情報・関係・状態・見つけ方） | 外部へ何をなぜ渡すかを判断し、戻った結果を自動採用しない。UC-000067: 未許可（not_authorized）／許可済み（authorized）／送信済み（sent）。UC-000068: 返却済み（returned）／候補（candidate）／採用（adopted） | IT | `CPR-IT-001`、`CPR-IT-004` |
| [UI-000009](../../../04_UI/Definitions/UI-000009/ui_definition.md) | `ui-000009.qa-000005` | UI Definition（認識・操作・Feedback・失敗表示） | TopicとMeetingの登録・編集・取得・一覧・終了・訂正、Outcome処置、Action移管および誤登録削除を一つのLifecycleとして理解・操作できる。削除影響、Relation整合、正当な履歴と時点記録を区別する | IT／ST／UAT | `CPR-IT-001`、`CPR-IT-008`、`CPR-UAT-002`、`CPR-IT-004`、`CPR-ST-005`、`CPR-UAT-007` |
| [UI-000016](../../../04_UI/Definitions/UI-000016/ui_definition.md) | `ui-000016.qa-000005` | UI Definition（認識・操作・Feedback・失敗表示） | 外部へ渡す範囲を理解し、戻った候補を採用前に判断できる。UC-000067: 依頼ごとに許された送信範囲を理解する: 外部に情報を送る前: 許可した範囲と実際に渡す情報を見分ける: 接続済みを包括許可として不要な情報まで送る。UC-000068: 戻った候補を採用できる条件を確かめる: 外部から結果を受け取り、採否を決める時: 結果を元の仕事に戻しても採用とはみなさない: 外部反応や依存新版を要求・因果・方針へ自動昇格する。UC-000067／IA-000014: 未許可（not_authorized）／許可済み（authorized）／送信済み（sent）: 送信候補→境界確認→送信する最小情報→送信。UC-000068／IA-000014: 返却済み（returned）／候補（candidate）／採用（adopted）: 出所付き結果→候補→採否。UC-000067／IA-000017: 未許可（not_authorized）／許可済み（authorized）／送信済み（sent）: 送信候補→境界確認→送信する最小情報→送信。UC-000068／IA-000017: 返却済み（returned）／候補（candidate）／採用（adopted）: 出所付き結果→候補→採否 | IT／UAT | `CPR-IT-001`、`CPR-IT-004`、`CPR-UAT-003` |
| [SPEC-000013](../../../05_SPEC/Definitions/SPEC-000013/spec_definition.md) | `spec-000013.qa-000005` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | Topic／MeetingのCRUD、Outcome全件処置、Action移管、終了・撤回・訂正・削除を区別する。部分成功とRelation不整合を隠さず、参照されている対象の物理削除、暗黙の連鎖削除、時点記録の上書きを行わない | IT／ST／UAT | `CPR-IT-006`、`CPR-IT-008`、`CPR-ST-005`、`CPR-UAT-007`、`CPR-IT-010`、`CPR-IT-011`、`CPR-IT-012` |
| [SPEC-000027](../../../05_SPEC/Definitions/SPEC-000027/spec_definition.md) | `spec-000027.qa-000005` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 採否と反映先を辿れ、却下・保留では所有正本を変更しない。境界: 採用／却下／保留、対象改訂版一致／不一致を分け、採用時以外は所有正本を変更しない。失敗: 結果受領や送信許可を候補採用Authorityへ流用しない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「採用時だけ所有正本を更新する。却下・保留では正本Effect 0」と矛盾する結果を返さない。失敗: 結果受領や送信許可を候補採用Authorityへ流用しない。副作用: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／UAT | `CPR-UAT-003`、`CPR-IT-001`、`CPR-IT-004` |
| [ARCH-000006](../../../06_Architecture/Definitions/ARCH-000006/architecture_definition.md) | `arch-000006.qa-000005` | Architecture Definition（責務・境界・状態・故障） | Topic／MeetingのIdentity・改訂版・Relation・Lifecycle、Outcome処置、Action追跡先、安全な物理削除を同じ整合境界で所有する。候補採否、所有正本更新、物理削除のAuthorityを分け、正当な履歴を削除しない | IT／ST／UAT | `CPR-IT-001`、`CPR-IT-004`、`CPR-IT-008`、`CPR-UAT-003`、`CPR-ST-005`、`CPR-UAT-007`、`CPR-IT-010`、`CPR-IT-011`、`CPR-IT-012` |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | `arch-000015.qa-000005` | Architecture Definition（責務・境界・状態・故障） | not_authorized→authorized→sent→returned→candidate→adoptedを別AuthorityとEffectにし、送信、受領、採用を相互流用しない。外部AIへ決定権限を渡さない。依頼前に人間が作業領域全体の情報分類と契約条件を確認し、送信を許可する。送信直前に当該依頼の認可を再確認する。SPEC-000021: 送信先・範囲・認可の条件が不成立または不明なら要求発行前にEffect 0で停止する。認可の失効・取消・確認不能を含む。Effect: 許可範囲内で送信し、要求、外部Effect、結果を元の依頼識別情報・試行・送信範囲に対応付ける。SPEC-000026: 送信時の識別情報へ結合できない結果は採用可能な候補へしない。Effect: 受領した結果を元Taskへ結合し、未信頼候補として返す。Provider Effectを再発行しない。SPEC-000027: 結果受領や送信許可を候補採用Authorityへ流用しない。Effect: 採用時だけ所有正本を更新する。却下・保留では正本Effect 0。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT／UAT | `CPR-IT-001`、`CPR-IT-004`、`CPR-UAT-002` |
### Architecture詳細設計入力

| 詳細設計領域 | 受け取る成立条件 |
|---|---|
| [coordinator](../../../06_Architecture/Details/coordinator/01_Architecture.md) | 実行編成、Authority、外部Effect、候補、回収・回復と[Task詳細](../../../06_Architecture/Details/coordinator/03_Task_Architecture.md)の公開済み候補の明示採用、Lease、Revision／Scope再観測、Receiptおよび回復義務 |
| [mcp-server](../../../06_Architecture/Details/mcp-server/01_Architecture.md) | Transport変換、公開Schema、Session、結果搬送 |
| [活動Context](../../../06_Architecture/Details/document-model/02_Activity_Context.md) | Project運営状態、Meeting／Topic候補、正本への引渡し |
| [workbench-server](../../../06_Architecture/Details/workbench-server/01_Architecture.md) | Topic／Meeting操作、候補採否、競合・部分成功・結果不明からの再入場 |

| [document-model](../../../06_Architecture/Details/document-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |

退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. 成立の流れ

```text
[観測／外部結果]
       ↓ 出所と同じ依頼を保持
[隔離された候補]
       ↓
[人間の採用／却下]
   ┌────┴────┐
   ↓               ↓
[所有正本]     [候補の破棄／保留]
```

## 3. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Conditional | 候補状態、採否判定、Revision／Scope再照合およびLease settlementのApplication規則 | Direct Boundary | 採用Applicationを独立実装する場合にFake Portとの直接境界を確認するため |
| IT | Required | 観測結果、Candidate Store、正本Writerの境界 | Related 2 Blocks | 候補隔離と正本Effect 0を共同確認するため |
| ST | Required | 観測から候補作成、採否、正本反映まで | System/E2E | 一部のStore成功だけで昇格成立にしないため |
| UAT | Required | 人間が採用・却下・保留を選び結果を理解する場面 | User Acceptance | 採否は人間の決定権限を含むため |

### 条件区分の適用

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
|---|---|---|---|
| 正常 | Required | CPR-IT-001、CPR-IT-008、CPR-IT-010、CPR-UAT-002、CPR-ST-005 | 通常の成立経路を独立して確認する。 |
| 境界 | Required | CPR-IT-006、CPR-UAT-007 | 値、Authority、情報、責務または利用者判断の境界を確認する。 |
| 準正常 | Required | CPR-UAT-003 | 継続可能な分岐、保留、観測不能または診断状態を成功へ畳まない。 |
| 異常 | Required | CPR-IT-004、CPR-IT-011、CPR-IT-012 | 不正入力、故障または拒否経路を通常成功へ畳まない。 |
| 回復 | N/A | - | 失敗後の再入場または回復義務を持たない。 |

## 4. 検証項目

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `CPR-IT-001` | 正常 | IT | Contract／Persistence | 観測結果→Candidate Store | Direct Boundary | 出所・対象改訂版・依頼Identityを持つMeeting Itemまたは外部処理結果 | 正本を変更せず候補を作成する | CPR-IT-001として、「正本を変更せず候補を作成する」前後の観測結果→Candidate Storeについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 出所、対象改訂版、同じ依頼、候補Identityを保持 | CPR-IT-001、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「出所、対象改訂版、同じ依頼、候補Identityを保持」および終了後条件「正本Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 正本Effect 0 | Automated |
| `CPR-UAT-002` | 正常 | UAT | Acceptance／Authority | 候補表示→人間判断→正本Writer | User Acceptance | 未採用候補、対象Ownerと範囲、採用権限を持つ決定権限者 | 決定権限者が採用範囲を選び正本反映を許可する | CPR-UAT-002として、利用者の選択、判断理由、参照した根拠、理解できなかった項目および未判断範囲を記録する | 対象Ownerと範囲を再確認し、採用した内容だけ正本へ反映 | CPR-UAT-002、固定した参加条件と入力、利用者の選択・理由・参照根拠、未判断範囲、Oracle判定「対象Ownerと範囲を再確認し、採用した内容だけ正本へ反映」および終了後条件「候補と採用結果を相関」を保存する | 候補と採用結果を相関 | Hybrid |
| `CPR-UAT-003` | 準正常 | UAT | Acceptance／Decision | 候補表示→人間判断 | User Acceptance | 未採用候補と、却下または保留の理由・再評価条件 | 決定権限者が却下または保留を選ぶ | CPR-UAT-003として、利用者の選択、判断理由、参照した根拠、理解できなかった項目および未判断範囲を記録する | 正本を変更せず、理由と再評価条件を必要範囲で保持 | CPR-UAT-003、固定した参加条件と入力、利用者の選択・理由・参照根拠、未判断範囲、Oracle判定「正本を変更せず、理由と再評価条件を必要範囲で保持」および終了後条件「正本Effect 0」を保存する | 正本Effect 0 | Hybrid |
| `CPR-IT-004` | 異常 | IT | Security／Authority | Candidate Store→Authority Gate→正本Writer | Related 2 Blocks | 権限なし自動採用、出所不明、別依頼結果、Owner不明の各反例 | 各反例から正本反映を要求する | CPR-IT-004として、「各反例から正本反映を要求する」前後のCandidate Store→Authority Gate→正本Writerについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 採用を拒否し、候補の隔離と原の正本を保持 | CPR-IT-004、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「採用を拒否し、候補の隔離と原の正本を保持」および終了後条件「追加送信・正本Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 追加送信・正本Effect 0 | Automated |
| `CPR-ST-005` | 正常 | ST | Topic／Meeting Lifecycle | Workbench／MCP→Application→Topic・Meeting Store→Relation→所有正本 | System/E2E | TopicとMeetingの登録・編集・取得・一覧、処置済み／未処置Outcome、未完了Action、誤登録と参照Relation | CRUD、Outcome処置、Meeting Close、候補採否、訂正および削除確認を順に行う | 本文、改訂版、Outcome、Action追跡先、Relation、候補採否、削除影響、各Effectと終了後状態を記録する | Topic現在状態とMeeting時点記録を保ち、全Outcome処置後だけCloseする。採用分だけ所有正本へ一度反映し、確認なしの連鎖削除とdangling relationを生じない | 固定Scenario、操作、改訂版、Relation、判断、Effect、Oracle、終了後状態。生Transcriptと絶対Pathは保存しない | 未処置Outcome 0、重複反映0、dangling relation 0、対象外削除0 | Hybrid |
| `CPR-IT-006` | 境界 | IT | 明示Gitマージ | HTTP／MCP→Serverの作業領域の実行枠→Git | Related 2 Blocks | 登録済みの作業領域のコミット、対象外のコミット、実行枠の競合、応答喪失、内容競合 | コミットIDで取り込みを要求する。結果を失った場合は同じ要求を再送し、内容競合は通常のステージとコミットで解消する | 実行枠の解放または元の回復参照、正本HEAD、二つの親、競合中のIndex・MERGE_HEAD、HTTPとMCPの結果を観測する | 取り込み先に指定コミットだけを反映する。誤対象・実行枠競合では発行しない。内容競合はGitに残し、取り込み済みのコミットは再マージしない。Task完了・成果受入・Pushは発行しない | 対象ID、元と結果のコミット、失敗理由、回復参照の対応を記録する。絶対Path・機密を保存しない | 二重マージ0。通常の完了で実行枠を解放し、不明では元の回復参照を保全する | Automated |
| `CPR-UAT-007` | 境界 | UAT | Acceptance／Context Promotion | 候補→利用者判断→所有正本 | User Acceptance | Topic／Meeting／Communication候補と根拠、競合・不明候補 | 利用者が採用先と採否を判断する | 判断、理由、理解できない項目、保留範囲を記録する | 利用者が候補の意味と所有先を理解して採否を選べる | 参加条件、候補、判断、理由 | 判断前の正本Effect 0 | Manual |
| `CPR-IT-008` | 正常 | IT | Record Contract／Read Model | Topic・Meeting Markdown→Project Operation Reader→Workbench／MCP | Direct Boundary | 正常Topic、未処置Outcomeを持つMeeting、全Outcome処置済みMeeting、Identity・状態・改訂・Outcome不正の反例 | 固定Markdownを一覧・詳細Read Modelへ変換する | Identity、状態、改訂、要約、開催日時、未処置Outcome件数および拒否理由を記録する | Topic現在状態とMeeting時点記録を分け、closed Meetingのpending Outcomeを拒否し、不正Recordを完全一覧へ混ぜない | 固定入力、Reader結果、拒否理由、Oracleおよび正本Effect 0 | Topic／Meeting正本Effect 0 | Automated |
| `CPR-IT-010` | 正常 | IT | Record Operation／Lifecycle・認可済み集合のRelation | Topic／Meeting公開操作→Repository保存→登録・改訂・Relation・読取り | Direct Boundary | 正常Record、改訂競合、対象不存在、未処置／処置済みOutcome、同Project集合とSource不在・重複・異Project、Owner0／1／複数・既存Owner値・探索例外 | 公開CRUD、一覧・検索、Topic昇格とOutcome処置を同じRepositoryで実行する。両種別からTopic／Meeting／CHG Relationを解決し、集合不整合と探索例外を入力する | 保存呼出し、本文・改訂・状態・結果、Source要求ID、各candidateへのexact種別・ID、操作呼出し数と非Relation操作参照を照合する | 成功操作だけ実改訂へ対応付け、競合・変換不正は保存前拒否。集合不整合は読取り0、0／複数OwnerではOwner IDなし、一意時だけOwner ID、探索例外は部分結果なし。書込み参照はSource維持。認可自体・AM本番Resolver・全公開操作母集合完成は証明しない | 固定入力、公開結果、保存と実Record相関、candidate別搬送記録と不整合時操作0。絶対Pathは保存しない | 対象外変更0、Commit／Push 0。試験Root回収、Relation判定で保存Effectなし | Automated |
| `CPR-IT-011` | 異常 | IT | Record Operation／Failure Boundary | Topic／Meeting登録・更新・昇格／Outcome処置→Repository保存・読戻し・cleanup→失敗搬送 | Direct Boundary | 変換不正、更新前／実更新後例外、rename失敗、短命FileとLock cleanupの失敗・不存在、保存後読取り故障／欠落／bytes・ID・改訂・Project ID差 | 既存保存契約または標準Filesystem APIへ対象限定の故障を注入する | 呼出し件数、実Record改訂・本文、一次例外Identity、cause chain、cleanup例外と試行順、残存物、同一読取りsnapshotとLock保持を観測する | 変換不正は更新0回。一次失敗をcleanupで上書きせず、保存済み事実を入力不正・Effect 0へ偽装しない。close失敗でもunlinkを試み、ENOENT以外の回収失敗を保持する | 固定故障点、改訂、例外Identity／構造と残存物のOracle。実OS cleanup全体の証明とはしない | 対象外変更0、Commit／Push 0。注入復元後に実Handleと試験Rootを回収する | Automated |
| `CPR-IT-012` | 異常 | IT | Record Operation／Public Failure | MCP／Workbench→Domain操作→内部故障の公開応答 | Direct Boundary | Schema不正、一覧の既知意味拒否、未知内部例外、実更新後の例外 | 公開入口へ固定入力と保存故障を渡す | 入力拒否と内部エラー、呼出し件数、保存済み改訂と公開情報を照合する | Schema拒否は配送0回。既知一覧拒否だけを入力不正として保持し、書込み例外は入力拒否へ戻さない。内部故障は固定本文で返し、秘密値・Pathを公開しない | Protocol code／HTTP status、配送件数、保存済み改訂、固定本文のOracle。内部エラーからrollback・Effect 0・cleanupを推定しない | 対象外変更0、Commit／Push 0、自己生成試験Root回収 | Automated |

上記三項目の主要導出元は`ARCH-000006`の[文書モデルの保存と終了条件](../../../06_Architecture/Details/document-model/01_Architecture.md#storage)と`SPEC-000013`のLifecycle・部分成功条件である。012の公開応答は[MCP詳細設計§6](../../../06_Architecture/Details/mcp-server/01_Architecture.md#6-正常準正常異常)で具体化する。`CPR-IT-008`はReader専用のまま維持し、更新試験の成功を正本Effect 0の成立根拠へ流用しない。

## Semantic Coverage Pilot

この表はQuality Local Itemが検証する設計上の意味だけを正方向で宣言する。逆方向の一覧は生成し、本文の類似表現から推測しない。

| Local ID | Semantic Key |
|---|---|
| `CPR-IT-006` | `coordinator-task.candidate-adoption` |

`CPR-UT-009` は旧方式の識別子として履歴に残す。旧借用作業領域の結果投影とその直接試験は撤去し、旧候補の採否や現行マージの根拠には数えない。現行の明示マージは、入口の認可から実行枠・Gitの結果までを結合試験 `CPR-IT-006` で確認する。成果受入に関する定義・状態の単体試験は別項目として維持する。

## 5. 評価とEvidence

`CPR-IT-012`はMCP AdapterとWorkbench Local POSTの局所検証へ接続する。MCPの保存後故障は実更新を行った注入例外で確認し、実OS故障の再現と同一視しない。Workbenchは自己生成の空Topic保存先を通常fileへ置換し、配送前400と保存開始時500、固定本文、file bytes不変、無関係なhealth応答、Listener終了と試験Root不存在を別々に観測する。Remote要求失敗、Workbench保存後故障・投影再読取り、実OS保存確定・cleanup全体は未評価で、項目全体Passとはしない。公開応答の具体化は[Workbench詳細設計§8](../../../06_Architecture/Details/workbench-server/01_Architecture.md#8-failureとrecovery)にも接続する。

`CPR-IT-010`は部分検証である。`topic-meeting-operations.contract.test.ts`の既存7件は種別固定登録・取得・一覧・Cursor・検索・Relation・昇格・Outcome処置と保存前拒否を担当する。MCP正常3件とWorkbenchのTopic CRUD・Meeting Outcomeケースを同項目へ接続し、Topicの通常update、改訂競合、本文を送ったDELETEの拒否・参照中の409・参照解消後の削除と改訂・状態を観測する。Repository Suiteの正常2件も010へ接続する。Meeting CRUD等を含む全操作母集合の網羅判定は残り、010全体Passとはしない。`CPR-IT-011`はRepository契約の例外搬送と同期Filesystem APIへの限定注入を確認する。一次失敗のみ、undefined例外、Lock close／unlink併発、短命File unlink失敗／ENOENT、入れ子故障、実保存後cleanup失敗を実改訂・残存物へ照合する。部分write・writeとclose／unlinkの併発・write成功後close失敗・openのEEXISTは、Topic／Meetingの登録・更新ごとに確認する。rename／読戻し未到達、正本bytes・改訂保持、所有descriptor回収、他者File保全と一次失敗Identityを共同で観測する。close注入は実close後の故障報告であり、実OS close失敗時の回収成立を証明しない。親linkと実Process競合は未評価で、実OSの保存確定・Lock回収全体を保証しない。読戻しは以下の限定確認へ接続し、電源断耐久性は人間判断により今回の対象外とする。

Repository保存の読戻しは、Topic／Meetingそれぞれのcreate／updateで、rename後の一回のraw bytes取得と同じsnapshotからの解析をLock保持中に行う。010の一致時成功と、011の欠落・読取り例外・解析例外・bytes／ID／改訂／Project ID差・読取り一次失敗＋Lock cleanup失敗を区別する。不正UTF-8 bytesが正規の置換文字と同じ文字列へ復号される反例も含める。保存後失敗時に実bytes・改訂を残して内部例外を返すこと、短命FileがなくLock残存がcleanup結果へ対応することを観測する。注入は実OS故障の証明ではなく、親差替え・実Process競合・電源断保証や項目全体Passへ拡張しない。

Repository正常CRUDは、両種別の登録・重複登録拒否・一覧・取得・更新・古い改訂拒否・参照解消後の削除を同じ自己生成Rootで照合する。保存本文と改訂、拒否時Effect 0、削除後のRecord親・Lock不存在と一覧からの消失を確認する。Meetingを先に削除してTopicへの既存Relationを解消し、Relation条件を迂回しない。試験Rootは検証済みRepository-local `.crdd-tmp/tests`から作成し回収する。この確認はRepositoryの通常経路を補うもので、公開操作全母集合・協調Writer実Process競合・異常死回復の成立根拠ではない。

協調Writer競合は同じ`CPR-IT-010`の別ケースで確認する。両種別について第一子Processの実Lock取得を通知後、第二子Processの同改訂更新を実行する。第二子の正常close・改訂競合結果・Effect 0と、第一子の保留・正本bytes／改訂不変・Lock存在を確認してから解放する。第一子の正常close・更新結果・改訂2と正本一致、Lockと短命File不存在、親Processによる改訂3更新を照合する。待機とjoinは期限付きとし、所有子の終了を確認できない場合はRootを削除せず一次失敗とcleanup失敗を分けて返す。取得順を固定した協調Writerの範囲であり、同時open勝者選択・異常死回復・非協調親差替え・電源断保証を含めない。

公開CRUDの種別固定ケースでは、Topic／Meetingそれぞれの公開操作集合から通常update・古い改訂拒否・参照影響の観測・参照解消後の削除も実行する。公開結果と実本文bytes・改訂・拒否Effect 0・削除後get／list・Record親／Lock不存在を共同確認する。誤種別の登録／取得拒否、反対種別の専用操作非公開は同じケースに保持する。新しい公開APIや保存方式は追加せず、通常CRUDの接続確認と検索・昇格・Outcome等の別ケースを区別する。

候補生成の成功を正本反映の成功にしない。Evidenceは候補の出所、人間判断、対象Owner、実際の反映範囲、却下／失敗時のEffect 0を別々に記録する。

静的な親link拒否は`CPR-IT-011`の追加確認へ接続する。両種別のRoot／種別親／Record親にあるjunction・dangling link・通常File、CHG参照の三親、EACCESとENOENT、mkdirのEEXIST後linkを反証する。Root拒否、CRUD・一覧・削除前確認・CHG参照の拒否と正本bytes・sentinel保持、Lock不存在を観測する。読戻しの不存在注入はexistsSyncのfalseではなくlstatのENOENTへ接続し、原Oracleを維持する。上記未評価の親link保証は非協調Processの同時差替えを含む保証であり、この静的拒否から成立を主張しない。

## 追加試験種別の適用

| 種別 | 適用 | 確認する範囲 | 実行許可 | 未実行時の扱い |
|---|---|---|---|---|
| RT | Required | 変更した意味と利用側から、再実行する既存Local Itemを選ぶ | Changeの通常検証範囲 | 未選択の範囲を明示し、選択した回帰の結果で評価する |
| PT | N/A | 現在のQuality Contractに性能成立条件がないため非該当 | N/A | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |
| LT | N/A | 現在のQuality Contractに長時間成立条件がないため非該当 | N/A | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |


## UI／SPEC Detailからの観測条件

Source Definition由来の検証義務を維持し、Detailは具体的な観測境界として同じ検証目標へ統合する。

| Detail Source | Source Definition | 追加する観測条件 | 処置 |
|---|---|---|---|
| [SCR-000009／PRT-000009](../../../04_UI/Details/Areas/project-context/SCR-000009/screen.md) | UI-000009 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000016／PRT-000016](../../../04_UI/Details/Areas/operation/SCR-000016/screen.md) | UI-000016 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [BHV-000013](../../../05_SPEC/Details/BHV-000013/behavior.md) | SPEC-000013 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000027](../../../05_SPEC/Details/BHV-000027/behavior.md) | SPEC-000027 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000009.spec-000013`、`PRT-000016.spec-000027`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

## Checklist

- [x] Quality ID、検証目標およびSource固有条件を自己完結して示した
- [x] 各Local ItemをRequired Verification Obligationの局所参照と導出元へ接続した
- [x] UT／IT／ST／UATの適用または理由付きN/Aを記録した
- [x] 外部境界の直接、隣接1 block、関連2 blocks、System／E2Eおよび利用者受入を適用判定した
- [x] 正常、境界、準正常、異常および回復をLocal Itemで処置した
- [x] 各Local Itemで観測とOracleを分けた
- [x] 各Local ItemのEvidence要件を示した
- [x] 事前条件、刺激、終了後条件、cleanupおよびRecoveryを必要な範囲で示した
- [x] RT／PT／LTの適用または理由付きN/Aを記録し、PT／LTは人間の明示指定なしに実行しない
- [x] 自動化、手動確認および人間判断の境界を示した
- [x] 現行Source、TestおよびEvidenceとの照合をReality Auditへ分離した
