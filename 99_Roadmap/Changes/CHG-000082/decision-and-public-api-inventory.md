# 判断・再開の入力と公開APIの棚卸し

対象: [CHG-000082](change.md) の D-61 §4・D-58。分割保存への切替前の入力比較と、公開APIの棚卸しを記録する。現行の公開操作は[実行モデルの設計](../../../06_Architecture/Details/execution-model/01_Architecture.md)を参照する。

## 切替前の判断と実行の入力（D-61 §4、経緯）

| 操作 | 項目 | 分類と推奨 |
|---|---|---|
| 継続判断の作成 | `decisionId`、`blockerId`、`queueId` | 判断・阻害条件・元の実行の識別。維持する。Project・Milestoneは対象の範囲、質問と選択肢は判断の内容であり維持する。 |
| 継続判断の作成 | `generation` | 利用者が見た計画の世代への事前条件。判断IDではない。外すと古い画面から新しい計画に提案を作れるため、維持を推奨する。 |
| 継続判断の作成 | `repositoryRevision` | 提案をどの計画・Git改訂へ結び付けるかを指定する。新規作成では記録にまだないため、維持を推奨する。 |
| 回答・適用・閉鎖 | `generation` | 保存された判断の対象世代と重複する。公開入力から外す候補。回答・適用の保存時は記録にある世代と現在の計画を照合し、閉鎖は古い提案そのものを無効化できる契約を維持する。 |
| 回答・適用・閉鎖 | `repositoryRevision` | 保存された判断の対象改訂と重複する。公開入力から外す候補。現在HEADで補わず、保存済みの判断にある改訂を使う。 |
| 回答・適用・閉鎖 | `decisionId`、回答の選択肢・根拠、閉鎖の状態・理由 | 対象と操作の意思。維持する。実行主体は認証済みの本人と判断の回答先で確認する。 |
| 品質受入 | `expectedGeneration` | 利用者が受け入れた計画状態を限定する事前条件。別の状態に対して受入を適用しないため、維持を推奨する。 |
| 品質受入 | `repositoryRevision`、`queueId` | 保存済みの計画と対象実行の識別。維持する。現在HEADやGitマージの成否を指定するものではない。 |
| 実行開始 | `repositoryRevision` | 計画・Queue・受付要求が基づく改訂。要求の同一性にも含まれるため維持する。 |
| 実行再開 | `repositoryRevision` | 再開対象は認証済み本人・リポジトリ・`requestId`で特定できる。公開入力から外す候補だが、元Queueの改訂を使って元要求の同一性を確認し、状態照会先にもその改訂を使うことが前提。現在HEADでの補完や、元の実行が見つからない場合の新規実行は認めない。 |

現行の確認先は[判断の受付](../../../40_Develop/coordinator/src/api.ts)と[分割保存の判断](../../../40_Develop/execution-model/src/decision/crud.ts)。以下はD-63当時の経緯：A-2として回答・適用・閉鎖の公開入力から世代と改訂を外し、提案の作成では維持した。この時点では実行再開の公開入力を変更せず、認可・保存排他・内部の状態照合も維持した。

## 公開APIの例示項目（D-58）

本番の利用側数は、パッケージ外の製品ソース・配布用起動入口で、該当する公開名を直接使うファイル数。公開入口での再export、能力一覧への列挙、試験・手動スクリプトは含めない。本体内部や試験の利用は補足欄に記す。

| パッケージ | 公開名 | 本番利用側数 | 設計での宣言・処置案 |
|---|---|---:|---|
| Document Model | `applyProjectOperationCandidateDecision` | 0 | [公開面の棚卸し](domain-model-three-package-plan.md)で採用済みの純粋な判断として維持。正本Writerには未接続。 |
| Document Model | `projectProjectOperationSources` | 0 | 同じ棚卸しで、欠測や非開示を保持する投影として明示維持。 |
| Document Model | `fixQualityCandidate` | 0 | 同じ棚卸しで、品質候補の固定として明示維持。再レビューからパッケージ内で利用。 |
| Document Model | `integrateQualityGate` | 0 | 同じ棚卸しで、固定改訂と検証結果を統合する純粋操作として明示維持。 |
| Document Model | `reenterQualityReview` | 0 | 同じ棚卸しで、是正後の再入場を表す純粋操作として明示維持。 |
| Execution Intelligence | `getExecution` | 0 | [設計の9公開操作](../../../06_Architecture/Details/execution-intelligence/01_Architecture.md)の単件取得。維持。 |
| Execution Intelligence | `getGroup` | 0 | 同設計の単件取得。維持。 |
| Execution Intelligence | `listGroups` | 0 | 同設計の一覧取得。維持。 |
| Execution Intelligence | `summarizeExecutions` | 0 | 同設計の集約取得。維持。 |
| Execution Model | `queryQueue` | 0 | [実行モデル設計](../../../06_Architecture/Details/execution-model/01_Architecture.md)で、本番利用側がなくても認可付き通常照会として明示維持。 |
| Execution Model | `transferHistory` | 0 | 手動検証スクリプトと試験が利用。名前付き公開契約の記載は確認できず、公開から外す候補。手動検証の置換の要否も併せて判断する。 |
| Version Control | `readRepositoryStorageIdentity` | 0 | [公開API表と保存先の用途](../../../06_Architecture/Details/version-control/01_Architecture.md)に明記。Git HEADに依存せず配置のIdentityを返す用途を維持。 |
| Coordinator | `acceptResult` | 0 | [正式な品質受入のライブラリ操作](../../../06_Architecture/Details/coordinator/01_Architecture.md)。ServerとCoordinatorの試験で利用。CLI／MCP未接続とは区別し維持。 |
| Visual Preview | `startVisualPreview` | 0 | [公開契約](../../../06_Architecture/Details/visual-preview/01_Architecture.md)。同パッケージの配布CLI・試験から利用。維持。 |
| Visual Preview | `verifyBrowserZoom` | 0 | 同じ公開契約。同パッケージの配布CLIが利用。維持。 |
| Visual Preview | `verifyLocalWebApplicationVisual` | 0 | 同じ公開契約。Workbenchのブラウザー試験が利用。維持。 |
| Visual Preview | `observeLocalListener` | 0 | 同じ公開契約。Workbenchのブラウザー試験が利用。維持。 |
| Visual Preview | `closeOwnedBrowserProcessTree` | 0 | 同じ公開契約。共有ブラウザー試験が利用。維持。 |
| Access Management | `HostInitializationStateResult` | 0 | 初期化観測の戻り型。機能は維持し、型名自体の公開が必要か別途判断する。 |
| Access Management | `ManagementRequest` | 0 | 管理認可の入力型。機能は維持し、型名自体の公開が必要か別途判断する。 |
| Access Management | `ManagementReadKind` | 0 | D-58でパッケージ入口から公開名を外した。管理処理が内部で使う型定義と公開操作の入力契約は維持する。 |
| CRDD Server | `ProjectPlanObservation` | 0 | D-58でパッケージ入口から公開名を外した。文脈取得の内部結果型と処理は維持する。 |
| AI Adapter | `ModelSelectionResult` | 0 | [モデル選定の公開結果](../../../06_Architecture/Details/ai-adapter/01_Architecture.md)で宣言。維持。 |
| Executor | `CancelArguments` | 0 | [公開Executorの取消引数](../../../06_Architecture/Details/executor/01_Architecture.md)で宣言。維持。 |
| Version Control | `FixedRevisionIdentity` | 0 | [改訂・技術Identityの公開型](../../../06_Architecture/Details/version-control/01_Architecture.md)として宣言。維持。 |

一次検索時点では、13パッケージの346型のうち175型で、他パッケージの製品ソースによる直接の型名参照を確認できなかった。型推論・シグネチャ・設計上の公開保証はこの件数に表れない。切替後の再集計とD-58で確定した処置は後述する。

## R-3：分割保存への切替後の公開型再集計

基準は `37fbb9217` ＋2026-12-06の作業差分（D-58で下記2型の公開を外す前）。15パッケージのうち、package.jsonの `exports` を持つ13パッケージの16入口を対象にした。パッケージ外からの名前参照は製品の `src/`・`bin/` と `template/tools/` の403ファイルで、TypeScriptが解決する定義を照合した。試験・手動検証・再公開だけは利用数に含めない。型として使える公開名を入口ごとに数え、同名でも別定義は区別する。

| パッケージ | 公開入口 | 公開型 | 外部から名前で参照 | 名前参照なし・別の公開型や入出力との接続を確認 | 上記の接続を機械走査で未確認 |
|---|---:|---:|---:|---:|---:|
| access-management | 1 | 13 | 10 | 2 | 1 |
| ai-adapter | 1 | 11 | 6 | 5 | 0 |
| checker | 0 | 0 | 0 | 0 | 0 |
| configuration-model | 1 | 15 | 8 | 7 | 0 |
| coordinator | 2 | 19 | 7 | 9 | 3 |
| crdd-server | 2 | 19 | 18 | 0 | 1 |
| docker-isolation | 1 | 18 | 13 | 5 | 0 |
| document-model | 2 | 125 | 43 | 81 | 1 |
| execution-intelligence | 1 | 13 | 2 | 11 | 0 |
| execution-model | 1 | 28 | 27 | 0 | 1 |
| executor | 1 | 31 | 21 | 5 | 5 |
| lock | 1 | 4 | 3 | 1 | 0 |
| version-control | 1 | 30 | 8 | 22 | 0 |
| visual-preview | 1 | 10 | 0 | 10 | 0 |
| workbench-ui | 0 | 0 | 0 | 0 | 0 |
| 合計 | 16 | 336 | 166 | 158 | 12 |

公開688シンボルの入出力・型引数・構成型の有限走査と、明示シグネチャ・派生型を照合した。調査上限に達したシンボルがあるので、機械走査での未検出は未使用・削除可否の証拠ではない。残る12型は以下のとおり個別に定義、直接利用、公開契約を確認した。

| パッケージ | 対象 | 現在の分類・処置 |
|---|---|---|
| Access Management | `ManagementReadKind` | 管理表示を分ける内部処理が利用。外部の名前参照や設計の公開宣言は確認できない。D-58で定義を残し公開名だけを外した。 |
| Coordinator | `AuthenticationResult`、`DockerRepairResult`、`RecoveryResult` | 正式な認証・修復・回復の結果を公開処理から導出する型。廃止した単一保存の型ではないため維持。 |
| CRDD Server | `ProjectPlanObservation` | 現行の文脈取得側のリリース計画観測に使用。Workbench等からの名前参照は確認できない。D-58で観測と型定義を維持し、公開名だけを外した。 |
| Document Model | `RepositoryQualityProjection` | 公開の品質読取り結果の `result` に入る。名前の直接参照がなくても公開結果の構造を担うため維持。 |
| Execution Model | `WorkObjectiveContinuation` | 現行の `readAuthorizedWorkObjectiveContinuation` の結果。旧計画の型ではなく、分割保存で継続先を表すため維持。 |
| Executor | `CancelArguments`、`ProcessStartedNotice`、`ResourceCleanupCallbacks`、`StartInput`、`WorkspaceSubmoduleMount` | 公開の取消・開始、コールバック・実行要求の構成型。実行と回収の境界のため維持。 |

外部から名前で参照されない170型の、今回の処置を次のとおりとする。型の構造が公開契約に含まれることと、外部がその型名を直接使うことは区別する。

| 処置 | 件数 | 根拠と対象 |
|---|---:|---|
| 残す | 168 | 公開される入出力・別の公開型に接続する158型と、個別照合で現行の公開結果や実行境界に必要と確認した10型。今回の旧方式撤去では公開名も維持する。 |
| 公開名のみ外す | 2 | D-58の人間判断に従って `ManagementReadKind`、`ProjectPlanObservation` をパッケージ入口から外した。内部で使う型定義は残す。 |
| 型定義ごと削除 | 0 | この170型の中に、現行の利用も契約もない旧スナップショット専用の型は確認されなかった。 |

公開名だけを2件外したため、この集計との差分は公開型336→334、外部から名前参照されない公開型170→168。公開操作の挙動は変わらない。
