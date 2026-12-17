# 変更トレース: Coordinator Runtime 1.0

変更ID: `CHG-000015`
状態: `Released`（v0.18.0。公開後の採用入口是正はCHG-000056で追跡）
担当責任者: Qual-Lab
最終更新日: 2026-09-01
対象系列: Coordinator Runtime 1.x
対象バージョン: v0.18.0 / Coordinator Runtime 1.0
変更分類: `normative`
リリースレベル: `MINOR`候補
`migration_required`: `true`

正本規則: [変更](../../../12_Change.md)
概念正本: [エージェント組織](../../../04_Agent_Organization.md)
Architecture正本: [エージェント組織の実行アーキテクチャ](../../../04_Agent_Organization.md#12-execution-architecture)
実装案内: [Runtimeの振る舞い仕様](../../../05_SPEC/01_Behavior_Specification.md)
Reference Runtime Architecture: [状態・資源・Lock・Recovery・検証接続](../../../06_Architecture/Details/coordinator/01_Architecture.md)
脅威境界: [Threat Model](../../../06_Architecture/Details/coordinator/02_Threat_Model.md)
統合台帳: [未リリース変更トレース統合台帳](../../02_Changes.md)

## 1. 結論と現在状態

署名固定版`48515eb`の[4経路4/4・復旧7シナリオ・実Task取消](../../Releases/v0.18.0/Evidence/260901_coordinator-signed-e2e.md#signed-e2e-48515eb)と[完成評価・端末追加確認](./Evidence/260901_coordinator-completion-review.md#windows-terminal-verification)を終え、内容採用後にPR #32でmainへ統合し、v0.18.0を公開した。本節以下の公開準備記録は当時の判断と発展を保持する。現在のv0.18.1候補は[CHG-000056](../CHG-000056/change.md)が所有し、旧版の試験・署名をその成功には流用しない。

### 正式配布manifestの期限なし指定（2026-09-01）

v0.18.0公開準備時点では、利用者は公開版が署名有効期限だけを理由に起動停止しないことを要求した。旧7日間は検証候補の設定であり、提案した1年間の期限は不採用となった。遠未来の日時を期限なしの代用にせず、manifestとenvelopeのrevision 3で必須キー`expiresAt: null`を期限なしとして署名する。revision 3のUTC文字列は期限付き、旧revision 2はUTC文字列の期限付きだけを保持する。新旧の署名domainを分離し、envelopeとpayloadのrevision一致、発行前拒否、署名鍵・Git Tree・当時の2つのNative成果物・sequenceの結合を維持する、と判断した。現在のv0.18.1候補は[CHG-000056](../CHG-000056/change.md)が所有するrevision 5、閉じたRuntime実行集合、単一`crdd-platform-access.exe`および旧revision拒否を正本とし、本段落を現行契約として使用しない。

対象はTypeScript署名Coreと現在／履歴検証、署名CLI・事前検査、Rust Supervisorの同一契約、配布物のloader／package Gate、設計・仕様・手順・検証設計と公開案内。新CLIでは`--no-expiry`と`--expires-at <UTC>`のどちらか一つだけを指定し、不明・欠落・重複・両方指定は秘密読取り前に拒否する。nullへの改変、旧署名の新revision流用、開始前、期限ちょうど、未知revision、不正SchemaをTypeScriptとRustで反証する。Grant、初期同意、候補、準備記録の期限は変更しない。

期限なしは永久サポート、任意の実行権限、脆弱性不存在またはオンライン失効機構の追加ではない。既存の実行権限・取消・配布Identity検査は維持する。新しい契約は設計・実装・試験・独立確認と最終版の署名E2Eが揃うまで完了としない。旧manifestや固定Evidenceは書き換えない。

### clone／submoduleだけで成立する正式配布（2026-09-01）

利用者はCRDDをsubmoduleで採用する前提から、RuntimeだけをGitHub Releaseの別ZIPとして取得・版合わせする二重導線を不採用とした。CRDD Repository自体を配布媒体とし、公式Release tagへ固定した`git clone`またはsubmoduleだけで、同じ版の文書・Source・Runtimeを検証して利用できる状態を正式要件とする。GitHub ReleaseはtagとRelease Noteを公開する接続部であり、同じ内容の独自ZIPを別の管理対象として作らない。OSやGit設定によって固定JSON、Sourceまたは署名対象Treeのbyteが変わらないよう、Repositoryのtext checkoutをLFへ固定し、同梱Native成果物だけをbinaryとして扱う。

v0.18.0公開準備時点では、自己参照を避けるためRelease候補Commit Aへ2つの固定Native Runtime成果物を含め、manifestを含めない方式を採用した。Commit A／Tree AをRepository-local stagingで署名し、Commit Bでは`template/tools/coordinator/coordinator-package-manifest.json`だけを追加する。公式tagはCommit Bへ付け、manifestの`crddCommit`／`crddTree`はCommit A／Tree Aを保持する。実行時はmanifestだけを除外してTree Aを再構成し、当時のNative成果物はTree Aのblobとmanifest内の個別Hashの双方へ結合する。cloneまたはsubmoduleのRoot直下にあるexact `.git` metadataはnon-linkのfile／directoryとして確認してTreeから除外するが、その他の未追跡file、別除外、欠落または改変は許可しない、とした。現在の配布A／Bと作業対象Execution Revisionの分離はCHG-000056を正本とする。

v0.18.0公開準備時点のLocal Personal v1では、必須配布Trustを固定Ed25519 Release Trust、署名manifest、Commit／Treeおよび当時の2つのNative artifact Hashで成立させた。Authenticodeは追加防御であり、正式成果物の必須条件にはしない。buildがall-zero以外の固定publisher digestを明示した場合だけ、そのAuthenticode署名とcache-only trustを追加条件にし、不成立時にmanifest-onlyへfallbackしない。これにより、自己署名証明書、Trust Store操作または別証明書配布をGit clone成立の前提へ追加しない、とした。現在のv0.18.1候補は閉じたRuntime実行集合と単一`crdd-platform-access.exe`をmanifest revision 5へ結合する。

発火例は公式tagのclean clone／submodule、非発火例は未署名の開発branch、境界例はmanifestだけを追加したCommit BとRoot直下の`.git` metadata、判定情報不足例はNative成果物欠落、Tree差、link／reparseまたはmanifest不成立である。判定不能時はProvider、ProvisioningまたはRuntime Effectを発行せず停止する。一般利用者はRelease秘密鍵やpassphraseを持たず、公式Release担当者だけが最終候補を一度署名する。過去Release、旧固定Evidenceおよび公開済みtagは変更しない。この配布変更は同じ未リリースCoordinator Runtime 1.0の導入成立条件であり、新しいCHGへ分割しない。

### 起動方法の固定による再発防止

2026-08-31、E2E用の一時wrapperがstdoutをfileへredirectし、外部PowerShell上でも同意表示前に停止した。Runtimeは端末不成立を正しく拒否したが、実行担当者が既存の直接起動契約を崩した。終了コードの二次AssertionErrorと元の停止理由を区別する。

ユーザー承認に基づき、同じ変更内で[共通起動入口](../../../19_Workflows/01_Coordinator_Runtime.md#common-launch-entry)を追加する。用途別の端末条件を対象import前に検査し、同一Processで既存入口へ未加工引数を渡す。子Process wrapper、stdio／環境／cwdの再構成、秘密値の記録、追加の承認や署名は増やさない。起動の早期拒否と正常接続を別々に試験し、安全Gateの拒否だけを利用品質の成立としない。

検証母集団は、人向け／自動処理／署名／4経路／復旧の各入口、正常・不正用途・不正引数・端末欠如・Node版、実子でのPID／argv／stdin byte／cwd／終了コード、import前拒否／import後状態不明。設計・UI／SPEC・手順・検証設計へ接続する。新規入口を含む配布の正式署名E2E、実利用全体の改善率、全体完成監査は別に残す。既存の署名配布物には継ぎ足さない。

開発検証はNode 24.19.0で起動契約5件、既存Coordinator全試験、strict／tests型検査、変更4TSのBiomeを終了コード0で確認した。実ConPTY端末では実CLIのhelp、automationのTTY拒否、署名の非TTY入力拒否を確認した。限定独立レビューではproductionの境界は整合し、試験fixtureが拒否の退行時にも無作用になるよう`doctor`を`--help`へ置き換えるMinor指摘を反映した。試験・静的検査と独立確認は、実Provider E2E・全体完成監査・Release判断を代替しない。

開発E2Eの定常コマンド`development-e2e:verify`にも起動契約試験を接続した。既存9試験ファイルと新入口の試験を同時に実行して終了コード0を確認し、実端末3ケースも再確認した。これは固定Fakeと契約・結合試験による検証であり、Release鍵・実Provider・新しい外部送信承認を使用していない。

### 既存の実測と現在状態

2026-08-31、直接端末へ表示したE2E結果を保存しておらず、画面閉鎖後に当該runの合否を取得できなかった。ユーザー承認に基づき、同じ変更内で4経路／復旧の通常CLIへ限定結果保存を接続する。対話stdoutを維持し、Repository-localの開始記録と終了記録、実行と保存の成否、非Authorityな診断記録と正式Evidenceを分離する。旧runは結果未確認のまま保持し、新たな成功を推定しない。設計・UI・仕様・検証・手順を同期し、公式署名版は変更せず開発試験で確認する。

保存処理の9試験と、それを含む開発E2Eの11試験fileをNode 24.19.0で通過した。開始／終了保存失敗、実行停止／例外、実子の途中終了、同時run、置換、上限、限定投影、未署名の公開Recovery入口を確認した。結果のflush・read-back成立後にhash付き完了記録を追加するため、JSONの構文だけから保存完了を推定しない。strict／tests型検査と変更TSのBiomeを確認し、全体Checkerは指摘0。実Provider、新しい正式署名、電源断後の永続性は未検証であり、この記録を正式E2Eの合格へ流用しない。

その後のproducer照合で、Recovery Matrixの単一回復IDにはTask形式のほかprobe／host形式があることを確認し、既存の生成・文法判定を再利用して全形式を保存対象へ接続した。保存試験へ実formatter由来のIDと不正・過長値を追加した。また全Coordinator試験で、開発E2Eの固定コマンドを検査する既存回帰試験が旧9fileを期待していた1件を検出した。期待する許可集合を同期し、このguard自体も定常E2Eへ接続した。回復文法、実回復、外部送信、署名の許可は変更していない。

追加是正後の全Coordinator試験、実装・試験の型検査、変更6TSのBiomeおよびRuntime traceabilityは成功した。全体Checkerは2026-08-31T13:00:12.348Zに383文書・2,636リンク・879アンカー・固定履歴24件を確認し、エラー／警告0。限定独立再レビューは追加指摘0で、回復IDの保持と定常試験への接続不足を解消した。この確認は起動・保存機能の開発検証であり、閉じた画面の実測結果や最新の正式4経路E2E成功を復元するものではない。次の固定配布候補で実測を再開し、工程強化・実務評価の残る検証と最終一括監査へ接続する。

本変更の利用者価値は、Front Agentから直接Providerを相互spawnさせず、Coordinatorを唯一の仲介者としてCodexとClaude Codeへ実行・独立レビューを委譲し、検証済みのローカルCandidateを人間へ返せる`Coordinator Runtime 1.0`を一体として成立させることである。

**移行前の署名固定版`0c3e6d2`でも4経路4/4・復旧7/7を完了した。** Docker停止から復旧し、再試行・是正0、既存同意再利用、全候補完全一致・破棄、cleanup確認済み、手動回復不要、正本Repository変更なしを確認した。[当時の実測結果と限界](./Evidence/260831-1517_signed-e2e.md)は履歴として保持し、新配置の現在根拠は上記`45ea2ac`とする。以前の`89545e3`で逆方向が停止した[結果](./Evidence/260831-1139_signed-e2e.md)も過去経緯として保持する。

停止理由の内訳を生出力なしで識別できるよう、結果形式、turn数、費用メタデータ、Reviewer本文の搬送不適合を固定理由へ分離した。受理条件や上限を緩和する修正ではない。以下の段階的な実測経緯と、上記の最新正式検証、残る最終一括監査を区別する。

固定開発版`56af5a1`による[逆方向・順方向の追加実測](./Evidence/260831-1242_development-routes.md)では、順方向の一般Taskが完了し、逆方向はClaudeレビュー段階で上限関連の理由により停止した。実測後の設計照合で、Reviewerへ数値検証を重複要求する固定Taskの指示を既存の責務分離へ戻し、CLIの上限停止／成功結果の回数不整合を区別した。上限、モデル、権限、Runnerのbyte完全一致条件は変更していない。

修正版`c6dbabd`の[双方向再実測](./Evidence/260831-1316_development-routes.md)は2/2完了。指摘・是正・Task再試行0、呼出し計4回、両候補の破棄とcleanup確認済み、手動回復不要、正本Repository変更なし。逆方向約7分16秒、順方向約6分26秒で、性能改善は未証明。これは固定開発版の一般Task測定であり、正式Runnerのbyte完全一致・最新4経路・完成監査を代替しない。各経路1回の成功から前回の直接原因や再発率を確定しない。

旧固定版`a619545`では[署名済み4経路と復旧E2E](./Evidence/260830-1023_signed-e2e.md)が4/4、7/7で完了している。再試行・是正0、既存同意再利用、候補完全一致・破棄、cleanup確認済み、未解決Recovery 0、正本Repository変更なしを確認した。ただし、旧版の成功を最新実装の完成根拠には流用しない。Frontはいずれも指定Profileであり、実アプリのIdentity認証ではない。

その後の固定開発版`c95eb91`では、[既存Subscriptionによる2Task比較](#development-comparison-c95eb91)が両方完了した。計測を追加した`848877c`でも[時間内訳の実測と改善要否の分析](#development-comparison-848877c)を完了し、各経路約6分、指摘・是正・Task再試行0、呼出し計4回、今回の候補破棄とcleanup成立を確認した。Release鍵の入力・再署名は不要だった。これらは開発版の限定実測であり、上記の署名済み4経路検証とは別の根拠である。実体照合の反復を改善候補としたが、削減実装、有用性全体の評価および最新実装の完成監査は未完了である。

過去の実測・監査・是正の経緯は[過去経緯](#過去経緯現在状態とは区別する)へ分離した。そこにある当時の未完了・成功の記述を、以下の現在状態へ読み替えない。

追加固定版`a97e38a`の署名検証は通過したが、復旧試験の開始時にDocker Engineが停止しており、4経路試験には未到達。通常起動も既知の`dockerInference`アクセス不能で失敗した。人間が承認した最終復旧コマンドは`docker_desktop_engine_state_unknown`で停止し、Process／Filesystem Effect非発行、native helper cleanup確認済みで終了した。

2026-08-31の読み取り実測で、固定Docker CLIは終了コード1、stdoutはLF一つ（hex `0a`）、固定Engine pipeは`ENOENT`だった。既存判定が空文字だけを認めていたため、停止状態を確定できなかった。同じ未リリース変更内で、空文字／LF一つ／CRLF一つを空の版応答として扱い、CLI異常終了かつ別途pipe不存在を確認した場合だけ`known_unavailable`とする。タイムアウト、起動失敗、signal、想定外の本文・空白、pipeアクセス拒否や存在は引き続き`unknown`。実子Process出力、判定、復旧処理の接続、Effect非発行を回帰試験へ接続した。実DockerをRuntime同等の最小環境・引数で再観測し、新判定の`known_unavailable`を確認したが、修正後の実復旧・正式E2E・独立監査は未完了。署名済み配布物は変更していない。

今回の学びは、上位状態を直接返す試験だけでは実producerの搬送形状を見落とすこと。新しい規則を増やさず、既存の実producer出力とproduction consumerの照合規則を、この復旧observerにも適用した。読み取り観測の成功を修復成功や新しいHost操作許可として扱わない。

固定版`9037dd1`の実復旧では、停止判定を通過し、公式shutdown、WSL停止、`run`退避まで確認したが、起動段階で配布Identity不一致となり停止した。launch intentは未確定、手動回復必要、退避物と記録は保持中である。同時刻に配布Root内へ`.docker`が生成され、sourceでは空Homeと作業Directory継承を確認した。生成元Processの直接観測はなく、直接原因の確定や回復成功は主張しない。

同じ変更内の是正として、[Docker専用起動環境](../../../06_Architecture/Details/coordinator/01_Architecture.md#22-docker-desktop最終復旧時の起動環境)をOS由来のProfile、App Dataおよび明示cwdへ固定した。実子Processによる環境搬送・cwd・終了、非適合cwdの非発行、生成後Identity不明の保持を追加検証した。さらに旧署名版へ結合された記録について、既存ID・署名由来・hash chainを保持する限定的な引継ぎを実装した。元のv4記録は変更せず、引継ぎと明示終了の固定名receiptを同じ保護Directoryへ追加する。過去の署名は由来だけを証明し、現在の実行版の署名・配布・期限・選択ユーザー・Policy検証は緩和しない。引継ぎ済み記録の全stageは観測専用とし、過去のHost操作を再発行しない。

開発試験では、実Ed25519署名と実記録Storeの接続、原記録の不変、ID維持、同じreceiptの再開、署名・tuple・Root・Policy・末尾hashの不一致、部分記録、全9stageからのHost再実行0、退避物保持／不存在、明示close、取消・状態不明・保存不明・helper cleanup不明・解放後の版差、CLI入力とJSON／人間表示／exitを確認する。実機では署名固定版`b468ddc`で旧11記録を保持した引継ぎreceiptの追加まで確認した。元記録は変更せず、Docker停止により現在状態の確認は`docker_desktop_repair_historical_current_state_unconfirmed`で停止した。この時点では、Qual-Labが担当する現在Dockerの回復と同じIDでの明示終了、最新正式E2E、独立完成監査が未完了だった。観測不能な起動履歴を理由に同じ操作を再実行せず、現在Dockerが停止していれば、その起動を別の明示操作として判断する。後続の回復結果を以下に記録する。

その後、人間が別操作として一回の公式Docker Desktop起動を承認した。起動処理はprocessを生成したが、Dockerの設定読込みは`ProgramData`未設定で失敗した。これは旧socket破損の再発確認ではなく、CRDDが定めた最小環境の必須入力不足である。Runtime側と作業用起動手順の双方に同じ欠落があった。OSの`FOLDERID_ProgramData`から取得・検証して渡す是正と、実子Processによる必須値の存在・非空・絶対Path・OS配置一致の確認を追加した。値の搬送一致と利用側の必須入力充足を別々に確認する。後者の不足が今回の原因であり、環境全継承で回避しない。署名固定版は改変せず、是正は開発試験へ戻した。

継続承認後、OS由来`ProgramData`を含む環境で公式Docker Desktopを別操作として起動し、Engineの回復を確認した。署名版`b468ddc`の観測・終了入口で同じ復旧IDを`historical_closed_retained`、exit 0、helper cleanup確認済み、新規修復許可へ到達させた。元11記録・退避物・不明な旧起動履歴を保持し、別の終了receiptだけを追加した。署名版`b468ddc`／対象Repository`2051e3c`のRecovery E2Eは7項目を通過した。ただし4経路E2EはProvider実行前に`docker_process_controller_recovery_unavailable`で停止し、下位原因は`docker_task_runtime_state_unknown_entry`だった。

原因は共有RuntimeStateへ追加したDesktop修復Directoryを、Docker Task inventoryへ反映していなかったことである。同じCHGで名前の判定を修復Storeから共有し、正規名・通常Directory・non-link・実体Path一致の領域だけを別担当として識別するよう是正した。記録の削除や未知項目の一般許容は行わない。Task残件の検出を維持し、Desktop修復の中身・履歴・終了は担当の専用入口が引き続き所有する。実Storeによる記録作成とTask inventoryの共存、原記録不変、既存Task残件の検出、未知名・ファイル置換・junction拒否を結合試験へ接続した。その後、修正を含む固定版`0c3e6d2`で4経路と復旧E2Eを完了した。独立完成監査は別途必要であり、既存署名版の結果を新しい実装の正式成功へ流用していない。担当責任者はQual-Labとする。

この引継ぎ実装の開発確認は、`tools/coordinator`を作業DirectoryとしてNode.js 24.19.0で`tests/platform-provisioner-trust-core.contract.test.ts`、`tests/docker-desktop-repair-record-store.contract.test.ts`、`tests/docker-desktop-runtime-repair.contract.test.ts`、`tests/coordinator-docker-recovery-cli.integration.test.ts`、`tests/cli-options.contract.test.ts`を実行し、116試験すべて合格した。試験一時物はRepository-local `.crdd`内へ限定した。`npm run check`の型・Lint・整形・Runtime Traceも通過した。実署名試験は試験中生成した鍵だけを用い、Release秘密鍵、Provider、実Docker修復は使用していない。独立確認は着手前の読み取り設計照合までであり、完成監査はE2E後に行う。

この起動環境是正の開発確認では、Rust通常試験、試験専用子による環境とcwdの実観測、Clippy（全target／feature、警告拒否）、Formatter、Docker復旧関連3試験ファイル、型検査、Lint、Runtime Traceを通過した。通常ユーザーでも実子試験を通過し、Docker本体、Registry、退避物、復旧記録への作用は発行していない。Registry一時変更の明示試験は実行せず、子専用試験は親試験から明示起動した。全体Checkerはerror 0／warning 0。独立完成監査および実Docker回復を代替しない。

共有RuntimeStateの所有範囲是正では、修復Storeの27試験、Docker Recovery Runtimeの91試験、修復Runtime・公開投影・外部送信同意との結合・公開Recovery CLIの関連試験を通過した。鍵不要の開発E2E（Provider実行計画・Adapter・Task Runtime・署名検証runnerの8試験ファイル）も通過した。型・Lint・整形・Runtime Traceは合格。これらは実Providerを起動せず、修正後の正式署名E2Eや独立完成監査の代替ではない。

2026-08-31、Docker起動環境・旧記録引継ぎ・共有RuntimeStateの所有範囲と、その実測根拠を対象に独立確認を行った。Architecture／SecurityとTest／UX・Document／Gap／Impactの二系統は、脅威モデルの旧環境説明（SEC-1）、履歴receiptの作用範囲説明（DOC-01）、現在実測と同意再利用説明（DOC-02）の伝播不足を検出した。全結果と修正方針を統合し、README・脅威モデル・本CHGへ是正した。再確認対象はCommit `9e452f1612dfa5bb588cb7df6d0ce0bbf65b6f09`、Tree `77cd1e719fe9d7a9416f4a6bea8f82ea98c6b20e`。両系統は3件を解消済み、新規指摘なし、限定範囲Passとした。共通Checkerは370文書・2,360リンク・778アンカー、error／warning 0。文書のみの是正で実装・試験・旧Evidence・署名配布は変更せず、再署名・Provider再実行は不要と両系統で確認した。

今回のDocker起動障害と、それに続く通常Taskの停止は解消した。終了後の署名版による観測でもTask Recoveryは`docker_task_runtime_state_clean`、IDとactive bindingは空であった。一般doctor全体のexit 2を全項目合格へ読み替えない。旧記録と退避物は保持し、過去の不明な起動成否を既知へ書き換えない。この限定確認は全Runtimeの完成監査、任意Task・全障害の実証、統合またはRelease判断ではない。残る全体作業は下記主要残件とRoadmapへ継続し、担当責任者はQual-Labとする。

### 完成監査後の限定是正

[署名版48515ebの再実測](../../Releases/v0.18.0/Evidence/260901_coordinator-signed-e2e.md#signed-e2e-48515eb)では、追加境界試験と限定是正を固定した後の4経路・復旧・実Task取消後の通常回収を確認した。4f10201までの実測と、その後のコード・試験の限定独立確認は当時の範囲で保持する。旧版の失敗を後続成功へ書き換えず、結果記録の限定確認は完了とし、全体完成評価、統合、Releaseとは区別する。

後続の未到達評価では、既存124ファイルを検証義務と根拠へ対応させ、Lock取得timeout、安定読取り、権限再確認、候補上限、検証結果の読戻し等を追加確認した。trace CLIの入力失敗時は未処理例外を固定理由・終了コードへ収束させ、機密Pathを出力しない。同じ未リリース変更で扱い、[完成確認記録](./Evidence/260901_coordinator-completion-review.md)へ故障仮説、試験結果、観測限界、独立確認と正式実測の残件を集約する。

固定Tree `687699edb71143621e0090f15d7d9c70488b71ca`についてArchitecture／Security、Test／UX、Document／Gap／Impact／Conformanceを一括確認した。新しい権限拡大や秘密漏洩の具体的欠陥は検出されなかったが、取消の本番共有処理への結合不足、実Provider是正の残余不確実性、現在の分岐網羅率記録、および現在状態の伝播漏れを残した。全結果を統合し、3担当へ是正方針を再提示して整合した。監査を終えたことだけでRuntimeを完成にしていない。

- 現在状態の文書5件は`3495bcd1`で同期し、Document／Gap担当の限定再確認で解消・追加指摘0。その後の水平照合でArchitecture冒頭にも同種の現在表示を検出し、同じ是正へ含めた。初回列挙漏れを別意図のCHGへ分けない。
- 過去に実失敗した是正経路は、[署名版45ea2acの公開Taskによる1往復](./Evidence/260831-2249_remediation.md)で、Claude実行→Codex指摘→Claude是正→Codex承認、候補のbyte一致・破棄・回収確認まで成立した。欠陥を仕込んだ限定1件であり、是正成功率や逆方向の実測へ一般化しない。
- 取消は、実Process所有処理がDocker実行部品の内部に閉じ、試験が別の終了処理を注入していた。既存の処理を内部共有部品へ抽出し、本番と実子Process試験を同じ処理へ接続する。新しいCLI、実行許可、任意Workerの本番注入口は追加しない。OS通知・実Docker・Provider固有の未観測部分を保持する。
- 網羅率は全試験合格と別に測定し、重複計測・未ロード・native未計測を分離する。率だけで未検証義務を閉じない。結果と残件は[品質の現在状態](../../../07_Quality/01_Quality_Center.md)へ接続する。

Process所有処理の抽出後は、新しい開発版として検証・再確認する。45ea2acの正式署名実測を変更後の正式配布成功へ流用せず、各編集で再署名もしない。担当責任者はQual-Lab。後続の[公開Task取消実測](./Evidence/260831_coordinator-closure-verification.md#public-task-cancellation-observation)ではCtrl+Cが到達したが通常回収が失敗し、正規Recoveryで回収した。CREATE結果の受領情報と取消の競合を同じ変更内で是正し、是正後の独立再確認・実取消再測定、統合・Release判断へ接続する。コード上の欠陥と実測失敗の原因を完全同定したとは扱わない。

全体試験でGitローカル除外設定の間欠失敗を検出し、同じRuntime変更内で書込みの境界を再照合した。Windowsの自己書込み時刻確定とclose前後の完全比較が衝突する経路、最初のmodeからの変更を取り逃す経路を決定論的試験で確認して是正した。自己生成lockの初期実体・権限・Path、期待sizeと内容を保持し、close後だけ時刻snapshotを確定する。一般のIdentity検証、Root・既存excludeの初期snapshot、rename直前の厳密確認は維持する。[追加検証](./Evidence/260831_coordinator-closure-verification.md)に初回失敗、反証試験、取消の追加結合、網羅率と未確認範囲を残す。元の間欠失敗がすべて同原因だったとは断定しない。

### 1.1 経路別の現在状態

| 依頼元 | 実行担当 | 独立レビュー担当 | 最新署名版`48515eb` | 根拠／残件 |
|---|---|---|---|---|
| Codex | Claude Code | Codex | 完了 | 候補完全一致・破棄、cleanup確認済み |
| Codex | Codex | Claude Code | 完了 | 候補完全一致・破棄、cleanup確認済み |
| Claude Code | Codex | Claude Code | 完了 | 候補完全一致・破棄、cleanup確認済み |
| Claude Code | Claude Code | Codex | 完了 | 候補完全一致・破棄、cleanup確認済み |

cross-providerを既定とし、同一ProviderまたはFront-onlyは、移譲不要、Provider固有の適性、反対Providerの利用不能または独立レビュー要件から説明できる場合だけ選ぶ。実装の存在、CLIの利用可能性または一経路の成功を、別経路の成立へ一般化しない。

### 1.2 Releaseまでの主要残件

2026-09-01、固定版`98ccc9d`の全体独立確認3系統を終了し、[未到達分岐・公開表示・案内と移行の5件](./Evidence/260901_coordinator-completion-review.md)を是正・再確認中である。既存の署名実測は保持し、追加試験と未到達分岐の評価を完了条件へ接続する。試験合格数だけで本節の残件を解消しない。

1. [署名版48515ebの4経路・復旧・実Task取消](../../Releases/v0.18.0/Evidence/260901_coordinator-signed-e2e.md#signed-e2e-48515eb)と記録の限定確認結果を、既存の是正再確認とともに完成評価へ渡す。[旧45ea2acの実務1件](../CHG-000055/Evidence/260831-2227_utility.md)は版と適用限界を分けて完成監査へ接続する。後続でRuntimeへ影響する変更が入る場合は影響に応じて再検証する。実務の完成速度、人間負荷、Provider分散および総合有用性とは区別する。
2. 公開Task入口の実OS／Filesystem／Process結合について、今回観測した取消・通常回収と、未確認のタイミング／環境を照合する。旧boolean probe専用facadeの除去や安全な公開reason分類は実施済みで、再実装しない。固定Fixture、実子Process、今回の署名付き公開Taskの証明範囲を分離し、実Provider全体の保証へ読み替えない。
3. 最新改訂版でArchitecture／Security、Test／UX、Document／Gap／Impact／Conformanceを完了する。
4. 実測Evidence、README、Roadmap、CHANGELOG、IssueおよびRelease範囲を現在状態へ同期し、人間の統合・Release判断へ渡す。

## 2. 人間による判断と変更意図

Qual-Labの人間の決定権限者は、次を一つのRelease価値として採用した。

- `Human → Front Agent → Coordinator → Executor → Independent Reviewer → Coordinator → Human`を基本形とする。
- Codex／Claude Codeの両Frontと両Executorを同じ一方向Authority Treeで扱い、Provider同士を直接spawnさせない。
- 既存ChatGPT／Claude Subscriptionの公式OAuth sessionを公式CLIが使用する。CRDDがCredentialを抽出して別APIへ転用しない。
- API key、従量API、追加credit購入およびquota不足時の有料経路fallbackは原則禁止とし、別途ユーザーが明示設定・承認した独立Capabilityなしには対応しない。
- 正常なOS、認証済みLocal User、公式CRDD Release Trust Rootおよび公式Provider配布物をTrusted Computing Baseとし、v1はT1–T2相当を実用Baselineとする。ここでT1はRuntimeによるAuthority／Context／Egress制御、T2は署名Release／Artifact／Provider Identity検証を表す概念上の表示であり、独立したCore Schema、認証Levelまたは成熟度Gateではない。
- 悪意ある同一OS User、Administrator、Kernel、Firmware、TPMまたはVendor signing infrastructure compromiseへの完全耐性はv1完成条件にしない。
- Runtime 1.0を構成する内部component、Provider別Adapter、個別Gateおよび検証Stepは独立Releaseせず、本CHG内の成立条件とEvidenceとして扱う。
- Runtimeの独立監査往復から一般化した非同期処理規則の過剰適用是正を、同じ未リリースv0.18変更へ含める。AI入口、外部Runtime、Authority／Effect境界および取消後に残存し得る資源では完全なlifecycle契約を維持し、通常のプロダクト非同期処理は実在する状態とリスクに比例、外部Effect等を伴わない単純なローカル非同期処理は通常の実装・エラー処理・試験へ閉じる。`10_Agent.md`、公式保守入口`AGENTS.md`および配布入口`template/AGENTS.md`へ同時に伝播し、既存の高リスク境界を弱めない。
- Providerへ渡すTask Promptは目的、受入基準およびPath参照へ限定し、Repository file bytesを埋め込まない。許可した機密ソースは開始Revisionからの明示Read Projectionとして渡せるが、Password、秘密鍵、Session Token、API Keyその他のSecret値は通常の送信許可へ含めない。認識済みSecretはProvider Effect前に拒否し、heuristic合格を未知Secret不存在の証明へ昇格しない。
- Dogfooding用release staging、Git worktreeおよび試験一時物が親Directory、兄弟RepositoryとOS一時Directoryへ分散した事象を、Filesystem Effect境界の欠陥として同じ未リリース変更内で是正する。現在のリポジトリ外への書込みは既定拒否とし、用途限定Rootの事前許可または表示されたexact Rootへの人間承認なしに実行しない。Repository-local `.crdd`とOS管理Runtime Rootを責務別に分け、Operation一時物は一つのRuntime-owned Rootへ集約し、cleanup不明を成功にしない。開始Commitへ固定する外部送信PolicyはRoot直下の単独fileから`.crdd/external-send-policy.json`へ移し、旧Pathとの暗黙fallbackや二重正本を残さない。既存残留物は所有Identityと削除対象を確定し、人間承認前に推測削除しない。

本判断はProvider login、外部送信、Repository変更、Candidate受入、統合、Releaseまたは費用執行を事前承認しない。それらは各OperationとRelease Gateで別に判定する。

### 影響ファイル

<details>
<summary>全ファイルを表示</summary>

- `.crdd-external-send-policy.json`（削除または旧Path）
- `.crdd/external-send-policy.json`（削除または旧Path）
- [`.gitattributes`](<../../../.gitattributes>)
- [`.github/pull_request_template.md`](<../../../.github/pull_request_template.md>)
- [`.gitignore`](<../../../.gitignore>)
- [`.node-version`](<../../../.node-version>)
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
- [`06_Architecture/01_Architecture.md`](<../../../06_Architecture/01_Architecture.md>)
- [`06_Architecture/99_Coding_Standards.md`](<../../../06_Architecture/99_Coding_Standards.md>)
- [`06_Architecture/Details/checker/01_Architecture.md`](<../../../06_Architecture/Details/checker/01_Architecture.md>)
- [`06_Architecture/Details/coordinator/01_Architecture.md`](<../../../06_Architecture/Details/coordinator/01_Architecture.md>)
- [`06_Architecture/Details/coordinator/02_Threat_Model.md`](<../../../06_Architecture/Details/coordinator/02_Threat_Model.md>)
- [`06_Architecture/Details/platform-access/01_Architecture.md`](<../../../06_Architecture/Details/platform-access/01_Architecture.md>)
- [`07_Quality/01_Quality_Center.md`](<../../../07_Quality/01_Quality_Center.md>)
- [`07_Quality/02_Quality_Strategy.md`](<../../../07_Quality/02_Quality_Strategy.md>)
- [`07_Quality/03_Verification_Design.md`](<../../../07_Quality/03_Verification_Design.md>)
- `07_Quality/Verification_Results/2026-08-31_Coordinator_Closure_Verification.md`（削除または旧Path）
- `07_Quality/Verification_Results/2026-08-31_Tool_Layout_Development_E2E.md`（削除または旧Path）
- `07_Quality/Verification_Results/2026-08-31_Tool_Layout_Verification.md`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-01_Coordinator_Completion_Review.md`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-01_Coordinator_Coverage.json`（削除または旧Path）
- `07_Quality/Verification_Results/2026-09-01_Coordinator_Signed_E2E.md`（削除または旧Path）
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
- [`19_Workflows/02_Checker.md`](<../../../19_Workflows/02_Checker.md>)
- [`21_Discovery.md`](<../../../21_Discovery.md>)
- [`22_UX.md`](<../../../22_UX.md>)
- [`23_IA.md`](<../../../23_IA.md>)
- [`24_UI_Behavior_Specification.md`](<../../../24_UI_Behavior_Specification.md>)
- [`25_UI.md`](<../../../25_UI.md>)
- [`26_Behavior_Specification.md`](<../../../26_Behavior_Specification.md>)
- [`27_Architecture.md`](<../../../27_Architecture.md>)
- [`28_Implementation.md`](<../../../28_Implementation.md>)
- [`29_Verification.md`](<../../../29_Verification.md>)
- [`40_Develop/checker/.gitignore`](<../../../40_Develop/checker/.gitignore>)
- `40_Develop/checker/crdd-check.contract.test.ts`（削除または旧Path）
- [旧参照][`40_Develop/checker/bin/crdd-check.ts`](<../../../40_Develop/checker/bin/crdd-check.ts>)
- [`40_Develop/checker/tests/support/fault-injector.ts`](<../../../40_Develop/checker/tests/support/fault-injector.ts>)
- [`40_Develop/checker/package-lock.json`](<../../../40_Develop/checker/package-lock.json>)
- [`40_Develop/checker/package.json`](<../../../40_Develop/checker/package.json>)
- [旧参照][`40_Develop/checker/tests/support/test-discovery.ts`](<../../../40_Develop/checker/tests/support/test-discovery.ts>)
- [旧参照][`40_Develop/checker/tests/test-runner.ts`](<../../../40_Develop/checker/tests/test-runner.ts>)
- `40_Develop/checker/tools-naming.contract.test.ts`（削除または旧Path）
- [`40_Develop/checker/tsconfig.json`](<../../../40_Develop/checker/tsconfig.json>)
- [旧参照][`40_Develop/coordinator/.gitignore`](<../../../40_Develop/coordinator/.gitignore>)
- [旧参照][`40_Develop/coordinator/bin/coordinator.ts`](<../../../40_Develop/coordinator/bin/coordinator.ts>)
- [旧参照][`40_Develop/coordinator/bin/launch.ts`](<../../../40_Develop/coordinator/bin/launch.ts>)
- [`40_Develop/coordinator/package-lock.json`](<../../../40_Develop/coordinator/package-lock.json>)
- [`40_Develop/coordinator/package.json`](<../../../40_Develop/coordinator/package.json>)
- `40_Develop/coordinator/policies/windows-docker-desktop-4.41.2.policy`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/runtime/claude-managed-settings.json`](<../../../40_Develop/coordinator/runtime/claude-managed-settings.json>)
- [旧参照][`40_Develop/coordinator/runtime/claude-provider.Dockerfile`](<../../../40_Develop/coordinator/runtime/claude-provider.Dockerfile>)
- [旧参照][`40_Develop/coordinator/runtime/claude-task-settings.json`](<../../../40_Develop/coordinator/runtime/claude-task-settings.json>)
- [旧参照][`40_Develop/coordinator/runtime/codex-executor-result-schema.json`](<../../../40_Develop/coordinator/runtime/codex-executor-result-schema.json>)
- [旧参照][`40_Develop/coordinator/runtime/codex-provider.Dockerfile`](<../../../40_Develop/coordinator/runtime/codex-provider.Dockerfile>)
- [旧参照][`40_Develop/coordinator/runtime/codex-result-schema.json`](<../../../40_Develop/coordinator/runtime/codex-result-schema.json>)
- [旧参照][`40_Develop/coordinator/runtime/codex-reviewer-result-schema.json`](<../../../40_Develop/coordinator/runtime/codex-reviewer-result-schema.json>)
- `40_Develop/coordinator/runtime/coordinator-runtime-traceability.json`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/runtime/general-task-verification.txt`](<../../../40_Develop/coordinator/runtime/general-task-verification.txt>)
- [旧参照][`40_Develop/coordinator/runtime/provider-egress-proxy.Dockerfile`](<../../../40_Develop/coordinator/runtime/provider-egress-proxy.Dockerfile>)
- [旧参照][`40_Develop/coordinator/runtime/provider-egress-proxy.py`](<../../../40_Develop/coordinator/runtime/provider-egress-proxy.py>)
- `40_Develop/coordinator/scripts/build-native-bootstrap.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/scripts/check-dynamic-fake-provider-coverage.ts`](<../../../40_Develop/coordinator/scripts/check-dynamic-fake-provider-coverage.ts>)
- `40_Develop/coordinator/scripts/check-native-bootstrap-pe.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/scripts/check-native-runtime-trace.ts`](<../../../40_Develop/coordinator/scripts/check-native-runtime-trace.ts>)
- [旧参照][`40_Develop/coordinator/scripts/check-platform-access-coverage.ts`](<../../../40_Develop/coordinator/scripts/check-platform-access-coverage.ts>)
- [旧参照][`40_Develop/coordinator/scripts/check-platform-access-ts-coverage.ts`](<../../../40_Develop/coordinator/scripts/check-platform-access-ts-coverage.ts>)
- [旧参照][`40_Develop/coordinator/scripts/check-provider-authority-coverage.ts`](<../../../40_Develop/coordinator/scripts/check-provider-authority-coverage.ts>)
- [旧参照][`40_Develop/coordinator/scripts/check-provider-home-coverage.ts`](<../../../40_Develop/coordinator/scripts/check-provider-home-coverage.ts>)
- [旧参照][`40_Develop/coordinator/scripts/check-runtime-traceability.ts`](<../../../40_Develop/coordinator/scripts/check-runtime-traceability.ts>)
- [旧参照][`40_Develop/coordinator/scripts/generate-release-key.ts`](<../../../40_Develop/coordinator/scripts/generate-release-key.ts>)
- [旧参照][`40_Develop/coordinator/scripts/measure-development-providers.ts`](<../../../40_Develop/coordinator/scripts/measure-development-providers.ts>)
- [旧参照][`40_Develop/coordinator/scripts/platform-access-coverage-path.ts`](<../../../40_Develop/coordinator/scripts/platform-access-coverage-path.ts>)
- [旧参照][`40_Develop/coordinator/scripts/release-staging-manifest.ts`](<../../../40_Develop/coordinator/scripts/release-staging-manifest.ts>)
- [旧参照][`40_Develop/coordinator/scripts/revoke-external-send-consent.ts`](<../../../40_Develop/coordinator/scripts/revoke-external-send-consent.ts>)
- [旧参照][`40_Develop/coordinator/scripts/sign-release-manifest.ts`](<../../../40_Develop/coordinator/scripts/sign-release-manifest.ts>)
- [旧参照][`40_Develop/coordinator/scripts/verify-dynamic-fake-provider-cancellation.ts`](<../../../40_Develop/coordinator/scripts/verify-dynamic-fake-provider-cancellation.ts>)
- [旧参照][`40_Develop/coordinator/scripts/verify-dynamic-fake-provider-failures.ts`](<../../../40_Develop/coordinator/scripts/verify-dynamic-fake-provider-failures.ts>)
- [旧参照][`40_Develop/coordinator/scripts/verify-signed-general-task.ts`](<../../../40_Develop/coordinator/scripts/verify-signed-general-task.ts>)
- [旧参照][`40_Develop/coordinator/scripts/verify-signed-recovery-matrix.ts`](<../../../40_Develop/coordinator/scripts/verify-signed-recovery-matrix.ts>)
- [旧参照][`40_Develop/coordinator/scripts/verify-signed-route-matrix.ts`](<../../../40_Develop/coordinator/scripts/verify-signed-route-matrix.ts>)
- [旧参照][`40_Develop/coordinator/src/core/cli-options.ts`](<../../../40_Develop/coordinator/src/core/cli-options.ts>)
- [旧参照][`40_Develop/coordinator/src/core/command-report.ts`](<../../../40_Develop/coordinator/src/core/command-report.ts>)
- [旧参照][`40_Develop/coordinator/src/core/coordinator-launch.ts`](<../../../40_Develop/coordinator/src/core/coordinator-launch.ts>)
- [旧参照][`40_Develop/coordinator/src/core/development-execution-timing.ts`](<../../../40_Develop/coordinator/src/core/development-execution-timing.ts>)
- [旧参照][`40_Develop/coordinator/src/core/docker-cleanup-eligibility.ts`](<../../../40_Develop/coordinator/src/core/docker-cleanup-eligibility.ts>)
- [旧参照][`40_Develop/coordinator/src/core/docker-desktop-repair-doctor-dispatch.ts`](<../../../40_Develop/coordinator/src/core/docker-desktop-repair-doctor-dispatch.ts>)
- [旧参照][`40_Develop/coordinator/src/core/docker-recovery-command-report.ts`](<../../../40_Develop/coordinator/src/core/docker-recovery-command-report.ts>)
- [旧参照][`40_Develop/coordinator/src/core/doctor.ts`](<../../../40_Develop/coordinator/src/core/doctor.ts>)
- [旧参照][`40_Develop/coordinator/src/core/host-generation-loss-transition.ts`](<../../../40_Develop/coordinator/src/core/host-generation-loss-transition.ts>)
- [旧参照][`40_Develop/coordinator/src/core/interactive-console-reader.ts`](<../../../40_Develop/coordinator/src/core/interactive-console-reader.ts>)
- [旧参照][`40_Develop/coordinator/src/core/interactive-console.ts`](<../../../40_Develop/coordinator/src/core/interactive-console.ts>)
- [旧参照][`40_Develop/coordinator/src/core/node-runtime-version.ts`](<../../../40_Develop/coordinator/src/core/node-runtime-version.ts>)
- [旧参照][`40_Develop/coordinator/src/core/runtime-process-safety-state.ts`](<../../../40_Develop/coordinator/src/core/runtime-process-safety-state.ts>)
- [旧参照][`40_Develop/coordinator/src/core/runtime-traceability.ts`](<../../../40_Develop/coordinator/src/core/runtime-traceability.ts>)
- [旧参照][`40_Develop/coordinator/src/core/task-cli-cancellation.ts`](<../../../40_Develop/coordinator/src/core/task-cli-cancellation.ts>)
- [旧参照][`40_Develop/coordinator/src/core/verification-result-record.ts`](<../../../40_Develop/coordinator/src/core/verification-result-record.ts>)
- [旧参照][`40_Develop/coordinator/src/core/windows-child-environment.ts`](<../../../40_Develop/coordinator/src/core/windows-child-environment.ts>)
- [旧参照][`40_Develop/coordinator/src/security/authority-file-bundle.ts`](<../../../40_Develop/coordinator/src/security/authority-file-bundle.ts>)
- [旧参照][`40_Develop/coordinator/src/security/authority-grant-verifier.ts`](<../../../40_Develop/coordinator/src/security/authority-grant-verifier.ts>)
- [旧参照][`40_Develop/coordinator/src/security/authority-prelaunch-verifier.ts`](<../../../40_Develop/coordinator/src/security/authority-prelaunch-verifier.ts>)
- `40_Develop/coordinator/src/security/authority-root-locator.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/authority-root-path-lexical.ts`](<../../../40_Develop/coordinator/src/security/authority-root-path-lexical.ts>)
- `40_Develop/coordinator/src/security/authority-root-profile.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/authority-trust-loader.ts`](<../../../40_Develop/coordinator/src/security/authority-trust-loader.ts>)
- [旧参照][`40_Develop/coordinator/src/security/bounded-file-snapshot.ts`](<../../../40_Develop/coordinator/src/security/bounded-file-snapshot.ts>)
- [旧参照][`40_Develop/coordinator/src/security/candidate-bundle-store.ts`](<../../../40_Develop/coordinator/src/security/candidate-bundle-store.ts>)
- [旧参照][`40_Develop/coordinator/src/security/candidate-store-kernel-lock.ts`](<../../../40_Develop/coordinator/src/security/candidate-store-kernel-lock.ts>)
- [旧参照][`40_Develop/coordinator/src/security/candidate-store-lock-worker.ts`](<../../../40_Develop/coordinator/src/security/candidate-store-lock-worker.ts>)
- [旧参照][`40_Develop/coordinator/src/security/candidate-store-windows-adapter.ts`](<../../../40_Develop/coordinator/src/security/candidate-store-windows-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/claude-docker-runtime-adapter.ts`](<../../../40_Develop/coordinator/src/security/claude-docker-runtime-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/claude-execution-plan.ts`](<../../../40_Develop/coordinator/src/security/claude-execution-plan.ts>)
- [旧参照][`40_Develop/coordinator/src/security/claude-structured-result.ts`](<../../../40_Develop/coordinator/src/security/claude-structured-result.ts>)
- [旧参照][`40_Develop/coordinator/src/security/codex-docker-runtime-adapter.ts`](<../../../40_Develop/coordinator/src/security/codex-docker-runtime-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/codex-execution-plan.ts`](<../../../40_Develop/coordinator/src/security/codex-execution-plan.ts>)
- [旧参照][`40_Develop/coordinator/src/security/codex-structured-result.ts`](<../../../40_Develop/coordinator/src/security/codex-structured-result.ts>)
- [旧参照][`40_Develop/coordinator/src/security/coordinator-operation-creation-internal.ts`](<../../../40_Develop/coordinator/src/security/coordinator-operation-creation-internal.ts>)
- [旧参照][`40_Develop/coordinator/src/security/coordinator-task-request.ts`](<../../../40_Develop/coordinator/src/security/coordinator-task-request.ts>)
- [旧参照][`40_Develop/coordinator/src/security/coordinator-task-runtime.ts`](<../../../40_Develop/coordinator/src/security/coordinator-task-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/delegation-route-selection.ts`](<../../../40_Develop/coordinator/src/security/delegation-route-selection.ts>)
- [旧参照][`40_Develop/coordinator/src/security/delegation-selection-grant-runtime.ts`](<../../../40_Develop/coordinator/src/security/delegation-selection-grant-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/development-measurement-constraints.ts`](<../../../40_Develop/coordinator/src/security/development-measurement-constraints.ts>)
- [旧参照][`40_Develop/coordinator/src/security/development-measurement-session.ts`](<../../../40_Develop/coordinator/src/security/development-measurement-session.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-desktop-repair-native-process.ts`](<../../../40_Develop/coordinator/src/security/docker-desktop-repair-native-process.ts>)
- `40_Develop/coordinator/src/security/docker-desktop-repair-policy.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/docker-desktop-repair-record-store.ts`](<../../../40_Develop/coordinator/src/security/docker-desktop-repair-record-store.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-desktop-runtime-repair.ts`](<../../../40_Develop/coordinator/src/security/docker-desktop-runtime-repair.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-effect-runtime.ts`](<../../../40_Develop/coordinator/src/security/docker-effect-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-host-transition-state.ts`](<../../../40_Develop/coordinator/src/security/docker-host-transition-state.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-isolation.ts`](<../../../40_Develop/coordinator/src/security/docker-isolation.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-owned-process.ts`](<../../../40_Develop/coordinator/src/security/docker-owned-process.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-process-controller.ts`](<../../../40_Develop/coordinator/src/security/docker-process-controller.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-identity.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-identity.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-journal.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-journal.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-lock-controller.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-lock-controller.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-public-projection.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-public-projection.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-runtime-internal.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-runtime-internal.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-runtime.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-recovery-state-machine.ts`](<../../../40_Develop/coordinator/src/security/docker-recovery-state-machine.ts>)
- [旧参照][`40_Develop/coordinator/src/security/docker-runtime-state-binding.ts`](<../../../40_Develop/coordinator/src/security/docker-runtime-state-binding.ts>)
- [旧参照][`40_Develop/coordinator/src/security/egress-proxy-policy.ts`](<../../../40_Develop/coordinator/src/security/egress-proxy-policy.ts>)
- `40_Develop/coordinator/src/security/enrollment-certificate-renewal.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/execution-environment.ts`](<../../../40_Develop/coordinator/src/security/execution-environment.ts>)
- [旧参照][`40_Develop/coordinator/src/security/external-send-consent-record.ts`](<../../../40_Develop/coordinator/src/security/external-send-consent-record.ts>)
- [旧参照][`40_Develop/coordinator/src/security/external-send-consent-runtime.ts`](<../../../40_Develop/coordinator/src/security/external-send-consent-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/external-send-grant-runtime.ts`](<../../../40_Develop/coordinator/src/security/external-send-grant-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/external-send-policy-runtime.ts`](<../../../40_Develop/coordinator/src/security/external-send-policy-runtime.ts>)
- `40_Develop/coordinator/src/security/git-local-exclude.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/git-object-reader.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/host-operation-lock-supervisor.ts`](<../../../40_Develop/coordinator/src/security/host-operation-lock-supervisor.ts>)
- [旧参照][`40_Develop/coordinator/src/security/host-recovery-record.ts`](<../../../40_Develop/coordinator/src/security/host-recovery-record.ts>)
- `40_Develop/coordinator/src/security/initial-enrollment-pure-core.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/initial-enrollment-runtime-state.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/local-personal-authority-runtime.ts`](<../../../40_Develop/coordinator/src/security/local-personal-authority-runtime.ts>)
- `40_Develop/coordinator/src/security/native-bootstrap-pe-inspector.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/native-provision-supervisor-release.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/native-runtime-trace.ts`](<../../../40_Develop/coordinator/src/security/native-runtime-trace.ts>)
- `40_Develop/coordinator/src/security/offline-enrollment-bundle-pure-core.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/plain-data-snapshot.ts`](<../../../40_Develop/coordinator/src/security/plain-data-snapshot.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-access-adapter.ts`](<../../../40_Develop/coordinator/src/security/platform-access-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-access-release.ts`](<../../../40_Develop/coordinator/src/security/platform-access-release.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-key-storage-policy.ts`](<../../../40_Develop/coordinator/src/security/platform-key-storage-policy.ts>)
- `40_Develop/coordinator/src/security/platform-provisioner-active-pointer-store.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/platform-provisioner-active-pointer.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/platform-provisioner-effect.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/platform-provisioner-install-layout.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-manifest-loader.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-manifest-loader.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-package-filesystem.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-package-filesystem.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-package-gate.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-package-gate.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-policy-identity.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-policy-identity.ts>)
- `40_Develop/coordinator/src/security/platform-provisioner-pre-active-one-shot.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-release-identity.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-release-identity.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-release-trust.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-release-trust.ts>)
- [旧参照][`40_Develop/coordinator/src/security/platform-provisioner-trust-core.ts`](<../../../40_Develop/coordinator/src/security/platform-provisioner-trust-core.ts>)
- `40_Develop/coordinator/src/security/platform-provisioner-windows-dacl.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/provider-authority-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-authority-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-billing-policy.ts`](<../../../40_Develop/coordinator/src/security/provider-billing-policy.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-eligibility-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-eligibility-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-home-mount-grant-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-home-mount-grant-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-home-mount-grant.ts`](<../../../40_Develop/coordinator/src/security/provider-home-mount-grant.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-home-observation.ts`](<../../../40_Develop/coordinator/src/security/provider-home-observation.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-home-windows-adapter.ts`](<../../../40_Develop/coordinator/src/security/provider-home-windows-adapter.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-home.ts`](<../../../40_Develop/coordinator/src/security/provider-home.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-isolation-profile.ts`](<../../../40_Develop/coordinator/src/security/provider-isolation-profile.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-lifecycle.ts`](<../../../40_Develop/coordinator/src/security/provider-lifecycle.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-model-profile-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-model-profile-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-model-selection-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-model-selection-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-task-packet-runtime.ts`](<../../../40_Develop/coordinator/src/security/provider-task-packet-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/provider-task-structured-result.ts`](<../../../40_Develop/coordinator/src/security/provider-task-structured-result.ts>)
- `40_Develop/coordinator/src/security/provisioning-ca-pure-core.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/provisioning-record-enrollment-binding.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/provisioning-record-pure-core.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/provisioning-record-store.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/provisioning-signature-primitives.ts`](<../../../40_Develop/coordinator/src/security/provisioning-signature-primitives.ts>)
- `40_Develop/coordinator/src/security/provisioning-trust-artifact-store.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/provisioning-trust-floor-store.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/provisioning-trust-floor.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/release-identity-grammar.ts`](<../../../40_Develop/coordinator/src/security/release-identity-grammar.ts>)
- `40_Develop/coordinator/src/security/repository-git-layout-internal.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/repository-git-layout.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/repository-operation-runtime.ts`](<../../../40_Develop/coordinator/src/security/repository-operation-runtime.ts>)
- `40_Develop/coordinator/src/security/repository-root-resolution.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/repository-workspace-runtime.ts`](<../../../40_Develop/coordinator/src/security/repository-workspace-runtime.ts>)
- [旧参照][`40_Develop/coordinator/src/security/root-observation.ts`](<../../../40_Develop/coordinator/src/security/root-observation.ts>)
- [旧参照][`40_Develop/coordinator/src/security/root-protection-policy.ts`](<../../../40_Develop/coordinator/src/security/root-protection-policy.ts>)
- `40_Develop/coordinator/src/security/runtime-activation-identity.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-activation-locator-binding-contract.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-activation-locator-binding.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-activation-record.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-activation-transition.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-root-path-identity.ts`（削除または旧Path）
- `40_Develop/coordinator/src/security/runtime-root-profile.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/src/security/secret-material-policy.ts`](<../../../40_Develop/coordinator/src/security/secret-material-policy.ts>)
- [旧参照][`40_Develop/coordinator/src/security/signed-runner-safety-observation.ts`](<../../../40_Develop/coordinator/src/security/signed-runner-safety-observation.ts>)
- `40_Develop/coordinator/tests/authority-file-bundle.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-grant-verifier.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-prelaunch-verifier.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-root-locator.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-root-path-lexical.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-root-profile.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/authority-trust-loader.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/bounded-file-snapshot.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/candidate-bundle-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/candidate-store-kernel-lock.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/candidate-store-windows-adapter.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/claude-docker-runtime-adapter.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/claude-execution-plan.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/claude-structured-result.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/cli-options.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/codex-docker-runtime-adapter.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/codex-execution-plan.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/codex-structured-result.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/command-report.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-claude-delegation.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-docker-recovery-cli.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-launch.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-operation-creation-internal.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-task-process.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/coordinator-task-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/delegation-route-selection.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/delegation-selection-grant-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/development-execution-timing.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/development-measurement-constraints.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/development-measurement-session.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/development-native-observation.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/development-provider-measurement.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-cleanup-eligibility.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-desktop-repair-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-desktop-repair-record-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-desktop-runtime-repair.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-effect-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-host-transition-state.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-owned-process.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-process-controller.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-journal.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-lock-controller.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-public-projection.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-recovery-state-machine.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/docker-runtime-state-binding.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/doctor.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/dynamic-fake-provider-cancellation-verification.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/dynamic-fake-provider-coverage.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/dynamic-fake-provider-failure-verification.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/egress-proxy-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/enrollment-certificate-renewal.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/external-send-consent-docker-recovery.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/external-send-consent-revocation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/external-send-consent-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/external-send-grant-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/external-send-policy-runtime.contract.test.ts`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/tests/fixtures/candidate-store-lock-owner.ts`](<../../../40_Develop/coordinator/tests/fixtures/candidate-store-lock-owner.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/coordinator-launch-terminal-probe.ts`](<../../../40_Develop/coordinator/tests/fixtures/coordinator-launch-terminal-probe.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/docker-auth-probe-inspect-none.json`](<../../../40_Develop/coordinator/tests/fixtures/docker-auth-probe-inspect-none.json>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/docker-owned-process-test-support.ts`](<../../../40_Develop/coordinator/tests/fixtures/docker-owned-process-test-support.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/docker-owned-process-worker.ts`](<../../../40_Develop/coordinator/tests/fixtures/docker-owned-process-worker.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/docker-recovery-lock-owner.ts`](<../../../40_Develop/coordinator/tests/fixtures/docker-recovery-lock-owner.ts>)
- [`40_Develop/coordinator/tests/fixtures/interactive-console-lock-liveness.ts`](https://github.com/qual-lab/CRDD/blob/8640aff422042042fbe5adf71b8c192e167b11b0/40_Develop/coordinator/tests/fixtures/interactive-console-lock-liveness.ts)
- [旧参照][`40_Develop/coordinator/tests/fixtures/interactive-console-owned-reader-process.ts`](<../../../40_Develop/coordinator/tests/fixtures/interactive-console-owned-reader-process.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/interactive-console-parent.ts`](<../../../40_Develop/coordinator/tests/fixtures/interactive-console-parent.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/recovery-cleanup-probe.ts`](<../../../40_Develop/coordinator/tests/fixtures/recovery-cleanup-probe.ts>)
- `40_Develop/coordinator/tests/fixtures/release-manifest-validity-vectors.txt`（削除または旧Path）
- [旧参照][`40_Develop/coordinator/tests/fixtures/runtime-process-poison-boundary.ts`](<../../../40_Develop/coordinator/tests/fixtures/runtime-process-poison-boundary.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/signed-general-poison-probe.ts`](<../../../40_Develop/coordinator/tests/fixtures/signed-general-poison-probe.ts>)
- `40_Develop/coordinator/tests/fixtures/signed-route-poison-probe.ts`（削除）
- [旧参照][`40_Develop/coordinator/tests/fixtures/task-cli-cancellation-strict-probe.ts`](<../../../40_Develop/coordinator/tests/fixtures/task-cli-cancellation-strict-probe.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/task-controller-cancellation-fixture.ts`](<../../../40_Develop/coordinator/tests/fixtures/task-controller-cancellation-fixture.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/windows-native-helper-environment-unavailable.ts`](<../../../40_Develop/coordinator/tests/fixtures/windows-native-helper-environment-unavailable.ts>)
- [旧参照][`40_Develop/coordinator/tests/fixtures/windows-native-helper-profile-fault.ts`](<../../../40_Develop/coordinator/tests/fixtures/windows-native-helper-profile-fault.ts>)
- `40_Develop/coordinator/tests/generate-release-key.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/git-local-exclude.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/git-object-reader.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/git-object-reader.integration.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/host-generation-loss-transition.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/initial-enrollment-pure-core.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/initial-enrollment-runtime-state.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/interaction-boundary-regression.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/local-personal-authority-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-bootstrap-build.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-bootstrap-pe-fixture.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-bootstrap-pe-inspector.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-bootstrap-pe-runner.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-provision-supervisor-release.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/native-runtime-trace.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/node-runtime-version.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/offline-enrollment-bundle-pure-core.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/plain-data-snapshot.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-access-adapter.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-access-coverage.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-access-release.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-access-ts-coverage.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-key-storage-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-active-pointer-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-active-pointer.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-effect.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-install-layout.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-manifest-loader.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-package-filesystem.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-package-gate.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-policy-identity.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-pre-active-one-shot.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-release-identity.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-release-trust.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-trust-core.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/platform-provisioner-windows-dacl.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-authority-coverage.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-authority-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-billing-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-eligibility-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-home-coverage.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-home-mount-grant-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-home-mount-grant.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-home-observation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-home.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-isolation-profile.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-lifecycle.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-model-profile-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-model-selection-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-task-packet-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provider-task-structured-result.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-ca-pure-core.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-record-enrollment-binding.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-record-pure-core.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-record-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-signature-primitives.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-trust-artifact-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-trust-floor-store.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/provisioning-trust-floor.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/release-identity-grammar.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/repository-git-layout.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/repository-operation-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/repository-root-resolution.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/repository-workspace-runtime.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/root-observation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/root-protection-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-activation-locator-binding.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-activation-record.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-activation-transition.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-process-safety-state.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-root-path-identity.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-root-profile.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-trace-case.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-trace-case.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/runtime-traceability.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/secret-material-policy.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/sign-release-manifest.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/signed-general-task-verification.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/signed-recovery-matrix-verification.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/signed-route-matrix-verification.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/signed-runner-safety-observation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/task-cli-cancellation.contract.test.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/test-support.ts`（削除または旧Path）
- `40_Develop/coordinator/tests/verification-result-record.contract.test.ts`（削除または旧Path）
- [`40_Develop/coordinator/tsconfig.strict.json`](<../../../40_Develop/coordinator/tsconfig.strict.json>)
- [`40_Develop/coordinator/tsconfig.tests.json`](<../../../40_Develop/coordinator/tsconfig.tests.json>)
- [旧参照][`40_Develop/platform-access/.gitignore`](<../../../40_Develop/platform-access/.gitignore>)
- [旧参照][`40_Develop/platform-access/build.rs`](<../../../40_Develop/platform-access/build.rs>)
- [旧参照][`40_Develop/platform-access/Cargo.lock`](<../../../40_Develop/platform-access/Cargo.lock>)
- [旧参照][`40_Develop/platform-access/Cargo.toml`](<../../../40_Develop/platform-access/Cargo.toml>)
- [旧参照][`40_Develop/platform-access/rust-toolchain.toml`](<../../../40_Develop/platform-access/rust-toolchain.toml>)
- `40_Develop/platform-access/src/bin/coordinator.rs`（削除または旧Path）
- [旧参照][`40_Develop/platform-access/src/docker-desktop/repair.rs`](<../../../40_Develop/platform-access/src/docker-desktop/repair.rs>)
- [旧参照][`40_Develop/platform-access/src/main.rs`](<../../../40_Develop/platform-access/src/main.rs>)
- `40_Develop/platform-access/src/native_bootstrap_core.rs`（削除または旧Path）
- [旧参照][`40_Develop/platform-access/src/protocol.rs`](<../../../40_Develop/platform-access/src/protocol.rs>)
- [旧参照][`40_Develop/platform-access/src/windows.rs`](<../../../40_Develop/platform-access/src/windows.rs>)
- [旧参照][`40_Develop/platform-access/tests/cli.rs`](<../../../40_Develop/platform-access/tests/cli.rs>)
- `40_Develop/platform-access/tests/native_bootstrap_core.rs`（削除または旧Path）
- [`51_Document_Audit.md`](<../../../51_Document_Audit.md>)
- [`52_Conformance_Audit.md`](<../../../52_Conformance_Audit.md>)
- [`53_Gap_Impact_Audit.md`](<../../../53_Gap_Impact_Audit.md>)
- `90_Release/Changes/CHG-000001_Human_Decision_Presentation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000002_GitHub_Anchor_Checker_Correction.md`（削除または旧Path）
- `90_Release/Changes/CHG-000004_Checker_Hierarchical_Compatibility.md`（削除または旧Path）
- `90_Release/Changes/CHG-000005_Gitlink_Submodule_Verification.md`（削除または旧Path）
- `90_Release/Changes/CHG-000007_Multi_Location_Remediation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000010_First_Pass_Convergence.md`（削除または旧Path）
- `90_Release/Changes/CHG-000012_Current_Decision_Set.md`（削除または旧Path）
- `90_Release/Changes/CHG-000013_Communication_Market_and_Adoption_Exploration.md`（削除または旧Path）
- `90_Release/Changes/CHG-000014_V018_Architecture_Candidate_Integration.md`（削除または旧Path）
- `90_Release/Changes/CHG-000015_Coordinator_Runtime_1_0.md`（削除または旧Path）
- `90_Release/Changes/CHG-000016_Internal_TypeScript_Migration.md`（削除または旧Path）
- `90_Release/Changes/CHG-000017_Tools_Coding_Standards.md`（削除または旧Path）
- `90_Release/Changes/CHG-000018_Biome_Advisory_Closure.md`（削除または旧Path）
- `90_Release/Changes/CHG-000019_Rust_Platform_Access_Core.md`（削除または旧Path）
- `90_Release/Changes/CHG-000020_Platform_Access_Release_Binding.md`（削除または旧Path）
- `90_Release/Changes/CHG-000021_Protected_Active_Pointer.md`（削除または旧Path）
- `90_Release/Changes/CHG-000022_Provider_Lifecycle_Foundation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000023_Dynamic_Fake_Provider_Lifecycle.md`（削除または旧Path）
- `90_Release/Changes/CHG-000024_Dynamic_Fake_Provider_Failure_Verification.md`（削除または旧Path）
- `90_Release/Changes/CHG-000025_Dynamic_Fake_Provider_Cancellation_Verification.md`（削除または旧Path）
- `90_Release/Changes/CHG-000026_Provider_Home_Protection_Foundation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000027_Coordinator_Test_And_Package_Inventory_Stability.md`（削除または旧Path）
- `90_Release/Changes/CHG-000028_Claude_Execution_Plan_Foundation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000029_Provider_Home_Mount_Grant_Lifecycle_Foundation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000030_Provider_Home_Mount_Grant_Runtime_Store.md`（削除または旧Path）
- `90_Release/Changes/CHG-000031_Runtime_Owned_Operation_Context_Capability.md`（削除または旧Path）
- `90_Release/Changes/CHG-000032_Current_Process_Principal_Observation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000033_Pre_Active_Provisioning_One_Shot_Contract.md`（削除または旧Path）
- `90_Release/Changes/CHG-000034_Native_Direct_Provision_Supervisor_Entrypoint.md`（削除または旧Path）
- `90_Release/Changes/CHG-000035_Native_Provision_Bootstrap_Dependency_Reduction.md`（削除または旧Path）
- `90_Release/Changes/CHG-000036_AppContainer_Provision_Worker_Candidate.md`（削除または旧Path）
- `90_Release/Changes/CHG-000037_Claude_No_Network_Version_Probe.md`（削除または旧Path）
- `90_Release/Changes/CHG-000038_Claude_Subscription_OAuth_Vertical_Slice.md`（削除または旧Path）
- `90_Release/Changes/CHG-000039_Runtime_Owned_Provider_Home_Observation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000040_Runtime_Owned_Provider_Home_Mount_Grant.md`（削除または旧Path）
- `90_Release/Changes/CHG-000041_Explainable_Model_Selection_And_Claude_Docker_Adapter.md`（削除または旧Path）
- `90_Release/Changes/CHG-000042_Provider_Neutral_Delegation_Selection_Grant.md`（削除または旧Path）
- `90_Release/Changes/CHG-000043_Docker_Process_Controller.md`（削除または旧Path）
- `90_Release/Changes/CHG-000044_Runtime_Provider_Authority_Capability.md`（削除または旧Path）
- `90_Release/Changes/CHG-000045_README_AI_Development_Team_Vision.md`（削除または旧Path）
- `90_Release/Changes/CHG-000046_Runtime_Provider_Eligibility_Observation.md`（削除または旧Path）
- `90_Release/Changes/CHG-000047_Runtime_Provider_Model_Profile_Resolution.md`（削除または旧Path）
- `90_Release/Changes/CHG-000048_Runtime_Docker_Recovery_Connection.md`（削除または旧Path）
- `90_Release/Changes/CHG-000049_Runtime_Docker_Effect_Executor.md`（削除または旧Path）
- `90_Release/Changes/CHG-000050_Local_Personal_Authority_and_Bounded_Eligibility.md`（削除または旧Path）
- `90_Release/Changes/CHG-000051_Runtime_Repository_Revision_Binding.md`（削除または旧Path）
- `90_Release/Changes/CHG-000052_Coordinator_Claude_Probe_Runtime_Facade.md`（削除または旧Path）
- `90_Release/Changes/CHG-000053_Codex_Subscription_Runtime_Adapter.md`（削除または旧Path）
- `90_Release/Changes/CHG-000054_Agent_Organization_Document_Architecture.md`（削除または旧Path）
- `90_Release/Changes/CHG-000055_CRDD_Long_Term_Evolution_Roadmap.md`（削除または旧Path）
- `90_Release/Changes/CHG-000056_Coordinator_Adoption_Interface_Correction.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_014546c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_0734703.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_0c709c2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_15fdcb2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_2d79391.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_2f0b634.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_36be2f3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_4905e90.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_4ad65cc.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_4bcc17c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_4ed69ba.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_597d0de.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_5d1d337.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_61c9404.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_63ec7fd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_6b041e1.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_710b274.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_7839da4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_8555422.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_8b979d5.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_9824b4d.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_a639d87.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_ad991c4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_b0856c9.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_c21b99a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_c326b7a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_c4af67a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_c9a7a21.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_ce526e2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_cedecc3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_d03be5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_d1e32cb.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_dfa1e5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_e4f7069.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_eb58fb0.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_f39958b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_f4b839a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Agent_Security_Review_fdab769.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Closure_Coverage_48664a2.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_014546c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_0734703.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_0c709c2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_15fdcb2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_2d79391.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_2f0b634.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_36be2f3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_4905e90.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_4ad65cc.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_4bcc17c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_4ed69ba.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_597d0de.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_5d1d337.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_61c9404.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_63ec7fd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_6b041e1.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_710b274.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_7839da4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_8555422.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_8b979d5.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_9824b4d.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_a639d87.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_ad991c4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_b0856c9.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_c21b99a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_c326b7a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_c4af67a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_c9a7a21.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_ce526e2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_cedecc3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_d03be5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_d1e32cb.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_dfa1e5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_e4f7069.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_eb58fb0.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_f39958b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_f4b839a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Current_Review_Record_fdab769.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Design_Source_Trace_Review_04b39fd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Development_Provider_Comparison_799e368.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Development_Provider_Comparison_848877c.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Development_Provider_Comparison_c95eb91.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Development_Routes_56af5a1.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Development_Routes_c6dbabd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Docker_Absence_Capability_5f9aff0.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Docker_Cleanup_Recovery_ef46cac.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Docker_Isolation_Probe_06f1314.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_014546c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_0734703.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_0c709c2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_15fdcb2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_2d79391.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_2f0b634.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_36be2f3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_4905e90.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_4ad65cc.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_4bcc17c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_4ed69ba.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_597d0de.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_5d1d337.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_61c9404.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_63ec7fd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_6b041e1.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_710b274.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_7839da4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_8555422.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_8b979d5.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_9824b4d.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_a639d87.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_ad991c4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_b0856c9.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_c21b99a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_c326b7a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_c4af67a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_c9a7a21.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_ce526e2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_cedecc3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_d03be5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_d1e32cb.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_dfa1e5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_e4f7069.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_eb58fb0.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_f39958b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_f4b839a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Document_Audit_fdab769.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_014546c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_0734703.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_0c709c2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_15fdcb2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_2d79391.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_2f0b634.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_36be2f3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_4905e90.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_4ad65cc.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_4bcc17c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_4ed69ba.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_597d0de.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_5d1d337.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_61c9404.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_63ec7fd.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_6b041e1.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_710b274.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_7839da4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_8555422.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_8b979d5.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_9824b4d.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_a639d87.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_ad991c4.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_b0856c9.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_c21b99a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_c326b7a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_c4af67a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_c9a7a21.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_ce526e2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_cedecc3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_d03be5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_d1e32cb.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_dfa1e5b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_e4f7069.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_eb58fb0.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_f39958b.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_f4b839a.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Gap_Conformance_Audit_fdab769.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Readme_Dogfooding_00db0fc.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Readme_Dogfooding_00db0fc.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Recovery_Authority_8149267.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Recovery_Lifecycle_efce510.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Remediation_45ea2ac.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Remediation_45ea2ac.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_E2E_0c3e6d2.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_E2E_45ea2ac.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_E2E_45ea2ac.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_E2E_89545e3.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_E2E_a619545.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Manifest_0c3e6d2.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Manifest_a619545.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Recovery_Matrix_0c3e6d2.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Recovery_Matrix_a619545.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Route_Matrix_0c3e6d2.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Route_Matrix_a619545.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Route_Selection_0c3e6d2.txt`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000015_Signed_Route_Selection_a619545.txt`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Decision_Application_588f04f.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Dogfooding_8d3d62c.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Dogfooding_8d3d62c.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Engineering_Application_588f04f.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Focused_Dogfooding_588f04f.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Focused_Dogfooding_588f04f.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Readability_Application_588f04f.md`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Utility_45ea2ac.json`（削除または旧Path）
- `90_Release/Changes/Evidence/CHG-000055_Utility_45ea2ac.md`（削除または旧Path）
- `90_Release/Changes/README.md`（削除または旧Path）
- `90_Release/coordinator/x86_64-pc-windows-msvc/coordinator.exe`（削除または旧Path）
- `90_Release/platform-access/x86_64-pc-windows-msvc/crdd-platform-access.exe`（削除または旧Path）
- `99_Roadmap/01_Product_Roadmap.md`（削除または旧Path）
- `99_Roadmap/08_CRDD_v0_18_Implementation_Follow_Up_Registry.md`（削除または旧Path）
- [`99_Roadmap/Changes/CHG-000015/change.md`](<../../../99_Roadmap/Changes/CHG-000015/change.md>)
- [`AGENTS.md`](<../../../AGENTS.md>)
- [`biome.json`](<../../../biome.json>)
- [`CHANGELOG.md`](<../../../CHANGELOG.md>)
- [`CONTRIBUTING.md`](<../../../CONTRIBUTING.md>)
- [`README.md`](<../../../README.md>)
- `template/.crdd-external-send-policy.example.json`（削除または旧Path）
- `template/.crdd/external-send-policy.example.json`（削除または旧Path）
- [`template/01_Discovery/01_Product_Discovery.md`](<../../../template/01_Discovery/01_Product_Discovery.md>)
- [`template/02_UX/01_User_Experience.md`](<../../../template/02_UX/01_User_Experience.md>)
- [`template/03_IA/01_Information_Architecture.md`](<../../../template/03_IA/01_Information_Architecture.md>)
- [`template/04_UI/01_User_Interface.md`](<../../../template/04_UI/01_User_Interface.md>)
- [`template/05_SPEC/01_Behavior_Specification.md`](<../../../template/05_SPEC/01_Behavior_Specification.md>)
- [`template/06_Architecture/01_Architecture.md`](<../../../template/06_Architecture/01_Architecture.md>)
- [`template/07_Quality/01_Quality_Center.md`](<../../../template/07_Quality/01_Quality_Center.md>)
- [`template/07_Quality/02_Quality_Strategy.md`](<../../../template/07_Quality/02_Quality_Strategy.md>)
- [`template/07_Quality/03_Verification_Design.md`](<../../../template/07_Quality/03_Verification_Design.md>)
- `template/07_Quality/Verification_Design.md`（削除または旧Path）
- `template/07_Quality/Verification_Results/Verification_Result_Template.md`（削除または旧Path）
- `template/90_Release/Changes/CHG-XXXXXX_Template.md`（削除または旧Path）
- [`template/AGENTS.md`](<../../../template/AGENTS.md>)
- `template/tools/coordinator/coordinator-package-manifest.json`（削除または旧Path）
- `template/tools/coordinator/windows-x64/coordinator.exe`（削除または旧Path）
- [旧参照][`template/tools/coordinator/windows-x64/crdd-platform-access.exe`](<../../../template/tools/coordinator/windows-x64/crdd-platform-access.exe>)
- `template/tools/crdd_check.ts`（削除または旧Path）
- [`template/tools/crdd-check.ts`](<../../../template/tools/crdd-check.ts>)
- `tools/checker/crdd-check.contract.test.ts`（削除または旧Path）
- `tools/checker/crdd-check.ts`（削除または旧Path）
- `tools/checker/fault-injector.ts`（削除または旧Path）
- `tools/checker/package.json`（削除または旧Path）
- `tools/checker/tools-naming.contract.test.ts`（削除または旧Path）
- `tools/checker/tsconfig.json`（削除または旧Path）
- `tools/coding-standards.md`（削除または旧Path）
- `tools/coordinator/.gitignore`（削除または旧Path）
- `tools/coordinator/architecture/README.md`（削除または旧Path）
- `tools/coordinator/bin/coordinator.mjs`（削除または旧Path）
- `tools/coordinator/bin/coordinator.ts`（削除または旧Path）
- `tools/coordinator/package-lock.json`（削除または旧Path）
- `tools/coordinator/package.json`（削除または旧Path）
- `tools/coordinator/policies/windows-docker-desktop-4.41.2.policy`（削除または旧Path）
- `tools/coordinator/README.md`（削除または旧Path）
- `tools/coordinator/runtime/codex-executor-result-schema.json`（削除または旧Path）
- `tools/coordinator/runtime/codex-provider.Dockerfile`（削除または旧Path）
- `tools/coordinator/runtime/codex-reviewer-result-schema.json`（削除または旧Path）
- `tools/coordinator/runtime/coordinator-runtime-traceability.json`（削除または旧Path）
- `tools/coordinator/runtime/general-task-verification.txt`（削除または旧Path）
- `tools/coordinator/scripts/check-runtime-traceability.ts`（削除または旧Path）
- `tools/coordinator/scripts/generate-release-key.ts`（削除または旧Path）
- `tools/coordinator/scripts/measure-development-providers.ts`（削除または旧Path）
- `tools/coordinator/scripts/revoke-external-send-consent.ts`（削除または旧Path）
- `tools/coordinator/scripts/sign-release-manifest.ts`（削除または旧Path）
- `tools/coordinator/scripts/verify-signed-general-task.ts`（削除または旧Path）
- `tools/coordinator/scripts/verify-signed-recovery-matrix.ts`（削除または旧Path）
- `tools/coordinator/scripts/verify-signed-route-matrix.ts`（削除または旧Path）
- `tools/coordinator/src/core/cli-options.mjs`（削除または旧Path）
- `tools/coordinator/src/core/cli-options.ts`（削除または旧Path）
- `tools/coordinator/src/core/command-report.ts`（削除または旧Path）
- `tools/coordinator/src/core/development-execution-timing.ts`（削除または旧Path）
- `tools/coordinator/src/core/docker-desktop-repair-doctor-dispatch.ts`（削除または旧Path）
- `tools/coordinator/src/core/docker-recovery-command-report.ts`（削除または旧Path）
- `tools/coordinator/src/core/doctor.mjs`（削除または旧Path）
- `tools/coordinator/src/core/doctor.ts`（削除または旧Path）
- `tools/coordinator/src/core/interactive-console-reader.ts`（削除または旧Path）
- `tools/coordinator/src/core/interactive-console.ts`（削除または旧Path）
- `tools/coordinator/src/core/node-runtime-version.ts`（削除または旧Path）
- `tools/coordinator/src/core/runtime-process-safety-state.ts`（削除または旧Path）
- `tools/coordinator/src/core/runtime-traceability.ts`（削除または旧Path）
- `tools/coordinator/src/core/windows-child-environment.ts`（削除または旧Path）
- `tools/coordinator/src/security/authority-file-bundle.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-grant-verifier.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-grant-verifier.ts`（削除または旧Path）
- `tools/coordinator/src/security/authority-prelaunch-verifier.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-root-locator.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-root-locator.ts`（削除または旧Path）
- `tools/coordinator/src/security/authority-root-path-lexical.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-root-profile.mjs`（削除または旧Path）
- `tools/coordinator/src/security/authority-root-profile.ts`（削除または旧Path）
- `tools/coordinator/src/security/authority-trust-loader.mjs`（削除または旧Path）
- `tools/coordinator/src/security/candidate-bundle-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/candidate-store-kernel-lock.ts`（削除または旧Path）
- `tools/coordinator/src/security/candidate-store-lock-worker.ts`（削除または旧Path）
- `tools/coordinator/src/security/candidate-store-windows-adapter.ts`（削除または旧Path）
- `tools/coordinator/src/security/claude-docker-runtime-adapter.ts`（削除または旧Path）
- `tools/coordinator/src/security/claude-execution-plan.ts`（削除または旧Path）
- `tools/coordinator/src/security/codex-docker-runtime-adapter.ts`（削除または旧Path）
- `tools/coordinator/src/security/codex-execution-plan.ts`（削除または旧Path）
- `tools/coordinator/src/security/coordinator-operation-creation-internal.ts`（削除または旧Path）
- `tools/coordinator/src/security/coordinator-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/coordinator-task-request.ts`（削除または旧Path）
- `tools/coordinator/src/security/coordinator-task-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/delegation-route-selection.ts`（削除または旧Path）
- `tools/coordinator/src/security/delegation-selection-grant-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/development-measurement-constraints.ts`（削除または旧Path）
- `tools/coordinator/src/security/development-measurement-session.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-desktop-repair-native-process.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-desktop-repair-policy.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-desktop-repair-record-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-desktop-runtime-repair.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-effect-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-host-transition-state.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-isolation.mjs`（削除または旧Path）
- `tools/coordinator/src/security/docker-isolation.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-process-controller.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-identity.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-journal.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-lock-controller.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-public-projection.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-runtime-internal.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-recovery-state-machine.ts`（削除または旧Path）
- `tools/coordinator/src/security/docker-runtime-state-binding.ts`（削除または旧Path）
- `tools/coordinator/src/security/egress-proxy-policy.mjs`（削除または旧Path）
- `tools/coordinator/src/security/egress-proxy-policy.ts`（削除または旧Path）
- `tools/coordinator/src/security/enrollment-certificate-renewal.mjs`（削除または旧Path）
- `tools/coordinator/src/security/enrollment-certificate-renewal.ts`（削除または旧Path）
- `tools/coordinator/src/security/execution-environment.mjs`（削除または旧Path）
- `tools/coordinator/src/security/execution-environment.ts`（削除または旧Path）
- `tools/coordinator/src/security/external-send-consent-record.ts`（削除または旧Path）
- `tools/coordinator/src/security/external-send-consent-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/external-send-grant-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/external-send-policy-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/git-local-exclude.mjs`（削除または旧Path）
- `tools/coordinator/src/security/git-local-exclude.ts`（削除または旧Path）
- `tools/coordinator/src/security/git-object-reader.ts`（削除または旧Path）
- `tools/coordinator/src/security/host-operation-lock-supervisor.ts`（削除または旧Path）
- `tools/coordinator/src/security/host-recovery-record.mjs`（削除または旧Path）
- `tools/coordinator/src/security/host-recovery-record.ts`（削除または旧Path）
- `tools/coordinator/src/security/initial-enrollment-pure-core.mjs`（削除または旧Path）
- `tools/coordinator/src/security/initial-enrollment-pure-core.ts`（削除または旧Path）
- `tools/coordinator/src/security/initial-enrollment-runtime-state.mjs`（削除または旧Path）
- `tools/coordinator/src/security/initial-enrollment-runtime-state.ts`（削除または旧Path）
- `tools/coordinator/src/security/local-personal-authority-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/offline-enrollment-bundle-pure-core.mjs`（削除または旧Path）
- `tools/coordinator/src/security/offline-enrollment-bundle-pure-core.ts`（削除または旧Path）
- `tools/coordinator/src/security/plain-data-snapshot.mjs`（削除または旧Path）
- `tools/coordinator/src/security/plain-data-snapshot.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-key-storage-policy.mjs`（削除または旧Path）
- `tools/coordinator/src/security/platform-key-storage-policy.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-active-pointer.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-active-release-reader.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-active-release-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-active-release.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-dual-gate.mjs`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-effect.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-install-layout.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-manifest-loader.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-package-filesystem.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-package-gate.mjs`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-package-gate.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-policy-identity.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-release-floor-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-release-floor.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-release-identity.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-release-trust.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-state-transaction.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-trust-core.mjs`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-trust-core.ts`（削除または旧Path）
- `tools/coordinator/src/security/platform-provisioner-windows-dacl.ts`（削除または旧Path）
- `tools/coordinator/src/security/posix-root-mode-precheck-internal.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provider-authority-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-eligibility-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-home-mount-grant-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-home-mount-grant.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-home-observation.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-home-windows-adapter.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-isolation-profile.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provider-model-profile-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-task-packet-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/provider-task-structured-result.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-ca-pure-core.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-ca-pure-core.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-record-enrollment-binding.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-record-enrollment-binding.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-record-pure-core.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-record-pure-core.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-record-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-signature-primitives.mjs`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-signature-primitives.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-trust-artifact-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-trust-floor-store.ts`（削除または旧Path）
- `tools/coordinator/src/security/provisioning-trust-floor.ts`（削除または旧Path）
- `tools/coordinator/src/security/release-identity-grammar.ts`（削除または旧Path）
- `tools/coordinator/src/security/repository-git-layout-internal.mjs`（削除または旧Path）
- `tools/coordinator/src/security/repository-git-layout-internal.ts`（削除または旧Path）
- `tools/coordinator/src/security/repository-git-layout.mjs`（削除または旧Path）
- `tools/coordinator/src/security/repository-git-layout.ts`（削除または旧Path）
- `tools/coordinator/src/security/repository-operation-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/repository-root-resolution.ts`（削除または旧Path）
- `tools/coordinator/src/security/repository-workspace-runtime.ts`（削除または旧Path）
- `tools/coordinator/src/security/root-observation.ts`（削除または旧Path）
- `tools/coordinator/src/security/root-protection-policy.mjs`（削除または旧Path）
- `tools/coordinator/src/security/root-protection-policy.ts`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-identity.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-locator-binding-contract.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-locator-binding.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-locator-binding.ts`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-record.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-record.ts`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-transition.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-activation-transition.ts`（削除または旧Path）
- `tools/coordinator/src/security/runtime-root-path-identity.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-root-path-identity.ts`（削除または旧Path）
- `tools/coordinator/src/security/runtime-root-profile.mjs`（削除または旧Path）
- `tools/coordinator/src/security/runtime-root-profile.ts`（削除または旧Path）
- `tools/coordinator/src/security/secret-material-policy.ts`（削除または旧Path）
- `tools/coordinator/src/security/windows-common-application-data.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-file-bundle.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-file-bundle.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-file-bundle.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-grant-verifier.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-grant-verifier.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-grant-verifier.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-prelaunch-verifier.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-prelaunch-verifier.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-prelaunch-verifier.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-root-locator.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-root-locator.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-root-locator.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-root-profile.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-root-profile.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-root-profile.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-trust-loader.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/authority-trust-loader.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/authority-trust-loader.test.ts`（削除または旧Path）
- `tools/coordinator/tests/candidate-bundle-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/candidate-store-kernel-lock.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/candidate-store-windows-adapter.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/claude-docker-runtime-adapter.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/claude-execution-plan.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/cli-options.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/cli-options.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/cli-options.test.ts`（削除または旧Path）
- `tools/coordinator/tests/codex-docker-runtime-adapter.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/codex-execution-plan.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/command-report.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/coordinator-claude-delegation.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/coordinator-docker-recovery-cli.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/coordinator-operation-creation-internal.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/coordinator-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/coordinator-task-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/delegation-route-selection.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/delegation-selection-grant-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/development-execution-timing.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/development-measurement-constraints.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/development-measurement-session.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/development-native-observation.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/development-provider-measurement.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-desktop-repair-policy.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-desktop-repair-record-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-desktop-runtime-repair.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-effect-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-host-transition-state.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-process-controller.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-recovery-journal.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-recovery-lock-controller.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-recovery-public-projection.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-recovery-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-recovery-state-machine.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/docker-runtime-state-binding.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/doctor.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/doctor.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/doctor.test.ts`（削除または旧Path）
- `tools/coordinator/tests/dynamic-fake-provider-coverage.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/egress-proxy-policy.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/egress-proxy-policy.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/egress-proxy-policy.test.ts`（削除または旧Path）
- `tools/coordinator/tests/enrollment-certificate-renewal.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/enrollment-certificate-renewal.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/enrollment-certificate-renewal.test.ts`（削除または旧Path）
- `tools/coordinator/tests/external-send-consent-docker-recovery.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/external-send-consent-revocation.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/external-send-consent-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/external-send-grant-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/external-send-policy-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/candidate-store-lock-owner.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/docker-auth-probe-inspect-none.json`（削除または旧Path）
- `tools/coordinator/tests/fixtures/docker-recovery-lock-owner.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/interactive-console-lock-liveness.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/interactive-console-owned-reader-process.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/interactive-console-parent.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/recovery-cleanup-probe.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/runtime-process-poison-boundary.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/signed-general-poison-probe.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/signed-route-poison-probe.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/windows-native-helper-environment-unavailable.ts`（削除または旧Path）
- `tools/coordinator/tests/fixtures/windows-native-helper-profile-fault.ts`（削除または旧Path）
- `tools/coordinator/tests/generate-release-key.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/git-local-exclude.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/git-local-exclude.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/git-local-exclude.test.ts`（削除または旧Path）
- `tools/coordinator/tests/git-object-reader.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/git-object-reader.integration.test.ts`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-pure-core.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-pure-core.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-pure-core.test.ts`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-runtime-state.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-runtime-state.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/initial-enrollment-runtime-state.test.ts`（削除または旧Path）
- `tools/coordinator/tests/interaction-boundary-regression.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/local-personal-authority-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/node-runtime-version.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/offline-enrollment-bundle-pure-core.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/offline-enrollment-bundle-pure-core.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/offline-enrollment-bundle-pure-core.test.ts`（削除または旧Path）
- `tools/coordinator/tests/plain-data-snapshot.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/plain-data-snapshot.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/plain-data-snapshot.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-key-storage-policy.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-key-storage-policy.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/platform-key-storage-policy.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-active-release-reader.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-active-release-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-active-release.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-dual-gate.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-effect.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-install-layout.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-manifest-loader.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-package-filesystem.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-package-gate.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-package-gate.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-package-gate.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-policy-identity.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-release-floor-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-release-floor.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-release-identity.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-release-trust.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-state-transaction.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-trust-core.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-trust-core.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-trust-core.test.ts`（削除または旧Path）
- `tools/coordinator/tests/platform-provisioner-windows-dacl.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/posix-root-mode-precheck-internal.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provider-authority-coverage.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-eligibility-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-home-mount-grant-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-home-mount-grant.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-home-observation.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-home.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-isolation-profile.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-isolation-profile.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provider-isolation-profile.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-model-profile-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-task-packet-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provider-task-structured-result.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-ca-pure-core.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-ca-pure-core.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provisioning-ca-pure-core.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-enrollment-binding.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-enrollment-binding.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-enrollment-binding.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-pure-core.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-pure-core.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-pure-core.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-record-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-signature-primitives.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-signature-primitives.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/provisioning-signature-primitives.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-trust-artifact-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-trust-floor-store.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/provisioning-trust-floor.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/release-identity-grammar.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/repository-git-layout.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/repository-git-layout.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/repository-git-layout.test.ts`（削除または旧Path）
- `tools/coordinator/tests/repository-operation-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/repository-root-resolution.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/repository-workspace-runtime.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/root-observation.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/root-protection-policy.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/root-protection-policy.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/root-protection-policy.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-locator-binding.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-locator-binding.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-locator-binding.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-record.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-record.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-record.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-transition.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-transition.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/runtime-activation-transition.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-process-safety-state.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-path-identity.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-path-identity.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-path-identity.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-profile.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-profile.test.mjs`（削除または旧Path）
- `tools/coordinator/tests/runtime-root-profile.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-trace-case.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-trace-case.ts`（削除または旧Path）
- `tools/coordinator/tests/runtime-traceability.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/secret-material-policy.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/sign-release-manifest.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/signed-general-task-verification.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/signed-recovery-matrix-verification.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/signed-route-matrix-verification.contract.test.ts`（削除または旧Path）
- `tools/coordinator/tests/test-support.ts`（削除または旧Path）
- `tools/coordinator/THREAT_MODEL.md`（削除または旧Path）
- `tools/coordinator/threat-model.md`（削除または旧Path）
- `tools/coordinator/tsconfig.strict.json`（削除または旧Path）
- `tools/coordinator/tsconfig.tests.json`（削除または旧Path）
- `tools/coordinator/tsconfig.typecheck.json`（削除または旧Path）
- `tools/crdd_check_fault_injector.ts`（削除または旧Path）
- `tools/crdd_check.test.ts`（削除または旧Path）
- `tools/crdd_check.ts`（削除または旧Path）
- `tools/platform-access/Cargo.toml`（削除または旧Path）
- `tools/platform-access/src/docker_repair.rs`（削除または旧Path）
- `tools/platform-access/src/main.rs`（削除または旧Path）
- `tools/platform-access/src/protocol.rs`（削除または旧Path）
- `tools/platform-access/src/windows.rs`（削除または旧Path）
- `tools/platform-access/tests/cli.rs`（削除または旧Path）
- `tools/tsconfig.checker.json`（削除または旧Path）

</details>

## 3. 所有境界

| 主体 | 所有する責務 | 所有しない責務 |
|---|---|---|
| Human | 目的、価値、重要判断、初期処理境界の外部送信承認、受入、統合、Release、責任 | Runtime内部の候補生成と承認済み境界内のTask単位確認 |
| Coordinator Runtime | Operation状態、Identity、Authority、Provider選定、起動、検証、停止、cleanup、Recovery | 人間の決定権限、Risk Acceptance |
| Front Agent | 依頼理解、候補計画、Humanとの対話 | 子Providerへの直接Authority、完了確定 |
| Executor | 固定Packet内の実装・検証候補 | Scope拡張、自己承認、Promotion |
| Independent Reviewer | 固定Candidateと基準からの独立評価 | Executor要約の追認、Human Authority |
| Repository Adapter | Git Identity、隔離workspace、diff、許可Path Guard | commit、push、merge、rebase、tag、Release |
| Execution Environment | Credential、Egress、Filesystem、Processの強制境界 | CRDD判断、成果物の意味 |

Role、Provider、Modelまたは利用可能性からAuthorityを推定しない。

## 4. Authority／Effect契約

```text
Representable ≠ Trusted ≠ Enabled ≠ Eligible
Eligible ≠ Authorized ≠ Executed ≠ Promoted
Role ≠ Authority
Release signing key ≠ Runtime capability
Parent authority >= delegated child authority
判定不能 → Effect 0
```

| 能力／許可 | 発行者と結合 | 単独で許可しないもの |
|---|---|---|
| Selection Grant | CoordinatorがTask、Provider、Model、理由、上限へ結合 | Provider起動、外部送信 |
| Provider Authority Capability | 認証済みLocal User、Policy、Provider、目的、期限へ結合 | Filesystem mount、Candidate promotion |
| Provider Home Mount Grant | 選択User、専用Home、Operation、実体Identityへ結合し一回消費 | 別Provider／別Operation利用 |
| Repository／Revision Capability | Logical Repository、Instance、base Commit／Tree、許可Pathへ結合 | 現在Revisionが変わった後のEffect |
| External Send Grant | 表示した送信先、分類、目的、payload scopeへ対話承認で結合 | 別送信先、別目的、再利用 |
| Candidate Capability | base、patch、content manifest、allowed pathsへ結合 | commit、push、merge、Release |

子Agentへ親以上のAuthorityを与えず、Grantはprocess-local、opaque、短命、一回限りを基本とする。Identity、Authority、Revision、Provider、Context Boundaryまたはcleanupを安全に判定できない場合は停止する。

## 5. Trust／Execution Boundary

| 境界 | 現在の契約 |
|---|---|
| CRDD Release | Ed25519署名済みRelease Manifest、Commit／Tree、package content root、sequence、固定Trust Anchorを検証 |
| Coordinator Artifact | Signed Manifest内のexact artifact、hash、distribution rootへ結合 |
| OS／User | 正常なOSと認証済みselected local userをTCBとし、環境変数ではなくOS由来観測へ結合 |
| Windows Provisioning | AppContainer Worker、Job／mitigation、必要な最小OS Effect、exact復元と残存0を一回実行契約で検証 |
| Provider Identity | PATHだけで探索せず、公式配布、固定実体、version、hash／signature、起動前後Identityを確認 |
| Provider Home | Codex／Claudeをselected userの専用Homeへ分離し、Operation一時領域と永続認証Homeを分離 |
| Docker | 固定image digest、read-only root、非root、capability全削除、no-new-privileges、限定mount、限定Egress |
| Repository | Logical identity、instance identity、object format、base Commit／Tree、current revisionをEffect直前に再確認 |
| Information／Secret | Task本文とRepository file bytesを分離し、明示Read Projectionだけを再構成する。認識済みSecret形式または秘密用PathはProvider可視workspace作成前に拒否し、完全検出は主張しない |
| Process | shellを介さず、最小環境、timeout、cancel、process tree終了、Job／container不存在、cleanupを確認 |
| Network | Local executionとExternal Sendを分け、承認Provider endpoint以外へ送らない。観測不能時は起動しない |

親Environment全体を継承しない。必要なOS contextはKnown Folder等から取得・検証し、Provider固有の最小Environment Blockへ投影する。Credential、proxy、任意PATH、Git helper、SSH agentおよび他Provider sessionを暗黙継承しない。

## 6. Provider別契約

| 項目 | Codex | Claude Code |
|---|---|---|
| 基本Offering | ChatGPT Subscription OAuth | Claude Subscription／Max OAuth |
| Credential所有 | 公式Codex CLIと専用Home | 公式Claude Code CLIと専用Home |
| API key fallback | 原則禁止・自動有効化なし | 原則禁止・自動有効化なし |
| 追加購入／従量課金 | Runtimeは実行しない | Runtimeは実行しない |
| 同意 | 初回に全Policy Provider境界を一括表示し単一Active同意へ固定 | 同じPolicy境界内ではTaskごとの確認を繰り返さず、変更・失効・取消時だけ再承認 |
| Terms／retention等 | Runtimeが内容を保証せず、対話時のProvider条件へ戻す | Runtimeが内容を保証せず、対話時のProvider条件へ戻す |
| 無効化 | eligibilityをfalseにし、代替を推測しない | eligibilityをfalseにし、代替を推測しない |

一方のlogin、Terms確認、quota、External Send Grantまたは成功を他方へ流用しない。Runtime 1.0は両Providerを含む一体Releaseであっても、Operationは必要なProviderだけを明示選定し、未認証・利用不能Providerを起動しない。

正式署名4経路のForward実測では、Claude Executor完了後のCodex Reviewer認証Probeが`provider_subscription_auth_not_confirmed`へ誤停止した。専用Homeの同じ固定imageをnetwork none、read-only、non-rootで再実測すると、公式CLIは認証済みを示したが、`docker start --attach`は既知のread-only PATH alias警告と`Logged in using ChatGPT`をともにstderrへ搬送していた。Controllerがstdoutだけを判定していた搬送契約漏れを是正し、stdout／stderrのexact四形だけを許可した。未知行、重複成功、余分行、NULまたは孤立CRは引き続きProvider Effect前に拒否する。この修正は認証条件、Subscription-only、Provider Home保護、EgressまたはAPI fallback禁止を緩和しない。

## 7. Model／effort選定

Coordinatorは利用可能な候補から、Taskの具体性、曖昧さ、影響、独立性、検証要求および費用を根拠にProvider、Model、effortを選び、動作コンテキストへ選定値と理由を残す。

- 具体Taskへ落ち、実装方針と受入条件が固定済みなら低いeffortを基本とする。
- Architecture、Security、方針整合、難しいレビューまたは不確実性の収束だけ上位Model／高effortを候補とする。
- 思考作業であることだけを理由に高価なModelを選ばない。
- Codexは原則Sol系、Claude Codeは原則Opus系の通常速度を候補とし、利用可能な公式Profileへ解決する。高速modeを既定にしない。
- 品質成立条件を満たすEligible Set内でCostを抑え、Cost削減のためにAuthority、独立ReviewまたはVerificationを弱めない。

## 8. Lifecycle／Recovery

| 結果 | 必須処置 | 成功扱いの条件 |
|---|---|---|
| Success | Result schema、Candidate identity、allowed paths、review、cleanupを確認 | Provider成功とcleanup成功が両方成立 |
| Provider failure | 生出力を永続化せず正規化理由を返し、子Process／containerを終了 | Effect残存0を確認 |
| Timeout | 新Effectを停止し、process treeを上限内で終了 | Job／container／mount／temp不存在を確認 |
| Cancel | 取消受付と完了を分け、遅延／重複通知を吸収 | completion後の利用側と資源回収を確認 |
| Crash／parent loss | durable recovery recordから所有資源だけを再確認 | 推測削除せず、全所有Identityが一致 |
| Cleanup unknown | 自動成功にしない | `manualRecoveryRequired`として停止 |

同名、prefix、Path文字列またはcaller claimだけで資源を削除しない。Process、container、mount、Registry／certificate等のHost Effect、Candidate Storeおよび一時領域は、Operation ID、private ownership token、実体Identity、pre-stateおよび現在状態を照合する。期待状態と観測状態が異なる場合は上書き復元せず、人間へ返す。

正式Runnerの対話承認待ちを実際に取消した際、固定console readerへの取消IPCと子Processの`close`が競合し、遅延`EPIPE`がlistener回収後に親Processへ未処理再送出される欠陥を確認した。取消IPCは完了callbackを必須にして遅延channel errorをその場で回収し、成功／取消／timeoutの判定は従来どおり子Processとstdoutの両`close`およびforce-stop fallbackだけに結合した。同じ遅延順序を契約試験へ追加し、Provider、Authority、Task入力またはcleanup成功条件は緩和していない。

正式署名4経路の実測では、署名Package確認後に行っていた可用性確認だけのWindows console open／closeが、同一Processで後続するRuntime State観測時にnative access violationを発生させることを、Package、console、Capability consume、Consent resolveの順を一段ずつ接続した固定Probeで特定した。初回同意の本処理はdevice検査、表示、入力、取消およびcleanupをすでに一つのRuntime所有lifecycleで行うため、独立したavailability-only preflightを正式Runnerから除去した。有効な同意の再利用時はconsoleを要求せず、初回同意時の本処理が不成立なら従来どおりGrant 0でFail Closedにする。これは対話確認を省略する変更ではなく、同じOS deviceへの重複Effectを除去して単一のAuthority境界へ戻す是正である。

その後の正式署名4経路では、初回同意のchallenge表示直後かつ人間入力前にWindows fast-failが再現した。入力、Node 24.12／24.19、短文／12KB ASCII／11KB日本語、Package再検証、Docker Recovery、Candidate Store、同期lock解放直後および別lock保持を自動Probeで分離し、Host Operation directory生成だけは正常、世代lock Workerを有効化した同一Node ProcessからConsole reader childへ進む場合だけ失敗することを特定した。固定1秒、event-loop yield、listen後のWorker round-tripおよび`Atomics.wait`を除いた完全非同期Workerでもそれぞれ反復9、2、6回目までにnative crashが再発したため、時間またはJS-level readinessをnative quiescenceの根拠にする案を棄却した。ProductionはHost Operation named-pipe lockを固定の独立Supervisor Processへ分離し、`acquired`、`confirm-ready`／`ready`、`release`／`release-ready`／`confirm-release`／`released`およびexit 0を確認する。Operation generation、lock identityおよびRecovery recordを再確認してからRepository binding、同意または子Processへ進むrevision 16候補は、同じ物理Consoleの反復1000回でnative crash、孤児、stale lockおよびcleanup残存を0とし、process分離の有効性を確認した。一方、独立監査は取得・readiness・releaseの異常を競合へ畳み込む経路、Operation作成途中のexact Recovery ID欠落、ready後の耐久marker再検証不足、新しい非同期待機中の取消Gate不足、および専用子Process環境・protocol試験不足を検出した。Task Runtime contract revision 18では、`acquired`、確認済み`unavailable`、protocol異常後の終了確認済み、および`cleanup_unknown`を分離する。全異常通知は単一Promiseの冪等finalizerへ収束し、`cleanup_unknown`を後着通知で降格しない。ready後のunexpected lossは保留同意と実行中Provider Processを取消し、結果確定まで新Task、PackageおよびExternal Sendを可逆drainで停止する。新規業務Effect用Capabilityだけを失効し、既に開始済み資源のcleanup-only Authorityを保持する。Host、Docker、CandidateおよびCandidate Storeの生Recovery状態を最後まで合成し、全cleanup確認後だけdrainを解除する。いずれか不明なら全actionable IDを保持して不可逆poisonへ昇格し、確認済み失敗だけなら既存poisonを消さず次Taskを許可する。marker、generationまたはRoot identity不一致ではRootとmarkerを推測削除しない。identity検証済みRoot削除後のrelease不明ではRoot不存在、marker、Supervisor参照およびretired generationを保持する。protocol異常後にterminate、exit、Root、markerおよび参照のcleanupを確認できた場合は成功を拒否するがHost Recovery IDを返さない。ready後はmarkerのfile identity、Hash、state、Rootおよびchild identityをfresh再確認し、Operation作成待機中の取消を最初の後続Effect前に再確認する。Supervisorはexact argv、IPCおよび閉じたprotocol state machineと専用neutral Environment Profileを要求し、closing中を含むduplicate、unknownまたは順序外commandを非0 exitへ単調化する。取得・readiness中の失敗とEffect後のrelease不明を分け、前者ではRepository binding、Policy、Slate、Candidate Store、Console、Grant、workspace、ProviderおよびNetwork Effectを0に保つ。固定Runtime Commit `78fae01f6e1c60bf8b970dabb304054db5bcb606`、Tree `0ad5f34d5ad106d04d7d8d0bab919db051138ba2`は、変更後の物理Console反復1000回で成功1000、native非0終了0、孤児、stale lockおよびcleanup残存0を確認した。正式公開入口の初回同意、reuse、取消および4経路署名E2E Evidenceはこの固定版では未取得であり、Runtime完成またはRelease根拠へ昇格しない。

その後の独立監査は、`confirm-release`受理後かつ成功送信前のclosing窓で後着protocol違反がexit 0へ戻り得ること、Host世代失効後にDocker cleanup intentが通常management検証で停止すること、およびHost cleanup確認後のDocker receipt失敗が既に無効なHost Recovery IDを再投影することを検出した。固定Runtime Commit `a613e4584c4c5c6c6d13e2565cb1ba866029c182`、Tree `0ab88924c8b09bf2436b7cb439678509fa8122eb`では、終了直前の共通finalizerが違反後に成功へ戻らないことを実entrypoint試験で固定した。Docker finalization recordごとにlive世代で発行し、確認済みHost失敗に限ってretired世代を受理する非公開・単回のcleanup-only Capabilityを導入し、通常management Authorityは緩和していない。Host rootとmarkerのcleanup確認時にHost成分だけを完了化し、後続receipt、finalize、CandidateまたはStore処置が失敗しても無効なHost IDを再投影しない。同固定版は型、lint、format、全904試験および全体Checkerのerror 0／warning 0を満たし、物理Console反復1000回で成功1000、native非0終了0、孤児、stale lockおよびcleanup残存0を再確認した。正式公開入口の初回同意、reuse、取消および4経路署名E2E Evidenceはこの固定版では未取得であり、Runtime完成またはRelease根拠へ昇格しない。

続く独立監査は、単数`dockerRecoveryId`の存在だけでOperation Rootを保持して一件の確定可能なDocker handoffをcleanupしないcardinality依存と、Docker Recovery IDからProcess再起動を案内するため実際の不可逆poisonと表示が一致しない契約Gapを検出した。固定Runtime Commit `84e6de103bf3e2134f836f945d1293dd038d848a`、Tree `975c5bbba4fb5aeab158c3a02ee473aae8f79eb3`のTask Runtime contract revision 19は、0件、1件または複数件という件数ではなく、Runtime所有のpending handoff、単回Capability、finalization recordおよび生Recovery IDの完全一致からcleanup可否を決める。active、abandoned、重複、混在または不一致はRootを保持してFail Closedにし、Candidate／Candidate Storeの手動回復はDocker cleanup可否から独立させた。`processRestartRequired`は不可逆なProcess poisonだけからRuntimeが導出し、Recovery ID、`manualRecoveryRequired`、reasonまたは一時drainから推定しない。retired generationのloss処置は共通の純粋状態遷移へ固定し、本番の通常cleanup配線と独立したfresh Processからのexact Recoveryを実Process試験で確認した。この根拠はretired generationの実faultをproduction入口から注入したE2Eとは主張しない。同固定版は型、lint、format、全912試験および全体Checkerのerror 0／warning 0を満たし、物理Console反復1000回で成功1000、native非0終了0を再確認した。正式公開入口の初回同意、reuse、取消および4経路署名E2E Evidenceはこの固定版でも未取得であり、Runtime完成またはRelease根拠へ昇格しない。

最終監査の第一走査は、生のDocker Recovery ID配列で不正要素を除外してcleanup対象を過少投影できること、General Task／Route Matrixが子結果の`processRestartRequired`または観測不能を表示へ写しても共有Processを実際にはpoisonしない経路、および本番moduleが任意Supervisor acquirerを受け取る内部fixture面を公開していたことを検出した。固定Runtime Commit `700efe71a0a65ceb8eee84d59a6a11ca60c5353b`、Tree `b310bfa1cd154a6740ef16469b803e50cdc7690b`では、Docker cleanup可否を純粋Coreへ分離し、単数／複数fieldの0件・1件・N件表現、plain dense配列、余分key、長さ、重複、pending handoff、Recovery IDおよびCapability identityのexact一致を満たす場合だけcleanupを許可する。accessor、Proxy例外、sparse、範囲外数値key、非標準prototype、不正値、混在、active、abandonedまたはfinalization不一致はRootを保持してFail Closedにする。General Task contract revision 9とRoute Matrix contract revision 4は、TaskまたはRoute開始後のcompletion例外、結果欠落、観測field欠落・`null`、子の再起動要求、同意取消結果の例外・不正shapeを、true投影より前に同じ共有Processの不可逆poisonへ接続した。poison後のPackage、TaskおよびExternal Sendはcaller入力を読む前に拒否し、既存poisonを既知の事前拒否で降格しない。任意acquirerのproduction exportは撤去し、Host generation lossは共通の純粋状態遷移、本番Supervisor固定配線、通常cleanupおよびfresh recoveryで検証する。全918試験、型、lint、format、全体Checkerのerror 0／warning 0および専用Windows Console hostの反復1000回で成功1000、非0終了0を確認した。正式公開入口の初回同意、reuse、取消および4経路署名E2E Evidenceはこの固定版でも未取得であり、Runtime完成またはRelease根拠へ昇格しない。

後続の同一監査集合は、`700efe7`段階のexact一致主張が生のDocker Recovery fieldの欠落、空集合または部分集合をpending集合との逆向き包含まで照合しておらず、General Task／Route Matrixも開始後のsignal bind／unbind、取消settlement、結果getter／Proxy、Route exact検証、Release Identity検証および最終集約の例外を一つのpoison境界へ完全には収めていないことを検出した。固定Runtime Commit `02c987886b6f0dc38d181e7b8e114802504885ca`、Tree `dab5760ed91ef26465566b71f5eec80d725cbf96`では、Docker Recoveryの単数・複数fieldを必須のown dataとして観測し、0件・1件・N件のcanonical表現とpending handoff／finalization／Capabilityの双方向同数・同集合を満たす場合だけHost cleanupへ進む。欠落、空または部分集合、不正shape、余剰または混在ではHost／Dockerを保持し、Candidate／Candidate Storeの独立cleanupだけを継続する。General TaskとRoute Matrixは共通の安全観測器で全boolean、単数／複数Recovery ID、cleanupとmanual recoveryの相関をdescriptor snapshotから確定し、開始後の処置を単一finalizerへ収束させた。取消は最大一回、signal listenerは部分bind失敗時もrollbackし、unbind／取消／completionはbounded settlementで閉じる。観測不能または例外では既知Recovery IDを保持して共有Processを不可逆poisonし、exactな業務不適合だけはpoisonしない。型、lint、format、全927試験および全体Checkerのerror 0／warning 0を満たし、同じ物理Consoleの専用PowerShellで反復1000回の成功1000、非0終了0、Probe開始後の新規Operation directory残存0を確認した。この固定版に対する独立再監査と正式署名4経路E2Eは後続Gateであり、まだRuntime完成またはRelease根拠へ昇格しない。

その固定版のEvidence記録Commit `814aeeff0065970a5804ecca8dcfa821a520a62a`に対する同一監査集合は、表示用に正規化したDocker Recovery集合をcleanup Authority判定へ再利用できること、signal取消が最初の無上限completion待機を中断しないこと、開始結果のcompletion getter／Proxyをfinalizerで再読取りできること、Route安全観測不明時に既知Recovery IDを失うこと、および単数／複数Recovery fieldのcanonical 0件・1件・N件関係を共通観測器が強制していないことを検出した。固定Runtime Commit `219aedba100602de64c8237efd1f52c5c82b84fd`、Tree `11370350979d6183bc639a3bb7747bfc32be9fe8`では、Docker cleanup可否をpre-normalization snapshotから一度だけ決めるmodule-private envelopeへ閉じ、公開表示からAuthorityを再構成しない。開始結果はdescriptorを一回だけsnapshotし、真正なPromise以外のthenable、getter、Proxyおよび再読取りを拒否する一方、安全に取得できたcontrolだけは取消へ保持する。signal callbackはlatchだけを設定し、単一finalizerが取消を最大一回発行して取消後のcompletionをboundedに観測する。通常Taskへ固定timeoutは追加せず、取消・観測不能時のsettlementだけを上限化した。Routeは不一致した単数／複数pairからも妥当なIDをnested結果とtop-level集約へ保持し、曖昧性、手動回復およびProcess poisonへ閉じる。共通観測器は0件=`null`／空配列、1件=同じ単数値／一要素配列、N件=単数`null`／N要素配列だけを受理する。型、lint、format、全930試験および全体Checkerのerror 0／warning 0を満たし、同じ物理Consoleの専用PowerShellで反復1000回の成功1000、非0終了0、Probe開始後の新規Recovery record 0を確認した。この固定版に対する独立再監査と正式署名4経路E2Eは後続Gateであり、まだRuntime完成またはRelease根拠へ昇格しない。

そのEvidence記録Commit `9d81ca75136613a5ff3201b5396cd888a06fe16f`に対する同一監査集合は、Docker source resultの一部経路がraw Authority判定前に表示用へ補完されること、Promise subclassの継承`then`、control欠落後のcompletion、取消receiptのshapeと待機順序、Recovery IDの資源別文法・上限・部分salvage、およびRoute早期終了の4組Recovery pairに残るGapを検出した。固定Runtime Commit `b8825224833cb5d023657b1fb1c2b598bdea7395`、Tree `facb56661c964427282a6155957ecb0679013156`では、Executor、ReviewerおよびRemediationの各Docker source resultを補完前に同一点でsnapshotし、raw単数／複数集合とRuntime所有handoff／finalization／Capabilityの完全一致だけをcleanup Authorityへ昇格する。表示用のRecovery補完はAuthority判定後に限定し、欠落、空、部分、foreign、accessor、Proxyまたはpair不一致からcleanupを開始しない。completionはmodule初期化時に捕捉した真正な`Promise.prototype.then`だけで観測し、Promise subclass、thenable、getterまたはProxyを拒否する。control欠落でも開始済みcompletionを本番固定240秒で観測し、取消受付10秒の後に完了観測240秒を逐次実行する。本番値をcallerから短縮できず、隔離試験だけが短縮できる。取消receiptは4 fieldのexact shape、理由と終了観測の相関を要求し、同一Operationの重複取消へ同じreceiptを返す。Host、Docker、CandidateおよびCandidate Storeごとのcanonical Recovery文法を共通化し、descriptor-onlyかつ最大128件のsalvageで妥当IDを保持しながら曖昧性へ閉じる。Routeの全早期終了は4組の単数／複数pairを返し、既知の事前停止とEffect不明を区別する。型、lint、format、全935試験および全体Checkerのerror 0／warning 0を満たし、同じ物理Consoleの専用PowerShellで反復1000回の成功1000、非0終了0を確認した。この固定版に対する独立再監査と正式署名4経路E2Eは後続Gateであり、まだRuntime完成またはRelease根拠へ昇格しない。

その固定版に対する同一監査集合は、Authorityとして拒否したreject済みPromise subclassへsettlement drainを接続しない場合の未処理rejection、公開取消receiptの意味変更をTask Runtime contract revisionへ伝播していないこと、およびDocker cleanup pure Coreが正常配列と同じtransparent Proxyをtrap前に拒否しないことを新たに検出した。固定Runtime Commit `599b3ecd7e5369d67fc9b433ac8d8b0617059e87`、Tree `613326dd702286c6098c041c19e251d0ab4c3674`では、Started Taskのcompletion descriptor取得と同じ同期turnで、非Proxyの真正Promiseへ捕捉済みintrinsic `Promise.prototype.then`のfulfill／reject drainを接続し、その結果をAuthority、RecoveryまたはCandidateへ昇格しない。prototypeがexact `Promise.prototype`のcompletionだけを正式観測へ使い、reject済みsubclassと継承`then` overrideは`--unhandled-rejections=strict`の独立Processで未処理rejection 0、構造化blocked、poisonおよびexit 0へ固定した。Task Runtime contract revision 20は、liveな認証済みcontrolの取消をexact 4-field receiptと理由／終了観測の相関へ固定し、同一live Operationの重複取消を同じEffect、Promiseおよびfrozen receiptへ収束する。不正lower receiptは同じcached rejectionとなり、不正、foreignまたは失効controlはexact blockedかつEffect 0である。旧shapeへのfallbackは行わない。Docker cleanup pure Coreはinput、raw、plural配列、handoff／finalization配列および各recordのProxyを、prototype、key、descriptorまたはproperty観測より前に拒否する。transparent Proxyの`getPrototypeOf`、`ownKeys`、`getOwnPropertyDescriptor`、`get`および`has` trapは全0で、cleanup Authorityへ昇格しない。型、lint、format、全938試験および全体Checkerのerror 0／warning 0を満たし、同じ物理Consoleの専用PowerShellで反復1000回の成功1000、非0終了0を確認した。この固定版に対する独立再監査と正式署名4経路E2Eは後続Gateであり、まだRuntime完成またはRelease根拠へ昇格しない。

そのEvidence記録Commit `27b3ba310e6fc16b267e8a50484c278a1a845799`に対する同一監査集合は、公開CLIが取消Promiseを`void`で破棄する利用形態へのterminal observerがなく未処理rejectionになり得ること、RunnerがAuthorityとして拒否する任意のPromise subclassまで安全にdrainできるという過大な主張、および「不正・foreign・失効control」という試験名に対して実際には不正objectしか生成していない母集団不足を検出した。Runtime実装Commit `7473168fd8625ac7067807be385c2df93b9898b0`、Tree `653235a79e69aee98c31d00a7b0df9b6345b013f`のTask Runtime contract revision 21は、本番producerがexact native Promiseとして完了とsettlementを所有し、RunnerはProxy、Promise subclass、own `then`または非PromiseをAuthority、Recovery、Candidateまたは結果へ昇格しない。取消は元のcached Promise identityとrejectionを維持したまま同じturnでterminal observerを一度だけ接続し、10秒以内にacknowledgmentが確定しない、rejectまたは不正shapeの場合は資源cleanupを継続して不可逆poisonへ単調化する。Task completionは取消settlementをjoinし、資源cleanup確認済みと不明を分けて`processRestartRequired`、手動Recoveryおよび全actionable Recovery IDを投影する。controlは外周cleanupを含むcompletion最終settlementまでliveであり、別Runtimeのlive controlと完了後の失効controlは双方のRuntimeで追加Effect 0へ閉じる。続く再監査は公開CLIと同じ`void`利用形態のstrict独立Process根拠と、取消protocol failureと資源cleanup不明の結合根拠が不足していることを検出した。Evidence Commit `871f939306b5e53bfa8b595f4fd3a25538892d03`、Tree `a3694bf141cf78b659e408fc1984190873828c1f`では、同期throw、非同期reject、不正値およびnever Promiseを返却Promiseへ試験側handlerを付けず`--unhandled-rejections=strict`で実行し、重複SIGINT／SIGTERMを取消Effect 1、terminal observer 1、出力1、listener残存0、stderr 0およびexit 0へ固定した。公開CLIのimport、単一latch、同一listenerの両signal登録と`finally`解除、および取消APIの単一利用はTypeScript token syntaxで確認したが、字句scopeとbinding identityの証明ではなかった。実Runtimeの取消protocol failureとHost／Docker cleanup不明は、Host cleanupとDocker receipt／finalizeを進めずHostと2件のDocker Recovery IDを保持し、永続Candidateが未作成のためCandidate／Store Recoveryを捏造せず、成功公開を拒否する。型、lint、format、全949試験およびRepository全体Checkerのerror 0／warning 0を満たした。固定Runtime Commit `599b3ecd7e5369d67fc9b433ac8d8b0617059e87`で取得した物理Windows Console反復1000回の成功1000、native非0終了0は、今回変更していないConsole、Host Operation Supervisor、generation lockおよび専用Probeが実行する不変の依存閉包に限って既存Evidenceとして継承する。これは`7473168`または`871f939`のTask Runtime revision 21、CLI取消、Promise ownership、正式公開入口またはRuntime全体を新たに1000回実測した根拠ではない。正式署名4経路E2Eは別Gateで未取得であり、Runtime完成、統合またはRelease根拠へ昇格しない。

この字句結合の不足に対するRuntime固定Commit `e570d3fa8606929ed1b5dc014c7695f6f7490b99`、Tree `3baf634bdef4a2a96beacc65ab98729f11eaf19c`は、Taskごとの単一latch、SIGINT／SIGTERMへ登録する同一listener、部分登録rollbackおよび冪等解除をproduction helperへ集約し、公開CLIを固定`process`に対するhelperの単一利用へ縮退した。登録失敗は同じlatchから取消をexact once要求してTask completionを待ち、解除失敗を成功表示へ流用しない。解除は一方の失敗でも両signalを試行し、自身が登録したlistener以外を削除しない。後続Evidence Commit `7ee6dbb34ce01440fb512f528676de14164a4891`、Tree `f648cff375bb730de38988880ab69ef23cfabf39`は、同一callback identity、登録中signal、一本目／二本目の登録失敗、rollback失敗、片側解除失敗、二重解除および解除後の遅延signalを実helperへ通した。正常解除と確認済みrollbackはlistener残存0へ固定する。`removeListener`失敗時は両signalの必要な解除を試行し、非成功状態を保持するが、物理listener残存は不明として成功へ流用しない。公開CLIはTypeScriptの実ASTとsymbol解決を使って`runTaskCommand`全体を検査し、helperと取消APIの単一利用、戻り値bindingと`finally`解除receiverの同一性、直接signal登録、旧latch、shadowおよびguard前returnの不存在を確認する。finally内shadow、二重helper、直接signal登録、finally外解除およびhelper後・guard前returnを混入した陽性対照はすべて拒否する。型、lint、formatおよび全954試験を満たし、Repository全体Checkerのerror 0／warning 0を要求する。Task Runtime contract revision 21、10秒ack、Authority、Recovery、Console 1000回Evidenceの限定継承および正式署名4経路の別Gateは変更しない。

この固定版の再監査は、signal lifecycle失敗を新しい外周理由へ単調化する際、settled Task resultのcleanup、restart、CandidateおよびRecovery Evidenceを簡略reportで置換する伝播漏れを検出した。Runtime修正Commit `b516f7a18b08bd32cfd166884b82ae3290a7fea2`、Tree `a346a76c74cb29e964044e42847dd34b6998ff02`は、Runtime-owned resultを基礎に`command`、`status: blocked`およびsignal failure reasonだけを上書きする純粋投影へ一本化した。binding失敗とrelease失敗の双方で、`cleanupConfirmed`、`manualRecoveryRequired`、`processRestartRequired`、Candidate ID、期限、Host／Docker／Candidate／Store Recovery IDおよび追加のcanonical安全観測を欠落させない。後続Evidence Commit `399c6f6ded9023eb0f12ab7affd2e18a298c7e2a`、Tree `3ad97cd616051f13d213474682024e31c2a9361c`は、cleanup不明、再起動要求、Candidate、単数／複数Recovery IDを持つ複合結果とcleanup確認済みの非捏造対照を、両signal failure reasonのJSON投影および人間向け次Actionへ固定した。AST／symbol契約はprojectorへ同じ`result` bindingだけを渡すことを確認し、別resultへの置換を陽性対照で拒否する。型、lint、formatおよび全956試験を満たし、Repository全体Checkerのerror 0／warning 0を要求する。この是正はTask Runtime revision 21、signal helper lifecycle、Authority、Recovery ID文法、Console限定Evidenceまたは正式署名4経路別Gateを変更しない。

正式署名経路の認証Probe作成後にProcessが終了した実測では、Dockerが`--network=none`をinspect上の`NetworkSettings.Networks.none`として保持する一方、Effect後検査とRecoveryが空Network集合を期待していたproducer／consumer不一致を確認した。Docker Effect Runtime contract revision 8とDocker Recovery Runtime contract revision 18は、認証Probeの唯一の許容Network表現をexact `none`へ固定し、空集合、別Networkおよび追加Networkを拒否する。receipt前crashの再照合、receipt後のexact ID回収、通常Effect後検査およびfixtureを同じ規則へ伝播し、実停止コンテナと同形の陽性・陰性対照を契約試験へ追加した。この是正はProvider request、外部送信、Network接続またはcleanup Authorityを拡張せず、実Provider要求前に作成された停止中認証Probeを新しい署名Recoveryで回収するための既存契約整合である。

Docker Desktop 4.41.2は、旧runtime socketを単体削除できずEngineを起動できないHost状態となった。Docker関連ProcessとWSLを停止したうえで、Dockerの一時`run` Directoryを同じLocal App Data配下へ退避して新規生成させる可逆処置により、Docker Engine 28.1.1のServer応答を回復した。CRDDのRuntimeState、Provider Home、Container、ImageまたはVolumeはこのHost処置で削除していない。Engine回復後、固定署名配布物Commit `153109228b9ca8f4a65cf2e27af2c71dcbdfa66f`のrevision 18からexact Recovery IDを正式`doctor --recover-isolation`入口へ二回渡したが、いずれもWindows fast-fail `0xC0000409`で終了した。新しいreconciled receiptは作成されず、認証Probe Containerと耐久Recovery Evidenceは保持された。Provider request、Task executionおよび追加Network Effectは開始していない。同じHost／Home／RuntimeState lock、Docker hash、lock外inspectおよびexact `Networks.none`再照合だけのread-only Probeはexit 0で全lockを解放したため、未解決範囲はその後のRuntimeState再検証からreceipt耐久化へ進むproduction Recovery境界に縮約した。この観測は原因主体、Recovery成功、cleanup、残存0またはRuntime完成を証明せず、是正後の新固定署名版でexact Recoveryと残存0を得るまで実Provider Dogfoodingを開かない。

同じHost復旧を通常Operationへ混入させず再現可能にするため、Windows専用の明示`doctor --repair-docker-desktop-runtime`候補を追加した。初回候補の独立監査は、random lock identity、Engineの二値化、PID再利用競合、package更新競合、部分Effectの誤投影、再開不能な記録および人間表示の不正確さを検出した。是正候補は、発火をEngine既知停止の二重観測と固定`dockerInference` socketの既知アクセス不能へ限定し、署名済みCRDD配布物、native selected-user／Known Folder照合済みLocal App Data、保護Runtime State、単一の署名対象Policyに固定したDocker Desktop 4.41.2／Engine 28.1.1成果物、および選択User単位のWindows global mutexを要求する。署名済みnative helperは成果物の更新排他handleを保持し、公式shutdown後に残るProcessを同じkernel process handleで照合・停止・待機する。PIDやProcess名だけをAuthorityにせず、WSLは`docker-desktop`だけをterminateする。

Filesystem Effectは、保護Runtime State内のrev4追記型段階記録、旧版記録の明示引継ぎ・終了に用いる固定名の`historical-adoption.json`／`historical-closure.json`の排他的追加、および`Docker\run`を同じ親Directoryの一意な`run.crdd-stale-*`へrenameする処置に限定する。履歴receiptの境界は[専用Architecture](../../../06_Architecture/Details/coordinator/01_Architecture.md#22-docker-desktop最終復旧時の起動環境)に従う。Directory、socketまたは記録を削除せず、Identityを前後照合する。Engine再応答、固定成果物、Process集合およびhelper解放まで確認できた場合は`recovered_pending_close`とし、人間がopaque IDを`doctor --close-docker-desktop-runtime-repair`へ明示した場合だけ、全境界を再確認して削除せず`closed_retained`を追記する。未完了記録は次回の明示doctorで再開し、改ざん、第三状態、Identity差またはcleanup不明では新規repairを止める。通常Taskからの自動fallback、`wsl --shutdown`、CRDD RuntimeStateの他内容、Provider Home、container、image、volumeまたは別WSL distributionの削除を許可しない。契約試験は正常・非発火・三値観測・境界・各段階失敗・helper cleanup不明・再開・明示close・記録改ざんを対象とするが、再度Hostを破損させる実測は行っていない。この候補は別の`0xC0000409`、Docker Task Recovery、残存0、DogfoodingまたはRuntime完成を成立させない。

後続監査是正では記録をrev4とし、shutdown、native termination、WSL termination、renameおよびlauncherを、同じactionの耐久`intent_recorded`と`settled`へ分離した。intent確定後にpackage／Policy／helper／取消境界を再確認し、未settled intentを再発行しない。現在状態を過去の発行証明へ流用せず、operation固有staleのexact Identityから帰属を証明できるrenameだけを観測済みEffectとして再開する。record writeは自己参照を避けた専用Filesystem Evidence Effectとし、fresh hash-chain読取り後だけconfirmedへ精緻化する。reader／writer共通validatorはaction閉集合、phase、順序、stage相関およびaggregateを検査し、通常15件と再開余裕9件の上限24件を固定する。既知の発行事実を後退させず、後続Effectが不明なら以前の成功で隠さず全体確認を`unknown`にする。CRDD manifest Hash／Release Sequence／Tree／package content rootへの再開結合、旧rev2／rev3の非移行停止、Engine／Process三値、run／stale四状態とexact Identityの段階行列、new live run Identity、および過去Effect不明・staleなしの専用pending／terminalを追加した。Nodeの非同期launcher起動は廃止し、native helper protocol rev4が生成前非発行、生成後確認済み、生成後確認不明を分離する。durable terminalはEvidence dispositionだけを表し、helper protocol成否とchild `close`、stdin／stdout／stderrおよびprocess handleのbounded cleanup確認を分離する。cleanup確認済みでもprotocol不成立は成功または新規repair許可へ昇格しない。契約試験は取消、helper喪失、package世代差、intent／settlement、rename後record前のat-most-once再開、Process不明／run置換、rev4 Store round-trip、旧rev拒否、reader非互換writer拒否、terminal再表示、遅延exit／stdio回収、protocol失敗cleanup、公開CLIのusage／blocked表示およびnative同一CreateProcess primitiveの実child観測を含む。実破損Hostでの復旧、`0xC0000409`、Docker Task Recovery、Dogfooding、Runtime完成およびReleaseはこの候補の成功根拠に含めない。保証対象は直接Effectに使う固定executable集合とEngine応答版であり、未列挙DLL、resource、loader依存、installation全体または供給経路のAttestationは主張せず、人間が確認した公式Docker配布物と正常なupdaterをT1–T2のTCBに含める。

固定版`954c2ab`の3系統独立監査は、settlement後かつstage前の再開位置、Effect非発行と対象不存在の分離、Path第三状態、Journalの不可能系列、Effect前容量予約、取消とprotocol causeの直交、rename adoption時のEngine表示、および公開CLI結合に残るGapを検出した。同じrev4候補内の是正は、stageとsettled Effect prefixを共通状態機械へ統合し、全5 Effectを再発行せず再開する。Host Effect初出intent、同action settlement、Record単位delta、stage必須系列、rename系列排他およびrecord-write相関をreader／writer双方で固定する。通常15・上限24 Recordと最大64 retained Operationについて、次の安全なdurable stageまでをEffect前に予約し、容量不足では削除・compaction・65件目Directoryを発行せず人間へ移送する。`K/N`は非発行確認済み・Process状態不明として後続WSLを止め、Path不存在は三値観測の`confirmed_absent`だけから成立させる。取消後に許す追記は取消前の耐久intentに対するcleanup-only settlement最大一回だけとし、protocol原因とbounded cleanupを別軸にする。公開doctorはprivate typed dispatcherをproductionと試験で共用し、repair／closeのJSON／人間表示、usage 64、blocked／throw 2、close終端0を固定する。この是正も実破損Host、`0xC0000409`、Docker Task Recovery、Dogfooding、Runtime完成またはReleaseの成功根拠へ昇格しない。

同じ未リリース候補への次の是正では、耐久段階から次のHost作用を決める分類器と、作用直前にEngine／Process／`run`／operation固有stale／取消／Authorityを再観測するEffect別行列を分離した。Process不存在を確認した`K/A`はnative termination非発行確認済みとして単独記録し、非発行だけ確認してProcess状態が不明な`K/N`はunknown reconciliationを同一Recordへ併記して後続Effectを止める。全5 Host Effectを実rev4 Store上でintent直後、Host作用直後かつsettlement前、settlement直後に中断し、未確定Effectを再発行しないこと、renameだけは現行`run`不存在とoperation固有staleのexact Identityから帰属を証明してsettlementと`renamed` stageを二Recordで採用できることを固定した。`prepared`中の自然回復も、過去Process Effectを推測せずunknown観測とno-stale pending遷移を二Recordへ分離した。全stdioのactive protocol error、正常`Q`後のstdin終了throw／error、公開dispatcherのthrowもbounded cleanup、protocol、opaque IDの保持可否を分ける。この是正はWindows向け・人間明示・既知Docker Desktop破損だけの最終復旧境界を変えず、自動発火、socket単体削除、全WSL停止、PID単独kill、Provider連携、T3／T4または実Host復旧成功を追加しない。

固定版`d861f02`の再監査で検出したhelper exit、fresh観測、`K/A` producer／Store差、shutdown不明後の後続Effect、耐久応答不明および既知Effect自然回復の伝播不足を、同じ未リリースCHG内で是正した。helperはexact `C`一件だけでなくexit 0、signalなし、余剰frame／partial byteなしおよび全stdio settlementをprotocol完了条件とする。Effect直前行列は非同期artifact確認を先に終え、Process観測後にpackage／Policy、Engine、`run`、staleおよび取消を同期再確認してからawaitなしでHost関数へ接続する。公式shutdownの非発行または確認不明では同一run／再開とも後続Host Effectを止める。確認済みshutdown後のProcess不存在だけは`K/A`限定direct `false/not_issued`観測をrev4 automatonが受理し、native Host call 0でWSL判断へ進む。Record応答不明はimmutable candidateからfresh actual inventoryの同一operation、次sequence、stage、ledgerおよび検証済みchainが完全一致する場合だけ耐久化済みへ精緻化する。known／unknownを含む`prepared`自然回復は同stage観測とpending stageを分離する。actual Store K/A、write応答不明精緻化、artifact await中Engine回復、shutdown unknown Effect 0および`C`後exit非0を契約試験へ追加した。この是正も実破損Host、Docker Desktop更新競合、`0xC0000409`、Dogfooding、Runtime完成またはReleaseの成功を主張しない。

固定版`e0cdf8a`の再監査は、共通validatorがstage必須prefixを完全には閉じていないこと、settled prefix再開からEngine自然回復後に次のHost Effectを発行し得ること、`K/N`の非発行settlementとProcess状態不明reconciliationが別Recordでcrash可能なこと、renamed自然回復producerとactual Storeの不一致、容量停止理由、native helperのinitial／abort／stdin終了cause、およびtyped doctor最終fallbackの情報欠落を検出した。同じ未リリースrev4内の構造是正は、前後stage／ledger／意味deltaを一つのexact automatonへ統合する。通常Recordはrecord-write bookkeepingと意味delta最大1件だけを許可し、`K/N`のnative非発行settlement＋unknown reconciliationだけを同一Recordの限定複合deltaとする。shutdown→optional native termination→WSL、settled process prefix後のHost rename、renamed所有のlaunch、未settled intentの末尾性、unknown reconciliation後のHost Effect 0、rename系列排他、pending／terminalの安全集約をreader／writerへ固定した。

再開時およびintent耐久化後・Host関数直前にEngine、Process、runおよびstaleをfresh三値観測し、readyまたはunknownならHost関数を呼ばず非発行settlementへ閉じる。自然回復は過去launcher発行を捏造せず`observed_desktop_recovery`として保存し、既知Effect後のno-stale、過去Effect不明のno-stale、およびrename後stale保持の意味を分離する。容量はStore所有の残Effect／stage計算を使い、Host復旧不要な容量枯渇も削除・compaction・反復実行を促さずRuntime operatorへ移送する。native helperは不正initial frameとfailure前abortをprotocol failureとして保持し、正常`Q`後のstdin終了失敗を同じmemoized bounded cleanupへjoinする。doctor最終fallbackは全tri-state、Evidence、Disposition unknown、operator action、cleanupおよび`newRepairPermitted=false`をtyped reportへ固定する。actual rev4 Store試験は通常系列、renamed自然回復、既知Effect後no-stale recovery＋close／replay、K/N片側Record拒否、必須prefix／二rename／unsettled後observation拒否を含む。この是正も実破損Host、正式署名distribution、`0xC0000409`、Docker Task Recovery、Dogfooding、Runtime完成またはReleaseの成功根拠へ昇格しない。

## 9. Repository／Candidate契約

- Repository-local `.crdd`は検証済みProject／Git worktree Rootの直下へだけ配置する。公開CLIと署名E2EはCurrent Working DirectoryをRepository Authorityとして使用せず、subdirectory起動時も最寄りの有効なGit Rootへ結合する。不正または曖昧な中間Git境界は外側へ読み替えず、Filesystem Effect前に停止する。
- 対応BackendはローカルGitだけとし、`read_only`と`isolated_worktree`を扱う。
- 書込みOperationは既存dirty変更を自動取込みせず、固定HEAD Commit／Treeから隔離Candidateを作る。
- Repository Object Formatを確認し、SHA-1／SHA-256のOID幅を推測しない。
- Candidate Revision Identityは少なくとも`base_commit`、`base_tree`、`patch_hash`、`content_manifest_hash`および`allowed_paths_hash`へ結合する。
- 改行、Unicode、Path、mode、untracked、symlink、submoduleおよびcase collisionをcanonical化または拒否する。
- Reason／Execute後にcurrent revisionがbaseと一致しなければ停止し、古い前提のEffectを現在状態へ適用しない。
- Providerへcommit、push、merge、rebase、tag、Release、Publish、Financial Effectまたは無承認External Sendを許可しない。

## 10. 棄却した方式

旧`CHG-000030`で試したcaller管理のMount Grant Runtime Storeは`Close without Release`とした。欠陥は、同じLifecycleのAuthorityをcaller由来store identityへ依存させ、Runtime所有境界とRecoveryを分断する点である。成果物、export、試験および参照は撤去済みであり、次を満たさない限り復活させない。

- storeの生成、所有、永続性、consume、revoke、crash recoveryをRuntimeが一意に管理する。
- caller supplied Path、objectまたはclaimからAuthorityを発行しない。
- Provider Home実体Identity、selected user、OperationおよびMount Effectへ同じCapability chainで結合する。
- 成功、失敗、取消およびcleanup unknownを独立再レビューで反証する。

不採用判断は本CHGへ統合するが、採用されなかった事実と理由を失わず、別案の正当化なしに再導入しない。

## 11. 実装発展と旧CHGの移管

未リリースの内部Stepは、外部に独立ReleaseするMeaningful Changeではなく、本Runtime 1.0の成立条件、棄却分岐またはEvidenceであるため本CHGへ統合した。

| 責務 | 統合した旧CHG ID | 保持する意味 |
|---|---|---|
| Platform／Release Trust | `000019`、`000020`、`000021`、`000031`、`000032`、`000033`、`000034`、`000035`、`000036` | Rust helper、signed release binding、Windows provisioning、selected user、AppContainer、Host復元 |
| Provider lifecycle／Home | `000022`、`000026`、`000028`、`000029`、`000030`、`000037`、`000038`、`000039`、`000040` | official distribution、OAuth、専用Home、Mount Grant、棄却store、Claude vertical slice |
| Execution／Recovery | `000023`、`000024`、`000025`、`000027`、`000043`、`000048`、`000049` | Fake provider、failure／cancel、Filesystem race、Docker process／Effect／Recovery |
| Selection／Authority | `000041`、`000042`、`000044`、`000046`、`000047`、`000050` | explainable selection、Eligibility、Model Profile、Local Personal Authority |
| Repository／Provider Adapter | `000051`、`000052`、`000053` | Repository／Revision binding、Claude facade、Codex Subscription Adapter |

旧ID、旧filename、統合前状態、原文の固定Commit／Tree／SHA-256、統合理由およびEvidenceは[統合台帳](../../02_Changes.md)を正本とする。旧全文は固定Git改訂版から取得できる。旧CHGの`Verified`、個別監査Passまたは実測成功を、本CHG全体の完成・Releaseへ昇格しない。

## 12. Evidenceと検証境界

主な固定根拠は次のとおりである。

- Runtime全体の反復レビュー、監査、Docker隔離、Recoveryおよび正式Runner: [`Evidence/CHG-000015_*`](Evidence)
- Platform／Windows／AppContainer: 台帳の`000019`～`000036`各entryから専用Evidenceへ接続
- Provider／OAuth: 台帳の`000037`、`000038`各entryから専用Evidenceへ接続
- Fake Providerの成功・失敗・取消: 台帳の`000023`～`000025`各entryから専用Evidenceへ接続
- 取消／Filesystem競合の収束: 台帳の`000027` entryから専用Evidenceへ接続

過去Evidenceは当時の固定改訂版に対する結果であり、現在改訂版のPassへ流用しない。署名済みCommit／Treeに含まれるEvidenceはbyteとfilenameを維持し、その欠落した旧CHG Path参照は物理stubではなく永続台帳のexact旧Path entryからCanonical CHGへ解決する。

現固定候補では次を全数確認する。

1. 公開済み`CHG-000001`～`000011`のtag到達Pathと内容を変更していない。
2. 未リリース`000012`～`000055`の44 IDが7 Canonicalへexact oneで対応する。
3. 旧IDの再利用、mapping重複、chain、cycle、欠落Canonicalおよび壊れたEvidence導線を拒否する。
4. 4経路表、Subscription-only、API fallback禁止、Authority／Effect分離、T1–T2および残件を機械契約で固定する。
5. Repository全体Checker、Checker契約試験、Coordinator全試験、型検査、Lint、Formatterおよびdiff checkを通す。
6. 同じ固定改訂版をArchitecture／Security、Test／UX、Document／Gap／Impact／Conformanceへ一括提示する。

Secret境界の回帰確認では、Task scope内の固定形式Secretと名前付き秘密値、秘密用Path、Read Projection内容、初回／是正Candidate、Candidate保存およびReviewerから派生する是正Pathを同じ検出primitiveへ接続する。通常Sourceのidentifier／member／bracket／call参照、秘密を説明する文章、明示placeholderおよび`.env.example`は非発火例とし、検出不能な未知Secretについて`credentialAbsenceVerified`または完全不存在を主張しない。Reviewer由来のPathが認識済みSecret値または秘密用Pathなら、次のExternal Send Grant消費、是正Packet発行およびProvider Effectより前に安全な固定理由で停止する。

## 13. 移行とRollback

| 利用側 | 必要な処置 |
|---|---|
| CRDD v0.18方法論を採用するRepository | 基準版の採用時に、状態・遷移・資源・Lock・AuthorityまたはEffectを持つ進行中／未是正の非自明な変更と入口差分を棚卸しし、設計要素から実装、正常・準正常・異常の検証、実観測および終了後条件までを接続する。完了済みの過去作業を機械的に再開しない |
| v0.18採用時に進行中／未是正の高リスク層間契約を持つRepository | 実producer、搬送、対象範囲で把握できるproduction consumer、外部公開契約、耐久状態のAuthority分類および現在のEvidence軸を棚卸しする。単純な局所処理や非該当契約は理由を残して除外でき、完了済み過去作業は再開しない |
| v0.18採用時に進行中／未是正で、失敗時に残存資源またはRecovery／Authority義務を残し得る取得transactionを持つRepository | 取得Effect、到達可能なthrow境界、live owner capability／cleanup完了／exact Recovery／IDなしoperator transfer／Effect前拒否の排他的settlement、および各public consumerの投影を棚卸しする。read-only観測、残存所有なしで終了を決定論的に観測できる局所資源、または完了済み過去作業を機械的に再開せず、存在しないRecovery Authorityを追加しない |
| Coordinator Runtimeを使用しないRepository | Runtime固有のProvisioning、Provider Home、DockerおよびRecovery移行は非該当。方法論のv0.18移行要否とは分けて判定する |
| Coordinator Runtime利用者 | 公式v0.18配布物、対応OS／Docker、公式Provider CLI、専用Provider Home、対話認証・送信承認を用意する |
| CRDD公式保守 | Release鍵、署名Manifest、sequence、配布Root、Windows provisioning、Recovery手順をRelease Gateで確認する |
| 内部private contract | 同じCandidate内でproducer／consumer／fixtureを一括更新し、旧revision aliasや自動fallbackを残さない |

Runtime 1.0をReleaseしない場合は、v0.17.xの方法論利用とRuntime非有効状態を維持する。Release後のRollbackはCRDD Release Identity、sequence floor、Provider Home、Host EffectおよびRecovery recordを確認し、単一componentだけを未知状態へ戻さない。

### 13.1 Windows最終復旧候補の最新監査是正

固定版`e0cdf8a`、続く固定版`d861f02`、および固定版`a3ddc1d`の順に行った再監査と是正を、同じ未リリースrev4候補の発展として扱う。過去段落にある「再開余裕9件」は到達可能な意味系列を表さず、意味的に到達可能な通常最大系列15 Recordとは別の、防御的hard cap 24 Recordを指す。23／24境界試験も純粋な容量停止だけを確認する。

最新是正では、`unknown`のHost Effectまたはreconciliationを含む履歴を既知pending／closedへ昇格させず、専用historical状態だけへ保持する。再開、既存pending、明示closeおよびterminal再表示は、非同期artifact／Process観測後にpackage／Policy、Engine、`run`、staleおよび取消を同期再観測する共通fresh snapshotへ結合した。境界不一致、helper喪失、artifact不明、取消、容量不足および耐久化応答不明を別の理由として保持する。native helperはexact `C`後のstdout／stderr errorもprotocol Evidence不明として失敗させ、stdin終了側だけをcleanup専用とする。実rev4 Store試験はwriter ack不明とdurable intent後crashを分離し、全5 Host Effectの再発行0、公式shutdown不明後の全後続Host call 0および未知履歴のknown stage拒否を確認する。これはWindows向け・人間明示の最終復旧境界を変えず、自動fallback、Host実復旧成功、Docker Task Recovery、Dogfooding、Runtime完成またはReleaseを主張しない。

続く固定版監査では、cleanup settlementのpackage／Policy再計算後にhelper livenessを再確認していない箇所と、自然回復settlement、rename adoption、Process quiescenceおよびrename後stageの永続化が非同期境界前の状態を再利用する伝播漏れを検出した。同じ候補内で、cleanup settlementはhelper喪失時にRecord Effect 0へ閉じ、現在状態を意味へ変換するstage記録はEngine、Process、`run`、staleおよびAuthorityの共通fresh predicateをpersist直前に必須化した。回帰試験は自然回復settlement後のEngine再停止、rename adoption中のstale Identity消失およびpackage再計算中のhelper喪失を既知pending／安全stageへ昇格させず、後続Host Effect 0へ固定する。

### 13.2 設計―実装―検証Traceの監査是正

Coordinator Reference Architectureと機械可読Traceの初回・第二固定候補に対する独立監査は、宣言したcase IDと実scenarioの完全結合、terminal状態母集団、Effect差分、物理観測境界およびFilesystem不存在判定の不足を検出した。同じ未リリース変更内で、Task Runtimeへ制御権を持たない単調lifecycle observerを置き、Canonical 41 caseを実開始状態、終了状態、遷移差分、結果および資源後条件の完全一致へ接続した。`ENOENT`以外を不存在とせず、Host active binding削除済み・exact pointer残存をfresh Processで残存0へ回復し、観測不能時はEvidence保持へ閉じる。Docker Recovery開始理由は内部情報を出さない固定分類へ分けた。これらは新固定改訂版の再監査前であり、Runtime完成またはRelease根拠へまだ昇格しない。詳細は[`Evidence/CHG-000015_Design_Source_Trace_Review_04b39fd.md`](./Evidence/260828-1043_design-source-trace-review.md)を参照する。

後続監査では、production Docker inventoryの`status=completed`をcleanと誤読するConsumer、Operation取得EffectをAdmissionへ隠す状態欠落、成功時だけTask controlを失効する最終化、および状態名からConsole／Control不存在を作るfixture ledgerを検出した。同一未リリース変更内で、producerとTask／Controllerが共有するexact Projector、`STATE-OPERATION-ACQUIRING`、例外時も保守的な構造化Resultとcontrol失効を保証するfinal settlement、および公開取消receipt／Console cleanup結果から作る資源観測へ是正する。単一・複数・観測不能・malformed inventory、Operation取得cleanup確認済み／不明、final projection例外およびfresh Process失敗時のexact試験資源回収を検証し、新固定版の独立再監査前にResolvedとしない。

第五固定候補`9260f0e`の同一監査集合は、前段のMajorを解消した一方、Docker Recovery producerのclean SchemaとRecovery ID／Hash相関が任意値を通し得ること、Operation Directory初期化失敗が本番primitiveの外側で分類されること、Canonical caseの登録集合と実行集合を一致させていないこと、fresh Process fixtureのhandoff前失敗時回収、および方法論変更の採用Repositoryへの移行説明不足を検出した。同じ未リリース変更内で、Recovery IDを`docker-task.<64hex>.<64hex>.<64hex>`へ固定し、Hash相関、重複、clean／inventory／blockedのexact shapeを共有Projectorで検査する。Operation Directory生成全体をopaque分類primitiveへ収束し、Effect前失敗とroot生成後rollback確認済み／不明を区別する。Trace試験はCanonical登録集合と実assertion実行集合の完全一致および欠落する陽性対照を要求し、fresh Process fixtureはhandoff前にもexact token／Identityへ結合した資源だけを回収する。方法論移行はRuntime非利用の非該当と分け、v0.18採用時の進行中／未是正変更だけを棚卸しする。これらは更新固定版の独立再監査前にResolvedとしない。

第六固定候補`7a6150a`の同一監査集合は、前段のRecovery ID相関とTrace登録／実行差を閉じた一方、Operation DirectoryのRoot、初期化markerおよび一時fileを一つのRecovery transactionとして閉じていないProcess-loss窓、`existsSync`による観測不能の不存在化、Docker Recovery開始成功形を受け取るControllerでのexact ID／Home binding／Capability再検証不足、および共有Recovery inventoryを使う試験間干渉を検出した。同じ未リリース変更内で、Root生成前にnullable Identityを持つ`initializing` recordを耐久化し、Root不存在なら自動回収、Root生成後かつIdentity未確定なら推測削除せず手動Recoveryへ移送する。Filesystem不存在は`ENOENT`だけで確定し、成功したRecovery handoffもexact token、stable Home hashおよびobject capabilityをEffect前に再検証する。結合試験は実行ごとのTEMP／Recovery namespaceを所有し、終了後のexact不存在を観測する。これらは更新固定版の独立再監査前にResolvedとしない。

第七固定候補`815b022`の同一監査集合は、Root生成前後の非同期Process-loss、三値不存在、Trace集合および試験namespaceを解消した一方、marker／一時fileのopen後Identity取得失敗を外側でcleanへ戻し得る単調性違反、active Home hashをinactive Recovery IDにも要求する意味軸混同、Recovery成功形の`ready` discriminant／opaque binding／abort settlement不足、およびRecovery Trace 2件の実行済み記録順を検出した。同じ未リリース変更内で、open handleからIdentityを直ちに取得し、writerのcleanup不明をopaque failureへ保持する。Recovery IDは予定内容から作らず、捕捉済み旧markerまたは当該writeのsuccessorに属するFilesystem Identity＋bytesと現在markerが一致し、exact schema、Root名および実bytes Hashを安定再読取りできた場合だけ返す。同一bytesでも無関係なIdentityへの置換はIDなしのoperator transferへ閉じる。Root、marker、一時file、handleおよびRecovery directoryの各結果は論理積で単調に集約し、未知資源があればmarkerを消さない。active hashはRecovery ID由来Home集合の部分集合として検査する。Controllerはexact ready shapeとRuntime-owned bindingを再検証し、不正成功形のabortとMount settlementをAuthority／Lease返却に限定して、durable inventoryのcleanupとは扱わずexact IDを手動Recoveryへ保持する。これらは更新固定版の独立再監査前にResolvedとしない。

続く固定候補の監査は、旧Coordinator facadeがProcess Controllerの実`recoveryId`を読まず手書きcallback fixtureだけで成立を推定していたこと、Host先行回収後の耐久finalization intentを安全predicate前に書いて失敗呼出しが次回Recovery Authorityをmintし得たこと、およびTask Runtime contract fixtureの実Filesystem観測を公開入口・実Processまで確認した根拠へ昇格していたことを検出した。同じ未リリース変更内で、実producer shapeと対象範囲で把握できるproduction consumerをproducer所有Projectorへ接続し、開始返却／callback／完了Recovery IDの相関、Effect前／Host cleanup／Host削除後Docker finalizeのID保持、およびOperation Root生成からCapability初期化までのtransaction回収を分離する。旧facade contract revision 7、Task Runtime contract revision 23、Docker Process Controller contract revision 17およびDocker Recovery Runtime contract revision 24を現在の組合せとする。finalization intentはHost／submission／active不存在とexact committed pointer、Recovery ID、nonce、base／Home hash、initial Host IDを確認した後だけ発行し、発行条件成立前の拒否は新規Authorityを残さず、exact発行後の失敗では同じintentだけをRecoveryへ保持する。Evidenceは入口形態、観測基盤、成果物Identityおよびlifecycleを独立軸として、当該fixtureを「Task Runtime契約＋実Host Filesystem」へ限定した。CRDD一般則は、別invocation／processで保護Effectの十分な根拠または不可欠なpredicateになる耐久状態だけをAuthority-bearingとし、fresh Authorityへ再結合する通常のqueue／progress／checkpoint／Evidenceを除外する。単純な局所処理へ新しい重い成果物または監査を要求しない。更新固定版の機械確認と独立再監査前にRuntime完成またはRelease根拠へ昇格しない。

正式署名4経路の再実測では、第一StageのDocker cleanup後、次StageのDocker Recovery初期化がHost generation遷移前に停止した。公開Controllerがexact Recovery ID付きの安全停止理由を一律にidentity不正へ畳み込んでいたため、実原因と回復Authorityが一致しない表示になっていた。また、Host明示RecoveryはHost recordが`host_only`であることだけを見てRootを先に回収でき、同じOperationのEffect前Docker active bindingを見落とす依存順Gapがあった。同じ未リリース変更内で、exact ID付き安全停止は下位の固定公開理由を保持し、不正成功形だけをidentity不正へ分類する。Host cleanupはactive Docker bindingのcontentまたはcommit sidecarがある間は停止する。旧版によりHostだけが先行回収済みの既存状態は、exact Docker資源、Mount、active binding、pointerおよびHost absence receiptを順に照合できた場合だけDocker Recovery recordを回収し、Provider Effectと結果公開は0に保つ。Candidate Store、logical Provider HomeおよびRuntime Stateの同期named pipe lockはrelease stateの観測上限を5秒へ広げるが、取得、Interactive ConsoleおよびHost Supervisorの別Process cleanup上限は広げない。正常、旧版準正常、active binding競合および理由投影を契約試験へ接続し、固定版の再監査と正式署名Recovery／4経路E2Eまでは完成根拠へ昇格しない。

最新固定候補`a54b4408fb8b28a8b630942ad84da705c450b074`／Tree `1180770d46ad0b0b4f6ca6c8f5f2cc42cb758ce1`の正式署名4経路再実測は、Provider／Network Effect前の同意取消で停止した。単独取消、General Task import後およびRoute Matrix import後の取消は成立し、公開scriptを直接entrypointにした場合だけ失敗した。比較から、非同期`main`をtop-levelで待たずに開始する公開entrypointが、意図的に`unref`された内部lock Workerを含むProcess生存を完了まで所有していない可能性を検出した。同じ未リリース変更内で、正式General Task、4経路Matrix、Recovery Matrix、鍵生成およびRelease manifest署名の非同期entrypointをtop-level完了所有へ統一し、直接scriptとexported functionの実行形態差を契約試験へ固定した。旧署名配布物は再利用せず、新しいCommit／Treeを再ステージング・再署名して4経路とRecovery Matrixを再実測する。これはProvider選定、Authority、同意Policy、課金境界またはRecovery意味の変更ではない。

その修正後の固定候補`f00c2a449d9f5f1f7954bfee9136ecec14f245f6`／Tree `e4c83d74394ea956e0f8852b4f3be25e7efa5157`でも同じ取消停止が再現し、top-level所有だけでは解消しないことを確認した。保護Root観測はselected-user、Protection、Releaseおよびartifactの全軸で成立し、同じmodule集合から別entrypointで呼ぶと同期lockを取得・解放できる。残る差は、公開scriptのcold start直後にTypeScript module graphとnamed-pipe Workerを同時起動する経路が、同期lockの`acquired`状態通知を1秒以内に得られないことである。固定sleepや回数retryは追加せず、状態通知を待つ同期Candidate Store／logical Provider Home／Runtime State lockの取得上限だけを既存release上限と同じ5秒へ拡張する。Interactive Console lockとHost Operation Supervisorの取得上限1秒は維持し、各上限を機械契約で別fieldとして固定する。更新固定版の直接公開entrypoint実測で解消するまで原因確定または完成根拠へ昇格しない。

この往復の一般原因は、設計要素、実装symbol、検証項目、実観測および終了後条件の閉包を固定候補前Gateが明示的に要求していなかったことにある。特定Runtimeだけの対策へ閉じず、`27_Architecture.md`、`28_Implementation.md`、`16_Quality_Assurance.md`および`10_Agent.md`の既存責務を強化し、状態・遷移・資源・Lock・Authority・Effectについて正常・準正常・異常の接続を全数照合する。状態名、成功結果、試験件数またはcoverage率から資源不存在、Authority失効、Effect 0またはcleanup成立を推定せず、実receipt、ledger、observer、公開結果または独立した終了後観測へ接続する。専用成果物は一律に要求せず、複雑な境界で人の記憶に依存するときだけ機械可読契約等へ具体化する。

## 14. 対象外と残存リスク

固定候補`8865ef94ec975f0a307a37c97832fa516fc7c07d`／Tree `747fd758b3e25d04b263e087d37e242948095b2e`への同一監査集合は、前段の耐久Authority一般化、precleanup intent、known consumer配線およびEvidence軸を解消候補とした一方、Operation Root生成後のRecovery ID取得がtransaction外に残ること、producer所有Projectorがaccessor／Proxyと実variant相関を完全には拒否しないこと、および現行READMEのrevision表示差を検出した。追加是正では、旧facade、Task RuntimeおよびDoctorを同じOperation生成transactionへ接続し、Directory生成からRecovery ID取得およびCapability初期化までの到達可能なthrow境界をcleanup／retention分類内へ置く。ID取得前のcleanup不明はIDを捏造せずoperator transfer、取得後は同じexact ID保持へ閉じる。Docker Process Controller contract revision 20のProjectorはProxy、accessor、欠落、余分、rename、Operation ID差に加え、完了／取消／回収済み停止／cleanup不明のResult、Hash、byte数、取消要求、Subscription認証、finalization capabilityおよびRecovery IDを排他的variantとして検査し、旧facade revision 8とTask Runtime revision 24のconsumer ingestionへ各actual variantと1-field mutationを通す。cleanup中の遅延取消は最後の非同期境界後に再settleし、完了候補はcancelledへ、既存blockedは元の閉集合理由と取消観測を保持する。

同じ原因をCRDD利用側で減らすため、Architectureを資源取得transactionの正本とし、発火を「失敗時に対象所有のdurable／shared／externalな残存資源、またはRecovery／Authority義務を残し得る取得・初期化」へ限定した。終了はlive owner capability、cleanup完了、exact Recovery、IDなしoperator transfer、Effect前拒否の排他的settlementとし、read-only観測、残存所有なしで終了を決定論的に観測できる局所資源、およびRecovery非該当を明示的に除外する。Agent、Implementation、Quality Assuranceおよびcoding standardsはこの正本を工程固有に参照し、複合transactionの内包failure集合を`failure種別 × public consumer × 公開形態`へ接続する。Verification DesignとCHGひな型は該当時または理由付き非該当だけを記録する。汎用Checkerで`try`配置を構文検査すると誤検知が大きいため新設せず、該当する資源取得の工程Gateと契約試験で確認する。

固定候補`6fdfaf705b432d5de75bc2df587967633f0f47ef`／Tree `47e9c41b40225e6cfd5e99da50fe93acb6148e63`への同一3監査は、前回MajorのRecovery ID取得位置、Proxy／accessor拒否、production consumer配線およびREADME revision差の解消を確認した。そのうえで、Docker completionの到達不能なfield組合せ、Doctorだけが下位Directory生成failureを共有unionから落とす経路、public Doctor投影の直接試験不足、および一般transaction規範の過剰適用を検出した。是正は上記の排他的variant、共有classifier、Doctor JSON／人間表示projector、公開consumer別の契約試験および規範の適用限定に閉じ、新しいRuntime Authority、汎用Checker、公開signed CLI、Provider、Networkまたはbroken Host実測を追加しない。

対象外:

- 悪意ある同一Local User、Administrator、Kernel、Firmware、TPMまたはVendor signing infrastructure compromise
- 完全なRemote Attestation、Enterprise-wide Host Attestation、T3／T4
- Provider同士の直接spawn、再帰的Authority cycle、無制限subagent、無制限cost
- API key／従量API／追加credit購入の自動利用
- commit、push、merge、tag、Release、Publish、Financial Effect
- Git以外のRepository Backend

残存リスク:

- 正式署名4経路は固定Taskで完了したが、任意の実務Taskや実FrontアプリのIdentity認証へ一般化しない。
- 正式署名復旧Matrixの7シナリオは完了したが、全障害組合せや実Providerの障害注入を網羅した根拠ではない。
- Providerの規約、保持、学習利用、onward transferおよび正確なaccount／tenant identityをRuntimeは保証しない。
- Docker Desktop、Provider配布物、OSおよびSubscription offeringの更新時はIdentityとCapabilityを再評価する。
- 巨大な内部Security契約は利用者向け入口へ露出させず、READMEの現在Capabilityと開発者向けTrust／Provisioning／Recovery詳細を分離する必要がある。

固定署名版`9f6938c`のRoute Matrixは、初期外部送信設定、Claude Executor選定およびCodex独立Reviewer選定までは通過したが、forward経路のReviewer Stage開始時に2件のexact Docker Recovery IDとHost Recovery IDを保持して`docker_process_controller_recovery_unavailable`へ停止した。2件のDocker Recoveryを署名済みdoctorで順に完了するとinventoryは残存0となり、同じ入力の再実行でも同位置へ再現したため、Console、選定、Provider応答または一過性Docker障害ではなく、同一Host Operation内で同じlogical Provider Homeを直列に二回使う正常系列へ縮約した。

実Filesystemを使う契約試験で、第一Stageのactive pointer／lease終了後、finalizableな耐久記録をHost cleanupまで保持したまま第二Stageが同じ固定名のactive pointerを作る系列を再現した。停止理由は`docker_recovery_record_changed`であり、WindowsのNTFS同名file tunnelingによって、一時fileから削除直後の固定名へatomic renameした際に同一volume／file IDとbytesを保ったまま作成時刻だけが変化したことが原因だった。従来のtop-level await ownershipおよびcold-start lock待機は別の実不具合を閉じたが、このRoute Matrix停止の根本原因ではなかった。

同じ未リリース候補で、atomic rename前後の連続性はexact serialized bytesと同一volume／file IDを必須とし、Windows以外では作成時刻も一致させ、Windowsではrename後の最終Identity全体をcommit sidecarへ結合するよう是正した。その後のread、cleanupおよびRecoveryは作成時刻を含む最終Identityの完全一致を引き続き要求するため、置換や内容変更を許可しない。契約試験は同一Host Operation／同一logical Homeの二回の直列begin、absence確認、mount、complete、共通Host cleanup、二件のreceipt／finalizationおよびRuntime State残存0を実Filesystemで固定した。関連するDocker Recovery Runtime、Journal、Process ControllerおよびTask Runtimeの261試験、Coordinator全1,177試験、Runtime Traceability Checker、型検査、lint、format確認およびCRDD全体Checkerは全件成功した。新しい署名Releaseによる4経路E2EとRecovery Matrixはまだ未実施であり、この時点ではCoordinator Runtime 1.0完成またはRelease成功を主張しない。

続く正式署名実測では、Providerが非ゼロ終了を返した第一Stage自体は子Process／containerを清掃済みとして終了したが、Task RuntimeがDockerの耐久Recoveryをfinalizeせず、次の実行が`docker_process_controller_recovery_conflict`で停止した。原因は、成功経路ではHost cleanup intent、Host cleanup、不存在receipt、Docker finalizeのDAGへhandoffを接続する一方、清掃済みProvider失敗と取消経路だけ、耐久記録を消していない時点でin-memory handoffを`finalized`へ遷移させていたことである。同じ未リリース変更内で、成功、清掃済み失敗および取消を同じ`finalizable` handoffへ合流させ、Providerの業務失敗理由を保持したままHost cleanup後にDocker Recoveryをfinalizeする。finalization capability欠落または不一致は従来どおりexact Recoveryを伴う手動回復へ閉じる。契約試験は清掃済みProvider失敗と実行中取消について、Host cleanup intent、Host cleanup、receipt、Docker finalizeの順序、最終Recovery ID 0件およびcleanup確認済みを固定する。更新署名Releaseによる4経路再実測が通るまで、E2E収束または完成根拠へ昇格しない。

このDocker lifecycle是正後の正式署名再実測では、各失敗後にRecovery ID 0件とcleanup確認済みを維持でき、次のOperationを競合なく開始できた。一方、forward経路は初回Claude ExecutorとCodex独立Reviewerまで進んだ後、Reviewerが是正を要求し、同じClaude Executorによる是正だけが反復して非ゼロ終了した。既存Remediation PacketはReviewer自由文を別Providerへ命令として転送しないため、`severity`、`path`および`messageSha256`だけを渡していた。この投影では、是正対象Pathは分かっても、どのAcceptance Criteriaに対する何種の欠陥かを安全に再構成できず、一般Taskの一回是正契約として情報不足だった。

完成候補ではReviewer Finding Schemaへ、閉集合の`category`と1始まりの`criterionNumber`を正式追加する。Runtimeは自由文本文を引き続き破棄し、重要度、Path、Category、現在Taskに実在するAcceptance Criteria参照および自由文Hashだけを一回限りのopaque Capabilityから同一Executorへ渡す。範囲外の受入条件参照、閉集合外Category、不正Schema、秘密用PathおよびCapability再利用は次のExternal Send Grant消費前に停止する。Codex固定imageは同じ公式binary Hashを保ったままReviewer Schemaを更新して再buildし、image digest、byte長およびimage内Schema Hashを新しいDistribution Identityへ固定する。Claudeは同じ型をRuntime所有`--json-schema`へ固定する。この変更はReviewer自由文を信頼命令へ昇格せず、Remediationを実用可能な型付き欠陥契約として成立させるための恒久的なArchitecture是正である。更新署名Releaseの4経路E2Eで是正と再Reviewer承認まで通るまでは完成根拠へ昇格しない。

型付きRemediation候補の最初の正式署名実測では、第一Claude Executorは一度非ゼロ終了した後の同一署名再実行で成功し、Codex Reviewerの変更要求と型付きRemediation Packet発行まで進んだが、同一Operation内の第二Claude Executorが再び非ゼロ終了した。したがって固定Invocation全体の恒常的不適合と、旧Packetの情報不足だけでは説明できず、Subscription上限、認証失効、Operation予算／turn／Structured Output再試行、Invocation拒否、Network／Service不成立および未知Provider失敗を分離できない公開Reasonが次の診断阻害要因となった。同じ未リリース変更内で、Providerの自由文stdout／stderrは引き続き非公開とする。Claudeは単一・重複keyなしJSON Envelopeの閉じた`subtype`、その他はbounded stderrの既知意味形だけを閉集合Reasonへ写し、Task本文を含み得る任意stdoutの部分一致、過長／NUL含有stderrおよび未知出力はgenericな非ゼロ終了へ閉じる。成功、既知異常、反射stdout、未知異常、signal、timeout、出力超過および全cleanupを契約試験へ固定する。この観測強化で同じRemediationを再実測し、原因分類と本質是正を確定するまで完成根拠へ昇格しない。

失敗分類を接続した固定署名版`4e99213`の再実測では、第一Claude ExecutorとCodex Reviewerを通過し、型付きRemediation Packetで第二Claude Executorへ到達したうえで、`provider_operation_budget_exceeded`へ安全停止した。cleanupは確認済み、Recovery IDは0件、Canonical RepositoryへのEffectは0であり、Remediation transportまたは資源回収ではなく、標準Subscription ProfileへAPI相当USD上限を適用した費用契約の不整合へ原因を縮約した。SubscriptionでProviderが報告する`total_cost_usd`は実課金額でも課金Authorityでもなく、入力Context量によって同じeffortでも変動する。したがってeffort別USD値を単に引き上げず、一般Taskの標準Profileから`--max-budget-usd`を除去し、finite／nonnegativeだけを利用量metadataとして検証する。使用量制御は説明可能なmodel／effort選定、effort別turn上限、Provider timeoutおよび出力上限へ分離する。API key、有料API fallback、追加購入および自動plan切替は引き続き禁止し、明示的なspend budgetは将来のopt-in有料API ProfileだけがProvider／account、credential sourceおよびOperation Authorityと結合して所有する。正常結果、API相当値が旧上限を超える正常結果、負値／非有限値、turn超過およびCLI argvの暗黙budget不存在を契約試験へ固定し、新しい署名Releaseの4経路E2Eを通るまで完成根拠へ昇格しない。

課金境界を是正した固定署名版`0d90e2e`の再実測では、第一Claude Executor、Codex Reviewer、型付きRemediationを受けた第二Claude Executorおよび同じCodex Reviewerの再承認まで初めて通過した。Candidateはexact検証後に破棄され、cleanup確認済み、Recovery ID 0件、Canonical Repository Effect 0を維持した。一方、署名Runnerだけが`remediationPerformed === false`を成功条件としていたため、Runtime正本が許す一回是正済み承認を`result_contract_mismatch`へ誤分類した。Runnerを緩い成功判定へ変えず、`remediationPerformed`をexact boolean履歴として受理し、是正0回またはRuntime所有の最大1回是正後に同じ独立Reviewerが`approved`かつfinding 0を返す既存成功母集団へ一致させる。Candidate Identity／内容、許可Path、cleanup、破棄、非公開情報およびCanonical Effect 0の条件は維持し、欠落・型差、二回目是正、最終未承認または不一致を成功へ昇格しない。4経路の新しい署名E2Eが通るまで完成根拠へ昇格しない。

bounded-remediation Runnerを整合した固定署名版`1d6b330`の再実測では、Claude ExecutorとCodex Reviewerが完了・承認し、cleanup確認済み、Recovery ID 0件、Canonical Repository Effect 0を維持したが、Runnerの独立byte検証がCandidate内容不一致を検出して安全に破棄した。従来fixtureは存在しないfileのexact新規生成をProviderへ要求し、末尾LF等をReviewerのRead表示だけでは独立確認できない一方、Runnerはbyte完全一致を要求していた。経路成立とProvider自由整形を分離するため、署名Releaseへ既知のBASE markerを追跡し、Candidate内で最終tokenだけを`BASE`から`OK`へ置換するE2Eへ変更する。全経路は同じ基準byteを使い、Reviewerは意味上の限定置換を確認し、Runnerは改変後33 UTF-8 bytes、固定SHA-256、末尾LF、Candidate Identity、許可PathおよびCanonical Effect 0を独立検証する。最終byte Gateは緩和せず、新しい署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

続く正式署名再実測では、実Providerが一回の試行でexact marker置換または独立Review承認へ収束しない場合でも、Candidate破棄、cleanupおよびCanonical Effect 0は成立していた。一方、General Task RunnerはCandidate／Candidate Storeの入力契約が単数nullable Recovery IDであるにもかかわらず、投影時だけ存在しない複数fieldを必須として空状態を曖昧化し、exact破棄後も破棄前Candidate Recoveryを残存扱いしていた。同じ未リリース変更内で、producer契約に合わせて単数nullable IDだけを読み、exact discard成功後はCandidate成分だけを終了済みとして再投影する。Host／Docker、cleanup、Process poison、Canonical Effectおよび非公開情報の観測は降格しない。

4経路の自動実測は、自由生成に対する無制限retryではなく、安全に完結した検証試行だけを最大3回へ限定する。対象理由は独立Review不承認とexact Candidate内容不一致の閉集合とし、Candidate exact discard、cleanup確認済み、全Recovery ID空、曖昧性なし、Process再起動不要、Effect不明なし、Canonical Repository変更なし、および生Provider出力／Host Path／Credential報告なしを全て要求する。Provider非ゼロ、timeout、取消、汎用失敗、候補未破棄またはRecovery不明は初回で停止する。各試行結果と再試行回数を保持し、3回目を成功へ昇格しない。これは署名Release Verification Harnessの再現性を高める契約であり、通常Task Runtimeの自動fallback、課金Authority、Provider選定または成功母集団を拡張しない。契約試験は限定再試行、上限停止、対象外理由の非再試行およびexact破棄後Recovery投影を固定した。新しい固定署名版の4経路E2Eが通るまで完成根拠へ昇格しない。

固定署名版`7230c6f`の初回実測は、forward経路のCandidate内容不一致をexact discard、cleanup確認済み、全Recovery ID空、曖昧性なし、Canonical Effect 0へ閉じたが、General Taskのblocked投影がRuntime観測済み`externalSendAuthorizationMode`を落としたため、安全再試行条件を満たせず一回で停止した。Route Matrix側の条件を緩和せず、exact Candidate discard後のblocked結果へ、Task Resultで`interactive_initial_consent`または`reused_initial_consent`と確認できた値だけをそのまま伝播する。不正・欠落modeは公開せず再試行不能を維持する。契約試験は値の変換ではなく元modeの保持を確認し、新しい固定署名版で自動再試行と4経路完了を再実測する。

このtracked markerを含む固定署名版`30ca685`の再実測では、第一Claude Executor、Codex独立Reviewer、同じClaude Executorによる一回是正および同じCodex独立Reviewerの再確認まで到達し、cleanup確認済み、Recovery ID 0件、Canonical Repository Effect 0を維持したが、最終Reviewerが再び変更を要求した。現在の型付きRemediation Packetは`path`、`severity`、`category`、`criterionNumber`および`messageSha256`だけを渡すため、同じPath・Category・Acceptance Criteria内の具体的な欠陥を是正Executorが一意に復元できない。Fixtureだけを緩和せず、Reviewerの上限付き`message`を一回限りのopaque Capability内に保持し、`path`と本文の双方を認識済みSecret検査した後だけ、同じTask分類、同じExecutor、最大一回の既存外部送信Authorityへ「信頼しない欠陥主張」として転送する。本文は命令、Authority、許可Path拡張またはReviewer生Resultとして扱わず、ExecutorはAcceptance Criteria、Read Projection、WorkspaceおよびTestと独立照合してから是正する。範囲外Criterion、秘密用Path、認識済みSecret本文、不正型、過長本文、Capability再利用およびGrant不成立はProvider Effect前に拒否する。派生送信境界の変更は保存済み同意を自動拡張せず、新しい境界への初回確認を要求する。未知のSecret不存在は主張せず、安全に分離できない場合は停止する。構造化Result、Task Packet、External Send Grant、Task Runtime、READMEおよび契約試験を同じ変更へ伝播し、新しい署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

固定署名版`eac59ca`を通常Desktop Tokenから起動した再実測では、選択ユーザー、保護Runtime Stateおよび安定Identityのpreflightは成立したが、正しい現行外部送信同意をDocker Recoveryが`docker_task_runtime_state_entry_replaced`として拒否した。原因は、External Send Consent Runtimeが所有するrecord shapeへ意味版fieldを追加した際、Docker Recoveryが同じ本文Schemaの旧exact key集合を重複所有し、実producerからproduction consumerへの結合試験がなかったことである。Docker Recovery Runtime contract revision 25では、同意recordの名前と世代解析を共有定義へ一元化し、Docker RecoveryはDocker資源ではない同意について固定名前空間、regular fileおよび単一logical generationだけを在庫境界として確認する。本文Schema、意味版、期限、Policy結合および破損・部分pairの安全な失効はExternal Send Consent Runtimeだけが所有し、Docker Recovery Authorityへ昇格させない。実producerの正常pairをDocker Recoveryがcleanと判定する正常系、破損／部分pairを同意ownerがAuthority縮小として除去して残存0にする準正常系、および複数logical generationを競合停止する異常系を同じ結合試験へ固定する。署名配布物の作成・起動についても、手書きCommandや可変staging Pathを通常利用契約にせず、manifestからexact Package／Revisionを選ぶ単一Launcher、冪等な事前確認、安定した理由コードおよび既存同意の自動再利用を完成条件として維持する。新しい署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

固定署名版`3d4bc10`の実測では、forward経路を安全に最大3回まで再試行し、全試行でcleanup確認済み、Recovery ID 0件、Canonical Repository Effect 0を維持した。最終試行は独立Reviewer不承認でCandidate永続化前に停止したが、Runnerは`candidateDiscarded === false`だけから「破棄未確認」と「永続Candidate未発行」を区別できず、安全に再試行できる終了状態を曖昧化した。理由文字列やID欠落から推定せず、Task Runtimeを状態AuthorityとしてCandidate終了状態を`not_issued`、`discarded`、`recovery_required`の閉集合で公開する。Reviewer不承認がCandidate永続化前に確定した場合だけ`not_issued`、exact破棄後または正常完了は`discarded`、観測・回収不明は`recovery_required`とする。Route Matrixは前二者と残存0を完全一致で確認した場合だけ限定再試行し、第三状態、型欠落、矛盾または汎用失敗を初回停止する。これにより成功条件やRecovery Gateを緩和せず、Candidate lifecycleの正常な非発行と異常な回収不明を機械的に分離する。更新署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

更新固定署名版`365fa64`ではこのCandidate終了状態が実Provider 3試行すべてで成立し、独立Reviewer不承認の`not_issued`、内容不一致後の`discarded`、cleanup確認済み、Recovery ID 0件およびCanonical Effect 0を正しく区別した。一方、専用Windows E2E worktreeの固定基準fileだけがGit checkout時に35-byte LFから36-byte CRLFへ変換され、Providerが見えている改行を保持して限定置換してもRunnerのLF Gateへ一致しない試験基盤差を検出した。固定fixtureへ`text eol=lf`を明示し、Runnerも署名Package／Git Object Format確認後かつTask／Provider Effect前に基準35 bytesを独立検査する。CRLF、欠落、空または読取不能は`base_content_mismatch`へ停止し、Providerへ成立不能な試行を送らない。新規専用worktreeの実byteと更新署名E2Eで解消を確認するまで完成根拠へ昇格しない。

LF固定後の正式署名再実測は基準byte Gate、Executor、独立Reviewer、一回是正、Candidate破棄および限定再試行を通過したが、3試行すべてを同じ`candidate_content_mismatch`へ集約し、bundle metadata差と最終byte差を区別できなかった。自由文、生Candidate bytes、PathまたはProvider出力を公開せず、Candidate verifierの各exact predicateを固定field識別子へする。公開fixtureの内容差だけはCRLF、終端LF欠落、BASE未置換およびその他byte差の閉集合へ分類し、Hash／長さ／bundle Identity差とは分離する。この診断は成功条件、再試行条件、Candidate cleanupまたは情報境界を変更せず、次の署名実測で本質原因を一意に確定するための観測契約である。

固定署名版`fdc0fe4`の独立Clone診断では、3回のforward試行と限定診断のいずれもCandidate Bundleの`changedPaths`が空集合であることを確認した。基準fileは正しいBASE byteであり、許可Path外変更、Reviewer誤判定またはCandidate verifierの誤分類ではなかった。固定Claude Code `2.1.220`の実helpと実行計画を照合すると、Executorへ`Edit,Write`とread-write mountを渡す一方、非対話Permission ModeをReviewerと同じ`dontAsk`へ固定していた。質問不能な書込許可と編集責務が矛盾し、Providerは変更しないまま構造化結果を返していた。Role契約を恒久是正し、Executorだけを`acceptEdits`、Reviewerを`dontAsk`へ固定する。Bash、Web、MCP、Subagent、Provider Home access、親環境継承およびCanonical Repository Effectは禁止したまま、許可Path・Candidate inventory・内容のRuntime検証と不適合時の破棄を維持する。開発用契約試験と`development-e2e:verify`を先に固定し、正式署名は全変更凍結後のRelease Candidateへ一度だけ行う。

開発E2Eは実行計画だけでなくDocker Adapterが生成する最終Provider argvまでを対象に含め、Executorの`acceptEdits`・RW mount・編集Tool閉集合とReviewerの`dontAsk`・RO mount・読取Tool閉集合を同じGateで検証する。実署名は固定候補まで繰り返さず、この署名不要GateでRoleからProcess境界までの伝播漏れを先に止める。

このRole是正を含む固定署名版`2ff0191`では、forward経路のClaude Executor、Codex独立Reviewer、exact Candidate byte、Candidate破棄、cleanup、Recovery ID 0件およびCanonical Repository Effect 0が初めて完了した。続くreverse経路はCodex Executorのprocess非ゼロへ停止した。固定imageを`--network=none`で分離実測すると、公式Codex `0.149.1`はcommand sandbox初期化時にbundled `codex-resources/bwrap`を要求したが、既存imageはCodex binaryとSchemaだけを含んでいた。外側Docker隔離を理由に`--dangerously-bypass-approvals-and-sandbox`を採用すると、read-write認証Homeをmodel生成commandから保護する内側境界を失うため不採用とした。同じ公式Releaseの`bwrap-x86_64-unknown-linux-musl`をOpenAI GitHub ActionsのSigstore Identity、透明性ログ、archive／binary／bundle Hashおよびbyte長へ照合し、固定imageへ隣接配置する。Runtime時download、PATH fallbackおよびDocker権限緩和は行わない。新imageのnon-root・read-only・network none probeでbundled helper選択とSandbox初期化を確認し、Execution Plan、Dockerfile、契約試験、READMEおよびThreat Modelを同じDistribution Identityへ更新する。署名不要Gateと4経路E2Eが通るまで完成根拠へ昇格しない。

bundled `bwrap`を含む固定署名版`16982db`ではforward経路が完了し、reverse経路のCodex Executorが非ゼロ終了した。同じ固定image、専用Home、内部Network、限定Proxyおよび機密でない固定入力を使った分離診断では、Codex `0.149.1`がmodel一覧更新とWebSocket／HTTPS requestで`chatgpt.com`を直接DNS解決し続け、180秒後にtimeoutした。最小`bwrap` probeは成功したため、Sandboxではなく公式CLIのProxy利用設定不足へ原因を縮約した。固定image自身の`features list`で確認した`features.respect_system_proxy=true`をexact argvへ固定し、Linux上で参照される`HTTPS_PROXY`、`HTTP_PROXY`および`ALL_PROXY`を同じOperation専用Proxy URLへ結合し、`NO_PROXY`を空へ固定する。caller由来のProxy環境、直接DNS、直接接続、許可先追加、Claude経路変更、API keyおよび有料API fallbackは許可しない。正常なCodex Proxy利用、設定欠落・置換・迂回候補の拒否、Claude非影響およびEffect Runtimeのexact command再構成を契約試験へ固定し、新しい署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

固定署名版`d3b62ef`のforward経路では、Claude Executor、Codex独立ReviewerおよびReviewer指摘後のClaude是正まで到達し、Codexの限定Proxy経路が成立した。一方、是正Executorはlowの4 turns上限へ到達して安全停止し、cleanup、Recovery ID 0件およびCanonical Repository Effect 0を確認した。一般Taskのturn上限を推論強度だけで決めると、低難易度でも読取・編集・検証を担うExecutorの必要手順を不足させるため、Roleとeffortの二軸へ是正する。Executorはlow／medium／highを8／12／16、読取り専用Reviewerは4／6／8とし、早期完了を妨げない最大値として扱う。Boolean Probeの2 turns・`$0.10`、既存Subscription限定、API key／有料API fallback禁止は変更しない。

役割別turn上限を含む固定署名版`9a3bb54`では、Claude Executor、Codex独立ReviewerおよびClaude是正が上限内に完了したが、是正後CandidateのRuntime照合で停止した。Task PacketはExecutorの`changedPaths`を定義しておらず、Providerが「今回のturnで書いたPath」と「開始Revisionから見た現在Candidateの差分」を区別できない一方、Runtimeは後者との完全一致を要求していた。Executor Result契約を開始Revisionから見た最終Candidate差分へ固定し、一回是正でも先行差分を含める。Runtime所有inventoryとの不一致は成功へ昇格しない。また永続Candidateを発行していない同停止をRunnerが`recovery_required`へ誤投影していたため、外部送信承認後からCandidate永続化前までの全停止へ、観測済み承認modeと`candidateDisposition: not_issued`をRuntimeから明示する。cleanup不明またはRecovery IDがある結果を安全完了へ読み替えず、限定再試行条件も緩和しない。

この是正後の固定署名版`b5eadcd`ではforward経路が一回是正を含めて完了し、reverse経路のCodex Executorが非ゼロ終了した。分離診断で、Codex Structured Outputsが`uniqueItems`を非対応keywordとして拒否していることを確認したため、搬送Schemaは公式対応部分集合へ限定し、重複、件数およびbyte上限はRuntime所有validatorで維持した。Schema受理後、同Releaseの公式Linux `codex-code-mode-host`をGitHub Actions署名Identity、Sigstore透明性ログ、archive／binary／bundle Hashおよびbyte長へ照合して実測したが、`gpt-5.6-sol`の`code_mode_only`経路でhostが`SIGTRAP`終了した。hostを無効化しても同modelはshellへfallbackせず安全に変更不能となるため、任意retryやsandbox緩和は不採用とした。固定Compatibility Profileとして`gpt-5.5`、`code_mode_host=false`、stable `shell_tool`／`unified_exec`を選び、内側sandboxへ固定Codex executableのexact readだけを追加した。helperを含まない固定image `sha256:e7fefafffd4b96614811b2d51b9704d3280e4995c358ed5e25ec795215dbd45c`で、許可fileのexact変更、shellによる末尾LF byte検証、構造化Result、Container／Network残存0を同じ診断runで確認した。Solは選好として保持するが、新しい固定Codex Releaseで同じ実Task Gateを通るまで自動復帰せず、実効modelと互換性理由をProvider Effect前の選定表示へ含める。新しい署名Releaseの4経路E2Eが通るまで完成根拠へ昇格しない。

固定署名版`6148b6b`の4経路E2Eでは、forward、reverseおよびsame-codexが同一Release Identity、既存同意再利用、exact Candidate、独立Reviewer、Candidate破棄、cleanup確認済み、Recovery 0およびCanonical Repository Effect 0で完了した。same-claudeだけはRunnerがClaude Executorを期待した一方、一般Task要求にExecutor制約を表現するfieldがなく、Coordinatorが通常のTask特性に従ってCodexを選び、`executor_provider`不一致で安全停止した。Runner専用overrideは追加せず、一般Taskの公開要求へ任意`requestedExecutorProvider`を追加する。既定`auto`は既存の説明可能な自動選定を維持し、`codex`／`claude`の明示値は同じExecution SlateとSelection Gateへ伝播し、不一致または不成立時に暗黙fallbackせずProvider Effect前に停止する。正式Route Matrixもこの公開境界だけを使う。修正後はRelease鍵を使わない`development-e2e:verify`へ戻り、再固定前に正常、auto、明示制約、不正値およびSlate不一致を契約・結合試験で確認する。

公開Executor制約を接続した固定署名版`402454f`では、forwardが同一Release Identity、既存同意再利用、exact Candidate、独立Codex Reviewer、Candidate破棄、cleanup確認済み、Recovery 0およびCanonical Repository Effect 0で完了した。reverseはCodex Executor完了後のClaude Reviewerで二回とも`provider_task_result_envelope_invalid`へ安全停止し、Candidate未発行、cleanup確認済み、Recovery 0およびCanonical Effect 0を維持した。Claude Codeの現行`--json-schema`には、複合object内の配列を別stringへ誤配置してStructured Output再試行を枯渇させる既知のProvider不具合があり、今回の`findings`配列を持つReviewer Schemaと症状が一致した。turn上限追加、自由文fallbackまたはSchema緩和は行わない。Claude ReviewerだけはProvider内蔵Schema再試行をTrust境界から外し、通常JSON Envelopeの`result`にある単一JSON documentを、Codexと同じCRDD所有Reviewer Validatorへ渡す。Code fence、自由文、複数document、重複key、上限超過、型差、decision／finding矛盾は補正せずFail Closedとし、既知のturn上限とStructured Output再試行枯渇を正常終了コードでも固定理由へ分離する。Claude Executor、Codex両Role、Finding閉集合、Remediation Authority、情報非公開、cleanupおよびRecovery契約は変更しない。正式署名を反復デバッグに使わず、契約試験、結合試験、署名不要4経路E2Eおよびドッグフーディングを先に完了し、最終固定候補で一度だけ正式署名E2Eを再実測する。

最終候補`8f2a4b7`の署名前検査では、Repository-local `.crdd`へRelease stagingを集約する現行保守規則に対し、署名実装だけが旧Repository外Rootを必須として停止する伝播漏れを検出した。外部Rootへ戻す回避は行わず、署名Rootを`<repository>/.crdd/release-staging/<candidate-id>`の単一Directoryへ限定する。Repository直下、`.crdd`直下、別用途領域、入れ子Path、別Repository、Repository外Root、linkおよびGit metadataを持つRootは、passphrase入力と秘密鍵読取りより前に拒否する。実装、契約試験、READMEおよびRepository境界を同じ変更へ接続した。是正後はCoordinator全試験1,212件、署名契約試験13件、開発E2E 218件、Checker契約試験173件、Coordinator静的確認および全Repository Checkerをすべて合格させ、更新固定候補の新しいstaging Rootから正式署名を一度だけ行う。

## 15. Release処置

2026-08-30の[実務自己適用3件](../CHG-000055/Evidence/260830-1152_dogfooding.md)では、初期同意を再利用してCodex ExecutorからClaude Reviewerまで進んだが、採用可能候補は得られなかった。cleanup確認済み・手動回復不要であり、同じ失敗を無制限に再試行していない。実行前の承認引継ぎ不足、Reviewerの作業量と上限、選定理由の由来表示を同じ未リリース意図の改善候補として追跡する。

局所再現で確認したClaude Executorの実行上限と結果受理上限の不整合は、既存の役割・推論別定義を実行計画・argv・説明・結果検証で共有して是正した。既存上限を引き上げず、結果契約revision 11と境界試験へ接続した。実務3件の失敗原因や修正版の実Provider成立を証明したとはしない。Runtime source変更後の最終署名E2E・独立監査は未完了であり、旧署名根拠を修正版の完成判定へ流用しない。

続く[小さい実務単位での自己適用](../CHG-000055/Evidence/260830-1239_focused-dogfooding.md)では、評価3件と台帳の実編集1件が同じ署名済み固定Runtimeで完了した。追加承認・鍵入力なし、全候補のexport／discard完了を確認した。親の追加確認で、参照元Architectureが契約投影の試験と署名済み復旧の実行入口を曖昧に扱う一文を検出し、具体的な試験名・入口・観測対象を分けた。元候補の断定も訂正し、Runtime内の指摘0件を内容完全性へ昇格していない。今回のsource実装変更はなく、この文書是正と前回の上限是正は最終独立監査前である。

この段落を記録したv0.18.0公開前時点では本変更は未リリースであり、内部componentの個別完成、旧CHGの統合、固定1経路の成功、PR作成または監査開始を、Runtime 1.0の完成、統合、Stable化またはReleaseとみなさなかった。v0.18.0はその後公開済みである。現在のv0.18.1候補はCHG-000056の採用入口是正として別に追跡する。

実務自己適用で記録した選定理由の由来不整合は、基準Commit `d6a0d2c8f245b5d5838c4a00e2afba8b703b03e0`から是正した。原因は、事前に自動選定したProviderを実行段階の明示指定へ変換し、選定器が人間の制約として説明していたことだった。説明文の置換ではなく、元の`auto`／明示指定を選定器へ渡す。同時に、再評価結果が事前選定と異なる場合は未消費のSelectionを失効させ、当該StageのHome観測・Mount Grant・Provider起動より前で`coordinator_task_selection_slate_mismatch`として停止する。実装・レビュー・是正・再レビューの4段階で同じ条件を使い、送信先の暗黙切替を許可しない。同一Provider Reviewerを許す既存の明示制約は維持し、理由を別実行Contextによる独立レビューとして区別した。

実選定器へ接続した正常試験は両Frontの自動実装、作業特性によるCodex選択、両Providerの明示指定と一回是正を確認する。不一致試験は4段階それぞれで起動件数・表示件数・Selection失効・cleanup・Canonical非変更を照合する。関連3試験ファイル152件、型検査、変更4ファイルのlintおよび署名不要の開発E2Eは合格した。これらはローカルの決定論的試験であり、修正版の実Provider実測・正式署名・独立監査の完了を意味しない。固定署名Runtimeを変更・再署名せず、後続の最終固定と一括監査へ接続する。

続けてCoordinator全試験を終了コード0で完了し、全Repository Checkerは363文書・2,208リンク・679アンカーでError 0／Warning 0、設計対応検査は9資源・20状態・21遷移・10不変条件・10検証bindingで受理された。試験件数や機械検査の合格を、上流実務全件の完了または最終監査Passへ置き換えない。

2026-08-30、[上流実務の表示案](../CHG-000055/Evidence/260830-1556_consent-interaction-application.md)を一般Taskの許可後表示へ接続した。既存許可の再利用を追加入力なしの一回の状況表示で伝え、初回確認と区別する。表示は固定文・許可方式・選定したProviderだけとし、本文、Path、Credential、Capabilityを公開しない。許可方式の欠落を再利用へ推定していた三つの結果投影は、許可直後に一度検証した閉集合値の伝播へ統一した。不明値、表示失敗・例外、表示中の取消ではWorkspace・Provider起動前に停止し、既存cleanupを使う。送信先、情報分類、初回対話、永続同意の範囲・期限、外部送信Authorityは変更していない。

関連するTask／送信許可の契約試験146件、両型検査、変更sourceのLint／format、設計対応検査を確認した。後続の全体試験とChecker結果はCHG-000055へ接続する。これらは開発試験であり、人間が表示を読んだ証明、実利用時の負荷削減、更新Sourceの正式署名E2Eまたは独立監査Passではない。担当は親Coordinatorとし、残る実務収束後に更新版の表示・初回／再利用経路を最終固定E2Eと一括監査へ含める。今回、公式鍵入力と再署名は行わない。

2026-08-30、実務Reviewerのturn上限停止を受け、基準Commit `57ccb71`から推論強度と作業量を分離した。Windows Job Objectの上限変更ではない。検証済みTask Packetを消費したRuntimeが読取り・変更範囲、受入条件、是正指摘の件数を導出し、[実行Architectureの有限見積り](../../../06_Architecture/Details/coordinator/01_Architecture.md#task-turn-budget)に従ってClaudeの実行上限を決める。最大16を超える見積りは分割要求として停止する。Provider Authority発行・起動は行わず、有効化済みMountは既存cleanupへ返す。推論を上げることで作業枠を増やす旧結合は廃止し、結果検証とDocker argv再構成も同じ作業量へ接続した。同じ上限になる作業量の差替えも実行計画Identityで拒否する。

この見積りはDirectory内の実ファイル数や完了予測ではない。既存のSubscription限定、権限、外部送信、timeout、cleanup、CodexおよびBoolean Probeの契約は維持する。実務の上限停止が解消したという主張は、更新版を用いた後続実測まで保留する。親Coordinatorが実務収束時に係数、上限停止率、完成時間、利用量を再評価し、最終固定E2Eと独立監査へ接続する。今回の開発反復では公式鍵、再署名または実Provider送信を行わない。検証結果はCHG-000055の後続記録へ接続する。

### 更新Sourceの実Provider実測入口に関する着手前確認

2026-08-30、基準`3430145`の更新Sourceに対して固定package検証だけを実行し、`platform_provisioner_fixed_manifest_verification_failed`で停止することを確認した。実Provider、鍵、署名、Authority発行は実行していない。読み取り専用の別確認者による着手前照合でも、公式再署名なしで更新Sourceを実Providerへ接続する既存の正規経路は確認できなかった。この照合は最終独立監査ではない。

署名依存はTaskのCapability消費だけでなく、Local Personal Authority、Provider Home観測、Candidate／Runtime State観測、Docker Desktop修復へ存在する。試験用`createIsolated*`へ実Adapterを注入する、固定鍵を試験鍵へ置換する、旧manifestと更新Sourceを混在させる、または一律にRelease確認済みを返す方法は採用しない。旧署名Runtimeが更新Sourceを読取り投影として扱うことと、更新実装自体の実測を区別する。

設計候補は、通常の開発E2Eと正式署名入口を変更せず、固定開発候補に対する用途限定の実測許可を追加することとした。次は人間へ提示した設計条件であり、提示時点では実行許可ではなかった。後続の承認と実装状態は以下に分けて記録する。

- 人間が選んだRepository、固定Commit／Tree・成果物Hash、比較Task、読取り・変更範囲、Provider、期限および全呼出し上限に許可を結合する。対象変更・期限・上限・取消・cleanup不明では停止し、再許可を自動生成しない。
- 開発候補への許可を正式Release Trustと別の型・結果として扱う。通常CLIへの自動fallback、環境変数の署名スキップ、永続的な開発Trust登録または秘密鍵保存を追加しない。
- Task状態機械、Provider選定、外部送信、秘密拒否、公式Provider、Home分離、隔離、Candidate検証、取消・cleanup・Recoveryは既存契約を共有する。全利用側が開発許可を明示検証できるまでは実Provider Effectを開かない。Docker Desktopの最終修復操作は今回の比較許可へ含めない。
- native成果物を再署名なしで再利用できるかを先に確認する。`a619545`から`3430145`までのRust source、native成果物観測、Provider Home／Candidate Store adapterにGit差分はなかったが、これは実binaryの同一性・互換性または別Root結合を保証しない。再利用時にも既存署名とexact artifactを検証する。
- 通常署名の拒否が維持されること、開発許可の偽造・改変・期限切れ・上限超過・再利用の拒否、是正と再レビューを含む呼出し計数、全段階の取消・cleanup・Recoveryを実Providerなしで先に確認する。実測結果には開発候補であることを表示し、正式Releaseの根拠へ流用しない。

2026-08-30、人間の決定権限者は、未リリースSourceの不具合と正式発行元署名ではなく固定候補選択を信頼するリスクの説明を受け、この限定実測契約の追加を承認した。Subscriptionの少数回利用を再承認するものではなく、通常利用の署名要件を解除する承認でもない。担当は親Coordinator。承認した範囲内で、正本、全利用側、検証を同じCHGで実装する。

基準`30442cc`から、[当時の限定実測の設計](https://github.com/qual-lab/CRDD/blob/9bba770ddcb6df2b582d52c0f94f2212bc700cb4/tools/coordinator/architecture/README.md#development-provider-measurement)とI/Oなしの制約を追加した。相互の2Taskを各一回、Taskごと4／総8 CLI呼出し、最大1時間、予約と起動直前消費の分離、不可逆な取消・失効、枠非返却を扱う。Taskの実行順序や資源台帳は複製しない。終了記録は既存処理の帳尻を記録するだけで、cleanupの実行許可・成功証明ではない。入力したIdentityや時計の真偽は接続側が確認する責務として残し、制約moduleは実行Authorityを発行しない。

残件は、固定候補と人間承認の実体検証、検証済みnative配布への明示結合、全利用側への伝播、起動直前と結果公開時の再検証、既存資源のcleanup／Recoveryとの結合である。全利用側が接続されるまでは実Provider比較を実行しない。通常署名入口、Docker修復、Release鍵、永続同意およびProvider起動処理は今回変更していない。最終固定版のArchitecture／Security、Test／UX、Document／Gap／Impact確認は接続後のE2Eと実務収束後に行い、制約単体の合格を完成監査へ代替しない。

同日の読み取り確認で、既存署名配布`a619545`の固定manifest・配布Tree検証と、現在Sourceからのinstalled package検証はいずれも`candidate`となった。現在のnative成果物observerでPlatform Access実binaryの全artifact fieldを署名manifestへ照合し、保持した観測の再確認も成立した。これは観測時点の一致であり、後続起動時のfresh確認、別Rootからの実行および耐久Recovery互換性を証明しない。Provider／native起動、鍵入力、署名または外部送信は行っていない。

制約の契約試験14件とCoordinator全試験1,237件が合格し、失敗・取消・skipは0だった。型検査、変更sourceのLint／format、命名検査7件、既存の設計対応検査も合格した。全Repository Checkerは365文書・2,222リンク・687アンカーでError 0／Warning 0を確認した。新しい制約はまだ公開Taskへ未接続であり、既存機械可読Task Traceの21遷移の成立根拠を増やしたとは扱わない。

Checker自身の全試験も173件合格、失敗・取消・skip 0となった。試験一時物はRepository-local `.crdd/dogfooding`へ限定した。初回は親RepositoryのGit ignoreが未初期化fixtureへ伝播し、coverage表の読取り件数が0となる失敗を再現したため、再実行では`TEMP`／`TMP`に加え`GIT_CEILING_DIRECTORIES`も同じ試験Rootへ限定した。これによりGitがfixture外の親Repositoryへ探索せず、独立したfixtureという本来の試験条件を保つ。製品Checkerの探索規則や期待値を緩める修正はしていない。

基準`9bba770`から、開発ソースと別配布nativeの読取り専用実体観測を追加した。開発ソースはGit算出Tree、package Hash、四つのentrypointとDirectory実体へ結合し、旧manifest／native実行物の混入を拒否する。同じ内容の別Directoryへの置換も識別する。native側は既存の固定Release鍵、期待したRelease Identity、全配布Tree、Worker／Supervisor artifactと両者のHash結合を照合する。正式署名の通常入口は変更せず、自己申告の署名状態や入力されたHashから実行Authorityを発行しない。

この差分は承認済み限定実測の実装継続であり、新しいCHGや通常利用の例外ではない。初回編集前の照合で定めた「開発ソースと正式native配布の分離」を具体化した。正常例はGitが算出した同じTreeの受理、準正常例は同一内容の別実体を異なるIdentityとして観測すること、異常例は改変・混入・欠落・リンク・不正入力の拒否である。実Filesystemの置換を呼出し予約後の非同期待機中に行い、起動直前の制約消費が拒否され、既存tokenの終了記録だけは可能なことも確認する。この結合試験はTask／Docker／Providerの実起動を代替しない。

同日の実配布読取りでは、`a619545`の署名済みnative配布を新しいobserverから検証し、署名、Tree、Worker／Supervisor artifactとHash結合の一致を確認した。native／Providerの起動、鍵入力、再署名、Registry操作または外部送信は行っていない。現在の残件は、固定Commitと実体の結合、人間承認からの限定許可、全利用側への明示伝播、実起動直前・結果公開時の再検証、および既存資源のcleanup／Recoveryである。特に別Rootからの実native起動と耐久Recovery互換性は未検証として保持する。担当は親Coordinatorとし、全利用側の接続と異常系の結合試験が完了するまで実Provider比較を開始しない。

この差分のFilesystem／制約試験36件、Coordinator全試験1,249件、両型検査、変更sourceのBiome確認、命名契約7件、既存の設計対応検査は合格した。全Repository Checkerは365文書・2,224リンク・687アンカーでError 0／Warning 0だった。通常署名入口の拒否試験を維持し、今回の追加は観測だけでEffectを発行しない。Checker自身の実装は変更していないため、今回の再実行は影響する命名契約に限定し、全173件の実行結果は上記の基準版記録と区別する。独立監査はまだ実行せず、利用側接続、E2Eおよび実務収束後の固定版を対象とする。

基準`ecf5ab5`から、Docker Controllerへ呼出し単位の追加起動制約を明示接続した。変更分類は承認済み限定実測の実装継続であり、通常署名・Provider Authority・外部送信許可の変更ではない。読み取り専用の着手前確認者と、許可を増やさない拒否専用の接続、同期Booleanのみの受理、固定command種別だけの受渡し、例外非公開、cleanupへの非適用を照合してから編集した。この確認は完成後の独立レビューではない。

各Docker command直前に制約を確認し、準備待機後の失効を見逃さない。新規資源のsubmission記録は既存順序を維持し、制約拒否後もその記録と取得済み資源を同じcleanupへ渡す。制約内からの取消も再確認し、Provider開始前に停止した場合は開始済みと報告しない。固定の停止理由をController所有の結果検証へ追加し、一般Task／Boolean Probeの両利用側へ同じ投影で伝播する。制約未指定の通常利用は既存挙動を維持する。公開契約Revisionは23とし、CLIへ承認boolや署名省略flagは追加していない。

この接続点では、正常な制約通過、全9command直前拒否、例外・非Boolean・Promise・非同期・Proxy、既存Authority不成立、非同期準備中の期限切れ・取消・Identity差、起動時単回消費、制約内取消、cleanup不明を検査する。commandと資源観測は試験用実装を用い、同じController状態機械と制約moduleを結合している。実Docker、実Provider、真正な開発session、別Root native、別process Recoveryの実測とは区別する。

残る開発実測sessionの開始では、既存consoleの取得・入力・回収処理を共有できるが、Task内部の永続的な外部送信同意へ開発実行元の信頼を混ぜない。現在のRuntimeにはチャット承認を認証済みイベントとして取り込む接続がないため、固定候補・2Task・総8 CLI・最大1時間へ結合した一回の実行開始確認が必要である。これは今回の実装方針の再承認ではなく、将来の実測開始時の対象結合であり、まだ画面表示や入力要求は行っていない。確認後は同一processの私有sessionを再利用し、各stageで再入力しない。Task／Provider Authority、Home・Runtime State・Candidate Store、Docker Recovery、外部送信同意の観測束へ明示伝播する残件は親Coordinatorが引き続き所有する。自動取得するglobal開発mode、旧manifest混入、isolated factoryの実Adapter転用は採用しない。

この差分ではController／実測制約の関連試験60件、Coordinator全試験1,266件が合格し、失敗・取消・skipは0だった。両型検査、変更sourceのBiome、命名契約7件および既存の設計対応検査も合格した。全Repository Checkerは365文書・2,225リンク・687アンカーでError 0／Warning 0だった。試験一時物はRepository-local `.crdd/dogfooding`へ限定し、実Provider、鍵、署名、追加購入、OS設定変更は実行していない。

最終のArchitecture／Security、Test／UX、Document／Gap／Impactの独立レビュー・監査は、既定方針どおり接続、E2Eと実務収束後に行う。この途中変更ではその監査を実行せず、準拠基準、一般工程、Release判断または管理対象依存を変更しないため、それらの採用監査を別途追加しない。

全残件と最新固定改訂版の監査を閉じた後、人間の決定権限者がv0.18.0への統合、Issue処置およびReleaseを判断する。現在の限定実測契約の実装について追加の人間判断は必要ない。実装完了、実測完了、最終統合またはRelease済みとは扱わない。

2026-08-31、基準`d4aed4b`から、承認済み限定実測のsession、人間確認、実Operation／Repository結合、Task／Provider Authority、Home／Runtime State／Candidate Store、外部送信同意、Docker Recovery、起動制約および結果公開へ同じ許可を接続した。正式署名の通常Task入口は変更せず、開発版を署名済みとするflagや、試験用factoryの本番転用は追加していない。共有Task parserで確認前に入力を固定し、2Taskを各一回、総8回までの実行呼出しと一時間の上限を強制する。Task状態機械、権限発行者および復旧台帳は既存実装を共有する。

着手前の読み取り専用確認で、候補保存のGCが起動時以外にも走ること、期限切れ後のcleanupへ新規実行用contextを流用すると復旧不能になることを確認し、両者を計画へ統合した。限定実測では既存期限切れ候補のGCを無効にし、今回作成した候補のIDをStore自身が作成時点で登録する。期限・取消後のcleanupにはRoot初期化不可の読取り専用native観測contextだけを渡し、対象実体が置換された場合やprocess不明時は停止する。実体変更時にcleanupまで成功したとは報告しない。

新しい比較入口は2Taskを直列実行し、自動Task再試行や枠補充を行わない。回収不明・手動Recovery・process再起動要求では次Taskを開始せずsessionを失効する。入力と結果は検証したRepository Root直下の`.crdd/dogfooding`へ限定し、秘密値、署名省略値または承認boolを入力設定へ保存しない。時間はRuntime結果までの経過として記録し、人間受入までの時間や品質改善率へ読み替えない。

中間確認ではCoordinator全1,296試験が合格した。失敗していた既存native環境不成立fixtureは依存moduleの追加に追従していなかったため、通常署名経路の環境不成立という試験範囲を保ってmock境界を更新した。別途、現在実装の書いたreceipt失敗とactive pointer残存の2状態を、既存署名配布`a619545`内のRecovery実装が別processで読み、Runtime State・Host Root・Host markerの残存0まで回復した。これは実Filesystemと既存Recovery処理の互換性確認であり、native保護観測や実Docker操作には試験用観測を使用している。開発sessionそのものは永続化・再開していない。

この時点の残件は、最終の機械確認、固定した開発配布からの一回の本人確認、別Rootの署名済みnativeによる実保護観測、承認済み2Taskの実Provider比較である。実比較の成否・所要時間・呼出し数・cleanup結果を取得してから、既定の実務ドッグフーディングと最終一括監査へ戻る。途中の試験合格を実比較完了やRelease成立として扱わない。

同日の最終source確認ではCoordinator全1,297試験が合格し、失敗・取消・skip 0だった。型検査2系統、変更sourceのBiome確認、命名契約7件、既存の設計対応検査（9資源・20状態・21遷移・10不変条件・10検証接続）も合格した。全Repository Checkerは365文書・2,227リンク・687アンカーでError 0／Warning 0。開発sessionの追加検証を既存の機械可読Task Traceへ無条件に算入していない。試験tokenの本番Task・Home・Store・Runtime State拒否も確認した。正式な独立レビュー・監査は未実施であり、実比較と実務収束後に最新固定版で行う。

<a id="development-comparison-c95eb91"></a>

### 固定開発版による2Task比較結果（2026-08-31）

承認済み2Taskの実比較は完了した。実務自己適用へ戻るために必要だった「正式鍵を使わず、固定開発ソースと別Rootの署名済みnativeを結合して実Providerを動かす」経路が、この対象で成立した。通常利用の署名条件、権限、外部送信、隔離またはcleanupを解除したものではない。

| 観測項目 | Codex実装→Claudeレビュー | Claude実装→Codexレビュー |
|---|---|---|
| Task開始から結果・候補破棄まで | 448,841.0592 ms（約7分29秒） | 451,244.4714 ms（約7分31秒） |
| 実効モデル・推論・速度 | GPT-5.5 low→Opus medium、通常速度 | Opus low→GPT-5.5 medium、通常速度 |
| 結果／独立Reviewer | 完了／承認、指摘0 | 完了／承認、指摘0 |
| 是正／Task再試行 | 0／0 | 0／0 |
| 外部送信許可 | 初期同意を再利用 | 初期同意を再利用 |
| 候補／cleanup | 今回の候補を破棄、確認済み | 今回の候補を破棄、確認済み |
| 手動復旧／process再起動／正本変更 | 不要／不要／なし | 不要／不要／なし |

- 対象はqual-lab/CRDD、Git Object Format `sha1`、Commit `c95eb912f09c374cd1d5af21a334eb691bdccd2a`、Tree `10786bf7e3ac1b0f02b2d57a012c5f33bc889bd8`。実行前と実行中の親による確認ではworktree clean。開発session自身が開始時および各保護対象の処理前に同じRepository／配布実体を再照合した。実行後も親がcleanを確認してから、この記録編集を開始した。
- 開発配布のpackage SHA-256は`8d4d928ece8b21484e5d9508d28b5f860847366c2452c20856b7c67d2e574f6e`。nativeは署名済み`a619545`、Release Sequence `2026083005`、manifest SHA-256 `23f917aa8b586b432e3d30051db803f0f80222f3f50c4af3de48e25bc7a884fe`を別Rootから使用した。実行環境はWindows、Node.js 24.19.0。その他の成果物Identityは下記JSONに保持する。
- 実行は、固定開発配布内の`tools/coordinator/scripts/measure-development-providers.ts`を検証済みNode絶対Pathから起動した。設定はRepository直下の`.crdd/dogfooding/development-measurement-request.json`。二つのTaskは同じ保存境界規則を日本語の3項目へ要約し、検証用text一つだけを変更する。読取り・変更投影と完全なTask指示は下記JSONに保存した。
- 初回の開始確認は入力期限超過で`providerEffectIssued: false`のまま終了した。同じ固定入力・元の期限を保持して再起動し、人間の入力後に二つのTaskを実行した。実Taskを再試行したものではない。実行結果の保存時刻は2026-08-31 00:31:49 JST。正確なTask別開始時刻・終了時刻は記録しておらず、経過時間だけを観測した。
- 許可上限8回に対してProvider CLI呼出しは計4回、2Taskとも終了記録済み。最後の`stopReason: cancelled`は比較入口の`finally`によるsession失効であり、Task取消や失敗ではない。CLI内のturn数・API request数・token・quota消費量とは区別する。
- [入力投影・完全な公開結果・追加の読取り計測](./Evidence/260831-0038_development-provider-comparison-02.json)のSHA-256は`a957bed5fc9a75278289b60d3875747e27b3d811cbf412fa2182bd4c5c781203`。原結果JSONのSHA-256は`edacef2d9d32c5638ff331bcb7cdb0301d99608cabe7f9d3bc4e8cc1d6a41ae5`。原入力・原結果はignored `.crdd/dogfooding`に保持し、Providerの生出力・秘密値はEvidenceへ保存しない。Consoleの選定表示は独立した原ログとして保存しておらず、公開結果中の選定理由を保持した。

両経路各一回のため、2.4秒の差をProviderの優劣と判定しない。固定Linux環境の互換性選定によりCodexの実効モデルはGPT-5.5であり、Sol自体の比較ではない。両TaskでClaudeの作業回数上限による停止は起きなかったが、実turn数は未観測であるため上限問題一般の解消証明ではない。候補本文は検証後に破棄しており、公開結果の独立Reviewer承認を記録する一方、このEvidenceだけから内容を再レビューすることはできない。機密値不存在の完全証明、人間受入時間、Runtime全体の品質改善率も主張しない。

#### 時間内訳の不足と次の対応

比較後に同じ固定配布の読取りobserverだけを3回ずつ測定した。Repository Identityは15.1～25.6 ms、開発配布の全体照合は298.2～338.1 ms、署名済みnative配布の照合は739.2～993.5 msだった。native／Provider子Process、Dockerまたは外部送信は発生させていない。計測コードと全結果は上記JSONに保持する。

`development-measurement-session.ts`の新規処理確認、native context取得、呼出し予約・消費等は同じ配布照合を繰り返す。そのため共通検証時間は調査候補となるが、後日の単体計測を元実行へ掛け合わせて内訳を推定しない。元実行には実呼出し回数と段階別時間がないため、約7分半の主因は未特定である。

| 後続対象 | 担当・再確認契機 | 保持条件・完了条件 |
|---|---|---|
| 実行時間の内訳と進行表示 | Runtime保守。次の実務比較を行う前 | 既存Taskの準備、実装、レビュー、結果検証、cleanupと配布照合について、秘密・Task本文を含まない時間と回数を観測可能にする。停止理由・結果公開・取消を変えず、計測有無で安全判定が変わらないことを試験する。実測前にキャッシュや検査省略を採用しない |
| 開始確認の期限超過 | Runtime保守。次の対話入口UX確認時 | 今回一回発生。入力できる状態と待機期限を人間が把握できる表示・起動順を確認する。承認自動入力、期限の無断延長、許可の再生成で回避しない |
| 実務自己適用・有用性評価 | 親Coordinator。上記の計測不足を処置した後 | 既存の[旧参照][有用性評価](../../../01_Discovery/Analysis/EXP-000004/exploration.md)へ結果を接続し、採用可能な成果、人間負荷、不要な往復、Provider利用集中を評価する。今回の2Task成功だけで全件完了にしない |

新しいCHG、追加の実Provider再試行、Release鍵入力、Docker修復または無関係な候補清掃は行っていない。正式な独立レビュー・監査は既定どおり実務収束後の最新固定版へまとめる。今回の記録更新自体に追加の人間判断は必要ない。

### 比較の時間内訳と進行表示（2026-08-31）

基準`716dc90`から、上記比較で判定できなかった時間内訳を取得する実装を同じCHGで追加した。分類は既存の限定実測に対する観測機能の追加であり、通常署名Task、権限、上限、同意、隔離または復旧の意味変更ではない。着手前の読み取り専用確認で、Authority時計と計測時計の分離、初回・反復・cleanupのobserver母集団、区間時間と内包する照合時間の二重計上防止、表示失敗の隔離を計画へ反映した。

既存Task状態の通知を受動計測へ接続し、最初の通知までの予約処理、各状態の滞在時間、Runtime結果後の今回候補の破棄までを観測する。開発Taskの外側へ`executionTiming`、比較入口revision 2へ例外時の`incompleteTaskTiming`を追加した。通常署名Taskの結果Schemaは維持する。Taskを開始できず計測対象がない場合や不正時計では、不明を0として埋めない。sessionの全Identity検査を同期ラッパで数え、最終inspectの検査を含む回数・累積時間を返す。実体照合のcache化、省略、並替えは行っていない。

進行表示は開発入口内部の固定日本語文だけを最大32回、各256 bytes以下で出す。新しいtimer、listener、任意caller callbackまたは資源台帳は設けない。書込み失敗・不足byteでは追加表示を止め、診断上の表示不成立を残す。同期stderrが遅い場合の実時間への影響は残り、時間や表示から実行権限・cleanup成立を推定しない。

計測単体、既存sessionの初回・反復・cleanup観測計数、比較入口の途中例外、Taskの正常・是正・業務失敗・取消・cleanup不明を検証対象にした。時計例外・NaN・逆行と表示例外・不足書込みを注入しても、元observerの戻り値・例外およびTask結果・Effect回数が変わらないことを照合する。実子Processでは固定表示のUTF-8 byteを確認する。Windowsで`closeSync(2)`を呼ぶだけでは期待した書込み失敗を再現できなかったため、それを閉鎖stderr検証済みとは扱わない。表示失敗の決定論的注入と実UTF-8表示は別の確認であり、実出力先の閉鎖・滞留試験は未検証として保持する。

最初の全試験は親がRepository Rootから実行したため、package Directoryを前提とする既存CLI／fixture試験がPath不成立となった。製品回帰や合格へ読み替えず、正しい`tools/coordinator`から全体を再実行する。中間の関連174件は合格済み。型検査2系統、変更sourceのBiome、命名契約7件および既存設計対応検査も合格した。

正しいpackage Directoryからの最終全試験は1,311件合格、失敗・取消・skip 0、127,914.8669 msだった。実行はNode.js 24.19.0、`node --test --test-reporter=spec --test-reporter-destination=../../.crdd/dogfooding/development-timing-full-tests.log tests/*.test.ts`、試験一時RootはRepository直下の`.crdd/dogfooding`。完全ログのSHA-256は`f0b56deaa8fac9f6f829987aef547f329204bb89064367e0729754aa17d842f2`。全体Checkerは365文書・2,232リンク・689アンカー、Error 0／Warning 0だった。先行する並行実行では変更していない履歴の同一性照合が失敗したが、同じ差分の単独再実行では15件すべて照合できた。原因は未特定であり、親Coordinatorは再発時にGit観測失敗と内容不一致を区別する診断をChecker保守で検討する。過去Evidenceの書換えや照合省略では対処しない。

受動計測module単体のNode組込みcoverageはline 98.79%、branch 96.15%、function 90.00%だった。既定目標100%に対し、実書込み例外のcatchと親process内で未到達の既定時計経路等が残る。表示失敗注入および実子ProcessのUTF-8表示を代替確認として保持するが、実出力先の閉鎖・滞留は未検証であり、100%や全OS条件の成立を主張しない。担当はRuntime保守、再確認契機は次の対話出力境界の検証。未達の最終評価は完成監査へ引き継ぐ。

次の実務実測では段階別の時間とIdentity再検査時間を取得し、以前の7分半を後付けで分解しない。今回の実装だけで高速化済み、有用性評価完了または実Provider検証済みとは扱わない。正式な独立レビュー・監査は既定の実務収束後に行う。追加のProvider利用や新しい実測許可の自動発行は行っていない。

<a id="development-comparison-848877c"></a>

### 時間内訳の実測と改善要否の分析（2026-08-31）

**結論：計測追加後も2件は完了し、実体照合の反復は性能改善の優先候補となった。ただし照合省略やcache導入を採用したわけではない。** 今回の範囲は既存結果の記録と読取り専用の原因・改善候補分析であり、Runtime実装、権限、期限、上限、署名条件を変更しない。記録と算術はセルフチェックと全体Checkerで確認し、正式な独立レビュー・監査は既定の実務収束後へ接続する。新たな機能・準拠規則・Release判断を行わないため、それらの監査を今回別立てでは起動しない。

| 観測項目 | Codex実装→Claudeレビュー | Claude実装→Codexレビュー |
|---|---|---|
| 前回／今回のTask経過時間 | 448.841秒／372.703秒 | 451.244秒／364.665秒 |
| 観測された短縮（因果的効果ではない） | 76.138秒（17.0%） | 86.580秒（19.2%） |
| 実装段階（準備・回収を含む） | 142.926秒 | 141.099秒 |
| レビュー段階（準備・回収を含む） | 137.439秒 | 131.011秒 |
| その他のTask内区間合計 | 92.337秒 | 92.555秒 |
| 結果・品質の観測範囲 | 完了、Reviewer承認・指摘0、是正0 | 完了、Reviewer承認・指摘0、是正0 |
| 候補・復旧 | 候補破棄、cleanup確認済み、手動復旧不要 | 候補破棄、cleanup確認済み、手動復旧不要 |

Task合計は737.368秒（約12分17秒）。セッションの実体照合は343回、累計525.375秒、平均1.532秒／回だった。これは各Task区間に内包される処理を含み、初期確認前・Task間・最終inspectも含む別の測定窓である。Task時間へ加算せず、正確なTask別占有率、削減可能時間またはAI推論時間へ換算しない。Task側の`executionTiming.identityObservation`の0は別の計測器でIdentity観測を担当していないためであり、検査0回の意味ではない。セッション値は`invocationAccounting.identityObservation`を使用する。

2件の指示・読取り投影・変更投影は前回Evidenceの`tasks`と完全一致した。実効モデルは前回同様GPT-5.5 low→Opus medium、Opus low→GPT-5.5 medium、通常速度。各ProviderのCLIは実装・レビュー各一回、計4回、Task再試行なし。API key／従量APIへのfallback・追加購入・Release秘密鍵入力はなし。両版各経路一回であり、今回の変更は観測機能だけなので、17～19%を変更の改善効果と主張しない。Provider応答の変動、OS負荷、Filesystem cache等を統制しておらず、前回の段階別時間もない。Direct実行との比較、人間実作業時間、実turn／token／quota量、後工程品質は未測定である。

#### 根拠と再現境界

- 対象Commit `848877c2ff818a99d1c455bfee751fd8c5135902`、Tree `be218084257cee19793de11289eab68b5f8df598`、Object Format `sha1`。準備前、実行後および今回編集前にworktree cleanを観測した。Runtimeは実行中の同一性を自身で再照合した。これはGit外のOS／Provider状態を固定したという主張ではない。
- 開発package SHA-256 `97c721145175a7696bd44c94333b55750bbd42bd46097e436322c79e71de0f95`。別Rootのnative配布は前回と同じ署名済み`a619545`、manifest SHA-256 `23f917aa8b586b432e3d30051db803f0f80222f3f50c4af3de48e25bc7a884fe`。Windows、Node.js 24.19.0、固定配布内`tools/coordinator/scripts/measure-development-providers.ts`を検証済みNode絶対Pathから起動した。
- 配布作成は`git -c core.autocrlf=false archive --format=tar --output=<Repository-local archive> 848877c2ff818a99d1c455bfee751fd8c5135902`とし、Repository直下`.crdd/e2e-distributions`の専用Rootへ展開した。最初のarchiveでは改行変換により757ファイルがBlobと不一致となり、Provider開始前に拒否された。Git設定全体は変更せず、archive commandだけで変換を止めて再観測を通した。これはRuntime検査の緩和ではなく配布生成条件の是正である。
- 最初の確認待ちはtimeout、`providerEffectIssued: false`で終了。次の開始試行は同じ版・2Taskを再観測し、最大1時間の新しい開始期限を設定した。失効済みCapabilityの再利用、実Task再試行または許可上限の補充はしていない。貼付Consoleには確認コード一致の表示があり、人間は「さっき入れたコードかもしれない」と説明した。入力主体・時刻の独立証明はなく、保存結果から推定しない。追加送信の初期同意は両Taskとも再利用された。
- 保存結果の時刻は2026-08-31 01:17:32 JST、Consoleの`MEASUREMENT_EXIT=0`、保存JSONの`status=completed`。正確なTask別開始・終了時刻は未記録。今回の候補は破棄済みのため本文の再レビューはできない。
- [入力・完全な公開結果・比較計算・制限](./Evidence/260831-0038_development-provider-comparison-01.json)のSHA-256は`0d7f630f30a90889cb475f8060b3e463a296c625c6cf133ad84a9372d1e9fde2`。原結果SHA-256は`65733445da8ab4e6dd9e8162f4b5f66af48908e586ff643b8834033f87191e73`、入力SHA-256は`b4d5e6e114462e8f1da3d61c3f98ec101711fdbac34e9dd598dd30296760e153`。原結果・入力はignored `.crdd/dogfooding`に保持し、Provider生出力・CredentialはEvidenceへ含めない。過去Evidenceは変更しない。

#### 実体照合の発生箇所と改善判断

`development-measurement-session.ts`の`observeProduction`は、Repositoryの前後観測、開発配布の照合、別Rootの署名済みnative配布の照合を一組にする。計測の直接入口は初回request、`observe(session)`、cleanup専用の`borrowNativeObservation`の3箇所。次の利用側が同じ全体観測へ到達する。343回の内訳を識別するタグは今回取得していないため、利用側ごとの件数・削減量を捏造しない。

| 発生する境界・利用側 | 確認できた構造 | 改善判断と保持条件 |
|---|---|---|
| 開始確認前後、Task列挙・予約・Operation結合 | `request`、`tasks`、`reserveTask`、`bindOperation`が全体観測を行う | 人間待機・非同期待機の前後を一回にまとめない。Taskの同一性と新規実行権限を保持する |
| 新規処理・Authority・同意・候補保存・Docker Recovery | `checkNewWork`から全体観測。`local-personal-authority-runtime.ts`、`external-send-consent-runtime.ts`、`candidate-bundle-store.ts`、`docker-recovery-runtime-internal.ts`へ接続 | 状態確認とFilesystem全走査の責務が密結合している。同じ検証済み操作内で証拠を共有できるか検討するが、取消・期限・権限・対象の最新性の確認は毎回保持する |
| Provider Home／Runtime State／Candidate Storeのnative観測 | 二つのWindows Adapterは、context借用時の全体観測に続きnative配布を自ら再照合し、子Process後にもcontextを再観測する | **第一候補：同じ観測操作内の重複native配布検証の責務を一つの所有者へ集約する設計**。子Process前後のartifact一致、Root保護、nonce、応答、終了確認は残す。現時点で削除可能と確定した検査はない |
| Docker command予約・起動直前 | `beginInvocation`の予約、通常commandの制約、`start_provider_attached`のconsumeで全体観測 | Effect境界なので一律削減しない。待機後の差替え、取消、期限、単回消費を拒否することが必須 |
| cleanup専用context | 失効後も新規初期化不可の読取り専用観測を行う | 新規実行用のcache・期限判定へ統合しない。cleanupの所有・対象同一性・回収不明を維持する |
| 各一組の内部走査 | 開発packageは前後2回と全体Tree、nativeはpackage検証前後・全体Tree・artifact結合を確認 | 第二候補：同じ安定したbyte観測からpackage／Tree等の複数digestを導出する。前後検査を消す変更とは分け、内容変更・追加削除・置換検出を保持する |
| 最終診断`inspect` | session取消後でも最後に全体観測を一回実行する | 診断snapshotと最新性検査の責務分離候補。ただし削減効果は小さく、全体525秒の説明にはならない |

上記native Adapter自身の追加照合はsession計測343回の外側にも存在する。343回を全Runtimeの照合総回数とは扱わない。単一native観測では、session経由の前後2組に加えAdapter内のnative検証があることはコードから確認できるが、全実測への寄与は未分解である。

TTL／Task全期間のキャッシュ、変更時刻だけの判定、署名・Hash・Effect直前確認の省略は推奨しない。同じ同期処理であることだけでは、別ProcessによるFilesystem変更を排除できないため、同一操作内共有も自動的に安全とはしない。採用前には検証済み対象・保有handle・有効範囲・一回消費・失効・再観測条件を設計し、偽造した観測結果を受理しないことを確認する。今回の結論は「重複検証の集約を優先して設計する価値がある」であり、「343回を一定数へ削減してよい」ではない。

| 後続対応 | 担当・契機 | 完了条件・保留影響 |
|---|---|---|
| 重複native検証の所有者集約の設計 | Runtime保守。次の性能改善着手前 | 全利用側と正常・拒否・待機中の差替え・取消・期限・cleanupを照合。古い観測・別Root・別Operation・二重使用を拒否する自動試験を先に定め、独立確認後に採用判断。保留中は現在の安全判定を維持するが時間負担は残る |
| 計測表示の誤読防止 | Runtime保守。次の計測契約更新時 | Task側Identityの0を未計測と区別し、必要なら呼出し元の閉集合別に観測。既存値を書換えて今回実測の内訳を後付けしない |
| 準備・入力案内のUX | 親Coordinator／Runtime保守。次の実測入口準備時 | archiveの改行条件を固定し、完了結果確認前に再入力を案内しない。入力timeoutは実Provider失敗・課金消費と区別する |
| 有用性全体の評価 | 親Coordinator。実務自己適用の継続時 | [旧参照][有用性評価](../../../01_Discovery/Analysis/EXP-000004/exploration.md)に沿って人間負荷・採用可能な成果・品質・利用分散を評価。今回の記録だけで全体完了にしない |

今回の記録・分析に追加の人間判断は必要ない。Runtimeの削減実装、再実測、追加Provider送信、Docker修復、署名またはReleaseは行っていない。

### 同一native観測内の重複検証の集約（2026-08-31）

前節の第一候補について、人間の一括実行承認を受け、既存CHG内の性能是正として実装する。対象は限定開発実測のsessionと二つのWindows Adapterだけである。通常署名CLI、native配布自体、外部送信許可、期限、呼出し上限、永続形式、Release判断は変更しない。着手前は親の全利用側照合と読み取り専用の独立確認を行い、検証削減の範囲と保持条件を確認した。これは完成後の監査ではなく、正式な独立レビュー・監査は実務収束後の一括確認へ接続する。

採用した設計は[当時の限定実測の設計](https://github.com/qual-lab/CRDD/blob/799e36809668eb733b3a6763acf1dbfbbd6fb248/tools/coordinator/architecture/README.md#development-provider-measurement)に記録した。新しい本番観測の検証結果を同じIdentity objectへ私有に結合し、Adapterの即時利用へ渡す。各借用の実体・許可確認、子Process前後のartifact検査、終了後の新規再観測を保持し、Adapterだけが重ねていた全体native検証1回を除く。許可範囲digestへ検証結果を混入させない。TTL／Task全期間cache、変更時刻だけの判定、署名・Hash検査の省略は不採用とした。OSの並行改変を完全排除する新しい保証や、検証結果を後続Taskへ持ち越すCapabilityは追加しない。

6利用形態×14条件の本番session→Adapter結合試験84件と、既存session契約試験19件、計103件が合格した。取消・期限切れ後の所有cleanup読取りは成立し、初期化と新規処理は拒否する。差替え・観測失敗・環境不成立・不正contextでは権限を返さず、起動後不一致は回収不明を維持する。試験はOS／Process観測を代替しているため、これだけで実測の成功・所要時間改善を主張しない。

最終編集版でRuntime全体1,395試験、命名契約7試験、production／test両方の型検査、変更4ファイルのBiome検査が合格した。全体試験は正常・異常の既存接続を含むが、全状態の不存在証明とは扱わない。途中の命名契約で追加試験のboolean変数名1箇所が拒否されたため`shouldReturnCandidate`へ是正し、全体試験を再実行した。文書・参照の全体Checker確認後に開発版をCommit固定し、前回と同じ2件の実測で効果と安全条件を評価する。実測結果と最終一括監査は未完了であり、Release秘密鍵の再入力・native再署名は行わない。

人間から共有された中間有用性評価は、再試行を増やさず両経路が成立したことと、照合コストが改善候補である点で今回の観測と整合する。ただし「Review Loop 0」ではなくレビュー1回・追加是正0回と表し、Reviewer承認を人間の最終受入やRepository横断品質へ昇格しない。約140秒／約130秒の段階には起動準備・回収も含まれ、モデル単体時間ではない。343回の照合は別実験ではなく同じ比較セッションの別の測定窓である。追加往復がないことだけでは複数Agent化自体の遅延が小さいとは証明できず、人間の実作業時間・直接実行との比較・後工程品質も未測定である。初回成立率は既存の有用性評価へ接続し、標本数10～20件や70～80%を新たな合格条件にはしない。これらは次の実務自己適用で親Coordinatorが測定・評価する残件であり、性能是正だけでは完了としない。

<a id="development-comparison-799e368"></a>

### 重複検証集約後の実測結果（2026-08-31）

**同じ2件は完了したが、高速化は確認できなかった。** 前節の実装をCommit `799e36809668eb733b3a6763acf1dbfbbd6fb248`、Tree `72496b82379856096ad546e61e22b9ff2481dfc0`へ固定して比較した。両件ともレビュー1回・指摘0・追加是正0・Task再試行0で、候補は破棄済み、cleanup確認済み、手動復旧・Process再起動は不要だった。CLI実行は計4回。通常のRepository本文変更、API key／従量APIへのfallback、追加購入、Release秘密鍵入力は行っていない。

| 観測項目 | Codex実装→Claudeレビュー | Claude実装→Codexレビュー |
|---|---|---|
| 前回のTask経過時間 | 372.703秒 | 364.665秒 |
| 今回のTask経過時間 | 507.067秒 | 488.578秒 |
| 増加 | 134.363秒（36.1%） | 123.913秒（34.0%） |
| 実装段階（準備・回収を含む） | 187.817秒 | 179.042秒 |
| レビュー段階（準備・回収を含む） | 186.527秒 | 178.180秒 |
| その他のTask内区間合計 | 132.722秒 | 131.355秒 |

Task合計は前回737.368秒から995.644秒（約16分36秒）へ増加した。session実体照合は同じ343回、累計525.375秒から847.635秒、平均1.532秒から2.471秒へ増加した。今回除いたAdapter内の重複検証はこの343回の外側にも存在するため、343回が減らないことだけで実装が無効とは判断しない。一方、自動試験で検証回数3回から2回への減少を確認できたことを、所要時間の改善実証へ読み替えない。sessionとTaskは測定窓が異なり、累計照合時間をTask時間へ加算しない。

入力の2件、読取り・変更投影、native配布、およびモデル選定通知は前回と一致した。実効モデルはGPT-5.5 low→Opus medium、Opus low→GPT-5.5 medium、通常速度。各経路一回でOS負荷・Filesystem cache・Provider応答を統制していないため、遅延の原因を今回のコードだけへ帰属できない。人間の実作業時間、実turn／token／quota、直接実行との比較、後工程品質は未測定である。

追加Provider消費なしの読取り専用比較では、旧版・新版の配布検証を交互に各3回実行した。対象verifierのファイルbytesは同一で、旧版のsource＋native検証は2.060～2.381秒、新版は2.008～2.521秒、全件candidateだった。両方で時間を要することは観測したが、少数・cache未統制かつRepository／権限／Adapter／Provider／cleanupを含まない比較であり、OS起因の証明や実Taskの性能比較にはしない。

#### 根拠と後続対応

- [公開入力・結果・比較計算・読取り専用比較](./Evidence/260831-0038_development-provider-comparison.json)のSHA-256は`05cc20e065540455450b266819c09b0128badf43010c6c01fc4a570bb3cd53cb`。原結果SHA-256は`25eeb7b9d9960eb1f43559459b73ee4ac18ccd5bcd740cc4355ccd094ce9928f`、入力SHA-256は`b7dac94da97a8d5b693a0fab0e239f3c85dd981249c2d427e7ff31450b2bc213`。過去Evidenceは変更しない。
- 開発package SHA-256は`e1909f08e7256c3e01467d0eabb85320e1c1308f0514abcd24621f455b5d2330`。前回と同じ署名済みnative `a619545`を再利用し、Node.js 24.19.0で実行した。保存JSONは2026-08-31 02:11:51.915 JSTに完了結果を保持し、その後Node終了を確認した。正確なProcess終了コードは取得していない。
- 開発版固定前の全Runtime試験1,395件、命名契約7件、型検査2系統、変更sourceのBiomeが合格済み。全体試験ログSHA-256は`5c5cbe0363bcf265eba03d96d9490ff7ff2145527e5a5bcab840a7f426887352`。今回の記録追加は実装を変更しないため、結果の原本照合・算術確認と全体Checkerを実行する。
- 次版の検討材料は[旧参照][Discoveryの既存候補](../../../01_Discovery/Analysis/EXP-000013/exploration.md)とCHG-000055から追跡する。呼出し元別計測と共有単位の設計は未採用であり、遅延を理由にTTL cacheや検証省略を追加しない。
- 担当は親Coordinator／Runtime保守。次の実務自己適用では所要時間と人間負荷を含む有用性を評価し、現行必須条件を維持する。実務収束後の独立レビュー・完成監査、最終Release判断は未完了。今回の性能評価を成功扱いにせず、現在の完了・安全判断を変える根拠が出た場合は将来候補より先に現行是正へ戻す。

## Docker修復の終了履歴と再ログオンの是正（2026-08-31）

固定候補`ee26ff1`の正式復旧試験はDocker Engine停止により未完了。その後、承認された専用修復入口は`docker_desktop_repair_inventory_unknown`で停止し、Process／Filesystem処置を発行しなかった。既存の終了履歴について、署名3件、安定したユーザー識別、保護Root、Policy、退避物の実体は一致し、ログオン単位のHashだけが不一致であることを読取り診断で確認した。

終了履歴の読取りに現在ログオン一致まで要求していた実装を、[設計](../../../06_Architecture/Details/coordinator/01_Architecture.md#22-docker-desktop最終復旧時の起動環境)に従って是正する。通常の終了記録と明示引継ぎ・終了済み記録を対象とし、未終了記録の権限は引き継がない。元の履歴・署名配布物・OS状態は書き換えず、新規操作には現在境界を使う。新しいCHGへ分離せず、本変更の復旧契約の是正として扱う。

修正前に再ログオン後の肯定試験が失敗することを再現し、修正後はStoreとRuntimeの関連試験82件が成功した。実機の同じ終了履歴に対する読取り比較も、旧処理`unknown`、修正処理`verified`・終了操作1件となった。この確認はDocker復旧の実行、正式署名E2E、独立完成監査またはRelease完了ではない。残件は同じ完成Gateへ接続し、開発中の鍵入力は要求しない。

追加の反例では、連鎖Hashと引継ぎ・終了receiptの参照Hashを整合させ、途中recordのログオンHashだけ異なる場合も拒否することを確認した。通常終了3状態、未終了の拒否、新ログオンでの新規記録、実StoreからRuntimeの終了表示までを確認した限定独立レビューは指摘0件。Coordinator全体試験はpackage配下からの実行で成功した。先行するRepository Rootからの誤起動によるCLI参照失敗は成功結果に算入しない。起動場所を規定した検証入口の使用が必要であり、任意の作業Directoryで全試験が成立するという主張はしない。

## Docker起動前のOS環境取得の是正（2026-08-31）

署名候補`109b33f`では過去の終了履歴検証を通過し、承認済み修復でDocker停止・退避を確認した。しかし`docker_desktop_restart_unconfirmed`で停止し、今回ID `docker-desktop-repair.f8d393f1de388670efd7b9da52ad3d57`の耐久台帳はlauncherを`not_issued`と記録した。退避物と記録は保持し、削除・Provider送信・追加修復を実行していない。Docker Engineは未起動であり、正式E2Eは未完了。

読取り専用の実OS試験では、production helper環境の空`SYSTEMDRIVE`により`FOLDERID_ProgramData`が相対Pathを返し、実体一致確認で停止することを再現した。同じ環境の一変数だけをOS確認済みdriveへ置換すると絶対Pathと実体の一致が成立した。親の環境継承や固定Pathで回避せず、Docker専用helperとnative launcherの二段でOS由来driveを渡す是正とする。他用途の環境、既知フォルダー検証、署名・権限・回復契約は変更しない。

既存の環境Hash一致試験は中間helperの必須OS文脈を確認せず、子側のcanonicalize比較も相対Pathを絶対化して不足を隠していた。非C drive・相対／UNC拒否、親値偽装、実子のneutral保持、既知フォルダー取得時点の絶対Path性を回帰確認へ追加する。工程強化への学び候補は「最終出力だけでなく中間実行環境の前提を確認し、正規化前に禁止入力を検証する」とし、本CHGの既存ドッグフーディングへ接続する。担当はRuntime保守。実修復の再開・終了、正式E2Eおよび完成監査が残り、読取り試験だけをDocker復旧成功としない。開発反復に追加署名や秘密入力は要求しない。

是正後の確認では、Coordinator全体の回帰試験、TypeScriptの実装・試験型検査、変更箇所のBiome、Runtime traceability確認が成功した。Rust workerは19件成功し、直接実行しない子試験1件も親試験から起動して成功した。Rust整形とClippyも成功。production helper用の実環境からRust試験実行物を起動し、同じ`CreateProcessW`経路で子の既知フォルダー取得・終了を10回連続確認した。これは今回の限定実測であり、恒久CI接続またはDocker本体の起動成功とは扱わない。全体Checkerは383文書・2,629リンク・876アンカーを確認し、error 0／warning 0。変更6ファイルを固定した限定独立安全レビューは指摘0件だった。正式配布反映と保持中の回復記録の処置を経て、未完了の実修復・E2Eへ戻る。

## 過去経緯（現在状態とは区別する）

以下は冒頭に累積していた記録を、本文・順序を変えず移したものである。現在の結果は[結論と現在状態](#1-結論と現在状態)を参照する。

2026-08-26時点で、署名済みCRDD Release Identity、Local PersonalのT1–T2境界、外部送信の対話承認、Claude Code Executor、Codex Independent Reviewer、Candidate検証・破棄およびHost／Docker cleanupを通る固定1経路を実測した。対象Commit `af76f555896d991edb88a6bc2f52b9865c6e9ac5`の正式Runnerは`RUNNER_EXIT=0`を返し、正規Repository、Candidate Store、Runtime State、Docker資源およびRunner Processの残存0を独立照合した。

後続の正式4経路実測では、RuntimeがCandidateの変更Pathを機械検証済みである一方、Git metadataを持たない独立Reviewerへ「唯一の変更Path」を重複証明させる責務衝突により、正しい固定Candidateにも是正要求が反復するGapを確認した。Reviewer Task Packetへ、開始RevisionとinventoryによるPath範囲はRuntimeが検証し、ReviewerはRead Projection上の候補内容・意味を独立確認する境界を明示した。Git metadata不在だけをFindingにせず、許可Path検証、Candidate内容確認および独立レビューのいずれも弱めない契約試験を追加した。次の実測ではReviewerの構造化Resultが不適合となったため、`approved`はFinding 0件、Findingが1件でもあれば`changes_requested`、非blockingな補足は`summary`という既存正規化規則をTask Packetへ明示し、矛盾Resultを成功へ補正しない契約試験を追加した。Docker Recoveryは表示された2件を依存順に回収し、現在在庫0を確認した。さらに次の実測ではExecutor、独立Reviewer、Candidate exact検証・破棄およびcleanupまで成立したが、正常完了Resultだけが`hostRecoveryId`を省略し、署名Runnerが`undefined`をRecovery不要の`null`へ推測補正せず停止した。正常・異常の公開ResultでRecovery 0件を同じ明示`null`へ固定し、production相当の正常完了試験でown field存在まで照合する。反復E2Eでは初回同意の実証と4経路収束を分離し、Route Matrix開始時の強制失効を廃止する。有効な永続同意は初回経路から再利用し、無い場合だけ一度確認し、後続経路はexact reuseを要求する。成功契約差はProvider本文、PathまたはCredentialではなく固定field識別子だけを返し、単一boolean停止の反復調査を避ける。再実測では同じReviewer Findingが是正後も反復したため、固定検証Taskの可視内容Reviewと、Signed Runnerが後段で行うexact UTF-8 byte／末尾LF検証を受入文上で分離した。Agentへ利用不能なbyte証明を要求せず、機械判定も弱めない。次の実測ではRuntimeが承認・永続化したCandidateに対し、Signed Runnerが公開Resultへ複製された`changedPaths` shapeをCandidate Bundleより先に重複判定して停止した。Executor申告とWorkspace差分の一致はRuntime内で、唯一のPath、entry、Hashおよびexact byteはCandidate Bundleで検証済みとなるため、複製投影をAuthorityとして再判定せず、Signed Runnerの最終GateをCandidate Bundleへ一本化する。再試行では独立Reviewerが是正後も承認しなかったため、受入文に残っていた「唯一の変更Path」という機械検証義務を、Reviewerが確認する指定Path上の可視markerと、Runtime／Signed Runnerが確認する他Path変更なしへ明示分離する。構造化Resultの後続停止を生出力なしで切り分けられるよう、入力、JSON、Claude Envelope、Executor shape、Reviewer shape、findingおよびdecision整合を固定理由へ分類し、一回是正後は過去Findingを再掲せず現在Candidateから再評価する契約を追加した。正式署名4経路の再実測は未完了である。

この成功はRuntime 1.0全体、4経路、失敗／取消Recovery、統合、ReleaseまたはT3–T4保証を意味しない。現在の本変更は、未リリースCHG統合による正本再構成と残る経路・Recovery・Release Gateのため`Reopened`である。

後続の現在候補では、両Front×両Executorの4経路、同一Provider例外理由、独立Reviewer、単一Active初期同意、4経路の完全一致Runnerおよび失敗／取消Recovery Matrixをproduction経路と同じ契約へ接続し、全機械試験を通過した。初期同意は全Policy Provider境界を表示し、現在Task／Revision／Scopeを非永続Previewへ分離し、選択ユーザー・保護Runtime State・Policy byteへ結合する。A→B→Aで古いAを復活させず、180日失効、明示取消、部分／破損pairの安全なAuthority除去および判定不能時の手動回復停止を固定した。この段階は正式署名4経路実測またはRuntime完成監査の完了をまだ意味しない。

開発中のSource修正とRelease鍵署名を交互に行う反復は廃止する。4経路、一般Task、独立Review、一回是正、CandidateおよびRecovery Matrixは、Release鍵、passphrase、実Provider送信またはRelease Authorityを使わない`development-e2e:verify`で継続確認する。正式署名E2Eは全機械確認後に凍結したRelease Candidateへ一度だけ適用する。一般利用者にはRelease鍵またはpassphraseを要求せず、公式Release担当者だけが新しい公式配布物の発行時に署名する。決定論的試験の成功を正式署名配布物や実Provider実測へ昇格しない。

設計と実装・試験の照合では、主Taskのcleanup DAG、Host／logical Home／Runtime State Lock順序、解放窓後の再照合、content＋commit sidecarの部分状態および結果公開条件が実装内へ分散し、設計状態を一次キーにした網羅性を再構成しにくいGapを確認した。Coordinator固有のReference Architectureを`tools/coordinator/architecture/`へ置いた。Architectureは公開CLIのsignal bindingを含む10資源を示し、現在の機械可読Task Traceはそのうち直接観測できる9資源、20状態、21遷移、10不変条件、10検証接続および70の状態別caseを固定する。安全なblocked terminal、cleanup確認済みのProcess再起動、Operation取得中、exact IDを持つRecovery、IDなしoperator transfer、循環しない一回是正状態列、Host cleanup後のRecovery、Stageごとのlogical Home lock解放、別InvocationのRecoveryおよび契約投影／実Filesystem・Process観測の境界を明示する。Process再起動はProcess scopeとし、同じProcessの別Operation由来のpoisonも全clean terminalから到達できる。Host cleanup後に結果とCandidateを公開済みの場合はそれらを保持し、現在Processからの次Effectだけを禁止する。専用Checkerはentityのexact shape、ID、参照、孤立、risk、operation／invocation terminal遷移、検証境界、一意な遷移×単一開始状態×区分、遷移結果、Provider／Host／cleanup別Effect観測、結果状態、観測資源の後条件、Architecture記載およびcase IDを含む実在試験を検査する。これは試験の実行結果や監査Passを自動証明せず、独立レビューと監査を代替しない。

同照合で、正式署名Route Matrix停止後にHost側`active-docker-task-v1.json`のexact contentだけが残りcommit sidecarが未作成となる、Host Effect前の到達可能状態を固定した。明示Recoveryは同一Lock内で、Host previous世代、全Docker submission不存在、完全一致base、完全commit済みpointerのschema／stable Home／operation name／Recovery ID／base hash、active bindingのschema／Recovery ID／base hash／operation nonce、active commit不存在を同時に確認した場合だけ当該contentをrollbackする。通常完了、通常receipt replay、crash receipt replay、Effect前rollbackおよびfresh crash recoveryの全削除経路は同じactive binding／pointer閉包を削除前に検査する。存在観測は`ENOENT`だけを不存在とし、削除後の権限拒否、共有競合、I/O失敗、非fileまたはsymlinkではanchor、EvidenceおよびRecovery IDを保持する。process killを実際にcontent rename直後へ注入した準正常試験、正常完了とEffect後Recoveryのmissing／partial／replacement試験、削除後観測不能試験およびactive／pointerの差を保持する異常試験をTraceへ接続した。実Host残存の処置と正式署名再実測は、更新配布物の固定後に行う。

固定候補`3cbca49`への独立Security、Test／UXおよびDocument／Gap監査は、下位Processがcleanup済みと報告しつつexact Docker Recovery IDと手動Recovery要求を返す形をTask境界が落とすこと、foreign Home bindingを持つblocked Recovery ID、通常Host cleanup入口のactive binding未確認、旧Host先行削除の実`active binding content-only`停止点、および新しいcleanup順序不変条件と実試験の接続不足を検出した。Task Runtime revision 22、Process Controller revision 16およびDocker Recovery revision 23では、cleanup・手動Recovery・exact IDを直交して伝播し、ID内Home bindingを現在planへ照合し、通常cleanupと明示Recoveryへ共通Docker閉包Gateを適用した。旧Host先行削除はHost begin receiptと全submissionがなく、base、pointer、Runtime inventoryおよびHost不在をexactに確認できる場合だけDocker不存在、Mount未成立およびHost不在receiptを耐久化して収束する。実子Processの停止点、content／commit sidecar残存、pointer欠落・partial・replacementおよびTask公開境界を正常・準正常・異常試験とTraceへ接続した。全体確認中に検出したNode Coverageの親診断設定とSupervisor私有IPCの競合は、Windows子Process Profileで`NODE_V8_COVERAGE`を固定neutral値へ閉じ、通常実行とCoverage実行の同じSupervisor契約で再検証した。新固定版の全機械確認、独立再監査および正式署名実測までは完了扱いにしない。

続く固定候補`48085b4`への同一監査集合は、旧Coordinator facadeがcleanup済みと手動Recovery／exact Docker IDを直交して保持しないこと、Host先行回復後のDocker finalizationがactive binding／pointer削除途中のProcess中断から再開できる耐久Intentを持たないこと、およびactive binding拒否のTraceが公開Task RuntimeではなくDoctorの手組み観測へ結合されていることを検出した。追加是正では、旧facadeもHost／Docker Recovery IDと手動Recoveryを保持してHost rootを削除せず、Host不在・marker不在・submission不存在をexactに結合した耐久precleanup finalization intentをactive binding／pointer mutationより前へ記録する。pointer content削除、Docker不存在record、Mount不存在recordおよびHost cleanup receiptの各直後にfresh Processへ切り替えて同じexact IDから残存0へ収束することを確認した。Traceのactive binding拒否caseは、実Host operationと実active bindingを作る公開Task Runtime試験へ移し、二つのProvider stage、二つのDocker handoff、Host cleanup拒否および全exact ID保持を実測する。最新SourceはCoordinator全1155試験、TypeScript strict typecheck、Lint、Formatter、Trace CheckerおよびRepository全体Checker（error 0、warning 0）を通過した。固定Commitの独立再監査および正式署名実測までは完了扱いにしない。

固定候補`29c1a84`への独立Security、Test／UXおよびDocument／Gap監査は、失効・保護不一致後の旧同意復活、観測不能／dangling reparse残存時の取消成功誤報、4経路間のRelease Identity未固定、Runner例外時の未知状態投影、検証済み経路件数の過大表示、およびREADME後段の旧Operation単位同意説明を検出した。これらは採用済み方針を変えず、旧同意世代の不可逆失効、`lstat`による物理残存確認、同一manifest／package／version／sequence／Commit／Tree／対象Pathの固定、例外時の手動回復、検証済み件数だけの集計、および現行初期同意Lifecycleへの文書置換として一括是正した。新固定版の機械確認、独立再レビューおよび正式署名実測までは完了扱いにしない。

後続再監査で検出したMatrix最外周と非適合resultの未知状態表示も、共通failure summary、引数不正とRunner例外の閉集合分類、非boolean観測fieldの`effectStateUnknown`集約、および観測事実4 fieldの`null`投影へ統一した。引数不正はEffect前のexit 64として未知状態や手動回復を主張せず、実行中例外だけを手動回復へ閉じる。6つのRelease Identity fieldは個別mutation試験で固定する。正式署名実測と新固定版の監査集合完了前にRuntime完成へ昇格しない。

正式署名Route Matrixの親Process終了で、Docker create送信後・ID受領前の耐久Recovery IDが一件残る実状態を得た。初回是正候補のDocker Recovery Runtime contract revision 15はexact nameと同じname＋ownership labelの空照会を未作成Evidenceとして自動収束したが、独立Architecture／Security、Test／UXおよびDocument／Gap監査は、親消失後もDocker CLIまたはdaemon requestが遅延完了し得るため、空snapshotはsettlement barrierにならないと判定した。revision 16は空観測を`manualRecoveryRequired`へ戻したが、発見したowned IDを耐久化する前の削除と、Recovery ID形式からのEvidence保持推定が残った。revision 17では、receipt欠落＋空照会ではOperation領域、active pointer、Provider Home lease、Recovery IDおよびEvidenceを保持して停止する。同じ単一owned IDが観測できた場合は全構成を削除前に照合し、ID、purpose、Recovery IDおよび取得経路をreconciled receiptへ耐久確定してから既存ID指定Recoveryへ移る。Evidence状態はfresh inventoryに基づく`preserved`、`not_preserved`、`unknown`へ分離し、`not_preserved`では再利用可能なIDがないこととRuntime operatorへの移送を案内する。proxyはcreate直後のinternal-onlyとreceipt後のinternal＋egressだけを許容する。自動収束用Brokerまたはdaemon-side fenceはRuntime 1.0へ追加せず、現在のThreat Boundaryを拡張しない。修正後の全機械確認、正式署名Recovery／Route Matrixおよび独立再監査が終わるまで完成扱いにしない。

実務自己適用の初回は、[README是正と有用性観測](./Evidence/260830-1122_readme-dogfooding.md)として実行した。初回は作業回数上限で停止したが、編集箇所・確認手順を具体化した2回目は同じモデル・推論・上限で独立レビューまで完了し、候補を追加編集なしで反映・破棄した。計画具体性、操作量と推論の分離、安全な実行統計、親の再承認負荷および現在状態の重複表示を改善候補として同記録へ残す。限定した文書Task1件の結果であり、Runtime全体の有用性評価や最終監査を完了扱いにしない。
