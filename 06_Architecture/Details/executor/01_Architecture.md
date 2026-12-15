# Provider単段Executorの詳細設計

成果物種別: Architecture詳細設計
詳細設計領域: executor
状態: Candidate（非AI検証対象）
維持責任者: Qual-Lab
最終更新日: 2026-12-15

ExecutorはProvider一段を一試行として、開始・取消・終了待ち・結果解釈、Docker Isolation（DI）の技術実行・回収とProvider Home実排他の取得・解放を所有する。用途は通常Attempt（Task・助言）、AIツール認証、合成隔離Probeの三つである。選定・送信範囲・Task順序・耐久状態はCoordinator、保存モデルは実行モデル（execution-model）、技術的なDocker処置はDIが所有する。構成の変遷と検証結果は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)を参照する。

## 基本設計との関係

作業役・レビュー役の出力がAI Adapterの公開解析入口へ届くことは、Executorの試験（`tests/unit/task-summary-delivery.contract.test.ts`）で確認する。Workbenchの説明文表示診断は持たない（[経緯](../workbench-server/01_Architecture.md#summary-observation-owner)）。ExecutorからCo機密検査やWorkbenchの実行結果形式を参照しない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000008](../../Definitions/ARCH-000008/architecture_definition.md) | Provider単段のProcess・取消・終了と元回復証拠 | Covered |
| [ARCH-000015](../../Definitions/ARCH-000015/architecture_definition.md) | 同期準備の直接搬送・結果正規化。Taskの順序判断は上位へ残す | Covered |

## Host実行環境の窓口

通常Attemptの構成入力は`{ settings, paths: { tmp } }`とする（操作ごとの管理Directoryは受け取らない）。Coordinatorが既存準備内で所在と利用許可を確認し、Executor／DIは値を独立捕捉する。DIはprepareIsolationで使用するMount元の元実体を捕捉し、同じ共通実行Contextで開始・短期Command・回収前に照合する。通常Cleanupは共通実行Context内のReceiptを使用し、上位記録の再照会やfallbackを行わない。Receipt欠測は未要求・不存在へ補完せず、回収未確認として保持する。元Control照合、Home排他、必須保存通知、Process終了不明の扱いは維持する。

三用途のOptionsは、上位が`initializeIsolation`で取得したDI正本の`IsolationSettings`を`settings`に受け取る。各入口の設定検査はDIの公開関数`captureIsolationSettings`に一本化し、Executorで独自の項目検査を持たない。これによりLinux形式の設定を入口で誤拒否しない。LinuxのDocker操作はDIの準備が資源発行前に拒否する。ExecutorはHostの環境変数やユーザー所在を再取得せず、Provider Home・管理領域・一時領域をこの設定から推測しない。`inspectResources(target, settings, options?)`／`cleanupResources(target, settings, callbacks?)`にも同じ明示設定を渡す。設定をResourceSnapshot・保存投影へ追加しない。

Docker環境の通常起動・再起動・修復（`startDockerEnvironment`／`restartDockerEnvironment`と関連型）はExecutorから再公開しない。環境の同期観測（`inspectDockerEnvironment`）はDIの内部の観測操作であり、DIのRootにも公開しない。利用側はDIの公開入口を使い、実施判断・現在Owner・必要な排他・Effect前の耐久Intent・Checkpoint・結果確定を所有する。Executorは環境操作の独自mode判定・観測集約・Wrapperを持たない。

Provider Homeの排他要求はExecutorの公開入口 `readProviderHomeLockRequest(bindingHash, directory)` が一箇所で生成し、`acquireProviderHomeLock(bindingHash, directory, acquire?)` が共通Lockで取得する。試行・認証・再起動・回復で同じ名前とIdentityを使う。回収の引継ぎには、Coordinatorが現行世代を照合する既存の取得関数を渡す。Lockの名前は`executor.provider-home.<bindingHash>.lock`、Identityは`provider-home:<bindingHash>`、所在はProvider Homeの親Directoryである。64桁小文字hex以外のHash・文字列以外の所在は取得前に`lock_input_invalid`で拒否する。

### DI正本の共通回収と上位判断の境界

通常実行・単独回収・認証の資源APIは、上位へのassertOwner Queryを受け取らず、任意のAbortSignalで処置の停止を受ける。上位は呼出し前に対象・許可を確定し、呼出し終了まで既存排他を保持する。上位の途中失効を下位が自動検知する保証は持たず、停止は明示取消で伝える。Coordinatorの保存通知内の版・記録確認と、呼出し前後の境界確認は上位に維持する。DIのID・Label・構成・管理Directory実体の確認は撤去しない。

Executor固有の接続型はlifecycle/types.ts、DI資源投影・対象・Snapshot・回収通知はDIのcleanup/types.tsを正本とする。通常実行とAttempt／認証の単独回収はDIの共通実行Contextへ接続し、元Receiptと同じ回収手順を使用する。単独回収では資源終了通知を最終Cleanup通知と区別する。通常Attemptの上位資源終了通知はDIの終了結果の後、Home解放前に行う。通常Cleanup後の再回収は行わない。同期Container単独処置は既存の同期性・三軸不存在を維持する例外、Directoryは既存用途固定処置を維持する。下位へOwner・所在・Receiptを逆照会させず、異なる削除条件を緩いOptional集合へ押し込まない。

### 共通Lifecycleの実行制御

事前取消は内部Signal又は対応用途の外部Signalから判定する。startの取消拒否は重複開始と区別した用途別取消理由を返す。外部Signalは共通取消へlistenerで接続し、登録直後にも中断を再確認する。外部・明示・内部停止は同じ取消印と配送Promiseを使い、Handler未登録なら要求を保持し、後接続で一回だけ配送する。外部中断後の明示取消はduplicate、終端後はinvalid。finishは購読を解除し、後着中断では処置しない。Attemptへ外部Signal入力は持たない。

ProbeのCallback検査とcaptureMountsによる初回読取りは開始前のEffectなし準備とし、失敗はdocker_probe_preparation_failedの開始拒否・終端とする。DIのBinding生成はCLIと既存管理領域の実体を確認するが、設定用DirectoryやHomeを作らない。環境構築の失敗をContainer回収成功に補完しない。部分Host領域は上位Host清掃へ接続し、Executorが任意Directory削除を追加しない。DI結果の解釈と同じ同期処理のfinallyで共通Controlをfinishし、結果確定後の取消受付窓を置かない。結果構築例外でも同じ同期finallyでfinishする。

公開要求はkindを必須とし、attempt／authentication／isolation_probeだけを受け付ける。欠測・未知・accessorやaction／purposeとの用途矛盾は準備前に拒否し、他用途へ暗黙Fallbackしない。保存Schemaや既存Evidenceはこの分岐で変更しない。

| Owner | 保証・残す差分 |
|---|---|
| lifecycle/execute.ts | 一回開始、取消要求印・一回配送、Signal、終端後拒否。DI Sessionへの取消一回配送と開始・終端だけを管理し、汎用Runner・Cleanup Hookを所有しない。同期必須通知の呼出し規則`notifySynchronously`を所有する |
| lifecycle/attempt.ts | Controlとmanagementの照合後だけ共通取消を呼ぶ。Home Lease、元回復参照、Provider接続と結果解釈を保持する |
| lifecycle/authentication.ts | Login／StatusとHome条件、stickyなProcess終了不明を判定し、終了不明ではCleanupしない |
| lifecycle/probe.ts | 固定合成構成、固定所在の元Directory実体確認、実ID照合、Process終了確認後の回収とProbe結果解釈 |

Attemptの開始通知拒否による内部停止も同じ共通取消へ接続する。取消配送のReject／保留で印を解除・再配送せず、元completionが終了と回収を確認する。認証／Probeは開始前取消があればstartを拒否して終端化し、同じExecutorを再利用しない。Attemptは有効な開始Controlなしの取消を拒否する。Cleanup中は取消可能とし、結果固定後の受動通知からの再入取消は拒否する。終端は技術成功の意味ではなく、unknownや回収未確認もそのまま結果に残る。

通知は共通CompletionCallbacksと各用途のinterfaceを合成し、ExecutorCallbacksの型対応表で選ぶ。非該当Propertyをneverで削除しない。Intent／Receipt等の必須通知は同期性・待機と失敗後の停止を維持する。認証とProbeの同期必須通知は`execute.ts`の`notifySynchronously`に集約し、async関数・非undefined返却・Promiseを用途別の固定理由（認証は`provider_authentication_notification_unconfirmed`、Probeは`docker_probe_notification_invalid`）で拒否し、誤PromiseのRejectは捕捉する。onCompletedは結果固定後の任意通知で、同期例外・非同期Rejectを捕捉するが完了を待たない。Coordinatorは元completionを待ち、必要な終端保存を自分の通常処理で行う。

### 合成隔離Probeの入口

`createExecutor({ kind: "isolation_probe", probeId }, { mounts, settings })`は、固定合成Containerの技術試験を一回だけ開始する。Provider・Model・認証・送信許可を架空に生成しない。Attemptの用途はtask／adviceだけであり、Provider側の読取り専用Probe用途は持たない。

`lifecycle/probe.ts`はCreate、実ID通知、fresh構成確認、非同期attach、取消・closeのjoin、実ID限定回収と三軸不存在をDIへ接続する。`lifecycle/types.ts`は要求・固定所在・技術結果と固有の同期void通知interfaceを所有する。上位は`onCommandSubmitting`と`onResourceCreated`で必要な耐久保存を完了してからreturnする。通知失敗でも既知実IDは保持して補償回収し、作成不明では再Createや名前だけの削除を行わない。

`onCommandSubmitting`／`onResourceCreated`は、用途名／実IDに加え、第2引数で`ResourceTarget<"snapshot", "cleanup">`を同期通知する。作成前はDIが準備した元Snapshot、Receipt時はDIが実IDを反映したSnapshotをそのまま渡す。管理所在・回収順・期限・Label不存在確認は実Planから一度捕捉し、`previouslyAbsent`は初回の空集合とする。`unreceiptedAbsence: "retain"`を維持し、ID欠測から自動再発見や削除へ進めない。非秘密の所在を含むため、信頼した上位の保存接続向けとし、診断表示へ無条件転記しない。

`mounts`は上位で利用許可を確認した固定四所在であり、Executorはown-dataの値と元Directory実体をFactoryで捕捉する。入力Objectの後発変更は採用せず、開始前の実体差・欠測・Link・観測不能では開始を拒否する。DIのBindingは同じ所在と元実体を保持し、各CLI要求前に照合する。上位のOwnerや保存状態を逆照会しない。取消は同じ所有attachへ届き、終了不明を回収成功にしない。completionは技術回収まで待つが、Host清掃・保存確定・最終判定はCoordinatorの責務である。故障Profile（`timeout`／`output_limit`／`invalid_output`／`nonzero_exit`）を製品Requestに公開せず、[固定Worker回復Matrix](../../../19_Workflows/01_Coordinator_Runtime.md#fixed-worker-recovery-verification)から内部の同じ実装へ渡す。Executor単独の手動入口は持たない。取消用の故障Profileは持たない。永続Store・新しいLock・Registryは追加しない。

### AIツール認証の技術生涯

認証はcreateExecutor({kind: "authentication", ...request}, {settings})から構成する。上位が既存Home LockとRecovery記録を確定した後にstartへ進む。Factoryでは値だけ、startで共通DI準備・実行へ接続し、completionは認証三値・Process終了・Cleanup・非秘密Snapshotを分離する。認証情報本文・Repository・Workspace・任意CLIを入力に要求しない。同じProvider Imageを用途ごとのMount・通信・対話条件で使用する。statusはHome読取り専用・Networkなし、loginはProxy・Home書込み・TTYを使い、WorkspaceをMountしない。非対話30秒・対話無期限とする。終了1を受理するのはstatusかつ正規未ログインの場合だけで、終了1と認証済み出力の矛盾を成功にしない。

DIの認証isActiveは同じ実行の明示取消Signalだけを確認する。DIが返すdocker_execution_permit_lostをHome Lock喪失へ変換せず、Executorはprovider_authentication_cancelledへ分類する。作成時の取消でReceiptが得られない場合も、IDや不存在を補完せず必要なCommand終了通知を経て取消理由を返す。既知Receiptの通知・採用条件は維持し、通知保存失敗やProcess終了未確認を取消成功にしない。実際のHome Lock確認とその拒否理由は上位が所有する。

上位はHome選定・既存Home Lock、Recovery受付、Intent／Receipt／idle／settledの保存を所有する。Executorの同期void通知は各Commandの前、作成Receipt、終了後に発行し、上位は必要保存を完了してからreturnする。throw又は誤Promiseでは次Effectを止める。受領した元実IDは必要通知より前に保持する。生出力を通知へ流さず、AI Adapterの正本Parserで認証三値へ変換する。ExecutorはOwnerや保存状態を逆照会しない。通常実行は元DI Planの固定資源列と通知完了済みReceiptを内部に保持し、単独回収は上位が読んだ同じ資源情報を値として受け取る。DIは元計画との順序・名前・種類・実IDを検査し、accessor・Proxy・欠測を拒否する。

各認証は同じ共通DI実行OwnerでProcess終了とCleanupまで確定し、終了不明をstickyに保持する。同じContainerの再利用は行わない。回収の必要通知は資源単位の処置前・資源終了・最終Cleanupに接続する。既知実IDの照合は実ID・名前・所有Label、ID欠測は正規不存在観測又はunknownとする。statusの正規未ログインだけを確認完了とし、login・未知出力・Process故障を同じ結果にしない。Home Lock解放・保存確定・操作全体の成功はCoordinatorが判断する。

認証と通常短期CLIはDIの共通Ownerが同じ所有Processを開始・待機・取消・終了確認する。認証固有の対話方式・30秒の非対話期限と通常の短期10秒期限は入力条件として維持し、新しいProcess Managerを作らない。準備の読取り失敗はEffect前に止め、未発行をProcess終了不明へ変換しない。

## 共通資源の観測・回収API

公開名はinspectResources／cleanupResourcesとする。実装はnon-asyncのoverloadであり、対象種別と入力・返却型を明示する。資源集合の観測・回収はDI正本のResourceTargetと元Snapshotを受け取り、inspectIsolation／cleanupIsolationへ直接渡す。Executorで旧Projection・ReceiptからSnapshotを再構築しない。上位のOperation／Recovery相関、保持・許可・保存判断はCoordinatorに維持する。単独回収の取消とCompletionは元DI Sessionのまま返す。

| 対象 | 入力・返却・同期性 |
|---|---|
| ResourceTarget<"container"> | kindはcontainer。元作成構成・借用管理所在・任意の取消Signal。ResourceInspection<"container">とconfirmed／reasonの回収結果を返す |
| ResourceTarget<"attempt"> | kindはresource_set。技術投影・Receipt・元IDを維持し、取消は任意のSignalで受ける。観測は同期ResourceInspection、回収はPromise<ResourceCleanupResult>を返す |
| ResourceTarget<"directory", "inspect"> | kindはdocker_runtime_directory、inputはDI正本のDockerRuntimeDirectoryInspectionInput。同じinputを固定三用途の二読取りへ渡し、実体照合集合又は全体nullを同期返却する |
| ResourceTarget<"directory", "cleanup"> | 同じDirectory kind、inputはDI正本のDockerRuntimeRepairDisposalInput。同じinput・Signal・canIssueEffectを既存処置へ渡し、元Promiseと要求／不存在結果を返す |

kindはAPI分岐だけに使い保存Schemaへ追加しない。未知kindからDirectory処置へ進まない。任意Path・任意資源の混合集約・再試行・新Owner・新Lockは追加しない。DirectoryへAttempt用purpose／Docker ID通知やHome終了の架空値を作らず、既存の現在性Queryと結果返却を利用する。保持の意味・期限・廃棄判断・用途Intent・保存はCoordinatorに残す。Executorは「退避物」という業務分類やHistoryを所有しない。

認証資源だけを限定指定した観測では、欠測IDを追加探索せず、stopOnUnknownAbsenceを指定する。集合全体の観測ではこの条件を適用しない。未要求だけならDI要求・config作成0を維持し、観測できていない入力Snapshotを実測結果へ補完しない。単一Container・固定DirectoryはDI共通公開入口の技術種別overloadへ接続する。認証単独回収も保存済みSnapshotと元回収方針を使用し、認証要求から資源を再生成しない。

単一Containerの観測結果はDIの`ResourceSnapshot`をそのまま搬送し、Executorで構成を再定義しない。不存在・観測不能ではsnapshotはnullとする。present／absent／unknownとRunning肯定を分けて返す。回収は先行inspectを要求せず、内部で同じ構成をfresh照合する。実ID欠測時も元Intent・二経路の一意実ID・名前・所有Labelを確認し、発見実IDの必須通知後にだけ回収する。

| 契約 | 入力・結果の具体化方針 |
|---|---|
| ResourceTarget<"attempt"> | 同じrecoveryId／operationId、検査済みAttemptRecordProjectionと保護Mount投影、Executorが所有するDockerResourceReceipts、任意の取消Signal。保存Operationやidentity本文、保存先・Writerは渡さない |
| inspectResources | 診断のみ。実ID・名前・Label・構成と、必要な認証資源の二回の不存在観測を返す。削除・Task再実行・保存状態更新はしない |
| cleanupResources | inspectの先行実行を要求せず、内部でfreshな技術再観測・照合・回収を行う。元参照、資源別観測、技術回収結果を区別して返す |
| ResourceInspection／ResourceCleanupResult | DI正本の型をExecutor Rootから再公開する。DIの実測Snapshot・存在三値・config終了を再利用し、未要求・Receipt欠測・実体不明・不存在を区別する。cleanupのtrueから資源別結果を再構成しない |

共通のResourceCleanupCallbacksをExecutorCallbacksが継承し、Attempt資源の回収APIも同じ通知名を使用する。onResourceInspectingとonResourceIdentifiedは同期voidであり、Attempt資源の回収APIではonResourcesClosedとonCleanupCompletedも同期完了を要求する。通常実行の後二通知はPromise<void>を許容し、完了を待つ。観測開始、発見したpurpose／実ID、資源別cleanup観測だけを同期通知し、通知先は必要処置を完了してvoidで戻る。保存方法や許可を返すACKは設けず、Promise誤返却・throwで次Effectを止める。通常／単独の資源集合・Container・認証は逆照会せず、上位の排他保持と任意のSignalを使用する。認証unknownの閉鎖可否は上位が決め、下位は不存在の読取り結果だけを返す。共通通知interface以外の専用Interface・Factory・Manager・Store・Registry・Lock・永続状態は追加しない。

onResourcesClosedは技術資源の終了観測を渡す任意通知であり、合成Mount完了証拠の発行には使わない。onCleanupCompletedは実Home解放後の最終技術観測である。通知だけで不存在・解放・保存成功を推定せず、DIの元結果・資源Snapshotと実Home解放を確認する。回収APIでは未知を含む観測や保存拒否を同じexact参照へ保持する。

依存はCoordinator→Executor→Docker Isolationとし、Executorから実行モデル・構成モデル・文書モデル・Coordinatorへの依存は持たない。診断・回収中に失敗しても、保存失敗と技術資源の回収不明を混同しない。既知実IDの診断は名前不存在だけでabsentにせず、削除なしのexact ID照合と明示取消の確認を行う。presentはallowAlreadyAbsent:falseで検証し、不存在を許す確認結果をpresentへ流用しない。

AttemptのCompletionResultは信頼した上位へ非秘密ResourceSnapshotを返す。SnapshotにMount元Pathが含まれる場合、hostPathReportedはtrueとなり、結果全体にPathが無いとは表示しない。Snapshotを持たないStartResultはfalseを維持する。Coordinatorの保存・外向けDTOはSnapshotをそのまま転送せず、選択した非秘密fieldだけを投影する。保存Schema・外部公開Validatorをtrue許容へ緩めない。

## 構築前の静的Catalog接続

Attemptと認証の構築前metadataはDIのdescribeIsolationConfigurationから取得する。固定Assets・Image内配置・ProxyはDI正本、ProviderのCLI仕様と結果解釈はAI Adapter、用途に応じたImage／配置の選択はExecutorが所有する。Codex助言にはalternate配置を用い、Claudeには存在しない別配置を要求しない。認証は追加Hostを渡さず、Provider固定通信だけを維持する。Catalog取得はFilesystem・Engine・認証の観測や新しい実行許可を発行しない。

Task用途では、Codex・Claudeとも`describeIsolationConfiguration(provider).taskSeccompProfile`の同一性（sha256・bytes）を固定Seccompとして要求する。助言・認証には適用しない。書込み可能な実行役（Workspace `read_write`）は、Directでも`workspaceProtection`（`/work/.git`・`/work/.crdd`の読取り専用保護）を必須とし、欠ければ計画を作らない。レビュー役はWorkspaceを`read_only`とする。

五資源名・所有Label・固定Digestの文法と資源名の重複検査は、Executorの生成時と開始時の入力検査へ統合する。開始前の構成では用途別prefix・Label・Digest・boolean相関・保護Pathを検査する。回収では保存済みDI Snapshotを使用し、用途から期待構成を再構築しない。固定生成のpurpose・kind・Network候補は構築実装の不変条件として試験し、DIの検査関数を公開して生成後に呼び直さない。未要求・限定観測・選択外資源でも入力全体を先に検査する。技術排他の取得前に拒否し、DIの個別validatorを公開して上位へ往復させない。保存形式の検査と資源名の重複拒否は実行モデルの保存候補生成が所有する。通常のDI Request検査・元実ID照合・回収条件は維持する。

Attempt準備のcreateRandomHex／createResourceNames／createAuthenticationEnvironmentはlifecycle/attempt.ts内だけのローカル関数とする。乱数8／32byteの各一回取得とBuffer検査、二Providerのprefix・Hash先頭16桁・63文字境界・所有Label、予約環境名の拒否と固定/provider-homeを維持する。資源名の一関数専用型は増やさず、戻り値六項目を署名へ明示する。これらの構成値を資源存在・実行許可・回収成立の証明に使わない。

DIのonObservedから受けた実行分類を同じ参照のまま上位通知へ搬送し、同じ終了値分類をAttempt最終結果へ使用する。Executorで分類関数を再呼出ししない。元観測・経過時間・固定エラー分類・同期性を維持する。DIの開始時再検証失敗は型付きfailureで受け取る。Executor自身又は試験代役からの未知例外はunclassified_exception固定とし、DI分類関数の再呼出し・分類表の複製を行わない。

PrimaryFailureDiagnosticの任意isolationFailureはDIの元failure型を再利用し、reason・stage・notification・kind・例外分類・要求／応答観測を保持する。上位reasonとstageは利用側の分岐のため維持し、技術診断の集約で元停止点を消さない。後着のCleanup／通知失敗で一次技術診断を上書きしない。生例外・inspect本文・認証値は返さない。

作成Receipt通知は、DIが成功応答の完全実IDを保持した後、実行前の実体・構成検査より前に上位へ搬送する。上位はreceiptイベントで同じOperationへ保存し、存在観測・構成検査成功・AI実行開始へ昇格しない。構成拒否でも元IDは回収と最終Snapshotへ残す。通知拒否では後続実行を停止する。Receipt通知完了後にreceiptRecordedを更新し、通知拒否を保存済みと表示しない。応答後取消でも既知IDの通知は省略しない。

## 共通DI実行入口

通常AttemptはprepareIsolationで元Requestを準備し、executeIsolationの同じCompletionを一回だけ待つ。五資源・九操作を接続し、DIのResourceSnapshot・Process終了・回収観測・一次失敗を直接解釈する。Session結果への変換やCleanup結果原本のWeakMap照合を行わない。Control Capabilityの同一実行照合とHome技術排他は維持する。認証単独Cleanupと資源集合の再入場はcleanupIsolationへ接続し、通常実行と同じDIの資源照合・回収・Process終了を利用する。Commandの再実行や上位への所在／Receipt逆照会は行わない。

通常実行の取消後は補償Cleanupを継続する。単独Cleanupの取消後は次の観測・削除を発行せず、所有Processの終了を待つ。Home排他は通常Attemptが所有し、技術Process終了・資源不存在を含むCleanup成立後にだけ解放する。DIは現行のCLI要求で回収を要する設定用Directoryを作らない。

実行の制御参照は、そのExecutorが発行した元のオブジェクトで照合する。弱参照の登録表を使い、参照を手放した呼び出し側の制御情報を表だけで保持しない。別Executorや参照の複製に操作権限は移らない。

| 段階 | Owner・条件 |
|---|---|
| 技術実行・回収 | DI。通常終了後にExecutorから再回収しない |
| 共通終了順序 | 共通Controlが一回開始・取消・終端を所有。用途別Sourceが元DI Completionを待ち、結果構築と同じ同期処理でfinishしてから受動通知 |
| Attemptのfinalize | DI結果受領後に開始通知をjoin、資源終了通知、Home解放、最終通知。未知の技術結果ではHomeを保持 |
| Authentication | 共通ControlへDI Sessionを結合し元Completionを直接待ち、認証結果を解釈。元例外のrejectを維持 |
| Probe | 共通ControlへDI Sessionを結合する。空のCleanup／Finalize Hookを置かない |
| 純粋準備拒否 | DI実行要求前だけ未発行として終了。実行要求時例外・結果不明とは区別 |
| 単独回収 | 保存済み現行投影・ReceiptからDI契約へ変換。保存Schemaを変えず、通常結果の再変換には使わない |

開始通知の非同期完了をDIの同期onStartedへ返さず、DI回収後に待つ。Receipt通知へ届かなかった場合も元SnapshotのProvider実IDによる作成観測を保持する。作成事実・Process終了・回収成功は別の事実であり、欠測を不存在へ補完しない。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | 上位調停と単段実行を分離する | [§1](#1-責務と依存) |
| Interface Model | Required | 開始・取消・元証拠の有限操作を固定する | [§2](#2-sourceと公開入口) |
| Data Flow | Required | 準備から元結果・上位保存へ相関を保つ | [§3](#3-生涯と証拠) |
| State Model | Required | 準備・開始・取消中・終了を混同しない | [§3](#3-生涯と証拠) |
| Sequence | Required | 回復引渡しをEffect前に確定する | [§3](#3-生涯と証拠) |
| Failure／Recovery | Required | unknownと元Identityを保持する | [§3](#3-生涯と証拠) |
| Deployment | Required | Libraryだけで、Serverや保存Rootを追加しない | [§1](#1-責務と依存) |
| Observability | Required | 同期通知と元結果を別々に照合する | [§3](#3-生涯と証拠) |
| Security Boundary | Required | 固定DI・既存Owner・同期保存を維持する | [§3](#3-生涯と証拠) |
| Implementation Structure | Required | 元Ownerと利用側の一実体を保つ | [実装構造](#implementation-structure) |

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | Controlは同じ試行の実行状態を所有し、準備計画は不変値として直接渡す、別Ownerは拒否 | [§3](#3-生涯と証拠) |
| Timing | PASS | Setup／Provider期限・取消猶予を変更せずjoinまで扱う | [§2](#2-sourceと公開入口) |
| Resource Lifecycle | PASS | 技術終了と上位Host清掃を分ける | [§3](#3-生涯と証拠) |
| External Boundary | PASS | 固定DIと元Hostの用途固定操作へ限定する | [§1](#1-責務と依存) |
| Failure／Recovery | PASS | 一次故障・回収と元exact参照を分離保持する | [§3](#3-生涯と証拠) |
| State／Consistency | PASS | 準備計画と操作・回復参照の相関を保つ | [§3](#3-生涯と証拠) |
| Observability | PASS | 同期保存・終端結果・閉形式診断を分ける | [§3](#3-生涯と証拠) |
| Security／Trust | PASS | 本番Factoryに任意CLI／Process実装を注入しない | [§2](#2-sourceと公開入口) |

- `PASS`: 詳細設計上の処置が定義された状態。実装・実境界の成功ではない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討を意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する又は必要な処置が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `executor.single-provider-attempt` | Boundary／Resource Lifecycle | 一段のProvider試行と上位への証拠搬送 | 元計画の直接搬送、同期保存、同Controlのjoin、元結果照合 | 別Owner・コピー・失効・開始失敗・取消・終了不明・保存拒否 | IT | Direct Boundary／Adjacent 1 Block | 元参照・呼出し数・閉形式結果・exact回復参照。要求・受理・開始・終了・回収を分離 | 資源終了の実観測又は未解決義務。Task完了と同一視しない | 実Docker／実AIは本書の範囲外 |

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | Codex／Claudeの差を吸収する | Provider差はAI Adapter、共通試行は同じExecutor | Provider差を固定構成へ反映する | 両Provider反例を維持 | `executor.single-provider-attempt` |
| Common Contract | Required | Taskと助言が同じ開始・取消・終了を利用する | 公開Rootの有限操作 | Task順序を含めない | 全利用側へ同時追従 | `executor.single-provider-attempt` |
| Creation／Selection | Required | 本番と試験のAuthorityを区別する | 固定本番Factoryと隔離候補 | 候補を本番へ昇格しない | 不正開始はEffect前拒否 | `executor.single-provider-attempt` |
| State-dependent Behavior | Required | 開始後だけ取消・終端を同じControlへ結合する | 私有Control Map | コピー・再使用拒否 | 遅延通知と取消を反証 | `executor.single-provider-attempt` |
| Composition／Recursion | N/A | Taskの再帰計画・Queueを持たない | 一段の閉包だけ | 調停はCoordinator | 計画要求は上位へ | `executor.single-provider-attempt` |
| Lifecycle Ownership | Required | 終了前に結果を確定しない | DI Completionのjoinと操作記録 | 同期保存・exact回収 | 不明は義務を保持 | `executor.single-provider-attempt` |
| External Boundary | Required | Provider／DI／Host保存の境界がある | 元参照と用途固定callback | 先行boolean化禁止 | 生出力非保存・相関保全 | `executor.single-provider-attempt` |

## 1. 責務と依存

ExecutorはProvider一段を一試行として、開始・取消・終了待ち・結果解釈、DIの技術実行・回収とHome実排他の取得・解放を所有する。選定・送信範囲・上位の同期準備、編集→レビュー→限定是正→再レビューの順序、Task／Queue、Workspaceと耐久状態はCoordinatorが所有する。Dockerの技術構成・Process・回収規則を上位で再実装しない。

| 所有者 | 担当 | 接続先 |
|---|---|---|
| 実行モデル（execution-model） | Task・Objective・試行・回復の保存モデルと保存操作 | Executor／Coordinatorへ依存しない |
| 構成モデル（configuration-model） | Repository設定（AI選定・通信Policy等）の保存・読取り | Executor／Coordinatorへ依存しない |
| Coordinator | 選定・Task定義と改訂の固定・Task進行・Host保存と回復 | 各モデルとExecutor・DIの公開Root |
| Executor | 一回のProvider試行・取消・終了証拠、Provider Home実排他 | AI Adapterの計画／結果変換、Docker Isolationの共通実行、共通Lock |
| Docker Isolation | Docker CLI・資源・Process・回収の技術処置 | 共通Lock |

Executorはbin・Server・Queue・保存正本・追加Lockを持たない。Hostの有限保存操作は既存の相関・Authorityを使用し、新しい管理機構へ一般化しない。

### 単発実行への入力境界

上位のOperation正本の作成時刻、選定正本の速度設定、助言PacketのTask／Projection Hashは、Executorで参照しないため搬送対象から除く。上位の発行・消費・Hash照合は維持し、callbackの返却値を明示投影する。操作領域の全6PathはCoordinatorの`lifecycle/host.ts`が所有し、Coordinatorの`AttemptBinding.mounts`はworkspace／tmpの借用値だけとする。Docker Isolationが借用するtmp／managementは別の接続で維持する。

上位の同期prepareは完全選定・試行番号・観測Homeを計画へ直接結合する。準備専用WeakMap、Prepared Capability、consume／cancelは持たない。Executorの既存Controlは実Home wx Lockを所有し、上位のDurableRecordはHandleでなく受領した実解放事実だけを保持する。

正常終了は、DIのProcess・Container・Networkの終了／不存在確認→ExecutorによるHome実解放→上位への観測通知→同じCompletionの搬送とする。合成Mount借用終了の通知・完了証明は持たない。物理清掃の四条件はProcess終了・Container不存在・Network不存在・Home実解放であり、耐久受理はrecoveryCompletedで別に確認する。保存拒否を技術解放の未成立へ戻さず、上位Taskは同じexact回復参照とmanualRecoveryRequiredを保持する。

開始拒否ではExecutorが取得したLeaseを一回解放し、原拒否理由・結果参照を保持する。清掃不明では既存Control記録を元回復参照へ結合して保持し、上位が試行Ownerの終了を明示した場合だけExecutorの`abandon`が未試行の実解放を行う。進行中・別Owner・別参照・取消Tokenとの混同・二重解放を拒否する。技術Ownerの終了はContainer／Network回収完了ではなく、元の失敗結果を書き換えない。

上位の同期準備、完全選定とPacket相関はCoordinatorへ集約し、Executorには確定済みの技術五項目・実対象・用途別入力だけを渡す。選定／Home Grantや準備候補のtokenをExecutorへ搬送しない。

準備・実行に関係する宣言の責務割当は次のとおり。持たない宣言は処置欄で区別する。

| 宣言 | 所有者・処置 | 保持する保証 |
|---|---|---|
| `ExecutorCallbacks` | 共通完了通知と用途別interfaceを選ぶ型対応。設定は所有元の`DockerIsolationRuntimeOptions`を直接再利用する | 同じ実行への取消・通知・終了待ちの結合 |
| `AttemptPreparation`・`PreparationResult`・`PreparationFailure` | Coordinatorの同期準備Owner。取消／消費の準備専用契約は撤去 | 不正入力はEffect前拒否、計画を実行開始へ直接渡す |
| `AttemptBinding` | mounts内へtmpを直接定義し、作業領域は借用した作業Treeと保護（`.git` の種別）から構成する。全操作領域の正本・検証はCoordinator。tmpの実体の配置（Directでは作業領域内の `.crdd-tmp/tmp/<操作ID>`）はCoordinatorが決め、Executorは配置を前提にしない | 同じ操作に結合したworkspace／tmpと保護対象 |
| `ProviderHome` | CoordinatorのNode観測による内部の非秘密四値 | Provider・正規Path・物理実体Hash・共有資源キー。許可tokenではない |
| `TaskPacket`・`AdvicePacket`・`ModelSelection` | 発行・消費・送信範囲・選定の意味はCoordinator。本文・許可参照・解決済みModel等の必要値だけExecutorへ渡す | Packet差替え拒否、選定・用途・役割との一致、本文非保存 |
| `AttemptInput` | 上位で解決済みの一試行入力。管理操作・Packetの生Capabilityを直接解釈しない | plain-data捕捉、欠測・余剰・Proxy・accessor拒否 |
| Command | 製品はPURPOSESから導出するAttemptCommandPurposeとDI所有の実行・取消・Completion契約を使用 | 固定九用途、Command正規性、Process開始と完了・終了観測の区別 |
| 回復参照と結果 | 永続回復状態の判断は上位が行う。Executorの公開契約に回復受付型を持たない | 最初の失敗から同じexact参照を保ち、不明を不存在へ変換しない |

責務の接続の完了判定は型の所在だけでは行わない。同期準備からの計画搬送、現在Operation・Revisionの確認、Effect前の回復引渡し、取消のjoin、元終端結果との相関、実Home解放と耐久保存の区別を、各Ownerと利用側まで接続して確認する。実解放が確認できても保存不成立ならTask成功へ昇格させない。

## 2. Sourceと公開入口

### 用途横断の公開IF

Executor／ExecutorRequest／StartInput／StartResult／CompletionResult／ExecutorCallbacks／CancelArgumentsの型引数を省略した場合は、三用途のUnionとする。これは複数用途の受渡し用であり、任意用途の入力を未絞込みExecutorへ実行できる意味ではない。Factoryの各overloadは用途を明示し、CoordinatorのAttempt経路も<"attempt">へ固定する。kindで絞ってから、対応する開始入力・結果・取消を扱う。

取消引数はAttemptだけ一つのAttemptCancelInputを必須とし、元Control／managementを照合する。認証／固定Probeはcancel()とし、空Objectを渡さない。RecordProjectionのProjectionKindはattempt／authenticationだけに限定し、Probeにneverや架空投影を割り当てない。

資源観測・回収の公開型はDI正本のResourceTarget／ResourceInspection／ResourceCleanupResult／ResourceSnapshotをExecutor Rootから再公開する。認証のinspectは存在せず、Directoryの観測と廃棄の入力制約、Containerの同期性は維持する。新しい構造・Runtime・保存Schemaは追加しない。

通常Attempt、AIツール認証、固定隔離Probeは共通のExecutor<K>を返し、Kで用途と入出力を結び付ける。公開構成要求はExecutorRequest<K>、開始はstart(StartInput<K>)、取消はcancel(...CancelArguments<K>)、開始／終了結果はStartResult<K>／CompletionResult<K>を使う。型の正本はlifecycle/types.tsで、用途別の内容・技術観測は既存のOwner型を再利用する。結果のkindはattempt／authentication／isolation_probeを区別し、他用途のProvider・Home・Mount結果を架空のtrue・nullで埋めない。

| 用途 | 開始入力の必須情報 | 開始後の追加情報 |
|---|---|---|
| attempt | managementCapability、元reference、任意callbacks | 元Control・completion・同じ回復ID。記録投影はRecordProjection<attempt>の技術値 |
| authentication | 現在Owner確認、現Receipt照会、任意Signal／callbacks | completionで認証三値・Process終了・清掃結果を保持。記録投影はRecordProjection<authentication> |
| isolation_probe | 任意callbacksを持つObject | completionで作成要求・実ID・隔離事実・取消・終了／清掃を保持。架空の記録投影は追加しない |

StartResultはstartedの場合だけcompletionを持ち、blockedは当該開始要求の拒否として返す。重複開始の拒否から、先行した実行の終了・資源不存在を推測しない。開始受付をProvider実行やDocker要求の発行成立へ昇格しない。cancelは全用途でPromise<CancelResult>を返すが、認証／Probeの取消Signal発行だけでprocessTerminationObservedをtrueにしない。元completionの終了・回収観測を別に待つ。Attempt専用abandonは元回復参照・管理参照から未処置の技術Home解放を一回だけ行い、認証／Probeへ空実装を追加しない。

通知はExecutorCallbacks<K>に統合する。ResourceCleanupCallbacksは回収APIと共有する。用途に存在しない通知は型で登録を拒否し、認証／Probeの要求前・Receipt・終了通知は同期voidを維持する。Attemptの必要通知はPromise<void>を待つ。onCompletedは同じ型付きCompletionResultを渡す受動通知であり、同期例外／非同期Rejectを捕捉して確定結果を変更しない。

Rootの公開関数は9つ、公開型は25個とする。中間Plan、Factory、Dispatcher、永続状態、Registry、Lock、互換読取りは追加しない。保存Schema、失敗理由の意味、現在Owner、Intent／Receiptの保存順序、終了不明時の停止とexact回復IDは維持する。

共通化するのは実行・清掃・結果の終了待ちであり、三用途へ同じDocker手順を強制しない。認証の同期保存通知、Attemptの非同期通知、Probeの実ID保存はそれぞれの順序を保つ。認証の単独回収もcleanupResourcesの資源集合（元Snapshot）対象へ接続し、旧実行が終了不明の場合は上位が回収へ進めない。通常認証は同じRuntimeで実行から清掃まで完了し、その後にCoordinatorが記録を確定して上位Home Lockを解放する。

```text
executor/src/
├ index.ts                    公開9関数・25型
└ lifecycle/
  ├ types.ts                  共通契約・用途別入出力と通知の型対応
  ├ execute.ts                開始一回・取消一回配送・Signal・終端・同期必須通知
  ├ attempt.ts                Provider構成・結果解釈・Home排他と必要通知
  ├ authentication.ts         Login／Status構成・認証結果の解釈
  ├ probe.ts                  固定診断構成・診断結果の解釈
  └ cleanup.ts                元Snapshotの明示観測・単独回収をDIへ直接接続、解放・終了の照合
```

助言CommandはcreateExecutorへ渡された確定入力から内部構築する。上位へCommandを公開せず、事前構築API・Command Hash往復は持たない。Advice要求は共通のtarget／selectionと本文・許可参照・Network Policyだけを受ける。選定の識別種別・用途・Provider・Model・推論強度、本文長と参照、PolicyのProvider・正規Hashを既存Ownerで検査する。Policyは通常dataへ捕捉して固定し、後発変更を採用しない。

結果検査の配置：開始・終了結果は型付きの公開入口から観測し、試験専用の旧結果形式へ変換しない。Executorの型付き結果を同Processの利用側へ再検査させる公開APIは作らない。Codex固有の観測検査はAI Adapter内に閉じ、通常Rootに公開しない。Executorは公開Parserが返す検査済み観測をCompletionResultの型でそのまま搬送し、Coordinatorも同Processの結果を再検査しない。JSONを読む検証ツールだけが検証専用入口を使用する。回復開始応答のexact ID／Home・理由・診断検査はCoordinatorのvalidationが所有する。Executorの製品Sourceには固定用途・技術理由・局所値の検査だけを残す。一次故障のターン数診断は、不正な報告値（safe integerかつ1以上ではない値）のみを受理し、実行結果を上限と比較しない。

`ExecutorCallbacks`は通知専用interfaceとし、引数は責務型を再利用する。通知の戻り値は`void`又は`Promise<void>`であり、上位の保存結果・許可・回復参照を返さない。固定構成は所有元の`DockerIsolationRuntimeOptions`を直接使用し、単純別名を宣言・再公開しない。通常AttemptはDIの元Completionを直接解釈し、汎用操作束を製品Sourceに置かない。

準備Ownerの型はCoordinatorの`lifecycle/types.ts`に置く。同期prepareは完全選定・試行番号とHome四値を捕捉して計画を直接返し、別の準備Store・一回消費token・独自期限を置かない。prepareから開始までawaitを挟まない。現在Operationと耐久記録・exact回復参照の引渡しを上位が確認し、技術実行後の回収責務を上位の合成完了操作へ戻さない。

builderは乱数供給と、一つの`AttemptRequest`を受け取る。Request内に実行対象の`target`、AI Adapterの五項目`selection`、Task／Adviceの排他的な実行内容をまとめる。上位はBindingと現在Operation・Provider対応、完全選定・試行番号・Packet参照／本文Hash・stdin搬送・roleと用途・助言四非共有条件を検査する。下位は五項目選定・本文・Command・Image・Mountの技術的一致を維持する。利用側名、試行番号、選定記録ID、Packet相関をExecutorのPlanへ含めない。

`AttemptPlan`はFactory内部の技術構成でありTaskの計画・順序を表さずRootから公開しない。operationModeは`isolated_task`／`workbench_advice`の二値である。Model／EffortはAI AdapterのModelSelectionから取得する。ExecutorのControlは同じ試行の開始を一回だけ受け付け、通知とcompletionは同じ技術CompletionResultを返す。Coordinatorは実解放・保存事実から上位結果を一度組み立て、同じ結果を保存とcompletionへ渡す。保存失敗で確認済みHome解放を未解放へ戻さない。

本番入口は`createExecutor(request, options, random?)`とする。FactoryがAttemptRequestから一試行の技術構成を作って閉包へ保持し、試行専用Executor又はnullを返す。Executorはkind・recordProjection・start・cancel・abandonを持ち、公開prepareやPlan受渡しは持たない。記録用投影は資源名・所有label・Image Digest・購読種別・実行／Mount modeだけで、Command・Provider本文を含めない。上位は同期prepareの計画と現在Operation、耐久受付・exact回復参照を確定してstartする。Home取得とDocker要求はstart以後だけで、同じExecutorのstartは一回に限る。

Coordinatorの `lifecycle/selection.ts` が段階ごとのExecutorを準備し、`lifecycle/workspace.ts` が同じExecutorの開始・取消・完了を接続する。`lifecycle/environment.ts` などの技術記録と分割試行の終端保存は、同じ試行の通知・回復参照を使う。実行モデルはExecutorへ逆照会しない。

### 内部整理の境界

各TypeScript Fileの宣言順序は[コーディング規約](../../99_Coding_Standards.md#32-sourceの責務別配置と公開境界)に従う。静的import・再export、型宣言、Module直下の値、関数・実装を区別し、初期化やModule評価の順序は変更しない。

`index.ts`のcreateExecutorは用途別の確定入力を受け、Attemptの技術構成を内部へ保持する。`lifecycle/execute.ts`の共通Controlが同じ一試行の一回開始・取消配送・終端を所有する。用途別SourceはDI Completionを直接解釈し、資源終端の確認後に実Home排他を解放して上位へ通知する。DIの技術回収を二重実行せず、実行要求後の不明はHomeと元回復参照を保持する。

Task／Adviceとも同じstartとcompletionを使い、`CompletionResult`の`normalizedResult`を型付き`AttemptContent`（`TaskResult`又は`AdviceResult`）として返す。実行時の編集・レビュー内容はAI Adapterの`provider/task-result.ts`、助言の内容モデル・Schema・許可参照検査は`provider/advice-result.ts`が唯一所有する。AI Adapterの公開`parseProviderResult`は用途別内容検査まで完了し、内容・非秘密観測・内部搬送用所見を区別して返す。Executorの`lifecycle/attempt.ts`の`parseAttemptOutput`がこの一入口と成功時の内容Hash計算をまとめる。`lifecycle/attempt.ts`は解析のタイミング・結果受理・失敗の確定を所有し、Provider固有の解析や作業量判定を組み立てない。`createStartResult`で開始成功・拒否結果、`createCompletionResult`で清掃後の終了結果を組み立てる。制御Handleとcompletion Promiseの生成・管理は実行Ownerが行い、開始Factoryは渡された同じ参照と準備・選択metadataを結果へ組み立てる。`StartResult`／`CompletionResult`は`lifecycle/types.ts`が明示する公開結果契約とする。完全選定は上位Planと保存Identityに保持し、人工的な選定記録IDを持たない。準備内部のHome実体・操作相関・本文は開始結果へ展開しない。入力の許可参照集合は準備時に複製・固定し、試行Identityへ含める。

限定是正証拠の発行・一回消費はCoordinatorの`lifecycle/environment.ts`だけが所有する。Executorは検査済み所見を`CompletionResult.reviewFindings`で返す。所見はAI Adapterの`TaskReviewFinding`をそのまま使用し、別名型・再export・専用callback・是正許可fieldをExecutorへ追加しない。正常完了・清掃確認・未取消・是正要求・非空所見の場合だけ配列を返し、それ以外はnull。二回目レビューも内容として所見を返せるが、それから次の是正を許可するかは上位の判断である。本文はProcess内の一時結果として扱い、state／history・公開DTO・通常ログへ投影しない。

Docker Commandの構築はExecutor内部のAdapter仕様取得・用途構成とDIの技術Compilerへ接続する。Codex助言用Image Digestと非共有のMount・Tool・Session条件は維持する。公開・共有結果型は`lifecycle/types.ts`から明示する。内容の文字列条件はAI Adapterの内容検査Ownerが持つ。barrelや互換転送ファイルは追加しない。

Provider固有のEnvelope抽出・内容検査・非0終了分類は、解決済み`ExecutionPlan`と実行観測をAI Adapterの`parseProviderResult()`へ渡して一回で完了する。許可参照・固定Schema・環境・構成診断は`planExecution()`が送信前に解決し、Executorは個別検査を再構成しない。

実行結果を受理する処理は、AI Adapterから検査済みレビュー要約と、実行役が報告した失敗の理由（`status: "failed"` の `summary`）を結果の一部として直接受け取る。どちらも通常の実行内容や診断には入れず、元の清掃を確認した完了からだけCoordinatorへ渡す。失敗の理由は、取り消されていない `completed` の完了で内容が `failed` の場合だけ保持する。清掃後の結果・Home解放・資源終了と本文の照合は`lifecycle/cleanup.ts`の`verifyAttemptResourcesClosed`・`verifyAttemptHomeRelease`・`verifyReleasedAttemptCompletion`・`readReleasedAttemptReviewSummary`・`readReleasedAttemptFailureSummary`が所有する。

Executorの製品Sourceと公開Rootは保存モデルを参照しない。設定・Catalog世代・理由を含む完全選定の捕捉と記録は上位が所有し、下位へはProvider・Model識別子・識別種別・Effort・用途の技術五項目だけを渡す。完全値を別Mapへ借り戻すための選定ID・Hashは持たない。Coordinatorの準備時には完全選定・役割・試行・Packet相関、Executorの開始時には技術五項目・Command・Mountを検査する。下位試行Identityへは技術値だけを含め、上位の[操作識別情報](../coordinator/01_Architecture.md#docker-operation-identity)は完全選定を保持する。旧保存形式を互換変換せず、過去記録は操作しない。

`lifecycle/attempt.ts`は上記五項目を固定し、Proxy、accessor、特殊prototype、余剰、欠測を拒否する。開始参照はown dataだけを取得する。許可参照の配列・疎配列検査はAI Adapterの`validateAdviceReferences`が所有する。汎用の公開Snapshot APIは作らない。技術完了理由の発行集合は`lifecycle/attempt.ts`が所有し、実行モデルの保存受理集合とは独立した契約としてexact一致を試験する。

認証解析は同じCommand観測から一回行い、後続の認証Gateはその確認結果を使用する。Offeringの正本はAI Adapterの認証記述であり、ExecutorにProvider別の定数判断を複製しない。

### 上位記録と取消の相関

回復参照の発行・保存・再入場はCoordinatorが所有する。Executor内部の`AttemptReference`はexact IDと不透明参照を借用する搬送契約であり、Rootの独立公開型ではない。上位の`durableRecords`は保存成功後に試行専用Executorを保持し、開始成功後だけ元Controlの寿命aliasを結合する。取消検索は元Control・管理Owner・初期化済み・同じExecutorを照合する。通常の回復検索は元Capabilityとのobject一致を要求し、Control alias・そのコピーを回復Authorityへ昇格させない。終端成功／拒否の両方でControl aliasを除き、実Home解放済みならExecutor接続も除く。解放未確認時のabandonは元回復Capabilityから同じExecutorへだけ配送する。新しいMap・Registry・保存領域は作らない。

### 入力検査と理由分類の所有者

`lifecycle/attempt.ts`の`parseModelSelection`は、exact五項目を動的Propertyなしでコピーし、AI Adapterの`resolveModelSelection`へ四項目だけを明示投影する。用途はtask／adviceだけを受け付ける。返却値と元五項目の一致を検査し、Catalog Identityを含めない新しい凍結値を返す。Provider・Model・推論強度の独自列挙は持たない。privateな`copyPlainDataRecord`はこの入力コピーの補助であり、保存記録やRegistryではない。

助言の許可参照はAI Adapterが内容条件と不変コピーを所有する。Executorは準備時のconfirmed配列を保持するだけで、独自の件数・文字数上限を持たない。非空・周辺空白なし・重複なしと、sparse・symbol・accessor・Proxyの拒否は維持する。拒否時は乱数・Home取得・隔離Runtime構築前に停止する。

`readOwnDataProperty`は開始参照からown data propertyを読む局所補助であり、`lifecycle/attempt.ts`に置く。結果の検査・保存成立・Authority判断は行わず、Rootへ公開しない。`isAttemptFailureReason`は試行結果・試験用診断で共有する固定理由の照合として`lifecycle/attempt.ts`へ残す。

### 単発実行の呼出し順序

abandonは取消処理に隣接させ、元参照の所属・終了状態・一回解放・不成立を明記する。診断2箇所はonDiagnosticを直接呼び、同期例外と非同期拒否をそれぞれ任意診断内へ閉じる。

技術構成の組立ては`lifecycle/attempt.ts`の`prepareAttempt`が所有し、製品からは`createExecutor`だけが呼ぶ。有限検証からの内部参照を除き利用側は直接呼ばず、Rootから公開しない。入力は乱数供給と`AttemptRequest`で、Taskの計画・Authority発行・Home取得・永続化は行わない。構成の不成立はFactoryで拒否し、開始時の完全な技術照合も維持する。

回復開始の診断型・失敗通知型と段階語彙はCoordinatorの`lifecycle/types.ts`、検査は`lifecycle/validation.ts`が所有する。Executorの通知は開始Process、技術構成、技術終了と一次故障だけを表す。回復開始失敗は上位がReporterへ直接報告し、ExecutorCallbacksへ再注入しない。

DIの`onExecutionStarted`は同期voidの技術signalであり、Executorの公開非同期通知とは区別する。Executorは公開onStartedをjoinする。保留中も開始済みProcessのwait・期限・終了・回収を進めるが、Provider内容受理とcompletion公開は通知成功後に限る。既に通知成功済みならその時点で内容を検査し、既知失敗を遅延取消で上書きしない。通知保留中に別のCommandや別試行を開始しない。

`index.ts` → `createExecutor` → `start` → 内部`executeAttempt` → Docker Isolationによる実行・通知 → 資源回収・Home解放 → 技術CompletionResult、の順に進む。`start`はControlとcompletionを返し、Task全体の計画や順序を決定しない。

公開構築Factoryは`index.ts`の`createExecutor`一つとし、Requestごとの準備・開始・取消を同じ試行専用Executorへまとめる。有限試験の組立ては試験側へ閉じ、製品と同じ内部start／cancel／abandonを使う。技術期限はDocker Isolationが所有し、準備候補に独自期限を設けない。非秘密の構成診断は`lifecycle/attempt.ts`の`createConfigurationNotice`が組み立て、通知は発生箇所から直接呼ぶ。通知型は`types.ts`へ置く。

上位が先に回復記録を確定し、Executorはそのexact参照でHome排他を取得する。競合時は同じIDの未開始試行として拒否し、清掃完了やHome解放を捏造しない。

### 正規構築と開始直前照合

Factoryは管理・一時所在を先に捕捉し、一時所在と要求の一致を確認する。AI Adapterの正規計画を一度取得し、用途別Image・RoleとWorkspace権限・PolicyのProvider一致・認証環境・Seccomp選択を構成へ結合する。argv最大256件、環境最大64件、予約環境名・絶対Path／禁止文字の拒否は同じ構成Ownerで維持する。JSON化した構成の総バイト数では拒否しない。実際の起動に失敗した場合はProcess失敗経路を使用する。

生成Tokenと用途構成からIsolationRequestを一度だけ構築し、可変参照を複製して深く固定する。開始・診断・未開始回収が同じRequestを使う。HomeLease取得後に`prepareIsolation`がCLI・Directory・固定Seccomp実物を確認し、DIの共通Compilerがargvを生成する。Seccomp実物異常の検出は開始後・Effect前の準備拒否となる。異常構成でDocker要求を発行しない条件は維持し、Factoryを実体成立の証明と扱わない。

構成診断は同じRequestのProvider argv・user・workdirとDIの固定read-only-root契約へ投影し、Docker argvの逆解析を行わない。これは予定設定であり実隔離成立ではない。Token・環境値・Host Pathは診断へ渡さない。

乱数Ownerが一回生成したProxy TokenはRequest内部に閉じ、開始時に復元しない。Token欠測・不正値は構築時に拒否する。構成関数は乱数、Registry又は保存を所有しない。DIへ渡すのは有限技術Requestと限定stdinだけで、Operation・Packet・Authority・Recoveryの業務判断を渡さない。

Home取得前は`lifecycle/attempt.ts`の`isAttemptPlanValid`で選定・用途・Mount・資源Identity・Home実体情報・固定stepの基本条件を確認する。固定構成はFactoryで一回構築し、開始時に再構築・全argv比較をしない。元Planの閉包・元管理参照・同一試行の一回開始と、DIの固定Request検査・元準備の一回使用を別の保証として維持する。Revision／Authority再確認・Recovery引渡し・submission先行保存・取消join・清掃後公開は維持する。

lifecycle/attempt.tsは固定Requestを共通DIの元準備へ渡し、同じ一回の実行・取消・元結果へ結合する。本番では同じ呼出しのPlan・Recovery・管理参照と元DI Completionの相関を維持する。Home解放は技術Process終了・資源不存在を含むCleanup条件で元Leaseへ一回委譲する。

回復開始理由はHost境界を所有するCoordinatorの有限投影が扱い、未知理由はunavailableへ閉じる。実行モデルは保存合法性を所有し、Executorは上位のraw理由を分類しない。元結果・exact回復参照・manual条件は変更しない。

`consumer`の値は表示の振分けではなく、選定・回復・終了証拠のIdentityへ結合されるため維持する。助言結果には形式識別名・版番号を要求せず、呼出し用途と内容Schemaで検査する。

| 公開API群 | 所有者 | 役割 |
|---|---|---|
| `createExecutor` | index.ts → lifecycleの用途別Source | Requestと固定隔離設定を受け、内部構成を保持した一試行の開始・取消・終了を提供 |
| `createExecutor`（認証要求） | index.ts → lifecycle/authentication.ts | 認証と同じRuntimeの清掃を一回のcompletionへ結合する。Home選定・保存・操作判断は上位 |
| `inspectResources`、`cleanupResources` | lifecycle/cleanup.ts | 保存済み投影・相関をDIのinspectIsolation／cleanupIsolationへ技術情報だけ渡す。対象・結果型はDI cleanup/types.tsが正本。通知の同期性・interfaceは維持する |
| `readProviderHomeLockRequest`、`acquireProviderHomeLock` | lifecycle/attempt.ts | Provider Home排他の要求生成と共通Lockでの取得 |
| `verifyAttemptResourcesClosed`、`verifyAttemptHomeRelease`、`verifyReleasedAttemptCompletion`、`readReleasedAttemptReviewSummary`、`readReleasedAttemptFailureSummary` | lifecycle/cleanup.ts | 同じ試行の資源終了通知・Home解放通知・完了結果・レビュー要約・実行役の失敗の理由の照合 |
| `Executor<K>`、`StartInput<K>`、`StartResult<K>`、`CompletionResult<K>`、`CancelArguments<K>`、`CancelResult` | lifecycle/types.ts | 用途と共通開始・取消・結果を結び、用途固有情報は既存Owner型を再利用する |
| `AttemptCancelInput` | lifecycle/types.ts | 元Controlとmanagementの取消照合入力。認証／Probeでは引数を要求しない |
| `ProcessStartedNotice`、`AttemptDiagnosticNotice` | lifecycle/types.ts | 実Process開始と非秘密診断 |
| `ExecutorRequest<K>`、`RecordProjection<K>` | lifecycle/types.ts | 解決済み要求と実在する記録投影。固定Probeへ架空の投影は追加しない |

TaskResultとAdviceResultの正本はAI Adapterであり、Executor Rootから再公開しない。CompletionResult<"attempt">.normalizedResultはその用途別内容だけを保持する。providerExecutionObservation、providerTurnObservation、reviewFindingsは固定nullableの外側fieldとする。正常完了・清掃確認・内容ありの共同成立時だけ保持し、それ以外はnullへ戻す。`providerUsageObservation`はAI Adapterが内容受理時に返したProvider報告の使用量をそのまま搬送する固定nullableの外側fieldで、消費済みの事実として清掃確認後は取消・後段の拒否でも保持し、清掃未確認ではnullへ戻す（[使用量の項目](../ai-adapter/01_Architecture.md#provider-usage-observation)）。Executorの結果は是正許可や選定記録IDを含めず、上位の操作記録と原結果objectの相関で管理する。

onCompletedとonDiagnosticは受動通知であり、同期throw・非同期拒否は技術結果へ伝播しない。要求前・Receipt・清掃観測の通知は完了を待ち、throw・拒否なら次のEffectを停止して清掃へ進む。開始通知は同じ試行にjoinするが、その待機で技術Processの清掃を妨げない。上位の必須終端保存は受動onCompletedへ置かず、completion後に上位Ownerが待機する。

#### 形式名と内部公開の境界

- 助言の入力・結果に形式タグ・版番号を持たない。AdvicePacketは同じ操作・選定・Prompt・Hash・非共有条件を保持するが、contract／contractRevisionを要求しない。Coordinatorが私有PacketのHash形式として保持する識別情報はCoordinatorだけが所有し、Executorの実行条件にしない。
- 助言結果はstatusと四区分・本文・根拠参照を検査する。AIに形式名・版番号を応答させず、必要な形は`planExecution()`が内部固定し、許可参照と同じ計画に結合する。余分field・重複Key・曖昧JSON・許可参照外・空参照の拒否は維持する。
- タグ付き応答を新Schemaとして互換受理する層は追加しない。過去の結果・Evidence・保持物は書換えない。実AIの再送は別承認とする。
- 内部Command・内部準備型・`readOwnDataProperty`・完全計画検査はRoot非公開。
- `TaskPacket`／`AdvicePacket`はCoordinatorの内部搬送型であり、Executor Root／私有Moduleのどちらにも定義しない。Executorへ渡すのは`AttemptRequest`である。`AdviceResultItem`はAI Adapter所有の内容項目型であり、Executorから再公開しない。
- 内容Schemaの取得・正規化・是正許可の消費はExecutor Rootから公開しない。内容SchemaはAI Adapterの解決済み計画内だけで使用する。Docker構成はExecutorがDocker Isolationと結合し、上位へ個々のDocker操作を転送するAPIは作らない。

製品CLIは追加しない。tests/system/manualは有限検証専用で、ライブラリのRoot APIを置き換えない。

## 3. 生涯と証拠

1. Coordinatorが選定・送信範囲・入力・実対象を確定し、同期prepareの計画を直接受け取る。同じ操作の耐久記録・exact回復参照と通知だけをExecutorへ渡す。
2. Coordinatorが現在のRevisionと上位記録・管理参照を照合する。耐久記録とexact回復参照の引渡しを確定してから、試行専用Executorのstartへ元参照と通知を渡す。
3. Executorが内部Planと借用参照を照合し、技術Home排他を取得して下位要求を発行する。受理・開始・応答・終了を区別する。過去Effectのunknownを成功又は不存在へ補完しない。
4. 要求前は通知を待ち、Coordinatorの登録ハンドラーが保存・制約操作を行う。上位操作の拒否はハンドラーの例外として次のEffectを止める。未発行確定は同じ操作Ownerと用途を渡し、実行モデルの保存操作が短期排他内で`intent_saved`を再確認する。
5. 取消・遅延応答を同じControlへ結合し、終了待ちと元資源の回収を行う。一次故障を清掃結果で上書きしない。
6. ExecutorがHome実解放を確認し、元の清掃観測と同じCompletionを返す。Coordinatorは実資源・Home・元Ownerの照合とRecovery確定を行い、上位completionで必須保存を待つ。保存失敗をTask成功へ補完せず、元の物理解放事実・回復参照を保持する。

通知の原本・コピー・失効を管理するMapと照会APIは持たない。外部の任意値を内部通知として受ける公開入口も設けない。Controlの一回開始と準備計画の直接搬送、下位清掃結果の実体検証は別責務として維持する。生保存OwnerをRootへ公開せず、保存モデル→Executor依存を作らない。生Provider出力・認証値は保存せず、閉じた診断だけを搬送する。

資源の実ID・名前・種別・所有Label・非秘密の現在構成はDIのResourceSnapshotを正本とする。上位はSnapshot、key別のIntent／Receipt／観測checkpoint、元の回収方針を同じOperationへ保存する。初期未受領nullと、明示未発行・不存在・不明は区別する。最初のSnapshotと最初のIntentは同じ改訂で確定し、Receipt又は発見IDの保存失敗後に後続Effectを進めない。操作識別情報は上位の[操作識別情報](../coordinator/01_Architecture.md#docker-operation-identity)が所有し、資源名・Imageのコピーを持たない。旧Identityと旧資源配列の互換Reader、自動移行は持たない。

ExecutorはDIのIsolationCallbacksで発行予定・元資源ID・Command観測・完了・実開始を受ける。通知はvoid又は指定された非同期段階のPromise<void>であり、保存成功のBooleanを返さない。Commandの技術分類と例外分類表はDIが所有し、Executorは元の型付き結果を再利用する。AI Adapterによる認証確認とProvider内容の用途別解釈はExecutorが所有し、不成立は通知ハンドラーからthrowして後続要求を停止する。Docker Isolationは技術回収を継続し、上位の記録保存はExecutorCallbacksの利用側が所有する。

資源終了の通知は、元のHomeロックと照合情報を通知自身に保持する。Executorはこの段階を一度だけ消費し、同じロックを解放できた場合だけ、解放通知に元の資源終了通知を結び付ける。完了結果は同じ試行の解放通知と照合できる場合だけ、その参照を内側に持つ。別の試行、複製した通知や結果、解放失敗は確定の根拠にしない。内側の段階・参照・レビュー要約は列挙やJSONに出さず、結果別の登録表や永続項目は追加しない。完了結果は、最終の取消判定後に、同じ解放通知に結び付けて返す。この照合では元の結果と通知だけを受け付け、保存や回復の権限は発行しない。

Attemptの取消受付は最後の同期診断呼出しを含めCompletion構築直前まで有効とする。最終取消再判定を診断呼出しの後へ置き、その後にawaitや外部callbackを挟まない。正常結果への取消はcancelledとし内容・Hash・bytes・所見を公開しない。先行blocked理由と技術回収の事実は保持する。finish後の任意onCompletedからの取消は拒否する。診断Promiseは待機せずRejectを捕捉する。

ProviderのTask／Adviceに応じた実行物選択はExecutorに残し、DI Catalogのprimary／alternate技術配置を選択する。DIの固定Image制約を複製せず、DI共通準備・回収へ接続する。通常・再入場の削除アルゴリズムを二重実装しない。

通常Taskに限り、上位が同じ作業領域に結び付けたサブモジュールの相対パスと `.git` の実体型を受け取る。任意のマウント元や子の資格情報は受け取らない。安全なパスから子と子の`.git`の覆い（フォルダは読取り専用の空tmpfs、ファイルは自身の読取り専用bind）の組を構成し、[Docker隔離の保護マウント](../docker-isolation/01_Architecture.md#workspace-submodule-mount)へ渡す。認証・プローブには子を渡さず、子の採用と閲覧権限は上位に残す。

## 4. 検証と未実施境界

Executorの試験はDIの公開入口だけを使う。DI自身の検査・回収の確認が要らない場合は、公開入口を試験代役（`tests/support/isolation-double.ts`、手順・資源ID・通知を使う有限代役`tests/support/isolation-steps.ts`）へ置き換え、実Executorの要求構築・通知・結果搬送を確認する。Provider出力の形式検査はAI Adapterが所有し、Executorでは、作業役・レビュー役・下層の助言が同じ計画で解析へ一回届き、清掃後だけ結果を搬送することを確認する。実子を伴う取消では、子の終了を観測してから有限の清掃へ進むことを確認する。実Dockerの回収を証明する試験ではない。

開始前の拒否、作成要求の失敗と回収不明の分離、通知待ちと取消、同じ元参照によるHome解放は現行Executorを通して確かめる。実際に起動したNode子の停止・終了と試験用Homeの保全は `tests/integration/attempt-cancellation.contract.test.ts` で確認する。技術コマンドの発行・終了値・例外の分類と技術回収はDocker隔離、耐久記録と再入場はCoordinatorの試験が所有する。これらの有限代役から、実Dockerの資源回収を証明したとはみなさない。

Executor単独検証は、`tests/support/repository-test-directory.ts`で自己生成する試験領域だけを使用し、VCやGit除外登録に依存しない。製品の準備・実行・終端は、関数本文を抜き出さず現行の実装へ接続して確認する。単段実行の有限代役は`tests/fixtures/attempt-execution.ts`が所有し、Executor試験と登録済みCoordinator接続試験で共有する。純粋なIPC診断受付`isPrimaryFailureDiagnostic`は`tests/support/provider-diagnostic.ts`が所有する。製品向けの公開操作にはしない。

単段試験の合成指示は、解決済みPlan／Command内の固定Schemaとexact許可参照集合を使用する。Codex助言はCLIのSchema引数ではなくPromptで結果契約を伝えるためであり、手書きの別Schemaを正本にしない。表示Prompt・Hash・Packet・実stdinは同じ値へ結合する。技術completedと元終端保存が成立した後に内容検査だけが拒否された場合、Normalizerの固定理由を結果reasonへ残す。実行失敗又は元終端保存失敗は内容理由で上書きせず、Envelope欠測は未確認理由へ閉じる。生出力は保存しない。

単段試験HostのReceiptは、本番Coordinatorと同じくDocker stdoutを`trim()`してから64桁の小文字16進IDとして検査・保存する。複数ID・途中改行・不正文字は拒否し、正常な行末を作成失敗へ読み替えない。生応答は保存しない。

`tests/system/manual/verify-provider-attempt.ts` は明示呼出し時だけ非AI検証を開始する。新品の子プロセスでCoordinatorの読込みと外部コマンドの発行を拒否し、公開Executorを、有限の隔離代役と専用領域のHome排他につなぐ。実Docker・認証・外部AI・稼働中のHost保存は利用しない。

実Homeの事前確認は別の明示入口`tests/system/manual/verify-provider-home.ts <provider> <run-id>`とする。固定Provider一値のHomeをNode実体観測し、製品と同じProvider Home排他名を共通wx排他で一回取得する。保持中の再観測と一致を要求し、元Lockの解放・終了を確認する。観測・取得・解放の未知は別に保持し、試験checkpointだけを残して停止する。checkpointへHome Path・Hash・SID・ACL・認証内容は保存しない。通常の単独非AI入口からは呼ばず、実行は用途限定の別承認を必要とする。これは事前観測であり、認証状態、AI実行許可、試行全体を覆うHome保持又は本番Host回復の成立ではない。

Coordinator所有の単段実試験の組立補助`40_Develop/coordinator/tests/support/provider-attempt-host.ts`は、検証済みRequestと新品試験Rootを受け、公開createExecutorへ渡す。Home Leaseの取得・生存確認・解放は製品Executorが所有する。Tool Hostは取得後の最初のcreate前にHomeを再観測し、同じRootで提出前Intent／Receipt・元Snapshot・清掃と解放の観測・元Completion受領を確定JSONへ保存する。Tool自身が別Leaseを取得したり元Leaseを解放したりしない。失敗時のretry・強制清掃・別回復参照は作らない。補助は試験Root作成や実行同意を代行せず、製品の永続StoreやHost喪失後の回復機能を提供しない。

試験所有`tmp/`の清掃は、Providerの生成物名やFile内容に依存させない。元Root・確定イベント・実行終了・資源回収・Home解放・子Process終了が共同成立した場合だけ、今回Rootの`tmp/`内の通常FileとDirectoryを対象にする。Fileは非link・単一link、Directoryも非link、全対象はlexical Pathとrealpathが一致することを要求する。本文やHashは取得せず、全treeの実体・Fileのsize／mtime／mode・各Directoryの子一覧を削除前に棚卸しする。メモリ使用を有限にするため逐次列挙でFile／Directory合計10,000 entry以内とし、超過は削除前に停止する。

tmpは内側から通常unlink／rmdirで回収し、各削除直前に元Root、tmp、全祖先の実体・残るべき子一覧と対象metadataを再照合する。tmp全体の清掃が終わるまで作業領域・確定イベント・managementは削除しない。初回棚卸し不成立では削除零、開始後の同時変更・Filesystem故障ではその対象の処置前に停止し、先行したtmp削除を取り消さず、残存Rootと結果を保持して未完了を返す。OS上の任意の同時改変に対する原子的削除保証は主張しない。新Lock・監視・Recovery・再帰force削除は追加せず、製品領域、OS tmp、過去保持Rootには適用しない。

単段試験Hostの作成前記録はpurpose・計画の予定資源名・所有labelを持つ。これは予定の相関であり、Docker受理・実在・削除許可ではない。正常時の試験Root清掃は、五用途各一件・単一label・終了資源観測との予定名完全一致も要求する。境界終了通知から、同じ操作・Provider・回復参照に一致する一次故障と固定終了boolだけを受け取り、試験結果IPCの`diagnostic`へ載せる。排他解放成功後だけ同じ投影を確定JSONへ保存し、解放拒否・不明後は書かずメモリから搬送する。診断保存失敗で実行結果を変更せず、生本文・例外本文・Home情報は保存しない。

Coordinator所有の単段実試験CLIは`40_Develop/coordinator/tests/system/manual/verify-provider-real.ts --describe <provider>`と`--run <provider> <run-id>`を分ける。前者は固定合成Context・Model／medium・Image Digestと非共有境界の純粋表示だけを行う。後者は会話等で用途・送信内容・モデル・回数・回収範囲について事前の人間承認を取得した実行者が明示的に呼び出す。端末の有無や確認コード入力は要求せず、nonce結合したIPC子一件を開始する。承認の永続台帳・自動判定・別の確認Frameworkは追加しない。Repository／Workspaceはmountせず、tools／session無効・API Key fallbackなし・Provider一回だけとする。取消・親切断は同Controlへ伝えcompletionをjoinし、親は一つの相関結果と子closeを共同確認する。単段期限から導いた試験監督上限を超えた場合は取消し、終了不明・Root保持とし、実行期限を緩和したり強制成功へ変更しない。

親は子close前に試験Rootを清掃・更新しない。Effect前に子が元回復参照を親へ渡し、親の受領確認後だけ開始する。結果搬送を失っても同じ参照を保持する。監督上限では同Controlへ一回取消し、取消猶予内でcloseを待つ。close未観測ではRootを更新せず、そのexact Pathと既知参照を報告する。元終端保存・exact回復参照・同期解放・技術清掃・正常closeの共同成立後、初回Root Identity、連番の確定JSONと既知Schema、非link・nlink、tmpの所有範囲とwork／managementの個別条件を確認して削除へ接続する。期待と異なる終端・tmp外の未知名・partial・内容不整合等では清掃せず、closeを観測した場合だけ当該Rootに非秘密の結果と七日後の再評価時刻を保存する。期限だけで削除しない。子stdout／stderrはdrainするが本文を保存・表示しない。固定Imageの存在・Engineの使用可否と外部送信は別途承認された読取り確認・一回試験で検証し、このCLI実装や代役試験から成立としない。

ERB-IT-002／004の反例を維持し、両Providerの同期計画搬送、固定callback接続、元結果の相関、同一試行の一回開始、正常・取消・開始失敗・清掃不明・Owner喪失を非AIで確認する。Task段階順序はCoordinatorの有限試験で確認する。

独立ロードはCoordinator・各モデルの解決を拒否する子Processで実施し、不正開始のEffect零を検査する。これを正常な実Docker／実AI実行の証明にしない。実境界のL3／L5、人間操作、実データ移行は別途許可・検証とする。

非AIの単段検証は、正常、取消から子の終了確認と清掃までの待機、清掃不明、発行前通知の例外を、公開Executorを経由して反証する。清掃不明では結果を確定せず、元の回復参照と専用Homeの排他を保つ。既存の実行環境や外部サービスで同じ回収が成立した証拠にはしない。

実AI用の単段検証Toolは、確定したExecutorRequestを公開createExecutorへ渡す。Home排他の取得・生存確認・解放とDIの準備・実行・回収は製品Executorが所有し、Tool Hostは記録・取得後のHome再観測・元Completion受領を所有する。非AI結合試験も同じ公開入口と共通DI Lifecycleを通し、CLI／Process／Directory観測の外端だけを有限代役化する。実Process／Container不存在とHost喪失回復の実境界は別途検証する。

## 現行実装との照合

### 単段編集・レビュー・取消の検証候補

検証CLIの有限modeは`advice`（省略時）、`edit`、`review`、`cancel`である。製品APIとTaskの順序管理は変更しない。一子監督・同期Home排他・提出前記録・Receipt・元回復参照・終了保存・close後の限定清掃を共有し、合成Taskの記述・構築・物理検査だけを`tests/support/task-trial.ts`へ置く。このfixture内の保護用空DirectoryはRuntime保存領域ではない。実試験は製品Executorを使用し、模擬Executorや他の試験Runtimeへ接続しない。試験結果契約はv2とし、内容確認は`contentConfirmed`へ統一する。過去v1の記録を読む互換Readerや保持物移行は追加しない。

編集は新品Root内の`work/source.txt`だけを`BASE`から`EDITED_OK`（各末尾LF）へ変更する。保護用の空`.git`・`.crdd`は三Mount構成で読取り専用とする。レビューは同じ検査済みbytesと差分を固定の読取り投影として標準入力で受け、ファイル読取り・ツール利用を指示しない。各試行は新品Rootを使うため、これは内容Hashで相関する単段確認であり、物理Workspaceの引渡し又はCoordinatorの順序制御の検証ではない。

取消は同じ操作・Provider・役割の開始通知を受け、同じControlへ一回要求しcompletionをjoinする。開始観測・取消要求の受理と終了観測・`cancelled`終端・元回復参照・清掃・Home解放・保存・子closeを共同確認する。`completed`を取消成功に読み替えない。取消後のFileが既知の二値以外、未知File／Directory、link、nlink差、実体変更、部分保存又は観測不能なら保持する。正常時も親の子close後に、元RootとDirectoryの実体・既知Fileの内容と単一linkを再照合し、通常unlinkと内側からの空Directory削除だけを行う。

Codex reviewerは通常のAI Adapter／Executor APIへ接続する。Provider・mode・Model・Effort・Packet・Mount相関、nonce・spec Hash・一回消費・回復参照・終了確認を維持し、不正な入力・余剰引数は開始前停止する。

元回復参照の発行前に準備が拒否された場合も、有限の理由と終了結果をIPCで保持する。これは回復参照null・blocked・fixture未確定・実行結果／終端／技術清掃未成立の閉条件に限定する。回復ACKを既に発行・受領した操作へ適用せず、同じexact参照の一致は引き続き必須とする。準備拒否を回収完了へ変換せず、子close後に既知記録を保持して個別に処置する。

Code Modeの全Tool不使用又は全ファイル非読取りの証明は完成条件にしない。観測できるCommand／FileChange件数は診断情報であり、件数だけで実行を拒否・成功化しない。レビュー用workのbytes／Identity不変、正規レビュー結果、元終了保存・清掃・解放を共同確認する。read-only Mount／sandboxと認証領域の保護・通信制御・隔離を維持し、許可Mount内の読取りをDockerが禁止するとは扱わない。新しいRunner、Queue、Registry、Lock又は永続許可台帳は設けない。

計画・入力・取消・失敗結果の意味と非AI回帰・独立確認の結果は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)を正本とし、本書の設計評価とは区別する。実AI／Docker成立、実データ移行、全体QA／Releaseは本書から主張しない。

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
