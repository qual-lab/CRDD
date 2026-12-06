# 実行モデルの責務と公開契約

実行モデルの保存試験は、試験が確定したディレクトリと呼出し側の同期再確認だけを渡す。Gitが存在するか、どの改訂が現在かをVersion Controlから取得しない。Gitの改訂・配置を実際に変える接続試験とその準備はCoordinatorが所有し、実行モデルの試験は呼出し側の失効、保存先の実体差、再入場、排他解放を独立に検証する。

## Host作業領域の保存基盤

実行モデルは、検証済みの保存先と元の操作IDを認可用途 `operation.record` に結び付けてHostの技術記録を読み書きする。実際の対象の確認と主体の認証は呼出し側が行う。Hostの記録には、操作ID・用途・作成時刻、作業領域ルートと固定子領域の実体、準備／使用中／終端と回収状態を保持する。非権限の回復参照は `host-operation.<操作ID>` である。

初回の資源欄は `null` とし、隔離の確認処理だけが同じHost記録へ資源の発行予定、受領と回収結果を記録する。受領済みの実体を別の値へすり替えず、資源の回収が確認できない場合はHostの終端を確定しない。発行前の記録だけでは実処置がなかった証明にならない。確定した記録だけでは実体の不存在や削除許可を証明しない。

## 技術要求前の終了とHost回収の分離

Docker操作の資源が未設定の場合も、終了準備中・Provider未開始・送信と共有書込み未発行・Owner無効化・結果と履歴未確定・再起動義務終結を共同確認する。元失敗のCommand取得・応答・Receiptがすべて未観測で、Command観測も欠測又はnullなら、その失敗を消さずに技術資源の終結を判定できる。Home Leaseの保持／解放はこの判定と分け、解放不明は受理しない。これだけからHome解放・Host不存在・最終Cleanup成功を推定しない。

Executorの既知の開始拒否四理由は、計画拒否又はHome取得失敗として元理由を保持する。保存する一次失敗は用途と例外なし・Command取得／応答／Receiptなしの限定形に閉じ、開始・送信・共有書込み・資源要求の観測と矛盾する場合は拒否する。結果確定時はblockedかつ元失敗と同理由だけを受理し、成功・取消・別失敗へ変えない。未終了の結果nullは維持する。これは保存値の整合条件であり、開始拒否の文字列だけをEffect 0や削除許可の証明にしない。

## 回復済みOperation参照の有限確定

現行の明示回復は、元の回復参照、技術記録の版、実体・資源の確定観測を用いる。試行を終了させる場合は、回収対象と同じ試行・起動世代・作業領域の実行枠を照合する。不明な実行枠や途中記録を消さず、履歴から成否を推定しない。個別の保存と再入場の条件は[分割保存の設計](03_Repository_Storage.md#分割保存)が所有する。

成果物種別: Architecture詳細設計
詳細設計領域: execution-model

保存本文の破損、試行と起動の不整合、途中記録の保全は実行モデルが検証する。上位のCoordinatorは、拒否・回復参照の搬送、実行枠への接続、元の操作の再入場を確認する。

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | Objective計画・Task・Leaseの保存状態と局所遷移を所有し、実行順序は上位へ残す | Covered |
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | Blockerの提案・回答・適用結果を記録し、上位受入を自動推定しない | Covered |
| [ARCH-000008](../../Definitions/ARCH-000008/architecture_definition.md) | Operation資源と回復・終了記録を保持し、技術終了未確認を成功にしない | Covered |
| [ARCH-000009](../../Definitions/ARCH-000009/architecture_definition.md) | 保存対象Repositoryと実行記録のBindingを照合する | Covered |
| [ARCH-000011](../../Definitions/ARCH-000011/architecture_definition.md) | 分割記録の原子的な保存と再入場を扱い、未確定の残存物を保全する | Covered |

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
| Variation | Required | モデル種別で受付条件が異なる | 型・規則の宣言Ownerごとに局所化 | 一律Readerや差替えFrameworkへ統合しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.execution-state` |
| Common Contract | Required | 完成操作の結果相関を維持する | Rootから宣言元を直接公開 | 3モデル共通の結果Facadeは作らない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.package-boundary` |
| Creation／Selection | Required | 固定対象と入力種別を照合する | 明示した入力から対象を構成 | 上位の認可・実行先を選ばない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.execution-state` |
| State-dependent Behavior | Required | 現在版により受理できる更新が異なる | 局所遷移と改訂照合 | 読取り成功を保存・実行許可にしない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.execution-state` |
| Composition／Recursion | Required | 複数の値と整合条件を組み合わせる | 既存の完成操作内で必要な値だけを合成 | 他モデルを直接参照しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.execution-state` |
| Lifecycle Ownership | Required | 自分の保存資源を所有する | Lockと一時物の終了処置 | 未知・不明時の保全を維持する | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.state-publication` |
| External Boundary | Required | Filesystem・VC・共通Lockを利用する | 専門Ownerの技術契約へ接続 | 外部事実をモデルだけから捏造しない | 変更時は対応する結果・利用側・失敗回帰を再照合 | `execution-model.state-publication` |

## 入力・状態・保存境界の接続

現行の操作は[分割保存](03_Repository_Storage.md#分割保存)の対象レコードと必要な関連レコードだけを照合する。書込みは用途ごとの短期ロック内で元版を確認し、確定を観測できないときは元の対象と回復参照を保全する。通常の読取りを暗黙の更新にせず、不正入力・競合で後続の処置を開始しない。技術実行と上位の調停は所有しない。
状態: 現行実装の設計。今回の限定検証・独立レビューは変更記録で追跡し、全体回帰とは区別する
担当責任者: Qual-Lab
最終更新日: 2026-11-15

<a id="model-boundary"></a>
## 1. モデルと責務境界

実行モデル（Execution Model、以下EM）は、実行の定義・状態およびその[分割保存](03_Repository_Storage.md#分割保存)を所有する。Coordinatorは調停、Executorは一回の技術実行、AI AdapterはProvider入出力、Docker Isolation（以下DI）はDocker資源の生成・観測・回収を担当する。

| 対象 | 正本が保持するもの | 保持しないもの |
|---|---|---|
| 目的（Objective） | 目的・受入条件、所属Taskと依存、調停状態、調停中の作業領域 | Objective自身の試行、Taskごとの実行結果 |
| タスク（Task）と試行（Attempt） | Taskの定義と所属、試行ごとの実行先・状態・結果と元の回復参照 | 別Taskの定義、作業領域内の待機順 |
| 作業領域（Workspace）の待ち行列（Queue） | 一つの作業領域の待機順。項目はTask IDとAttempt ID | 定義、試行状態・結果・判断・回復の正本 |
| 判断（Decision） | Taskの継続判断またはObjectiveの成果受入の対象・根拠・回答・適用 | 認証、回答の代理決定、Gitマージ |
| 技術回復と操作履歴（History） | 前者は元の技術資源、状態と回復参照。後者は保持期限を持つ操作の記録 | Historyによる再実行・回復の許可、終了や資源回収の証明 |

作業領域はリポジトリに属し、DirectとIsolationはいずれも固有の待ち行列を持つ。Gitの作業ツリーやブランチはVersion Controlの処置であり、実行モデルはGitを実行しない。

<a id="document-and-execution-ownership"></a>
### 文書と実行状態の分担

ロードマップ・正式な判断・証跡はCRDD文書が正本であり、フロントAIなどの呼出し側が読んでTaskへの分解と必要な文書反映を担う。Objectiveからロードマップのマイルストーンを任意に参照できるが、ロードマップ本文や業務上の進捗を実行記録へ複製・同期しない。実行完了や成果受入は、ロードマップの達成、正式文書の採用、Gitマージ、リリースの承認を意味しない。文書処理を委譲する場合も通常のTaskとして取り扱う。

### Package依存

EMはNode.jsと共通Lockを利用する。Version Control・文書モデル・構成モデルとの直接依存は、実装・型・再export・深いimport・dynamic import・package依存を含めて持たない。保存ディレクトリ、設定、選定は上位が取得・確定して渡す。

EM SourceはAD／DI型を直接参照しない。`ExecutionSelection`の技術選定五項目、`OperationResources.snapshot`の非秘密資源情報、一次失敗の`turnCountDiagnostic`はEM所有の保存契約である。上位のCoordinatorが技術型と保存型の構造適合・入力搬送を接続する。型適合は認可・保存成功・技術Effectの証明ではない。

保存済みの選定の形と二役の組合せは `selection.ts` が検査する。技術記録とレビュー継続で同じ検査を使い、現在の設定で再選定せず、検査の成功を起動許可として扱わない。

他Packageの試験も同じ依存方向に従う。EMの内部検査はEM自身、DIの内部検査はDI自身、両者の接続はCoordinatorが所有する。外部ConsumerはEM Rootの公開契約を使い、試験目的の深いimportや互換Facadeを設けない。

保持設定も同じ境界で分ける。上位の設定取得・日数搬送・履歴枝の再観測はCoordinatorの試験、日数null／不正値の早期拒否と保存時のOwner確認はEMの試験が所有し、EMからCoordinator Sourceを読まない。

## 2. Logical BlockとSourceの所有

| ソース | 責務 |
|---|---|
| `index.ts` | 完成操作と型を明示公開する。各記録の私有I/Oは公開しない |
| `work/` | Objective・Task・判断・待ち行列の受付と引渡し、試行・技術回復の保存 |
| `work/codec.ts`、`work/lock.ts`、`work/storage.ts` | 記録の読書き、対象別の短期排他、初回準備と保存先の確定 |
| `attempt/` | HostとDockerの技術記録1件の型・検査・遷移。Dockerへの要求・保存・上位認可は行わない |
| `storage/lock.ts`、`storage/blocked-error.ts` | 保存先の実体・操作の結合、初回準備の共通排他、未確認の保存と回復参照の搬送 |
| `identity/`、`record/`、`repository/`、`selection.ts` | 主体・ID、正規JSONと保存版、相対パス、試行に渡す選定値の検査 |

`work/host-record.ts` は観測と保存、回復照会を分ける。不明結果の元参照を取り出す操作は、元の保存結果を再判定しない。明示回復は同じ確定版から続く元の途中版と実体が一致する場合に限る。試験の準備は通常の保存入口を使い、偽の権限を作らない。

### Stateの値契約と各モデルの意味

定義・待ち行列・試行・判断・技術記録はそれぞれの責務で保存し、内容や識別子を別の正本へ複製しない。入力の値検査、保存版との照合、資源の観測、認可は別の条件である。一つの成功から他の成立を推定しない。

### History・State・Storageの接続

試行の状態はTask、技術回復の状態は元の技術記録に置く。活動履歴の保存・保持は実行インテリジェンスが所有する。活動履歴の失敗・削除を理由に、確定した試行や技術回復を書き換えない。

<a id="public-api"></a>
## 3. 公開契約

公開する関数・型の正本は `src/index.ts` と公開集合を照合する試験である。Objective・Task・判断の取得と更新、試行の受付・引渡し・終端、作業領域の待ち行列、技術回復を[分割保存](03_Repository_Storage.md#分割保存)で扱う。Taskの定義と試行はTask IDとAttempt IDで指定する。待ち行列に独立したIDは設けない。読取り中に認可が失効すれば、本文や回復参照を公開しない。

引渡しは対象試行の待ち順、実行資格、認可と保存状態を照合する。一時的な短期排他の競合と、書込み・解放の結果不明は区別する。既に実行したか分からない試行を未開始へ戻さない。再試行は同じTaskに新しいAttemptを作り、過去の定義・試行・依存関係を書き換えない。

### 独立した入力受付

主体ID・リソースID・技術回復参照と資源の値検査を明示公開する。選定組と判断の完全な記録は各保存入口で検査する。リソースIDは最大128文字とし、技術回復参照は別の値契約で照合する。同じ境界で捕捉した値は再利用するが、別の保存版や認可に使い回さない。

<a id="consumers"></a>
### 利用側への受渡し

| 利用側 | 受け渡す内容と責務 |
|---|---|
| Coordinator | 判断済み要求、認証済み主体、確定選定、技術観測を渡す。EMの検査済み値・改訂・元回復参照を搬送する |
| Workbench／MCP | 既存認可を通すモデルCRUD／上位の完成操作を利用する。Storage内部Contextを構築しない |
| AD／DI／Executor | EMを参照しない。保存型との対応と連携試験は上位Ownerが持つ |

要求・表示DTO、Workspace結果搬送、AIへの機密検査はCoordinatorが所有する。EMは保存規則を所有し、OSユーザーからPrincipalを自動生成・置換しない。上位が確定した主体を記録する。

判断操作は質問・選択肢・回答者・日時・理由・適用結果を含む完全記録を返す。同一Processで完成操作が返した検査済み値を表示だけのために再検査・再照会しない。未知Process結果は既存結果受付で一度検査・独立捕捉する。

## 4. 読取り・更新・終了の契約

### 同じ保存版の読取り

Task・Objective・作業領域は個別の正本を読み、技術記録は元の回復参照で読む。読取り結果は観測した版に結び付く。記録の不存在・観測不能・一時的な競合を区別し、読取りの成功を保存・実行の許可へ読み替えない。

<a id="repair-write-contract"></a>
### 保存更新と技術結果

元の版と権限を照合し、同じ短期排他で候補を確定する。途中版は通常読取りの正本にせず、明示再入場では同じ対象・元版・内容・実体を確認する。見つかった別の候補を採用しない。

`saveWorkDockerRepair` は初回、チェックポイント、セッション開始、保持、回収判断・進捗、完了を同じ修復記録に保存する。通常の更新で確定した回収を巻き戻せない。技術処置の終了と保存・排他解放を別に確認し、解放不明では未確認の版を次の正本にしない。

<a id="storage"></a>

### 実行の終了記録を保持する保存契約

元の試行と起動世代、技術終了と回収、作業領域の実行枠を照合して試行を終端にする。結果を保存した後に実行枠の解放を確認する。解放不明なら元の対象を保全し、確定した回復参照だけを返す。活動履歴の保存はこの処置の条件ではない。

## 5. 保存・初期化・回復

配置と処置の条件は[保存詳細設計](03_Repository_Storage.md#分割保存)に従う。初回準備、通常の対象別保存、別プロセスからの明示回復を区別する。初回のGit除外は上位が担当し、実行モデルは保存先の物理的な確認を行う。初回準備の共通ロックと、通常の対象別短期ロック、実行中の実行枠は目的が異なる。

### 保存証拠の寿命

元版・現在の認可・排他を一つの保存処置内で使う。回復参照は処置を探す識別子であり、権限や完了証明ではない。確定記録と途中物の照合を省略せず、プロセス内の証拠は再起動後の正本にしない。

### 保持設定

活動履歴の保持日数と技術記録の終了後の保持は別である。技術記録は未解決の回復に必要な間は保全し、保持設定や経過時間だけで未確認の実体を消さない。

<a id="verification"></a>
## 6. 検証の所有と確認範囲

| Owner | 確認内容 | 成功から推定しないもの |
|---|---|---|
| EM | 独立DTOによる保存codec・全field・遷移・凍結・参照分離、個別記録の版と実行相関、書込み・読取り・排他・CAS | DI技術処置・資源不存在 |
| DI | 独立DTOによる技術codec、Machine通知・Session・再開・廃棄条件 | EM保存受理・保存成功 |
| Coordinator | 実DI通知からEM Rootの完成保存・読戻しへの接続、回復IDの三成分保持 | 実Docker／Provider成功 |
| 各Package | 自身のRootの独立ロード、外部依存境界 | ロードだけによる保存・実Effect成功 |

修復の値試験は両Ownerで同じ入力母集団を独立した期待値へ照合し、一方のdecoderを他方のOracleにしない。2,799入力のprofile・field path・変異を固定し、入力の種類・getter／Proxy未評価・不変性を保持する。連携の保存成功はCoが確認し、技術値の受理と保存確定を区別する。

技術記録の値試験と、現行の実ファイルへの書込み・読戻し・再入場を確認する結合試験を分ける。旧保存専用の試験から現行の成立を推定しない。

Runtime import graphは実行時参照と型のみ参照を分けて確認する。公開集合・各利用側・局所検査の独立ロードと併せて判定し、循環なしだけから設計全体の完成を推定しない。

正式な検証義務は[QA-000006](../../../07_Quality/Definitions/QA-000006/quality_definition.md)と試験台帳、今回の範囲・失敗是正・限定結果・独立レビューは[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md)を参照する。全体回帰・実AI・実Docker・過去保持物の操作は今回実施しない。

旧構造からの移管経緯・過去時点の公開数・段階別検証は同変更記録へ分離する。現在の保存先は[分割保存](03_Repository_Storage.md#分割保存)、利用側が依存する実行モデルの公開境界は本書を正本とする。

<a id="ui-spec-detail-placement"></a>
## 上流UI／SPEC Detailの局所分担

[UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md)のARCH-000008について、境界診断に関係するOperation・資源観測・回復の記録と、その同版相関・遷移・保存を担当する。

担当Interaction Relation: `PRT-000005.spec-000009`

観測は上位が技術実行結果からEM所有の保存契約へ投影する。EMは新しいProbe・Docker操作を発行せず、故障原因や利用可能範囲の最終分類、認証・認可、修復の実行判断を所有しない。未観測・Process終了不明・Cleanup未確認を成功や不存在へ変換しない。保存の成立は診断・技術Effect・回復許可の成立ではない。

この分担は旧Domain Modelの記録責務の移管先を明示するもので、CM／DMへの直接依存、新しい診断API、独自の技術資源照合を追加しない。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `execution-model.package-boundary` | Interface／State／Failure | 固定の公開契約・独立ロード・モデル間依存0 | 既存の完成操作・Owner・結果相関を保持 | 内部補助の公開、上位Consumer知識、逆依存 | UT | N/A | RCM-UT-014の入力・結果・現在値と必要な終了確認 | 純粋受付はEffect 0、保存は元対象の確定または未確認を保持 | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |
| `execution-model.execution-state` | Interface／State／Failure | Task・Attempt・判断・作業領域の実行枠の相関 | 既存の完成操作・Owner・結果相関を保持 | 不正遷移・資源未確認の成功化・古い世代 | UT／IT | Direct Boundary | PRL-UT-006／ERB-IT-014の入力・結果・現在値と必要な終了確認 | 純粋受付はEffect 0、保存は元対象の確定または未確認を保持 | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |
| `execution-model.state-publication` | Interface／State／Failure | Lock・CAS・pending・保存証拠の寿命 | 既存の完成操作・Owner・結果相関を保持 | 途中保存・別世代証拠・未知残存・終了不明 | IT | Direct Boundary | RDL-IT-001は配置、PRL-IT-013はState I/O・失効、ERB-IT-014はpending・出版不明・同ID再入場。PRL-IT-012の上位Transportとは分ける | 元版・同対象・一次失敗と未解決義務を保持し、未知・途中出版は保全する | 全体回帰・実AI・Docker・旧保持物の移行は未実施。上位義務の完了とは別 |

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
