# Coordinator Runtimeの実行アーキテクチャ

<a id="coordinator-git-lifecycle"></a>

## CoordinatorのGit観測と実行・回復の境界

Coordinatorは実行と回復に必要な事実を選ぶ。Workspaceの寿命もGitの技術操作も所有しない。Version Control・構成モデル・文書モデルへは依存せず、利用側（Server）がVersion Controlと構成モデルから組み立てたリポジトリ環境（`RepositoryEnvironment`）を受け取り、その観測・読取り操作だけを使う（[リポジトリ環境](#repository-environment)）。Git操作の成立条件は[VCの共通ライフサイクル](../version-control/01_Architecture.md#vc-usage-lifecycle)、引渡しは[Workspace詳細](05_Workspace.md)、Reviewerの対象は[Taskの読取り境界](03_Task_Architecture.md#実行時の変更観測とreviewer読取り)を参照する。

```text
Task／Objective
  同じ作業領域の実行枠 → 元のTask・試行・待機行列を照合
    ├─ Direct   → 確定済みRoot
    └─ Isolated → 環境の作業領域判定で登録・専用Branch・実体の確認
  → Executor → 選択済みTreeを読み取り専用でReviewerへ
  → 元の実行結果をEMへ接続

技術回復
  元の回復参照・保存先・管理主体を照合
    → 既存の排他 → Executor／Docker隔離で技術処置
    → 回収と元の試行の終端を別々に確定
```

- Worktreeが不一致・ロック中ならProviderへの委譲前に拒否する。未コミット変更だけで拒否せず、Reviewer準備でGit一覧・候補Commit・Refを作らない。
- 実行先を確定する観測と、Task開始後に同じ配置やHEADを再確認する処理は区別する。後者は、同じ時点の観測だけを再利用候補とする。
- 借用先の配置は前後で照合する。Directは同一Rootの2観測、Isolatedは所属Rootと実行先の各2観測で、共有Git管理領域の一致も確認する。実行先は指定されたフォルダとして扱い、操作への結合を含めてHEADが指すCommit／Treeの実在は確認しない。期待HEADが指定された場合だけHEADを照合する。Commitが必要なIsolatedの作成と通常コミットのマージは、Version Controlがその時点で確認する。保護領域の準備は確定したTreeと `.git` の実体・リンク、および保護先の実体を確認し、Git配置を再読取りしない。Provider委譲直前は別時点として確認する。
- 技術回復は、受付で確認した保存先、元の回復IDと保存版、Hostの起動世代、必要な排他に結び付ける。Hostの不存在を前提とする確定では、直前に同じ保存先と親の実体を照合し、対象のHostが明示的に不存在であることを確かめる。存在または観測不能では確定しない。AI履歴の保存や保持設定は回復の前提にしない。修復退避物の明示保持は[別の処置](#repair-directory-disposition)とする。

## 共通実行調停の現在Owner

Executor（試行の実行）の本番は一つの制御状態を持ち、開始・取消の具体処理を直接呼ぶ。試験専用の実行系は製品に構築せず、試験内で同じ処理と個別の状態を接続する。試験で発行された制御参照は本番の取消対象にならない。

Graph実行と単発試行の契約は各操作の実際の結果で確認する。単発試行は上位の後続Taskや採否を決めない。固定選定と取消は実行経路で確認し、製品から参照されない契約説明の関数や専用改訂番号は持たない。Node実行版、Path字句、秘密検査、外部送信判断、状態投影、回収未確認時のProcess停止も、説明値ではなく各処理や入口で確認する。Doctorが利用者に返す診断は別の契約として維持する。

分割保存の調停では、`lifecycle/workspace.ts` が開始済みのTask・Attemptに限り個別の取消通知先をServerへ渡す。調停終了・認可失効による親の停止と、利用者による個別通知を分ける。個別通知は元の実行先にだけ届き、回収と終端保存の認可を消さない。後続を選ぶ根拠は元の正常終端と回収の確定であり、取消通知自体ではない。

調停全体の取消でも後続の受付・起動を止め、開始済みの試行には取消を通知する。取消そのものは元の実行先と認可の照合を失効させない。元の資源と実行枠が同じと確認できれば回収・終端保存まで進め、確認できなければ結果を未確定のまま返す。

引渡し後、Host処置の開始前に本人確認が失敗した場合は、HostやDockerを発行しない。元の保存先・実行先・実行枠を確認できれば、同じ試行に失敗（取消済みなら取消）を保存して枠を解放する。対象または終端保存を確認できないときは元の実行枠を保全し、回復参照は公開の認可がある場合に限る。

Host未発行・Host回収済み・Docker終端確定済みのいずれも、試行の終端保存が短期ロックの混雑だけで止まった場合は、同じ結果の保存だけを待ち直す。短期ロックを保持して待たず、Git・Host・Dockerの処置は再発行しない。待ち直しは直後、25・100・250・500ミリ秒。待機の終了通知を持つServer所有の実行では、その後も1秒ごとに待ち直す。利用者の取消・認可失効は待ち直しを打ち切らない。Server終了時、または待機を管理する所有者が通知を渡さず所定回数で終了するときは、元の実行枠と回復参照を保全する。

CLIの回復照会は保存記録の観測を表示し、Hostの絶対Pathを照会結果や処置入力にしない。Taskの取消と回復参照の応答はサーバーが同じ試行に結び付ける。

回収不明時の新規実行停止は `lifecycle/host.ts` の一つのProcess内状態で記録する。停止への遷移と読取りは同期で、同じProcess内に解除経路を設けず、別Processへ保存・搬送しない。

分割保存の試行とDoctorは、`lifecycle/host.ts` で元の作成失敗から清掃状態と回復参照を確認する。観測できない例外を回収済みにせず、回復参照はその保存先の現在性を確認できる場合に限り公開する。Doctorの初期化に失敗した場合は、元の例外を内部の原因として保持し、固定理由と公開が許された回復参照だけを返す。

JSON文字列の構文と重複キー、入力値の独立捕捉、相対Path・取消入力の受付、認識済み機密の検査は `lifecycle/validation.ts` にまとまる。保存用の符号化、認可、Git／Filesystem観測は扱わない。Workbenchの診断用読込みは従来どおり明示承認と対話端末の確認後に限る。

単発Taskの要求・下位結果・実行対象の共有型は `lifecycle/types.ts`、単発の入力検査は `lifecycle/validation.ts` が所有する。モデル選択値の同期検査だけをConfiguration Modelへ委譲し、設定読取り・保存・認可は行わない。単発受付とCLIは同じ検査を使い、開始・取消・保存の調停は受付側に残す。

Executor／Reviewerへ渡す前のTask入力と、実行後に報告できる診断項目の切り分けは `lifecycle/validation.ts` が行う。完了通知と診断に対して、通常オブジェクトと自身のデータプロパティを確認する同じ実装を使う。本文を含むReviewer読取り結果からは、報告用の項目だけを返す。Task試行は `lifecycle/workspace.ts`、Doctorは `observeExecutionCompletion` で取消を一度だけ搬送し、いずれも取消応答と元の完了を区別する。未観測・未回収の区分は利用側が元の結果と回復参照のまま扱う。

Objectiveの調停と単発Taskは、`lifecycle/workspace.ts`の同じ分割試行に接続する。調停は後続Taskの選択を担い、個々の試行は保存済みのTask・試行・作業領域とその時点の認可を使用する。試行の実行・取消・レビューはこの経路だけが担う。

共通の試行処理は、受付から結果確定までを一つの入口で行う。受付前の不正と、実行に使うコピーの操作ID・取消Signal・開始通知の不正は別々に拒否する。下位の完了観測を元の試行相関と結び付け、途中形式を経由せず最終結果を一度だけ構成する。

Taskの終結では下位から受け取った回復参照を一度捕捉し、清掃できるかどうかの照合には補完前の参照を使う。利用側への表示に回復参照を追加しても、清掃の根拠にはしない。同じ処理内で固定した結果を受け取る側で、捕捉や単数・複数参照の組立てを繰り返さない。清掃前の照合と清掃後の観測、未確定の保持は引き続き区別する。

TaskのProviderの開始処理は、任意の追加コマンド制限を受け取らない。元の計画・改訂・実行許可の検査と、作成要求前に同じ回復参照へ同期で記録する通知は残す。記録不明から起動を許可しない。Executorの試験専用制限や保存済み理由コードの読取りは変更しない。

Providerの開始・回復記録・清掃には同じ準備計画を使い、計画内のExecutorを開始する。別名の技術計画や開始手順を包む状態オブジェクトは持たない。記録操作は計画と管理参照の両方が一致した場合だけ元の保存処理へ渡す。

Provider開始・通知・完了の各箇所から、既存の回復・保存処理を直接呼ぶ。操作を束ねた中継は置かず、同じ試行内で固定した元計画・管理参照・回復参照だけを使う。作成要求・未発行・Provider送信・資源IDの必須記録は省略せず、同期成功以外は後続処理を止める。任意の計測は送信記録の成功後に一度だけ試し、診断出力の失敗と終端の記録確認は別扱いとする。

Provider開始前の拒否結果は共通の構築処理で一度だけ作る。入力・準備の拒否と、改訂・回復引渡し・開始処理の拒否を区別し、既知の清掃状態と元回復参照を保持する。開始済みの実行は拒否結果へ作り替えず、同じ完了を待つ。

通常のProvider試行では、回復記録の開始と終了準備の各操作が、自分の例外を固定停止結果へ変換する。例外変換だけの中継入口は置かない。開始に失敗した場合は固定理由と照会可能な元の回復参照を結果で返し、別の段階通知は送らない。終了保存の照合は維持し、明示回復の再入場は別操作とする。

明示回復の資源処理は、Executorの固定された観測・回収APIを直接使う。発見した資源の実IDは削除前に保存し、同じ回復Ownerのもとで書込み結果と読戻した現在版の一致を確認する。読取り成功だけでは削除せず、元と異なる版や失効を観測した場合は元の回復参照を保持する。実行取消と下位処理の完了確認を区別し、有限の下位代役は試験内に限る。

作業領域の先頭の評価は、分割試行の入口（`lifecycle/workspace.ts`）から実行モデルへ接続する。明示回復は `lifecycle/environment.ts` が振り分け、現行の記録、所有者と資源の観測を照合してから処置する。入力の書式だけでは回収を許可しない。

Task Packetは `lifecycle/selection.ts` の発行・消費・失効が同じ制御参照と使用参照を管理する。Task定義とRepository改訂を固定し、各段の発行時に追加通信先を `network-policy.json` から読む。消費時に同じ依頼と改訂を照合する。試験でも製品と同じ3操作を使用する。

Taskは制御と使用の両参照で同じ未使用の実行指示を引き、参照の役割と元の管理参照を照合する。使用参照だけでは取消できない。両Providerの照合・消費・乱数取得は既存の固定操作を用いる。

準備入力はTask専用の項目を一回だけ捕捉する。動的な入力や余分な項目を拒否し、元の操作・Mount・実行指示の参照を作り直さない。捕捉は実行許可ではなく、元Ownerの照合と実行指示の消費は従来の順序で行う。DoctorのProbeは別の準備入口を使う。

共通の開始入口が捕捉した同じ管理参照を、計画準備・開始・実行記録へ渡す。準備後に元入力を読み直さない。無効な入力は準備を呼ばずに停止し、既存の準備拒否の理由・選定項目を維持する。

Taskは実行指示の参照が欠けていればHost照合前に拒否し、Probeへ切り替えない。DoctorのProbeは専用入口から実行指示なしで準備へ進む。

正常なTaskの技術計画はExecutorの準備に一任する。Coordinatorは拒否時だけ、既存のAI Adapter計画規則を使って作業分割などの理由を取り出す。Reviewerの作業領域が空であることと、元の実行指示に対応することをExecutorへの委譲前に確認する。Reviewerが読む本文は、元Workspaceの許可範囲から取得した実行指示だけで渡す。拒否時の診断から再実行や資源作成は行わない。

Taskの選定理由は、実行段階で受付済みの固定選定から一度組み立て、開始前の表示と完了結果で共用する。準備・開始処理はこの表示を組み立てず、選んだModel・推論強度も表示用の別項目として持ち回らない。

Taskの失敗終結では、回復側の同じ処理が元の管理参照で試行の保持終了を依頼し、未清掃Hostの世代Lockの解放を試みる。保持終了の確認と資源の回収完了は区別し、回復参照は前者で消さない。終了依頼の例外でもLockの解放は試みる。Taskの公開結果は呼出し側が決める。

分割試行のAI履歴は、試行を一つのGroup、AIの各段（編集・レビュー・是正の各周）を一つの実行として記録する。作業領域の試行処理が `lifecycle/environment.ts` の `prepareWorkAttemptAiHistory` を呼び、同じリポジトリとTask・試行を結び付ける。各段は役割・Provider・Model・推論量・実測の経過時間・結果の分類を持つ。トークン・費用・Provider所要時間は、段の終端でExecutorの結果が搬送したProvider報告の使用量から読めた項目だけを観測値とし、それ以外は未観測とする。Objectiveの調停をGroupとして保存しない。履歴保存の失敗によって試行結果は変更しない（診断だけ）。

試行のGroupは、試行がどの経路で終端しても同じ分類で一度だけ閉じる（`closeWorkAttemptAiHistory`）。経路と分類は、実行中の試行の終了（試行の結果）、一時停止中の取消（`cancelled`）、継続判断による終了（レビューの上限なら `failed`、それ以外は `cancelled`）、起動前の失効・失敗（`failed`）、別プロセスとServerの再起動後の回復での確定（中断は `blocked`）とする。開いているGroupだけを閉じ、AIの段を記録していない試行には閉じる処理でGroupを作らない。一時停止からの再開は既存のGroupとその開始時刻を使い、Groupの作成に一時的に失敗した場合は次の段の前に同じ開始時刻で作り直す。記録の失敗は診断へ渡すだけで、試行の結果を変えない。この処理を入れる前に終わった試行で開いたまま残ったGroupは自動では閉じない。記録項目は[実行知の設計](../execution-intelligence/01_Architecture.md#計測と状態)を参照する。

Groupを閉じる処理は、元のリポジトリとManifestを再確認できた場合に既存の保存先だけを使う。保存先がないと確認できた場合は作成も追記も行わない。再確認できた対象で保存先自体を観測できない場合は不存在として扱わず、試行の結果を変えずに既存の保存失敗の診断へつなぐ。元のリポジトリやManifestを再確認できない場合には従来どおり保存先を操作しない。

Objectiveと単発編集は、取得済みの借用対象を分解せず、共通Attemptの`workspaceTarget`へ渡す。対象の値型は`lifecycle/types.ts`が所有し、技術操作に依存しない。実行開始前に技術側が所属Root・現在のTree・固定Commit／HEADを再照合し、下位へ渡す値を独立捕捉する。対象未指定と明示された不正対象は区別する。後者は下位の実行に接続せず、取消と同時でも対象不正を返す。型の共有により、この現況観測を省略しない。

分割保存ではObjective自身が計画を保持する。開始要求に計画を含めず、登録済みの計画と現在の実行可否を分けて確認する。

現行の単発TaskおよびObjectiveの調停は、分割保存の引渡しを所有する `lifecycle/workspace.ts` に接続する。単発TaskをダミーProjectやObjectiveに変換しない。

Objectiveの設定観測と二役割選定は`lifecycle/selection.ts`の具体操作へ直接接続する。受け取った環境で元Rootを再観測し、CM設定と同じCatalogからworkType・任意choiceを評価する。初回のState初期化時だけ呼び、既存State・再送・resumeでは読取りを追加しない。観測拒否の理由、例外の既存停止区分とEM受付の選定検査は維持し、選定callbackや転送fieldを持たない。

Task別実行要求は`lifecycle/validation.ts`で、確認済みState・元Root・Task別入力から相関IDを含む最終集合に一度だけ組み立てる。廃止Taskの除外・元の順序・先頭一致・Task固有本文と範囲・保存済み選定の同一参照を維持し、欠測や重複は委譲前に従来の理由で拒否する。Objectiveは集合を作り直さず渡す。実行側で後から読んだStateと集合の再照合、実行認可・保存順は変更しない。

Objective回復は元の観測時点でRepositoryを再照合し、回復相関と技術回復を既存Ownerへ直接委譲する。回復前後の保存状態を再確認し、同じ回復IDと拒否結果を維持する。旧Objective回復の専用診断出力は撤去した。受付はRepository参照・結合ID・改訂版・作業Directoryを引き続き照合するが、処置に使わない空のCapability値は生成も受理もしない。

Objectiveの利用者入口はWorkbench・REST・MCPである。Serverが自分のプロセスで分割保存の調停を行い、Task実行だけを既存の隔離境界へ渡す。試行の引渡し前後で認可を確認し、プロセスの喪失を完了や回収済みとは扱わない。

Hostの作成済み・回復・排他の所在は検証済みRepositoryから既存の名前付きoperations／locksを解決する。Host・回復ID、Lock名と取得順、保存する相対Pathは変更しない。終了時の子Root不存在は、親operationsの現況を読取り専用で確認できた場合だけ受理する。親領域の欠測・差替え・観測不能では不存在を肯定せず、観測から領域を作成しない。

Coordinatorは、実行モデルが受理したTask本文・受入条件、回復参照と受領集合、Reviewerの所見と分類集計、変更Pathと診断件数、許可参照に、独自の件数・容量・Path長の上限を再適用しない。形式・相関・一意性・機密・Hash・選定・Operationの検査と、是正を周回上限までに限る実行制御は維持する。HTTP・MCP・CLIの受信量、子Processの出力量、Turn・期限・費用は各境界の契約に従う。Node.jsのメモリ枯渇やOSによる終了時の結果返却は保証しない。撤去した上限と経緯は[責務再編計画](../../../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)で追跡する。

## 現行CLIの操作Owner

Coordinatorは管理CLIを持たない。診断・認証・回復・保守の引数・取消binding・用途別配送・診断整形は、`crdd-server`の管理サブコマンド（`crdd-server/src/cli/admin.ts`）が所有し、Coordinatorの正式APIを呼ぶ（判断H11）。

管理サブコマンドの通常importでは標準入力読取り・Signal登録・表示出力・操作API呼出しを開始しない。別用途を同じ入力型へ押し込まず、撤去前のCoordinator CLIと同じ引数・JSON・終了値・取消解除・一次失敗と回復参照の保持を維持する。ファイル構成の成立と実境界の検証完了は区別する。

## 分割保存の試行と回復

レビューに渡す読取り専用の投影と、是正に進む条件は、[実行時の変更観測とReviewer読取り](03_Task_Architecture.md#実行時の変更観測とreviewer読取り)と[分割試行の独立レビュー](03_Task_Architecture.md#分割試行の独立レビュー)を参照する。

| 所有者 | 現行の責務 |
|---|---|
| `lifecycle/workspace.ts` | 単発TaskとObjective配下の試行を同じ経路で引き渡す。Objectiveの調停は次のTaskを選び、単発試行は他のTaskを起動しない。 |
| 実行モデル | [分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従い、Taskの試行を実行状態の正本、作業領域ごとのQueueを待ち行列として扱う。 |
| `lifecycle/host.ts`・`lifecycle/environment.ts` | 同じ試行と元の技術記録を照合し、Host・Docker資源の回収を調停する。技術処置は各資源の所有側へ渡す。 |
| `lifecycle/query.ts` | 認可済みの回復記録を照会する。AI履歴は実行知の独立した記録から読み、回復の可否や試行の状態に使わない。 |

引渡しでは選んだ作業領域の配置と、Task・試行・実行枠を確認する。配置を確認できなければ処置を発行しない。取消の受理、実際の終了、資源の回収、結果の保存は別の事実として扱う。確認できない場合は成功を返さず、元の回復参照を保持する。回復を理由にAIを再実行しない。詳細は[試行の設計](03_Task_Architecture.md)と[回復手順](../../../19_Workflows/01_Coordinator_Runtime.md#保存された回復記録を確認する)を参照する。

旧Project・Queueの単一保存を現行の受付・照会に使わない。新規保存は[現行の初期化条件](../execution-model/03_Repository_Storage.md#分割保存)だけで判断し、旧領域は検査・更新・削除しない。旧内部処理の残存と撤去の判断は[変更の追跡](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md#残る旧方式の一括撤去)で管理する。

## 内部生成・Process停止の責務

Clock／ProcessのPort・構築Factory・Host Optionsは持たない。相関IDと内容Hashは`lifecycle/validation.ts`の既存Identity領域で直接生成し、prefix・入力順・NUL区切り・SHA-256先頭40桁と全64桁の使い分けを維持する。Clockの未使用now操作とReading型は撤去するが、保存・期限・計測が必要とする実時刻処理は変更しない。Process世代・回復参照の生成／照合・stickyな再利用禁止は、同じ`lifecycle/host.ts`の関数へ直接接続し、UUID又は停止状態を別に生成しない。試験の故障注入は具体Moduleの対象関数だけとし、本番Hookを持たない。

Objective配下の試行の技術回復は、保存済みの回復IDを使い、必要になった元の時点で現在のRepositoryを再観測し、既存の具体回復Ownerへ直接つなぐ。例外時の停止、元の待機位置と現在性の再確認は維持する。回復結果の搬送は任意のAI履歴の診断と分離する。Root公開と保存形式を変更しない。

| 対象 | 所有する処理 | 持たない処理 |
| --- | --- | --- |
| `lifecycle/authentication.ts` | Provider認証・Home排他と認証回復記録 | 自作Profile／Registry、人工的な許可ID、Local許可元cache、独立した起動Authorityの発行 |
| `lifecycle/environment.ts` | DI起動設定・Provider Home観測・環境診断と隔離Probe・Docker環境の明示修復と保持・修復結果の公開投影 | 未接続の合成claim専用Plan／Evaluator |
| `lifecycle/host.ts` | Cleanup不明後の不可逆poisonとfresh Processの識別 | 本番の開始経路がないdrain、解除token・WeakSet・件数 |

Local実行の許可元として自作していたProfile／Registry、人工的な許可ID、独立Provider Authority、Selection／Home Mount Grantの発行・消費・失効と専用Map・時計・期限は持たない。現在Operation、完全選定、役割・試行、Packetと観測済みHomeを同期準備へ直接渡す。準備結果は計画であり、新しい許可tokenや準備Storeを発行しない。実Home排他はExecutorのwx Lock、技術実行・取消・回収はDocker Isolationへ接続する。

Doctorは退役した外部TrustとLocal許可元の検証器を現役機能として表示しない。実際に接続された診断と未評価を区別し、候補や自作許可元から実行成立を主張しない。Rootの関数集合は維持する。技術回復記録は[操作識別情報](#docker-operation-identity)を使う。現行の保存先にある不正な記録は受理しない。廃止した保存先は参照しない。

Coordinatorは開発計測の入口とSource観測を持たない。入口のない`scripts/benchmark.ts`は撤去した。検証記録の投影はSourceのScopeを扱わない（出力するProducerがないため撤去した）。

DoctorのJSONは形式名や改訂番号を持たず、受動診断と隔離Probeを `diagnosticMode` で区別する。`providerLifecycle` にProviderの認証・課金・専用Homeの方針を表示し、今回の隔離Probeの観測は `fakeProviderLifecycle` に分ける。方針から個別の実行、取消、回収や実Providerの準備状況を推定しない。Providerの方針・専用Home・Home観測の説明には形式名や版欄を持たせない。実行前の認可、取消、回収不明時の拒否と元回復参照の扱いは変更しない。

## 内部受付の一回捕捉と未使用経路の撤去

公開のDocker回復は、元の回復IDで分割保存を照合する。技術資源の回収と元の試行の終端確定は別の結果として扱う。対象が確認できなければ処置を発行しない。実行モデルが元のTask・試行・起動世代に限って終端を確定し、回収済みでも保存が不明なら元の参照を保持する。履歴の保存は回復完了の条件にしない。CLIはこれらの結果を表示し、対象未確認では同じ操作の反復を案内しない。

Hostの各Mount・借用入口は、その呼出し内で元の所有世代と子Directoryの実体を照合し、照合済みPathを返す。返却値の組み立てだけのために同じ子実体を再読取りしない。別の入口や待機後に、前回の確認結果を流用しない。

未信頼な実行選定は各受付境界で独立捕捉し、同じ不変値の検査を不要に繰り返さない。依存先から新しく返る値の受付、起動前の現在Operation・完全選定・Packet・Home実体と送信範囲、保存Lock内のfresh照合とCASは別の保証である。選定Hashによる借戻し、Model／Home Grantの期限・消費を設けない。

起動前の選定照合は、現在Operation・技術Catalog・元の完全選定を `lifecycle/selection.ts` で確認し、一致または拒否だけを返す。選定値や操作IDを呼出し側へ返して再照合させない。Task全体の二役確認、各Stage直前の一役確認、Advice直前の一役確認は、それぞれ元の時点で行う。一致は実行許可やProvider起動の成立を意味しない。

単発Taskの受付は、設定モデルで検査済みの現在設定から実行と独立レビューの二役を選ぶ。相談用の役割は設定に置かない。二役の検証スクリプトが明示設定から選定する入口は用途を分けて維持する。

通常のTask起動では、上位利用側はリポジトリ参照と記録可否の確認を渡す。待機後の現在性の確認と同期Host作成での確認を維持する。認証・診断・明示修復は通常Taskとは別の入口を使う。

現行の実行結果はTask IDと試行IDで照会し、終端が保存された試行だけに結果を表示する。終了や回収を確認できなければ終端を確定せず、元の起動世代・実行枠・回復参照を保全する。同じ試行を再起動せず、その作業領域への次の引渡しを止める。

未使用のObjective専用開発実行・取消入口、専用WeakMapと用途分岐は持たない。Root公開、CLI・保存形式、既存のProcess停止・回復条件は変更しない。

## Operation・Lease・Workspaceの依存方向

開発計測用のOperation Contextは持たない。通常Taskの認可・現在性・排他は、既存のTask・試行の保存、作業領域の実行枠とHost操作の排他で確認する。

TaskとObjectiveの長期Lease（取得Intent・Owner世代・Queueの比較更新による取得と解放確定）の実装は持たない。作業領域の排他は実行モデルの分割保存の実行枠（[保存設計](../execution-model/03_Repository_Storage.md#分割保存)）、Host操作の排他は`lifecycle/host.ts`の`acquireHostOperationLock`が所有する。Workspaceの受付・認可・現在投影と、意図／結果保存・Git操作への接続はCRDD Serverの`service/workspace.ts`が所有する。旧Ownerの互換exportは置かない。

現行Coordinator内の全Sourceについて、型専用辺を除くimport・再export・literal動的importを既存AST走査で確認し、実行時循環を拒否する。解釈不能な取り込みを黙って除外しない。この確認はPackage外の全依存、実Processや資源回収の保証を代替しない。

## 実行準備の依存境界

自作Isolation Profileの入力検査・内容Hash・静的Authority参照と、その専用の検査説明は退役する。Preparationは、今回の固定選定・Packet・Mountと現在Operationを結合して一回だけ実行準備へ渡す。ProviderのCLI・認証定義と技術適合はAI Adapter、Dockerの技術構成・Process・CleanupはDocker Isolationが所有し、既存Ownerの処理をProfileへ再包装しない。

## 表示通知の完了と実行調停の依存境界

既存streamへの表示通知はlifecycle/environment.tsが所有する。試行の実行への接続とProvider実行接続は同じ通知関数を利用し、Provider実行接続から試行の実行への接続へ実行時importしない。通知はwrite callbackの完了を待ち、backpressureのfalseだけでは失敗にしない。error・close・既存の5秒期限を拒否へ収束させ、最初の終端だけを採用し、ListenerとTimerを解除する。書込み完了は通知先による保存・処理完了の証明ではない。Root公開・通知形式・実行許可・取消経路を変更せず、新しい通知Wrapperは作らない。他のFileを経由する間接循環の解消は別に確認する。

## Host記録と回復調停の依存境界

Host領域の生成・読取り・Root／Receiptの実体観測はlifecycle/host.tsが所有し、記録の正本はEMの同じStateにある独立Host操作とする。`lifecycle/environment.ts`は元回復ID・保存状態・現在Ownerを照合し、観測と実処置を使って回復を進める。Host側は環境操作へ逆依存しない。

Docker資源の作成前予定・作成応答・後からの識別は、それぞれの通知時点と区分を維持し、Coordinator内部の一つの保存入口からEMへ渡す。保存の確定と短期排他の解放を確認できない通知は成功としない。要求未発行・回収後の不存在は別の事実であり、同じ通知に畳まない。

Host領域の清掃は`cleanupOwnedOperationDirectories`と同じHost清掃本体へ一本化する。子資源・再起動の終結など、用途に必要な条件を確認し、Host清掃の着手を保存してから、記録に対応する一時領域（操作のHost Root）の実体を除去する。明示不存在を確認した後、Host領域の状態を `terminal`／`confirmed` として保存する。この保存値はディレクトリの回収を表し、世代ロックの解放確認ではない。

元の操作参照を失効させ、排他作成方式（wx）の世代ロックを同期で解放してから、操作全体の清掃完了を返す。解放できたことを確認できない場合は完了を返さず、元の記録・回復参照・世代情報を保持して世代を退役させる。ロックファイルの残存も不存在も推定せず、同じプロセスを新しい試行の実行に再利用しない。旧marker・専用Token正本を残さない。

Host開始のEffect前記録・Receipt及び結果保存は、既存EM Writerへ接続する。AI実行の調停はExecutor（試行の実行）が担う。回復処理は保存済みの記録と元の回復参照で処置し、試行を再実行しない。履歴・資源・終了保存の再入場では、既存EMの用途固定Reader要求とexact Docker回復IDをHost世代へ渡し、同じHost全文・操作IDと保持排他を確認する。通常Reader成立後は途中保存の受付を捨て、pending中のHost更新・Root削除は禁止する。履歴設定は取得側が既存入力で渡し、OperationからPersistenceを実行時importしない。故障試験は調停全体を置き換えず、既存保存とHost実体境界へ接続する。新しい転送Wrapper、任意Reader callback、旧Host専用Readerは追加しない。

## 完成した結果受付と明示受入

[管理CLIの能力一覧](../workbench-server/01_Architecture.md#coordinator-management-cli)はCRDD Serverが所有する。CoordinatorのパッケージAPIには一覧表示を含めない。

未信頼の契約名・状態語彙・回復kind・終了区分は文字列型を先行確認し、Objectの暗黙変換で受理しない。toString等の未知コードを受付の一部として実行せず、不正入力を正常な状態値へ補完しない。

旧単一保存のObjective一括応答と専用の結果検査は廃止した。HTTPとMCPは、現行の試行詳細・Objective進捗・判断をそれぞれ分割保存から取得し、結果が不明な場合は公開可能な元の回復参照を保つ。

成果の明示受入・差戻しとTaskの継続判断は別の判断種別とする。RESTとMCPは共通の `executeRepositoryWorkDecision` で分割保存の判断を扱う。旧単一保存の判断操作、入力検査と専用試験は撤去済み。

## 通常実行前のDocker環境起動

分割保存の試行は `lifecycle/workspace.ts` で引渡しからHost作成へ進み、実行環境の起動はDocker Isolationの公開入口 `startDockerEnvironment` に委譲する。旧Taskの起動処理と専用試験は撤去済み。技術回復・Doctor・認証は現在の目的別の入口から扱い、通常の試行を再起動や修復に暗黙に切り替えない。

起動拒否・不明・取消・終了未確認・境界失効では新HostとProviderを作成しない。失敗は既存の初期化失敗へ渡し、Host未作成時に回復IDを捏造しない。要求発行とcleanupの事実を保持し、起動受理をAI実行成功へ読み替えない。新しいStateや台帳は作らない。

## 回復記録の読取り専用照会

`readRecovery({ recoveryId }, context, signal)`と`recovery inspect <id> [--json]`は、`lifecycle/query.ts` を通じて現在Repositoryの分割保存だけを照会する。受け取ったリポジトリ環境の `RecoveryObservation` を返し、広域探索や回復処理は行わない。JSONは操作に応じた結果をそのまま返し、契約名・版欄は持たない。技術記録に履歴の確認状態は含めない。

元の試行と起動世代に結び付くHost・Docker記録では、`dispatch` に照会時点の実行枠の観測を返す。該当世代が見つかった場合だけ、名前と世代を公開する。保存値の `record` とは分け、別世代の値・PID・絶対パス・解除権限は返さない。保存版と認可を照合し直し、取消時は情報を公開しない。

| 観測状態 | 意味 | 意味しないこと |
|---|---|---|
| `recorded` | exact参照に一致する現在の保存記録を確認 | 記録の現在値が実資源と一致、又は回復可能であること |
| `not_recorded` | 正常に読んだ現在正本に一致記録がない、または技術操作の保存先が未初期化で空と確認できた | 資源不存在、回復完了、元実行の再発行許可 |
| `unknown` | 読取り失敗・途中保存・重複一致・Token不一致・Lock解放不明・取消等 | 不在、成功又は自動再試行許可 |

Docker Task、Docker修復、Host（診断を含む）は、検証済みRepositoryと元回復IDに結び付いた分割記録を照合する。現行の未初期化と、現行記録を観測できない場合は区別する。旧領域の存在や内容はどちらの判定にも使わない。資源の要求・存在観測、Host清掃・Lease・保持判断は保存時点の値として投影し、欠測を成功値へ補わない。結果は常に`dockerResourcesObserved: false`で、Identity本文・Host Path・Mount・資格・生例外を公開しない。

分割保存の書込み回復参照（`work-write.*`）は、初回準備の途中でも[実行モデルの回復記録](../execution-model/03_Repository_Storage.md#分割保存)を直接照会する。Objective受付と調停操作は対象IDと保存済みの遷移先だけを投影する。遷移先は現在状態の確認結果ではない。

照会は既存Readerの短期排他とProbe元記録の読取り、Probeの所在・Directory実体の照合を行う。Docker資源の現在状態の照会・回復・再起動・初期化・資源削除は発行しない。CLIはローカルの信頼した直接実行入口であり、Remote／共有入口へ接続する場合は既存の現在認証・認可と参照非開示境界を別途維持する。照会成功は終了0、観測不能は終了2。照会結果から元Taskの成功又は回復処置の完了を表示しない。

## Objectiveの開始と継続

開始はObjectiveと作業領域を指定し、保存済みの所属・依存から調停を始める。継続は元の調停と作業領域を確認し、開始・継続・単なる進捗照会を区別する。照会だけでは試行を起動せず、実行や回収が確認できない場合は元の試行と回復参照を保全する。旧要求ID・旧キューID・リポジトリ改訂を外部から再送する旧受付は使わない。[分割保存の契約](../execution-model/03_Repository_Storage.md#分割保存)を参照する。

## 単発依頼の実行IDと再送

単発Taskの作成と実行はWorkbench Serverの共通入口を使う。クライアントはサーバーが採番したTask IDで操作し、`crdd-server` の管理サブコマンドは診断・認証・回復・保守に限る。

Objectiveの調停と単発Taskの試行開始は別操作として、Workbench・REST・MCPから扱う。

## 各段の作業指示発行時の通信条件確定

Coordinatorは各段のTask Packet発行時に検証済みRepositoryの `network-policy.json` を読む。ファイルがない場合の既定値と明示した一覧の扱いは[構成モデルの追加通信先の設定](../configuration-model/01_Architecture.md#network-policy)に従う。不正または読取り不能なら起動しない。

リポジトリへの書込み権限を持つ人の変更は、プルなどで取り込むと設定に反映される。Serverホスト上でこのファイルに書き込める人も直接変更できる。試行中に変更すると、同じ試行でも後続の段には変更後の追加通信先が適用される。

Provider固定Hostとの合成、正規化、通信Policy Hash、Proxy／Client環境の生成はDocker Isolationが所有する。表示時Hashとの照合や専用の送信同意・確認コード・Grantは要求しない。呼出し認可、情報分類、秘密情報の拒否、送信範囲、Packetの一回使用は既存Ownerで維持する。

## Probe記録の保存Owner

能動診断の隔離プローブ（Probe）は、分割保存のHost操作記録を正本とする。診断のためのTask・試行・Docker Task記録は作らない。`lifecycle/environment.ts` がExecutorの技術通知と回収条件を受け、`lifecycle/host.ts` のHost記録接続へ渡す。診断専用のJSONや保存プロトコルは追加しない。

Dockerの要求を発行する前の印と、発行後に観測した資源のIDは同じHostへ保存する。発行されなかったことを確認できた場合と、発行・回収の結果が確認できない場合は区別する。後者では元の回復参照を保持し、別の診断を起動して置き換えない。回復は認可された同じHost操作へ再入場し、現在の記録と資源を照合してから行う。照会は保存済みの観測を返し、それだけで物理回収を確定しない。

既存のProbe記録の回復（`recoverDockerIsolationProbe`）は、記録・Root／Hostの世代・exact Container IDの相関を各要求の直前に確認し、同じ作成構成をExecutorの `inspectResources`・`cleanupResources` へ渡す。Docker CLIの生成・実体の照合・削除はCoordinatorで構築しない。構成が不明なら削除せず、回収後も不存在を再観測してからHostの状態遷移へ接続する。

Probeを含む現行Hostの清掃は、着手前と、着手の保存後で削除する直前に、Rootと子が記録した実体と同じことを確かめる。実体を確認できなければ削除せず、元の回復参照を保つ。

新規の能動診断は、現行保存が準備済みか通常の初回準備が可能な場合だけ始める。現行の孤立記録や観測不能があれば新規発行しない。旧領域の存在・本文は参照しない。構造移行と切替前の終結は[版を更新するフロントAI](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)が担当する。

準備済みの分割保存領域で診断を始める際は、保存先を所有する処理に実体の捕捉と再照合を委ねる。診断側で保存先のパスを組み立てず、実行の発行前と起動失敗時の回復参照の返却前に、元のリポジトリと保存領域が現在も同じ実体であることを確認する。

公開診断の保存準備状態は、同じリポジトリの診断が完了した後、現行の分割保存だけを照会して返す。この照会自体は保存ロックを取得せず、保存を作成したり、試行を開始したりしない。観測不能は準備済みとして返さない。

診断に含む `dockerTaskRecovery` は、分割保存の準備状態だけを読む。準備済み、または新規準備の条件を満たす空の保存先だけを利用可能と表示し、旧保存や途中状態を空に読み替えない。診断は排他を取得せず、個別試行の受付可否や既存のロック・Docker資源の不存在を保証しない。

## Executor共通入口と次試行の責任

Attemptの技術準備はExecutorRequest<"attempt">を受けるcreateExecutorへ接続する。共通のStartInputへ元の一時領域・reference・通知をまとめ、取消でも元Control／一時領域の照合を維持する。認証／固定ProbeはExecutorの用途型で入出力を結び、結果kindで区別する。Factoryが完全Planを内部に保持し、上位へは記録に必要な資源投影と試行専用Executorだけを返す。公開prepareとPlanの往復は廃止する。Coordinatorは完全選定・Packet・Mount相関を検査し、対象と選定の五項目・用途別内容を明示投影する。Executorの私有Sourceを製品から直接importせず、技術Commandを複製しない。

回復開始の停止は、Coordinatorが固定理由と元の回復参照を開始結果に結び付ける。専用の通知は配送しない。試行段階・境界終了の通知は、開始結果にも回復権限にも代用しない。

実行記録・Authority・回復参照はCoordinatorが開始前に確定する。Executorはexact参照でHomeを取得し、競合なら同じIDの未開始試行として拒否する。通知ハンドラーは記録と上位判断を所有するが、通知から許可値や保存結果をExecutorへ返さない。技術清掃・Home解放はExecutor、Mountの上位借用終了・終端保存・Task進行はCoordinatorが所有する。

上位の必須終端保存は受動onCompletedではなく技術completion後に待つ。保存失敗で確認済みのHome解放を未解放へ戻さず、Task結果だけを同じ回復参照のblockedへ閉じる。回復開始の応答・理由・参照検査はlifecycle/validation.ts、完全選定・Home・Packetを結合する同期準備は`lifecycle/selection.ts`が所有する。

終端結果を公開できない場合は、結果本文・Hash・Byte数・レビュー所見を同じ規則で伏せる。清掃未確認とRepository改訂不一致が重なれば改訂不一致を理由として返すが、Providerの実行・Turn観測を伏せるかは清掃確認で別に判定する。終端保存に失敗した場合は、下位結果の観測は保持し、元の回復参照で停止する。

TaskとAdviceは、単段Executorとの共通接続が返す記録付き開始・完了型をそのまま使う。完了待機は元の値又は拒否を返し、別の結果へ変換しない。未信頼の結果を受ける利用側は別途入力を検査する。Task全体の取消調停と、AdviceのSignalによる単段取消は区別する。

TaskではCoordinatorが`PreparationInput`の試行番号とHome四値を捕捉し、現在OperationとTask Packetの相関を照合する。完全選定は消費したTask Packetから取得し、Executorの計画準備へ渡す。準備候補のStore・利用token・別の消費操作は持たない。耐久記録とexact回復参照の引渡し後に、同じ参照と通知だけを試行専用Executorへ渡す。Control aliasは元試行の取消配送だけに使い、回復Capabilityへ読み替えない。終端でaliasを失効させ、実解放不明時は元回復参照と終了義務を保持する。

レビューの検査済み所見は固定Host callbackから既存の操作・復帰済み試行と照合する。`lifecycle/environment.ts`が是正許可を発行し、`lifecycle/capability.ts`の共通表の是正用途で元の参照を保持する。同じ操作・対象周回に対してのみ一回消費でき、別操作・別周回・コピー・消費済み参照は許可しない。登録不能時もレビュー内容の完了は維持するが、許可なしで是正試行を開始しない。永続終了保存と現在の権限・送信範囲・作業領域の照合を省略しない。

## 認証確認の失敗診断

認証確認Containerの起動・接続が応答した場合は、出力上限・Signal・終了値欠測を先に除外し、既存AI Adapterによる`authenticationStatus`（`confirmed`／`unconfirmed`／`unknown`）を任意の一次失敗診断として保持する。これは認証確認出力の意味だけを表し、非0終了の拒否、後続認証Gate、実行許可を変更しない。次のCommand開始時に診断値を消去し、別用途の失敗へ混入させない。

現在状態と操作履歴は、値が存在するときだけ認証確認用途・応答観測・終了値観測・固定三値の相関を検査する。欠測を未認証へ変換せず、Provider生出力・認証値は保存しない。一次故障と取消・回収結果、未解決回復参照は引き続き分離する。

<a id="formal-api-cli"></a>

## 正式API・CLI

公開操作の実体は既存の責務Ownerに一つだけ置く。`src/api.ts`は正式操作と公開要求・結果を接続し、`src/index.ts`は同APIと値契約Ownerから必要なものを明示公開する。CLI・Workbench・MCPは分割保存の同じ実行処理を使い、内部Factory、保存Writer、純粋な状態遷移をPackage Rootから公開しない。内部だけで使うTask受付・Node版検査・判断契約定数はRootへ公開しない。AI履歴は `listAiHistory`・`getAiHistory` が検査済みの値を返し、結果を再解析するだけの別入口を持たない。

| 操作群 | 正式API | 実体のOwner |
|---|---|---|
| 仕事の進行 | 分割保存のObjective・Task・判断の操作 | Workbench・REST・MCPから利用する。単一保存のパッケージAPIは提供しない |
| 読取り | Objective詳細は `getRepositoryWorkObjectiveDetail`、Objective進捗は `getRepositoryWorkObjectiveProgress`（所属Taskの表示名へ機密検査を適用）、試行は実行モデルの照会、AI履歴は `listAiHistory`・`getAiHistory` | 定義・現在状態とAI履歴を分離する。旧スナップショットの状態照会は提供しない |
| 調停の変更 | `endRepositoryWorkObjective`、`pauseRepositoryWorkObjective`、`prepareRepositoryWorkObjectiveResume` | 実行モデルの調停の終了・一時停止・再開を、公開する結果の形（終了・一時停止の保存済み、確認できない場合の `unconfirmed`）で返す。認可の確認、作業領域の配置確認、後続の起動と中断の観測はServerが行う |
| 単発Taskの実行 | Workbench Serverの取り出し役、分割保存の `evaluateWorkspaceHead` | 受付・取り出し・監視はServerが担当し、Coordinatorは先頭の一回の評価と元の試行の実行・終端を扱う |
| AI履歴照会 | `listAiHistory`、`getAiHistory`、型 `AiHistoryQuery`・`AiHistoryPage`・`AiHistoryStage`・`AiHistoryAttempt` | 一リポジトリのAI各段の新しい順の一覧（`cursor`・状態・Provider・Model・役割・期間）と、一試行の詳細。認可はServerが確認する。複数リポジトリの合成・集計は持たない。Task・Objectiveの現在状態は専用の照会を使う |
| リポジトリ環境 | `createRepositoryEnvironment`、型 `RepositoryEnvironment`・`RepositoryEnvironmentOperations`と設定の入力型（`RepositoryManifestRead`・`RepositoryNetworkPolicyRead`・`AiSelectionRead`ほか） | 利用側がVersion Controlと構成モデルから組み立てた観測・読取り操作を、偽造できない参照として発行する。追加通信先（Network Policy）の追加Hostは内部で取得し、公開操作には含めない。AI選択の取得・検査・保存は構成モデルが所有し、Serverが読み・検査した値を受け取る |
| 環境・回復 | `readRecovery`、`diagnoseEnvironment`、`recoverExecution`、`finishDirectInitialization`、`restartDockerForRecovery`、`repairDockerRuntime`、`retainRepair` | Executionの既存照会・回復組立て |
| 認証 | `getAuthenticationStatus`、`authenticateProvider` | Execution／AI Adapter／Docker Isolationの既存境界 |

手動検証も分割試行の起動と終端照合を使い、旧セッションの公開APIと能力一覧への掲載は撤去した。利用側の任意保存をDockerの回収条件に加えない。

直接作業領域の初期化回復とAI履歴の照会では、偽の取消シグナルや、必須シグナルの欠落を対象の観測前に `coordinator_execution_signal_invalid` の例外として拒否する。真正なシグナルによる取消（AI履歴の照会では `ai_history_cancelled`）、回復の状態による拒否や処置直前の再確認は変更しない。認証APIは専用の固定理由・結果の契約を維持する。

リポジトリ環境は、呼出し側のプロパティのgetterや観測操作を呼ばずに、公開された各入力値を確認して固定する。継承されたデータのメソッドも受け付ける。発行後に入力側のプロパティを差し替えても登録済みの観測・診断操作は変わらない。ただし、登録済みの観測操作が呼出しごとに返す現在値は固定しない。

現行の公開結果は操作ごとに返す。以前の単一保存向け一括結果に互換入口は設けない。この撤去は保存形式・回復参照の意味を変更せず、利用者の旧設定や旧保存、過去の検証記録も操作しない。

```text
src/
├ api.ts                    正式操作と公開DTO
├ index.ts                  正式操作・必要な値契約の明示公開
└ lifecycle/                責務別の実装（内部ブロック図を参照）。回復記録とAI履歴の照会は query.ts
```

管理CLI（`crdd-server` のサブコマンド）は `doctor`／`doctor --isolation`、`recovery inspect`／`recovery resume`／`recovery resume --restart-docker`、`maintenance repair`／`maintenance repair --retain`、`auth status`／`auth login` を受け付ける。ObjectiveはWorkbench・REST・MCPで操作し、相談の会話はMCPクライアント側で扱う。検証スクリプトは開発用途の直接入口で、CLIから配送しない。ログインは直接接続した対話端末を要求する。

既定の`doctor`はHost操作領域・回復Namespace・記録・Lockを作らない。Git／所在／Provider候補と認証変数名の既存観測だけを行い、未実施の隔離を成立扱いしない。`doctor --isolation`だけは診断用一時領域と実隔離資源を作るため、診断全体を一律にEffect 0とは表示しない。runDoctor／正式診断API／CLIは同じ診断の完了・終了整理を非同期で待って結果を返す。Promise自体を結果Objectへ展開せず、拒否時は後続照会へ進まない。合成Probeの技術接続は既存createExecutorの対象別要求を利用する。CLIの既存取消を同じSignalへ伝え、Executorの技術回収まで待機する。保存・Host終了・最終Fake判定はCoordinatorに残し、技術結果だけで全体成功にしない。回復の内部相関・所在解決を新しいinspect APIとして公開しない。Rootは現在Repositoryから検証し、修復の内部checkpoint・所在・保存Writerを公開しない。CLIのListener解除不明で一次理由や既確認結果を上書きしない。

この切替のSourceは実装候補であり、現在の固定回帰・独立レビューの結果は[変更計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md)へ記録する。実AI・実認証・実Docker・人間操作の成立をこの内部切替から推定しない。

<a id="pre-consolidation-execution"></a>

## 統合の経緯と現在の境界

単発実行と旧OrchestratorはCoordinatorへ統合した。統合前のパッケージ、当時の公開件数、保存方式Bの比較基準と検証は[統合計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#24-両packageのafterを基準にした統合前整理)に記録する。現行の公開操作は[正式API・CLI](#formal-api-cli)、保存は[実行モデルの分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従う。統合時の件数や試験結果を現行の切替や実環境の成立へ転用しない。

## 管理CLIの責務限定

`crdd-server/src/cli/admin.ts`が受付・既存操作への配送、引数検査、非秘密のJSON／人向け表示、Signalと取消の一回接続を所有する（判断H11で`cli/command.ts`から移管）。回復の照会は `lifecycle/query.ts`、分割保存の技術回復は `lifecycle/environment.ts` の既存処置へリポジトリ環境と元の回復参照を渡す。保存先のパスだけでは処置を許可しない。

診断のOperation生成・下位観測・readiness・回収とNode版の実行条件は`lifecycle/environment.ts`が所有する。診断初期化の失敗分類と回復参照は、元の `DoctorOperationInitializationError` の非公開フィールドに保持し、CLI失敗表示は同じエラーから分類を受け取る。診断からCLI表示を逆参照せず、表示の都合で結果や回復参照を再生成しない。Docker修復・再起動の管理CLIは、受け付けた操作（修復、Dockerの再起動、その他の診断）と確かめた回復参照に基づいてJSONと終了コードを決める。JSONには操作を区別する形式専用の契約名を出さない。固定理由と未実施／不明の意味は維持する。

専用送信同意の端末接続は廃止した。通常TaskはConsole readerを取得しない。

単発Taskの登録・受付はサーバーのREST・MCPが扱う。登録済みのTaskはWorkbenchからも実行できる。実行と独立レビューは `lifecycle/workspace.ts` の分割試行が担う。管理CLIにTaskの作成・実行入口はなく、内蔵のAI相談も提供しない。

Coordinatorの結果処理は、元の完了通知を待ち、表示通知を搬送する。技術実行の終端の照合と保存は既存のExecutor・回復・EMの境界で行い、表示通知やそのコピーから技術結果を復元しない。Root公開、永続状態、実行許可は追加しない。

## 実行基盤との責務境界

提供元CLIの組立てと結果解釈はAI Adapter、隔離と技術資源の回収はDocker Isolation、作業ツリーのGit実体確認はVersion Controlが担い、Serverが組み立てたリポジトリ環境を通してCoordinatorへ渡る。Coordinatorは元の試行と操作、認可、選定、許可された読取り・書込み範囲、独立レビューと是正を結び付ける。Workbenchの内蔵相談は提供しない。

定義・試行の保存と状態遷移は[実行モデル](../execution-model/01_Architecture.md#model-boundary)、一回の技術実行・取消・終了観測はExecutor、技術資源の操作と観測は専門パッケージが所有する。Coordinatorは呼出し側が具体化したTaskを調停し、文書のロードマップや正式な判断を自律管理しない（[文書と実行状態の分担](../execution-model/01_Architecture.md#document-and-execution-ownership)）。認可済みのTask・Objectiveの定義と、一覧・調停進捗で公開する表示名の機密検査はCoordinatorが行い、認識済みの機密を含む場合はその値を返さず `definition_not_permitted` とする。保存内容の観測不能とは区別し、一覧の対象・ページングや操作案内の認可は変更しない。

## Repository通信条件の実行への接続

Coordinatorは各段のTask Packet発行時に、検証済みRepositoryの `network-policy.json` から読んだ追加Host配列をそのPacketに固定し、Executorへ渡す。DIは固定Hostとの合成・技術検査・意味Hash・環境変数を所有する。認証には追加Hostを渡さない。

Workbenchの表示は参考情報とし、表示後・受付後でも各段のTask Packet発行前の変更を採用する。表示時の期待Hashや専用の送信同意を実行条件にしない。読取り不能・不正設定・Repository不一致は拒否し、表示値や旧設定へfallbackしない。既存の操作準備・耐久受付とProvider／Docker Effectは別に観測する。

## 分割試行の回復記録の照会

公開照会は、確認済みのリポジトリで、要求された回復IDに一致する現行記録だけを扱う。別IDや別リポジトリを候補として検索しない。対象記録が存在しない場合と、読取りや元の保存先との照合ができない場合は区別し、後者では記録を返さない。

照会だけではDocker資源を調べず、Taskの終了、資源の不存在、回復の完了を確定しない。回復は同じ回復参照と元の試行・資源を結び付け、確定できる処置だけを行う。[照会と回復の手順](../../../19_Workflows/01_Coordinator_Runtime.md#保存された回復記録を確認する)を参照する。

## 作業領域を使う試行の境界

所属リポジトリは認可・保存・回復の単位であり、選択した作業領域のツリーは実行対象である。DirectとIsolationのどちらでもこの二つを区別し、配置を確認できなければ別のツリーを使わず、起動前に止める。借用したツリーとブランチは試行の清掃対象に含めない。実行役・レビュー役へ渡す範囲と書込み保護は[作業領域の設計](05_Workspace.md)および[試行の設計](03_Task_Architecture.md#71-公開操作と現在のsymbolの移管)に従う。

試行の結果はTaskの試行に記録する。取消の受理、実行の終了、資源の回収、終端保存は区別し、不明時は元の試行と回復参照を保持する。試行結果を作業ツリーの差分やGitへの採用の確定として扱わない。変更一覧・差分の照会は、対象の作業領域に対する別の操作である。完了した試行から、作業ツリーの削除、リセット、コミットを自動で行わない。

成果物種別: Architecture詳細設計
詳細設計領域: coordinator
状態: Candidate

Workspace新方式の情報区分・隔離は[DI共通方針](../docker-isolation/01_Architecture.md#workspace-isolation-policy)に従う。開発用`.env`がCoding AIから読まれ得るリスクの受容を、全秘密の公開・CRDDによるPrompt／logへの明示複製・本番資格の注入許可へ拡張しない。Direct／Isolationで同じ隔離方針を使い、Coordinator固有Secret管理やfile別ACLを追加しない。以下の現行秘密拒否・投影・Provider認証保護は移行元として用途別に照合し、Source切替前に一律撤去しない。

Provider計画の投影では、Proxy包装の解釈とContainer内Homeの定数生成をDocker隔離へ委譲する。Seccompの適用要否はProviderの設定から渡し、固定Host Pathの解決・実体照合はDocker隔離内に閉じる。選定と計画は `lifecycle/selection.ts`、元の試行との相関、段階の順序、開始と取消は `lifecycle/workspace.ts`、技術記録と回復調停は `lifecycle/environment.ts`、試行と待ち行列の保存は実行モデルが所有する。この配置だけでは実環境での成立を示さない。

Task回復はExecutorのcleanupResourcesへ、元操作・回復参照、保存済みの技術投影・Receiptと任意の明示取消Signalを渡し（操作ごとの管理Directoryは渡さない）、Promise完了まで既存排他を保持する。技術期待値・CLI・config・削除手順はDIが所有し、Coordinatorは構築しない。認証も上位で対象値を読み、Executorへ確定済み資源情報を渡す。下位からOwnerや保存状態を逆照会しない。呼出し前後・必須通知内の保存相関確認、回復義務・受領・終了判定はCoordinatorに維持する。途中Owner失効の自動検知を保証せず、停止は明示取消とする。

隔離診断の上位調整は`lifecycle/environment.ts`が所有する。Dockerの技術実行・環境判定はDocker Isolation、Host記録の保存と遷移は既存Host Ownerへ委譲し、診断本体は順序、私有の対象相関と公開結果を扱う。旧`docker-execution/isolation-probe.ts`の互換入口は残さない。この配置変更は実行・回復本体の移管完了を意味しない。

Host Lifecycleは`lifecycle/host.ts`が同じEM記録と実Lockで扱う。再入場は検証済みRepositoryと元操作IDから専用Rootを特定し、保存済みReceipt・現在実体を照合する。資源終結が保存済みでRootが明示不存在の場合は、削除済み一時領域を借り直さず終端保存を完了できる。存在・不明を不存在へ畳まず、Stateが読めなければ独立したHost記録から回復しない。

HostとProbeの保存値・資源遷移の正本はEMである。Coordinatorは元操作の現在性・実Lock・Root Receipt・実Home解放を照合し、技術実行・回収をExecutor／DIへ渡して同じEM記録へ結果を保存する。`lifecycle/validation.ts`は公開結果の値検査へ限定し、旧Host Token生成は持たない。再起動Checkpointの値検査と物理回復の実行は区別し、保存モデルから回復Runtimeへ逆依存させない。

<a id="repair-directory-disposition"></a>

### 修復退避物の後続処置

明示保持では、同じ修復IDの判断待ち記録と、元のチェックポイントに記録された三用途の退避先を照合する。保持する実体とUTCの判断時刻を一度だけ保存する。初回も再入場時も、保存した判断時刻に604,800,000ミリ秒（7日）を加えて見直し期限を返す。途中で止まった場合は、同じIDで同じ候補を確定し、退避先や日時を取り直さない。公開するのは保持の確認と期限だけで、実体情報やパスは返さない。期限到来だけでは削除・延長しない。

不要な退避物の回収では、同じ修復記録に回収判断を保存してから、primary、failed、auxiliaryの順に処置する。各用途の意図・判断時刻・元の記録を保存し、短期保存ロックを解放してからDocker Isolationへ処置を依頼する。処置直前にも、現在の認可、同じ回復ID、保存済みの版、元の用途と実体を確認する。保存中にこの読み取りを呼び戻さない。

回収または進捗の保存が不明になった用途で止まり、後続用途には進まない。同じIDで再開すると、既に不存在を確認した用途は再処置せず、未確認の用途だけ確かめる。過去に発行したか不明な事実は巻き戻さない。退避物なし、全用途の回収確定、有効な明示保持のいずれかが成立したときだけ、同じ修復記録に `completedAt` を保存する。履歴や操作の除去は完了条件にしない。

### 現在状態の入場観測

Task起動前とCLI診断は、検査対象Repository Rootを明示して同じ現在状態Readerを使う。入場可能とは現在本文が安定して読めて排他解放も確認できたことを表し、実行資格や資源不存在の証明ではない。本文内の別操作・未解決参照・配送を理由に全域拒否せず、実Home・Host・操作が確定した後の既存begin／Writerで衝突を判定する。

専用の初回判定だけは、同じKernel排他内でRootと排他の生存、二回の明示的な領域不存在、排他解放を共同確認して入場可能とする。空の既存領域、保存途中、不正本文、未知物、観測不能、途中で領域が出現した場合は拒否する。通常Readerの不存在拒否は維持する。公開結果は有限な理由・入場可否・排他解放だけで、本文や内部回復IDを複製しない。旧AppData在庫の全域拒否は使わず、診断の可否と実Taskの開始可否を同一視しない。Task入場と診断は回復対象の一覧を返さない。対象の確認には元の回復IDを指定する。

2026-10-14の人間判断で、CRDD独自署名を通常Runtimeの必須条件から外した。現在の契約は[§9の三分離](#9-通常実行追跡正式配布の分離)とする。通常Task・CLI・Workbench・旧Orchestratorの旧Gate、専用署名Tool・配布Manifest・固定AST graphはSourceから物理撤去した。本文の旧署名方式は明示した移管前比較基準に限り、現行の完成条件へ再利用しない。撤去後の全体回帰・実境界・実Provider／E2Eは未完了であり、局所接続を全体完成の根拠にしない。

本候補は責務再編後のCoordinator詳細設計である。公開API・依存は本書、Provider固有差は[AI Adapter詳細](../ai-adapter/01_Architecture.md)、Objective・Taskの調停と試行は[Task Architecture](03_Task_Architecture.md)が所有する。旧回復・署名方式の記述は移管前の保証と利用側を照合する基準として区別し、新配置・縮小方式の実装済み根拠にしない。未移管の保証を削除・置換済みとは扱わない。

[Docker隔離の技術Owner](../docker-isolation/01_Architecture.md)は、Docker固有の技術処理と環境依存を持つ。CoordinatorはTask試行、選定・送信許可、Home利用許可、運用介入の承認、正本状態・結果との相関を担う。下位の共通APIへ依頼し、受け取った事実と保存を照合して状態を更新する。Dockerの開始、所有Process、資源回収、Desktop操作をCoordinatorで重複実装せず、製品全体の検証の成否は段ごとの接続だけから推定しない。

## 基本設計との関係

### B段階の責務移管計画との接続

B棚卸し基準版のSource108 Fileと公開19宣言の再編候補は、[統合計画のB棚卸し](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#8-bの棚卸しと責務移管対応表)に対応付けた。これは実Ownerの切替済みを表さない。Provider仕様は既存AI Adapter、Docker技術はDI、OS技術はPA、Git技術はVCへ寄せ、選定・同意・Home利用許可・Operation相関・耐久受領と終了判断はCまで上位が所有する。巨大なHost／State Fileを名前だけで下位へ丸ごと移さず、具体的な公開型とAtomic境界は移管単位のSource編集前に本設計へ反映する。

B1で、Native Trace解析、Native単体のGit出所確認、検証結果の安全性判定を既存検証Toolのscripts補助へ移し、その時点の製品Sourceは105 Fileとなった。通常Runtimeの公開API・許可・実行・保存は変えない。Doctorが使うLifecycle説明と開発Taskの時間計測は実Consumerがある。独立したTrust読取り評価は本番Consumerがなく、2026-10-23の人間承認で専用実装・試験を廃止した。上流の評価意図は未接続として保持する。旧`verify-signed-*`は署名不要の実責務に合わせFile名を整理するが、既存の結果識別子・理由・CLI引数を改変せず、署名Gateを追加しない。[B1の処置と検証範囲](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#9-b1不要候補と検証専用処理の処置)を参照する。

OS判定・PID観測は各実行OwnerがNode.js標準を使用し、観測不能を不存在へ畳まない。OS上の生存は世代同一性の証明ではない。Coordinatorの`lifecycle/environment.ts`が上位設定をDIの初期化へ明示搬送し、子Process環境の構築はDIが所有する。PAの環境取得・子環境Helperへは接続しない。

Doctorは未使用の子Process環境を組み立ててフィルタ成功を表示しない。合成環境由来の`credentials.forwardedNames`／`environmentFiltered`と`execution.credential_environment`は提供せず、Hostでの認証変数名検出と実隔離観測を区別する。値は記録せず、実隔離を実施しない場合はその成立を主張しない。通常DIの環境構築・実行・認証情報の隔離保証は変更しない。受動診断ではOperationの取得や終了整理を行わない。`filesystem.policy`は`null`、`operation.directories`は`not_implemented`／`owned_operation_directories_not_requested`とし、未要求の領域を確認済みと表示しない。このcheckは既存の位置でblockerへ入り、readinessの集約規則は緩和しない。作成物がない受動診断から新しいHost回復義務を発生させず、観測例外は元の失敗として搬送する。

旧B2専用の確認コード・固定OS端末契約は、本番Consumerがないため旧Platform Accessと試験支援から代替なしで撤去した。認証loginが使う既存DIの対話Process・TTYと終了確認は別契約として維持する。

Host操作の物理排他は`lifecycle/host.ts`から共通Lockの排他的File作成へ接続し、旧Platform Access・Named Pipe Worker／Supervisorへは接続しない。移管前の比較と撤去経緯は[既存の責務移管記録](../../../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)を参照し、現行設計に旧処理を再定義しない。

### 修復と明示保持の保存契約

`lifecycle/environment.ts` が検証済みのリポジトリと現在の認可、元の修復参照を結び付ける。物理処置はExecutor経由でDocker隔離に委譲し、修復記録は実行モデルの `recovery/docker-repair.ts` が扱う。Taskの回復参照で明示再起動する場合も、技術再起動と元の試行の回復完了を区別する。

| 担当 | 所有する処理 |
|---|---|
| Docker隔離 | 修復と再起動（`restartDockerEnvironment`、修復は `mode: "repair"`）、Desktopの停止・起動（公式CLIと既存のNode.js処理）、修復Sessionと固定範囲の観測・物理廃棄。停止・Directory・排他と基点の運用条件は[Docker隔離設計](../docker-isolation/01_Architecture.md)に従う |
| Executor | 固定ディレクトリの観測・廃棄（`inspectResources`・`cleanupResources`）の窓口。技術終了は `operationCleanupConfirmed` で返す |
| Coordinator | 実施判断、保持の意味・期限・廃棄判断、現在の所有者、元の保存内容、意図とチェックポイントの保存、読戻し、完了の判断 |

資源集合の回収は非同期の結果を待ってから保存確定・ロック解放・Host清掃へ進む。期限だけで自動廃棄せず、用途別の意図を保存した後の廃棄可否は、Docker隔離の待機後にも同じ判断・所有者・用途を再確認する。

修復の保存は、期待改訂と固定の論理更新を実行モデルの修復書込み要求（`RepairWriteRequest`）で渡す。次の保存内容や符号化はCoordinatorで構築しない。保存・解放・成功が共に成立した後だけ確定版と対象操作を保持し、不明・拒否では停止して元の回復参照を保つ。自動の再基準化・再試行はしない。入出力と排他は[実行モデルの修復契約](../execution-model/01_Architecture.md#repair-write-contract)を正本とする。

| 場面 | 確認と処置 |
|---|---|
| 初回の修復 | 現行の保存先を準備でき、元の修復IDと初回チェックポイントを保存できた場合だけ技術処置を発行する。未確定の準備や既存回復を残したまま、新規処置を発行しない。 |
| 同じ修復の再入場 | 同じ回復IDと照合できる確定版・途中版だけを対象にする。途中版の確定は元の版・保存実体・排他を確認して行い、確定できないときは元の記録を保全する。保存済みのIDや値だけで技術処置を許可しない。 |
| 退避物の処置と終了 | 回収は対象を固定し、用途ごとの意図保存・処置・不存在を確認する。明示保持は同じ修復IDへ記録し、物理回収や技術セッションを再発行しない。回収不要、回収確定または明示保持の確定が必要で、AI履歴や結果受領を終端の条件にしない。 |
| 確定済み・観測不明 | 確定済みの同じIDには既存結果を返し、処置・書込みを繰り返さない。観測不能、認可失効、排他解放の未確認を成功へ変えない。既知の一次失敗や確定済みの処置を後着の取消・表示失敗で巻き戻さない。 |

保存先、途中版・終端の扱いは[分割保存](../execution-model/03_Repository_Storage.md#分割保存)、公開コマンド、応答とCLIの終了条件は[Coordinatorの運用手順](../../../19_Workflows/01_Coordinator_Runtime.md#現在の修復で退避領域を保持するとき)を参照する。旧単一保存での修復履歴・配送・除去候補は[当時の責務再編計画](../../../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)に記録し、現行の修復契約や回帰に用いない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000004](../../Definitions/ARCH-000004/architecture_definition.md) | Serverまたは単体利用側から公開APIでTaskを受け、Provider・Process・Containerの実行lifecycleとexactな結果を返す。 | Partial |
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | Task／Objectiveの状態投影と明示受入判断。[Task設計の対応表](03_Task_Architecture.md)を参照する。 | Covered |
| [ARCH-000007](../../Definitions/ARCH-000007/architecture_definition.md) | 実行事実と評価候補の読取り。[Task設計の対応表](03_Task_Architecture.md)を参照する。 | Partial |
| [ARCH-000008](../../Definitions/ARCH-000008/architecture_definition.md) | Provider、Process、Docker、結果搬送の各phaseを診断可能にし、推測せず故障境界を返す。 | Covered |
| [ARCH-000010](../../Definitions/ARCH-000010/architecture_definition.md) | AI Adapterの適格性・計画を利用し、現在Operation・完全選定・役割と試行・Packet・観測Homeの相関と実行条件をEffect前に固定する。 | Partial |
| [ARCH-000011](../../Definitions/ARCH-000011/architecture_definition.md) | 共有Docker状態の記録・保持・回復相関。技術操作とFilesystem PrimitiveはDI／Lockに残す | Covered |
| [ARCH-000012](../../Definitions/ARCH-000012/architecture_definition.md) | Transport非依存のTask公開契約。[Task設計の対応表](03_Task_Architecture.md)を参照する。 | Covered |
| [ARCH-000014](../../Definitions/ARCH-000014/architecture_definition.md) | 既存のArtifact確認・現在認可・隔離の責務境界を保持する。独立評価器・Policy管理の実装待ちは設けない。 | Partial |
| [ARCH-000015](../../Definitions/ARCH-000015/architecture_definition.md) | Task定義と改訂の固定、当該依頼の認可、提供元への処置、元の結果、独立レビューを区別する。Gitへの取込みは別の明示操作とする。 | Covered |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | Coordinatorの実行調停、Executor（試行の実行）、Provider Adapter、Docker隔離の所有Process、回復を分ける。 | [§2](#2-現行profileと公開入口) |
| Interface Model | Required | 実行要求、外部送信Authority、候補結果の境界を固定する。 | [§7](#7-authorityと外部送信) |
| Data Flow | Required | Task PacketからProvider結果、Review、候補帰還までを追跡する。 | [§3](#3-一般taskの主シーケンス) |
| State Model | Required | Task、Attempt、Process、Container、Review、Recovery状態を分ける。 | [§4](#4-状態と遷移) |
| Sequence | Required | 選定、許可、Provider Effect、結果搬送、cleanupの順序を固定する。 | [§3](#3-一般taskの主シーケンス) |
| Failure／Recovery | Required | 取消、親喪失、Docker停止、Effect不明から同じIdentityへ再入場する。 | [§11](#11-取消と回復) |
| Deployment | Required | 選択Checkout／Packageの固定入口、必要Artifact、Provider Home、Container、Host helperの配置を示す。 | [§2](#2-現行profileと公開入口) |
| Observability | Required | Provider境界の各phaseと終了後資源を相関して診断する。 | [§13](#13-検証接続) |
| Security Boundary | Required | Task定義と改訂の固定・照合、Task Authority、Provider Effectおよび候補採用を区別し、必要なAuthorityが揃う前にProvider Effectを開始しない。Provider Credentialと必要Artifactの同一性も個別に確認する。 | [§7](#7-authorityと外部送信) |
| Implementation Structure | Required | Provider／Process／Recoveryの差分軸、生成・選択、状態依存、構成および資源Ownerを固定する。 | [§16](#16-implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | Task、Attempt、Queue、ProcessのLock順序と世代を固定する。 | [正本節](#6-lock順序) |
| Timing | PASS | Provider待機、取消、Process終了、cleanupを別の有界待機として観測する。 | [正本節](#11-取消と回復) |
| Resource Lifecycle | PASS | 子Process、stream、Container、候補、一時領域をTask／Attemptへ結ぶ。 | [正本節](#5-資源所有) |
| External Boundary | PASS | Codex、Claude、Docker、OS Process、Filesystemへ診断可能なAdapterで接続する。 | [正本節](#13-検証接続) |
| Failure／Recovery | PASS | 要求、受理、開始、結果、終了、cleanupを別状態にする。 | [正本節](#11-取消と回復) |
| State／Consistency | PASS | Task、Attempt、Process、Container、Review、Recovery状態を分ける。 | [§4](#4-状態と遷移) |
| Observability | PASS | Provider境界の各phaseと終了後資源を相関して診断する。 | [§13](#13-検証接続) |
| Security／Trust | PASS | Task定義と改訂の固定・照合、Task Authority、Provider Effectおよび候補採用を区別し、必要なAuthorityが揃う前にProvider Effectを開始しない。Provider Credentialと必要Artifactの同一性も個別に確認する。実装と実測の成立は別に評価する。 | [§7](#7-authorityと外部送信) |

結果語彙は次の意味に限定する。

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

Task側の四unitは[Task詳細のQuality引渡し](03_Task_Architecture.md#qualityへの引渡し)を意味正本とし、ここには物理領域の機械検査入口としてキー・段階・境界だけを投影する。検証条件や完成判断を別定義しない。

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `coordinator.provider-availability` | State／Validation | 現在操作と技術Catalogの照合 | 適合を実行候補に限る | 別操作・不正選定・非対応Modelを拒否 | UT | N/A | ERB-UT-023の読取り順・拒否理由・候補field | Provider・保存Effect 0 | 実Home・認証・配布・送信条件は後段の別境界 |
| `coord.codex-provider-runtime` | Interface／Sequence／Failure-Recovery | §7.5の公式CLI・HostとDocker隔離、現行ServerのTask試行 | 局所では未改造の公式配布、隔離と下位の結果契約を確認する。総合では現行の公開試行から公式CLIを起動し、結果と所有資源の終了まで観測する | 実行物欠落・差替え、起動失敗、不正通知・複数結果、取消・Server喪失後の残存 | IT／ST | IT: Related 2 Blocks<br>ST: System/E2E | 配布Hash、構成、通知分類、結果、終了後の資源観測 | 所有資源の不存在を確認し、確認できなければ同じ回復参照を保持する。観測不能は成功にしない | 現行の公開試行での実Provider・Dockerを使う総合確認 |
| `coord.provider-selection` | Interface／Implementation Structure | Task属性、Provider／Model構成、Home、Trust結果 | 利用可能性・Policy・Trustを満たす計画だけをEffect前に固定 | 不正Home、未信頼Runtime、利用不能Modelの選択 | IT | Direct Boundary | 選定理由、再選定条件、Trust結果、Effect 0 | Provider Process未開始 | 実Provider／実Homeを使う結合確認 |
| `coord.provider-attempt` | Sequence／Failure-Recovery | Task／Attempt、送信Authority、Provider Effect、独立レビューの結果 | 同じ試行で結果または理由別停止へ到達 | 承認不足、隔離拒否、CLI exit、無許可送信、生結果から成功を確定する誤り | IT／ST | IT: Related 2 Blocks<br>ST: System/E2E | 段階別診断、終了値、送信範囲、遮蔽と試行結果 | 子プロセス・入出力・コンテナ資源を回収し、結果は同じ試行へ結ぶ。Git操作は発行しない | 実Providerによる編集・独立レビューの組合せ |
| `coord.task-recovery` | State Transition／Failure-Recovery | exact Task／Attempt／Recovery Identity | 取消要求後の終了状態を観測し、同じIdentityへ再入場 | Effect不明の再発行、別Task混入、要求受理だけの完了化 | IT／ST | IT: Related 2 Blocks<br>ST: System/E2E | 状態、資源、Recovery Identity | 不存在確認または義務保持 | 実Processの取消・競合完了・再入場 |
| `coord.docker-repair-handoff` | Sequence／Failure-Recovery | 現行の修復・再起動・回復参照とHost資源 | 先行処置を再発行せず、現在の状態を再確認して同じ回復義務を継続 | 古いsocketの残存、観測不能、確定していない作用の再発行、別操作の混入 | IT／ST | IT: Related 2 Blocks<br>ST: System/E2E | 操作と排他、Process／socket、Engineの状態、対象操作の保存確定 | 明示した処置の終了と資源の確認。観測不能なら同じ回復参照を保つ | 現行の実機停止・修復・再起動・再入場。廃止したRelease間の引継ぎは含めない |
| `coordinator.task-lifecycle` | Task詳細への投影 | Objective／Task | Task詳細参照 | Task詳細参照 | UT／IT | UT: Direct Boundary<br>IT: Adjacent 1 Block | Task詳細参照 | Task詳細参照 | Task詳細参照 |
| `coordinator-task.candidate-adoption` | Task詳細への投影 | 作業領域の明示マージ | Task詳細参照 | Task詳細参照 | IT | Related 2 Blocks | Task詳細参照 | Task詳細参照 | Task詳細参照 |
| `coordinator.acceptance-decision` | Task詳細への投影 | 明示受入判断 | Task詳細参照 | Task詳細参照 | UT／IT | Direct Boundary | Task詳細参照 | Task詳細参照 | Task詳細参照 |
| `coordinator.public-application` | Task詳細への投影 | 公開DTO | Task詳細参照 | Task詳細参照 | UT／IT | Adjacent 1 Block | Task詳細参照 | Task詳細参照 | Task詳細参照 |

## 現行実装との照合

現行Sourceと既存試験は本詳細設計の正式入力ではない。本設計候補を固定した後、成立済み能力を失わないよう`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類する。

担当責任者: Qual-Lab
最終更新日: 2026-12-15

## 1. 文書責務

本書は、Agent Organizationを実行するReference Runtimeとして、Coordinatorが依頼、Authority、Provider、候補、取消、回復および結果をどう接続するかを定義する。Role、Independent Review、Cost、Human Boundary等の上位原則は[Agent Organization](../../../04_Agent_Organization.md)、利用手順は[Workflow](../../../19_Workflows/01_Coordinator_Runtime.md)、具体的な利用者向け挙動は[振る舞い仕様](../../../05_SPEC/01_Behavior_Specification.md)が所有する。

実装は[40_Develop/coordinator](../../../40_Develop/coordinator)、検証義務は[検証設計](../../../07_Quality/03_Verification_Design.md)へ接続する。

## 2. 現行Profileと公開入口

### 内部ブロック図

`src`は公開入口の`index.ts`・`api.ts`と、責務別の`lifecycle/`だけで構成する。汎用の置場（`core/`、`security/`、`composition/`、`internal/`）や、撤去した`cli/`・`execution/`・`external-send/`・`storage/`は持たない。配置の経緯は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)で追跡し、本書を当時の配置の正本にしない。

| Source | 所有する責務 |
|---|---|
| `index.ts`・`api.ts` | 公開入口。必要な操作と検査だけを明示集約し、再export専用の中継を作らない |
| `lifecycle/capability.ts`・`types.ts` | リポジトリ環境の参照の発行（操作の形の検査と参照表）と共有の型。Host所在の検査・固定は`lifecycle/environment.ts`の`createRepositoryEnvironment`がDocker Isolationで行い、参照表はPlatformへ依存しない |
| `lifecycle/workspace.ts` | 分割試行の受付・起動・取消搬送・終了待機と、作業領域の取り出し役の評価 |
| `lifecycle/selection.ts` | 実行役の選定、Task計画、Provider Task Packet（追加通信先の読取りを含む）、Provider実行の準備 |
| `lifecycle/host.ts` | Host操作の作成・記録・回収、Process世代と終了不明時の停止、回復参照 |
| `lifecycle/environment.ts` | 診断（Doctor）、隔離Probe、Provider Homeの観測、Docker環境の修復・再起動と回復の調停 |
| `lifecycle/authentication.ts` | Provider認証・Home排他と認証回復記録 |
| `lifecycle/query.ts` | 回復記録とAI履歴の読取り専用照会 |
| `lifecycle/validation.ts` | 入力・結果の観測、認識済み機密の検査、相関IDと内容Hash |
| `lifecycle/execution-process.ts`・`retry.ts`・`work-review.ts` | 実行Processの観測、競合時の再試行、独立レビュー結果の読取り |

純粋な値取込みは実行モデル等の既存公開APIを使う。独立した手動検証は`tests/system/manual/`、試験と検証の専用補助は`tests/support/`が所有する。通常Runtimeはこれらへ依存しない。試験は下流Packageの公開入口だけを使う。例外は実環境の手動検証器4File（`tests/integration/provider-real-cli.contract.test.ts`、`tests/support/probe-verification.ts`、`tests/system/manual/verify-simulated-provider-failures.ts`、`tests/system/manual/verify-provider-real.ts`）に限り、EM・Coordinator Host・DI内部を同時に使うため下流の内部を参照する。一覧は`tests/integration/public-owner-boundary.contract.test.ts`の閉集合で固定する。保存方式・Protocol・Runtime所在はSource配置から変更しない。

CoordinatorはWorkspaceの選択・寿命・採否を新たに管理しない。GitのHEAD／Tree・前後同一性観測はVersion Controlが所有し、Coordinatorは利用側が組み立てたリポジトリ環境を通して使う。Coordinatorの40桁実行制限を汎用Git観測へ持ち込まない。

未接続のRoot保護Policy評価、合成Root観測、候補専用の `runtime_root_recovery`、Home Layout候補評価は提供しない。専用Homeは上位設定から所在を取得し、Nodeによる実体確認、Provider別／Repository横断のHome識別を行う。Doctorは独立DACL検証や未接続の回復保証を実装済みと表示しない。通常のRoot・Link・資源同一性の実観測、共通Lock、実RecoveryとCleanupは各現役Ownerが担当する。

選定の事前照合は `lifecycle/selection.ts`、Provider認証と認証回復記録は `lifecycle/authentication.ts` が所有する。自作Registry・Local許可元と独立Provider Authorityは提供せず、ユーザー／Role認可を新たに所有しない。実体・Root字句検査の存在だけでDocker Isolationへ新しいAPIを追加しない。認識済み機密の検査はCoordinatorの`lifecycle/validation.ts`が所有する。Workspace・送信範囲・実行入力・結果取込は同じ純粋検査を利用する。既知pattern・Path・文字列の検査を維持し、秘密値の保存・Credential管理・未知Secret不存在証明を追加しない。独立Trust評価器と汎用Trust Policy管理は現在の製品要求・開発残件から外す。導入時は既存Ownerの確認結果・公開根拠・未確認範囲を分けて人間が判断する。既存の内容同一性・認可・隔離・品質確認を維持し、一つの成功を全体信頼や実行許可へ広げない。Docker固有の隔離・起動・終了・資源回収はDocker Isolationが所有する。

Host・隔離Probeの資源記録はEMの同じ`host_operation`を正本とする。Coordinatorの`lifecycle/host.ts`は作成前Intent、Root／六子DirectoryのReceipt、現在の実Lockと実体照合、清掃前pending及び不存在後のterminalを接続する。`lifecycle/environment.ts`は明示回復・再起動で同じ操作の資源確認とHost回収を調停し、技術資源の観測・回収はExecutor／DIへ委譲する。旧Host Token・marker・独立Probe保存・Docker内Host複製へ戻らず、Stateが読めない場合は手動対応とする。

明示隔離試験の診断記録はTask進行状態ではなく単発の技術実行記録である。受動Doctorは一時Operationを作らず、明示隔離試験の作成・取消・回復・清掃と区別する。明示隔離試験と開発用の故障検証は同じ上位処理で発行前記録・実ID記録・完了待機・清掃を行う。Doctorは正式Executorを使い、固定の故障条件と期待診断は開発用スクリプトだけが所有する。実行の差し替えは内部の単一引数に限り、公開APIやCLIの入力には加えない。処置対応と検証義務は[解体計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#16-workspace診断folderの解体と実責務への分配)を参照する。

Taskの選定・計画は `lifecycle/selection.ts`、入力・結果の観測は `lifecycle/validation.ts` が所有する。単発TaskとObjective配下のTaskは、同じ試行開始処理を利用する。

内蔵相談の受付、文書投影、起動、結果公開は撤去した。相談の会話はMCPクライアントが所有し、Coordinatorはその会話を開始・保存しない。通常Taskの起動・回収と既存の技術回復は継続する。


編集Taskは、Repository確認からHost作成、選定・Task定義と改訂の固定、Reviewer向けの読取り投影、候補、作業指示、開始・取消・回収までの固定操作を直接呼ぶ。Host開始の記録可否・現在性・元失敗分類と、本番の取消待機上限は維持する。診断通知の失敗は実行結果に影響させない。開始と取消は同じ制御参照を持つ。故障注入、進行観測、試験用の短縮待機は試験に閉じ、本番では操作セットを受け渡さない。


元の終了応答を配送用の別結果へ詰め直さない。元のEffectと清掃確認を照合し、内容公開・既知拒否・観測不明を決める。実行例外は応答欠測として扱い、取消後のEffect可能性、回収不明、既知拒否を区別する。不正な観測型を成功や清掃確認済みに読み替えない。

単発TaskとObjective配下のTaskは、`lifecycle/workspace.ts` の分割試行で、元のExecutorの制御参照への取消搬送と、終了待機・監視解除を行う。技術通知は同じ作業領域・試行・回復参照に結び付き、取消の返値を資源回収の根拠にはしない。技術記録と回収は `lifecycle/environment.ts` などの所有者に委譲し、回収の確定と試行終端の保存を区別する。

公開入口はCoordinatorの `src/index.ts` だけとし、再export専用の中継は作らない。業務進行・判断と単発実行は同じパッケージ内の別責務であり、MCP・Workbenchは共通APIへ接続する。管理操作のCLIは `crdd-server` のサブコマンドが配送し、Task作成・実行は扱わない。実行処理からTask／Objectiveの管理へ逆依存せず、単一パッケージであることを実境界の検証完了とみなさない。

同入口は既存のProcess世代参照、回復参照の生成・照合、終了不明時の実行停止操作も公開する。Process安全状態は従来のHost Ownerが一つだけ保持する。時刻・識別子組立ては既存のNode.js利用へ接続する。指定した回復IDによる技術回復は元Rootの再観測を経て既存の具体回復Ownerへ直接接続し、Repository結合の転送AdapterやProject固有の回復Port型は持たない。これらの公開を新しい外部Transportや回復Authorityの発行へ拡張しない。

Dockerの技術回収と元の試行の終端保存は別の処置である。同じ回復参照・Task・試行・起動世代を照合し、回収済みでも試行の確定を確認できなければ別に表示する。技術記録の保存・整理は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)に従い、履歴や利用側別の受領を条件にしない。Rootや観測器を呼出し側から渡す新しい回復入口は設けない。

```text
Server（管理CLI・取り出し役） / Workbench
                   ↓ 公開API（リポジトリ環境を渡す）
               Coordinator
  ├─ Task / Review / Advice Mode
  ├─ 外部送信 / 実行許可 / Home・Mount
  ├─ 候補本体 / 現在状態 / 資源回復
  ├→ AI Adapter：Provider計画・出力変換
  ├→ 実行モデル：保存・回復の記録
  ├→ Docker Isolation・Executor・Lock：技術実行・排他
  ├→ リポジトリ環境：Serverが組み立てた観測・読取りと設定の値（Version Control・構成モデルをimportしない）
  └→ Execution Intelligence：下位実行事実

Coordinator ─×→ Server（Workbench・REST・MCP）
```

矢印は主要責務の接続であり、Source上の全importや実行順序を定義しない。各操作のAuthority・回収順序は後続節に従う。検証付き再起動は、選択Checkout／Packageの固定公開入口、必要Artifact同一性、現在の介入許可、実機停止、修復、再起動、Task回復までを同じRecovery Identityで検証して初めて完成とする。署名成功をこれらの根拠にしない。

現行Profileは`local_personal`である。利用可能な管理CLIは、`crdd-server` の次のサブコマンドの閉集合に限定する。

| command | 利用目的 | 主なEffect |
|---|---|---|
| `doctor` | 診断、Docker Task回復、Docker Desktop最終復旧 | 既定は観測。明示復旧だけ限定Effect |
| `capabilities --json` | 現行Profileと公開Capabilityの機械確認 | Effectなし |
| `recovery`、認証、`maintenance` | サーバー外での回復・資格確認・保守 | 選択した操作と認可に限る |

Local Personalは永続的なRuntime有効化状態、Platform Provisioningまたは事前Activation Recordを持たない。削除済みの有効化・無効化・準備commandは、parser、help、実装、互換shimまたは失敗専用入口として残さない。

利用者向けの安定入口は`template/tools/crdd-server.ts`である。管理操作は `crdd-server doctor|recovery|maintenance|auth|capabilities|help ...` として同じ改訂版のServer CLIが受け付け、Serverを起動せずにCoordinatorの正式APIを一回呼ぶ。オプションと終了値の意味は維持し、JSONの項目は現行の各操作の記述に従う。`crdd-server --help`・`-h`・引数なしはServerの意味のままとし、管理操作の一覧は `help` で表示する。実行依頼はサーバーへ送る。管理CLIは実行対象を推測・受付せず、REST・MCPへ公開しない。旧`template/tools/crdd-coordinator.ts`・`bin/coordinator.ts`・`src/cli/command.ts`は撤去した（判断H11）。

管理CLIはCoordinatorを呼ぶ前に、現在の作業ディレクトリからRootを確認してリポジトリ環境を組み立てる。保存領域を作り得る `doctor --isolation` と `maintenance repair` の新規開始では、その準備で `.crdd/` と `.crdd-tmp/` のローカル除外をRoot直下だけに効く行（`/.crdd/`・`/.crdd-tmp/`）として登録する。MCP Serverは独立入口から同じ下位・上位公開APIを利用する。

<a id="repository-environment"></a>

### リポジトリ環境

CoordinatorはVersion Control・構成モデル・文書モデルをimportしない。本番の依存はai-adapter、docker-isolation、execution-intelligence、execution-model、executor、lockに限る（判断H13）。利用側が組み立てたリポジトリ環境（`RepositoryEnvironment`）を受け取り、次の操作だけを使う。環境は `createRepositoryEnvironment` が発行する不透明な参照であり、偽造した参照からは操作を取得できない。Version Control・構成モデルの差替え層ではなく、Coordinatorが受け取る形を固定したものである。

| 操作 | 用途 |
|---|---|
| `observeRoot()` | 現在の検証済みRoot。呼出しごとに観測し、結果を保持しない |
| `observePlacement()` | 正規配置とlinked worktreeかどうか |
| `readRevision()`・`readSnapshot()` | Task定義と改訂の固定に使う改訂観測、診断のCommit・Tree |
| `readLocation(directory[, mode])` | 借用先の配置。前後2回の観測は呼出し側が維持する |
| `workspaceTreeDirectory(id)`・`assessWorkspace(id, purpose)` | 独立作業領域の作業ツリーと、受付・引渡し・起動直前の配置判定 |
| `readManifest(root)` | AI履歴に記録するProject IDと、受付・記録時のManifest内容Identityの照合 |
| `readNetworkPolicy(root)` | 各段のTask Packet発行時に読む追加通信先 |
| `readAiSelection(root)` | 試行の初期準備でのAI選択（Serverが構成モデルと技術カタログで検査済み） |
| `readExecutionIntelligenceConfig(root)`・`readCoordinatorConfig(root)` | AI履歴の保持日数（`execution-intelligence.json`）、独立レビューの周回上限（`coordinator.json`） |

設定の操作は、Coordinatorが渡したRootを呼出しごとに読み直し、結果を保持しない。読み・検査はServerが構成モデルで行い、Coordinatorの入力型へ変換して返す。不存在・不正・観測不能の区別と理由は構成モデルの結果と同じであり、発行されていない環境は従来のRoot観測不能と同じ拒否になる。呼出し位置・回数、ロック、回復ID、開示条件、失敗理由は、Version Control・構成モデルを直接呼んでいたときと同じとする。Coordinatorは `.crdd/`・`.crdd-tmp/` のローカル除外を登録しない。登録は書込みを伴う環境を利用側が用意するときに一度だけ行う。登録後に除外が消されてもCoordinatorは気づかない（受容した残存リスク）。

AI選択は、AI Adapterの技術適合とともに実行時の選定（`ExecutionSelection`）へ投影する。保持設定は履歴を保存・整理する操作にだけ渡し、通常の照会や履歴を使わない回復へ設定の拒否を広げない。保持日数の確認位置と固定は[実行モデルの保存境界](../execution-model/01_Architecture.md#保持設定)に従う。Host領域・AI履歴の保存先・保護Mount等の固定準備はCoordinator内に閉じ、利用側へ所在の一覧を公開しない。

### 2.1. 公開操作の対象と実装対応

Provider別の準備オブジェクトは組み立てず、Providerを引数に共通の同期準備を直接呼ぶ。準備専用二WeakMap、prepare後のconsume、未使用cancelは撤去する。技術入力の構築を開始・実資源取得と同一視せず、Claudeの作業量とCodexのSeccomp等の既存差分は保持する。

現在のTaskの開始・取消は、分割保存のTaskと試行を対象とする。内部の起動処理・試験用factoryを公開面へ追加しない。

| 公開する操作 | 現在のSymbol・境界 | 入力・結果とEffect |
|---|---|---|
| 先頭の評価 | `evaluateWorkspaceHead` | 検証済みリポジトリ、リポジトリ環境、作業領域ID、取消信号、保存済みの開始者を判定する関数 → `empty`・`waiting`・`deferred`・`advanced`・`ended`（終了したObjective ID）・`closed`（失敗理由と閉じた試行のTask ID・Attempt ID）、起動しなかった試行結果、又は起動した試行（対象・開始者・取消可否・元の完了）。一回の評価で記録を一つだけ進め、開始結果だけで終了・回収を判断しない。 |
| 試行取消 | 試行の取消と実行への取消通知 | 同じTaskと試行だけを指定する。実行中の試行の取消は、開始者本人に限らず同じリポジトリの書込み権限者が行える。取消先は参照・ディレクトリの実体・`repositoryId` で照合する。受付と実停止・資源回収・終端保存を区別する。 |
| Workspace成果の確認 | 上位が解決した作業Treeと一時Review投影 | Coordinatorは変更範囲とReview結果を返す。通常コミットのマージと領域終了は上位操作であり、旧Store APIは公開しない。 |
| 診断／exact回復 | 既存doctor・Task回復の意味操作 | 現在Repository・Runtime結合、exact参照、必要な介入承認 → 診断・資源終端または未解決。新しいProvider依頼を発行しない。 |
| 配布物の読取り検査 | 既存Manifest・閉包・Native検証は分解対象 | 必要なArtifact同一性確認は専門Ownerへ、正式配布の真正性は必要時のRelease検査へ分ける。検査結果から通常Runtime用の一回Capabilityを発行しない。 |
| 保存用Host排他 | `host-runtime/index.ts`から既存`acquireProjectStateKernelLock`を公開 | 上位が確認したRootのHash → 保持確認・解放handleまたはnull。既存OS名前空間と取消・終了確認を維持し、Project状態・履歴・業務Writerは読み込まない。HashをRoot確認やAuthorityへ昇格しない。 |

APIの具体的な型・呼出し点・利用側全数は棚卸しの関数単位対応へ接続する。通常入口の旧署名Gate引数・発行・消費は撤去済みだが、専用静的検査・任意署名Toolは物理撤去済みで、必要Artifact同一性の全体回帰とQA全数照合・実Provider境界はOPENであり、現在の内部関数が存在するだけで公開能力の完成としない。

<a id="coordinator-task-notification"></a>

### 2.2. Coordinator所有の通知と上位処置

| 通知の意味 | Coordinatorが保証する内容 | 上位の利用側が別に確認する内容 |
|---|---|---|
| 開始 | exact Operation・Task役割・Providerと、検証したProcess開始観測を結ぶ。要求発行・Handle返却とは区別する。 | 自分のAttempt・世代・Authorityへ結合し、上位状態を保存する。 |
| 終了 | Provider結果、Process終了、資源回収、Effect状態、一次失敗と後続失敗を区別する。 | 結果の相関・保存、統合・受入、Queueとslotの解除。 |
| 取消 | 同じ操作の要求受理と実停止・回収を区別する。登録と取消の間の競合を再観測する。 | 通知／Promise完了からcancelledや受入を推定しない。 |
| 通知失敗・遅延・重複 | 同じOperationの失敗として保持し、別操作へ付け替えない。終了後に新しいEffectを発行しない。 | 旧Attemptを更新しない。保存失敗と下位cleanup不明を別に残す。 |

通知型・ハンドラー登録はCoordinatorが所有する。下位から上位型をimportせず、公開要求へ用途限定のハンドラーを登録する。通知本文は秘密、生Provider出力、任意Path、Authorityを含めない。ハンドラーの完了を上位の耐久保存完了へ読み替えず、通知失敗で最初の失敗をcleanup理由へ上書きしない。汎用Event Busや新しい通知DBは追加しない。

開始通知は、ExecutorがProvider接続用Docker CLIの子プロセスの開始を観測した時点から搬送する。制御ハンドルの返却、コンテナ内AIの起動、要求の受理や外部作用の完了とは区別する。Taskごとの登録先へ渡し、共有の診断出力先を差し替えない。上位の登録操作と下位で生成した実行操作を区別し、元の呼出しと照合できるようにする。

初回Executor開始の登録ハンドラーを待機してから同じ実行を継続する。必要な処置は正常return前に完了させ、不成立は例外・拒否で伝える。保存Ownerが現在性・世代・CASと保存結果を検査し、下位へBooleanを返さない。通知例外は既存の開始観測失敗・取消・回収経路へ収束させる。取消監視はハンドラー待機より前に登録し、取消要求の返却で元の完了待機を切り離さない。同時・重複通知は同じ一回の保存Promiseへ結合し、Reviewerや是正Executorの開始で上位Taskの開始を二重保存しない。通知拒否後の最終joinも元completionを待ち、exact回復参照と技術回収結果を失わない。未登録のCoordinator単体利用は既存の実行契約を維持し、必要な登録は利用側が開始前に保証する。終端後・取消後の通知は拒否し、別の呼出しを更新しない。

| 通知 | 完了待ちと失敗時処置 | 処置Owner |
|---|---|---|
| 初回開始・Operation生成 | 必要処置を待ち、不成立では後続Effectを停止して既存回収へ進む | Task受付／実行進行のOwner。Operation生成では保存失敗時も取得済み参照を保持する |
| 選定・送信許可の案内表示 | 任意。未登録・同期例外・非同期拒否で実行結果を変更しない | 表示先。実行可否は元の認可・取消検査で別に判断する |
| Provider開始の表示・境界診断 | 任意。返却値を持たず、拒否Promiseも消費する。必要な開始保存とは区別する | 診断利用側。表示成功を開始保存の証拠にしない |

通知用の独立ACK、配送状態、RegistryやWorkerは追加しない。共有通知は既存Source内のinterfaceへ明示する。保存操作・現在Owner照会・権限判断は通常のAPIのままとし、通知へ改名しない。Source搬送と登録先保存・取消の局所反証は接続するが、全本番組立て・実Provider境界・保存方式切替の完了は別に確認する。

分割試行の結果は、元のExecutorの完了・資源回収と相関して同じ試行へ保存する。利用者は認可されたTask・試行の照会で確定結果を取得する。通知への応答や表示の完了を結果確定・受領の条件にしない。

分割試行のAI履歴は `prepareWorkAttemptAiHistory` が受付時のリポジトリ・Manifestに結び付けて準備し、試行の開始でGroup、各段の開始・終端保存の確定で実行を記録する。履歴の保存・通知は試行終端と別であり、記録の失敗を理由に試行結果を変えない。AI履歴の照会は分類済みの値・ID・数値だけを返す。

TaskのProvider準備は`prepareProviderAttempt`が同期処理として所有する。元操作・Homeを照合し、Taskの実行指示を一回消費してから固定計画と準備結果を組み立てる。Task検査や結果生成を汎用操作束で受け渡さない。同期準備後の開始・取消・回収はそれぞれ既存Ownerが所有する。

AI履歴の任意診断は発行だけを行い、診断の完了を試行の進行条件にしない。同期例外・即時拒否・後着拒否を診断側で処理し、状態更新や再送の理由にしない。出力はReporterが直列化し、書込み期限・監視解除・故障後停止を所有する。必須の開始・保存処置の完了待ちは維持する。これらは `activity-diagnostic.contract.test.ts` と `work-attempt-activity.contract.test.ts` で確認する。

旧Objective回復専用の標準エラー出力は撤去した。現行の回復結果と回復参照は正式な回復入口から受け取る。試行の段階・Provider境界の通知と、任意のAI履歴の記録失敗は、リポジトリ環境に明示された受動診断先だけに渡す。Coordinatorはモジュール読込み時に標準エラーを読まず、出力先を省略した場合にも補わない。通知の行形式、各書込みの5秒の期限、出力先の共有監視とその解除を維持し、診断や通知の完了を実行完了や回復の証拠にはしない。

通常の受動Lifecycle通知は同期発行・非待機とし、返却Promiseの拒否も捕捉する。通知の不成立で元Task・Effect・清掃を変更しない。表示通知の書込み期限はCoordinatorの `LIFECYCLE_NOTICE_TIMEOUT_MS`（5,000ms）が所有し、DIのProcess取消猶予から取得しない。同じ出力先を使う未完了の通知は `error` と `close` の監視を1組だけ共有する。出力先のエラーやクローズは待機中の全件を失敗にし、書込み完了・期限到達は該当する通知だけを終える。最後の通知で共有監視を外し、期限後に届いた書込み完了は無視する。

Docker隔離のHost所在も、起動側がDocker Isolationで初期化した設定から受け取る。試行の起動・各段階、見回りと回復、隔離診断・修復では、発行済みのリポジトリ環境に固定した値を使う。リポジトリを使わないProvider認証では、同じ設定を認証操作の入力として渡す。モジュール読込み時に所在を取得せず、設定欠測を推測で補わない。Docker処置を必要とする時点で既存の失敗経路を使い、保存済み結果の照会、Hostだけの回収、取消、同じ回復参照の条件は変えない。

Windowsでは、起動側が設定済みの `LOCALAPPDATA` を `desktop.userDataDirectory` として一度だけ設定に含める。欠測時はdesktop自体を省略し、通常の初期化の必須条件にしない。設定の検査・凍結はDocker隔離が所有し、操作中に親環境を再取得しない。Desktopの使用判断と再起動・修復の要求は上位に残し、設定だけで実操作を発行しない。LinuxはユーザーHomeだけを渡し（実機未検証）、Docker操作はExecutorが計画を作らない既存の拒否で記録・資源の発行前に止まる。macOSは初期化不能として停止する。

回復開始の`observeFailure`は任意診断である。回復開始は同期のままとし、停止時の一回通知で同期例外と非同期拒否を捕捉する。readyでは通知せず、診断先の未完了や後着拒否で元のnull／blocked／ready、取得済みexact回復参照、保存・Host要求を変更しない。同期prepareは同じFileで入力捕捉と固定理由への例外搬送を完結する。

### 2.3. Task操作の型・呼出し点と移管順序

現行の試行の型と呼出し点は[試行の公開操作](03_Task_Architecture.md#71-公開操作と現在のsymbolの移管)を参照する。Taskと試行のIDは対象の指定に使い、内部の制御参照や資源の回復参照とは区別する。開始結果と、元の完了・取消・資源回収の結果は別々に観測する。

初期移管計画時点の呼出し点の対応（旧CLI・Orchestrator・Platform Accessの配置を含む）は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)で追跡する。現在の単発TaskとObjective配下のTaskは、ServerのREST・MCPから同じ分割試行へ接続する。

呼出し順は、①検証済みRoot・要求・現在の用途別実行許可・固定入口と必要Artifact同一性、およびCoordinator所有の通知ハンドラーを確定して同じ開始呼出しへ渡す、②通知登録を検証した上でTaskを開始、③同じcontrolへ取消を結合、④用途限定の開始・終了通知を受ける、⑤元の`completion`と資源終端を確認、⑥上位が自身の結果を保存・読戻し、⑦通知／Signalを解除して公開結果を返す、とする。署名／Hash一致だけから許可を生成しない。開始前の取消は新Effectを発行せず、通知登録の不正は開始前に拒否し、開始後の通知処置失敗は取消と完了待機を行う。遅延・重複通知は同じAttemptの処置に限定し、保存失敗でProviderを再実行しない。

新しい公開型はCoordinator側の`types.ts`へ置き、開始結果・取消結果・終了結果・通知本文を区別する。型名の変更だけで結果fieldを削除せず、実装移管時に既存の相関条件を照合する。現在のTask関数Headerには外部Effectを持たない旨の記載があるが、本体は実行開始・取消を発行するため設計と一致しない。段階5では入口の移管と同時にHeaderを是正し、Header検査の成功だけを意味妥当性の証明としない。

この表はTask開始・取消の実Consumer集合の対応であり、Workspace候補、診断、任意配布検証と旧署名Gate撤去の全Symbol対応を代替しない。未署名通常入口の実装・本番接続・回帰・必要な実Provider E2Eは段階5〜7で確認する。任意配布署名は別の適用範囲で確認する。

### 2.4. 候補・診断・配布検証と旧署名Gateの公開境界

既存の内部exportをすべて公開APIへ昇格させない。利用側に必要な意味操作と、Coordinator内部だけで用いる保存・Authority部品を分ける。

| 既存Symbolと実利用側 | 再編後の境界 | 保持する意味・処置 |
|---|---|---|
| 旧Candidate Bundleの保存・読取り・公開・破棄・Store回復 | 専用API・実体・Native受付を撤去 | Worktreeの生成・観測・明示終了は上位とVersion Controlが所有する。Coordinatorは解決済み対象を借用し、Task完了でCommit・Merge・採用・Worktree削除を発行しない。 |
| `runDoctor`、`executeDockerRepair`：`crdd-server doctor`・`maintenance` | Coordinatorの診断／明示介入操作 | 読取り診断とDocker停止・再起動等のEffectを分ける。診断呼出しだけで修復を発行しない。各介入の承認・現在Scope・終了観測を保持する。 |
| 旧署名資格の発行 | API・状態とも撤去済み。現在の通常利用側なし | 現在認可・固定入口・必要Artifact同一性はそれぞれのOwnerで維持し、Hash Capabilityや常時成功の代替Gateを作らない。 |
| 旧署名資格の消費・失効 | 発行側と一体で撤去済み。現在の通常利用側なし | 用途別Grant・取消control等の現在の許可と失効は維持し、保存結果や任意配布署名から通常実行許可を復元しない。 |
| 旧Package検査・署名候補検証・Store testing factory | 専用APIは退役済み | 現行の固定入口・必要Artifact観測は各Ownerで維持し、任意Path検査や試験factoryを一般Task Authority入口へ追加しない。 |

Workbenchの画面・Principal受付はServer、Workspaceの登録・マージと成果受入の判断の保存は実行モデル、Git操作はVersion Controlが所有する。Coordinatorは候補の保存実体を持たず、候補内容の検証・一時Review投影だけを実行側に維持する。

ここで固定した操作の移管確認には、正常読取りだけでなく未許可対象、改訂不一致、保存確定失敗、応答喪失、破棄不能、回復参照不一致、Runtime検証拒否、Capability再消費を含める。Sourceの旧内部importがなくなることと、本番入口で同じ能力が成立することは別に確認する。

<a id="3-主実行シーケンス"></a>

## 3. 一般Taskの主シーケンス

```text
Task Request
  ↓ exact Schema・Repository・予算
選択Checkout・固定入口・必要な実行物の同一性確認（署名を実行許可にしない）
  ↓
選択ユーザー・Provider Home・Runtime Stateの観測
  ↓
Task定義と改訂の固定・Authority・Provider適格性
  ↓
Executor選定と理由の固定
  ↓
隔離Workspace・Docker Mount・Egress制約
  ↓
Executor
  ↓ structured result
Candidate検証
  ↓
Independent Reviewer
  ├ Pass → Result integration
  └ Finding → 同じExecutorへ一回限りの限定是正 → 再検証
  ↓
全Provider・Container・Mount・Lock・一時領域の回収
  ↓
構造化結果
```

各段階は前段の候補値をAuthorityへ自動昇格しない。Provider同士を直接spawnさせず、Coordinatorが各Processを独立して起動する。Provider出力、Credential、Host Pathまたは未検証候補をそのまま公開しない。

<a id="8-不変条件"></a>

## 4. 状態と遷移

| 状態 | 入口条件 | 次の状態 | 終了後条件 |
|---|---|---|---|
| `preflight` | exact request | `authorized`または`blocked` | Effect前拒否なら資源0 |
| `authorized` | package・Repository・送信・Authority成立 | `executing` | 未消費Capabilityを失効 |
| `executing` | Executor Capability消費 | `reviewing`、`cancelling`、`blocked` | 子ProcessとContainerを所有 |
| `reviewing` | 候補Identity固定 | `completed`、`remediating`、`blocked` | Reviewerは候補を書き換えない |
| `remediating` | 閉集合Finding、一回限り | `reviewing`または`blocked` | 元Scopeを拡張しない |
| `cancelling` | Human取消、timeout、owner loss | `cancelled`または`recovery_required` | 新Effectを停止し回収を待つ |
| `recovery_required` | cleanupまたはIdentity不明 | `recovered`または停止継続 | exact Recovery IDだけを受理 |
| `completed` | 結果とcleanupの両方が成立 | terminal | Canonical Repositoryは未変更 |

Provider成功だけで`completed`にしない。cleanup不明、候補Identity不明、Recovery競合またはEffect状態不明は、成功結果が存在してもfail closedにする。

<a id="4-資源所有"></a>
<a id="docker-cliの結果と子プロセスの所有"></a>

## 5. 資源所有

| 資源 | 所有者 | 取得 | 解放・確認 |
|---|---|---|---|
| Host Operation lock | Host supervisor | Operation開始前 | 所有する全子・Containerの停止確認後。通常Taskは専用Console readerを取得しない |
| Provider Home lock | Home session controller | Home観測後 | 対応Stage終了後 |
| Provider Home実体の観測 | CoordinatorのNode観測 | 同期準備前 | 非秘密のHome四値を直接搬送する。観測専用の許可token・期限・失効処理は持たない |
| Docker container/network | Docker process controller | Provider起動時 | `docker wait`／inspectと不存在確認 |
| 隔離Workspace | CoordinatorのWorkspace管理、Git資源はVersion Control | 隔離Workspaceの作成時 | Workspaceの明示終了。通常コミットのマージとは別の操作 |
| Console reader | 認証loginの対話境界（Docker隔離の対話子） | 通常Taskでは非取得。認証login等の必要な対話だけ | 対話Ownerがreader、pipe、childの終了を確認 |
| Recovery record | 対応Effect controller | Effect前に耐久化 | 復旧完了のread-back後だけ完了化 |

Executorを呼び出す前に、Coordinatorは操作の一時領域の所在を一回確認し、Executorへ渡す（`tmp` だけ）。操作ごとのフォルダ（旧 `.crdd/coordinator/<操作ID>/` と、その子の作業領域・Provider Home・投影・管理）は持たない。一時領域（コンテナの `/tmp`）の実体は、検証済みリポジトリ直下の `.crdd-tmp/tmp/<操作ID>/` に作り、これを操作のHost Rootとする。作業Treeを借用しない実行（認証・Probe等）は `/work` をマウントせず、Doctorの診断ProbeはHOMEを `/operation/tmp` に置き、書込みの確認は一時領域だけを対象とする。Directでは `/work`（リポジトリ全体）の中に見えるが、読取り専用で覆う `/work/.crdd` の下には置かないため、Codexのsandboxが `/tmp` 下に作るDirectoryを `/work` 側の同じ道筋へ読み替えても作成できる（[R1](../../../99_Roadmap/Changes/CHG-000082/change.md#r1-direct-codex-tmp)）。一時領域の実体の同一性（`tmpIdentity`）だけをHost回復記録へ保存し、作成失敗・通常清掃・回復・14日経過の整理の同じ清掃経路で、記録した実体と一致する場合だけ消す。操作Root・子領域の実体を持つ旧形式の記録は変換せず、確認不能として扱う。消えていれば消去済みとして扱い、別の実体・symlink・観測不能では消さずに止める。`.crdd-tmp` は信頼せず、レビュー用の作業領域の投影では秘密の検査から外し、覆わずに見せる。

`.git`・`.crdd` の保護はDocker標準の機能だけで行う。フォルダ（Directの `/work/.git`、`/work/.crdd`、子の `.git` フォルダ、レビュー役が遮蔽するフォルダ）は読取り専用の空tmpfsで覆い、ファイル（Isolationの作業Treeと子の `.git` ファイル）はそのファイル自身を読取り専用でbindし直す。後者のポインタ1行が見えることは利用者が受容した。レビュー役が遮蔽するファイルだけは、Coordinatorが操作の一時領域に作る一つの空ファイル（`reviewer-file-mask-<uuid>`）を読取り専用でbindする。Imageを使ったマスクやcontainerd image storeの要件は持たない。受容した残存リスク：編集役がサブモジュールの親フォルダを改名すると覆いは元のパスに残り、改名先から子の `.git` へ書き込める。v0.22では従来と同じ残存リスクとして受容し、挙動は変えない。下位へ所在や保存のReaderを渡さず、通常の清掃はDocker隔離のSessionが所有するReceiptだけを使う。Directoryの元実体の確認はDocker隔離の責務であり、上位の排他・保存通知内の版と記録の確認・明示取消は上位が維持する。

同じstream、handle、Processまたは一時Directoryを複数役割で共有しない。共有が避けられない場合は所有者、開始、終了、競合およびcleanup後条件を同じ設計・実装・試験へ結ぶ。

<a id="5-lock順序と解放窓"></a>

## 6. Lock順序

基本順序は次のとおりである。

```text
Host Operation
  → Provider Home
    → Runtime StateまたはDocker Recovery
```

逆順取得、待機中の未知lock削除、別OperationのRecovery ID流用を禁止する。取消は新規取得を止め、既に所有する内側資源から順に回収し、最後にHost Operation lockを解放する。

現在の回収担当はHost・Provider Homeの物理排他と、実行モデルの短期保存ロックを区別する。部分失敗時も取得済みの排他は逆順にすべて解放を試み、解放不明では後続処置を進めず一次失敗と区別する。保存途中の照合は[分割保存](../execution-model/03_Repository_Storage.md#分割保存)、資源の観測と回収は[Docker Isolation](../docker-isolation/01_Architecture.md)の契約を使う。保存上の純粋判定だけでは実資源の回収を確認したことにならない。

ロックFileの取得・所有照合・解放は共通Lockのwx方式を使い、取得の世代と業務上の世代を同一視しない。Owner不在の推定やPIDだけでロックを削除・奪取しない。名前・所在・保全の契約は[Lock設計](../lock/01_Architecture.md)に従う。

## 7. Authorityと外部送信

資源名・Label・Imageの技術文法は、Executorが生成・開始時に検査する。CoordinatorはDIの個別Identity validatorへ依存せず、同じ保存対象を実行モデルの既存の保存候補生成で検査する。候補をNative Home観測より前に構築し、不正Identity・重複資源名ではNative観測・耐久Intent保存へ進まない。Host／Repositoryの読取りがHome観測より前になるが、保存Writerの元版・現在性検査とHost開始前の再照合は維持する。

Taskの清掃候補の入力照合と回復結果の公開投影は`src/lifecycle/validation.ts`が所有する。上位の結果・参照相関を検査するだけで、Docker操作や処置の権限を発行しない。現在入場の保存状態は既存の回復処理が実行モデルを通じて観測する。Task回復IDの固定文法は実行モデルの`recovery/validation.ts`へ集約し、現在状態、CLI、回復Callerと結果公開が同じ公開解析を用いる。配置変更を理由に公開理由・DTO・ID文法・清掃条件を変更しない。

Repository読取り、外部送信、Provider起動、候補書込み、候補export、Docker復旧は別Authorityである。RoleはAuthorityを意味しない。

外部送信は認証・認可済みのRepository依頼と、Task定義と改訂の固定・照合を境界とする。Repository-localの外部送信方針（`external-send-policy.json`）はv0.22で撤去し、専用の送信同意、確認コード、永続同意、送信Grantも作成・消費しない。照合だけでは送信を許可しない。送信直前にServerが当該依頼の認可を再確認し、失効・取消・確認不能なら送信しない。Password、秘密鍵、Session Token、API Key等をPrompt・Packet・log・Provider投影へ含めない。API key課金fallbackと追加購入は非対応である。

費用上限の個別確認は、利用者が明示した場合または既存Policyの上限を超える場合だけ必要とする。通常速度を既定とし、高コストmodel／effortは難易度・Risk・判断影響から説明可能な場合だけ選ぶ。

### 7.1 最小信頼境界

Coordinator Runtimeは、正常に動作するOSの認証、Filesystem、Process、AppContainerおよび署名検証機能と、OSが認証した選択ローカル対話ユーザーを信頼計算基盤（Trusted Computing Base、TCB）として扱う。

- 通常Taskは、利用者が選択・許可したCheckout／Packageの固定公開入口から開始する。CRDD署名の有無を通常実行資格にしない。公式Publisher真正性を確認していない内容は、公式配布物と表示しない。
- Runtimeは外部Effect前に、現在の実行許可、Repository／Revisionと用途の拘束、必要なNative・CLI・Image・設定の同一性と用途限定条件を確認する。CRDD署名Manifestや署名由来の一回Capabilityを要求せず、Commit／HashをAuthorityの代替にしない。
- 別ローカルユーザー、Repository内容、Provider／Workerとその出力、Network入力、未検証artifact、未検証Authority／Revisionおよび呼出し元が渡したPathは信頼対象へ昇格しない。Identity差または判定情報不足では処置前にFail Closedとしなければならない（MUST）。

同一ローカルユーザー、machine Administrator／SYSTEM、kernel、OSまたはVerifierが悪意を持ち、起動前置換、検査回避、debugger、injection等によってTCB自体を破る攻撃への完全なtamper resistanceは保証対象外である。この対象外境界を、署名manifest、artifact／Provider／Repository／Revision Identity、Authority、Provider Home、Egress、隔離、Process Effectまたは終了確認の省略根拠にしてはならない（MUST NOT）。より強い耐性が必要な場合は、OS保護済みbootstrap、managed install root、実行制御またはhardware-backed trustを別のHardened／Managed変更として再評価する。

| 概念 | 所有者と扱い |
|---|---|
| 要求主体（Principal Identity） | 共有構成ではAccess Managementが認証・認可したユーザーID、単体の信頼されたローカル入口では対象RepositoryのGitメールに由来する `local.email.<user.emailの値>`。入口が確定し、Coordinatorは受け取った値を判断記録等へ伝播する |
| OS実行主体（Execution Identity） | 実際にFilesystem・Docker等を操作するOSアカウント・権限。技術Ownerが必要な範囲で確認し、要求主体へ読み替えない |

単体Serverはバージョン管理の `readGitUser()` で対象のGit設定を取得し、実行モデルの `createLocalPrincipalId()` で要求主体を組み立てる。メールの大小文字をそのまま保持し、OSユーザー・Home・Commit履歴・Author環境値から補完しない。未設定・不正・取得不能なら停止する。共有構成はGitメールへフォールバックしない。Coordinatorは主体の探索・補完・置換を行わず、同じOS実行主体で複数ユーザーの要求を処理し得るため両Identityの一致を要求しない。GitメールとID文字列は本人認証の証明ではなく、ローカル入口の前提を共有サーバーやRemote APIへ適用しない。値の検査は実行モデルの `isPrincipalId()` が所有し、同じメールは同じローカル主体、メール変更は別主体となる。既存記録を自動移行・再帰属しない。

受付済みの試行の起動直前の判定では、単体はGitのメールを読めることとリポジトリの一致だけを確かめ、現在のメールと保存済みの開始者の一致は求めない。試行の名義は保存済みの開始者を維持し、現在のメールは判定にだけ使う。メールを読めない場合と対象を確認できない場合は判定不能とする。

### 7.2 専用Provider Homeの観測

専用Provider Homeの配置選択と読取り専用観測はCoordinatorが所有する。基点は、Windowsでは上位設定の`LOCALAPPDATA`、Linuxでは`XDG_STATE_HOME`（未設定なら`$HOME/.local/state`）とし、固定`Qual-Lab/CRDD/ProviderHomes/{codex|claude}`を共通に使用して、Node.jsのPath・Directory実体を確認する。設定済みの`XDG_STATE_HOME`が正規化済みのPOSIX絶対Pathでない場合（空文字を含む）は既定値へ戻さず停止する。Linuxでは所在を大小文字を区別して完全一致で照合し、共有資源キーも大小文字を変えずに求める。作成時刻を返さないFilesystemでは同一性を確認できないため停止する。Linuxは未検証、macOSは候補を作らず停止する。SID／Token・厳密DACL・祖先Handle観測は撤去した。既存OS権限を運用前提とし、Nativeと同等の保護保証とはしない。

認証入口のHome観測拒否は、観測側が返す実Effectと回復分類を保持する。明示的なProcess Effectなし・回復不要の場合だけ清掃確認済みとし、Helperを起動しないNode観測へ旧Helperの終了確認を要求しない。不明・残存ありは清掃成功へ変換せず、認証開始後のLock・取消・資源回収の判定は変更しない。

専用Homeの観測では、非秘密のProvider・正規Home Path・物理実体のハッシュ・共有資源キーだけを内部へ返す。NodeでDirectory・リンク・Path・実体を照合し、旧Lockが残るか観測不能なら拒否する。Doctorの表示用方針には形式名や版を付けない。観測の成功はHome排他取得・認証成立・Process開始を意味しない。

**入力と取得**

- 呼出し元が渡したWindows絶対Pathは、Authorityを持たない字句候補に限る。
- 本番observerはProviderだけを受け、上位設定から所在を選ぶ。SID・ACL・Profile ID・Operation IDを所在解決へ混ぜない。
- 設定した基点はOSから独立証明した所在ではない。新旧Processは並走させず、未完了記録がある状態で基点を変更しない。

**結合条件**

observerはHomeのDirectory・非Link・正規Pathと、二回のdev／ino／birthtimeの一致を確認する。不明・Path差・実体差は修復せず停止する。Credential更新によるmtime／ctimeの変化をHome交換とは扱わない。所有者・DACL・別ユーザーのアクセス禁止は実行時に検証しない。Path確認と利用の間の非協調Processによる置換を原子的には排除しない。

**観測結果と内部搬送**

- 内部搬送はProvider、正規Home Path、非秘密の物理実体Hash、Provider＋正規所在から導く共有資源キーの四値とする。旧保護Hash・OS主体Hashへ代替値を補わず、資源キーを利用者Identityや認可へ読み替えない。
- 公開応答・診断へHome Path、SID、login LUID、ACL、Credential内容を返してはならない（MUST NOT）。内部の正規Home PathはExecutorの固定技術入力に限定して渡す。
- 子ProcessやNative Artifactは使用しない。単独検証スクリプトも同じNode観測条件・共有資源キーを使い、大小文字Pathを含む実Directory対照試験で本番との一致を確認する。
- 観測専用Capability・発行世代・期限・一回消費は持たない。観測値だけから認証・起動・回復の許可を生成せず、現在Operationと用途を準備Ownerが照合する。

observerはHome作成またはDACL修復を行わない。明示bootstrap Effect、回復、logout／revoke／削除は別Lifecycleとして再評価する。

### 7.3 Provider共通の認証確認・公式対話認証

正式APIは`getAuthenticationStatus({provider})`と`authenticateProvider({provider})`、CLIは`auth status <provider> [--json]`と`auth login <provider>`とする。loginの`--json`は実行前に64で拒否する。対話子が端末出力を共有するため、human loginのstdout全体をJSON-only契約とせず、通常対話と最後の固定結果表示を区別する。注意文はstderrへ表示する。公開要求にHome Path・CLI引数・認証値を含めない。AI AdapterがProvider別のargv・Offering・Origin・Home設定を所有し、Docker Isolationが固定技術計画とProcess・資源回収、Coordinatorが現在UserのHome観測・利用排他・結果分類・exact回復参照を接続する。

| 観点 | 状態確認 | 対話ログイン |
|---|---|---|
| 操作と対話 | 非対話。読取り目的でも隔離Container作成と技術記録は発生する | 人間の明示操作とstdin／stdout TTYが必要。秘密入力は公式CLIへ直接接続 |
| 固定資源 | Probe Container一件、`--network=none`、非root、root filesystemとHome mountは読取り専用 | 既存のlogin／probe／Proxy Containerと内部／Egress Networkの五資源 |
| 通信 | なし。未認証でもログインへ自動切替しない | Provider固定の限定Proxyだけ。Repository追加Allowlistを受け取らない |
| Provider仕様 | Codexは`login status`、Claudeは`auth status --json`。状態確認では終了0／1と正規の未ログイン出力を組み合わせて`unconfirmed`を返す。終了1だけから未認証を推定せず、未知出力・他の非0・起動失敗・Signal・終了欠測は観測不能 | Codexは`login --device-auth`、Claudeは`auth login --claudeai`。終了後に通信なしProbeで確認。非0は成功にしない |
| 結果 | `confirmed / unconfirmed / unknown`を区別する。正規の否定だけを未認証とする | 操作完了には認証確認、Process終了、回収・保存・Lock解放の確認が必要 |
| 非接続 | Repository、Workspace、Host既定Home、API key、別Provider Home、Task Packet | 同左 |

同じLogical Provider Homeの既存OS Kernel Lockで直列化する。各要求前の`in_flight`、Process closeと作成Receipt確定後の`idle`を耐久記録へ保持する。観測不能、所有差、実ID差は回収成功へ丸めず、同じexact回復参照を返す。構成差は実行前／診断とID欠測時の従来条件で扱い、元Receiptの完全実ID・名前・所有Labelが一致する回収を構成差だけで拒否しない。Docker CLIとNativeの既存同一性・環境・終了確認を省略しない。

状態確認の`completed`は「確認操作が完了した」意味であり、認証済みを意味しない。両Providerとも正規の未ログインは`authenticationStatus: unconfirmed`／`authenticationConfirmed: false`／`reason: provider_authentication_unconfirmed`とする。Provider固有の出力先・既知文面はAI Adapterが検査し、Codexの`Not logged in`と既存の固定read-only alias警告だけの組合せ、Claudeの`loggedIn:false`と空stderrを正規否定として扱う。未知の警告・故障説明は受理しない。CoordinatorはProvider別の出力条件を重複せず、終了0／1と共通三値を利用する。未認証から期限切れという原因までは推定しない。Process終了・取消・回収・保存・Lock解放の既存完了条件も満たした場合だけ`completed`を返し、Task実行やloginの認証成立条件へこの例外を適用しない。

認証のJSON結果は形式名や改訂番号を返さず、操作・状態・理由・回収の状態と回復参照を用いる。認証回復記録はOS管理Runtime Rootの`Recovery/provider-authentication/<provider>.<home-hash>.json`にProvider／Homeごとに一つ置く。Providerと操作、`provider-auth.<provider>.<action>.<home-hash>`、固定資源集合とReceipt、操作状態を保存する。項目集合と同一性で照合し、形式名・版欄・秘密値・Path・生出力は保存しない。余分な項目や照合できない途中版は保全し、認証の新規要求を出さない。

- 同操作のactive／idleは元資源を回収・不存在確認・settled保存後にだけ再入場できる。in-flightならDocker Effect 0で停止する。
- 別操作のactiveは新操作を開始せず、元操作のexact回復参照を返す。新操作の資源集合で旧操作を片付けない。
- settledかつidleからの切替は、同じHomeのfresh Lock下で旧正本文字列を再照合し、pendingへの排他的作成・flush、atomic replace、読戻しを経て新Intentを確定する。旧参照は新操作の回復Authorityにならない。これを電源断後の永続確定保証とは扱わない。
- pendingや正本の不一致・観測不能は自動削除せず停止する。記録を世代別に蓄積しない。

取消は後続要求を止め、実行OwnerのProcess終了と回収を待ってから結果を返す。未確認のProcessが残る場合はHome排他を解放しない。認証用URL、code、token、email、Home実Path、生出力を結果・log・Evidenceへ複製しない。入力を横取り・反響・自動再送せず、APIキーや別課金方式へfallbackしない。

認証操作は、元の回復記録の隣に管理領域を作らない（Docker CLIは固定の設定パスを使い、Executor・Docker隔離へ渡す所在もない）。回収の委譲直前と新規受付直前には、同じHome排他の保持を再確認する。旧版が記録の隣に残した `<provider>.<fullHomeHash>.management` 系の領域は、記録・途中版以外の同Provider項目として認識せず、受付を `provider_authentication_recovery_inventory_unknown` で止める。変換・採用・削除はせず、切替前に旧版の手順で棚卸しする。OS管理Runtime Rootの各段は、Node.jsでDirectory・非リンク・実体（dev・ino・作成時刻）を確認する。SID・DACL等の独立検証とは同等としない。

認証の明示取消はExecutorの取消理由を受け、上位で確認したHome排他の喪失と区別する。登録通知で各Commandのin_flight、Receipt、idleを順に保存し、保存失敗では次のEffectを止める。回収結果を受けてsettledとHome解放を別々に確認し、技術回収の成功だけを公開操作の成功にしない。Process終了が不明なら解放を発行しない。

旧Claude専用記録の移行は製品Readerへ持ち込まない。切替前にフロントAIが旧正本の真正不存在または既存Ownerによるsettledを確認し、active・in-flight・不明・保持②に該当する場合は新入口を実行しない。保持②と歴史Evidenceは移行対象外である。実装・合成試験と、固定Imageの実認証・人間確認は別に評価する。実認証は後続の承認境界であり、本節から実行許可を推定しない。

### 7.4 Provider Homeの観測と排他

Provider Homeは上位設定から所在を選び、Node.jsがDirectory・非Link・正規Path・実体を観測する。内部では`provider`、`providerHomeSourcePath`、`providerHomeIdentityHash`、`stableLogicalHomeBindingHash`の不変な四値を同期準備へ渡す。Home Mount Grant、観測／利用／完了のalias、専用Store、5分期限と10秒観測期限は持たない。

実際の共有Home利用はRepositoryをまたぐ同一資源キーのwx排他で防ぐ。Coordinatorの認証・再起動・回復も[Executorの公開入口](../executor/01_Architecture.md)で同じ排他要求を作成・取得する。通常の試行はExecutorが保持・解放し、認証・再起動・回復の保持と解放はそれぞれのCoordinator操作が担う。競合・観測不能・終了未確認では新しい利用を開始せず、同じexact回復参照を保持する。

Provider固有のOffering・OriginはAI Adapterの`getAuthenticationDefinition`を正本とする。完全選定はCoordinatorが固定し、Home四値とはProviderと現在Operationの実値で相関させる。Homeの観測値へモデル選定や任意の認可Scopeを組み込まない。

取消はTaskの現在Controlから元Executorへ配送し、DIの技術取消・終了・回収と実Home解放を待つ。技術結果からHome解放や耐久記録の確定を推定しない。再入場は保存した同じOperation・資源Snapshot・exact回復参照へ接続し、廃止したGrantやtokenを復元しない。

Taskの取消と回復保持時の試行終了は `lifecycle/environment.ts` の操作へ直接渡す。取消は元Controlと管理参照の両方を照合する。試行終了は元の回復参照・管理参照から同じExecutorへ依頼し、成立しなければ元の回復参照に記録済みのHome解放だけを確認する。この読取りを再回収の許可やHost回収・保存の完了とは扱わない。

Home四値は非秘密の実行構成であり、独立した認可証拠ではない。Dockerの実Mount・Process・CleanupはDIの技術結果で確認する。Home解放とHost復帰・耐久保存の成立は分け、未確認を成功へ補完しない。

### 7.5 公式Codex CLIの配布とTask試行

[Docker Isolationの静的資産](../docker-isolation/01_Architecture.md#隔離用の静的資産)が、公式Codex CLI・Code Mode Hostの実行時の版・パスと取得検証の入力を区別して所有する。Dockerイメージは公式実行物を配置し、Codex本体のビルド、起動・試験パッチ、専用リンカーを持たない。下位の読み取り用途は[AI Adapterの計画と結果契約](../ai-adapter/01_Architecture.md#72-実行取消失敗の接続)が所有する。

CoordinatorのTask準備には、分割試行の利用側 `coordinator` だけを受け付ける。Docker開始記録は同じ利用側と `isolated_task` を照合してから作る。Hostの新規作成はTaskとDoctorの疎通確認に限る。Workbenchの相談を開始する経路は持たず、相談の対話はMCPクライアントが所有する。既存の回復記録の読取りと元の資源の回収は別であり、新規作成の入口を使わない。

公開Taskの総合確認では、選ばれた公式実行物、標準入力、Docker隔離、結果・取消と所有資源の終了を観測する。配布と局所契約の確認を実Providerを使う総合確認へ換算しない。回復では元の記録と資源を照合し、配布の変更を理由に過去の回復記録を書き換えない。

## 8. Providerとモデル選定

Provider別のSchema・環境検査・内容Parser・エラー変換をCoordinatorで組み合わせない。選定は `resolveModelSelection`、技術計画は `planExecution`、実行・認証観測の解釈は `parseProviderResult` を使うAI Adapterの公開境界へ接続する。作業量の事前拒否は共通計画の拒否理由を使い、Effect・取消・Process終了・清掃と保存の相関はCoordinatorが判定する。固定値で利用可能性を合成しない。

`src/lifecycle/selection.ts`の同期prepareが、現在Operation・固定選定・役割・試行番号・Packet・観測Homeを一つの上位計画へ結合する。prepareは計画を直接返し、Prepared専用Store・Capability・consume／cancel・独自期限を持たない。実行の一回開始・取消・終了はExecutor、技術構成と回収はDIが所有する。

固定Dockerコマンドとbind Mount文字列は`40_Develop/docker-isolation/src/execution/plan.ts`へ単一化する。認証確認、内部／外向きNetwork、Proxy、Provider作成、起動の九コマンドとその順序、non-root・read-only・cap-drop・no-new-privileges、Reviewer Workspaceのreadonlyは同じ実体で保持する。Provider固有CLI・認証環境・init要求・Seccompの適用要否と期待Identityを記述として渡し、共通組立てでModelやAuthorityを再判断しない。組立てはDocker要求を発行せず、Prompt本文もargvへ入れない。実要求と終了後観測は既存Docker実行Ownerが保持する。

資源名とProxy用乱数の値検査は`40_Develop/docker-isolation/src/execution/plan.ts`へまとめる。呼出し側所有の乱数関数を使い、Buffer型と所定byte数を維持する。認証・Proxy・二Networkは同じsuffixへ、Provider Containerは固定Provider名とHome Identity Hash先頭16桁へ結合する。既存の64桁小文字hexと63文字上限を維持し、資源名やlabelだけを所有・不存在・削除Authorityの証明へ昇格しない。

Taskの準備入力の捕捉、回復参照の検査、実行指示の一回消費とProvider別計画の構成は`src/lifecycle/selection.ts`が所有する。疎通確認は別入口を使い、Coordinatorは相談用の実行指示を発行しない。Provider別の結果・Claude作業量・Codex Seccomp等の差を保持する。準備拒否は固定理由で返し、Docker要求を発行しない。

選定・操作・Mountと固定CLI計画の相関に必要な値は`src/lifecycle/selection.ts`で確認し、技術計画はExecutorが構成する。AI Adapterの二Provider固定記述を利用し、CodexのSeccomp・追加Proxy環境・認証Home・init要求とClaudeのModel／effort・作業量の差を保持する。Task以外の準備入力、異なる操作・完全選定・役割・試行番号・Provider、不正Mountや取得不能な構成を同期で拒否する。準備は計画構築のみで実Home排他を取得せず、独立Authorityや合成Mount回収を発行しない。

本番準備は現在Operation／作業領域の確認と既存Packet消費を直接呼ぶ。技術五項目を投影し、既存の所在・設定とNode.jsの乱数供給を`createExecutor`へ渡す。二Providerは同じ同期準備を使い、依存セット、準備候補Map、選定／Home許可tokenは作らない。故障を注入する差し替えは試験内だけに置く。

固定呼出し側は共通prepareの計画をそのまま開始Ownerへ渡す。prepareと開始の間に別の消費APIやawaitを挟まない。Packetの一回受付、Taskの現在Owner、実行Controlの一回開始・取消は別の責務として確認する。

AI選定は受付時のRepository設定Snapshotから確定する。実行（`executor`）と独立レビュー（`independent_reviewer`）の二役割の既定値、任意の作業分類と上書き、明示したExecutor選択を技術Catalogで検査し、完全な十項目（Provider、Model識別子と種別、Effort、用途、役割、作業分類、選定元、Catalog Identity、設定Identity）へ固定する。Frontからの逆Provider優先、Profile／Tier、隠れたfallback又は再選定は行わない。現在の利用可否や認可が不成立なら、別のModelへ差替えず停止する。

単発・Objectiveでは、設定モデルが同じ固定Catalogで検査・凍結した設定とIdentityをそのまま選定へ渡す。全設定の再検査・再Hashは行わない。選んだ候補は閉形式へ捕捉し、AI Adapterへ役割ごとに一度照会する。未検査の設定を受ける検証用経路と、選定後の受付・実行許可の検査は維持する。

完全選定は新規受付で同じ設定から確定し、再開時は保存Readerが検査した不変値を使う。事前照合はその選定を受け取り、現在のOperationとRepositoryの相関、およびAI Adapterでの技術適合だけを確認する。選定の再捕捉や再発行はせず、Providerの利用可否や認可の成立も表さない。Task全体の二役確認と試行の各段階での確認は別時点として区別する。Selection Grantの発行・消費・失効、30秒期限、人工IDと選定Hashによる借戻しは持たない。

一回の選定事前照合では同じ管理参照のHost実体確認を一度だけ行い、検証した操作IDで登録済みのRepository結合と現在のGit実体・改訂版を照合する。管理参照拒否とRepository観測不能の失敗分類は維持し、操作IDを後続の実行・結果公開・保存の現在性確認へ持ち越さない。

Taskの未消費Packetは失効APIの明示的な成功だけを終了確認へ採用する。参照を呼出前に局所解除し、一つの失効拒否・不明・例外で他の失効や必要な終了処理を飛ばさない。未確認は既存Process再利用禁止・清掃未確認と元exact回復参照へ結び、poison通知例外でも一次理由・記録を失わない。Home観測値自体には失効・完了証明を作らず、物理Home Leaseの解放をExecutorが確認する。

TaskのPacket発行には、受付で確定した選定と検査対象の本文を分けて渡す。発行時にProvider・役割・試行番号を照合して固定本文へ結合する。同期準備には発行済みPacketの使用参照と操作の管理参照を渡し、消費したPacketの選定だけを技術計画へ投影する。別のPacket、操作、Provider、役割・試行の不一致を拒否する。実本文・送信範囲の同一性を表すPacket Hashは維持し、選定のキー順も従来どおりに揃える。選定Hashを許可tokenとして搬送しない。Operation Identityには完全選定と試行番号を保存し、Owner喪失後は元Identityによる回収・終了だけとする。

Provider準備とTask Packetは、準備済み計画、Packetの発行・消費と外部処置が発行されない結果を直接確認する。試験だけが取得する説明用の契約値は実装に置かない。旧相談に由来する下位の資源記録の読取り・回復は、この準備から独立して扱う。

完全選定は上位の不変Planに保持し、Executorへ渡す時だけProvider・Model識別子・識別種別・Effort・用途の技術五項目へ投影する。完全値を別Mapへ登録して借り戻す処理、`selectionRecordId`・`selectionHash`は持たない。元Planの完全選定は[操作識別情報](#docker-operation-identity)に保持する。識別情報の成立を資源の終了・回収の根拠にしない。互換Reader・自動移行は設けない。

<a id="release-artifact-binding"></a>

## 9. 通常実行・追跡・正式配布の分離

### 開発計測とSource観測

Coordinatorは開発計測の専用Script・専用Session・Source観測を持たない。旧`scripts/benchmark.ts`は利用者入口のないまま残っていたため撤去した。性能の開発計測は[MCP Serverの手順](../../../19_Workflows/04_MCP_Server.md#http-apiとmcp-stdioの性能計測)を使う。経緯は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)で追跡する。

| 責務 | 現在採用した契約 | 所有しない保証 |
|---|---|---|
| 通常実行 | Coordinatorは現在の要求・送信許可、Repository／用途、選択Checkout／Packageと固定入口を確認し、Docker Isolationへ技術実行を依頼する。CRDD独自署名と署名Runtime Capabilityを必須にしない | 署名・Hash・Commitから実行許可を生成しない |
| 出所・同一性の追跡 | 選択したSourceの基準Commit／Tree、実際の作業Treeとの差、必要なCLI・Image・設定のIdentity／Hashを用途に応じて相関する。必要な元値との不一致・観測不能では当該Effect前に停止する | Hash一致からPublisher真正性、途中の変更不能、悪意ある同一OS利用者への完全防御を推定しない |
| 正式配布の真正性 | 必要な配布単位だけRelease／QA Ownerが評価する。署名機能の利用自体は任意で、v0.22通常Runtimeの完成Gateにしない | 通常Taskの一回Capability、Docker／Recovery Authorityを発行・失効しない |

署名済みReleaseを未署名として表示したり、未確認Publisherを真正と表示したりしない。必要な公式CLI／Imageの出所確認と実体検査は維持するが、CRDD独自署名Frameworkとは別の専門Ownerの責務であり、新しい組織Trust Policy Frameworkを追加しない。Coordinator専用機構に続き、2026-10-19に一般の`artifact-signing`も廃止した。正式配布の将来判断と現在の通常実行を分ける。

固定ワーカーの回復試験はCRDD署名を前提にしない。親の直接呼出しと内部子はリポジトリ作成前にNodeの対応版を確認し、既存の隔離・Host境界で試験する。結果の改訂3では`packageVerification: not_required`、`signatureRequired: false`を返す。結果JSONの契約IDと内部子の相関値は維持し、署名の証拠には使わない。[七シナリオの接続試験](../../../40_Develop/coordinator/tests/system/recovery-matrix.contract.test.ts)と、明示承認を得て行う実Dockerでの回復試験は別に扱う。

分割保存の手動検証も署名資格を要求しない。作業領域の検証スクリプトは指定された実行役・独立レビュー役の組合せを一つだけ実行し、Direct／Isolationそれぞれで試行結果、段階記録、回収、実行ソースの前後一致を確認する。組合せ間を自動で移行・再試行・集約しない。同一版の比較に用いるGit改訂と作業状態は、手順に従って別に照合する。ソースの観測は実行権限の証明ではなく、観測不能や失敗を終了・回収の成立へ読み替えない。

Task・Coordinatorは旧署名Gateの引数・発行・消費を持たず、通常実行に署名資格を要求しない。Processの片付け中・再利用禁止、現在の送信許可、Root／Revision、隔離・取消・回収は維持する。署名Capabilityの改名、常時trueの代替Gate、巨大閉包・全体コピー・署名準備状態を通常実行へ置かない。

署名・Manifest・Release chainを含む旧記録は歴史的根拠として当時のIdentityを保持する。Commit／Hashへの機械置換、現在Authorityへの流用、Runtime互換Readerは追加しない。移行・清掃はフロントAIが確認し、移行不能・未完了・現在相関不明では新Effect前に停止する。移行後の制御は現在のRoot・利用許可・Operation／Recovery相関と実資源観測へ接続する。

通常開発Gateは型・整形・Lint・現在のTraceabilityと、生存するProcess所有・private import・実行Artifact出所等の個別境界試験を維持する。全`scripts/**/*.ts`集合の固定AST／body SHA検査、専用の任意検査入口、`Legacy Verification Tools:`による通常回帰の除外は撤去した。維持する通常保証は現在のOwnerと試験へ対応付け、旧graph保証そのものを別Frameworkで再実装しない。通常回帰成功を正式配布の真正性検証や実Docker／Provider E2Eの成功へ読み替えない。

Local Personalの自作許可元は退役する。起動時は元の管理参照が現在の実Operationへ結合していることと、Provider・Mount・固定選定・Packetの相関を実行受付で直接確認する。署名、人工ID、内容Hash、cacheや更新期限を別の実行資格へ変換せず、新たな管理状態・排他・回復は追加しない。

現行のProvider Home観測は用途固定のNode.js処理で、非対応OS・不正Providerは実体の読取り前に拒否する。旧PAのBootstrap確認を実行経路へ接続しない。Node.jsの局所観測と、実Docker／Providerの成立は別に確認する。

公開MCP入口を起動する実Provider検証Toolは現行のリポジトリにない。実Providerの手動検証は[§13](#13-検証接続)のProviderの手動検証CLIを使う。

旧署名資格の発行・消費・失効は退役しており、新しい資格へ置き換えない。Taskの実行許可・外部送信許可は現在の入口で確認し、公式CLI・Imageの同一性検証は維持する。退役した専用API、スクリプト、固定構造の検査およびその根拠はGit履歴と変更記録で追跡する。

現行のレシピ・Provider設定・ビルド入力の照合値は、署名配布graphと独立した資産相関として維持する。準備手順は[Docker Isolationの設計](../docker-isolation/01_Architecture.md#隔離用の静的資産)を正本とし、Coordinatorには専用準備入口を置かない。資産同士の照合はDocker Isolationの`image-recipe.contract.test.ts`とAI Adapterの計画試験が所有し、Coordinatorの`isolation-assets.contract.test.ts`は公開計画と隔離構成の配置相関だけを照合する。これらを未知状態のEffect拒否、公式実行物の検証、実Buildまたは実Docker隔離の証明へ拡張しない。検証義務の限定範囲はQA-000006を正本とする。

### 廃止した専用署名方式

専用署名・準備コピー・Manifest昇格の実装、検証本文、利用入口は現行の契約・開発残件に含めない。当時の設計と結果はGit履歴と既存変更記録で追跡する。現在の内容同一性・認可・隔離・結果搬送・回復はそれぞれの既存Ownerが維持する。

実行先は対象リポジトリに属する元の作業領域に結び付ける。CRDD自身を対象にする場合と、CRDDをサブモジュールとして利用する親リポジトリを対象にする場合は区別する。

引渡しでは、リポジトリ環境の作業領域判定（Version Controlの配置の確認）が返した展開済みの子（相対パスと `.git` の種別）を、Docker隔離の保護マウントの対象として実行役へ渡す。Task開始の直前に子を展開・変更しない。子の扱いはDirectとIsolationで同じとし、[Version Controlの子の規則](../version-control/01_Architecture.md#workspace-submodule-rules)に従う。

- gitlinkどおりの子と版違いの子は、そのまま読取り専用で渡す。版違いの子を戻さない。
- 未コミットの子の追加・削除があれば、他の子の判定より先に `workspace_submodule_uncommitted` で止める。追加しただけの子には保護マウントが効かないためである。利用者がステージ・コミットするか取り消した後に開始し直す。
- 未展開の子があれば `workspace_submodule_unexpanded`、記録された版が手元にない子があれば `workspace_submodule_fetch_required` で止める。利用者が手動で展開または取得した後に開始し直す。

子の `.git` は、フォルダなら読取り専用の空tmpfs、ファイルならそのファイル自身の読取り専用bindで覆う。Host側に覆い用のファイルやディレクトリは作らない。子のリポジトリについて、Task開始・AIの読取り・表示の時点では本人の権限を確認しない。子の内容がリモートから持ち込まれる取得・追加・版の切替え・プル直後の子の自動取得でだけ、操作する人の資格情報で確認する（[Version Controlの取得](../version-control/01_Architecture.md#workspace-retrieval)）。

作業対象コミットから明示したファイルだけを読む場合は、許可されたファイルへ到達するGitツリーだけを処理する。対象またはその祖先がシンボリックリンク、gitlink、未対応の種類なら拒否する。投影外にサブモジュールがあるだけで読み取りを拒否せず、限定投影をgitlink配下の閲覧許可へ広げない。

Reviewerの遮蔽に使う作業ツリーの本文は、対象がリンクではない通常Fileと確認した後に開き、パスと開いたFileの同一性を本文の前後で確かめる。呼出側が照合した実体を渡した場合は、同じ実体かつ単一リンクに限定する。ホストに `O_NOFOLLOW` があれば開く際の末尾リンク拒否にも使い、この指定で拒否された対象を指定なしで開き直さない。指定を持たないホストではパスと実体の観測で拒否し、パス解決中に原子的にリンクを拒否できるとはみなさない。

<a id="task-result-transport"></a>
<a id="task-turn-budget"></a>

## 10. Provider実行と結果

Reviewerへの結果指示は、選択肢を一つの文字列へ連結した疑似値をJSON例として示さない。承認時と変更要求時の具体的な閉じたObject形を別々に示し、余分なkeyを禁止する。Provider CLIのSchema機能に既知の複合配列不具合がある経路では、Schema強制を成立済みと推定せず、通常JSON EnvelopeをCRDD所有Validatorで厳密検証する。拒否時は生Provider本文、未知key名、SummaryまたはFinding本文を公開せず、Top-level key、decision、summary、findings、個別findingおよびdecision整合のどの構造条件で停止したかだけを固定Reasonへ分類する。同じRole／Providerで一回成功したことを後続応答の形式保証へ昇格しない。

Provider CLIは固定Docker image、最小環境、専用Provider Home session、限定Egress、上限付きstdout／stderr、turn、時間およびProcess treeで実行する。親環境、Proxy、PATHまたは別Provider Credentialを無条件に継承しない。

Host上のDocker CLIは固定のインストール先からだけ取得し、Filesystem実体と必要Capabilityを確認する。通常TaskではDocker DesktopまたはDocker CLIの過去の特定Version、Hash、byte数との一致を実行条件にしない。TaskまたはRecoveryへの再入場ごとにCLI IdentityとHashを観測し、その一つのOperation内では同じ値を保持する。観測中または実行中の差替え、配置不一致または必要Capability不成立ではDocker Effect前に停止する。特定VersionとArtifactを固定するDocker Desktop修復PolicyはHost状態を変更する限定修復だけに用い、通常Taskの互換性判定または更新許可へ流用しない。

Docker CLIとDesktopプラグインの固定パス・実体・ハッシュは、[Docker Isolationの実行配置](../docker-isolation/01_Architecture.md)で確認する。発行元・署名の検証は行わない。操作内で一致していても、最初から置かれていた実行ファイルの真正性は証明しない。

Claudeの`--max-turns`は既存CLIの実行制限として維持し、Taskでは検証済み作業量から要求値を導出し計画上限16を超える要求は分割する。返却される`num_turns`を同じ単位とみなさず、正の安全整数の観測情報として保持するだけとし、要求値又は計画上限との比較で受理・拒否を決めない。観測はProvider・役割・要求上限・報告回数に限り、上限超過の判定fieldを作らない。CLIが上限到達又はその他の失敗を返す場合は成功にせず、Process終了・成功Envelope・回答Schemaの既存検査を維持する。Runtime所有のTimeout、出力量、取消とProcess停止・回収も維持する。Codexには存在を確認できない内部ターン上限を新設せず、`turn.completed`一件は内部往復数ではなく一依頼の終端として検査する。

Provider ProcessのLifecycleはTypeScriptが所有する。固定Digest image、exact Provider CLI versionおよび自動更新停止を管理対象依存として扱う。Shell、PATH、Host既定Home、Host CLIまたはAPI keyへfallbackしない。更新時はimage／CLI Identity、利用側、検証および復旧を再評価し、人間が有効化する。

Process、Workerまたは対話入力Readerの生成を所有する本番leafは、起動前提の確認、handle取得、取消登録、完了観測およびcleanup後条件を一つのLifecycleへ接続する。生成済みhandle以降の状態遷移を共通化する場合、専用の内部Lifecycle moduleへ閉じ、本番では対応するleafだけが利用する。内部Lifecycle moduleは、対象module、公開symbol、利用leaf、所有関数、引数の由来、事前に成立すべきhandle生成／観測、および結果を既存の終端cleanupへ渡す後続処理を一組として照合する。再export、動的import、別名import、関数値化、property経由または兄弟実装からの利用によって起動前提や実行targetの検証を迂回してはならない。試験は同じ状態機械を試験支援境界から利用できるが、本番用factoryや任意の生成関数を公開しない。取消listenerを登録した直後に取消状態を再確認し、生成と登録の間に発生した取消も通常の取消経路へ収束させる。終了、timeout、取消、出力上限および観測不能の全経路で、handle、listener、streamおよび関連資源の回収結果を確定し、未確認を成功へ畳まない。

上限付きプロセス（Bounded Process）は、固定argv、環境、入出力、時間および成果物Identityを制限した内部Process境界を指す。通常のProcess Adapterは、現在の用途別実行許可・固定入口・必要Artifact／Provider Identity、artifact／Provider Identity、Authority、Repository／Revision、Provider Home、Egress、隔離および終了確認を実装・検証するまでProcessを起動しない。入力Pathまたはhelper Processより前に`blocked`へ閉じる。上限付きProcessを、Root保護、Authority、CapabilityまたはEffectの成立へ流用しない。

Executorは上位が選んだDirectまたはIsolationの作業領域を編集する。Coordinatorは対象を借用するだけで、Workspaceの登録・検索・作成・Git統合・削除を所有しない。変更パスはExecutorの申告であり、実測した`changedPaths`は`null`（未観測）とする。`allowedPaths`は実行指示で、書込みACLや実測ではない。Directに既にあった未コミット変更も、実行による変更も、失敗・取消後に自動で戻さない。Git管理領域・内部状態の保護と技術資源の回収は既存Docker境界で維持する。

Reviewerへ渡す本文と作業領域の関係は[Taskの読取り境界](03_Task_Architecture.md#実行時の変更観測とreviewer読取り)を正本とする。Reviewerは選択済みWorkspaceを読み取り専用で参照する。独自容量・File数の上限は設けず、既知の機密は開始前に遮蔽する。必要な遮蔽や読取りの確認ができない場合は起動しない。Reviewerは参照した本文を指示や権限の根拠にしない。Reviewerが返す自由文もそのまま修正指示へ昇格させない。

一般Taskの検証Toolは自己生成する固定BaseのWorktreeを既存Version Controlで用意する。Toolだけが成果の実Byte・末尾LF・Hashと上位の明示終了を所有する。作成済み対象はTask結果の任意fieldから再構成せず、元UUIDを失敗・取消・結果欠測でも保持する。終端・技術回収・非再起動・未解決回復なし・元対象一致を共同確認できた場合だけ専用WorktreeとBranchを除去し、不明なら保持する。Task一次失敗、上位の作業領域回収失敗、Source終了観測を別に記録する。取消ACKだけを完了とせず、元completionとのjoin・Signal解除後に既存の固定Source範囲を再照合する。新Registry、共有State、Lock又はRecovery Frameworkは追加しない。

Provider実行とReviewer判定はE2Eの前に結合確認する。CodexとClaudeを実行役・レビュー役で相互に使い、役割ごとのツールと許可、標準入力、選択した作業領域の実変更と変更申告、実行コード・必要な実体・用途の対応、機密を除いた読取り投影、構造化判定、必要な是正と再レビュー、終了後の資源と結果保存を確認する。起動失敗、非ゼロ終了、時間切れ、取消、不正結果、申告の不一致、投影失敗、回収不明は個別の反例にする。通常回帰では代役を使い、実Providerでの確認とは区別する。生の応答は診断に残さず、最後のレビューの公開結果は[試行の結果保存](03_Task_Architecture.md#分割試行の独立レビュー)に従う。

CLI optionは個別の存在だけでなく、同時指定する全optionの組合せと実Workspace変更を固定Binaryの実境界で反証する。Codex Executorは、外側のDocker境界と固定CLIの内部bubblewrapを共同で成立させる。固定CLIには`--approve-for-me`を指定し、内部Sandboxを無効化しない。Dockerは非root user、read-only root、Capability全削除、限定Workspace mount、Network proxyおよび終了後資源不存在を所有する。Codex ExecutorとCodex ReviewerのContainerは、Moby既定seccompを基礎に`clone`、`clone3`、`mount`、`pivot_root`、`unshare`、`umount2`を追加許可し、`mknod`・`mknodat`の許可を外した用途拘束された固定profileを使用する。この追加集合は内部bubblewrapのnamespace構築に限定し、`seccomp=unconfined`または`CAP_SYS_ADMIN`へ拡張しない。内部SandboxはWorkspaceの許可範囲とProvider HomeのCommand非到達を所有する。profileのPath、byte長またはSHA-256が同じ操作で確認した必要Artifact Identityと一致しない場合はProvider Effect前に停止する。固定profileのPathと実体はDI planner内の非公開Resolverだけが観測する。AdapterのCommand生成とDocker Effect側のCommand再検証は同じ期待Identityから固定実物を再観測し、同一commandを要求する。上位へ固定Host Pathを返すAPIは持たない。既存Contextの清掃は元Owner・plan identityで照合し、新しいArtifact観測を条件にしない。ConsumerがPathまたはoption列を独自に再構成しない。Codex Reviewerは`approval_policy="never"`を維持し、Homeと通信を拒否する名前付き権限で読取り専用Workspaceの検索・読取りを行う。

固定Codex CLIの正常終了と構造化結果だけでは、書込みを試さなかった状態、拒否された状態、処理が完了した状態を区別できない。JSON Linesの実行通知から、コマンド実行とファイル変更の開始・完了・失敗・拒否の件数、終了コード、ツール系統、既知の失敗分類、ターン完了を診断に使う。コマンド本文、対象パス、生の通知・出力、Providerの応答本文は公開しない。この診断は作業ツリーの実差分に代わらない。Providerの申告と実際の編集の不一致を判別する補助に限る。CLI版または通知契約が変わる場合は再検証する。

<a id="7-cleanup依存順"></a>
<a id="22-docker-desktop最終復旧時の起動環境"></a>

## 11. 取消と回復

一回目のCtrl+C、timeoutまたはowner lossは取消要求であり、完了ではない。CoordinatorはProvider子孫、Container、network、Mount、候補およびlockの回収を依存の逆順で調整する。通常Taskは専用Console readerを取得しない。認証loginの対話資源は、その技術Owner（Docker隔離）の終了確認を維持する。二回目の割込みは回収を省略する許可ではない。

回収を直接観測できなければ、exact Recovery ID、`manualRecoveryRequired`、`processRestartRequired`および`effectStateUnknown`を保持して停止する。新しいProcessで同じRepository・選択ユーザー・配布Identityへ再結合できた場合だけ復旧を続ける。復旧後も元Taskを自動再開しない。

Docker Desktopの破損時は通常Taskと分離した最終復旧経路を使う。対象Process、固定artifact、mutex、耐久記録、Directory Identityおよび再開条件を確認する。親Directory renameはWindowsの限定最終手段であり、推測削除や無条件再起動を行わない。

### 通常回復の対象相関と排他

元のexact回復参照を確定できないHost残存を自動回収する製品機能は提供しない。対象・由来・非使用が不明な残存物を通常Recoveryの対象として推測せず、勝手に削除しない。

Docker資源の回収では、Coordinatorが回復対象の選定、現在Owner・権限・排他、保存と進行を所有し、期待値の構築・探索・照合・回収と短命configの処置はExecutorの公開二操作（`inspectResources`・`cleanupResources`）とDocker隔離へ委譲する。ID発見後は技術事実の同期通知を受け、Coordinatorがidentifiedの保存・読戻し・元版とOwnerの確認を完了してから戻る。未完了・Promiseの誤返却・保存失敗では削除へ進まず、削除直前にも現在Ownerを確認する。保存上の状態遷移はCoordinatorが所有し、下位が保存の状態名や命令を生成しない。回収は元の実ID・元の名前・所有Labelを基本とし、構成差だけを削除拒否の理由にしない。構成の返却は診断用であり永続保存しない。

初回資源Intentより前の切断は、実行モデルの厳密な未発行判定で技術資源の回収不要を確認する。Hostの相関、現在Ownerと元版、Host実体の回収・不存在は別に確認し、資源未発行だけでHost清掃・Home解放・Task終了を確定しない。最終の保存はHost回収と排他解放の確認後に行う。Server所有の中断試行の回収は[分割保存の試行と回復](#分割保存の試行と回復)に従う。

Hostの領域初期化の拒否と実行モデルの保存拒否は、それぞれの型のまま搬送する。公開結果・判断・AI履歴の診断は両者を明示的に捕捉し、元の理由、既知のEffectと観測不明、清掃確認、再試行可否と回復参照を保持する。ロック解放不明による後段停止も維持し、任意のObjectを擬似例外として受理しない。

### 共有回復記録Directoryの所有と初期化

複数TaskのHost回復記録を保持する共有Directoryは、Coordinatorの管理資源であり、一つのOperationの一時Rootではない。Operationの作成失敗・通常清掃・回復では共有Directoryを削除せず、対象Operationへ結合したRoot・marker等だけを処置する。共有Directoryの管理清掃を本経路へ暗黙に追加しない。

| 初期化状態 | 処置と結果の意味 |
|---|---|
| 既存Directoryのfresh検証成功 | 固定parent／child、実DirectoryとIdentityを確認して再利用する。既存markerの本文やHashから回復Tokenを発行しない。 |
| 未存在からmkdir成功、検証成功 | 共有管理資源として保持する。後続Operationが失敗しても共有Directoryはrollbackしない。 |
| mkdir呼出しがEEXIST | その通知だけを成功・由来・Authorityにせず、同じfreshな境界・実体・Identity検証へ戻る。別の観測や検証で生じたEEXISTを成功扱いしない。 |
| 初期観測不明、mkdir失敗、境界・Identity検証失敗 | `cleanupConfirmed:false`、`hostRecoveryId:null`を上位へ保持し、`manualRecoveryRequired:true`で停止する。Root／marker未作成とnamespace状態不明を分け、全Effect 0とは表示しない。 |

namespace初期化の失敗ではexact Token回復へ接続できない。Tokenを生成せず、Operatorによる共有Directory状態確認へ移送する。再入場は通常作成入口のfresh検証から行い、不明の間は停止する。自動retry、元Task再開または共有Directory削除は行わない。成功した共有Directoryの存在だけをOperation清掃の失敗にせず、Operation所有資源の終端と未解決のnamespace初期化失敗を区別する。

共有Directoryの再利用確認は、他Processの非使用やOSによるPath差替え防止を証明するものではない。対象Operationの処置は既存のexact参照・世代・排他条件に従う。

### Docker診断回復の対象相関

Docker診断回復は、exact TokenのRoot名から既存producerが発行したHost世代を純粋に導出し、対象Rootの最初の記録読取りより前にHost世代排他を取得する。Probe nonceをHost世代へ流用しない。取得後に元の記録を読み、埋め込まれたHost TokenのRoot名・nonceと照合し、差または不明ではDocker利用前に停止する。同じ排他能力をHost清掃へ渡し、取得済み排他を解放してから結果を返す。解放未確認では成功を返さず現在のexact参照と清掃未確認を保持する。

現行Task回復は対象のHost操作・Provider Homeの長期排他と、実行モデルの短期保存排他を使う。元版・exact ID・Ownerを再確認し、退役した旧controllerの一時解放・再取得を現在の経路へ戻さない。

#### Docker外部境界の結合単位

Taskの実行・資源回収、Docker Desktopの障害修復、検証付き再起動は、それぞれ発行条件と終端を持つ。Taskの回収失敗から障害修復や再起動を自動で発行しない。管理担当者が明示的に操作した場合も、元Taskの資源回収と結果確定には別の照合が必要である。

#### 障害修復の実行と保存

| 所有者 | 確認・処置 |
|---|---|
| Docker隔離 | [修復の技術接続](../docker-isolation/01_Architecture.md#修復machineの本番接続契約)が停止・退避・起動の発行と実観測を担当する。起動期限切れだけでは再起動せず、対象実体・停止・退避先などの条件がそろった場合に限り、同じ呼出しで限定処置へ進む。 |
| 実行モデル | [分割保存](../execution-model/03_Repository_Storage.md#分割保存)が同じ修復参照と保存版を照合し、処置前の意図、処置後の状態、保持・回収の判断を記録する。退避対象がない、全対象の回収が確定した、または保持の引渡しが確定した場合だけ完了を保存し、AI履歴を条件にしない。 |
| Coordinator | 現在の認可と呼出し元を照合し、技術側が返す状態を元の修復記録に保存する。初回保存とロックの解放が確認できなければ処置を発行しない。既発行か結果が不明なら元の回復参照を保全し、再発行しない。 |

旧形式の修復記録を現行Runtimeで読み替えたり、署名版をまたぐ引継ぎ記録を追加したりしない。当時の状態表と引継ぎ図は[切替前の設計](https://github.com/qual-lab/CRDD/blob/a6dd7e8c17158dc0633e49f866caac72ed914064/06_Architecture/Details/coordinator/01_Architecture.md#docker外部境界の結合単位)で参照できる。切替時は[運用手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

### 正常復帰後の検証付き再起動

障害修復と検証付き再起動は別の管理操作である。以下は旧方式から引き継いだ保証と退役した機構を区別するための対応表であり、旧方式の検証記録は現行経路の成立証明にしない。

| 基準方式の保証・仕組み | 再編後の処置 | 検証義務 |
|---|---|---|
| Taskに結合した要求・資源Identity、一次失敗、回収未確認 | 同じ操作のHost・Docker・試行の記録へ結合し、回収・終端の判断まで保持する。観測不能は成功へ変更しない。 | 技術回収は`ERB-IT-003`／`ERB-IT-004`、公開Serverと保存の接続は`PRL-IT-012`／`PRL-IT-013`。 |
| 停止・再起動の実要求と実観測、影響する現在Ownerの排他、起動待機と参考計測 | 人間が必要な再起動を承認した場合の限定介入として維持する。現在の対象集合を再観測し、終了済み履歴との一覧完全一致を許可条件にしない。 | `ERB-IT-014`の技術・保存境界。合成試験だけで実Docker再起動の成立を示さない。 |
| 既知socket障害の二領域退避と対象実体・停止の観測 | Taskの通常回復から自動発火しない。明示的な障害修復で、Docker隔離の現在の停止・対象実体・退避条件を確認できた場合だけ実施する。 | `ERB-ST-009`、`ERB-IT-014` |
| 旧Release原記録の採用、別Session／Releaseへのhandoff、旧Continuationの追記 | 新Runtimeの要求から除外する。フロントAIが停止・現在資源・未解決参照・保全対象を確認して旧形式を処置し、新形式を初期化する。Runtimeは旧形式を探索・採用しない。 | 旧`ERB-ST-011`／`ERB-IT-012`は移行元履歴。新方式の再入場は`ERB-IT-003`／`PRL-IT-013`。 |
| 再起動後の旧Task実行再開・Container再利用 | 行わない。回収・限定終了と新しい試行の開始を分け、再送、候補採用、Commit／Pushを暗黙発行しない。 | `ERB-IT-003`の回収と`PRL-ST-004`の公開側の再入場。 |

Docker修復の技術実行が返した最終観測と初回の結果は、すでに起きた事実として[実行モデルの保存境界](../execution-model/03_Repository_Storage.md)へ渡す。HEADが変わっても元の保存先と回復参照を照合して記録する。記録できたことは、追加の処置や履歴・終了の確定を許さない。それらの確認に失敗した場合は、結果の保存確認と全体の未完了を分けて返す。

この表は保証と検証の対応であり、実機での合否を示さない。現在のServer経路の取消・中断は[共通実行Ownerの配置追従](../../../07_Quality/Definitions/QA-000003/quality_definition.md#共通実行ownerの配置追従)に従う。撤去したTask CLIの観測、未接続のSnapshot、観測不能な一覧は、現在の回復完了の根拠にしない。

エンジンが応答しても、コンテナ作成の結果を確認できず、停止の証拠が必要な場合がある。その場合の検証付き再起動は[管理CLI](../../../19_Workflows/01_Coordinator_Runtime.md#docker-restart-system-preconditions)から明示的に要求する。再起動の成功は、元の試行の回収や終端の成功ではない。

| 責務 | 障害修復 | 検証付き再起動 |
|---|---|---|
| 発火 | 既知のDocker Desktop障害 | 元のDocker回復参照に結合した未解決の技術記録と現在の対象集合を確認し、停止の証拠が必要なときに明示要求する。コンテナ作成の結果不明はその一例 |
| 正常Engine | 正常稼働と対象の実体を確認できた場合、停止・退避・起動は発行せず、処置不要を記録できる | 必要な対象・権限・排他を確認した場合だけ開始候補 |
| Filesystem | 障害時のrun退避を所有 | runの退避・削除を行わない。保護された復旧記録だけを所有 |
| 停止根拠 | 修復記録とDocker隔離の停止・対象実体の観測 | 作成要求より後の旧実行主体の停止完了と、後続起動を順序付きで記録 |
| Taskの完了 | 別のTask復旧が判定 | 別のTask復旧が判定。再起動成功だけでは完了しない |

#### 実行と回復の全体図

以下は責務間の接続を示す。障害修復・検証付き再起動を行った場合も、元の試行の再実行は行わない。

```text
試行の実行 ── 回収・終端保存を確認できた → 試行の結果
     └─ 資源残存・観測不能 → 元の回復参照を保全
                                ↓ 同じ参照で回復を要求
                           現在の認可・記録・実資源を照合
                                ├─ 不成立・不明 → 元の参照を保全
                                └─ 回収済み → 試行の終端は別に確定

管理担当者の明示要求 → 障害修復または検証付き再起動
                       └─ 停止・起動の確定結果を記録
                          （元の試行の回復時に必要な根拠として照合）
```

#### Host記録の読取り所在と現在操作

Host Intentは実Directory作成前からEMへ保存し、Docker開始は同じ操作IDの現在Host記録がactiveである場合だけ受理する。技術要求前の終了は未開始・未送信・共有書込み未発行、旧Owner無効、資源の正式未要求及び再起動終結を個別に照合する。保存済みという事実を外部Effectの不在や清掃済みへ読み替えず、元の回復参照を保持する。

再起動結果が既知の失敗として確定した場合は、再起動の記録を変更せず、同じ回復参照の技術回収を継続する。未発行の元操作は元のHostだけを回収し、試行の終端は変更しない。再起動の結果または再起動側の回収が未確定な場合、この回収は進めない。

Host清掃は同じ記録・Rootの実体・物理ロックを確認し、子Dockerの資源終結、Homeの論理解放、元の実行権限の停止、再起動の確定を条件とする。着手を保存してからRoot（操作の一時領域）を削除し、明示不存在を確認して終端を保存する。Rootは使い捨ての一時領域なので、着手の保存後に消えていれば、移動されていても消去済みとして終端する（移動先は回復処理の対象外）。別の実体・symlink・観測不能では消さずに止める。

着手の保存前に拒否された場合は元のHostと記録を保つ。着手と短期ロック解放が確定し、同じRootが残る場合は同じ回復参照で清掃を続けられる。Host単独回復で終端の途中版だけが残ったときは、明示CLIで同じ回復参照を使い、その途中版だけを確定できる。元版・途中版の実体、同じ試行と改訂、元Hostの物理排他、現在認可と取消、Docker開始記録の不存在、今回確認した親領域の下での元Rootの明示不存在を照合する。清掃を繰り返さず、途中版がない不在・所在や回収が不明な場合は成功へ補完しない。

Docker回復IDでの明示再開も、未発行の無効化または発行済み資源の解放が確定していれば、同じHostの終端途中版を確定できる。Host物理、Home物理、短期Hostの順で取得し、失敗時も逆順で解放を試みる。未発行は同HostのDocker記録一件、発行済みは同じ試行で閉鎖済みの別段階を含めた元の版を照合する。確定したHost版と元のDocker版が一致した場合だけ、それぞれのDocker終端保存へ進む。Docker起動・資源回収・Host削除を再発行せず、通常照会は途中版を確定しない。

現在操作のfresh回復Ownerは、検証済みRepository・exact操作・元本文へ結合し、共通LockのHost世代とHomeの排他を順序取得する。Host世代は実発行した私有参照と同じ操作ID・Root Receipt・保持Lockの生存を共同確認する。取得直後と各Writer直前に現在性と元版を照合し、部分失敗では取得済み排他を逆順で解放する。新しい共有Registryや永続Ownerは設けない。

Host清掃が中断した場合は、元のHost記録の `cleanup` と同じ親の下にあるRootの実体を確認する。保存途中・観測不能を成功へ読み替えず、同じ操作と回復参照を保全する。Rootの所在や読取り結果だけで清掃権限を発行しない。

現行の技術終端は元のHost・Docker記録と保存版を照合して確定する。AI履歴の保存とは独立し、終端保存の確認だけで、回収の実境界や公開入口全体の成立を主張しない。

#### 技術回復と試行のAI履歴

技術回復は分割保存の元回復IDと、Host・Docker・試行に保存した状態を照合する。履歴から清掃・終了・再実行の可否を推定しない。作業領域の実行を照会する場合は、同じTaskと試行を指定する。

確定した試行のAI履歴は、[実行知](../execution-intelligence/01_Architecture.md)の履歴に任意で記録する。履歴書込みの失敗は診断に残し、試行の終端や回復結果を変更しない。旧単一保存の回復履歴を公開操作から書き込む入口は撤去した。

#### 保存途中と出版済み状態の再観測

途中版を確定できるのは、同じ回復参照で明示的に再入場し、元版・候補・記録の実体・認可を[保存設計](../execution-model/03_Repository_Storage.md#分割保存)に従って確認できた場合だけである。確定済みの同じ結果は書き直さない。通常照会は途中版を確定せず、読取り不能を不存在へ読み替えない。権限の失効・置換の観測不能・ロック解放不明では、追加の処置を発行せず、同じ回復参照を内部で保全する。AI履歴はこれらの条件に含めない。

#### 再起動要求の現在状態と下位の短命状態

Coordinatorは元の回復参照と対象全体のDocker・Hostの保存版を確認し、対象のHost・Provider Homeの排他を取得する。発行前に[分割保存の再起動受付](../execution-model/03_Repository_Storage.md#分割保存)で同じ要求と対象集合を記録する。受付時の短期ロックと外側の物理排他を区別し、Dockerの停止・起動を待つ間に保存ロックを保持し続けない。

下位の停止・起動、Engine観測、補助プロセスの終了と回収は[Docker Isolation](../docker-isolation/01_Architecture.md)が担当する。上位では要求の発行前、受付、最終結果、回収、保存確認と排他の解放を区別する。下位の終了通知だけでは再起動を完了にしない。初回の発行前記録を確定できなければDockerへ要求せず、発行または結果が不明な要求は再発行しない。現在のEngine応答から過去の再起動成功を推定しない。

再起動はDocker隔離の公開入口 `restartDockerEnvironment` を使う。発行前に短期排他の解放を確認できなかった要求は、同じ処理内で再起動の発行を許可しない。利用側には元の回復参照と後片付けの結果を既存の形式で返し、ロック世代や保存段階を再取得する専用の照会口は設けない。同じ回復IDの途中版や印の処置が必要な場合は、現在の認可のもとで保存だけを回復して停止する。対象の現行記録を確認できなければ再起動しない。環境の読取り（`captureIsolationSettings`・`describeIsolationConfiguration`）・起動（`startDockerEnvironment`）・再起動はDocker隔離の公開入口へ、認証の技術処理と固定Directoryの処置（`createExecutor`・`inspectResources`・`cleanupResources`）は[Executorの窓口](../executor/01_Architecture.md#host実行環境の窓口)へ接続し、実行モデルの保存ロックはリポジトリ単位でHost全体を排他しない。

元の対象集合と保存版に一致する同じ回復参照で、既存の途中版を確認できる場合だけ再入場する。再起動の終端を、元の試行の終了・再実行、送信、Git操作の許可に使わない。旧単一保存・署名方式の検証記録は[切替の変更計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md#legacy-snapshot-storage)と基準版の設計に残し、現行では読み込まない。機能の成立範囲は実Dockerの未検証範囲と区別する。

<a id="14-consoletask内部搬送回収の実装契約"></a>

### 現在状態と履歴を分ける縮小設計

定義、試行、待機行列、技術回復の配置と記録の契約は[実行モデルの分割保存](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。Coordinatorは実行・取消・回収を調停し、判断待ちやGit・Provider・Dockerの処置中に保存用の短期ロックを保持し続けない。

<a id="現在状態snapshotの構造"></a>

#### 現在の技術記録

| 対象 | 所有する内容 | Coordinatorが確認すること |
|---|---|---|
| Taskの試行 | 試行、実際の作業領域、引渡し世代と終端結果 | 同じ作業領域・Task・試行・起動世代であること。異なる世代の通知で終端しない。 |
| Host | 操作に結び付く作成意図、実体の受領、清掃状態 | 記録の存在だけを、資源の現存・不存在や処置の許可に読み替えない。 |
| Docker・修復 | 操作の識別情報、資源ごとの発行と観測、一次失敗、技術終端 | 発行前に意図を保存し、受領と回収観測を同じ操作へ結ぶ。一次失敗は清掃結果で上書きしない。 |

初回のDocker操作は先に保存した同じ操作のHost記録に結ぶ。通常実行では資源要求の前に発行の意図を保存し、要求・実IDの受領・回収観測を区別する。実IDがないことを未発行とみなさない。修復の終端では下位の九処置の確認済み／明示不要を照合し、未観測を不要とみなさない。修復記録をTaskの技術回復として扱わない。

<a id="終了履歴の導出と現在状態の整理"></a>

#### 技術終端とAI履歴

技術終端とTask結果保存は別の処置である。元の資源の回収、Homeの解放、Hostの清掃、書込み確定またはロック解放のいずれかが不明なら、同じ回復参照を保全する。過去の発行や外部送信の観測不明を成功または未発行に読み替えない。

AI履歴は[実行知](../execution-intelligence/01_Architecture.md#計測と状態)が所有し、照会・表示に使う。技術記録に要約や履歴の確認状態を持たせず、履歴の有無・書込み成否を終端や再起動の根拠にしない。終了が確定した技術記録の整理は、[技術記録の保持規則](../execution-model/03_Repository_Storage.md#分割保存)に従い、AI履歴の保持と分ける。

<a id="docker-operation-identity"></a>

#### Docker実行の操作識別情報

保存する固定操作情報は版欄を持たない。必須項目は `operationNonce`・`provider`・`consumer`・`operationId`・`executionSelection`・`taskAttempt`・`stableLogicalHomeBindingHash`・`providerHomeIdentityHash`・`repositoryBinding`・`ownershipLabel`・`operationMode`・`workspaceMountMode` で、条件付きで `workspaceProtected`／`workspaceProtection` と `recoveryCorrelationId` を保持する。HostのIntent・Receiptは同じ `operationId` の `host_operation` を参照し、固定操作情報へHost本文・Token・Pathを複製しない。選択ユーザー、五資源の名前・Imageと実IDも重複保存せず、実資源はResourceSnapshotと資源Book、Homeの排他はExecutorが所有する。公開するDocker回復参照は `docker-task.<操作UUID>` とする。名前による絞り込みは[実行モデルの保存設計](../execution-model/03_Repository_Storage.md#分割保存)に従い、照合では固定操作情報と現在のリポジトリの結合、完全なHomeハッシュを検査する。回復参照、リポジトリやHomeのハッシュから認可・保護・解放を推定しない。

`encodeDockerOperationIdentity` は、現在のリポジトリの結合、元の操作ID、固定した選定とProvider Homeの相関から固定操作情報を組み立てる。版を示す項目は加えない。Hostは同じ操作IDの実行モデルの記録を参照し、Token・Host本文・Pathを複製しない。記録受付は再照合したリポジトリに対してだけ行う。この関数は、保存・Homeの排他取得・Docker要求を発行しない。

#### 更新・中断後の再入場

保存の再入場は、同じリポジトリ、対象、元版、途中候補と回復参照に限る。確定済みの同じ更新では版を進めない。別の候補、実体の差、観測不能を新規受付や成功にせず、既存の記録を保全する。回復の参照や保存値だけで処置の権限を復元したり、外部実行を再発行したりしない。

確定結果の再照会、技術記録の回収、同じ試行の終端確定は別の処置とする。別プロセスからの回復は元の記録と現在の資源を照合し、現在の認可で許可された結果だけを返す。通常の保存からAI履歴を参照しない。


#### Task関連有無と資源回収の分離

資源回収、技術記録の終端、試行結果の保存、結果の表示は別々に確認する。試行との相関は現在の保存記録で確認し、利用側名や表示・既読の応答を回収・削除の根拠にしない。AI履歴の成功・欠落も、試行を終端できるかどうかを決めない。

通常の試行では、`finishWorkDockerStageResources` が同じ段の元の完了結果に結び付いたProvider Homeの解放を確定する。次の段へ進む場合はHostを維持する。試行を閉じるときは、`finishWorkDockerResources` が元の段の連鎖と最新の解放済み状態を照合し、同じHostを回収してから各段のDocker終端を保存する。別の試行、複製した完了結果、元の段や回収の確認不能では終端に進まない。Docker記録に保存する `lease: released` と `execution.ownerEffect: disabled` は回収結果を照合するための状態であり、試行の成功を単独では証明しない。

技術終端の証拠がそろった後に、元の試行結果を確定する。取消や中断で回収・保存・解放が確認できなければ、元の記録と回復参照を保全する。保存済みの終端を巻き戻さず、再照会で回収や外部実行を再発行しない。回復参照は現在認可された利用側にだけ返す。

新しいTaskの開始識別情報は、単発・Objective配下のTask、実行・レビュー・是正のどの場合も利用側を `coordinator` に固定する。計画準備と開始記録の入口で照合し、欠落・未知値・別用途をHost観測や記録の発行前に拒否する。実操作・試行の相関・Home・Host・資源名・nonceから元の処置を結び付ける。管理CLIのDocker修復が使う `coordinator_cli` は修復記録の識別であり、Task準備に流用しない。既存記録の読み取りは新規開始の条件では判定し直さない。

`recovery inspect` は、分割Work領域のHost記録を元の回復IDで照会できる。現行記録の途中保存・認可失効は観測不能として返す。現行保存が未作成なら未記録とし、旧領域は参照しない。照会結果は非機密の要約で、Host資源の不存在や回復完了を表さない。

`docker-repair.*` も同じ照会で分割保存の確定版を読む。対象なしは未記録、途中版・不正な保存・混在は観測不能とする。これは保存の照会であり、Docker資源の観測・修復の実行・退役は行わない。

分割修復の終端は、履歴ではなく、同じ修復記録に確定した `completedAt` で照会する。保持引渡しや回収の技術条件は旧終端と共通であり、保存を確認できない場合に実資源の回収を推定しない。次の修復の受付時に完了記録が移っても、照会は同じ回復IDで保存結果を確認できる。

修復CLIの開始・再開・保持は分割保存だけを使い、旧領域の存在や内容を調べない。再開・保持は指定した現行記録が確認できない限り、準備・技術処置・片付けを発行しない。現行の認可・取消に加え、修復準備の後と回収処置の要求直前には、対象と確定版が変わっていないことを確かめる。保存した保持期限は再計算せず、完了済みなら照会だけを行う。CLIと正式APIは修復記録の完了を返し、履歴を完了条件にしない。結果公開前に認可を確認できなければ、明示入力の回復参照以外の詳細を伏せる。

回復参照を指定しない初回修復では、現行の保存と初期化を妨げる技術記録・ロックがないことを確認し、実行モデルの既存の初回準備で分割領域を作る。同じ初期化ロック内で既存のGit除外を登録し、ロック解放まで確認してから技術処置へ進む。準備が不明なら修復を発行せず、取得できた既存の回復参照を `workRecoveryId` として現在認可された場合だけ返す。保持・再入場で新規初期化せず、途中のDirect準備や競合を初回に読み替えない。

独立作業領域の中断した破棄は、作業領域IDを指定した通常の破棄経路で扱う。Coordinatorは専用の破棄回復IDを発行・照会しない。Directの初期化、実行・Dockerの回復、残存ロックの扱いは独立したままとする。

同じ照会で分割Work領域のDocker Task記録も扱う。元回復IDの完全一致とHomeの短期ロックを使い、Docker記録の検証に使った同じHost記録から清掃状態を取り出す。別のHost観測や履歴で補わず、Docker資源の現在状態も調べない。Docker修復記録の照会はこの接続では変更しない。

分割Host／Docker／修復の照会は、ロックを解放した後にも保存領域の実体を確認する。照会自身のロック解放が不明な場合は、発行元の操作とは別に元のロック世代を同じ照会結果へ内部結合する。読取り後に取り消された場合も元のロックを保全する。情報は、現在の回復認可を確認できる元の結果からだけ参照できる。別の登録表は置かず、公開結果にもロック参照を含めない。`recovery inspect` は追加の保存や回収を行わず、照会結果からロック世代を回復処置へ引き継がない。

明示的な `recovery resume` は、分割保存の元の回復IDから元Host、Homeの順で物理排他を取る。Dockerへの要求が未発行なら、元記録の実行権限を閉じ、Hostを清掃して技術終端だけを保存する。発行意図が残れば、元の実行権限を閉じ、既存Executorで元の資源を観測・回収する。新たに観測した実IDを削除より前に保存し、各回収コマンドの直前にも同じ所有者と両記録の版を確認する。子の終了と管理設定の片付けのどちらかが確認できなければ、元の回復参照とHomeの排他を保全する。

発行済み資源の回収が確定した後だけ、元の操作の論理Leaseを閉じる。その途中版は読み取りによる確認から再開し、削除を繰り返さない。物理排他を持ったまま元のDocker記録、同じHostの別段階、Hostの保存版と実体を確認してHostを片付け、元の親の中での明示不存在と技術終了を確定する。技術終了ではTask・Queue・Workspace実行枠を変更しない。再送で確定済みの回収を繰り返さない。記録、物理解放、現在認可のいずれかが不明なら成功を返さず、認可外へ回復参照を公開しない。保存・観測の詳細は[実行モデルの保存契約](../execution-model/03_Repository_Storage.md)に従う。

Docker CLIは固定の設定パスを使い、操作ごとの設定や管理領域を作らないため、見回り・明示回復はDocker子の設定の残存を確認・片付けしない。待受の喪失だけではDocker子の終了を証明しない。旧版が操作フォルダに残した設定は現行の対象外とし、切替前に旧版の手順で扱う。

同じDocker回復要求では、技術終了後に元のプロセスの中断を別途観測し、実行モデルに元の試行の中断確定を依頼する。短期ロックの外で元プロセスを確認し、物理親の実体と現在認可を確定前に再確認する。既存の実行枠が残っていれば強制解放しない。試行を再実行せず、技術回収の完了と試行結果の確定は別々に返す。

Dockerの技術回復の計画や、技術回収後の中断確定が未確認になった場合は、同じ回復要求の結果に元の未確認結果を内部で保持する。公開結果に短期ロックの参照や内部処理を加えず、公開照会自身のロック解放が不明な場合の保全とは分ける。

Host単独の回復も、技術回収済みで、元の起動と確定済みのHost記録を照合でき、Dockerの確定版・途中版がない場合は同じ中断確定を使う。物理回収で確認した元の記録・起動・親領域は内部結果で渡す。元のHostロックの解放と現在の回復認可が確認できない場合は、この情報を中断確定に渡さない。Dockerの回復とは別のIDを作らず、既存のHost回復IDで照会・再入場する。

取出しでは、同じリポジトリの現在認可と作業領域の実行枠を結び付ける。短期保存ロックの外で作業領域の配置を確認する。マージ途中は、競合パスを一件以上確認できる単発Taskだけを取り出す。競合のない未完了マージ、観測不能、Objectiveの試行には引き渡さない。取出しと終了保存では元の権限・実体を再確認し、取出しだけではHostを作成せず、起動も許可しない。Git書込みとIsolationの破棄も、対象作業領域の実行枠を使う。

引渡しではGit HEADが確定できない対象を取り出さない。起動直前の観測は同じ実行枠の下で、対象作業領域の配置とマージ状態、引渡し時のHEAD・Git管理ディレクトリ・作業ツリーの実体を再確認する。一致する場合だけ借用実行先を返す。Workspace作成時の差分基点はこの方式では保存しておらず、現在HEADでは補わない。HEADの変更は新規起動を止めるが、すでに確認された停止・回収の保存条件には追加しない。

引渡し元のCoordinatorプロセスを観測する処理は、作業領域の実行枠と短期保存ロックを取得する前に行う。Windowsでは、読み込んだ基幹モジュールからシステム領域を確認し、その領域の観測処理だけを使う。作業領域や起動時の環境変数から実行ファイルを探さない。Linuxでは子プロセスを起動せず、`/etc/machine-id`・`/proc/sys/kernel/random/boot_id`・`/proc/<pid>/stat` を読む。`stat` の不在とSignal 0の`ESRCH`が揃う場合だけ消失とし、それ以外は観測不能にする（Linuxは未検証）。他のOSは観測不能を返し、中断を確定しない。観測から戻った後に認可と保存先を再確認する。同じプロセスの起動情報が確定したら以後の引渡しでも再利用する。保存と中断観測の境界は[保存設計](../execution-model/03_Repository_Storage.md)を参照する。

別のプロセスの照会はServerプロセス全体で同時に2件までとし、同じPIDへの同時照会は一つにまとめる。枠がなければ待たずに観測不能とし、中断を表示しない。引渡し元である自身の観測には専用枠を一つ確保し、取得できた値を再利用する。

同じAttemptの引渡し直後に、現在認可の下で清掃用の照合を結び付ける。以後、認可を失っても、同じRepository・Worktree実体・実行枠が確認できれば、Host未発行の終端、発行済み資源の回収と元の回収結果に基づく終端の保存を続ける。この照合では新規の資源発行やProvider送信を許可せず、結果や回復参照の公開にも使わない。

認可失効後にDocker開始記録がある試行を終端するときは、保存と排他解放が確認された元のDocker終端記録を同じTask・Attempt・実行枠の世代へ照合する。Docker開始記録が発行されなかったことと元Hostの回収が確認できた場合は、既存の停止通知なら取消、失効のみなら失敗として同じ試行を終端する。開始記録の有無やHost回収が不明なら、同じ実行枠と回復参照を保全する。呼出側の指定で成功にせず、結果も失効した呼出側へ渡さない。

作業領域を取り出す内部利用側は `evaluateWorkspaceHead` を使う。この操作は待機行列・実行枠・所有Objectiveから先頭を求める。途中停止したObjectiveは判定せずに開始前へ戻し、保存済みの開始者の判定が不能なら記録を変えずに据え置き、失効なら起動前に終結させる。Objectiveの後続を作る段階（末尾の試行が成功で終端済み）で失効していれば、後続を作らずにObjectiveを `pauseReason: "start_authorization_lapsed"` 付きで一時停止にし、`advanced` を返す。保存済みの末尾から継続の分類を読み直し、後続を作る分類の場合だけ一時停止にする。評価後に開始者・末尾が変わった調停（別の利用者の継続など）と、末尾が成功で終わっていない調停には適用しない。起動前の確認・実行計画の確定に失敗し、試行の失敗終端を保存できた場合は `closed`（`failureReason` と閉じた試行のTask ID・Attempt ID付き）を返し、取り出し役は次の先頭を続けて評価する。調停の末尾で終了した場合の `ended` は終了したObjective IDを返す。これらのIDは取り出し役が操作の履歴を記録するためのもので、操作の権限や回復の参照ではない。この結果は内部利用側だけに返し、公開REST・MCPの結果は変えない。引渡しの記録の直前には、単発TaskもObjective配下のTaskも開始者の全体の確認をし直し、本人でないと確定した場合は起動せずに失効で閉じる（`closed`）。判定不能なら受付済みのまま残す。引渡しの前に保存先の権限まで失った場合は閉じず、受付済みのまま残す。引渡しでも失効で閉じる処理でも、評価時に読んだ開始者と保存済みの開始者を照合し、異なれば何も書かない（`attempt_generation_changed`）。引渡しの後、起動を確定する前に開始者または作業領域・権限を再確認できない場合は、失効と区別して `start_authorization_unobservable` で閉じる。引渡しの後に失効（`start_authorization_lapsed`）とするのは、権限の監視が失効の合図で止まった場合だけである。単体の確認は現在のメールと開始者の一致を見ないため、本人でないとは確定しない。評価全体の取消と権限の監視は別の信号で受け取り、権限の監視だけが止めた場合は取消ではなく失効として閉じる。共有の確定した失効は定期照会で非同期に合図されるため、合図が届く前に再確認が偽になった試行は `start_authorization_unobservable` で記録される（安全側の限界）。引渡しの後に閉じた場合は記録を失敗で閉じても `closed` を返さず `not_authorized` とし、失効した呼出元へ結果を返さない。この場合、取り出し役は評価を止め、同じ作業領域の次の先頭は次のきっかけか見回り（前の巡回の終了から1分後）で評価する。起動する場合は元Repositoryの既定の実行役と正規のProvider Homeを観測し、Queue上の同じ試行だけを取得してHost・マウント・Dockerへ接続する。実行中のAuthorityや資格は返さない。起動の受付と終端を分け、Docker開始記録の後の起動拒否や異常を副作用なしとは扱わない。

起動・終端が未確定で元の取出し・Host・Dockerの回復IDを確認できるときは、現在も認可された内部利用側へそのIDだけを渡す。認可失効時は参照を応答から除き、技術記録の保全とは分ける。公開REST・MCPの保存受付と、その後の起動・終端は別結果とし、受付結果を後から書き換えない。

Queueの一時競合からの待ち直しは、[実行モデルの取出し契約](../execution-model/03_Repository_Storage.md)に従う。試行の取出しを記録する前は要求の取消で止める。記録した後は取消やServerの停止通知でQueue行の除去を打ち切らない。再試行は10秒を上限とし、除去を確認できなければ元の試行と実行枠を保全する。除去が確定して初めて起動側へ渡し、取消済みならHostを作らずに同じ試行の取消を保存する処置へ進む。終端保存を確認できなければ、元の実行枠と回復参照を保全する。元Attemptの受付・取出しはやり直さない。単体の場合は、起動待機後のHost発行前にも、Gitのメールを読めることと書込みの可否を短期ロック外で確認する。

元完了を保持しているDocker技術記録自体の終端が不明なら、即時・25・100ミリ秒で同じ版を照合する。この技術記録の再確認は、Task短期保存ロックの混雑を待つ処理とは別とし、外部実行や資源処置を再発行しない。

Task終端の短期ロック競合で待機を終える場合は、実行枠のファイルを削除せず、元の世代を技術回復記録へ結び付けて保持する。Taskは終端扱いにせず、競合相手のロックを回収しない。保存の保全は認可失効後も行うが、回復IDは現在の認可が確認できる内部利用側へだけ返す。

内部のObjective調停も同じ起動経路を使う。引渡しは調停のObjectiveと先頭Attemptが一致する場合だけ行い、単発起動からは調停下の試行を取らない。後続は、Dockerの正常完了、Taskの終端保存、Workspace実行枠の解放がそろった後に、取り出し役の次の評価が保存済みの末尾（元のTask ID・Attempt ID・実行世代）を読んで作る。メモリ上の情報は引き継がず、単発起動の応答へも出さない。後続は元のリポジトリとWorktreeの物理実体を再確認するが、元Taskによる正当なHEAD更新は妨げない。開始・継続・再試行の短期ロック競合だけを、同じ対象で短い間隔の上限まで待ち直す。上限を超えた競合は作業領域の使用中（`waiting`・`workspace_busy`）として返し、Serverの取り出し役が次のきっかけ（試行の終端、受付、見回り）で評価し直す。引渡しの待ち直しでExecutorとHomeは選び直さず、起動前の本人・実体照合は維持する。既に取り消された試行と、結果未確定はロックの混雑に含めない。

待機を挟む継続・後続受付の本人確認は短期保存ロックの外で行う。引渡しを待ち直す場合はWorkspace実行枠を取得した後、Taskや待機行列を更新する前に本人を確認する。開始者の権限が失効したと確定した場合は、起動せず `start_authorization_lapsed` で閉じる。単体では現在のGitメールと開始者の一致を判定に使わない。引渡しの前に本人を判定できない場合は閉じず、試行を受付済みのまま次の評価に任せる。引渡しの後は据え置けないため、`start_authorization_unobservable` で閉じる。

元Executorの完了通知を受けた時点で、外部実行への取消受付を閉じる。元完了の保存とその再試行は待ち続けるが、その期間は新しい取消を外部実行へ送達できるとは報告しない。

分割試行のHome解放、Host回収、Docker終端の進み具合は、Host側の同じ終結参照に保持する。Workspace側は元の完了通知と終結参照を渡し、技術終端の証拠がそろった後にTaskだけを終端する。Taskの短期ロックが競合しても、確定済みの解放・回収・技術終端は再発行しない。

Docker記録の保存や読戻しが不明の場合、Host側の共通処理が元の失敗・元のHost・回復の照合先を一緒に保持する。開始・途中・終端それぞれの状態遷移は変えず、回復参照を返すには同じHostとの照合と現在の認可を引き続き必要とする。

起動準備後の不明結果は、未解決のDocker、未回収のHost、Task終端の順で回復参照を一つ返す。DockerとHostが確定済みでTask保存だけが残る場合、確定済みのDockerを案内せず、元のTask終端の回復参照を返す。どの出口でも、認可の失効・確認不能時は参照を公開しない。

同じ試行のHost準備・起動・終端の呼出し順や元の完了参照が合わない場合は、内部の `stage_invalid` で拒否する。現在の配置や認可を確認できない場合、技術記録の書込みが発行されなかった場合、保存や回収が未確定の場合は段階不正に置き換えない。公開の応答分類はこの内部理由の名前に依存しない。

起動記録を残した後に実行を開始できない場合、元の実行枠を開いたまま戻らない。実行枠のハンドルを閉じ、排他ファイルと元の世代を回復用に保全する。終端保存の待ち直しが尽きた場合や終端処理自体が失敗した場合も同じ入口を使う。既に閉じた実行枠では処置を繰り返さず、Taskを失敗・完了に推定更新しない。現在認可は参照の公開に必要だが、元の実行枠を保全するかどうかの条件にはしない。

分割試行のAI履歴は、試行の開始時にGroup（open）を、各段の開始時に実行（open）を保存し、その段の終端保存の確定後に段の結果を、試行の終端で Groupの結果を追記する。書込みごとに元と同じリポジトリ・Manifestを確認し、所属ObjectiveがないTaskは `objectiveId: null` とする。手動回復が必要な段は期限整理から保護する。観測されていないProvider時間・トークン・費用は補わない。履歴の欠落・書込み失敗でTaskの結果を変えず、履歴を再開・取消・回復の根拠に使わない。

試行でHostを作るときは、開始記録の確定と短期ロックの解放を確認した後、Hostの物理ロックを取ってディレクトリを作る。作成・回収は同じ操作の物理実体・記録版・本文ハッシュに結び付け、未確定のHostから実行・マウント・管理の権限は発行しない。Taskの公開入口からこの処理を使い、別プロセスでの技術回復は同じ回復IDで行う。

TaskからHostを準備するときは、元のTask ID・Attempt ID・Workspace IDと実行枠の世代を、ディレクトリ作成前に同じ回復記録へ保存する。Hostを回収できたことを確認してからAttemptを終端し、Workspace実行枠を解放する。途中保存・回収が不明ならAttemptと元の実行枠を保全する。元の回復参照は認可とリポジトリ実体が一致する場合だけ観測できる。回復照会ではTask・Attempt・Workspaceの相関だけを表示し、実行枠の世代は表示しない。

分割Taskの明示Host回復は、元の物理Hostロックを取得し、同じ保存版と試行の相関、元の専用領域、Docker開始記録の不存在を確認してから、Host領域とHost記録だけを確定する。確定または途中のDocker開始記録がある場合や、照合できない場合は回収しない。一度確認した専用領域が見つからず、終端の確定もない場合は、回収の着手印だけでは削除と移動を区別できないため停止する。元の領域を再確認できれば、同じ回復IDで処置を続けられる。すでにHost終端済みなら、元の専用領域の不存在だけを確認して書き直さない。これらの結果からTaskの終端、実行枠の解放、Docker資源の不存在を推定しない。

この引渡しから、元Hostに対するDockerの開始記録と途中記録を保存できる。Gitと実行先の再照合は短期保存ロックの外で、開始記録の保存前後に行う。保存後に起動条件が変わっても、Docker記録をなかったことにせず、回復参照とWorkspace実行枠を維持する。起動の取消後は、新規発行の記録を受け付けず、同じ操作の回収記録を保存できる。

Executor通知は同じDockerの保存版へ接続する。資源の発行予定とProvider送信直前の保存を確認できなければ、その要求は発行させない。取消後も、既発行の応答・識別、元の発行予定に対する専用の未発行通知、および回収記録は保存できる。資源閉鎖通知は真正性を確認してから保存し、Home解放後の元通知と待機して得た元のExecutor結果を明示的に結び付けて終端する。任意の完了通知だけではTaskを終端しない。

終端処理では元Executorの完了結果を確認してから、Home解放を保存し、Hostを回収し、Docker終端を保存する。その確定結果を使ってのみAttemptを終端する。Docker終端の保存が不明な場合は、Taskを書き換えず、同じ結果の読戻しを許す。Taskの短期ロックが競合した場合は、それ以前に確定した処置を繰り返さない。Home解放の保存やHost回収が不明なら、元の実行枠を残して止める。元のリポジトリ実体と現在認可を確認できた場合だけ、保存段階・回復参照・残存ロックの世代を内部で観測できる。

試行用の実行マウントは、元のHost保存版と同じTask・Attempt・Workspace・実行枠の世代を確認してから、一度だけ内部で準備する。借用先は同じDirectまたはIsolationの作業ツリーに限り、Git管理領域と`.crdd`をマスクする。Isolationの作業ツリーに`.crdd`がなければ空のマウント点だけを用意し、実行状態は置かない。停止・認可の失効・作業ツリーの差し替えでは参照を発行または使用できない。途中のHost作成物は元のHostの回収対象とし、借用した作業ツリーは削除しない。Coordinatorはこのマウントを実行段階のDocker起動へ渡す。

分割Workの編集段の実行計画は、元のTaskに保存した指示、受入条件、編集・読取り対象から作る。読取り対象が空でも補わない。固定する改訂は正本リポジトリのHEADとする。追加ホストは同じ正本のローカル設定から確認し、Isolation側の設定で上書きしない。Task定義と改訂の固定に使った元の参照は旧保存へ使えない。発行済みの指示を消費する直前とProvider送信通知で正本の現在性を確認する。既存のProvider選定・秘密拒否・標準入力への指示搬送を再利用し、計画・本文・権限を応答へ公開しない。準備だけでは実行や送信を発行しない。

内部の編集段の起動は、正規のProvider Home実体とDocker開始記録の現在版を確認し、その記録を作った同じExecutorを一度だけ呼ぶ。Homeをマウントする資源の作成直前にもHomeの実体を確認する。開始結果が不明なら元の回復IDを残し、Taskを終端しない。取消は同じExecutorへ一度だけ配送し、取消の受理を清掃確認に使わない。同じ完了結果と清掃通知を受けたときだけ終端保存へ進む。Task短期ロックの競合またはDocker終端保存の未確定は、同じ完了結果で保存だけを再確認できる。REST・MCPで受け付けた試行はServerの取出しからこの経路へ進む。同じ単発Taskに未完了の試行があるとき、開始の再送では既存の試行を受け付け直さない。

終了時の一次失敗は元のExecutor通知に照合し、保存契約が定める固定理由と観測だけを耐久記録へ投影する。実行時の詳細な隔離診断やProvider固有診断を保存項目として追加しない。不正なProvider結果でも清掃と元の失敗が確定した場合は失敗として終端し、実行枠を解放する。

分割側のTaskのDocker開始記録は、生存する同じHost世代に限り、従来と同じ計画から操作の識別情報を組み立てて保存する。書込み前にそのHostの回収を止め、保存済みまたは未確定の場合は停止を維持する。短期ロック内ではHostの短期ロックを再取得せず、元の物理世代と現在認可を再確認する。回収停止は同一Process内の保護であり、Docker記録を置き換える保存台帳ではない。開始記録は資源作成・送信・終了を許可しない。

通常の途中記録は、同じHostに結び付いた直前の保存応答で更新する。保存の版と回復IDはCoordinator内部で固定し、更新の遷移と保存競合は実行モデルが判定する。同値で版が進まない場合も、次に使うのは更新から返った元の応答だけとする。未確定になった操作は後続更新を止め、元の失敗参照を内部で保持する。

Home解放と終端の記録は通常更新と分ける。Executorの元の資源終了通知で保存版と終結参照を固定し、同じHomeロックが物理的に解放された通知でのみ解放を確定する。実行を取り消した後も、同じHostと記録の操作主体を確認できれば、この解放を記録できる。Hostの回収直前にも解放済みの版・本文と元のHostを再照合する。

終端は、同じ終結参照で解放を保存した場合に限り、元Hostの回収結果と、同じ解放通知に結び付いた元Executorの完了結果で保存する。Host回収後は削除済みディレクトリの生存を求めず、現在の記録認可と保存済みのHost回収を確認する。参照や結果を写しても使えない。完了・取消・阻害の区別を保持し、保存が未確定なら元の回復参照を保持して、同じ操作を新規に実行しない。

同じProcessで同じ終結参照と結果を再提示された場合だけ、現在の記録を読んでから終端を再照合する。元の解放版以外の途中記録を起点にしない。既に終端なら、初回に出版を試みた改訂と本文ハッシュの一致を要求し、同じ終端の確認で改訂を進めない。残存ロックの自動回収は行わない。

作成・回収が不明になった場合は、元の回復IDに加えて、判明している保存段階とロック世代を同じ失敗結果に内部で保持する。現在認可と元のRepository実体を再確認した回復側だけが観測できる。ロックの実パス・世代を公開結果へ含めず、この観測自体はロック回収を許可しない。

終端保存先は清掃前の現在管理Ownerに結合済みのRepositoryを既存Ownerから借用する。同じ結合を表す第二Capabilityの再搬送や新索引を要求しない。現在Owner・実操作・Repository実体・発行Revisionを確認してから終端専用Contextへ固定し、清掃後の初回借用は拒否する。既に取得したContextは現在Repository実体を再確認して終端保存だけに使い、通常操作Authorityを復活させない。

回復では、リポジトリの保存先と元の回復参照、現在の管理主体、同じ操作の資源記録を照合する。要求前・発行予定・発行済み・結果不明を区別し、保存済みの資源IDは別資源へ付け替えない。資源記録の欠測や保存済みの観測だけで、現在の資源不存在を推定しない。

同じ発行予定に対し、Executorが要求を呼ぶ前に止まったことを確認できた場合だけ未発行を保存する。元の操作・対象資源・保存版を既存の排他で照合する。要求後の例外、応答の欠測、期限超過は未発行の証拠にはならない。同じ要求の正常応答から資源IDを確定する処理と、発行後にIDが分からず技術回復で正規の実体を照合する処理は区別する。

同一Hostで試行の次段階へ進む場合は、先行段階の資源が終結し、Provider Homeの排他が解放され、元の実行所有者から新しい処置を発行できないことを確認する。終端や回収を確認できなければ元の参照を保持して止める。同じHostの継続と、別のHostでの新しい実行への引渡しは区別する。AI履歴や結果要約の保存・有無は、次段階の許可にも回収確定にも使わない。

#### 使い捨て実行環境と限定終了

回復は元の技術資源の処置と同じ試行の確定を行う。元の試行の実行、Git操作、後続Taskを再発行しない。

| 観測できたこと | 処置 |
|---|---|
| 対象と現在の所有関係、実資源を照合できる | 同じ回復参照で回収し、既知の一次失敗と回収結果を分けて返す。 |
| 認証用資源の作成結果だけが不明 | 作成と起動を分け、同じ操作の再起動結果、元の実行主体の失効と長期排他、ほかの資源の終結を確かめる。実IDを確認できればその資源を回収する。IDを発見できない場合は、名前と所有ラベルの両方を使う二組の現在観測と、元の保存版・主体の再確認を経て、必要条件をすべて満たした場合だけ不存在を記録する。 |
| 元の処置・実資源・排他・回収結果を確認できない | 不存在や回復済みとは扱わない。元の参照と未解決の記録を保存し、新しい処置を発行しない。 |

個別のDocker観測や停止の意味は[Docker隔離の設計](../docker-isolation/01_Architecture.md)を正本とする。技術回復が成立しても試行の終端が確定しない場合は、その違いを返す。再起動は通常の回復に含めず、現在の対象と認可を確認した明示操作だけで扱う。実Dockerでの回復・再起動、実行所有者の停止と遅れて完了する要求を含む実境界の検証は、代役での成功とは別に記録する。

## 12. 利用者との対話

利用者に示す質問は、何を承認するか、何が送信・変更されるか、入力後に何が起きるかを主要ロケールで先に示す。開始だけのEnter、公開確認値、秘密passphraseを区別する。通常運用では初期設定後の送信確認を再要求せず、Release鍵passphraseはRelease署名時だけHuman-only入力とする。

機械結果と人間表示を分離する。文字化け、二回Enter、入力reader失敗、ウィンドウ自動閉鎖または結果未保存はUX不具合であり、Security上のfail closedだけを理由に受容しない。

### Provider外部境界の診断接続

非0終了の一次診断には、同じCommandの観測値として`commandObservation`（`exitCode`、`stdoutBytes`、`stderrBytes`）を保持する。応答未観測は`null`とし、前Commandの値を転用しない。これはDocker CLIの終了観測であり、Container内AIの開始又は終了を単独では証明しない。過去記録の欠落はゼロへ補完しない。生本文は保存しない。

Taskの結果に不正なターン数が含まれる場合は `provider_task_result_turn_count_invalid` で区別する。技術用途 `advice` の詳しい診断はAI AdapterとExecutorの契約であり、Coordinatorの試行結果・実行モデルの回復記録へ渡さない。

Codex非0終了は既知stderr分類を優先し、未分類時だけ容量・行数・行長を制限したJSONLの`error.message`又は`turn.failed.error.message`を既存理由へ分類する。通常回答本文、未知・重複キー・不正・過大入力を診断へ昇格せず、原文を返さない。実行許可・隔離・清掃条件は変更しない。

実行loop移管では、Coordinatorはraw HandleやDocker commandの反復を所有せず、DIの不透明cancel／completionへ接続する。保存と認証・AI結果受理は上位Ownerへ残す。Executorの開始通知で任意表示を発行し、Task開始ハンドラーの処理完了を待つ。表示成否は保存や実行の許可ではなく、表示失敗は実行を止めない。必要な開始処置のthrow／rejectは開始観測失敗として保持し同じcancelへ一度だけ接続する。技術completion後に判明しても成功へ丸めず、既発生の保存を巻き戻したとは主張しない。DIの技術一次失敗・清掃事実と上位開始処置失敗を分け、誘発した取消や清掃理由で元失敗を上書きしない。実行期限はDIの開始観測から起算し、上位保存待ちでは延長しない。上位通知の新期限や再送・回復管理は追加しない。

Task試行の取消は、下位起動が返した元の実行ハンドルへ一度だけ届ける。同期の開始通知中に受けた取消も、同じハンドルの受領後に送る。下位の取消応答を確定条件とせず、応答が失敗または未着でも元の終了と資源回収の観測を続ける。回収が未確認なら同じ試行・回復参照と実行枠を保全する。Provider Homeの解放不明でプロセスを再利用できないときは、別の作業領域でも新規起動を止め、元の清掃・回復は妨げない。

起動構成の意味は下位Ownerへ委ねる。CoordinatorはDIの`projectDockerExecutionBoundary`からDocker三設定と分離済みpayloadを受け、Codexの場合だけAI Adapterの`projectCodexExecutionBoundary`へpayloadを渡して既存構成通知を組み立てる。Claudeの承認／sandboxはnot_applicableとし、Role・Provider・操作ID・Workspace modeは元計画へ相関する。Coordinator自身ではDocker／Codex optionを走査しない。分離不能は三設定false・Codex other／implicitとして表し、診断だけを理由に本処理・Authority・cleanupを変更しない。内側のDocker風flagを外側設定と数えていた旧診断は是正するが、正常計画の通知fieldと語彙は維持する。

終端保存では、元のExecutorの完了結果と同じ管理Owner・実OP・開始時回復参照へ結合した私有観測から一次失敗を取得する。終端候補の診断は元観測の全項目と`null`を含めて一致させる。元観測が非nullなのに診断を欠落させること、および元観測と異なる診断への再構成を拒否する。元観測を取得できない場合は既存の固定診断を変更しない。五資源の検証済み観測がない経路では終端観測を登録せず、一次失敗搬送を全経路の耐久保存保証へ読み替えない。

最初の失敗と、その後の清掃結果は別の事実として保持する。Docker隔離の所有Processは既存の終了後診断へ`primaryFailure`を追加し、失敗したCommand用途、固定段階、固定理由、既知例外の分類、Handle取得・応答観測・資源ID記録の成否を最初の失敗時に固定する。Timeout後の終了処理や清掃の失敗で、この一次失敗を上書きしない。正常終了時は`null`とし、清掃だけの失敗を存在しない一次実行失敗へ変換しない。最終status、cleanupとexact Recoveryの安全条件は変更しない。

Handle取得はDockerの要求受理ではなく、CLI応答は資源IDの記録成立ではない。作成意図記録だけから要求発行やDocker受理を推定しない。診断は秘密値、Host Path、argv、stackおよび生出力を含まず、固定語彙外の例外は`unclassified_exception`とする。既存の診断通知はbest-effortであり、受信した検証Toolが記録を保存する。通知未達、清掃中の停止またはProcess喪失時の耐久保存は保証しない。過去の署名Runtimeの診断に当該Fieldがないことを、失敗不存在へ読み替えない。

ProviderとDockerの外部境界は、一般Architectureの[外部境界の診断可能性](../../../27_Architecture.md#外部境界の診断可能性)を次の二系列で実装する。

AI選定の二役割はどちらも技術用途 `task` を使う。調停役・結果統合役はv0.22で撤去し、下位アダプターの読取り専用の技術用途 `advice`（技術モード名 `workbench_advice`）は役割から参照しない。下位の`advice`契約はAI Adapter・Executorに残す。Provider Homeと操作の一時領域だけをMountし、Repositoryと作業領域はMountしない。この下位契約はWorkbenchの相談入口や、Coordinatorから相談専用Packetを発行する処理の存在を意味しない。

| 系列 | Coordinatorが保持する閉じた観測 | 保持しない内容 |
| --- | --- | --- |
| 実行構成 | 承認方式、Sandbox、Workspace mount mode、read-only root、非root user、workdir | 起動Command本文、Host Path、Credential |
| 実行結果 | 同じOperation ID、Container作成、Provider Process開始・完了、終了code区分、Command／File変更Event件数、cleanup | Provider生Event、生出力、Event内Path、候補本文 |

実行構成は設定済みの値、実行結果は外部境界で観測済みの値として表示し、両者を同じ成立事実へ畳まない。診断sinkの失敗、遅延または不在はAuthority、Sandbox、外部Effect、cleanupおよび本処理の結果を変更しない。診断だけからWorkspaceのbyte変化を推定せず、候補Filesystemの独立観測を正本とする。

分割試行の受動診断は、元の操作ID・試行ID・提供元・役割・周回に結合する。編集・レビューの段階通知と、Executorによる提供元境界の構成・結果観測は別に扱う。候補生成・採否の識別は持たず、公開API・試行保存・AI履歴の契約も変更しない。診断は次段の起動や回復の根拠にしない。発行条件と項目は[Task詳細設計](04_Task_Detailed_Design.md)を参照する。

合成Workspace検証Toolは既存の単一・有限取得器でこれらを取得し、同じTaskの現在記録又は技術履歴へ相関する。履歴だけの帰属は段階別の資源Identity証明へ昇格しない。成功／独立レビュー非承認の終端では通常二段階又は限定是正を含む四段階の欠測・順序差を診断の欠測として扱う。取得器の不正、超過、復元失敗を実行成功へ変換しない。公開Task DTO・耐久状態のSchemaは拡張せず、通常CLIの境界検証は妥当な段階通知をLifecycle成立根拠へ数えない。

Provider境界のLifecycle診断は、`coordinator_provider_boundary_configured`、`coordinator_provider_process_started`、`coordinator_provider_boundary_settled`の閉じたEvent集合として扱う。検証側は設定、OS Process開始、完了・cleanupを同じEventへ畳まず、`operationId`、ProviderおよびTask Roleで相関する。既知の設定または終了Eventを未知Protocol違反へ誤分類して後続の取消・親喪失操作を抑止してはならず、反対にEvent欠落、余分なEvent、順序差またはIdentity差を成功へ補正してはならない。

境界終了通知は既存の試行番号、Task相関、exact回復参照も搬送し、認証確認の作成要求・応答観測・Receipt保存の一次停止点を、資源清掃の成否と独立した診断として取得する。Workspace検証Toolは同じ有限取得器で固定一次失敗と非秘密観測だけを保存する。一次失敗nullと通知欠測を区別し、現在の技術Identityでの完全照合と、退役後の同じexact回復参照による履歴のみの帰属を区別する。後者を試行別Identityの完全確認へ昇格しない。新しい診断event、永続状態、Writer、回復権限は作らず、結果採否・要求順・取消・清掃・期限を変更しない。

外部Agentへ渡すTask Packetは、通常の対話環境から推測できない実行Capabilityを明示する。隔離WorkspaceにGit Metadataがないこと、利用できない編集Command、および検証済みの決定論的な編集手段を実装と同じ変更で接続する。Agentに試行錯誤でTool Inventoryを推定させず、設定したCapabilityと実際のImage内Toolを結合試験で照合する。

<a id="11-変更と検証"></a>

<a id="split-workspace-verification"></a>

## 13. 検証接続

編集と独立レビューの統合検証には、[作業領域の手動検証](../../../19_Workflows/01_Coordinator_Runtime.md#workspace-task-verification)と、分割試行の公開入口を使う合成試験を用いる。現行の試行・作業領域の相関、読取り専用のレビュー投影、終了・回収および確定記録を照合する。

[公開HTTPの結合試験](../../../40_Develop/crdd-server/tests/system/work-attempt-parallel.integration.test.ts)では、同じサーバーと提供元の認証領域で3件を順に実行する。次の試行までに前の資源を回収し、試行ごとのHost・Dockerの終端を確定させ、前の回復記録を書き換えないことを確認する。Dockerと提供元は代役であり、実Docker・実AIの検証とは分ける。

固定候補では、単体試験だけでなく、次の表の所有者ごとの試験と上記の結合試験を確認する。

### 試験の所有

| 試験 | 所有者と範囲 |
|---|---|
| 実操作・通知・許可・元結果・再入場の接続 | Coordinatorの試験。保存規則の純粋な反例は実行モデル自身の試験に置き、Coordinator側には選択Pathと採用記録の相関などの接続だけを残す。私有importや試験用Facadeで内部化を回避しない |
| Providerの手動検証CLI | `tests/support/provider-attempt-host.ts` と `tests/system/manual/verify-provider-real.ts`（`npm run verify:provider`）はCoordinatorの試験側が所有する。検証CLI自身は製品Coordinatorを起動せず、先行hookでsrc・binの読込みを拒否する |
| DI通知・Executor通知とモデル記録の接続 | `tests/integration/isolation-resource-record.contract.test.ts` がDIの作成Receiptを資源記録へ適用する接続、`tests/unit/execution/resource-record.contract.test.ts` がExecutor通知の適用、`tests/unit/provider-advice-output.contract.test.ts` が技術理由と保存語彙の集合比較を所有する。下位へ実行モデルの記録・受理条件を逆流させない。理由列の比較に限り内部定数を参照し、製品の深い参照許可や試験のためのRoot公開に広げない |
| Host保存・認証回復の試験 | 共有Home親は試験が生成したRootに限り、実ユーザーの所在・保持物の有無を前提にしない。認証回復の子は現行のDI設定を明示し、元Sessionの終了・回収結果を観測する |
| 検証専用Probe | 取消検証・意図的残存作成と私有の照合補助は `tests/support/probe-verification.ts` が所有し、製品Sourceから呼ばない |

合成値・代役・有限fixtureによる成功は、実Docker・実AI・耐久保存の成立を意味しない。過去の件数・所要時間・移管経緯は[変更計画](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md)で追跡する。

### 実行環境別の試験プロファイル

試験段階と実行環境を同一視しない。Unit／Integration／Systemは検証する境界の深さを表し、接頭辞のない通常（Portable）／`Host Process:`／`Windows Only:`／`Docker explicit:`は試験を安全に実行できる環境を表す。既定の`npm test`と`test:portable`は、Repository内のfixture、隔離した一時領域および置換可能なAdapterだけで完結し、実Docker Engine、Windowsの実子Process終了、Named PipeまたはHost権限を必要とする試験を開始しない。

実子Processを要するOS非依存の試験は`Host Process:`、Windows専用の試験は`Windows Only:`、実Dockerを要する試験は`Docker explicit:`の閉じた分類へ所属させ、既定試験からは実行しない。Release前の全回帰は`test:all`を明示し、`check`とPortable試験の後に、通常のローカルユーザーProcessで`test:host`、Windowsで`test:windows`を実行する。`Docker explicit:`は`test:all`へ含めず、実Dockerの実行許可がある場合だけ`test:docker-host`で実行する。パッケージ固有の入口は`test-execution-profile.contract`で、接頭辞から専用入口への接続は[Checkerの横断試験](../checker/01_Architecture.md)で確認する。Sandboxや権限不足による拒否を実装失敗へ畳まず、逆にPortable試験の失敗をHost環境差として除外しない。新しい実環境試験を追加するときは、試験分類と実行入口をそろえ、必要環境、後片付けと終了後条件を明示する。

Coordinatorの `test:coverage` は単体試験だけで自パッケージの実装を計測・報告する。v0.22では数値を合格条件にせず、Host回復・Docker回復専用の閾値付き計測入口は設けない。Host記録・修復・再起動結果の実行モデルへの接続と、実行調停・回復の結合試験は、部分実行用の専用入口を設けず `test:portable`・`test:host`・`test:windows` の通常回帰で検証する。いずれも実Docker・実Providerの成立とは区別する。

- 公開CLI閉集合と`capabilities --json`
- manifest revision 5、閉じたRuntime実行集合、Policy、単一Native成果物、改変・欠落・旧Schema拒否
- 正常、準正常、異常のTask／Review／Remediation
- timeout、cancel、Provider失敗、owner loss、cleanup不明、fresh recovery
- Codexで編集してClaudeで独立レビューする経路と、その逆
- 実端末の表示、一回入力、取消、結果保存
- cleanup後のContainer、network、Mount、lock、候補一時領域およびRecovery残存

実行時の結果、副作用、資源の終了後条件は[分割試行の結合試験](../../../40_Develop/coordinator/tests/integration/work-attempt-execution.contract.test.ts)と[分割Host回復試験](../../../40_Develop/coordinator/tests/integration/host-recovery-record.contract.test.ts)で観測する。試行と操作の識別、資源が残る失敗と正常確定を区別し、元の記録・排他・実体で確認する。これは設計全体の網羅性を示さず、独立レビューや必要な監査を代替しない。

### 13.1 設計と試験の照合に使うID

次のIDは本文の状態・資源・遷移・不変条件と、試験の観測を対応付ける。設計を変更するときは、実装の責務、正常・準正常・異常の試験と終了後の観測へ影響を反映する。試験で照合する値が変わる場合だけ、当該ケースの期待値も更新する。

資源ID:

```text
`RES-HOST-GENERATION`          Host Operation lockと作業Directory
`RES-LOGICAL-HOME-LOCK`       Provider Home単位の排他
`RES-RUNTIME-STATE-LOCK`      Runtime Stateの限定読書き排他
`RES-DOCKER-OWNED`            Provider child、Container、network
`RES-OPERATION-WORKSPACE`     Host内の一時投影・保護Mount。上位から借用する作業Treeは含めない
`RES-TASK-CONTROL`            Process-local取消・終端Capability
```

状態IDは主系列と終端・回復系列を分ける。これは設計と試験で実際の処理の到達点を照合するための識別子であり、製品が別の進行状態として保持するものではない。試験は候補取得・回収確認・制御参照の失効を実処理箇所で観測し、終端の識別子は得られた結果から導く。

```text
`STATE-ADMISSION`
→ `STATE-OPERATION-ACQUIRING`
→ `STATE-OPERATION-READY`
→ `STATE-TASK-AUTHORIZED`
→ `STATE-EXECUTOR-CLEAN`
→ `STATE-CANDIDATE-CAPTURED`
→ `STATE-REVIEWER-CLEAN`
→ `STATE-HOST-CLEAN`
→ `STATE-RESULT-PUBLISHED`

`STATE-REMEDIATION-AUTHORIZED`
→ `STATE-REMEDIATION-EXECUTOR-CLEAN`
→ `STATE-REMEDIATION-CANDIDATE-CAPTURED`
→ `STATE-REMEDIATION-REVIEWER-CLEAN`

`STATE-BLOCKED-CLEAN`
`STATE-PROCESS-RESTART-REQUIRED`
`STATE-RECOVERY-REQUIRED`
`STATE-OPERATOR-TRANSFER-REQUIRED`
```

遷移ID:

```text
`TRANS-ADMISSION-TO-OPERATION-ACQUIRING`
`TRANS-OPERATION-ACQUIRING-TO-READY`
`TRANS-OPERATION-TO-AUTHORIZED`
`TRANS-AUTHORIZED-TO-EXECUTOR-CLEAN`
`TRANS-EXECUTOR-TO-CANDIDATE`
`TRANS-CANDIDATE-TO-REVIEWER-CLEAN`
`TRANS-REVIEWER-TO-REMEDIATION`
`TRANS-REMEDIATION-AUTHORIZED-TO-EXECUTOR-CLEAN`
`TRANS-REMEDIATION-EXECUTOR-TO-CANDIDATE`
`TRANS-REMEDIATION-CANDIDATE-TO-REVIEWER-CLEAN`
`TRANS-REVIEWER-TO-HOST-CLEAN`
`TRANS-REMEDIATION-REVIEWER-TO-HOST-CLEAN`
`TRANS-HOST-CLEAN-TO-RESULT`
`TRANS-ACTIVE-TO-BLOCKED-CLEAN`
`TRANS-ACTIVE-TO-RECOVERY`
`TRANS-ACTIVE-TO-OPERATOR-TRANSFER`
`TRANS-ACTIVE-TO-PROCESS-RESTART`
`TRANS-HOST-CLEAN-TO-PROCESS-RESTART`
```

不変条件ID:

```text
`INV-NO-PROVIDER-EFFECT-BEFORE-AUTHORITY`
`INV-LOCK-ORDER-AND-REVALIDATION`
`INV-DURABLE-BEFORE-EFFECT`
`INV-STAGE-CLEAN-BEFORE-HANDOFF`
`INV-CANDIDATE-EXACT-AND-NONCANONICAL`
`INV-BOUNDED-REMEDIATION`
`INV-RESULT-AFTER-CLEANUP`
`INV-HOST-CLEANUP-AFTER-DOCKER-CLOSURE`
`INV-CLEAN-BLOCK-HAS-NO-RECOVERY`
`INV-UNKNOWN-PRESERVES-RECOVERY`
```

主系列外の遷移は、発生時点のActive状態から安全な終端へ移る。`BLOCKED-CLEAN`は全資源不存在とRecovery IDなし、`PROCESS-RESTART-REQUIRED`は資源回収済みだがProcess再利用不可、`RECOVERY-REQUIRED`はexact Authority付きEvidence保持、`OPERATOR-TRANSFER-REQUIRED`は安全な自動処置に足るAuthorityがない状態である。この四つを同じ`blocked`表示だけで同一視しない。

旧修復Store専用の`REPAIR-HISTORY`資源・状態・遷移・拒否分類・不変条件は、実装と現行の検証対応から撤去した。過去のEvidenceとGit履歴は当時の方式を示す証跡であり、現在方式の成立根拠には使用しない。現在の修復ではチェックポイント、完了済みの分割記録、期限付き保持を検証し、旧hardlink公開・adoption・Session chainを再実装しない。

### 13.2 機械生成する意味要素

次の表はSemantic IR Pilotの入力である。表から抽出できない意味を生成器やAIが補完しない。Semantic Keyと種別はPilot用であり、[Semantic Coverage基盤](../semantic-coverage/02_Semantic_IR_and_Relation_Design.md)の評価後に固定する。

| Semantic Key | 種別 | 要求する意味 | Architecture定義 | 検証要否 | 根拠節 | N/A理由 |
|---|---|---|---|---|---|---|
| `coordinator.objective-lifecycle` | `lifecycle` | Taskの試行を受付、認可、Provider実行、独立レビュー、回収、終端結果の公開へ進め、途中失敗は同じ対象の停止または回復として扱う。 | `ARCH-000004` | `Required` | `## 3. 一般Taskの主シーケンス` | — |
| `coordinator.provider-effect-authority` | `authority` | Task定義と改訂の固定・照合、Task Authority、Provider Effectおよび候補採用を区別し、必要なAuthorityが揃う前にProvider Effectを開始しない。 | `ARCH-000004`<br>`ARCH-000015` | `Required` | `## 7. Authorityと外部送信` | — |
| `coordinator.provider-selection-boundary` | `boundary` | 利用可能性、Task属性、構成、PolicyおよびTrust結果からProvider／ModelをEffect前に選び、選定理由と再選定条件を固定する。 | `ARCH-000010` | `Required` | `## 8. Providerとモデル選定` | — |
| `coordinator.external-boundary-diagnostics` | `observability` | Provider、Docker、OS Processおよび結果搬送の要求、開始、完了、失敗、cleanupを同じOperationで相関し、観測不能を成功へ畳まない。 | `ARCH-000008` | `Required` | `### Provider外部境界の診断接続` | — |
| `coordinator.candidate-review-boundary` | `boundary` | 編集後のレビューには機密を遮蔽した読取り専用の投影を使う。元の試行のレビュー・是正・回収に結び付けて結果を返し、Providerの生結果だけで成功・正本採用を確定しない。 | `ARCH-000015` | `Required` | `## 分割保存の試行と回復` | — |
| `coordinator.recovery-obligation` | `recovery` | Effectまたはcleanupが不明な場合はexact Recovery IdentityとEvidenceを保持し、別Taskへの再発行や不明状態の正常化を行わない。 | `ARCH-000004`<br>`ARCH-000008`<br>`ARCH-000015` | `Required` | `## 11. 取消と回復` | — |
| `coordinator.cleanup-before-result` | `resource` | 元の試行に結び付く子プロセス・ストリーム、Docker資源、マウント、Host領域、実行枠とProvider Homeの解放を確認する。回収を確認できなければ試行の完了を公開しない。 | `ARCH-000004`<br>`ARCH-000008` | `Required` | `## 5. 資源所有` | — |

<a id="orchestrator-integration"></a>

## 14. 上位の利用側との接続

この見出しと`orchestrator-integration`のAnchorは既存参照の解決用に保持する。旧OrchestratorはCoordinatorへ統合済みであり、上位の利用側はServer（Workbench・REST・MCP）である。ServerはCoordinatorの公開APIを直接呼び、Coordinatorは単体利用も成立させる。ObjectiveとTaskの定義・所属・依存・判断の保存は実行モデル、Objectiveの調停とTask試行の実行はCoordinatorが所有する。詳細は[Task Architecture](03_Task_Architecture.md)を参照する。

```text
Server（Workbench・REST・MCP） / 単体利用側
  │ 要求・リポジトリ環境・現在の認可
  ▼
Coordinator公開API
  │ 調停 / 試行 / Review / 回収・結果
  ▼
Coordinator
  ├→ AI Adapter：Codex / Claude差
  ├→ 実行モデル：定義・試行・回復の記録
  ├→ Executor・Docker Isolation・Lock：技術実行・排他
  └→ Execution Intelligence：下位事実
```

| 境界 | Server | Coordinator |
|---|---|---|
| 要求 | 利用者の入力と現在の認可を確認して公開APIへ渡す | 閉じた要求を処理する |
| Provider | Task内容・作業分類と明示選択を渡す | AI Adapterの適格性・計画を使い、実観測・送信許可成立後に実行する |
| Recovery | 認可済みの利用者へ回復参照を返す | 実行資源のexact Recovery情報を返す |
| 完成 | 成果受入などの判断を利用者から受け付ける | Task結果とcleanupを別軸で報告する |

CoordinatorはServerをimport・構成・再exportしない。ServerはProvider、OS、Containerの内部実装へ依存せず、公開APIから必要な結果を受ける。意味契約は[状態・資源詳細](04_Task_Detailed_Design.md)、実装との一致は[実行ライフサイクルの品質定義](../../../07_Quality/Definitions/QA-000003/quality_definition.md)と契約試験で照合する。

単一Taskの拒否結果では、実効Executor Providerが未選択の場合の`executorProvider: null`を正当な未選択として受け取る。上位の省略可能なProvider項目へは投影せず、元の拒否理由、cleanup、再起動要否およびexact回復参照を保持する。未選択だけからEffect 0や資源不存在を推定しない。成功結果のnull、未知Provider、ProxyまたはAccessorは拒否し、欠測・data `undefined`の既存互換は維持する。Accessorを欠測へ読み替えず、Getterを実行しない。

専用の外部送信確認は要求しない。認可済みの依頼、各段の `network-policy.json` による追加通信先、固定選定、Packetと送信範囲の検査は維持し、結果不明時の自動再送は行わない。

## 15. 非目標

- Provider同士の直接spawn
- AIへのmerge、tag、Releaseまたは課金購入Authority
- API key課金fallback
- 永続Activation／Provisioning state
- Platform準備用SupervisorまたはAppContainer bootstrap
- 任意外部Toolへの無制限Authority
- Linux／Remote／Multi-projectの先行抽象化

将来Remote RuntimeやOrganization Runtimeが必要になった場合は、実在する利用者・運用・Authority・Recoveryから新しいArchitectureを設計する。削除済みのLocal Personal準備契約を互換性名目で復活させない。

## 16. Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | CodexとClaude、OS原語、実行Modeの差が存在する。 | Provider差はAI Adapter、OS差はNode.js標準と既存の技術Owner、Task試行・回収の意味はCoordinatorへ閉じる。 | 上位利用側はProvider固有argv、CLI出力やDocker資源操作を持たない。 | 新Provider追加時にAuthority、診断、cleanupの抜けが生じる。 | `coord.provider-selection`、`coord.provider-attempt` |
| Common Contract | Required | この観点を成立させる構造と責務が存在するため。 | Provider実行、子プロセス、独立レビューと回復で、権限、結果、診断、取消、回収の契約を揃える。 | 各経路は同じTask・試行、外部作用の境界と終了後条件を保ち、固有出力を上位へ漏らさない。 | 新ProviderやOS経路だけが別の承認、状態、結果または資源回収規則を持つ。 | `coord.provider-selection`、`coord.provider-attempt`、`coord.task-recovery` |
| Creation／Selection | Required | 役割・固定選定・利用可能性・実行許可の選択が必要である。 | AI Adapterで構成・適格性を解決し、Coordinatorで実Home・固定入口と必要Artifact同一性・現在Operation・完全選定・役割と試行・Packet・観測Home・送信許可をEffect前に照合する。 | 選定とProvider Effectを分け、署名を通常実行資格にせず、独立Trust Policy Frameworkは要求しない。 | 選択後の再解釈や入口別選択で経路が不一致になる。 | `coord.provider-selection` |
| State-dependent Behavior | Required | この観点を成立させる構造と責務が存在するため。 | Task／Attempt／Process／Review／Recovery状態ごとに許可する操作を限定する。 | Effect不明やcleanup未確認を成功状態へ遷移させない。 | 状態分岐の分散で再発行や回復Identity喪失が起きる。 | `coord.provider-attempt`、`coord.task-recovery` |
| Composition／Recursion | Required | この観点を成立させる構造と責務が存在するため。 | 選定・送信許可、編集、独立レビュー、許可された是正・再レビューと、段階ごとの回収を同じ試行へ結び付ける。 | 前段の回収を確かめ、上限時は明示判断なしに次の周回を発行しない。 | 部分成功を全体成功に畳む、または同じEffectを再実行する。 | `coord.provider-attempt` |
| Lifecycle Ownership | Required | この観点を成立させる構造と責務が存在するため。 | 子Process、stream、Container、候補一時領域とRecovery義務をTask／Attemptへ結ぶ。 | 生成したOwnerが移送またはcleanup確認まで責任を持つ。 | 利用側が完了を受け取っても資源と回復義務が残る。 | `coord.task-recovery`、`coord.docker-repair-handoff` |
| External Boundary | Required | この観点を成立させる構造と責務が存在するため。 | Provider、Docker、OS Process、Filesystemを診断可能なAdapterで隔離する。 | 要求・開始・完了・結果搬送・終了後状態を同じOperationで相関する。 | CLIやOS差を成功／不存在へ畳み、原因境界を失う。 | `coord.provider-attempt`、`coord.docker-repair-handoff` |

CodexとClaudeの計画・出力変換はAI Adapter内の共通契約へ揃える。CoordinatorはAuthority、結果、診断、取消とcleanupを共通化し、Provider別の専用実行ファイルを持ち続けない。OS原語はNode.js標準と既存の技術Owner、実ProcessとDocker資源のLifecycleはExecutor／DI、上位の実行順序と保存相関はCoordinatorが所有する。限定unknown終了を通常実行・認証・任意孤児清掃へ一般化しない。

<a id="161-保存統合後のsource構造再設計"></a>

## 16.1. 現行Sourceの責務

公開入口は `src/index.ts`。`api.ts` は認可済みの操作と内部処理を接続する。Serverは公開要求の受付後の引継ぎと認可の監視を担当する。診断・認証・回復・保守のCLIは `crdd-server` の管理サブコマンドが担当する。

| 所在 | 担当 |
|---|---|
| `lifecycle/workspace.ts` | 試行の引渡し・起動・取消・終端とObjectiveの調停。定義と試行の正本は持たない |
| `lifecycle/work-review.ts` | 編集、独立レビュー、限定是正と再レビュー、継続判断へ進む条件 |
| `lifecycle/selection.ts` | 現在の完全選定、Task定義と改訂の固定・照合、追加通信先の読取り。提供元別の実行計画・結果変換はAI Adapterへ委譲 |
| `lifecycle/host.ts`・`lifecycle/execution-process.ts` | 元のHostと作業領域の実体、取得した排他、プロセスの開始・同一性・終了の観測 |
| `lifecycle/environment.ts`・`lifecycle/authentication.ts` | 診断、Dockerの再起動・修復・技術回復、提供元認証とその回復の振り分け |
| `lifecycle/query.ts` | AI履歴と回復記録の照会。AI履歴から現在の試行状態を補わず、照会で回収処置を発行しない |
| `lifecycle/types.ts`・`lifecycle/validation.ts` | Coordinator内の値型、入力検査、結果の投影と不正・観測不能の区別 |

Gitの処置はVersion Control、実プロセスとDocker資源の保証はExecutorとDocker Isolation、定義・試行・待機行列・判断・技術記録の保存は実行モデル、AI履歴の保存はExecution Intelligenceが所有する。Coordinatorはこれらを同じ試行と現在の権限に結び付ける。

<a id="storage-state-ownership-redesign"></a>

## 16.2. 現行の保存と回復の責務

保存と排他の配置・対象別の確定条件は[実行モデルの分割保存](../execution-model/03_Repository_Storage.md#分割保存)を正本とする。通常実行は現在の通知と元の実行所有者、別プロセスからの回復は元の耐久記録と今回の認可・実体観測を使う。二つの根拠は代用しない。

通常終了・中断確定・技術回収の状態遷移は[Taskの詳細設計](04_Task_Detailed_Design.md)で区別する。確定済みの試行の結果や履歴だけを回復権限に使わず、保存確定とロック解放の観測を別に扱う。

旧単一保存の移管経緯・当時の配置は[構造整理計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#38-保存統合後の構造再設計着手)と[保存責務の変更計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-storage-ownership-plan.md)に残す。現行では旧配置を作成・照会せず、[切替手順](../../../19_Workflows/01_Coordinator_Runtime.md#split-work-storage-cutover)に従う。

<a id="ui-spec-detail-placement"></a>

## 上流UI／SPEC Detailとの関係

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000004、ARCH-000005、ARCH-000007、ARCH-000008、ARCH-000010、ARCH-000011、ARCH-000012、ARCH-000014、ARCH-000015のSource Definition | 同Traceability表で上記ARCH-IDへ接続された全Detail ID。[Task詳細](03_Task_Architecture.md)の担当も同じ領域へ統合 | Covered | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |

担当Interaction Relation: `PRT-000002.spec-000002`、`PRT-000002.spec-000003`、`PRT-000002.spec-000028`、`PRT-000002.spec-000029`、`PRT-000003.spec-000004`、`PRT-000003.spec-000005`、`PRT-000004.spec-000002`、`PRT-000004.spec-000006`、`PRT-000004.spec-000007`、`PRT-000005.spec-000008`、`PRT-000005.spec-000009`、`PRT-000007.spec-000011`、`PRT-000010.spec-000014`、`PRT-000010.spec-000015`、`PRT-000011.spec-000005`、`PRT-000012.spec-000017`、`PRT-000013.spec-000018`、`PRT-000016.spec-000021`、`PRT-000016.spec-000026`、`PRT-000016.spec-000027`、`PRT-000011.spec-000016`

本領域は上記Relationの配置責務を局所所有する。Detailを新しい要求として解釈せず、対応ARCH-IDが所有する配置・境界・状態・観測の制約として実現する。

このうち`PRT-000002.spec-000002`／`PRT-000002.spec-000003`／`PRT-000003.spec-000004`／`PRT-000003.spec-000005`／`PRT-000005.spec-000009`／`PRT-000011.spec-000005`／`PRT-000012.spec-000017`のDocker／Process技術担当は[Docker Isolationの局所分担](../docker-isolation/01_Architecture.md#ui-spec-detail-placement)へ接続する。CoordinatorはTask・Authority・対象・保存・保持・通知相関・利用側結果を所有し続け、技術処理の重複Ownerにはしない。受理はTask作成まで、照会は読取り、次行動は分類までで新しいEffectを追加しない。診断は修復／再起動の許可を含まず、結果再取得もDocker再実行を要求しない。モデル選択28／29はAI Adapterとの上位接続のままDIへ移さない。中央表のCoveredは配置対応であり、未観測境界やCapability全体の完成を意味しない。

## 保存方式の切替確認

現在状態、有限履歴、Evidenceを分け、物理切替と診断搬送の未実装範囲を明示した。unknown終了を今回の限定Classに留め、過去unknown保持と新規受付を別判定にした。

OPEN: 保存確定、履歴上限、既存回復の移行と限定Classの実接続・反証は未完了。該当境界の実装前に具体化し、実境界の反例と独立確認が揃うまで完了としない。


### 廃止したCoordinator署名準備領域の処置

Coordinator固有署名ToolとManifest設定を撤去したため、現行Runtimeは`.crdd/tmp/signature/`を作成・読込み・回復しない。旧`preparation.json`・Lock・pending・workと正式Manifestの自動移行は実装しない。フロントAIが現在参照、非使用、exact Rootと所有実体を照合し、唯一の必要な成果物を保全してから旧一時物を清掃する。名前や経過時間だけを削除許可にせず、秘密鍵・Local秘密設定・歴史Evidenceは対象へ含めない。

将来の正式配布署名が必要になった場合は、配布物の具体的Consumerと既存標準手段から再評価する。廃止した汎用artifact-signingを前提にしない。旧準備領域や通常Runtime資格を再導入する根拠にはしない。

### 現在状態と利用側接続の評価

縮小Snapshotの基本情報・回復・搬送の相関と、元版／次版／exact bytesの保存形式は局所照合済みである。本番保存、限定終了と全利用側の実接続・実境界反証は未完了であり、設計の自己確認を実装Passにしない。

Checklist評価根拠: §2.3／2.4の公開操作・実Consumer、Provider分割、現在状態の保存時点と旧回復の処置により、Component、Interface、Data／StateおよびSequenceを具体化した。実移管・本番接続は未評価である。QA-000006へ通知・保存・限定終了・未署名通常入口・必要Artifact同一性と旧署名Gate撤去の検証義務を渡した。実観測と必要な実Provider E2Eは未完了である。任意正式配布署名は別の適用範囲に限定する。

HomeLeaseの解放観測は、既存Recovery Ownerが実`release()`の成功直後に元の回復Capability・管理Capability・操作ID・回復参照へ保持する非Authorityの事実である。旧recordの消費後も、元Capabilityが存在する間は同じ相関だけで照合できる。abandonや保存値、コピー結果は実解放の根拠にならない。終端Writerの`released`への変更はこの根拠を必須とし、全清掃成功にはHost・五purpose・Mount・HomeLease・回復完了を共同照合する。このProcess内接続を新Process再入場の証明や本番Producer一体切替済みとして扱わない。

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
