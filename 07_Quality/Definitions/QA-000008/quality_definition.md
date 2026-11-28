# QA-000008 Runtime Dataと資源Lifecycleの検証定義

## 保存領域の観測と保存Ownerの現在性

形式v8の保存識別値は、正規ディレクトリと確定した実体から導く。実体識別値の欠測では発行せず、保存中の元実体や上位の利用許可が失効した場合は停止する。旧形式は不存在と区別し、初期化や保留ファイルの作成で上書きしない。

Gitのない試験用ディレクトリに対し、公開の定義初期化・計画保存・再読取りを確認する。短期排他の競合・強制終了試験は同一の確定ディレクトリを別Processへ渡して実行し、起動位置から保存先を探す処理は試験対象にしない。

旧来のRepository参照を通常保存へ渡しても、準備処理・排他取得・保存領域の作成に進まないことを確認する。Git配置が変化しても保存先の実体と上位の現在性が有効なら保存結合は変わらない。実行モデルのSourceとPackage宣言にVersion Controlの型・実装依存がないことを公開境界試験で固定する。

回復の現在性は上位から通知する。Gitのない試験先でも回復照会ができること、現在性が失効した場合は回復照会を成立させないこと、旧来のRepository参照だけでは回復照会を受理しないことを確認する。上位の試験では参照した改訂が変わると回復用途が失効し、終端保存には回復用途の改訂条件を持ち込まないことを確認する。

初めて修復結果を保存するときは、保留ファイルの再flush中に改訂が変われば正本を置換せず、最終読戻し中に改訂が変われば置換済みでも保存成功を返さないことを確認する。いずれも回復参照を返し、排他を解放し、履歴の確定へ進まない。

私有の物理領域操作はGitのない試験ディレクトリで確認し、起点の欠測を領域不存在と区別する。既存領域を新規作成とみなさず、公開保存入口では従来の不正Root・Owner失効・Lock解放不明・親置換・部分保存の拒否を維持する。物理領域操作の単独成立を、普通の保存や回復を認可できる根拠にしない。

履歴を更新・照合する基点は取得済みの保存Ownerから得る。別の保存先へ向けられた場合は双方の履歴と保留ファイルを変更せずに停止し、履歴の破損・観測不能は正常な欠測と区別する。複数リンクの履歴を拒否する試験では、リンク数の観測値を注入し、OSによるリンク作成自体は検証対象にしない。物理保存実装がVersion Controlを直接参照しないことは、既存の利用元一覧でも確認する。

明示初期化・実行Queue受付・Host操作の開始記録で使う保存準備は上位が担当する。実行モデルの初期化試験では準備の失敗・結果不明で領域を新設せず、既存の失敗分類と回復参照を保持すること、既存状態には準備を呼ばないことを確認する。HTTPの実行定義試験では、不正な要求ではGit除外を変更せず、有効な初期化でのみ除外を登録して状態を保存することを確認する。

## Git対象の変更観測

既存`RFD-IT-013`で、借用先の同一性、開始時の未Commit変更の保持、Reviewerの読取り範囲と大きな本文の搬送を確認する。追跡済みファイルと無視されていない未追跡ファイルだけを対象とし、一覧取得の失敗を空一覧に読み替えない。

Reviewerへの受渡しは同じ試験で、許可本文・明示された不存在・無視対象の非搬送、読取り不明と認識済み機密の拒否を確認する。Task開始時はツリーをGitで走査せず、レビュー準備で一度だけGit可視Pathを列挙する。本文は作業領域へ書き込まない。TaskはWorkspace内の変更を全件観測したとは報告しない。

マージ競合中の専用Workspaceでも、ファイル編集・レビュー用の候補観測は通常Index、専用BranchのHEAD、`MERGE_HEAD`を変更しない。TaskはGit Object、専用Ref、一時Indexを作らず、旧操作に記録済みの専用Refだけは期待値付きの既存回復を別途確認する。競合の確定・通常Commit・Remote操作はTask実行の検証とは分ける。

## 借用専用Snapshotの境界

同じ`RFD-IT-013`で、借用対象の省略・不正値から自己所有Workspaceへ切り替えないこと、許可範囲外のファイルをReviewerに渡さないこと、認識済み機密のPath・入れ子Path・本文を送信しないことを確認する。是正後の再レビューは最新の許可本文を取得する。Executorが作業した全ファイルの帰属や、許可範囲外の実書込みの全件検出はTaskの保証に含めない。

## 保存Consumer閉包試験のOwner

`RDL-IT-001`の`storage-consumer-closure.integration.test.ts`はCRDD Serverの統合試験に配置する。複数モデル・Executor・Workbench・MCPの本番Sourceを照合するため、Coordinator・EMの試験からServer側のSourceを前提にしない。既存の固定所在・raw Root拒否・失敗結果搬送・未登録Consumer検出を維持し、Catalog・Symbolを新Owner／Pathへ、試験の固定期待集合を現役Consumerと共通Lock所在へ追従する。非Ownerの任意Root構築を許容する例外へ広げない。移動を新しい品質合格や実保存・実回復の成立へ換算しない。

現在の閉包試験では、Coordinatorの実行用Host領域と実行モデルの一時領域を分ける。名前付き領域の準備は、Host作成OwnerのoperationsとAttempt保存Ownerのtmpを、それぞれ確定したRepository参照と対応付ける。operationsの利用元をHost作成・回復Ownerに限定し、領域の登録をraw Root構築の許可にしない。別Consumer・別領域・未登録領域・raw構築を負例で拒否する。

Host作成・回復とそのwx排他は名前付き所在から接続し、既存の正式ID・同じLock名と取得順を維持する。ERB-IT-003の限定試験で、正規Repository参照とOP ID、raw入力の発行0、Lock残存・通常解放、子Root存在・明示不存在・親欠測／不正を区別する。RDL-IT-001はResolverへの検証済み入力のrootと、返却した保存Rootの不正な利用を混同せず、返却Rootの直接利用・分割代入・親逆算を拒否する。

## 未接続Temporary Operationの退役 — 2026-11-12

旧署名準備の本番Callerがa04ecb703で撤去されたため、実行モデルのTemporary Operation実装・専用IT／ST・fixture二個を代替なしで退役する。active Catalogの`runtime-data:integration:temporary-operation-lifecycle`と`runtime-data:system:temporary-operation-cleanup`を退役し、過去の結果は変更Evidenceへ残す。`RDL-IT-003`・`RDL-IT-004`・`RDL-ST-002`の正式ID・元の検証義務は削除せず、この旧一時操作APIに対応した自動化sliceだけを現行適用範囲から外す。これを正式項目全体のPass、未評価範囲の免除又は一般清掃保証の成立としない。

通常State／Attempt／履歴の保存・回復・Root／Path・実体・Lock・CASは維持する。退役APIの成功を期待するだけの代替試験は作らず、現役state-io／保存Consumer閉包／共通wxの既存試験で共有処理の非退行を確認する。過去保持物は走査・操作せず、旧一時文書が不存在とは主張しない。

## 実行モデルの24 Source配置への追従 — 2026-11-12

既存のState／History／Decision／Task／Attempt／Workspaceの検査・保存・終了・回復項目を、各モデルのcrud／validation／typesとstorage/store／lockへ対応付ける。正式項目のID・評価を移動だけで変更しない。Source抽出・私有import・故障注入を新Ownerへ接続し、Stateの短命Mapと一回使用Protocolを同じ実体で確認する。旧PathのWrapperや試験用のRoot公開を追加せず、機密検査はCoordinatorの送信境界試験で確認する。

保存先・Schema・Hash・Identity・Lock・CAS・現在性確認・保持条件・部分Effect／Cleanup・回復参照は維持する。EM既存32 Suiteと影響する利用側の限定結果は変更Evidenceへ記録し、全体回帰・実AI／Docker・過去保持物の成立を主張しない。

## 構成モデルの責務配置とManifest読取り — 2026-11-12

既存`RDL-UT-005`のManifest値検査、`RDL-IT-001`の固定config観測・保存・実体検査を構成モデルの15 Sourceへ対応付ける。`readRepositoryManifest`は従来のUTF-8置換復号後本文のHash、真正不存在、不正Schema、Symbolic Link・読取り中の差替え・close失敗を区別し、読取りで書込みを開始しないことを確認する。有効hardlink、不正byteの置換受理、BOM拒否、正常多byte、同本文へ復号される異byte列の同一Hashと、異本文の異Hashを対照する。保持設定はCoordinator／EIの値を読むだけで、履歴本文の保存Ownerを変更しない。

本番未接続の旧共有バックエンドの信頼ポリシー検査と専用2試験を撤去する。`RDL-UT-005`全体は退役せず、ManifestとAMの現役Path分類試験を維持する。AI選定に固有のJSON重複Key・data descriptor・Proxy／accessor拒否をManifestや保持設定へ横展開せず、両者の従来のJSON.parse条件を保持する。既存Schema・実体照合・Lock Identity・CAS・元Effect／回復参照は保持し、試験Pathの変更だけで既存の正式評価を成功へ変更しない。容量上限の再導入、全体回帰、実AI／Docker、過去保持物の操作は今回の検証に含めない。

## 検証報告の専用化 — 2026-11-12

既存RDL-UT-005／RDL-IT-001のうち、報告本文・sidecar・中断intentのbyte／Hash／実体照合、部分保存・観測不能・削除対象外保全をExecutorのreport UT／ITへ接続する。共通Lock・本番State・判断保存の保証はDomainの既存試験が所有し、報告保存の成功で代用しない。旧Domain committed-jsonの本番公開と専用試験Pathは退役する。容量制限付きReaderはState・設定・AM・CLIの現役Consumerに必要な一実装を維持し、用途別コピーを増やさない。

## Runtime Domain共通保存の追加シナリオ — 2026-10-27

[単一保存契約](../../../06_Architecture/Details/execution-model/01_Architecture.md#storage)と[検証への引渡し](../../../06_Architecture/Details/execution-model/01_Architecture.md#verification)を既存RDL項目へ接続する。新Local Item・総数変更は行わず、すべてNot Run。

| 既存項目 | 入力・刺激／Oracle | 終了後に確認するもの |
|---|---|---|
| RDL-IT-001、RDL-IT-003 | 管理実行区画を持つ状態へCore更新、ClaimとCoreの同時CAS、対象Hashのみ／全体Hashのみ差。一方だけ確定、古いAutomationの上書き0 | 元unknown・Recovery ID・Lease・受領・配送・履歴pendingと非対象の相関保全。Docker／Provider呼出し0 |
| RDL-IT-003、RDL-ST-002 | 実Filesystemのwrite／replace／読戻し／Lock解放／応答喪失、history確定後state未確認を分けて刺激 | 保存発行と確定・解放を区別した結果。元改訂・行Hash・時刻・exact参照を保持し、重複append・自動再送0 |
| RDL-IT-001、RDL-IT-004 | 合成の旧新領域、未解決あり、Owner不明、未知Schema、既存v5の管理必須fieldをCoreに流用する候補 | 不在を新品扱いしない。旧新対応の全数表と別有効化承認がない間は実移行・削除0 |
| RDL-UT-005、RDL-IT-003 | state16MiB、UTF-8・Root・実体差、既存pending、一般JSON sidecarとの取り違え | 上限境界、観測不能と不存在の区別、短期Owner終了確認。Lock marker削除を排他解放としない |

一回出版・五Contextの技術的成立確認はQA-000003の追加シナリオを併用し、同じ実測を二重の結果数へ数えない。Schemaのfield対応と新識別子、フロントAI移行の具体手順は実装前の検証入力であり、今回の資料追加だけで完成としない。

## Coordinatorの単一保存・履歴移送 — 2026-10-22

[単一保存Lifecycle](../../../06_Architecture/Details/coordinator/04_Task_Detailed_Design.md#unified-storage-lifecycle)へ既存`RDL-IT-001`／003／004、`RDL-ST-002`、`RDL-UT-005`の条件を追加する。新方式はNot Runで、旧二Stateの成功結果を継承しない。

- 一つの検証済みRoot、保存改訂、変更前Hash、短期排他から全区画を更新する。Taskの業務世代・Owner世代・受付世代を保存CASと混同しない。
- state／historyそれぞれのcreate・write・flush・rename・読戻し・解放を実Filesystemで中断させ、Effect未発行と発行後不明を区別する。状態候補・元版の不一致、Root／実体差、観測不能を空状態へ畳まない。
- history出版済み・state未確認の再入場は、同じIdentity・時刻・行Hashで確認し重複appendしない。履歴確定前に元結果を消さず、未確定移送・未解決回復を30日期限整理へ含めない。
- 履歴確認前の耐久Consumer受領保存を拒否する。結果保存済み未受領と、受領・内部配送待ち解消の同一更新後の応答喪失を別の中断窓として実保存で確認し、Provider再実行・二重適用・再受領を起こさない。
- 同じ結果、回復義務、技術cleanupと受理事実が二つの正本に保存されないことをSchema・実保存・再入場で確認する。参照・業務状態の導出・履歴要約・短命置換候補を、別の実行結果や二重Authorityへ読み替えない。
- 保存Lock保持中の外部待機・通知・Docker処置・再取得を拒否し、解放不明は成功にしない。`state.lock` marker削除をOS排他の解放証明にしない。
- Task／Operationを整理してもWorkspace、統合・採用結果、必要な受理と回復参照が失われないことを確認する。Host保護判断は別正本のまま、通常履歴期限対象外とする。
- 旧二保存形式と未知Schemaは拒否し、互換Readerや二重書込みを残さない。フロントAIによる移行手順の検証と、今回禁止されている②保持物の処置を分ける。

通常保存・読戻しと実子Processの中断観測を用い、突然の電源断・任意OS・実Docker／Providerの未観測保証を試験件数から生成しない。

## Repository追加通信設定の読取り（2026-10-21）

`RDL-IT-001`の`network-policy.integration.test.ts`は公開Readerを検証済みRootと自己生成Fileへ接続し、親・File不存在だけの既定値、明示空、未Commitの現在値、深い不変Snapshot、別Repository非共有、重複／escape重複Key、型・版・件数・文字数・16KiB・UTF-8の境界を確認する。File以外・hardlink・File／親Identity差・読取り不能・不在再確認前の出現はunavailableとし、値を返さない。read故障でも取得済みdescriptorを閉じる。設定の取得成功を追加通信の許可・実強制成立へ拡張しない。

## Workspace方式の追加検証条件（2026-10-17）

Merge分析資料は既存`RDL-IT-001`／003へ追加する。最初のMergeでの`merge-result.md`生成と後続Mergeでの更新、対象Workspace・取込Commit・分析Taskとの相関、要点・未解決事項・Decision参照の保存と読戻しを確認する。保存拒否・読戻し不明・中断・対象更新時は資料の未確定／古さを表示し、分析完了と誤認しない。保存失敗を先行Mergeの未実施・自動Rollback・成果削除へ変換せず、同じ対象の未完了保存へ戻る。Task／Decision本文や全ログを重複した正本として蓄積しない。

[Workspace詳細](../../../06_Architecture/Details/coordinator/05_Workspace.md)の`domain-model.workspace-placement`（ARCH-000011／000009）を導出する。`RDL-UT-005`はDirect／Isolated・一時資源／継続成果・参照中／清掃可能の分類、`RDL-IT-001`／004はTool Runtimeと対象Repository、linked worktreeから所属Rootへの解決、一般再帰／AI収集／Build入力の除外と明示読取りを確認する。`RDL-IT-003`／`RDL-ST-002`は実行失敗・取消・途中破棄で既存成果と参照を保全し、許可された実行資源だけを回収する。`RDL-UAT-006`は継続Workspaceの保持・破棄と未解決資料を利用者が区別できるか評価する。旧Candidateの168時間や通常履歴の30日をWorkspace一律削除へ転用しない。共通Tool Runtimeのログ／Cache／一時物へ他Repositoryの本文・秘密値を混在させず、確認不能を不存在にしない。

本節の新方式はすべてNot Run。既存Local Itemの元結果・旧方式のEvidenceは維持し、新方式の実装／接続／実測へ継承しない。詳細Schema・操作許可・dirty／Commit処理の未決は該当実装前の停止条件とする。条件区分は正常・境界・準正常・異常・回復を扱い、UTの値判定、ITの実保存／実Git／実Mount、公開ST、利用者UATを相互代替しない。

成果物種別: Quality定義
Quality ID: `QA-000008`
検証目標: Repository-local `.crdd`とOS管理Runtime Rootにおける用途、Owner、耐久性、保持、清掃および回復を全Lifecycleで確認する
主な試験段階: Unit／Integration／System
状態: Canonical
維持責任者: Qual-Lab

## 1. 情報源と網羅条件

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
|---|---|---|---|---|
| [REQ-000015](../../../01_Discovery/Definitions/REQ-000015/requirement.md) | `req-000015.qa-000008` | Requirement Definition（成立条件・失敗・検証意図） | リポジトリ内 .crddを検証済みリポジトリの基点フォルダ直下だけに作る。リポジトリ設定、耐久状態、回復情報、再生成可能tmpを区別する。リポジトリ横断の集約情報をリポジトリ内 基点フォルダへ混在させない。subdirectory起動、複数リポジトリ、追跡設定、一時物、回復残存を作り、書込み基点フォルダと分類を観測する | UT／IT／ST | `RDL-IT-001`、`RDL-ST-002`、`RDL-UT-005` |
| [REQ-000022](../../../01_Discovery/Definitions/REQ-000022/requirement.md) | `req-000022.qa-000008` | Requirement Definition（成立条件・失敗・検証意図） | 作成時に責任者、用途、保持、清掃、回復条件を記録する。成功、失敗、取消の全終了経路で残存と削除可否を判定する。参照中、由来不明、観測不能、回復途中を削除せず明示状態で返す。全終了経路、プロセス crash、清掃再入場、参照中、由来不明、期限超過を作り、残存、回復、最終不存在を観測する | IT／ST | `RDL-IT-003`、`RDL-ST-002` |
| [UX-000017](../../../02_UX/Definitions/UX-000017/ux_definition.md) | `ux-000017.qa-000008` | UX Definition（利用者成果・重要場面・重要な失敗） | 保存場所の内部構造を推測せず、保持すべき状態と一時物を区別して安全に作業を継続・終了できる。重要場面「永続化または削除の直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。用途不明の書込み、名前や時間だけの削除および別リポジトリへの波及を反証する | IT／UAT | `RDL-IT-003`、`RDL-IT-004`、`RDL-UAT-006` |
| [UX-000022](../../../02_UX/Definitions/UX-000022/ux_definition.md) | `ux-000022.qa-000008` | UX Definition（利用者成果・重要場面・重要な失敗） | 失敗後に残存の由来・影響・再入場先を理解し、必要な回復を行って不存在まで確認できる。重要場面「削除または回復を選ぶ場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。清掃要求だけの完了表示、別処理の巻込みおよび不明状態での削除を反証する | IT／ST／UAT | `RDL-ST-002`、`RDL-IT-003`、`RDL-UAT-006` |
| [IA-000012](../../../03_IA/Definitions/IA-000012/ia_definition.md) | `ia-000012.qa-000008` | IA Definition（情報・関係・状態・見つけ方） | 保存場所の内部構造を推測せず、保持すべき状態、一時物、回復義務を安全に扱う。UX-000017: 一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown）。UX-000022: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） | IT／ST | `RDL-ST-002`、`RDL-IT-003`、`RDL-IT-001` |
| [UI-000003](../../../04_UI/Definitions/UI-000003/ui_definition.md) | `ui-000003.qa-000008` | UI Definition（認識・操作・Feedback・失敗表示） | 失敗後に同じ作用を重複させず、安全な回復方法を選べる。UX-000004: 再試行・回復・清掃の違いを理解する: 同じ外部作用（Effect）を再発行する直前: 外部作用（Effect）状態・回復対象の識別情報・終了条件を示す: 結果不明の処理を新規実行して外部作用（Effect）の二重実行を起こす。UX-000022: 残存資源の由来・保持・清掃・回復を理解する: 削除または回復を選ぶ場面: 残存・観測不能・不存在を区別する: 名前や経過時間だけで由来不明物を削除する。UX-000004／IA-000003: 失敗後の作用なし／作用済み／不明、回復要／不要: 失敗→作用状態→同じ依頼の結果→回復処置または再試行。UX-000022／IA-000003: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消。UX-000022／IA-000012: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認 | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-004` |
| [UI-000011](../../../04_UI/Definitions/UI-000011/ui_definition.md) | `ui-000011.qa-000008` | UI Definition（認識・操作・Feedback・失敗表示） | 必要な状態だけを保持し、不要になったデータを安全に清掃できる。UX-000017: 実行時データの所有場所と一連の状態変化を理解する: 永続化または削除の直前: 用途別領域とcleanup条件を明示する: subdirectoryや別基点フォルダへ同名データを作る。UX-000022: 残存資源の由来・保持・清掃・回復を理解する: 削除または回復を選ぶ場面: 残存・観測不能・不存在を区別する: 名前や経過時間だけで由来不明物を削除する。UX-000017／IA-000012: 一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown）: 作業→データ用途→保持判断→清掃→不存在確認。UX-000022／IA-000012: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認。UX-000022／IA-000003: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消 | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-001` |
| [SPEC-000005](../../../05_SPEC/Definitions/SPEC-000005/spec_definition.md) | `spec-000005.qa-000008` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 処置の発行だけで完了せず、終了後確認によって義務を解消する。境界: 対象Root／隣接Root、由来確定／不明、終了後確認済み／未確認を分ける。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0」と矛盾する結果を返さない。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。副作用: 対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-004` |
| [SPEC-000016](../../../05_SPEC/Definitions/SPEC-000016/spec_definition.md) | `spec-000016.qa-000008` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: Repository-localとOS管理領域を混同せず、終了時に残存義務を確認できる。境界: Repository-local／OS管理Root、耐久／一時、参照中／清掃可能を分ける。失敗: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する」と矛盾する結果を返さない。失敗: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。副作用: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | IT／ST | `RDL-IT-003`、`RDL-IT-001`、`RDL-ST-002` |
| [ARCH-000011](../../../06_Architecture/Definitions/ARCH-000011/architecture_definition.md) | `arch-000011.qa-000008` | Architecture Definition（責務・境界・状態・故障） | temporary／durable／recovery_required／cleanup／unknownを用途別に分ける。Repository-local情報を自Repoに集約し、共有Serverが所有する管理状態はOS管理Rootへ分離する。所有する責務: Repository-local .crddとOS管理Runtime Rootの用途、Owner、耐久性、保持、清掃。所有しない責務: 各Toolの業務データ意味、任意Pathへの書込み、由来不明残存の削除。主な外部境界: Filesystem、Repository Root、OS-managed Runtime Root。SPEC-000016: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。Effect: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT | `RDL-IT-001`、`RDL-IT-003`、`RDL-IT-004` |
### Architecture詳細設計入力

| 詳細設計領域 | 受け取る成立条件 |
|---|---|
| [各モデルの保存配置](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md) | Repository-local／OS管理Root、用途、保持、清掃、回復 |
| [semantic-coverage](../../../06_Architecture/Details/semantic-coverage/01_Architecture.md) | 生成BundleのRepository-local公開、置換、失敗時の一時物回収および再観測 |

| [configuration-model](../../../06_Architecture/Details/configuration-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |
| [execution-model](../../../06_Architecture/Details/execution-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |
| [document-model](../../../06_Architecture/Details/document-model/01_Architecture.md) | Semantic出版の元対象・保存不明・一時物の終了と保持。活動CRUD・Context読取りとは観測を分ける |

退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. Lifecycle

```text
[検証済みRoot]
      ↓
[用途とAreaを選択]
      ↓
[書込み／公開]
      ↓
[保持・期限・参照を判定]
      ↓
[対象限定cleanupまたはRecovery]
      ↓
[不存在を再観測]
```

## 3. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Required | Path分類、保持・清掃・回復判定 | N/A | Filesystem Effect前に分類規則を反証するため |
| IT | Required | Repository Root、Runtime Root、Filesystem、Recovery Storeの境界 | Related 2 Blocks | 作成から清掃・回復までを局所化するため |
| ST | Required | Tool実行から終了後の全Path不存在／保持まで | System/E2E | tmp作成成功だけでLifecycle完成にしないため |
| UAT | Conditional | 運用者が残存物と回復義務を判断する場面 | User Acceptance | 手動判断が必要な残存状態を対象にする場合に必要 |

### 条件区分の適用

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
|---|---|---|---|
| 正常 | Required | RDL-IT-001 | 通常の成立経路を独立して確認する。 |
| 境界 | Required | RDL-UT-005、RDL-UAT-006、RDL-IT-007 | 値、Authority、情報、責務または利用者判断の境界を確認する。 |
| 準正常 | Required | RDL-ST-002 | 継続可能な分岐、保留、観測不能または診断状態を成功へ畳まない。 |
| 異常 | Required | RDL-IT-004 | 不正入力、故障または拒否経路を通常成功へ畳まない。 |
| 回復 | Required | RDL-IT-003 | 失敗・取消後に同じIdentityと義務で安全に再入場できることを確認する。 |

## 4. 検証項目

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `RDL-IT-001` | 正常 | IT | Filesystem／Placement | Repository Root・Runtime Root→Filesystem Writer | Adjacent 1 Block | 検証済みRepository Root、Repository-local耐久データ・tmp、OS管理横断Session | 各用途のデータを作成する | RDL-IT-001として、「各用途のデータを作成する」前後のRepository Root・Runtime Root→Filesystem Writerについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 用途に合う唯一のAreaとOwnerへ配置 | RDL-IT-001、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「用途に合う唯一のAreaとOwnerへ配置」および終了後条件「Root直下や別Repositoryに余分な物なし」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | Root直下や別Repositoryに余分な物なし | Automated |
| `RDL-ST-002` | 準正常 | ST | Lifecycle／Cleanup | Tool→保持判定→Filesystem cleanup→不存在観測 | System/E2E | 完了・取消・期限到達した対象、再生成可能tmp、引用・Recovery参照 | 保持要否を再観測し対象だけcleanupする | RDL-ST-002として、「保持要否を再観測し対象だけcleanupする」前後のTool→保持判定→Filesystem cleanup→不存在観測について、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 引用とRecovery義務を再観測し、対象だけcleanup | RDL-ST-002、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「引用とRecovery義務を再観測し、対象だけcleanup」および終了後条件「対象不存在と別所有物の非削除を確認」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 対象不存在と別所有物の非削除を確認 | Automated |
| `RDL-IT-003` | 回復 | IT | Safety／Recovery | Cleanup Planner→Filesystem Observer→Recovery Store | Related 2 Blocks | 由来不明、参照中、link・reparse、観測不能、競合Writerの各残存物 | 各残存物へcleanupを要求する | RDL-IT-003として、「各残存物へcleanupを要求する」前後のCleanup Planner→Filesystem Observer→Recovery Storeについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 経過時間や名前だけで削除せず、同じIdentityの回復義務を保持 | RDL-IT-003、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「経過時間や名前だけで削除せず、同じIdentityの回復義務を保持」および終了後条件「別候補／別Repository Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 別候補／別Repository Effect 0 | Automated |
| `RDL-IT-004` | 異常 | IT | Contract／Path Policy | Runtime Data API→Path Policy→Filesystem | Adjacent 1 Block | tmp内だけにある再開State、用途未登録Top-level作成要求 | tmpからの再開と未登録Pathへの書込みを要求する | RDL-IT-004として、「tmpからの再開と未登録Pathへの書込みを要求する」前後のRuntime Data API→Path Policy→Filesystemについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 利用／作成を拒否し、正式Areaへの移行を案内 | RDL-IT-004、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「利用／作成を拒否し、正式Areaへの移行を案内」および終了後条件「不正Pathへ新規Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 不正Pathへ新規Effect 0 | Automated |
| `RDL-UT-005` | 境界 | UT | Classification／Retention | Path分類、保持、清掃、回復判定規則 | N/A | durable、temporary、recovery_required、cleanup、unknownの各用途・状態 | 配置先、保持要否、清掃可否を判定する | RDL-UT-005として、「配置先、保持要否、清掃可否を判定する」前後のPath分類、保持、清掃、回復判定規則について、入力差分、判定結果、欠落・重複・不一致および理由codeを記録する | unknownをcleanup可能へ畳まず、用途ごとの唯一の処置を返す | RDL-UT-005、固定入力「durable、temporary、recovery_required、cleanup、unknownの各用途・状態」、観測した差分と理由code、Oracle判定「unknownをcleanup可能へ畳まず、用途ごとの唯一の処置を返す」および終了後条件「Filesystem Effect 0」を保存する | Filesystem Effect 0 | Automated |
| `RDL-UAT-006` | 境界 | UAT | Acceptance／Retention | 実行時データ・残存資源・回復義務→利用者判断 | User Acceptance | durable、temporary、recovery_required、cleanup_eligible、unknownを含む状態表示 | 利用者が保持、回復、清掃または保留を選ぶ | 表示された用途、由来、参照状態、不完全性および利用者判断を記録する | 内部配置を推測せず必要な状態を保持し、由来不明や観測不能を削除せず安全に終了できる | RDL-UAT-006の状態表示、利用者判断、清掃・回復結果および不存在確認 | 判断前にFilesystem Effect 0 | Manual |
| `RDL-IT-007` | 境界 | IT | Atomic Bundle Publication | Semantic Bundle Publisher→Filesystem | Direct Boundary | 完全Bundle、Root外、link、置換競合、部分書込み反例 | 一時fileから完全Bundleを原子的に公開する | Root、temp／final Path、byte数、置換結果、cleanupを記録する | Root内の完全Bundleだけが公開され失敗時に部分成果物を残さない | 入力Hash、Path分類、公開結果、cleanup、判定 | temp残存0、部分公開0 | Automated |

## 5. 評価とEvidence

Filesystem APIの成功または削除要求を終了根拠にしない。Passには、対象RootとIdentityの再観測、公開後byte、参照の不在、対象の不存在および別所有物の非削除が必要である。

## 追加試験種別の適用

| 種別 | 適用 | 確認する範囲 | 実行許可 | 未実行時の扱い |
|---|---|---|---|---|
| RT | Required | 変更した意味と利用側から、再実行する既存Local Itemを選ぶ | Changeの通常検証範囲 | 未選択の範囲を明示し、選択した回帰の結果で評価する |
| PT | Conditional | 対象、負荷上限、費用／Credit上限、中止条件および清掃条件を事前に固定した場合だけ設計する | Human Explicit Authorization | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |
| LT | Conditional | 対象、継続時間、資源／費用上限、中止条件および清掃条件を事前に固定した場合だけ設計する | Human Explicit Authorization | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |

## UI／SPEC Detailからの観測条件

Source Definition由来の検証義務を維持し、Detailは具体的な観測境界として同じ検証目標へ統合する。

| Detail Source | Source Definition | 追加する観測条件 | 処置 |
|---|---|---|---|
| [SCR-000003／PRT-000003](../../../04_UI/Details/Areas/operation/SCR-000003/screen.md) | UI-000003 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000011／PRT-000011](../../../04_UI/Details/Areas/configuration-trust/SCR-000011/screen.md) | UI-000011 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [BHV-000005](../../../05_SPEC/Details/BHV-000005/behavior.md) | SPEC-000005 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000016](../../../05_SPEC/Details/BHV-000016/behavior.md) | SPEC-000016 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000003.spec-000005`、`PRT-000011.spec-000005`、`PRT-000011.spec-000016`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

共通保存ReaderのFile ID表現は、Windowsの上位bit付き64bit値をlstat／fstat両側で同じ値へ正規化できること、POSIX負値・ゼロ・範囲外・型不正・link・dev／birthtime不正と別実体を拒否することを確認する。Domain Reader、VC配置観測、Coordinatorの三取得点、Orchestratorの保存・再読・開始前取消を接続し、Reader単体の成功だけから上位の完了を主張しない。履歴・保存済みIdentityの変換や安全条件の省略は行わない。

`RDL-IT-001`ではWorkspaceの名前付き領域とVC物理Ownerを照合し、上位による固定Path再構成、VC内の別用途raw Root、未知Consumerを拒否する。保護Mount先の観測は作成0、準備は空Directory一件だけ、既存内容の保持、File／link／観測不能時の変更0を確認する。raw Rootは公開せず、Git Worktree操作・新たな状態管理へ責務を広げない。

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
