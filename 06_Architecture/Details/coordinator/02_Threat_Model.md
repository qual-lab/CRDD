# Coordinator実行の脅威モデル

状態: Candidate（現行の分割保存・試行・回復を対象とする。実境界の確認は別に判定する）
担当責任者: Qual-Lab
最終更新日: 2026-12-15

## 1. 目的と境界

設計は[実行・追跡・正式配布の三分離](01_Architecture.md#9-通常実行追跡正式配布の分離)に従う。通常Taskの実行時に確認するのは、現在の認可、対象と使用資材の同一性、外部送信の制約である。任意の正式配布で使う署名は、通常Taskの実行許可を与えない。

本書は、Local Personal ProfileのCoordinator Runtimeが一般Taskを外部AIへ委譲するときに保護する対象、信頼境界、主要脅威、制御および残存Riskを定義する。上位のAuthority原則は[Agent Organization](../../../04_Agent_Organization.md)、実行構造は[Coordinator Runtimeの実行アーキテクチャ](01_Architecture.md)、Dockerの技術境界は[Docker Isolation](../docker-isolation/01_Architecture.md)が所有する。旧Platform Accessは退役済みであり、本書の信頼境界に含めない。

現行RuntimeはOperationごとに必要条件を検証する。永続的な有効化状態、事前準備状態、導入用Supervisor、AppContainer bootstrapまたは互換入口を持たない。過去の探索で作成したこれらの候補は、初回公開の利用契約へ不要と判明したため実装・CLI・配布物から削除する。

## 2. 保護対象

- Canonical Repositoryの内容、Git Identityおよび未関連変更
- 選択ユーザーと専用Provider Home sessionのIdentity
- Provider Credential、Release秘密鍵、Tokenおよびその他の秘密値
- Task Packet、読取り投影、選択した作業領域および構造化結果
- 外部送信、提供元の起動、試行の取消・継続、Docker回復の権限
- Container、network、Docker Mount、Process、Home wx Lock、一時領域およびRecovery record
- 任意正式配布の署名manifestおよび配布TreeのIdentity
- 人間の入力、取消、Risk受容、統合およびReleaseの決定権限
- Objectiveの調停、Taskが所有する試行、作業領域の待ち行列と実行枠、判断の対象・根拠・回答先

## 3. 信頼境界

```text
Human / Local OS User
        ↓ authenticated decision
Coordinator Host Runtime
  ├ Selected checkout / required artifact identity inspection
  ├ Repository / Authority controller
  ├ Provider Home / Workspace / Recovery controller
  └ Executor / Docker Isolation
        ↓ bounded capability
Docker / Provider CLI
        ↓ untrusted structured output
Trial result verification / Independent review
        ↓ verified result only
Human
```

Provider出力、Repository内文書、Docker出力および外部入力は、読取り可能であることだけから指示またはAuthorityへ昇格しない。Local UserとOS管理境界はTCBであり、同一Userによる意図的なCredential窃取やKernel侵害への完全耐性は主張しない。

## 4. 主要脅威と制御

| 脅威 | 失敗影響 | 主な制御 | 終了時の確認 |
|---|---|---|---|
| 選択入口・必要Artifactの不一致 | 別実行物、構成取り違え | 選択Checkout／Packageの固定入口、必要Native・CLI・Image・設定のIdentity／Hashと用途限定条件。CRDD署名や巨大な実行閉包を必須にしない | 不一致・観測不能は対象Effect前に拒否 |
| Hash・Commitを真正性やAuthorityと誤認 | 未承認送信、偽Publisher表示 | 同一性、Publisher真正性、現在の用途別実行許可を独立評価。任意配布署名から通常実行Capabilityを発行しない | 署名・HashだけでTaskを許可しない |
| 操作開始前に置かれたDocker実行物を正規品と誤認 | Host上で意図しない実行物を起動する | [固定配置と操作内同一性の確認](../docker-isolation/01_Architecture.md)は発行元認証ではない。配置元とインストール先の保護はホスト管理者が担う | 操作中の差替え・観測不能では以後のDocker要求を発行しない |
| SecretのPrompt・log・環境流出 | Account侵害、外部漏えい | Secret値をTask Packetへ含めない、専用Provider Home、最小環境、出力抑制 | `credentialReported=false`、既知Secret検査 |
| 作業領域外への逸脱 | 別リポジトリの破壊、情報漏えい | 検証済みの作業ツリー、固定マウント、パス・リンク・実体の照合 | 対象外への読書きは行わず、無関係な変更を保持する。Directでも許可された作業領域内の編集はできる |
| RoleとAuthorityの混同 | 未承認Effect | 現在Task・Operation、完全選定・役割・試行、Packetの照合と送信直前のServer認可の再確認。観測Homeを新しい許可tokenへ昇格しない | 不一致のEffect前拒否、元の取消・回復参照の保持 |
| Provider同士の直接実行 | Scope・Credential・Cost拡張 | Coordinatorだけが各Provider Processを起動し、出力を次のAuthorityへ直接流用しない | 全子Process不存在 |
| 外部送信の過剰化 | 許可外情報送信 | AI選択で明示したProvider・モデル、Task Packetに明示する情報の最小化、作業領域全体の情報分類の確認、認識済みの秘密の拒否、Dockerの通信先制限 | 送信先・範囲・認可が不明または不一致なら送信しない |
| 作業領域の取り違え・無断反映 | 誤変更、別作業領域の破壊 | 対象リポジトリ・作業領域・元の試行と実体を起動まで照合する。レビューは同じ作業領域を読取り専用で使う | 対象が違えば起動しない。Taskはコミットやマージを発行せず、明示Git操作とは分離する |
| Reviewer自由文の命令化 | Scope拡張、Prompt injection | 閉集合Findingだけ抽出し、同じExecutorへの限定是正Capabilityへ変換 | 元Scope・最大round維持 |
| timeout／取消後の残存 | 後続Effect、資源漏れ | 新Effect停止、Process tree／Container／network／Mount／readerを逆順回収 | cleanupの直接観測 |
| owner loss／観測不能 | orphan、未知Effect | Effect前Recovery record、exact Recovery ID、新ProcessでのIdentity再結合 | read-back後だけ完了化 |
| stale／別Operation Recoveryの誤処置 | 他Task破壊 | Repository・User・package・Operation Identityを結合し、曖昧時は上書きしない | `manualRecoveryRequired`を維持 |
| Docker Desktop破損復旧の過剰処置 | Host状態破壊 | 通常Taskから分離、固定Process／Directory／mutex、最終手段のrenameは事前状態と回復契約を要求 | Engine再観測と残存記録確認 |
| Docker再起動後にcreate応答喪失を未作成と誤認 | 既存資源の見逃し、二重Effect、永久停止 | 現在の回復記録と同じexact Identity、必要なProcess世代切替の実観測、exact名・所有labelの不存在を相関する。旧署名履歴を現在の許可へ流用せず、旧形式はフロントAIの移行確認またはEffect 0で停止 | 空一覧だけ、任意の再起動、署名／Hashだけでは収束させない。過去unknownは保持 |
| Console入力競合・文字化け | 誤承認、停止不能 | runtime-owned reader、入力種別の明示、一回入力、UTF-8機械結果と人間表示の分離 | reader／pipe／child終了 |
| Cost目的の不適格model選択 | 品質低下、利用枠浪費 | 適格性を先に判定し、難易度・Risk・判断影響・Costから説明可能に選択 | Provider Effect前の選定記録 |

### 4.1 分割保存・調停・判断の脅威

保存の判定は[実行モデルの分割保存契約](../execution-model/03_Repository_Storage.md#分割保存)に従う。以下は利用者・技術境界から観測する失敗を示す。

| 脅威 | 失敗影響 | 主な制御 | 終了時の確認 |
|---|---|---|---|
| 別試行や古い起動の結果・取消が混入する | 状態破損、誤取消、二重実行 | 個別照会と取消ではTaskと試行を指定する。最新照会では同じTaskの確定記録から最後に保存された試行を選ぶ。引渡しと終端確定は元の作業領域・起動世代・実行枠も照合する | 別の試行を変更せず、古い待ち行列の行や結果だけで次の実行を始めない |
| 同じ作業領域で二つの試行が動く、または無関係なTaskが割り込む | 作業ツリーの並行変更、依存順の破壊 | 作業領域単位の実行枠とObjectiveの論理所有を分ける。待ち行列からの取出しでは現在の所有者と元の試行を照合する | 同じ枠では一件だけが起動する。Objectiveの論理所有中は、判断待ちでも無関係な試行を起動せず、経過時間だけで元の枠を奪わない |
| 通信の識別子・応答や提供元の出力を権限と誤認する | 未承認の開始、継続、開示 | 認証された主体と現在認可を入口で確認し、認可、対象の照合、必要な回収、公開可否を区別する | 認可されない起動・本文・回復参照を返さず、既発行の資源の回収は失効を理由に省略しない |
| 古い判断、判断を求めた本人以外の回答・適用、回答の再送が別の処置に使われる | 別試行の再開、誤受入、二重適用 | 回答・適用・閉鎖はリポジトリの書込み権限者に開く（判断を求めた本人に限らない。D-R7）。受付時に回答先を固定し、回答と適用を分ける。適用時は元の対象・根拠・保存された内容と、適用者の現在の書込み認可を確認し、再開する試行の開始者を適用者へ置き換える | 回答済み・未適用で同じ回答なら元の記録を返す。適用中の未確認や適用・閉鎖後の競合と区別し、回答や閉鎖だけでは試行を起動しない。再開後の起動判定は置き換えた開始者（適用者）で行う |
| 複数の保存処置の途中で止まる、または応答が失われる | 判断喪失、試行・待ち行列の不整合 | 元の適用印、試行、同じ待ち行列の行を再照合する。観測不能を未発行とみなさず、必要な回復参照を保全する | 新しい試行や別の適用を作らない。操作履歴の欠落を再実行の根拠にしない |
| 判断理由の漏えい・命令化 | 秘密や意図しない処置が外部へ出る | 判断入力を検査し、回答の理由を選択肢・対象・認可から分ける。理由は認可された判断本文で扱い、作業指示や権限の根拠にしない | 回答の理由を提供元・作業指示・診断へ渡さず、理由によって新しい処置を発行しない |
| 個別Taskの完了をObjectiveの成果受入に読み替える | 誤達成、ロードマップやGitの誤更新 | 成果受入は終了した同じ調停と根拠を対象に、認可された人間の判断を明示適用する | Task完了は成果受入・Gitマージ・ロードマップ更新を行わない |
| 取消・親の喪失・観測不能の後に資源や実行枠が残る | 二重実行、回収対象の取り違え | 試行の終端・実資源の回収・実行枠の解放を個別に確認する。観測不能では元の回復参照を使う | 別の試行に付け替えず、資源や枠を確認できなければ保全する。未対応の実行環境に暗黙で切り替えない |

同じOS利用者によるファイルの意図的な改変や巻戻しまで防ぐとはしない。AIへ実行管理領域の書換えを許さず、分割保存への切替は[運用手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)で扱う。

## 5. 配布と通常実行の区別

通常実行では、選択した起動入口、必要資材の同一性、現在の認可、隔離を独立に確認する。同一性の確認は、資材の発行元を認証したことや、新しい実行権限を与えたことを意味しない。Docker実行物のインストール元・配置の保護はホスト管理者が担う。過去の署名・依存閉包による方式は[退役案内](../artifact-signing/01_Architecture.md)から追跡し、通常実行の検査項目にはしない。

## 6. Provider Homeと外部送信

Provider HomeはOSから選択ユーザーを結合し、Repository-local `.crdd`とは分離した専用sessionとして観測する。親Process環境の全継承を行わず、必要なOS値とRuntime所有値だけを渡す。他ProviderのCredential、Proxyまたは任意PATHを混入させない。

人間の決定権限者は依頼前に、目的と操作に照らして作業領域全体の情報分類、契約条件、提供元（Provider）の保持・削除条件を確認し、送信の可否を判断する。

作業指示（Task Packet）には目的、受入条件、役割、追加通信先など、依頼に必要な最小限の情報を明示する。実行役に示す変更可能なパス（`allowedPaths`）と読取り対象（`readPaths`）は作業指示であり、ファイルへのアクセスを制限しない。AIは選択した作業ツリーを読める。管理領域（`.git`・`.crdd`）を遮蔽し、確認役には入れ子のリポジトリ（確認済みのサブモジュールを除く）と既知の機密パス、認識済みの秘密を含むファイルも見せない。ルートの `.crdd-tmp` は覆わず、内容も検査しない。

Dockerの通信先はProviderの固定先と、各段のTask Packet発行時に `network-policy.json` から読んだ追加先に限る。ファイルがない場合の既定値と明示した一覧の扱いは[構成モデルの追加通信先の設定](../configuration-model/01_Architecture.md#network-policy)に従う。不正または読取り不能なら起動しない。リポジトリへの書込み権限を持つ人の変更は、プルなどで取り込むと設定に反映される。Serverホスト上でこのファイルに書き込める人も直接変更できる。試行中に変更すると、同じ試行でも後続の段には変更後の追加通信先が適用される。

未知の秘密がないことやProviderでの保持・削除の実施は自動で保証しない。許可はAPIキー課金への切替、追加購入、任意の外部ツール、リポジトリ外の読取りを含まない。

## 7. 取消・回復・Fail Closed

Providerの終了、Promiseの完了または取消要求の受理はcleanup完了を意味しない。成功結果は、Process・Container・networkの終了／不存在、Home実排他の解放、対象の一時領域・LockとRecovery義務が各Ownerで確認できた場合だけ返す。合成Mount完了証明や許可tokenの失効を物理終了の代用にしない。

確認できない場合は、既知のRecovery ID、`manualRecoveryRequired`、`processRestartRequired`および`effectStateUnknown`を正確に返す。未知状態を推測して消去せず、再起動だけで義務を解消したとみなさない。復旧後も元Taskを自動再実行しない。

## 8. 実行前の確認

永続的な有効化状態を実行可否の根拠にせず、対象の処理ごとに必要な実行環境と認可を確認する。条件が確認できなければその操作を発行せず、既に確保した資源は第7節の回復条件で扱う。

## 9. 残存Riskと主張しないこと

- TCB内の同一Local User、OS管理者、Kernelまたは署名鍵管理者の悪意を完全には防がない。
- Providerの利用規約、保存、二次利用、Account Tenant IdentityをRuntimeだけで完全検証できない。
- 限定EgressはProvider destinationの許可を補強するが、Provider側の内部処理を証明しない。
- Independent ReviewはFinding検出能力を高めるが、欠陥不存在やHuman Authorityを証明しない。
- Docker DesktopのWindows固有破損をRuntimeが常に自動復旧できるとは主張しない。
- Local Personal ProfileはRemote、Multi-project、Organization Runtimeまたは任意外部Tool Authorityを提供しない。

これらは成功表示から隠さず、現在のOperationに影響する場合は停止し、人間の判断へ戻す。

## 10. 検証義務

- 固定の起動入口や必要資材の同一性が不一致または観測不能なら、提供元の起動前に停止することを確認する。
- Task、Review、Remediationの正常・準正常・異常を公開入口から確認する。
- 資格・Host内部パス・提供元の生出力を開示しないことを観測する。許可された作業領域の編集と、対象外への変更やTaskからのコミット・マージ・Pushが行われないことを区別する。
- timeout、cancel、Provider失敗、owner loss、cleanup不明、Recovery競合を注入し、終了後資源を確認する。
- Serverの認可が送信直前に失効・確認不能なら送信せず、同じProvider内でも選択外のモデルへ自動で切り替えないことを検証する。
- [Taskのアーキテクチャ](03_Task_Architecture.md)と[詳細設計の実装・検証への接続](04_Task_Detailed_Design.md#12-実装検証への接続)から、状態、資源、排他、権限、副作用、障害時の契約を確認する。[品質定義](../../../07_Quality/Definitions/QA-000003/quality_definition.md)と実試験で、取消や起動元の喪失、結果不明、並行競合、未解決の回復を完了扱いしないことを確認する。

機械試験は独立したArchitecture／Security Review、文書監査、不足／影響監査および準拠監査を代替しない。
