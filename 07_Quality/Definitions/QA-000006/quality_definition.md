# QA-000006 外部実行境界の検証定義

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

最終更新日: 2026-12-15

## ClaudeのBash隔離（D11）の検証 — 2026-12-04

ClaudeのExecutorのBashは、固定の隔離シェルを通してCRDDの隔離の中でだけ実行する（[D11](../../../06_Architecture/Details/docker-isolation/01_Architecture.md#claudeのbash隔離d11)）。検証義務と所有項目は次のとおり。

| 検証義務 | 所有項目 | 確認の方法 |
|---|---|---|
| 実行計画が隔離シェル・背景実行無効の環境変数を両役割に渡し、Bashを事前許可せず、レビュー役はBashを持たない | 既存`ERB-IT-001`、`ERB-UT-042` | 実行計画と設定Fileの契約試験（ITはCoordinatorの`claude-execution-plan`とProvider境界Matrix、UTはAI Adapterの`tests/unit/claude/plan.contract.test.ts`） |
| Imageが隔離シェル・hook・Codex公式と同じ`bwrap`を照合済みHashと固定Pathで含み、組織管理設定がhookを指す | 既存`ERB-IT-004`、`ERB-UT-042` | ITはDocker Isolationの`image-recipe.contract.test.ts`、UTはAI Adapterの`tests/unit/claude/plan.contract.test.ts`（各自の期待Hash・固定Pathを照合し、ビルド入力と実資産のHash一致はCheckerのリポジトリ検査が照合） |
| 対照試験器が隔離の観測不能や欠測を成功にせず、固定の結果だけを返す | `ERB-UT-043` | Docker Isolationの`npm run test:host`でローカルPythonの試験を実行する。Pythonが見つからなければ未実施とし、実Docker・実AI・ネットワーク通信は使わない。この試験は実隔離に代わらない。 |
| 実Imageで、隔離内からダミー資格・環境変数・ローカル待受へ到達できず、書込みは作業領域と、本体と共有する同じ操作の一時領域`/tmp`に限られ、`.crdd`が見えない。hookが失敗しても隔離外で動かず、隔離シェル欠落では実行されない。Timeout・本体の強制終了・隔離シェルの停止・コンテナ削除で隔離内の子が残らない。作業Directoryは`/work`配下の正規化済みの実体パスに限りコマンド間で持ち越され、それ以外の記録は捨てる。`/tmp`は本体と共有する操作の一時領域で、コマンドの一時Fileはそこへ作られる。作業領域にFIFO・デバイスFileを作れない | 新規`ERB-ST-042` | 実Dockerと代役APIの手動起動試験 |

2026-12-04の結果は[検証記録](../../../99_Roadmap/Changes/CHG-000082/Evidence/261204_claude-bash-isolation.md)を参照する。`ERB-ST-042`の全確認がPassしたが、検証義務は実モデル・固定改訂・特殊Fileの残存リスクにより一部確認（OPEN）とした。`ERB-ST-042`は代役APIだけを使い、外部通信・実モデル・実資格を使わない。合格は実モデルでの成立、実取消Lifecycle全体、上位Task E2Eを意味しない。実モデルでの確認は別の承認と結果を要する。

確認結果は対象のImageごとに区別する。

| 対象Image | 確認 | 結果と範囲 |
|---|---|---|
| 旧Image（`sha256:c6cac085…`まで。`/tmp`を空のtmpfsで覆う旧隔離シェル） | 2026-12-04〜06の`ERB-ST-042`と実Claude確認 | 当時の結果。`/tmp`を本体と共有しない旧契約での成立であり、現行Imageの合否に数えない |
| 現行Image（Claude `sha256:e7f545542781ae10b7700e9222fb937300852d3e926dc4f9319ee0aa968cfcfc`） | 2026-12-14の実Docker（外部通信なし・代役API） | 直接試験39項目（Directの配置を含む）、停止試験8項目、対照・代役の各モードがPass。`/tmp`の共有と前の記録の消去を含む。[検証記録](../../../99_Roadmap/Changes/CHG-000082/Evidence/261204_claude-bash-isolation.md#r1-shared-tmp-2026-12-14) |
| 現行Image | 2026-12-15の手動確認（Codexが編集し、Claudeが独立レビュー。Direct・Isolation） | Claudeのレビュー段が両作業領域で`approved`（指摘0件）。レビュー役はBashを持たないため、Bash隔離・作業Directoryの持ち越し・`/tmp`の共有を実Claudeで確認したものではない。[手動確認](../../../99_Roadmap/Changes/CHG-000082/change.md#rereview3-manual-confirmation) |
| 現行Image | 実ClaudeのExecutorでのBash・作業Directoryの持ち越し | 未確認。別の承認と結果を要する |

`ERB-ST-042`に付随する別承認の実Claude手動確認では、専用資格を読取り専用で渡す。起動直前に `expiresAt` を現在時刻と照合し、値や資格の本文は表示・保存しない。期限切れ、または期限を確認できない場合は実モデルを起動しない。期限切れの際は、先に専用資格を再認証する。[12月6日の停止原因と翌日の確認](../../../99_Roadmap/Changes/CHG-000082/Evidence/261204_claude-bash-isolation.md#2026-12-07休止時の応答と資格の失効)を参照する。資格を自動更新できる `verify:provider` の単段確認は、Bash隔離と作業ディレクトリ引継ぎの確認を代替しない。

## 検証HTTPの時計前提とclose待機

ERB-IT-021では、親のclosedAtと子のcompletedAtを別の壁時計による表示値として扱う。固定Schema・正整数・子Process内の時刻相関を維持し、逆転値を補正せず計測snapshotとsummary受付まで保持する。親子の大小比較を終了順序の証明にはしない。

既存のHTTP子有限試験は、frame到達後にcloseを遅らせ、返却0・計測通知0を外側で確認する。close後は返却・通知が各一回で、重複closeでも増えないことを確認する。通知例外が元HTTP結果を変えない条件、close欠測・終了値・期限・不正frameの既存拒否は残す。元のHTTP失敗と是正後の再実行を別結果として記録し、再成功だけを原因解消の根拠にしない。既存の同一試験File・Local Test IDへ接続し、台帳IDや公開Schemaは変更しない。

## 共通の取消・完了観測

Owner観測の直接接続はPRL-UT-006で、Lease回復へ渡す関数の同一参照、記録欠測時の観測0、不明結果の元ID保持を確認する。五つのModule代役を登録した後の構築失敗を注入し、全登録の逆順解除と、未指定Owner観測へ到達した場合の明示例外・property取得数・実代役呼出し数を照合する。PRL-UT-014の既存PID試験で不正入力のOS要求0、正常値のSignal 0、ESRCHだけのabsentと他失敗のunknownを維持する。実保存・HTTPの確認は既存Caseを維持し、これらの有限代役を実OS観測や実Docker回復の証明へ拡大しない。

単発の受付・実行は分割保存で確認する。`work-attempt-execution.contract.test.ts` は、引渡し前の配置変化による停止、引渡し後の取消と認可失効、終端の保存競合、同じ回復参照の保持を検査する。管理CLIの取消通知の単一配送と登録解除は、`crdd-server` へ移した管理CLIの試験（`crdd-server/tests/integration/coordinator-management-cli.contract.test.ts`）だけで確認する。Gitと保存の観測は実処理で、ProviderとDockerは代役であり、実AI・実Dockerでの成立とは区別する。

回収のための確認を結び付けた後、Host作成前に失効した試行では、取消信号の有無による `cancelled`／`failed`、元の試行と世代での保存、外部処置と技術記録の発行ゼロ、実行枠の解放、失効した応答への結果・回復参照の非開示を確認する。確認を結び付ける前に失効した場合は、元の実行枠と世代を既存の技術回復記録に保全し、失効した応答に結果や回復参照を返さないことを確認する。Queue除去の競合中に取消を受けた場合は、元のQueue行を除去してから新規起動なしに同じ試行を `cancelled` とし、実行枠を解放することを確認する。実行枠の観測を失った場合は処理を続けず、元の試行を保全する。

Queueロックが上限を超えて残る場合は、元のTaskとQueueを変更せず、元の実行枠と技術回復記録を保全する。競合元ロックを保持したまま、Workbench Serverの `close()` が実行管理の終了を待って完了することを確認する。上限はQueueの再試行に適用され、別の終了処理の所要時間を保証しない。

Dockerの開始記録、資源発行前の途中記録、Home解放の保存をそれぞれ短期ロックで一度競合させる。待機中は取得済みの短期ロックを放し、次のコマンドを発行せず、競合解消後に元の試行を再起動せず続けることを確認する。保存は実処理とし、DockerとProviderは代役を使う。

開始記録の置換中に外部から元の実行枠の保全を要求した場合は、短期競合として拒否する。置換完了後の保全では元のDocker回復参照が残り、通知接続や試行の終端へ進まないことを確認する。Host作成前の終端を再送した場合は、同じ認可では確定済み、失効時は認可拒否を返し、試行本文と実行枠を再変更しない。技術終端の読戻しや試行の終端保存を待ち直しても、元Hostの物理清掃は一回だけとする。

Docker開始記録を作成できず短期ロック解放も不明な場合は、実在しないDocker回復IDを付けずに、元ロックとHostを保全することを確認する。記録がないことを、後続の発行やHost清掃の許可に読み替えない。

Docker回復の読取り結果は、ロック解放が不明なら記録の照会完了や技術回復の成功として扱わない。解放不明と認可失効が同時に起きた場合も、認可のない応答に詳細を出さず、元のロック世代は照会の内側に保全する。

公開回復照会のDocker読取りでは、解放不明と取消が重なっても、固定の取消理由を返しつつ、元の結果にだけ照会対象IDと残存ロックの名前・取得世代を保持する。認可がない場合や結果をプロパティ定義ごと複製した場合は開示せず、JSONに短期ロックの参照は含めない。照会自体は書込み・回収を行わない。

Docker開始記録の不明結果では、現在の対象と認可が合う場合だけ元の結果から回復参照を得られることを確かめる。結果の複製へ内部投影を移せず、JSONにも混入しないことを検査する。回復用読取りとCoordinatorの開始・途中・清掃前の負例でも、元ロックの世代と回復参照の開示条件を維持する。

CoordinatorのDocker記録では、元の現在版の保存応答と元の終結参照だけで進める。プロパティ定義ごとの複製やProxyは評価せず拒否し、新しい保存後に前の応答を使わない。次の段階が保存前に拒否された場合は元の解放から正常に再試行でき、開始記録の保存が不明な場合は元の回復参照と実行枠を保全し、前の解放でHostを削除しない。

通常終結用の読取り、Home解放、終端保存と、前段がある場合の次段階登録では、元の終結参照以外を拒否する。プロパティ定義ごと複製した参照とProxyは評価せず、元の参照をJSON化しても段階情報は含まれない。通知を固定しただけの参照は、別の参照が同じHome解放を保存しても、次の段階や終端の根拠にしない。同じ参照でHome解放を保存しても、短期ロックの解放確認が取れなければ、同期再入・読戻し後の再送とも次段階を登録しない。

Coordinatorでは、開始記録の再確認の短期ロック解放が不明になった場合、以前の成功結果ではなく今回の確認結果だけが元ロック世代を保持することを確認する。別Host、認可失効、結果のプロパティ定義ごとの複製やProxyでは開示しない。同じ成功結果では再確認を続けず、確定済み記録を変えない。

代役を使うWindowsの分割試行試験では、同じ故障を作業領域の起動入口で発生させ、Executorの開始とDocker要求がともに0件で、確定済みの開始記録と引渡し中の試行を変えず、元の回復参照・ロック世代・実行枠を保全することを確認する。

Clock／Process接続層の撤去はPRL-UT-014で、旧公式から固定した空配列・空文字・入力順・区切り・日本語のvector、prefixの保持、ID40桁と内容Hash64桁を照合する。Process世代と回復IDは既存実関数、停止通知の一回搬送は実宣言と有限Ownerで確認する。PRL-IT-012では別Node Processを正常終了まで待ち、同じ世代でsticky停止が解除されないことを確認する。実保存では委譲前後のthrowと停止通知回数、Task／Attempt／Operationへの回復相関を維持し、対象関数だけのModule代役を完了・解放後に解除する。実回復再入場とMCP搬送も限定Caseへ接続し、試験用Portを製品へ残さない。

回復Adapter撤去時はPRL-UT-014で、実受付から元のcallback所有者を同一参照で搬送し、不要な三propertyのgetter評価0を確認した。旧Objectiveの任意回復診断と、旧上位相関の配列探索は専用の検査とともに撤去した。現行の回復は、記録された回復IDで元リポジトリと対象を確かめる。実保存を使う回復再入場やMCPへの結果搬送の限定確認を、実AI・Dockerや全体回帰へ拡大しない。

単発／Graphの共通取得・終結はPRL-UT-006の実宣言とPRL-IT-012／013の既存実保存で確認する。単発は受付前の取得を禁止し、同じpendingへの即時取消・待機、開始・Operation・結果保存とOwner喪失を維持する。共通終結では単発の解放拒否・例外、running、解放後Root例外、確定拒否・例外を独立に反証し、解放一回、Rootと保存の呼出し順・元Queue／Owner世代を確認する。Graphは従来の取得前観測、取得後fresh選択、保存不明とnull／欠測の区別を維持する。

Queue終結の一正本化はPRL-UT-006で、所有前後と物理解放／保存確定の成功・拒否・例外を交差して確認する。解放一回、成功かつ対象Queueありだけの確定、元のRepository・Queue／Owner世代、例外非吸収、回復群・完了Task・再起動要求・Workspace結果の保全を照合する。未所有の明示nullと対象欠測は区別する。PRL-IT-012の既存保存故障及び実Lease解放の反証、PRL-IT-013の耐久受付→即時取消→同じpendingへのjoin／Owner喪失回復は維持する。単発の同じ取得断面を二重判定しない変更を、reconcile後のfresh観測省略へ広げない。

State Port／Factory撤去はPRL-UT-014で、受付から元の検証済みRepository・Directory・binding・intakeだけを同じ参照で凍結搬送することを確認する。初回Project読取りの未初期化例外は元intake、Reader区分・理由・手動回復・元IDを独立に反証し、全条件一致だけ従来値へ投影する。後続の初期化直後・回復中・最終結果投影は既存の位置別処置を保ち、最終欠測では元の実行状態・理由・清掃・回復参照を変更しない。PPR-UT-006／PRL-UT-006の公開・活動照会は同断面の観測値だけを純粋投影へ渡し、読取り回数と採用確認前後のfresh観測、候補不正・対象外・不存在・unknownの既存反証を維持する。

Queue更新の直接接続はPRL-UT-014で具体操作の実宣言を一度捕捉し、元Repository参照・binding・Queue・世代、Writerに入る前のgetter評価0、各更新値とLease借用の評価順を確認する。生存・欠測・差替え・null・借用例外は独立値で反証し、同じ関数の二度目の呼出しでも前回の借用を持ち越さない。PRL-IT-005／011／012の既存実保存で、偽Lease・解放後Lease、別Queue、Owner世代、回復参照、Writer拒否と保存後故障を照合する。故障注入は具体保存の局所Module代役だけとし、元実装への委譲と完了後の解除を維持する。

Workspace対象観測の直接接続はPRL-UT-014の実Dispatch断面で、元Directory・binding・Queue ID、Direct／Isolatedの一致、別ID・欠測・不明・拒否と事前取消を確認する。PRL-IT-012／013の既存実Git・実Writer試験は保留、別HEAD、対象消失、Reader拒否の委譲0・元結果と、Direct二Taskの対象搬送・途中失敗時の既得観測保持を維持する。Reader故障は具体観測関数だけを局所差替えし、実Dispatchの完了・解放後に解除する。本番Portや観測を省略する互換経路は追加しない。

単発の即時受付では、先客またはObjectiveの所有権があればTaskや待機行列を書き換えずに拒否する。同じTaskに未完了の試行があれば `task_in_use` で拒否し、実行枠の取得・解放が不明な場合は元の回復参照を返す。`work-admission.contract.test.ts` の実保存で確認する。

PRL-UT-014／PRL-IT-005／011／012では、ObjectiveとTaskから正式EM操作への同じRepository参照・binding、再開時の読取り順序、初期化あり／なしのscheduled要求、元Queue世代・回復IDを確認する。未検証の候補・未知の再開は作成・実行へ進まず、回復中の別版・別Owner・不明読取りを拒否する。実保存では同値再送の無書込み、対象外区画、優先順位、Lease境界と終了後の自己生成領域不存在を保持する。局所代役の成功を実Writerや実Dockerの証明へ拡大しない。

Task保存の直接接続では、構築時の受付情報を同じ参照で第5引数へ渡す。故障試験はEMの正式保存だけをModule代役へ置き、代役登録後に読み込んだ実Dispatchを使用する。保存前拒否と実保存後の応答喪失、開始準備後の取消、各保存後の候補metadata不正と元回復IDを区別する。実保存を呼ぶ反証を空の成功代役へ置換せず、Dispatchの完了・解放を待った後に代役を解除する。同じProcess内のCaseで代役を並列共有せず、本番Hookや旧Task保存Portを追加しない。

現行のQueue・実行枠は、同じ作業領域の二重取得を防ぐ。元の試行の中断回復が、別作業領域の終端・解放や回復再送後の結果を変えないことは、[分割保存の試行・回復](../QA-000003/quality_definition.md#graphの具体task接続)のPRL-IT-011で確認する。生存中や観測不能の実行枠を再利用しない。Gitマージや旧Projectの優先Queueには結び付けない。

Lease取得・解放確定の直接接続では、PRL-IT-005／011／012の既存実Lock試験と故障試験で、元の作業Directory・binding、Queue世代・取得Owner世代を照合する。Repository内のsubdirectoryを起点にした場合も、保持する元Pathと正しいRepository参照を区別する。取得失敗時のEffect 0、物理解放失敗時の確定非発行、解放不明時の元参照と一回解放を維持する。故障代役は具体Lease操作だけを差し替え、元の技術関数を使用し、Dispatchの通知・終了・解放を待って保存代役・Lease代役の逆順で解除する。

PRL-UT-014は、取得Ownerの未初期化例外について元intakeと結果区分・理由・手動回復・回復IDを一つずつ反証し、全条件成立時だけ従来と同じ成功値へ投影することを確認する。回復Queueの照合は、主Queueと異なる同Projectの回復対象を肯定例とし、別Project・主Queueへの取り違え・Queue欠測を元回復IDあり／なしで反証する。集合Port・二重階層の撤去で既存試験のQueue本文・世代・元参照・State不変のassertを削らず、MCPの実Objective受付による搬送も同じState接続へ追従する。

ERB-UT-023／ERB-IT-004の既存Provider／Probe試験は、開始中に同期取消が発生する場合、購読前に取消済みの場合、取消操作のthrow／reject、元completionのresolve／reject、完了後の追加Abortを区別する。取消先は開始時のexact Control／management又は同じProbe Executorとし、一度だけ配送する。取消応答失敗でも元completionを待ち、Host回収や結果返却を先行させない。終端後のListener数と追加取消配送は0とする。

Providerの開始確認は、公開ExecutorとDocker隔離の実行入口で役割を分けて検証する。ERB-UT-023で比較する開始段階の失敗は、ハンドル取得失敗、取得後の開始未確認、開始確認後の通知拒否の三つで、最初の二つを開始済みとしない。既知の元プロセスへの停止要求は一回とし、終了できなかった場合も診断の一次理由を保持し、同じ回復参照とHomeの排他を保つ。ERB-IT-004では、開始確認を期限の起点とするProvider本体について、確認まで開始通知も実行結果の待機も発行せず、確認後に元の期限で待つことを検査する。ハンドル取得前の例外では停止を発行せず、取得後の開始未確認では同じハンドルだけへ停止を一回要求する。実Node子の開始・終了の試験と、存在しない実行ファイルへの起動要求をOSが拒否する試験は区別する。実Dockerや実Providerの起動は今回の確認に含めない。

Probeの公開startは外部Signalを受け取らないため、技術ControlのSignal処置を推定しない。Coordinatorの共通観測から既存cancelへ接続し、Signalなしとの拒否理由・元回復参照の一致も対照する。内部観測は元Errorを失敗分類のためだけに保持し、公開結果・ログ・保存へ追加しない。有限代役の成功を実AI・Docker・技術資源不存在の証明へ拡大しない。

## 共通Host終結の検証境界

ERB-UT-023では、共通の回復登録がIDまたは制御参照の片側だけの重複でも拒否し、最初の組を置換せず、別試行の組だけを追記することを確認する。Adviceは別の組でも二件目を拒否する。本番の共通終結宣言と既存Stage検査宣言を一回だけ組み立て、各条件のMap・元Owner・State・結果を独立させる。0件・全件成功、対象漏れ、IDとCapabilityの個別重複、別Host・別completion、資源／Lease不明、終端観測欠測、清掃不明・例外、後続保存失敗・再入場、受動通知例外を反証する。全件Gate前の清掃0、重複時のReader前拒否、清掃一回、成功分即時退役、清掃後の再入場で旧Host再検証・清掃・成功分保存がないことを確認する。これは有限Reader／Host／Writerでの制御検証であり実Docker・実AIの保証ではない。

Callerの結合試験は一つの完成操作への元record搬送と、取消・公開理由・未解決参照を検証する。代役自身を本番の全件照合証明へ読み替えない。内部の次Stage前拒否では、明示null＋空一覧と全handoffの元completionを対照し、元参照の欠測・foreign・未終端は清掃しない。Host清掃後のAdvice保存失敗は消えたHost参照を再公開せず、未完了Docker参照を保持する。

ERB-UT-023の現行Executor試験では、元の資源の終了を確認したときにだけ、登録されたHome解放前の通知を行う。終了観測の資源キーが異なる場合と、隔離層から終了観測を受け取れない場合は、解放前通知を出さず、Homeの排他と同じ回復参照を保持して内容を返さない。観測が例外で終わっても、最後に受領した資源の識別情報を保持する。資源終了・清掃完了の通知は登録された場合に完了を待ち、拒否されれば、確認済みのHome解放を保ったまま成功内容を返さない。確定後の最終通知は登録された場合に一回だけ発行し、その通知の例外・拒否で元の結果を変えない。完了後は元の制御参照で取消できない。Home解放の拒否と例外は、解放を確認した場合と別に検証する。耐久的な終端保存はCoordinator側の結合試験が扱い、Executorの技術結果だけでは保存成功としない。

AdviceのProvider未開始・引渡し0件の失敗も同じ完成操作へ接続し、清掃成功・不明・例外で元一次理由と進捗recordを確認する。清掃成功時はHost参照と所有参照を退役し、別の失効不明で停止してもHost回復参照や失効したHostへの放棄を復活させない。不明・例外では元Host参照を保持し、新しいProvider Effectを発行しない。

## 単一保存期のHostの値契約とWriter接続

以下は単一保存期の検証記録であり、現行のWriter・保存形式や合否を示さない。現行の検証義務は[分割保存と技術回復の検証](../QA-000003/quality_definition.md#分割保存と技術回復の検証)および[実行モデルの検証](../QA-000008/quality_definition.md)を参照する。

ERB-IT-003／014の保存結合は、State v7の独立Host、Identity v6、summary v6を使用する。Labelは構築時の値搬送と保存受付を区別し、不正Labelの保存はEffect 0・元State不変で拒否する。初回Docker保存の出版故障は実renameで注入し、元Host本文と同じ回復参照のpendingを保持する。再起動Scopeに属する全Hostの生存Ownerを正規に退役してから回復し、通常CLI終了の8更新と再起動要求・結果を加えた13更新を、各段階の全文比較と併せて確認する。

終了出版pendingからの再入場では、同じexact回復IDの正規Readerで元本文・解放確認を読み、終結済みのHost全文、Snapshot／Hash、Docker／OP相関、資源・Restart・Owner・LeaseとRoot明示不存在を再照合する。WriterやHost再清掃を発行せず、pendingの確定は既存終了Ownerに残す。局所の各不一致反証で元断面と処置0を確認し、実publication故障後のfresh再入場は別Processの結合試験で確認する。

ERB-IT-004の二保存・完了試験は、現在のExecutor FactoryとIntent／Receipt通知へ直接接続する。共用するのは不変のSource読取りだけで、Book・Owner・故障・要求列は各Caseで独立する。資源更新は実EM規則を使用し、旧Host Token・私有Map・文字列判定による互換支援は持たない。Receipt差、実ID差、終了・回収・保存・Host清掃の不明、lifecycle blockedを反証する。取消時は同じExecutorのcompletionを待ち、完了後の追加AbortでListener解放を確認する。故障Profileの技術分類はExecutor／DIが所有し、この上位試験から実Docker・永続保存を主張しない。

PRL-UT-006は回復応答の閉形式と、元の回復参照およびHomeの一致を確認する。分割保存の試験では不正な計画がHostの観測・識別子の発行・保存に進まず、保存が不明なら元の回復参照を保全することを確認する。

ERB-UT-023では、同じHostのGit資源について、一件の初回予定からOID・発行不明・確認・回収への単調更新を確認する。予定を飛ばした追加・複数追加・OID差替え・未回収終端・余剰Symbol・非列挙属性・getterを拒否し、getterが実行されないことを観測する。ERB-IT-003／PRL-IT-013／RFD-IT-013の実Git結合では、Main／Linked、開始時dirty・無視外未追跡・削除・Ignore除外、固定Reviewerコピー、コピー差替え、Commit結果保存失敗でRef未発行・領域保持、期待OID不一致の回収拒否を同じHost記録で確認する。祖先case衝突をCommit前に拒否し、正規同表記を肯定対照とする。実AI・Dockerは使わない。

旧容量境界の確認は工程ごとに行う。少数変更の実Git試験では、選択済みWorkspaceの1 MiB超の通常ファイルをReviewerの指示へ複製しないこと、元Repositoryが不変であることを確認する。VCの固定Commitからの257 Fileコピーは担当の試験で確認する。大量入力の所要時間や一括した実行成功は、これらの結果から保証しない。

ERB-IT-014の終了保存では、技術資源の終結とLease解放後にHostを独立Checkpointへ保存し、Dockerの終端WriterでHostを変更しない。履歴の新Schemaと同じ回復参照・相関IDを公開Readerで確認し、未保存・欠落・重複・誤相関を終了済みへ補完しない。対象外Hostは正常候補だけでなく各Docker負例でも保持する。

資源Bookの未開始失敗試験では、元失敗11形とLease二種を組み合わせ、元失敗・未発行の保持、実行状態・資源・結果の単独不正、失敗の消去拒否を確認する。Dockerだけを変える全候補・負例で独立Hostを保持し、孤立による別理由の拒否へすり替えず、正常候補では同じHost全文を保全する。

旧Host Tokenの後継Hash検査は退役し、PRL-UT-006では同じHost操作ID・回復参照・Root／子Receiptを保持する回収遷移を確認する。別操作、偽phase、Receipt差、余剰fieldと旧Token混入を拒否する。履歴codecは現行summary v6を受理し、旧v2／v5を補完せず拒否する。129件の数量反証では129 Dockerと対応する129 Hostを構成し、負例でも全Hostを保持したまま末尾DockerのHashだけを破壊する。PRL-UT-006の開始保存後の終端準備六観点は、現行Identityと同じ保存済みHostを使い、保存済みの事実とEffectを拒否・例外・解放不明で消さないことを確認する。

ERB-UT-023ではDocker開始が現在のHostを含むStateへ追加されることを確認する。入力不正はReader前、Host欠測・Reader不明・値なし・解放未確認はWriter前で拒否する。blocked＋値ありとcompleted＋値なしを独立に反証し、元Identity本文から導いた回復参照と既存Host全文を保持する。ERB-IT-003／014の初回出版・pending試験は公開Host開始へ接続し、旧初期化準備入口を使用しない。同値再送、既存領域内でのState消失、別Repository、fresh Process、同bytes実体置換、pending一致／不一致、hardlink拒否を維持する。

ERB-UT-023の回復Lease解放は、正式な`execution.ownerEffect`でOwner無効を確認する。旧`ownerDisabled`の追加を要求せず、正規解放だけが候補生成とWriterへ到達すること、Owner有効／不明・資源未終結・別版／別操作・結果／要約改変は双方0になること、元本文が不変であることを確認する。初回資源Intent前の回復終端では、独立Hostの確定後だけ結果保存の候補を生成し、Host未確定と未知の外部Effectを拒否する。実Host・Lock・Filesystemと別Processの回復成立は対応する結合試験で別に評価する。

ERB-IT-004では、診断Probeの本番入口に有限のExecutorを接続し、同じ受領・実ID・元Snapshot、Process終了、資源回収、Host清掃と終端保存の条件を照合する。受領欠測・保存失敗・ID差・終了不明・回収不明・取消を成功へ変換しない。明示未発行は、作成未試行だけでなく元Snapshotの未発行・IDなし・Process終了・回収確認も要求する。条件を一つずつ崩し、未発行保存とHost清掃をせず元の回復参照を保持することを確かめる。PRL-UT-014の受動診断と明示隔離の振り分けは別の試験で扱う。

Doctorの振り分けは関数本文を切り出さず、現行の診断入口から確認する。受動診断・作成前取消・保存先の確認不能ではHostを取得しない。明示隔離は同じHostと固定のProbeを使い、開始後の取消では元Executorに一回届け、取消応答だけで診断を終えない。回収未確認の場合はHostを保持し、元の回復参照は同じ保存先を確認できた場合に限り返す。Probeの観測・回収は有限代役であり、実Dockerの終了や回収の観測ではない。

Probe回復は、保存済み資源が終結し、同じ取得世代のRootが明示不存在の場合だけ技術回収用の管理領域の借用を省略できる。同じ終結済み資源でも、Rootが存在する場合は借用と資源回収へ進み、観測不能で借用も成立しない場合は元の回復参照を保持して停止する。受領不明、保存失敗、Process終了未確認、Lock解放不明も分けて確認する。これは有限代役による局所試験であり、実行モデルのWriter、実Lock・Docker・Filesystemの回復成立を主張しない。失効したHost世代が記録や作業領域を読まず、削除しないことは別の結合試験で、実ファイルと生存確認の故障注入を使って確認する。

既存PRL-UT-014は実宣言の同一な清掃・失効処理に、Lock未取得、解放成功、解放false、解放例外、実体削除拒否の五条件を独立Map／Ownerで与える。実体回収→能力失効→解放→記録整理→真正結果の順と、不明時の退役・停止・元登録／記録保全を確認する。既存ERB-IT-003の真正結果試験は、自己生成した一方の操作で実wx Lockを取得し、同じ清掃入口でRootとLockの不存在、Owner失効と別操作結果の拒否を確認する。実AI・DockerやEM一本化の完成は主張しない。

Host内のProbe資源は、既存ERB-IT-014の同じ実保存fixtureで、別Host Intentの追加、実体Receiptと資源Intent、作成Receipt、不存在とHost終端を既存Writerへ保存する。Task／Adviceへの資源混入、Receipt喪失・ID巻戻し、資源未解決の終端、`retain`変更、自動再発見のReceipt、getter実行を拒否する。失敗時のState本文不変、確定版だけの次Checkpoint、対象外操作の保持とHost作業Directory未作成を確認する。資源Identityは合成値であり、実DockerやHost清掃の成立ではない。

既存ERB-UT-023のProbe試験は、作成前通知のSnapshotが元Preparedの値そのもの、Receipt通知がDIの更新Snapshotそのものであることと、実Plan由来の回収条件・初回不存在集合・`retain`の維持を確認する。通知拒否・誤Promise・取消・終了／回収不明の既存条件は削らない。この搬送の成功をCoordinatorのHost記録切替・実回復成立へ換算しない。

Host技術記録の保存はPrincipalなしで成立し、そのPropertyのgetterも実行しない。一方、元操作の現在認可が拒否された場合は保存しない。定義操作の認証済み主体の条件は別に維持する。Coordinatorの既存回復照会は`host-operation.OP-*`も受け付け、保存済みphase／cleanupと、Probe資源のkey・通知保存区分・観測区分だけを公開する。実ID・Mount・元Snapshotは公開しない。欠測・重複・不正参照・読取り不明・取消は従来の結果区分を維持し、Probe照合や実資源の観測・回収へ進まない。この照会接続をHost作成・回復の本番切替完了と扱わない。

ERB-UT-023の既存Checkpoint試験は、元の六用途の保存義務を維持し、Hostの初回Intent・部分Receipt・全Receipt・回収不明・終端、元IDとReceiptの置換拒否、未信頼入力の補完拒否・getter／Proxy非実行と独立捕捉を確認する。ERB-IT-014の既存Core保存試験で、最初のState本文からHost Intentを一出版すること、同値開始再送、Receipt更新とstale拒否、null版と未開始IDのCheckpoint拒否、現在認可の拒否、rename失敗時の同じ元参照・pending保全と再呼出し停止を確認する。Host保存後の共通Lock解放失敗では、保存事実・Effectありを保持しながら開始不成立・解放不明・元回復参照を返し、残Lock下の再送成功を拒否する。

ERB-IT-003／PRL-IT-013のHost回収では、子資源終結・Homeの論理解放・元の実行権限停止がそろっても、再起動が未確定なら物理Rootを保全する。作成済みのRootが見つからずHostが未終端の場合、現行では削除要求も終端保存も行わない。着手保存の拒否、保存結果不明、認可失効では元の回復参照と非終端を保つ。Rootがない場合の終端確定を検証した旧単一保存の試験は、現行の保証に数えない。

ERB-IT-003のHost作成・清掃では、自己生成の作業領域と実ロックを使う。作成失敗の確定値と欠測を区別し、元の例外だけを分類できることを確認する。正常時は同じ回復参照で着手を保存し、ディレクトリの明示不存在を記録し、発行済みの管理参照を失効させてから世代ロックを解放する。ディレクトリ除去が拒否された場合は解放要求を出さず、元のロックと未確定な記録を保持する。

ロック除去の例外、除去呼出し後のロック残存、ロック除去後の再観測不能を対照にする。いずれも操作全体を完了扱いにせず、同じ回復参照・記録を保持し、元世代によるディレクトリ除去やロック解放を再び発行しない。前三例のうち、最初の二例では物理ロックの残存を、最後の一例では故障注入とは別の観測で物理ロックの不存在を確かめる。実Dockerの回収や停止下の再入場の成立はこの限定確認に含めない。

定義操作の認可と分け、Host用の信頼した入口だけを使う。Host作業Directoryをこれらの保存操作が作らないことと、試験Rootの終了清掃を確認する。保存値・Readerの成立だけを実体の現在性・不存在、削除許可又はCoordinator本番のHost統合成立の証拠にしない。Run／Adviceの実体作成・回復は独立Host記録へ接続し、旧markerを撤去した。終了後状態は現在の保存・実体観測試験で確認し、限定確認と全体回帰・実AI／Dockerの未実施範囲を区別する。

ERB-IT-003／014及びPRL-IT-013の認証create試験器は、同じOperation IDのDocker記録と独立Hostを対象として扱い、対象外の全文を保全する。元Hostの実体・子Receipt・Git情報等の相関を維持し、回復後のterminal／cleanup confirmedと専用Root不存在を確認する。旧Host Path／markerは復元せず、最終Reader故障は対象Docker記録の不存在を起点として注入する。これは有限代役による統括検査であり、実Dockerの成立は別Gateである。

## 受動DoctorのNamespace非作成

既存ERB-IT-003のDoctor一Caseは、専用の自己生成TEMP内で本番の受動診断を実行し、Namespaceを含む項目が一つも作られないこと、受動診断の未実施表示と回復不要を確認する。試験Rootは子Process正常終了・元実体一致・空の確認後だけ回収する。他のOperation／回復Caseには従来のNamespaceとexact実体・未知残存の保全条件を維持し、共通Helper全体を空又は未知物許可へ緩めない。明示隔離の技術回収と実Docker検証は別の義務であり、本Caseの成功へ含めない。

## 停止しない通常起動の有限確認

分割試行の契約試験は、Dockerがすでに利用可能な場合と起動を待った場合の両方で、待機後に本人を確認してからHostを作ることを確かめる。起動拒否、取消、認可失効・本人変更ではHost／Providerの起動と新規回復記録がなく、元の試行だけが終了して実行枠が解放されることを検証する。起動要求の発行済み・発行不明と、Docker側の後片付け未確認は、Taskの終端とは別に手動確認として扱う。元の資源を扱う回復の試験では、Desktopの新規起動を許さない。

起動設定を取得できない反例では、下位を一度も呼ばず、元試行を失敗として終端し、新しい回復記録を残さないことを確認する。下位呼出し後の例外や保存結果不明とは区別する。

休止からの復帰を模した試験では、固定コンテナ一覧の応答を遅らせ、元のCLIが終了するまでは利用可能としない。期限・取消・出力不正・終了未確認を停止確定に置き換えず、コンテナ作成へ進まないことを確かめる。単段Provider検証も同じ通常起動を個別試験領域より先に一度だけ呼び、起動確認が期限切れなら試験領域・Host・回復参照を作らない。

[DI環境試験](../../../40_Develop/docker-isolation/tests/unit/docker-desktop/environment.contract.test.ts)は本番の起動入口を通し、時計・待機・子プロセス・パイプ・Desktop操作を有限の代役にする。固定一覧の応答後も元CLIの終了を待つこと、停止時だけの一回の起動、稼働中・観測不能時の追加発行なし、2秒ごとの再観測、未発行と発行不明、取消・境界失効・期限、元の所有者の終了と回収未確認を区別する。Executorの環境試験は同じDI入口への接続を確認する。`coordinator-state-storage.contract.test.ts` は、分割Hostの開始保存中に認可失効や解放不明が起きるとHostを作成せず、確定した同じ回復参照を保全することを確認する。実Desktop・実AI・全体回帰は別の検証範囲とする。

## 現在の回復記録の照会

ERB-IT-014の回復照会では、Task・修復・Host・Probeの元の回復参照を区別し、未一致・別対象・重複・読取り失敗・ロック解放不明・旧形式の回復参照・取消を検証する。回復・再起動・保存・清掃を発行する操作とは分け、`dockerResourcesObserved: false` と保存時点の資源観測を明示する。内部パス、実体の照合情報、資格情報は公開しない。`not_recorded` は資源不存在や再実行の許可を表さない。

四種の保存観測と失敗は、現行の照会関数に有限の読取り代役を接続して確認する。公開Root・実Reader・実binの確認は分け、自己生成Repositoryで照会前後のSnapshot不変・欠測時の停止・getter未実行を確認し、終了時に同じ試験Rootを回収する。公開Root集合・CLI能力一覧・型契約も同時に追従する。正常記録の有限代役を四種全ての実保存E2E成立へ一般化せず、全体回帰・実AI・Docker・過去保持物の操作とは区別する。

ERB-IT-014の修復と明示保持では、下位が別の回復参照で成功しても、公開入口は要求の参照で停止し、全確認値を `false`、保持期限を `null` とする。回復の再入場では、終端済みの実ファイルに対して別の参照を指定すると実行モデルが拒否する。正本が変わらず、監視した技術処置と保存APIの呼出しが0件で、元の参照では同じ確定結果が返ることを確認する。下位が別参照を成功として返す故障は修復・保持の公開入口と共通の公開投影で確認する。再入場の内部Ownerにはその故障を注入せず、公開投影単独の結果と実ファイルの結合結果を区別する。

## 回復・保守CLIの操作構文

既存PRL-IT-012のCLI試験とPRL-ST-001の回復CLI試験で、`recovery resume <id> --restart-docker`を再起動だけ、`maintenance repair`を修復だけ、`maintenance repair --retain <id>`を保持判断だけへ接続する。通常resumeは再起動を発行しない。API選択・一回発行・元参照・同じSignal・Listener解除・JSONと終了値を維持する。再起動完了をTask回復完了にしない。ID欠測・異種ID・未知／重複／競合flagと旧独立commandを処置前に拒否する。保持の期限・現在照合・未確認時停止は既存Ownerのままとし、実Docker又は保持物を使用しない有限代役の成功を実環境の回復成立へ一般化しない。

## Objectiveの新規・明示再開の分離

以下は旧単一保存を使っていた時点の検証記録であり、現行の受付・回復・活動履歴の成立根拠には使わない。現行の契約は[分割保存](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md#分割保存)、活動の検証範囲は[QA-000012](../QA-000012/quality_definition.md)を参照する。

受付世代・`intakeBindings`と公開初期化を撤去した契約では、真正不存在の新規startだけが計画・選定後の初回State保存で内部初期化する。未知resume・不正計画・選定不一致は実行Stateを生成しない。Readerが用いる空の排他Directoryと、保存状態・実Lease・Provider Effectを区別する。同時初期化は同じ既存Writerを使い、Queue ID・Hash・Project・Milestoneのfresh照合、CAS・Owner・回復参照を維持する。二Processの受付前観測を揃え、同ID・異Projectでは敗者Projectの追加0、同内容では勝者のProject・内部IdentityとQueueだけが保持されることを確認する。空Snapshotの準備と、Project＋Queueの一回出版を区別する。旧Schema・pending・破損・観測不能を新品へ補完しない。公開Root・CLI・MCPの旧fieldと初期化commandの拒否を確認する。

既存PRL-UT-006／014とPRL-IT-005は、`operation`の必須閉形式、start／resumeで同一の内容Hash、キー順正規化、同IDのScope変更拒否、未知ID再開の非新規化を確認する。start再送と終端resumeは、計画・現在選定・Task実行・回復・EI・履歴保守を再発行しない。事前取消・不正SignalはRoot・保存読取りより前に拒否する。

既存Owner喪失・混在回復・非同期中断・PRL-ST-004のexact回復試験は、継続要求だけを明示resumeへ更新し、元の実保存・Lease・回復ID・技術終端・Task再試行・取消の検証を維持する。保存状態返却では元の回復義務とCleanup不明を保持し、対応Project／Milestoneのない投影を別版で補完しない。ERP-IT-008は分割試行の確定済み終端を一回だけ活動へ記録し、保存拒否時の診断に元の回復参照を維持する。活動の記録失敗で試行や技術回復を止めない。MCPの既存Tool契約試験はoperationの必須性と搬送を確認する。全体回帰・実AI・Dockerは別の検証範囲とする。

再送の結果は実MCP捕捉まで通し、通常稼働・終端投影欠測・回復必要の相関を反証する。通常の観測要求の`no_effect`を元実行の終了確認へ拡張しない。保存読取りの元回復IDをkind推測なしで保持し、重複ID・疎配列・不正文法・余剰field・相関不正は拒否する。内部の直接実行でも、未知IDのresumeはState生成・選定・保存・Lease取得・Task実行より前に拒否する。

## 単発依頼のID固定と保存済み状態の再利用

ここは旧単発依頼の入口を使用していた時点の検証記録であり、現在の `ERB-IT-021` の判定条件ではない。

既存PRL-UT-006／PRL-IT-013は、呼出し側が固定した依頼ID、入力field順に依存しないHash、捕捉した選択の凍結、同ID・異内容拒否、別主体／Projectの非開示を確認する。同IDの二Session受付では実行Ownerを増やさず、最初の内部ID・選定・Revisionを保持する。保存競合の別主体記録を専用理由から開示しない。

既存ERB-IT-021のWorkbench境界試験は、通常POST／共有接続のID搬送、Formの再描画でのID保持と明示新規切替、保存段階と結果本文欠測の分離を確認する。本文喪失・未知IDの観測／待機でProvider再送を行わず、別Sessionのcloseは元Ownerを停止しない。実Writer／Loopback HTTPの合成実行と、実AI／Dockerの試験は区別する。終了後は現行Schema、履歴待ち・技術区画・未解決回復・Leaseの終端と自己生成Rootの不存在を確認する。

## 作業領域ごとの取り出し役の理由の受理

`ERB-IT-021`では、Workbenchの応答検査（`workbench-ui:integration:view-response`）が、試行の照会の待機の理由（`waitingReason`）を照会時の導出値（`workspace_busy`・`attempt_not_next`・`objective_paused`）だけ受理し、廃止した `work_contended` を拒否することを確認する。Objectiveの進捗の一時停止の理由（`pauseReason`）は、一時停止中の `start_authorization_lapsed` だけを受理する。起動前の失敗理由 `start_authorization_unobservable` は、未知の値も理由コードとして扱う既存の規則で受理し、表示文言を持つ。この値の受理と文言の表示は個別の試験では確認していない（未実施）。判定の規則と保存は[QA-000003](../QA-000003/quality_definition.md)の取り出し役の観点で確認する。

## 未コミットの子の追加・削除による起動前の停止

ERB-IT-014では、Coordinatorの起動前の配置の確認が、子（サブモジュール）の未コミットの追加・削除を他の子の判定より先に `workspace_submodule_uncommitted` で止めることを確認する。対象試験は `40_Develop/coordinator/tests/integration/coordinator-state-storage.contract.test.ts` の「分割Directの未コミットの子の削除は起動前にworkspace_submodule_uncommittedで止める」とする（[CHG-000082 段階8・段階9](../../../99_Roadmap/Changes/CHG-000082/change.md#段階8段階9サブモジュールの操作d8と作業領域どうしの取り込み取得d7)）。引渡しの直前の経路、Isolation、未コミットの子の追加は未評価とする。この定義ではこの試験の結果を評価しておらず、Passを記録しない。

## 履歴と技術回復の保存責務

履歴の現行の契約は[実行知識の設計](../../../06_Architecture/Details/execution-intelligence/01_Architecture.md)に従う。HST-UT-001の保持と追記の検証は維持する。履歴は技術回復や判断処置を確定する正本にせず、回復は[分割保存と技術回復の検証](../QA-000003/quality_definition.md#分割保存と技術回復の検証)の現行記録で確認する。

単一保存期のPRL-IT-012は、当時の履歴の再搬送／衝突、pending二状態再入場、pending不整合保全、破損・部分行・時計逆行、fsync／rename故障の五親に限定する。今回生成Rootを終了hookで回収し、取得済みOwner・fresh本文・pendingと確定履歴の終了後条件を確認する。当時の継続判断と履歴再入場の検証は、現行の技術回復の根拠にしない。値試験やこの限定選択を全体回帰・実AI・Dockerの成立へ拡張しない。

## Executor検証診断の内部量制約追従 — 2026-11-12

既存単独計測のsummaryは旧2,048byte超でも制御文字・Path・認識済みSecretの検査を維持して一回表示し、本文をLog／Fileへ追加保存しない。実E2E結果の再捕捉はCommand／File変更通知4,097件も非負安全整数として保持するが、Profile固定の呼出し数・開始／終了／取消・Cleanup・元ID相関は緩めない。今回は合成・模擬境界の限定試験であり、実AI・Dockerの再実行は行わない。前段実E2Eの成功を本変更後の実測へ流用しない。

## Claude作業量と診断の後段量制約追従 — 2026-11-12

既存ERB-UT-023でClaude条件16／17件が9／10Turnの候補となり、旧64件超は入力不正でなく実計算のTurn超過として拒否されることを確認する。負・小数・安全整数逸脱・余分fieldは不正のまま、硬上限16と既存計算式は維持する。ERB-UT-044では実Source宣言を局所評価し、1,001Pathの一致・末尾差・不正配列と65所見を対照する。Path診断型の不正件数と、検証Toolの単一Fixture以外のmetadata_invalidも維持する。実AI・Docker・全体回帰は行わず、前段の実E2Eをこの変更後の再実測へ読み替えない。

Claudeの追加読取り対象0件と1件を既存の計画試験で比較し、増えるのはTurn予算だけで、レビューのCLI権限と環境は変わらないことを確認する。固定Docker実行物の検証（ERB-IT-001）では、固定パスと操作中の同一性の規則を現行の宣言値と照合する。固定Probeの説明値（ERB-IT-004）と実体・内容の差し替え拒否は別の確認であり、どちらもインストール済み実行物の発行元認証や実Dockerでの確認を意味しない。

## Codex結果Schemaの実配布確認 — 2026-11-12

既存ERB-IT-002／004の単独Executor入口で、新固定Task Imageの編集・レビュー・開始後取消を各一回確認する。実Image内のExecutor／Reviewer Schema二Hashと公式実行物三Hashが正本に一致し、各結果のProcess終了・Container／Network不存在・Cleanup・Home解放・終端保存・自己生成Root回収を観測する。レビューのCommand／File変更開始件数はCLI観測として保持し、全Tool不使用の一般保証に拡張しない。実測結果はCHG-000082のCodex新Schema限定E2E記録を参照する。旧容量超の任意量の実AI成立、上位Task全体E2E、Claude再E2Eと全体回帰はこの三ケースから推定しない。

## AI Adapterの受領済み結果量と内容検査の分離 — 2026-11-12

既存`ERB-UT-023`でTaskの1001件超Path・1024文字超Path、33件の検証、65件の所見、長い要約／所見、17番以降の基準番号と正の安全整数境界を確認する。助言は公開計画から同じ公開Parserへ1025許可参照、65項目、17根拠と旧容量超の本文を両Providerの合成Envelopeで搬送する。Codex／Claudeの結果Schemaから任意の最大量だけを撤去し、閉Schema、Path逸脱、重複・未許可参照、所見とdecisionの矛盾は拒否する。

既存`ERB-UT-032`で4097件のJSONL通知を含む正常Task／Adviceと、旧64KiB・8KiB・128行を超える異常出力を対照する。大きい既知説明は元の固定理由を保持し、同量の未知説明は一般失敗とする。NUL・重複JSON Key・未知イベント・通常回答の不採用、stderr／Claude subtypeの優先順位と生本文非公開を維持する。Codex boolean Probeの容量契約、既知警告文面の分類条件、Process出力量・Transport入力・Timeout・Turn Budget・課金条件は変更しない。純粋試験の成功を実Provider・実Docker・全体回帰の成立へ換算しない。

## 終了記録の版付け是正に必要な限定確認 — 2026-11-11

既存ERB-IT-003／014のDomain runtime-settlement ITと、Coordinator現在状態Host Caseで、資源未受領の終了が正しい次改訂・前Hashで保存され、履歴・配送・元結果・回復参照へ接続されることを確認する。資源記録あり、元版差、偽Context、再利用、Reader／Writer故障と解放不明の拒否は維持する。改訂の局所UT成功を物理保存・実Host又は実Dockerの成功へ換算しない。全体回帰・実AI・Docker・過去保持物は対象外とする。

同Host CaseのIdentity入力は、Owner・操作ID・nonce・Consumer・Provider選定・文字列欠測と、Domainへ渡すLabel形式を確認する。Docker名／Image構成・名前重複の技術検査はDIの既存試験が所有し、Identity生成での拒否と混同しない。型拒否のnullと形式拒否の不正Label文字列を別々に反証する。

Host開始・完了のfixtureは廃止済みのIdentity内資源表を使わず、同じOwnerの公開通知保存から準備する。Intent未確定中は終了要求0・本文不変を確認し、実Docker要求0の事実があるCaseだけ公開操作で正式未発行へ進める。全保存の確認とLock解放を観測し、公開Book Readerの全key・IDなし・Receiptなしを照合する。Cleanupは保存済みSnapshotと同じkeyのnot_requestedを渡し、absentへ補完しない。

## Coordinator保存試験の所在・DI接続追従 — 2026-11-11

既存ERB-IT-003／014のHost保存Fileでは、共有Homeの親を今回の試験Root内へ準備し、実ユーザーの保存領域の有無へ依存しない。元設定の復元とCaseのRoot清掃を維持する。認証回復子はCleanup／inspect双方に現行DI設定を渡し、callback・Signal・stopOnUnknownAbsenceを保持する。回復Owner、二段不存在、Receipt保存前削除の拒否、通知失敗、子終了、Host／File排他の既存Oracleは削減しない。試験接続の追従を製品安全判定の変更や実Docker成立として扱わず、初回失敗と是正後結果は変更記録で区別する。

有限境界を登録してからDI Rootを読むこと、保存未到達ならcheckpoint全fieldが元値のままであることを確認する。合成Host分類fixtureと実在する現在Hostを混ぜず、共通wxの固定親は新品Rootに限定する。Snapshot未受領の元版ではnullを返し、未開始・未発行・全観測not_requestedとの相関を検査する。未受領を資源不存在の単独根拠にしない。

## 修復値検査と公開保存接続の試験Owner — 2026-11-14

既存ERB-IT-014の全field母集団は、実行モデルとDocker隔離が各自の独立DTO・受理表で検証する。実行モデルは初期・継続・廃棄・保持対象の4profile（欠測・余剰・15置換値・getter／Proxyの2,799入力）を維持する。Docker隔離は、読取り入口を持つ初期・継続・廃棄を検証し、保持対象は固定Directoryの本番観測から確認する。双方とも受理後のexact本文・再帰的凍結・参照分離・入力不変を確かめ、片側のdecoderを他方の期待値生成に使わない。実行モデルは八処置の進行辺・終端・Session・廃棄遷移を、Docker隔離は実Machine通知と正常／継続・Session準備・廃棄終端の条件を確認する。

[Docker修復の状態遷移試験](../../../40_Develop/docker-isolation/tests/integration/repair-machine.contract.test.ts)は、本番の状態遷移を通して両世代の実体の保存通知、停止意図、停止発行の順を確認する。各処置の発行通知を一度拒否すると、処置を再発行せず、保存済みの意図と未確定の発行結果を分ける。正規の再入場では後半四処置だけを実行し、同じ切断点から実体・先行条件が欠けた場合は、許可確認・技術観測・通知・発行を始めない。ソース本文の書換え評価ではなく、元の通知と有限の処置代役で確かめる。実Dockerと保存媒体の耐久性は別の検証範囲とする。

CoordinatorはDIの実通知からEM Rootの完成保存・読戻しへ接続し、確認済み保存値と通知値の一致、終端判定、元版・対象外本文・Lock／CAS・解放を確認する。三成分の回復ID比較は同Coordinator Suiteへそのまま移す。EMからDI、DIからEMのSource／試験補助依存は持たせず、深いEM importや試験専用公開も追加しない。既存Suite・正式項目IDは維持し、試験台帳・Symbolの確認対象を実Ownerへ追従する。実Host・Docker・Providerなしの限定結果は変更記録へ残し、全体QAの成立へ拡張しない。

## 要求前切断とwx再入場の確認 — 2026-11-09

ERB-UT-023は、Coordinatorの実未開始記録宣言が既存公開保存操作へ渡す要求について、Executorの既知四拒否理由、計画拒否／Home取得失敗の段階、exact参照と全fieldを確認する。開始済みControl・別Owner／参照・Effectあり・未知理由は保存要求0とする。EM内部の限定形・Operation全体の矛盾・実候補生成は、Owner自身のPRL-UT-006で確認する。元失敗に対する成功・取消・別理由、元失敗なしの開始拒否結果を拒否する。不変準備は共有し、変異入力を独立させる。Coordinator試験からEM内部へ直接・推移的に依存する例外を追加せず、実Home解放・Host削除・物理保存はこの純粋試験の対象外とする。

資源未発行、Host回収、Home／Host Lockの終了、最終結果確定を個別に確認する。Domainの未発行枝は必須条件を一つずつ崩す否定試験を持ち、20利用先の履歴・配送・操作除去・品質表示の独立条件を回帰する。未発行だけから全体Cleanup成功を表示しない。

現行の固定試験子は新品試験Root内のHomeに実排他を持つ。元の子の終了とOS上の不存在を確認し、名前・元世代・ファイル実体・本文が一致したロックだけを試験が明示処置する。全数照合で後続の対象が違う場合、または最初の削除直前に本文が変わった場合は、削除しない。残存ロックの自動処置や全件の原子的な削除は行わない。旧通知書式の照合例は変更記録に残す。実AI／Docker E2Eは別に評価する。

## 親Process喪失の故障注入 — 2026-11-09

MCP検証と回復記録の自己生成WorkerはNode.js標準のSIGKILLで元親だけを停止する。taskkillの専用実装・試験は退役し、子孫停止の同等置換とは扱わない。MCP側の `PRL-ST-001` は停止要求一回、停止拒否・例外、exit先着／close欠測、stdio欠測、後着通知とListenerの終了責務を確認する。回復側の `PRL-IT-013`／`ERB-IT-004` は、IPCで元の所有者が準備できたことを受け取り、停止要求の未受理・例外、終了通知の欠測／遅着、終了種別の不一致を回復成功にしない。通常終了の対照でも、元の排他が残れば回復処置に進まない。

親の終了未確認・観測異常では再入場Processを開始しない。再入場未実施はnullとして報告し、空の成功観測を作らない。親のcloseから子孫不存在・Container清掃・Lock解放を推定せず、再入場側の現行Owner／Lock／Receipt／資源照合の拒否を維持する。元Recovery IDを取得した後の停止失敗は同IDを保持する。実AI・実Dockerの新しい親喪失E2Eは別途許可と実測が必要であり、合成試験や実Node単体の終了だけでは回復完走を成立させない。

## 通常Docker CLIの停止範囲 — 2026-11-09

通常DIは固定Engine・専用config・組込操作を対象とし、Host元CLIだけをNode.js標準で停止する。`ERB-IT-002`の通常Process試験は、kill一回、true／false／例外後の未close、不正期限、重複停止、自然終了後の追加要求0、errorとcloseの分離、出力超過、実Node単一Workerの終了を確認する。通常CLIを模す旧親子Workerは単一Workerへ変更し、子孫停止の成立根拠として用いない。Container側の停止・削除・不存在、終了未確認時の後続操作拒否は既存試験で確認する。後続の親Process喪失整理でPAのツリー停止は撤去し、公開MCP検証は親だけの停止へ変更した。BrowserとDesktopのJob Objectは別の必要性を持つ現方式として維持する。局所試験成功を実Docker・実AI・他OS成立へ拡大しない。

現行の所有Process試験では、標準入力を一度受けた後の遅着エラーも扱う。入力量や応答時刻の偶然に依存せず、有限の代役で固定入力の受領、同じ子への停止要求一回、停止要求後の遅着エラーと `exit`、元の `close` を順に発生させる。`exit` だけでは報告が完了せず、後から終了値0が届いても最初の搬送失敗を成功に置き換えない。この反例が確認するのは所有Handleの結果・終了観測までで、実Docker資源の不存在は別の試験で確認する。

単発TaskをCLIで起動して取り消す試験は、実行入口の廃止に伴い退役した。その結果をServerの取消やOSからの停止通知の根拠に使わない。現在の[試行受付の結合試験](../../../40_Develop/crdd-server/tests/integration/http-execution-definition.contract.test.ts)では、Serverが待機中・一時停止中の取消を確定し、対応するAI履歴だけを一度閉じることを確認する。[Executorの契約試験](../../../40_Develop/executor/tests/unit/attempt-common.contract.test.ts)では、作成と取消が競合した場合にも元の資源IDを回収へ渡し、回収の確認まで結果を確定しないことを確かめる。これらは実Docker・実AIでの取消や終了後状態を実測した結果ではない。

## 準備値生成のOwner移管

乱数・資源名・認証Home環境は、Executorの実試行準備と構成の組立てを通して確認する。ソース本文の構文木抽出と手書きの代替実装は使わない。二Providerの資源名、Hash不正、63文字境界、Buffer型、要求する乱数の長さ、予約環境名、不正入力の拒否を確認する。Factory・構成・通常実行接続の既存試験も併走し、局所試験だけで実境界成立を主張しない。DIの安全な入力捕捉は撤去しない。

## 共通通知による分類済み結果の搬送

DI共通実行Ownerからの通知で、null、UTF-8出力量、上限一致／超過、Signal＋終了0、出力超過＋Signal、終了126／127を確認する。実行分類と終了値分類は独立した既存型・優先順を使い、通知例外とPromise拒否でも一次失敗を保持して回収へ進む。Executorの有限接続では分類の参照同一性と終了値の最終結果への一致を確認する。通知前の取消で従来通知しない区間も既存試験で維持し、技術分類からAI成功・資源不存在・保存確定を推定しない。

## 回収・照合の内部限定と共通入口の維持

低位回収Factoryの試験用接続をtests/supportへ分離し、回収・構成照合・init判定・出力上限の有限試験は同じ内部正本を使う。共通公開入口の試験も併走し、内部関数の直接成功だけで上位成立を推定しない。configのIdentity・空性・親相関、close一回性、ID欠測時の完全構成、既知IDの最小照合、取消後の発行停止、出力上限・異常入力を維持する。Root集合からの撤去と製品利用側の旧参照零を別に確認する。

## 環境公開入口と内部検証の分離

環境低位操作のRoot撤去後も、共通環境APIの実本文を有限のbackend／Engine／restart／repair依存へ接続し、元入力・Signal・通知・Promise、診断順序、不正mode・unknown・cleanup未確認を維持する。低位の有限試験は元Ownerへ明示importし、依存差替え後に動的importする順序を維持する。Root全体をmockした成功だけで統合を主張しない。Root公開集合と内部関数の非公開を別に検査する。

## 共通資源入口の同期性と固定Directoryの接続

resource-recovery結合試験のWindows入口では、製品の同期処理から固定CLIの有限代役までを通して、三軸の不存在・存在・不明を区別する。実IDだけを削除し、処置前とinspect後の取消では削除を発行しないことを確認する。resource-dispatch契約試験では、公開inspectIsolation／cleanupIsolationが技術種別で振り分け、Container同期結果とDirectoryの元入力・null・元Promise参照を維持する。probe-configurationは元実ID・名前・Label、完全構成診断、削除前取消、三軸不存在を確認する。有限代役から実Docker・Nativeの成立を主張しない。

Docker修復では、repair-host-operationsが固定の停止要求と発行分類、3用途の退避と元・先・親の前後照合を確認する。repair-disposal-compositionは保存済みの修復結果と現在の許可を同じ対象へ結び付け、読み取りの途中で不明になれば全体を返さない。repair-directory-disposalの合成試験は削除要求前の拒否と、要求後の部分失敗・取消を区別し、削除要求が完了するまで結果を返さないことを確認する。Windowsの実リンクを使う試験は別に実行する。

## 静的カタログと作業指示（Task Packet）発行時の追加通信先

新Catalogの実本文で、両Providerの固定値と旧正本の一致、CodexのImageとprimary／alternate配置の相関、Claudeに架空の別配置がないこと、実I/O入口の呼出し0を確認する。追加Hostは正規化・既存契約式のHash・32件受理／33件拒否・getter／Proxy／疎配列拒否・返却後の不変性を反証する。metadata取得と通信条件readyを同一視せず、不正集合はnetworkPolicyがblockedのまま返る。

Coordinatorは作業指示の発行ごとに`.crdd/config/network-policy.json`から追加通信先を読み取る。毎回対象リポジトリのルートを確認し、取得した一覧をその回の発行用に固定すること、設定の変更を次の読取りで反映すること、読取り不能時に`blocked`と理由を返すことを確認する。認証構築では追加Host引数なしを固定する。旧四入口のRoot不在と、検証Scriptの新入口接続を確認し、内部正本の低位反例は維持する。実AI・Docker・実通信・保持物による確認は本単位で行わない。旧Command・全資源Cleanupの収束は別に評価する。

## 環境共通入口の所有移管

環境受付の実本文はDIのdocker-desktop/operations.tsを対象とし、backend・Engine・restart・repairのleaf依存だけを有限代役へ置換する。backend→Engineの逐次観測と全分類／cleanup不明、mode欠測・未知・余剰field・getter・Proxyの要求0、restart／repairの誤配送0、元入力・Signal・Promise・結果／例外の同一性を確認する。Executorでは同じDI公開関数の直接再exportと型接続を確認する。新関数そのものを代役にして受付検査を置換しただけの試験を、実本文の根拠にしない。実Docker観測・再起動・修復はこの移管回帰で実行しない。旧Command表現は製品から撤去して固定Requestへ接続済みであり、現在の候補を回帰・独立確認する。全資源Cleanup・Root全体の収束は別の未完了範囲である。

## DI共通IF移行中の最小識別照合と非秘密構成

資源集合の共通観測はDI resource-inspection契約試験で公開inspectIsolationから実捕捉・集約へ接続し、低位接続だけを有限代役にする。任意の技術key、未要求の接続0、既知ID、二回目だけ不明、明示候補と空候補、最初の不明で停止する技術条件、取消、実測Snapshotのみの返却を確認する。既知IDの最小照合と欠測ID発見時の完全構成照合は別の実関数へ有限CLI応答を渡して反証する。

Executorの既存Attempt回収試験はattempt/recovery.tsの実投影・相関とDIの共通観測本文を結合し、VM dataのRealmを搬送してから実Request検査を行う。旧config借用の模擬値も絶対Pathへ追従し、検査省略や旧fallbackは追加しない。Coordinator側の元ID・Checkpoint・通知失敗・取消・回収結果の利用は同じ公開APIで回帰する。Source配置・型Ownerの移管を実Docker・実AI成立へ換算しない。

通常実行・資源観測・単独回収が同じ固定の `--config` 指定先を使い、設定用Directoryを作らないことを代役で確認する。既存の旧config回収は停止下に限定し、空・中身あり・リンクを区別する。Docker資源の不存在や所有Processの終了は、それぞれ別に確認する。旧Probe実行・fixture・分類、旧Runtime二型、cleanupResourceSetは試験支援へ分離し、製品Source／Rootへ再流入しないことを配置試験で確認する。実利用の固定Probe記述は、Image・名前・Label・Engineと現行profileを独立期待値で確認する。profileのDocker CLI説明値は署名検査撤去後の条件を使う。旧有限試験の成功は現行共通Ownerや実Dockerの成立証拠にしない。

通常Attemptの結合では、実Executorの入力構築から実DIのcapture／compile／Ownerまで通し、最下位Filesystem・Processだけを有限化する。両Providerの正常、必要通知拒否、取消を比較し、stdin・Seccomp・保護Mountと元Snapshotを確認する。ポインタFileの元型・内容差は新品のRepository内試験領域で別に確認する。元不存在が反証された後の二番目の資源操作0、単独回収通知の理由保持、単独回収の資源終了通知と最終Cleanup通知の分離も確認する。同期Container単独操作は従来の同期性・三軸不存在と完全構成入力の検査を維持し、明示的な三識別field入力ではfresh ID・名前・Labelを確認する。中途半端な構成・余剰fieldを三識別値へfallbackさせない。SnapshotのHost Path有無とCompletionの表示値を一致させ、外向けDTO／保存Schemaへ技術Snapshotをそのまま転送しない。

元Receiptの実IDがある回収では、構成差の正対照とID・名前・所有Label差の負対照を分離する。Image・Command・環境・Mount・Init・Network構成差だけでは元対象の削除を拒否しない。実行前と診断の完全構成検査、ID欠測時の限定発見・構成照合・発見実ID通知、Directory固有条件は維持する。同名replacement、inspect不明、不正JSON、複数応答、通知失敗、Process終了不明、削除後の残存を成功にしない。

ResourceSnapshotは非秘密構成だけを返し、Command値・環境値が含まれないこと、構成欠測を空集合へ補完しないこと、返却値が元inspectの後発変更で変わらないことを確認する。Executorの単一Container観測が同じSnapshotを搬送することも確認する。認証はReceipt通知拒否後も元実IDを保持して前進を止め、終了不明では回収を発行しない。補償処置の必要通知失敗では削除0を維持する。

三用途の共通入口接続は、通常Attemptの五資源・九操作・既存期限・stdin・通知、認証のHome／対話条件、Probeの固定構成をそれぞれ照合する。通常・単独Cleanupを同じDI Ownerへ接続し、元SnapshotとReceipt・ID欠測由来・通知後の構成再照合・単独取消後の追加処置0・固定設定パスを反証する。通常Attempt／認証Completionと資源集合inspect／cleanupのSnapshotは、同じ技術観測から搬送し、上位への全構成保存義務を追加しない。旧製品入口の残存検索と公開Rootの不在を確認する。有限代役の回帰成功を実Docker／実AIの再成立としない。

認証の共通DI接続では、両Providerのstatus／loginの固定構成、Homeの読取り／書込み、Repository Mountなし、対話方式・既存期限、受領ID保持、Snapshotの非秘密性を検査する。終了0＋認証済み、終了1＋正規未ログイン、終了1＋認証済みの矛盾を対照にし、最後をunknown／blockedへ閉じる。suffix・Home・管理所在の型変換Object、Proxy、getter、余剰fieldを、getter／toString呼出し0で拒否する。Factoryでは管理領域を取得せず、上位Recovery受付後にexclusive作成し、既存・差替え・非空・観測不能を元実体や不存在へ補完しない。元の空Directoryだけを非recursiveに終了し、existing_idleの旧資源回収より前に管理領域を取得し、回収失敗・再入場失敗でも、自作の空領域だけは終了条件を確認する。

共通DI入口の契約試験では、元準備の一回使用、コピー・constructor経由の未検査入力・prototype変更・疎配列・管理所在省略の拒否を確認する。全要求が同じ固定の `--config` 指定先をCLIへ渡し、Receipt通知前の元実ID保持、通知失敗後の前進停止、未終了時の削除0、回収完了後のCompletionと取消受付終了を反証する。要求起算と開始観測起算を分け、要求起算でも観測済み開始の通知一回、開始観測未着時の期限維持、command終了後の後着通知0、通知例外の捕捉と回収接続を確認する。

Probeの利用側は、実Executorによる固定Image・payload・三Mount・利用期限・出力上限の構成搬送と、上位のIntent／Receipt二保存・不明時の元参照保持・完了事実投影を別々に検証する。有限DI代役を使う上位試験から、物理Process終了・実Dockerの不存在を推定しない。通常Attempt・認証への同じOwnerの接続が未確認なら、Probeの成功を三用途全体の成功へ拡張しない。

DIの純粋な共通Lifecycle検証は`docker-isolation/tests/integration/isolation-lifecycle.contract.test.ts`が所有し、EM資源BookへのReceipt／回収記録と両ProviderのExecutor接続は`coordinator/tests/integration/isolation-resource-record.contract.test.ts`が所有する。ERB-IT-004と元のケースを維持し、技術保証とモデル記録の対応を別のOwnerで確認する。

## 検証専用Probe・回収代役・認証取消の反証

DIのprobe-lifecycle契約は固定三所在の後発Object変更を採用せず、Bindingによる元実体差・観測不能をready後と終了後にも拒否する。異常入力、Running不明、SIGTERM失敗、期限超過、遅延通知、attachのjoin不明を分け、一次理由と終端理由、追加start／removeなしを検査する。Coordinatorの上位検証Callerは固定値・同じ実ID・二保存を搬送し、Owner Queryを渡さない。

Executorの回収試験AdapterではcleanupObserved欠測時の旧同期操作呼出し0、元回復参照と未確認結果を確認する。全削除代役は非同期CleanupとSignalへ追従し、inspectだけのrecoverObservedを削除代役にしない。認証は本番Factoryの結果搬送と後段分類を通し、両ProviderのDI取消、取消とProcess終了不明、作成Receipt欠測、通知保存失敗を分離する。上位が実際に検出したHome Lock喪失の理由は既存Coordinator試験で維持する。実AI・実Dockerや過去保持物での検証は行わない。

## 旧有限試験の固定所在・Session Receipt保持契約

独立ロードは各RootのOwnerが確認する。DIのpackage-boundaryは上位モデル・Executor・Coordinator・Workbench・MCPを拒否してDIだけを起動し、旧相互ロードのEM枝はEMの既存package-boundary ITへ移す。各枝の子error・signal・exit・固定markerとERB-IT-014を保持し、Moduleロードだけから保存や実Dockerの成立を推定しない。

固定構成の旧argv OracleとRuntime、および対応するplan／Effect cleanup／fixed-runtime試験はExecutorが所有する。実Seccomp Resolverの全11条件とDirectory実体観測はDIのcommand-runtime試験へ残し、旧argvへの所在搬送二assertはExecutorへ分離する。型・Factoryの混在試験はExecutorの既存公開境界試験へ移し、元assert・Traceを維持する。

有限Runtimeの構成型負例はFactory自身の引数から取得し、settings／二所在の必須性とreadonlyを維持する。Home解放は引数なしで、共通Lockの保持引数を型契約から選べないことも確認する。固定Probeの評価・非同期搬送は分類関数の戻り値へ結合し、状態値・欠測・理由の既存反例を維持する。

有限Sessionの五型は実装と同じ`docker-isolation/tests/support/session.ts`へ置き、DIからExecutorの試験用型を参照しない。上位の有限試験も同じ宣言を直接使い、通知の同期／非同期、観測欠測、任意Cleanup観測、取消と終了の区別を維持する。型の所在変更を製品Sessionの再導入や実Docker保証とは扱わない。

本節のcommand-runtime等は、tests/supportへ移管した旧候補の過去の有限反例を保持する契約であり、現在の製品入口が成立した証明ではない。現行の実Executor→実DI結合、三用途の共通Owner、通常・単独回収の根拠は先頭のDI共通IF検証節へ接続する。

DIのcommand-runtime契約で、own-dataの二所在だけを受理し、旧Query・accessor・Proxy・欠測を拒否することを検査する。使用Directoryの元実体を保持し、管理領域・tmp・Home・Workspaceの差替え後に追加Docker要求がないことを有限代役で確認する。新品Repository-local領域では同PathのDirectory差替え、不存在、junction拒否を実Filesystemで観測する。Probe契約では入力Objectの後発変更を採用せず、Factory後の元実体差で開始を拒否する。通常回収はSessionの明示Receiptを使用し、欠測を旧Reader・名前推定・未要求へ補完しない。通知失敗、Process未終了、取消、未知資源、二重清掃なしは既存Suiteへ接続する。これらは実AI・実Dockerの成功証拠ではない。

## Container観測・回収の共通化と検証専用処理の分離

通常回収と単一Container回収で共通の有界inspect解析・実ID限定削除を利用し、不存在軸を維持する。既知元IDは実ID・名前・所有Labelを照合し、構成差だけでは回収を拒否しない。ID欠測時は発見時と必要通知後の削除直前に従来の完全構成照合を要求する。単一Containerの実行前／構成診断ではImage・完全Command候補・User・能力・Device・Network・Mount実体の各不一致を反証する。

Executor既存資源入口でpresent／absent／unknown・Running肯定・非秘密Snapshotを分け、初回・照合後・削除直前の明示取消で後続処置を停止する。取消後も同じconfigのcloseだけを実体確認して一回実施する。上位が呼出し前後の検査と処理中の排他保持を所有し、途中Owner失効の自動検知は保証しない。必要通知のthrow・誤Promise・後着Reject・pendingによる次Effect拒否は維持する。

DI共通回収を通常Sessionと単独再入場の双方から利用し、全Receiptの処置前検査、未要求／提出済みID欠測、発見ID通知完了前の削除0、通知後の構成変更時の削除0、Process終了不明時の追加Docker要求0、既不存在の再削除0、別ID／名前／Label・同名replacement、close後の処置0を検証する。認証は元DI計画との順序・名前・種類・IDの照合、accessor／Proxy拒否、通知前の元実ID保持と通知不成立後の前進停止、補償回収の必要通知失敗時の削除0、通常と単独の同一回収処理を反証する。型や模擬成功から実Dockerの成立を推定しない。Coordinator回復は元記録・世代排他・exact IDを維持し、不明時に処置せず同じ参照を返す。

取消検証と意図的な残存の作成は、手動検証器が呼ぶ `tests/support/probe-verification.ts` の公開関数を読み込んで確かめる。技術境界を有限代役にし、作成前Intent・受領の保存、実ID・管理領域の相関、取消終了と回収の観測、失敗時の元の回復参照を確認する。受領通知の別IDと受領保存後のパスの変更は、関数本文でなく入力と観測値を変えて反証する。残存作成は別の結合試験で実Host記録を読戻し、両保存の後にだけ同じ対象が開始へ渡ることを確認する。製品から手動検証器を読み込まず、合成の技術結果を実Docker・実AIの成功として扱わない。

## Executor結果検査の責務整理

未使用の結果文字列検査は削除し、結果の相関OracleはExecutorの試験supportへ移管する。通常Rootから試験専用検査への接続がなく、開始拒否、元回復ID、Home、五清掃条件と三状態の検査を維持する。Codex観測の検査はAI Adapter内部へ移し、通常Root非公開、内部検査失敗時の成功抑止、同Processの型付き結果搬送、製品Sourceから検証用Sourceへの依存零を確認する。未信頼JSONを読む検証ツールだけが既存の検証専用入口を使い、現行・旧三形、欠測維持、Proxy／getter／特殊prototype・余剰・部分欠測・数値境界の拒否とCoordinator最終投影を検査する。一次故障のターン数診断は正常な1・3・100を不正報告として受理せず、小数・0・負数・safe範囲外整数だけを不正数値診断として受理し、非canonical数値文字列を拒否する。これはターン数上限や保存済み旧診断の書換えではない。実AI・Docker・過去保持物は操作しない。

## Executorの明示API契約

公開Executorはstart／cancelのsignatureを明示し、Factoryがその型を満たすことを確認する。実装のReturnType／Parametersから公開契約を導出しない。選択三項目は全存在・全不存在の正例と六つの部分集合の型負例を確認し、型検査のexpect-error未消費を成功と扱わない。既存callback拒否・取消のinvalid／duplicate／要求・終了観測の相関と元Control／Promiseのlifecycleを維持する。

構成・準備・隔離接続も既存の名前付き契約を再利用する。固定所在入力の必須性、Session Receiptの明示と欠測時の未確認、生Process注入拒否、準備拒否のplan:nullとProvider開始0を確認する。同期prepareは完全選定・試行番号・Home四値を直接計画へ保持し、独立した準備Store・取消・消費・期限を設けない。実Executorの取消・一回開始・清掃と元回復参照を維持する。型負例・純粋分類・有限代役の成功を実AI・実Dockerの再実行へ換算しない。

## Executorの明示結果型とFactory入力

単発実行の境界縮小では、上位正本を削らず、Executor向け実値から作成時刻・速度設定・助言Task／Projection Hashと不要Pathが除かれることを確認する。型検査だけでなく元callback宣言を有限代役へ接続し、exact key集合、全保持値、元の選定結合・Packet Hash、消費回数と他Effect 0を照合する。Script／data URLのfixtureも同じ最小値へ追従させる。上位の全PathとDocker Isolationのmanagement借用を不要と解釈しない。未完の準備Owner・Plan・回復終端分離を、この投影試験の成功から完成扱いにしない。

型Owner整理では共有型と非exportの準備専用型を区別し、別名・空の型演算・Docker清掃型の重複を再導入しない。両Providerの正例、購読種別不一致、Codexへの作業量追加、Claudeの作業量欠測、回復相関・助言四項目・完全選定・試行番号・Home四値・選択通知の欠測、任意Command目的を型負例で固定する。旧Authority制御参照・準備時計・二WeakMap・固定旧key数を条件にせず、現行の直接計画とExecutorの実開始・取消・清掃を確認する。型負例をRuntime拒否の証明へ置き換えない。

両Factoryは名前付きObject一引数と`StartResult`／`CompletionResult`の明示返却型へ揃え、結果型の正本を`attempt/types.ts`に置く。開始のProvider不正・準備拒否・準備後実行拒否・成功の四経路を実公開Factory宣言で確認し、準備失敗表示と選択三値の値・null・省略を維持する。準備内部fieldが結果や変数経由の余剰propertyから再流入しないことをReflect.ownKeysのexact集合で検査する。終了の五清掃条件と三終端状態、内容・二観測・所見・回復Capabilityのmask条件は維持する。今回の削除は準備内部診断の開始結果への混入に限定し、保存形式・理由値・公開Root集合を変えない。

## Executorの共有定数と結果Factoryの配置確認

共有する固定語彙は責務内の`attempt/constants.ts`で所有し、理由・用途・診断段階の値と順序、凍結、準備用途と失敗理由の対応を維持する。検査実装への逆依存、Root公開APIへの追加、互換転送は作らない。`createStartResult`による開始成功・拒否と清掃後の`createCompletionResult`の整理では、開始成功のexact Control／Promise・凍結・選択metadataと、既存の開始拒否8組合せ・清掃32組合せと3終端状態の相関検査を維持する。

## Executor内容型と実行結果の分離

### Executor共通Lifecycleと環境mode

無指定の共通型は三用途Unionとして確認し、kindで絞ったExecutorと要求・StartResult・CompletionResultの相関を型正例へ接続する。未絞込みの任意入力開始、Attempt取消の入力省略、認証取消への余分な入力、認証要求のAttempt overload利用、RecordProjection<"isolation_probe">は型負例で拒否する。Projection既定Unionへの認証投影代入、共通StartInput／Callbacks／取消タプルの用途別値の受渡しも確認する。Rootから撤去した三つの環境型は公開再export集合に残らず、mode別要求から元入力へ、関数から元結果へ型が接続できることを確認する。ReturnType由来の公開別名は追加しない。

事前取消は認証／Probeの公開startで拒否し、実行・清掃要求零、取消理由と重複開始理由の区別、再開始不可を確認する。外部Signalの登録前・登録境界・登録後取消、Handler前後の登録、一回配送とReject捕捉、外部取消後の明示duplicate、finish後のlistener零・追加配送零を標準AbortControllerで観測する。Probeの初回読取り故障は開始拒否、Bindingの第一／第二mkdir・環境構築失敗は用途別のlifecycle処理のblocked結果と上位Host清掃へ接続し、Container／Processの未発行とHost領域の清掃を混同しない。結果構築throw時の共通終端も確認する。

共通実行制御はlifecycle/execute.tsの短命Controlを正本とし、三用途に独立した開始済み・取消済み・終端BooleanやAbortControllerが残らないことを照合する。事前取消、重複開始／取消、終了後取消、遅延接続の取消配送一回、配送Reject後の再配送零、Cleanup保留中の取消と結果固定後の受動通知再入を確認する。Attemptの不正Control／managementでは共通取消を消費しない。Process終了不明で追加Effectを止め、cleanup不要／不能を成功へ補完しない。公開Requestのkind欠測・未知・accessor・用途矛盾は準備前に拒否し、既存の型・各Consumerの実値へ接続する。

公開IF統合では、Executor<K>・StartInput<K>・StartResult<K>・CompletionResult<K>・CancelArguments<K>／CancelResult・ExecutorCallbacks<K>を各用途から検証する。Kの混同、Attempt管理参照なしの取消、認証へのAttempt専用abandon、Probeへの非該当通知登録を型負例で拒否する。結果kind・共通statusと既存認証三値／Probe実体観測の対応、重複開始拒否時の追加Effect零、元Control不一致、同期通知の誤Promise、受動通知のthrow／Rejectで確定結果が変わらないことを維持する。用途別の結果・通知・Executorの旧Root名は撤去し、新しい形を利用側・検証scripts・exact field検査へ接続する。保存DTOの形式変更や過去結果の移行を同時に実装しない。

既存ERB-IT-004／ERB-IT-014に共通Lifecycleの順序・一次失敗保持・清掃joinを接続する。Attemptの通知待ち中取消・Home競合・必要通知拒否、認証の正常／取消／Process終了不明／清掃不成立、固定ProbeのIntent／Receipt拒否・構成差・実ID回収を維持する。認証の通常完了は技術清掃を含み、上位保存・Home Lock解放とは区別する。旧idle記録の回収→保存確定→再受付の順序、unknownの同一回復参照と追加Effect停止は維持する。

restartDockerEnvironmentはrestart／repairごとの元入力・Signal・通知・Promise・結果を照合する。mode欠測・未知値・accessor・余剰fieldでDI要求0を確認し、失敗後のmode切替や自動再試行を認めない。これらの有限代役試験を実Docker Desktopの再起動・修復、実AI、過去保持物の処置の成立証明にはしない。

AI AdapterのTaskResult／AdviceResultを内容型の正本とし、ExecutorのCompletionResultで内容・実行観測・清掃・検査済み所見を区別し、是正許可は受領後のCoordinatorだけが所有する。非AI試験では両Providerの編集・レビュー・助言の解析、容量／Role／JSON拒否、正常完了、取消、Revision失効、清掃不明、通知例外、所見返却と保存callbackの拒否、上位での是正許可発行条件を確認する。正常完了と清掃確認と内容ありが共同成立しない結果では内容と観測と所見を公開しない。通常RootはcreateExecutorによる準備・開始とcancelに限定し、中間処理と試験用構成は公開しない。Coordinatorの最終公開投影は既存のexact結果を維持し、Capabilityを保存内容へ追加しない。実AI・Docker・過去保持物はこの非AI確認の対象外とする。

共通のProvider結果APIは、用途に応じてTaskResult／AdviceResult／Probe内容を型で絞り、Envelopeだけの成立を内容成立として返さない。用途とfieldの不一致、Role不正、許可参照欠測、内容形不正、巨大出力、両Providerの搬送異常を公開APIから検査する。Envelope単独試験は内部抽出宣言へ接続し、製品入口の成立と区別する。

旧単回是正の方式では、初回と二回目のレビュー所見返却を、次試行許可から独立して確認した。Coordinatorの許可は同じCompletionResult・handoff・終端観測・Home／Mount／Recovery・操作／選定と初回Reviewerの相関が成立する場合だけとし、コピー、別参照、欠測、取消、approved、空所見、件数差、二回目レビューでは発行零を確認した。合成の所見本文を最終DTO・診断・実Writerの保存bytesに含めないことも当時の検証条件だった。これらは現行の是正周回の上限や最終所見の保存条件には用いない。

## 現行の独立レビューの機密保護

独立レビューの試行内の安全条件を `ERB-IT-004` で確認する。Coordinatorの `work-attempt-execution.contract.test.ts` では、初回レビューと是正後の再レビューを対照にする。合成の機密本文は読み取り専用の空ファイルで覆い、元の本文を保つ。名前に機密が含まれて投影できないときはレビューを起動しない。対象の機密値を送信入力に含めず、覆ったファイルがあるレビューでは是正せず、安全な所見を同じ試行の保存結果から読み返せること、確定後に代役の資源と試行のロックが残らないことを照合する。合成例を使う局所の結合確認であり、実Provider・実Dockerや、文書の候補保存・採否は対象外とする。

## Docker IsolationのDomain非依存化 — 2026-10-30

`ERB-IT-014`の技術checkpoint・保存値は、上記の各Owner独立受理表とCoordinatorの公開保存接続で確認する。本番Machineの通知列をEM内部decoderへ直接通す比較試験は設けない。DI型の成立を保存成功や資源観測と同義にせず、Coが確認済み保存と読戻しを観測する。新品Processで各Packageが上位Packageを解決せず自身のRootを開始でき、DIが記録Writer／Readerを公開しないことを確認する。

`ERB-IT-003`／`PRL-IT-013`のProbe記録の実保存・Hash・token・Root／子実体・部分欠測・置換・故障OracleはCoordinator新Ownerへ追従し、診断の二保存と取消・公開結果の相関を維持する。DI公開API exact集合、coverage母集団、Symbolの一実体配置、検証記録Toolも追従する。実AI・Docker再起動・過去保持物はこの確認で操作せず、通常回帰と実境界の未実施を分ける。

## Task／Advice共通入口・結果とOwner移管 — 2026-10-30

薄型化の確認では、用途構成をExecutorの`resolveIsolationCommandInput`へ集約し、正規構成とAuthority原本を別々に反証する。Executorの`tests/unit/binding.contract.test.ts`は旧DI検査の新Ownerとして、両Provider・三用途、Digest、Role／Mount、別ProviderのPolicy、未知用途、metadata故障注入を維持する。旧九Commandの用途・順序・全argv差、部分Token差の反証は試験専用CompilerとScriptの有限Oracleへ限定し、本番Requestの成立根拠に換算しない。元Tokenを全出現箇所で変えたコピーは構成比較だけで拒否できると主張しない。

本番のRequest接続はExecutorのattempt-common試験で、旧payload上限・予約名・Path拒否、旧Command field不在、深い不変性、同じRequest参照、五資源・九stepと期限、通知・失敗・元Snapshotの搬送を確認する。DIの共通Lifecycle／Snapshot試験は実Compilerを通し、有限Process・Directory境界で固定read-only-root等のargv、安全条件、取消・通知失敗・回収未確認を反証する。構成診断は予定設定と実成立を分け、秘密値を含めない。既存Executor／Coordinator試験は原本一回消費、別Owner・コピー・Revision差・借用Path差・Effect前拒否を維持する。新しい実AI・Docker境界の再成立、観測・回収とRoot全体の収束は別の未完了範囲である。

Task／Adviceの応答内容正規化はAI Adapterが一実体で所有する。Domainにあった内容検査は保存Consumerがなく、元UTをAI Adapterの`tests/unit/provider/task-result.contract.test.ts`と`advice-result.contract.test.ts`へ移管した。既存の`tests/integration/catalog-loading.contract.test.ts`で欠測・余剰field、Path traversal、大小文字重複、件数上限、所見field、decision相関、getter／Proxy、全拒否理由と固定Schema／Command Hashを確認する。Executorの既存結果試験はEnvelopeから内容検査までの結合、固定理由、実行観測の搬送を確認する。Domainの保存Schema・Writer・遷移は変更せず、是正Capability・一回消費・次試行AuthorityはCoordinatorに残す。

レビュー要約は、Codex・Claudeの両方で、明示指定した実行用の解析結果にだけ入ることを確認する。通常の結果のJSONと正規化された内容、編集役に渡したレビュー出力の拒否、非0終了には入れない。元のレビューを保存する結合試験と通常照会での非開示は維持する。

| 確認対象 | 所有する試験 | 正常・反証条件 |
|---|---|---|
| Coordinatorの共通`prepare(PreparationInput)` | 両Providerの上位準備契約、DI接続代役 | 用途別exact field、完全選定・試行・Home四値の保持、別Operation・役割・Provider・Packet不一致の拒否と直接plan返却 |
| 助言内容 | AI Adapter `tests/unit/provider/advice-result.contract.test.ts` | 四区分・容量・重複JSON Key・許可参照。ExecutorはEnvelope解析との接続を検査 |
| 共通completion | Executor単独試験・公開境界試験 | Task／Adviceとも清掃後の型付き内容。旧六中間APIがRootへ存在しない |
| 是正許可のOwner | Executor `task-summary-delivery.contract.test.ts`、Coordinator `work-attempt-execution.contract.test.ts`と`task-packet.contract.test.ts` | Executorは正常完了・清掃確認・未取消・是正要求時だけ所見を返す。任意の完了通知が失敗しても、確定した結果を変更しない。資源の不存在を確認できなければ所見を返さず、元の回復参照とHomeの排他を保つ。Coordinatorは同じ試行の回収確認済みのレビューから、その直後の是正周回だけに一回使用許可を発行する。別操作・欠測・取消・承認・空所見・件数差・周回違いは権限にしない |
| Command結合 | Coordinatorの既存助言Command／Packet契約 | DIへ移したHashの同一性、同意前Schema固定、Command差替え拒否 |

内容検査失敗は清掃後のblocked結果と固定理由へ接続し、技術清掃を未成立へ改ざんしない。試験台帳とSymbolを各Ownerへ追従する。実AI・実Docker・過去保持物の操作はこの確認に含めず、新しい実境界の成功を主張しない。

## Executor単独Packageの確認範囲 — 2026-10-30

単独Packageの確認では、上位のTask順序・Workbench HTTP・MCP搬送を完成条件へ混ぜない。ExecutorのRoot APIから一Provider一試行を確認し、計画、準備、開始、通知、取消、結果、清掃、元証拠の相関を別々に検査する。既存の`ERB-IT-002`／`ERB-IT-004`、`RCM-UT-016`、`ERB-UT-023`を利用し、新しい検証台帳やRuntime機構は作らない。

| 保証と主な反例 | 単独で再実行する試験 | 観測する終了条件 |
|---|---|---|
| CoordinatorなしのRootロード、必要な公開集合、不正開始、無効Control、import副作用 | executor/tests/integration/public-boundary.contract.test.ts | 上位依存解決なし、Effect呼出し0、私有Map・内部Key・形式タグ定数の非公開 |
| 上位準備の完全選定・試行番号・Home四値・管理参照、同期拒否と開始後の元回復参照保持 | coordinator/tests/unit/execution/attempt-preparation.contract.test.ts | 計画を直接返し準備Storeを作らない。実開始・実清掃・回復引渡しの有無を区別する |
| Codex／Claudeの正常・待機中の取消・清掃不明・発行前通知の失敗 | executor/tests/system/manual/verify-provider-attempt.ts（公開境界試験から実行） | 公開Executorで発行順、終了・清掃待ち、同じ回復参照、専用Homeの排他と試験領域の処置を確認する。隔離は有限代役で、実Dockerや実AIは発行しない |
| 製品公開Factory、両Providerの内容・取消と記録 | coordinator/tests/integration/provider-attempt-host.contract.test.ts、provider-real-cli.contract.test.ts | 公開createExecutor→共通DIの有限CLI接続、必須通知、Home生存・解放、Receipt・回収・元Completion、親IPCを確認 |
| 固定構成の非秘密診断投影 | executor/tests/unit/observation.contract.test.ts | 元操作・Providerの相関を保ち、Command・Home Pathを公開しない |
| 任意診断の同期例外・Promise拒否、必須通知待機と取消 | executor/tests/unit/notifications.contract.test.ts | 受動通知の故障を実行結果へ伝播させない。必須通知が拒否されても隔離代役の清掃一回を待ち、元の資源IDと回復参照を清掃終了通知と最終結果へ渡す |
| 開始基本条件と固定Commandの完全照合 | executor/tests/unit/plan.contract.test.ts | 基本検査の成立を完全計画の検証と混同しない |
| 一次故障診断の閉形式 | executor/tests/unit/attempt/validation.contract.test.ts | Executorの固定語彙を使い、未知理由・不正な報告ターン数を拒否する |
| 発行側と保存側の理由集合 | coordinator/tests/unit/provider-advice-output.contract.test.ts | Executorの発行型に保存専用の2件を加え、実行モデルが公開する保存語彙と型・値を照合する。保存処置の成立は確認しない |
| 回復応答の元参照と結果不明の区別 | `coordinator/tests/integration/docker-probe-completion.contract.test.ts`、`coordinator/tests/integration/split-recovery-process.contract.test.ts` と `work-attempt-execution.contract.test.ts`。管理CLIの表示への写像は `crdd-server/tests/integration/coordinator-management-cli.contract.test.ts` | 別参照を返さず、元の観測不能を不存在へ変換しない |
| 終端の共同条件 | executor/tests/unit/attempt-result.contract.test.ts | 物理清掃四条件と保存受理の32組合せ×三状態を区別する。保存拒否でも技術解放の観測と元回復参照を維持し、Task成功へは昇格させない |
| Home技術Leaseの取得・解放・Owner終了 | executor/tests/unit/attempt-common.contract.test.ts、executor/tests/unit/task-summary-delivery.contract.test.ts、executor/tests/integration/attempt-cancellation.contract.test.ts | 取得拒否・例外ではDocker要求0。回収を確認できた場合は保存通知拒否でも解放は一回。回収不明なら元の排他を保持し、明示終了は同じOwnerと回復参照に限る。別Owner・別参照・進行中・二重解放を拒否する |
| 編集・レビューの両Provider結果、Role、未知Envelope、曖昧JSON、容量、件数、Path、Turn metadata、Cost、限定是正証拠 | ai-adapter/tests/unit/provider/task-result.contract.test.ts（Executor試験から移管） | 閉形式、非秘密診断、生出力非公開。是正証拠は原本一回だけ |
| 助言の両Provider Envelope、許可参照外、空参照、曖昧JSON、公開Schema | ai-adapter/tests/unit/provider/advice-result.contract.test.ts（Executor試験から移管） | 形式タグなしの結果を受理し、形・容量・根拠参照の検査は維持。失敗は本文なし |
| 試験HostのReceipt・保存拒否・排他解放・元終端 | coordinator/tests/integration/provider-attempt-host.contract.test.ts | 相関不成立で成功・清掃へ丸めない。合成領域だけを回収 |
| Home事前確認の観測不能・元Lock・既存名導出 | executor/tests/integration/provider-home-boundary.contract.test.ts | 模擬サービス上の有限取得・解放と不明保持。実Homeには触れない |
| 単段検証CLIの非対話実行、IPC、異常close、取消、親切断、診断、保持・清掃 | coordinator/tests/integration/provider-real-cli.contract.test.ts | 事前の人間承認を前提とし、非TTY・確認入力禁止の代役でも同じ有限試験が成立。子closeと技術終了と物理削除を別判定。試験代役以外は起動しない |
| 単段Taskの編集・投影レビュー・開始後取消 | 同上。入力・物理Oracleはexecutor/scripts/task-trial.ts | TaskのModel・役割・三Mount・単一File・内容Hash・Directory Identityを照合。通常／cancelの終端相互取違え、未知生成物・partial・実体変更は保持。両Providerのreviewerを通常APIへ接続。Tool件数は診断に限定し、正規review結果・物理Oracleが成立する反例では件数だけで拒否しない。全Tool禁止証明は追加の完成条件にしない |
| 作業役・レビュー役・下層の助言の出力が正式な解析入口へ届くこと | executor/tests/unit/task-summary-delivery.contract.test.ts | 実Executorが標準出力をそのままAI Adapterの公開解析入口へ一回渡す。承認されたClaudeレビューでは清掃確認後に正規の結果・ターン数・報告された使用量を返す。不正な応答では固定理由だけを返し、清掃不明なら公開側は清掃未確認と元の回復参照を返し、下位の固定理由は信頼された終端観測に限定する。どちらでも不正な本文を返さない。既知の警告付き認証成功、未認証・不明、Claudeの非MaxとAPIキー方式も区別する |

このController故障注入はCoordinator側の専用Session代役に限定し、Executorの共通試験代役へ旧形式を戻さない。Claude委譲では現行の隔離手順の順序と、清掃に渡した資源IDを確認し、元のモデル選定と回復参照を確かめる。Serverの説明文表示診断は、AI Adapter内部の解析を複製していたため撤去した（H14）。いずれも実AI・Dockerは使わない。

この表は、あらゆるOS故障・Docker故障・Provider障害を網羅するものではない。本番Factory試験は隔離手順を有限代役にし、専用の試験領域では実ファイルでHome排他の取得・解放・不明時の保持を確認する。実Engine、通常のHome、実認証、実Container回収、Host喪失の成立は模擬結果から主張しない。既存のCodex／Claude単段実試験とDirect／Isolated実試験はCHGの対象改訂版付き結果を参照し、今回の等価な配置整理で新たに再送しない。

単段CLIの清掃試験では、今回所有tmpの任意名・多段Directory・空／非空通常Fileを回収する。名前allowlistは持たない。非link・単一link・realpath一致、全treeのmetadataと子一覧、10,000 entryの逐次列挙を検査する。link・特殊File・realpath差・読取り不能・entry超過・親inventory差・File Identity／size／mtime差は保持する。初回棚卸し不成立は削除零、途中失敗は残存を保持し、tmp完了前に作業領域・終了記録を除去しない。元結果と物理清掃は別々に確認する。

この表の網羅対象は公開責務と終了条件であり、行coverage率や件数だけでPackage全体の安全性を証明しない。実境界の保証に影響する変更が見つかった場合は、影響と限定試験条件を先に提示する。

## 最新版CLIと指定Modelの非AI確認 — 2026-10-25

`ERB-IT-004`で、Codex Task／助言の共通CLI・Host・bwrapの由来とHash、用途別レシピ、Task時の固定Schemaを再構成する。Host欠測・Hash差・誤レシピではContextへの書込み0とする。`ERB-IT-002`で現行固定ImageとGPT-6.1 Solの計画から権限引数を取得し、合成Workspaceの書込み、Provider Homeの読取り・書込み拒否、sentinel不変、network none・read-only root、Hostのhelp終了、Container停止・exact ID回収・不存在を実観測する。Hostのhelp終了はModel実行中のRPC・Tool処理の実証ではない。

試験自身の要求前失敗、create非0、不正stdout、inspect失敗をメモリ代役で反証する。64hex検証前にIDを処置へ使わず、要求前又は実資源回収確認後だけRoot実体を再確認して削除する。create結果不明又は回収不明ではbind元Rootを削除せず、exact Root・確定済みID・理由・七日後の再評価を診断し、回収完了とは表示しない。名前による強制回収や新しい回復機構は作らない。

CLI実設定の非AI確認は通信なし・空Home・認証情報なしで行い、構文・設定読込みと認証要求／DNS失敗を実AI成功と分ける。Claude Opus 5.5の実Subscription利用可否、Codex Code Modeの実Task結果・取消・回収、Direct／Isolated編集E2Eは、今回の非AI確認とは別の承認・結果を必要とする。

## 認証確認の一次失敗診断（ERB-IT-002）

認証出力の三値は診断であり実行許可ではない。非0終了では三値すべてを既存拒否とし、終了0でも未認証・不明なら本体開始前に停止する。次Commandへの診断残留、認証用途以外・応答なし・終了値欠測・未知三値の保存や実Provider検証Toolでの受理を反証する。正規の警告付き認証成功では従来の成功条件を維持し、一次失敗なしを確認する。現在状態・操作履歴と検証イベントの閉形式を揃え、欠測を否定へ補完せず、生出力を保存しない。取消・清掃・同じ回復参照の既存保証は変更しない。

Claudeの非0終了分類は既存`ERB-UT-032`と`ERB-IT-002`で確認する。既存三subtypeと既知stderrの優先を維持し、明示失敗の`errors`配列に加え、`success`ラベルでも`is_error: true`の`result`にある既知の理由を分類する。認証説明・明示HTTP 401は既存の認証失敗理由、未知の説明は一般の非0終了理由になる。非0と終了0で同じ出力を与え、通常回答・不正な型・NUL・重複key・深いJSON・未知形を診断に使わないこと、大きさだけで既知理由を失わないことを確認する。固定理由以外の本文・秘密値を結果へ出さず、Controllerの一次理由とcleanupを分離したまま搬送する。合成入力の分類成功を過去の実Claude失敗原因の確定、認証有効性、実Provider成功又は再送許可へ換算しない。

B3〜B5の旧Docker構成一致検査は、Docker Isolationのtests/support/isolation-plan.tsとunit/execution/command-plan試験に有限Oracleとして維持する。これは旧用途・順序・全argv差の履歴上の反証であり、現在のRequest接続の証明にはしない。現行のRequest正本化・DI実Compiler接続の義務は本書の薄型化・Request接続の段落に従う。助言のProvider Adapterと結果中継は一つへ統合し、既存の四つの一回実行／取消／cleanup不明／例外Oracleを統合後の受付から確認する。Profile・Catalog・Task／通信Hash・Repository非共有・元Host参照を維持し、編集Taskや追加Reviewerへ変換しない。局所成功を実AI・実Docker・正式全項目Passへ読み替えない。

非ゼロ終了と通信異常の搬送は、現行Executorの `attempt-common.contract.test.ts`（`ERB-UT-023`）で確認する。既知の運用失敗と未知の出力を分け、九つの隔離操作で観測済みの終了値欠落を期限切れ・出力超過へ読み替えない。清掃とHome解放を確認した公開結果には固定理由だけを返し、信頼された技術診断では元の終了値・バイト数を照合する。生出力はどちらにも返さない。期限切れで子へ停止を発行し回収する責務は、Docker Isolationの `isolation-lifecycle.contract.test.ts`（`ERB-IT-004`）で、期限前に自ら終わった子との対照を含めて確認する。

B2の排他は、人間が採用した単一Host・協調wx方式へ切り替える。旧Worker／Supervisorのready往復・喪失通知・子終了専用試験は撤去対象であり、現在の保証として維持しない。`ERB-IT-003`は共通Lockの実Process競合、正常解放、Crash残存、元世代照合、停止下の明示再入場へ接続する。Coordinator側は共有HomeのScope、Host清掃前の保持確認と未確認結果の保全を検証する。項目の正式結果・歴史Evidenceを、Source移管や試験削減だけでPassへ変更しない。


独立評価器・旧署名・旧codec専用の開発義務は撤去した。通常実行・保存・共通Lock・回復は既存Ownerの契約で維持する。具体的な残存確認は`ERB-UT-044`で行い、旧方式の本文・試験を残さない。

## 追加通信条件の純粋構成（2026-10-21）

接続確認では、`ERB-UT-023`の搬送設定再検査・Proxy引数への固定搬送・通信なしPython実Source確認、`EST-IT-004`の専用同意廃止と通常認可維持、既存Workbench／Orchestratorの公開受付を使う。表示時期待Hashを要求へ搬送しないこと、各段のTask Packet発行時の追加通信先の再読取り、発行済みの値の不変、同じ試行中の設定変更の後続段への反映、読取り不能・不正値の拒否、ログインへの追加設定0を反証する。専用送信同意・確認コード・Grantの正例は廃止契約として退役し、通常の認可・送信範囲・Packet一回使用の検査は維持する。TaskはConsoleを取得せず、資源追跡ではunacquiredとして反証する。Provider／Docker要求0と、既存のFile読取り・操作準備を区別する。

明示Pythonを使う局所確認はTypeScriptとの正規形・Hash一致と不正設定時の起動拒否を確認し、未指定時は明示skipする。公開DNS24／32件の受理、33件拒否、一件でも非公開IPを含む拒否、全接続試行の単一15秒期限、失敗Socket closeと成功Socketの所有移譲も実Sourceへの有限代役で反証する。実通信は承認済みのProxy＋合成Client断面でnpm／pip取得、未許可Host・直接通信の拒否、取得後待機の取消・元ID回収を別々に観測する。認証を含む本番全体、実通信中の取消、実AIの成立へ拡張しない。個別実測結果は[変更記録](../../../99_Roadmap/Changes/CHG-000082/docker-isolation-source-structure.md)を正本とする。

`ERB-UT-023`の`network/policy.contract.test.ts`は、Provider別固定Hostと最大32追加Host、253文字・label63文字、ASCIIのみ、URL・port・IP・wildcard・末尾dot・正規化後重複の拒否を確認する。小文字化前のUnicodeも拒否し、getter・Proxy・hole・余分fieldから許可集合を作らない。順序・大小文字・固定Host重複が同じ実効集合ならHashを一致させ、返却Policyを深く固定する。用途・Provider・443 CONNECTもHashへ結合する。DNS実観測・Python Proxy・Image・本番の認可はこの純粋試験の対象外である。

## Image実行定義とBuild入力の分離（2026-10-21）

`ERB-IT-004`の資産相関試験で、通常公開APIが取得Archive・Binary・Sigstore Hashを返さないことと、Build入力を明示的に読んだ場合に既存レシピ・Schema／設定期待値と一致することを分離して確認する。`ERB-IT-001`の既存bwrap取得・Seccomp条件、`ERB-UT-023`の助言Image・CLI位置・init条件、`ERB-IT-031`の版／内包Hashの観測Oracleは接続先だけを変更し、既存の期待値・拒否条件を維持する。実Image試験は明示許可時だけ実行し、通常回帰でDockerを起動しない。

Hostから渡すSeccompはImageの外なので、実行時の実体・容量・Hash照合と変異拒否を維持する。`--pull=never`、固定Image指定・構成読戻し・元ID回収の既存試験を保持し、禁止booleanやDigest文字列だけを実強制の証拠にしない。Build入力の期待値保持は署名検証の実行結果ではなく、通常試験の成功もImage取得・Build・実Provider・追加通信先の成立を証明しない。

## WorkbenchのHTTP検証とTask試験器（ERB-IT-021への直接接続）

分割試行で編集・レビューの段階を終えるときの通知を、同じ試行ID・操作ID・提供元・役割・周回に結び付ける。代役の提供元とDockerを使う現行試行では、段階通知とExecutorの境界終了通知を取得器へ渡し、実際の分割保存にある識別情報・回復参照と照合する。複数周回、取消、通知書込みの例外、終端保存の再試行を検証し、段階解放と試行全体の終端を別々に観測する。パスや所見本文を通知せず、診断の失敗が試行の終端・回収を変えないことを確かめる。合成フレームを使う取得器の試験は、欠測・誤帰属・破損などの反例として区別する。

検証HTTP子のIPC入力を`ERB-IT-021`で確認する。旧stdinの書込み例外・pipe故障はsend例外／callback失敗／channel欠測・送信前切断へ意味対応させ、未到達・backpressure・遅延callback・stdout/stderr・frame／close故障の義務を維持する。正式子で非string、256KiB超過、多byteによるbyte超過、曖昧JSON、余分field、非loopbackを拒否し、HTTP零・自然終了・IPC切断を確認する。二件通知、受領前切断、parse／HTTP失敗で最大一HTTP・購読解除を確認する。独立合成Serverへ正式子を接続し、send返却直後の親22秒停止中でもHTTP完了・子close0が進み、期限延長・再送なしで受理できることを反証する。この試験は本番Serverの応答性能や実Provider成功の証明ではない。

読取りToolの`httpTiming`は正式mainの出力で閉じたfield集合・safe integer／null・固定stage／route／method・512件上限・dropped非負・subscriptionsClosedを検査する。実loopbackでServer受信／finishとOwner／Client時計を確認し、別port／address／pathの除外、元結果・例外の同一性、相関不能のnull、通知上限、解除後の記録停止を反証する。Client／Server番号の一致だけで相関を推定しない。Server closeを保留・拒否しても、その待機前に購読が解除され、元のcloseFailure以外を作らないことを確認する。有限代役の成功を前回Claude遅延の原因確定・解消又は再送許可と扱わない。

Workbenchの内蔵相談を撤去したため、旧相談の公開HTTPや試験器は現行の検証範囲に含めない。合成HTTPによる搬送・期限・終了の確認はTask試行とセッションの固定経路で継続し、単発Taskの受付と取消の検証とは区別する。

合成編集試験器の終了処置も`ERB-IT-021`の有限反例で確認する。受付前失敗・受付応答不明では別ID取消／Task再送0、受付後の観測失敗では同じIDの取消一回と結果受領後のServer closeを観測する。取消成功・未確認・例外・別ID・実行中返却・close失敗を分け、最初の通信失敗を保持する。通信診断は応答前／本文受信中、期限発火と清掃abort、既知／未知codeを区別し、秘密本文を出さない。有限代役の成功を実Provider再試行、今回残存の回収成立又は公開取消HTTPの実証へ拡張しない。

外部AIなしの有限Ownerと公開HTTPで、一Provider一回・固定入力・明示同意と引数拒否を確認する。標準Network ID差と構成差、既存Container／利用者Network変更、未知追加、重複、不正型、取得・parse・容量等の観測不能、cleanup不明を反証する。一次失敗＋close失敗を分離し、timeout後の完了競合でも成功にしない。比較成立だけでProvider結果・個別回収・全E2E成立へ換算しない。旧Lock Workerは撤去し、その子起動・listener・exit専用契約を現行保証とは扱わない。汎用StoreはWorkerを撤去し、`RFD-IT-021`の実Filesystem境界と共通Lock ITのwx・残存停止・明示再入場へ接続する。

## Workspace方式の追加検証条件（2026-10-17）

検証HTTPクライアントの期限は`ERB-IT-021`で経路別に反証する。作業領域リソースの一覧・個別取得・差分のGETはHTTP60秒・親65秒、Task試行の取得・開始・取消とセッション取得（`GET /api/session`）はHTTP15秒・親20秒、共通の終了確認は2秒とする。有限時計で設定値・期限超過・一回abort・Reader回収・子の終了未確認・遅延応答・再送なしを確認し、実loopbackでは15秒超かつ60秒内の作業領域応答と別の経路の15秒拒否を確認する。時刻観測の例外で一次結果を変更しない。この確認は検証器の待機上限であり、製品の性能や任意Repositoryでの完了を保証しない。

Coordinator借用接続の追加断面は、`ERB-IT-006`の通常二役割・一回是正・範囲逸脱停止・取消、`RFD-IT-013`／`PRL-IT-013`の実GitでのDirect／Isolated入力搬送・開始dirty基準・二Task継続・元Tree／Branch保全、`ERB-UT-023`の三Mount計画と回収観測照合に割り当てる。旧Bundle準備／保存へ進まないこと、Reader拒否でfallbackしないこと、欠測を変更なしやTree保持済みへ補完しないことを確認する。局所代役の成功を実Provider・公開E2EのPassへ拡張しない。

Workspace実行先の引渡しは、Serverでは認可済みProjectと保存記録・既定配置の照合までとし、実Worktreeの観測をCoordinatorの実行側に集約した。実Gitの合成試験で、引渡し区間のGit起動は16回から8回（Server側を除去）、次いで2回（`worktree list` と `for-each-ref` 各一回）になった。既定の変更状態の観測は別に維持し、対象だけの確認では不正なBranch名と未解決の間接Refを拒否する。専用BranchのHEADが進みステージ済み・未ステージ変更があっても選択でき、ロック中・別対象は実行側で拒否する。件数は引渡し区間の観測であり、Task全体の件数ではない。

独立レビューで検出した即時回収の期待値搬送不足は、`ERB-IT-004`の本番command-runtimeと有限Transportを通す五Mount正常／欠落／RW／Source差の反証で確認する。最終観測は`PRL-IT-005`／013でTaskAttemptから上位Task／Attempt／Operationへ搬送し、Direct変更あり／なし／欠測とIsolatedを区別する。`ERB-IT-006`ではHost意図／Receipt保存拒否の早期失敗も元理由と回復参照を保持し、変更なしへ丸めないことを確認する。metadata搬送を新しい耐久保存・採用・Tree現存証明とは扱わない。

現在のSecret区分は[DI共通方針](../../../06_Architecture/Details/docker-isolation/01_Architecture.md#workspace-isolation-policy)を正本とする。Direct／Candidateに同じ技術方針を適用し、開発用`.env`のdummy内容が読めること自体をFailにしない。`ERB-IT-001`〜004の追加条件は、Repository外・Git実管理領域・`.crdd`の書込み境界、Provider認証等の保護、用途別RW、取消／回収とする。本番SecretをGit・通常開発環境へ置かないこと、開発資格の本番権限なし・限定権限・期限は既存管理の構成・運用確認で評価し、模擬値やDIの成功を実Cloud権限検証へ流用しない。未確認は未評価として残し、自動Cloud検査や新しいRuntime Gateを捏造しない。旧隠蔽試験のFailは歴史として保持するが、新方針の不合格へ流用しない。Source共通化・新条件の実境界はNot Run。

[Workspace詳細](../../../06_Architecture/Details/coordinator/05_Workspace.md)の`docker-isolation.workspace-borrowing`（ARCH-000008）を追加する。`ERB-UT-023`は読取り助言／許可された変更依頼の分類と最小投影、`ERB-IT-001`〜004は新対象からの実Mount・Process開始／終了・取消・一次失敗とcleanup・観測不能を確認する。公開Taskの公式CLI・結果・終了後資源の総合観測は`ERB-ST-005`、Serverの取消・中断後に同じ回復参照で再入場する総合確認は[QA-000003](../QA-000003/quality_definition.md)の`PRL-ST-004`で扱う。`PRL-IT-012`／`PRL-IT-013`はServerと保存の有限結合であり、実Provider・Dockerの総合確認は未実施である。Git Worktreeの分離をSandboxとみなさず、未許可Repositoryへのアクセスと、共有Git管理情報への書込みを拒否する。Direct AI書込み／共有Gitの許可が未決なら新Effect前に停止し、継続Workspace・元変更・他Task成果の保全と実行資源の回収を別に観測する。基準DI完成は新方式の実Mount・全Provider経路の成功証拠にしない。

本節の新方式全体はNot Run。以下の限定実測だけを区別し、既存Local Itemの元結果・旧方式のEvidenceを新方式へ継承しない。詳細Schema・操作許可・dirty／Commit処理の未決は該当実装前の停止条件とする。条件区分は正常・境界・準正常・異常・回復を扱い、UTの値判定、ITの実保存／実Git／実Mount、公開ST、利用者UATを相互代替しない。

2026-10-17のDirect最小構成の合成実証は、`direct-mount-boundary.integration.test.ts`で`ERB-IT-001`／002の設計調査用の限定断面として実行した。通常編集・固定Pathの11観測後、hardlink別名による元dummy内容の読取りでFail停止し、二構成目・後続刺激はNot Run。Git書込み・秘密file別名読取り・全Directの失敗を実測したとは扱わない。Host不変と試験物回収を確認し、結果・限界は[変更の調査記録](../../../99_Roadmap/Changes/CHG-000082/workspace-runtime-inventory.md#承認済み一回の実証結果と終了2026-10-17)へ接続する。この限定反証は新方式Local Item全体の正式結果ではなく、上記Not Runや既存Evidenceを上書きしない。

その後の明示承認により、同じ試験器の目的を固定Path書込み境界へ限定して更新した。Directory型／ポインタfile型の二構成とも、Source書込み・開発dummy.env読取りの正常対照と、`.git`／`.crdd`の固定Path書込み・rename・unlink拒否、Host不変、自己資源回収が成立した。試験器の局所二件と実Docker一件が成功。詳細は[実行版Hashと限定結果](../../../99_Roadmap/Changes/CHG-000082/workspace-runtime-inventory.md#固定path書込み境界の承認済み限定結果2026-10-17)を参照する。前回のhardlink読取りFailを解消した試験ではなく、Secret完全隠蔽・全link経路・任意Repository・実Provider・新方式全体のPassは主張しない。

Reviewer向けの追加観測は、同じ二構成で作業ツリーを読取り専用にし、通常ファイルの読取り・書込み拒否、固定の`.env`・`.git`・`.crdd`の元内容が見えないことを実Dockerで確認した。合成した`.env`は同じパスでファイル型とディレクトリ型を切り替え、空の同型マウントで覆う。Reviewer専用の明示実行で二構成・計10観測が成功し、元の機密ファイルとディレクトリ内のファイルを含むHost不変、自己資源の回収、専用試験領域の削除を確認した。別名・入れ子のGit管理領域などは未実施であり、通常ファイル本文の機密保護や実Providerでの成立は評価していない。既存のReviewer受付は変更しない。

Reviewerは、単発TaskとObjectiveで共通の実行経路から、選択済みWorkspaceを読取り専用で使用する。`readPaths` をReviewerの範囲指定として使わず、CLI／Transportへ追加の指定を導入しない。Executorの書込み範囲・外部送信先の判定は維持する。試験ではGit無視ファイルの認識済み機密、同型のファイルとディレクトリ、入れ子Repository、旧候補の失効および元データ不変を確認する。読取り専用マウントは検査後のホスト編集を固定しない。実Providerを含む製品経路のE2Eには、固定Pathの実測を流用しない。

公式配置Imageの`ERB-IT-031`は、既存Host専用試験の独立Caseで通常entrypointの版表示と三実行物Hash取得を分離し、実Image IDで結合する。AI Adapterの固定配布Identityを期待正本とし、Image既定entrypoint／User／Workdirと各Containerのnone・非root・read-only・cap-drop・no-new-privileges・Host mountなしを実inspectで確認する。Warningは有界の元stderrを用途別に保持し、消去や空への正規化をしない。元ID・名前・Label・構成の再確認後だけ自己資源を回収し、ID／名前／Labelの不存在とRoot清掃後だけ完了を表示する。作成結果不明では名前だけで削除しない。通常Profileの純粋Oracleは誤版・各Hash差／欠測／余剰・別Image・出力／終了不明と一次／清掃失敗の三組合せを反証する。この配置物確認を再Build、取得元再検証、Code Mode Host機能、認証、助言・取消やProvider E2Eの成立に拡張しない。

[実機検証器](../../../40_Develop/docker-isolation/tests/integration/docker-host.integration.test.ts)と通常試験は、同じ判定・報告の関数を使う。版と三Hashの照合は一次失敗・清掃失敗がない場合に限る。借用Mountの検証では、CLIの終了確認とContainerの停止がともに成立する場合だけ通常経路の回収へ進む。例外回収でも明示停止を要求し、不存在は照会がエラーやSignalなしで終了し、所定の不存在応答が観測できた場合だけ確定する。診断の保存失敗、回収不能、試験領域の不存在未確認を一次失敗と分け、借用MountのContainer回収または結果保存が確認できなければ試験領域を保持する。通常試験では、有限の代役でこれらを反証し、一次失敗のない正常対照では自作領域への実保存と清掃後の不存在も確認する。実Dockerの局所起動・隔離・清掃を確認した結果には数えない。

共通Lockの旧`typescript-child-entrypoints.contract.test.ts`は、固定Worker入口とともに撤去する。共通Lockは子Processを生成しない。非公開Primitive検査は、現存する公開APIと実Callerを正本に追従する。削除した入口の拒否試験を新方式の実行・取消・回収の保証へ流用しない。

隔離Packageの依存配置は`package-boundary.contract.test.ts`で現行src全数と同じ判定による反例を確認する。既知Node builtin、同Package src、Platform AccessのRoot公開入口だけを許可し、type-only／再export／literal dynamic importの上位依存・PA内部参照・未知moduleを拒否する。非literal dynamicは未検査のまま通さず拒否する。この限定静的検査と実Rootの必要API存在は`ERB-IT-004`の前提配置だけであり、完全なTypeScript構文解析、敵対Sourceの安全性、実Effectの拒否や隔離成立は主張しない。

現行資産の相関試験はREQ-000044由来の構成前提として、既存`ERB-IT-004`のunknown gate試験へ接続する。Docker Isolationの`image-recipe.contract.test.ts`は、DockerfileのCOPY／ENTRYPOINT、版・実行Path、ビルド入力が設定／SchemaのHashを宣言していること、Codexの両レシピのHashおよび両Providerの公式実行物の照合値を確認する。設定／Schemaの実bytesのHashはAI Adapterの`tests/unit/claude/plan.contract.test.ts`と`tests/unit/codex/plan.contract.test.ts`が自身の期待値で照合し、ビルド入力の期待Hashと実資産の一致を照合していたCheckerのリポジトリ検査は撤去した（D-R11）。この照合はDocker Isolationの試験が持つべきものとし、現在は未実施である。Coordinatorの`isolation-assets.contract.test.ts`は公開計画と隔離構成の配置相関だけを確認する。ClaudeのManifestは固定版と対象Platformに対応することまで照合する。廃止した自動準備入口の搬送試験は残さず、準備時の照合と停止条件はDIの手順へ接続する。未知状態での次Effect拒否自体は既存の実行境界試験が所有し、この局所試験をLocal Item全体のPass、公式実行物のHash検証、実Build、Image検証、Provider／Docker実境界またはE2Eの成立根拠にはしない。旧署名配布の収集・graph検査とは区別する。

Sessionの署名配布依存撤去では同じ`ERB-IT-004`で、旧三入力fieldの拒否、期待Source Hash差、旧配布API呼出し0、元admission tokenの欠測／初回失効／再確認失効、新token最終失効、同Artifact内容の別実体とborrow時だけの失効／例外を確認する。cleanup初回も元Identityへ結合し、失効を新しい観測で上書きしない。各確認を省く実本文変異、元tokenと新tokenの個別照合順、実観測由来のScope／期待Hashの結果搬送を確認する。これらの局所結合から実Native・Provider・Dockerの実境界成立を推定しない。

開発実測のSource入力は既存`ERB-IT-004`で、固定Scopeの内容Hashと実体Hashの分離、必須Source欠落・空・link／hardlink・途中差・各上限を確認する。列挙は上限内の逐次読取りと同handle回収を確認し、Fixtureは既存のRepository検証済みRootと同handle清掃を使う。既存実測Toolの読取り専用入口は、RuntimeRoot／packet／Task準備より前の分岐、同じ期待Hash、余剰引数拒否、非Authority、実体Hash非公開と生成0を確認する。Windows junctionの実反例はHost Profile、それ以外は通常Profileで選択できるよう、Owner script・固定母集団・Catalogを同期する。これらの読取り試験を、Session全体・実Bootstrap借用・Provider発行・Docker回収・E2E成立へ拡張しない。

成果物種別: Quality定義
Quality ID: `QA-000006`
検証目標: OS、Process、Container、外部CLIおよびAI Runtimeの意味を推測せず、要求から終了後状態までを段階別に確認する
主な試験段階: Unit／Integration／System
状態: Canonical
維持責任者: Qual-Lab

## 修復退避物の後続処置（検証未完了）

残存包装の集約では既存`ERB-UT-023`で24構成の九argv全文Hashを移管前へ照合し、Proxyの固定包装だけからの投影、二env欠測／重複／順序差、別purpose・包装外decoy・payload追加と不正認証環境名を反証する。合法な別profileは上位`ERB-IT-004`で元Provider相関へ接続して要求前拒否する。Seccomp実物の等価移管は同ITで、同一Pathの実読取りとfile／link／realpath／容量／Hash／読取り前後Identity差／例外のnullを確認する。上位のMount返却・Authority0／Docker0は既存準備義務を維持し、値・実体照合の成功を実Container隔離の完成へ拡張しない。

Task回復の固定技術組立は既存`ERB-IT-004`で、本番の回復入口、実ファイルシステム、有限のHost観測・子プロセス代役を使って確認する。構築時には設定用Directoryを作らず、CLI・環境を取得しない。各要求は環境→Owner／CLI→最終Ownerの順に確かめてから発行する。初回観測の失敗ではCLIの実体を確定せず、確定後の再照合失敗では再観測せずに拒否する。別の回復接続でも確定した実体を再照合し、余剰のgetterを読まず、取消・終了後に発行せず、旧configを自動で変更しない。上位の`ERB-IT-014`では借用所在・同期Owner確認と現在状態保存の接続を確認する。いずれも実Dockerや再起動の成立を示さない。

Probeの本番固定binding移管は既存`ERB-IT-004`で、platform→CLI観測→同期management読取り一回→固定環境領域生成の順序と複合拒否理由を確認する。読取り拒否・Promise・不正所在では領域生成0、各要求直前は同snapshotを再検証し、全Callerは同bindingと同じHost相関を維持する。Image／Name／Label／Engineの保存用記述は全六profileの実作成計画と照合する。上位四投影Suiteの二保存・rollback・私有参照消費・Host世代排他のOracleを下位単体試験で代替しない。製品から外したAttach三故障のready／overflow／終端要求一回／closeは下位`ERB-IT-002`の実Node子で確認し、上位ST・実Docker取消の成立へ拡張しない。

Probe回復記録の既存Host記録Ownerへの集約は`ERB-IT-003`で確認する。実Writer→Readerの初回null ID／確定ID再保存を独立期待の全文・末尾改行・時刻・nonce Hash・token Hashへ照合し、旧tokenとHost／Probe混同を拒否する。token四軸・別Root・記録／Root／子の実体差・種別差・link・未知子・観測例外、分類での部分欠測とmountでの必須四用途拒否を分ける。本番Callerの前後二保存とfresh回復順は引き続き`ERB-IT-004`で確認する。記録保存や読取り成功を実Docker不存在・回復成立へ昇格しない。

実行loop移管は既存`ERB-IT-002`／`ERB-IT-004`へ接続する。DI Session返却前hook0、固定九purposeの順序、同期保存／受理Gateのfalse・throw・Promiseと再入取消による次要求0、全五CREATEの取消中Receipt先行を確認する。Process開始失敗は通知0、開始保存はReporter→Taskの既存順とし、false／throw、技術completion前後、永久保留中の取消／自然終了／期限でDI清掃一回が確認Promiseに依存しないことを反証する。Provider待機300秒はDI開始観測直後から起算し、旧上位await後起算と区別する。上位の最終成功は確認settle前に公開せず、遅い結果から再発行しない。取消と失敗の競合でHandle終端一回、清掃中／終端後の取消で元技術失敗を上書きしないこと、元清掃結果・元Runtime・元計画・両Owner一致とコピー拒否、終了後のcallback／登録参照0を確認する。既存Windows Process Gate（当時の名称。H14で廃止し、現行は `Windows Only:` 試験）は新Ownerへ接続し、Candidateの非本番表示を実Effect0や実Docker成立へ読み替えない。

保持の正式な確認は下記の分割保存の契約に従う。CLIの`PRL-ST-001`では、入力ID一致・期限欄の正規UTC・相関不正・解除不明の終了値を確認し、再観測していない技術情報を補完しない。

分割保存の保持Callerの`ERB-IT-014`では、同じ回復参照を保存してから技術観測を開始すること、破棄判断の保存を拒否した場合に清掃を発行せず同じ退避物と判断待ちの記録を保全することを確認する。明示保持で判断時刻と同じ実体を示す対象だけを記録し、7日後の見直し期限を算出することを確認する。確定後の修復・保持の再送で技術処置・資源照会・書込みを繰り返さない。現在の確定は `completedAt` によって確認し、旧修復履歴へ依存しない。退避物と保存は実ファイル、Dockerの外部操作は代役で確認する。7日間の連続保持や実Dockerの成立はこの試験から推定しない。

修復結果の`ERB-IT-014`では、技術実行の終了時、正本置換前、最終読戻し中にHEADを変更しても、元の回復参照で最終観測と結果を確認できることを実保存で確かめる。履歴・終了は確定せず、結果の保存から新しい処置を許可しない。保存先の実体または保存資格の喪失、元版不一致、保存不明の拒否は維持する。Dockerは代役であり、実修復成功の証拠とはしない。

保持を含む修復の終端は、分割保存の`PRL-IT-013`で確認する。結果の正常・保持・回収、取消・回収不明の区別、同じ回復参照・元版での再入場と、確定後の再送で記録を変更しないことを確認する。旧履歴確認と旧操作の除去を終端条件にしない。

明示保持では判断時刻（`decidedAt`）と対象（`targets`）だけを保存する。初回保存時と再入場時に元記録の三用途ごとに対象の同一性を照合し、判断時刻の7日後を見直し期限として算出する。日付が範囲外の場合や旧形式の `reviewAfter` がある場合は受理せず、既存の記録を確認不能として保全する。期限の到来だけでは破棄を許可しない。`PRL-IT-013`で日付の範囲外、旧形式、別実体、用途交換、判断の再保存、元版の違いを反証する。既に共有履歴にある修復行は、見直し期限前または未解決の参照がある場合に保全する。これは履歴整理の条件であり、実物の破棄や修復完了を許可しない。

通常更新で回収済みの状態を巻き戻さず、同じ元版を指定したセッション開始だけで開き直せることを`PRL-IT-013`で確認する。保存途中の再入場では同じ元版と候補を照合し、同じ本文でも別のファイル実体に置き換わっていれば成功としない。

分割修復の回収判断と用途別進捗は、正規UTCの判断時刻・三用途の回収状態・元結果を検査する。一用途だけの更新を許し、別用途の進捗変更、判断時刻の改変、一次失敗の上書きを`PRL-IT-013`で反証する。回収の未確認は終端成功と扱わない。

回収進捗の純粋契約は既存`ERB-UT-036`へ接続する。各用途の18tuple候補と合法10形の100前後組を三用途で検査し、独立固定行列によって初回意図飛越し・要求不明消去・不存在確認後の追加発行・他用途変更を拒否する。余剰／欠測／継承／Accessor／Proxy／未知値の拒否、trap 0、全層の凍結・独立コピーと入力不変を確認する。三用途の一つでも確認欠測なら値上未終端とし、unknown要求を残した終端を許す。過去観測unknownからの値上進行と、現在fresh確認不成立なら実要求0というDriver義務を分け、純粋試験から後者の成立を推定しない。旧九処置checkpointへの混入拒否と既存回帰を維持する。

修復の確定後に別の処置を受け付けられるかは、分割保存の修復記録とDocker Taskの受付を使って確認する。修復が未完了または回収不明なら受け付けず、元の回復参照を維持する。修復の履歴行は受付の条件にしない。この確認は実Docker・Hostの起動を証明しない。

[限定回収設計](../../../06_Architecture/Details/docker-isolation/01_Architecture.md#修復後の退避物回収採用済み実装未完了)を既存`ERB-IT-001`／`ERB-IT-014`へ接続する。三用途それぞれの正常回収と、別ID・別Scope・同名別実体・親差替え・source同実体・非使用不明・未許可型・観測不能の削除0を確認する。実体型の許可集合とOS削除意味の確認前に実回収を開始しない。通常成功、保持引渡し未成立、境界不一致、部分回収／確定保存失敗の四群を反証し、実対象の不存在と兄弟・現在sourceの保全を別々に観測する。

現在の分割修復では、保存中断後に同じ回復IDで再入場し、元のチェックポイントと一次失敗を保全する。回収済み対象への再削除0と、未観測・観測不能の非成功を確認する。履歴一行への投影や、旧操作を除去した後の履歴照会は、現行の分割修復の受入条件ではない。

調査用保持の7日は判断時刻から固定し、期限欠測・時計不明／逆行・期限到来から自動削除や完了を導かない。保持判断保存、期限付き責任引渡し、現在操作除去、同Rootでのfresh Task開始は別に確認する。通常回収と期限付き引渡しの両経路が利用側まで成立するまで未完了を維持する。試験件数・合成結果だけから実Docker、実AF_UNIX回収、Package全体完成を主張しない。

保持対象の選定と保持値の整合は、Docker Isolationと分割保存の境界で確認する。見直し期限を算出できても、無期限の再特定・実体の保全・自動破棄を保証しない。

保持照合の固定読取りも`ERB-IT-001`／`ERB-IT-002`へ接続する。三用途の元retainedとfresh二読取り、対応action tuple、現在の初期設定・対象Root・元Operation相関、各読取り前後の同期Owner・取消を共同確認する。明示保持だけにNode実体の非秘密metadata投影を認め、生Path・処置Authorityを含めない。元presentの消失を用途内nullへ丸めず、観測不成立は結果全体nullとする。expected非null／retained absent／not_requiredの継続世代と、新live sourceが存在する保持先一致は正例とし、過剰拒否の変異も検出する。用途写像差・交換、実体一軸差、二読取り間変化、三用途途中失敗、Promise／例外／失効、凍結・独立コピー・入力不変を反証する。読取りの成立から上位receipt保存・履歴期限前保護・引渡し完了・fresh Taskを推定しない。

## v0.22通常Runtimeの署名境界訂正

固定payloadの単一所有は`ERB-IT-004`へ接続する。移管前版から独立に固定した六payloadのSHA-256と作成全argvを期待値とし、実作成・純粋planner・構成期待の選択が一致することを確認する。現行Callerは私有Identityへprofileを必ず登録し、旧record採用一箇所だけが明示legacyを登録する。欠測・空・未知profileの拒否と、別合法profile・legacy候補の欠落／追加による照合差を反証する。上位の試験用三中継は撤去済みとし、固定argvはDI planner、本番のprofile・Probe ID・三Path・binding搬送は既存上位Caller試験で確認する。履歴的EvidenceのHashや旧recordを改名・書換えせず、構成投影を実Docker観測の証拠にしない。

固定Probeの取消・残存開始移管は`ERB-IT-004`へ接続する。上位二保存の後だけ同じ実ID・Probe名・三Pathを下位へ搬送し、三地点の所有読取りの失敗／Path差／不正返値、構成不明、ready／completion期限、SIGTERM失敗、overflow、join不明／例外と遅延通知を反証する。実終端要求数とjoin呼出し数は区別する。元失敗→join不明→上位cleanupの理由優先順、部分候補・post確認欠測・attach終端欠測・Host清掃欠測の公開非成功、私有absenceの同対象相関を実本文で確認する。稼働残存はstart一回10秒と前後観測、失敗後の再開始0・成功時の回収0を確認する。取消出力・猶予・終了値の分類は試験用の代役が持つものであり（`ERB-UT-038`は退役。下記）、合成試験を実Docker取消・実回収の成立へ拡張しない。

旧Verification Tool群の全Source集合・AST・body SHA一致は明示任意の比較検査とし、通常Runtimeの完成Gateから分ける。対象は固定したLegacy一Caseで、候補昇格のargv／cwd／結果搬送、coverage Tool引数、未知scripts追加、旧Orchestrator検証loader／結果置換を含む全体保証が任意側へ移る。通常側にはprivate import・Process所有・未知本番入口・実行Artifact出所等の個別反証を残す。混在File全体を任意化せず、Windows専用試験の有無によらず通常Runnerは同一Legacy一Caseだけを除外する。任意検査の不合格と通常回帰の状態は別に評価し、一方の成功で他方を補完しない。

旧署名Matrixからの移行では、`cleanup_withheld / parent_terminated`を既存`ERB-IT-003 / PRL-IT-013`へ接続する。実Writerの保存三確認と実Reader、Host開始、五資源未要求を確認した子が、清掃観測・finalizeを行わず終了値0で終了する形と、同期packet後に生存している子を外部親が既存Platform Accessで終端する形を分ける。親はfinally未実行だけでなく耐久state・実Host／markerの残存を確認し、別Processの現在Consumerによる同exact IDの回収、履歴一件、対象除去と兄弟本文／実体保全まで確認する。外部親終端では補助結果・closeと元子close／stdio終了を個別に確認し、負例専用fallbackを正例へ数えない。これらは実cleanup I/O故障や稼働Containerの回収試験ではなく、旧Matrixの稼働Container回収能力は別途検証する。

Probe inspect移管では既存`ERB-IT-004`へ、固定構成とpayload候補の各一軸差、三mountの欠落・重複・余分・別実体、実Repository-local Directoryのrealpath照合と読取り例外、DI falseと私有Container参照取下げ時の追加Docker要求0を接続する。上位の単一候補／既存集合の選択と三Pathだけの搬送を実本文で確認する。観測・回収群では、削除直前のfresh構成照合、完全実ID削除、実ID・名前・Labelの三軸要求の対象と順序、各応答の失敗・残存、削除しない不存在観測、Running falseの非昇格を確認する。Probe名は既存plannerの構文へ一致させ、dot・65文字・underscoreを三APIで要求前拒否し、64文字を正常対照にする。三軸の別合法値への搬送変異は全argv Oracleで拒否する。上位の下位拒否・例外・理由不正では私有参照登録／Host遷移0、成功相関はコピー・別対象・別Host／Root／CLIを拒否してexact参照だけ一回消費する。Host世代Ownerの実失効は別検証とし、実DockerやHost保存は別の検証義務に維持する。

診断Probeの作成ID・三軸不存在・完了応答の値分類を確認していた`ERB-UT-038`は退役した（D-R4）。分類関数は本番の経路になく、試験用の代役（`docker-isolation/tests/support/probe-result.ts`）にだけ残っていたため、代役自身の検査を品質の根拠にしない。Probeの作成・観測・回収の現行の義務は`ERB-IT-004`と実Docker・Host保存の別の検証義務が持つ。AI結果処理の`ERB-UT-023`は流用しない。

実Process消失の移行試験は既存`ERB-IT-003 / PRL-IT-013`へ接続する。実保存確定・Writer解放直後とHost開始確定直後を別刺激にし、同期通知・強制終了・finally未実行・親のProcess終端・Home排他再取得・実marker状態を個別に確認する。fresh子が同じexact IDを回復し、対象だけの物理除去、兄弟Host実体／本文保全、履歴一回と短命物不存在を要求する。初期切断の例外はmodel再導出の全文比較で限定し、五用途の要求状態・各field、実行評価、pending／token／物理状態差、対象参照・配送を個別反証する。実Process停止試験は実Dockerの作成・回収試験とは区別する。清掃pending前後の切断・失効／保存故障の追加確認と独立レビューが残る間は、この移行単位を完了扱いにしない。

2026-10-14の人間判断は[Coordinatorの三分離](../../../06_Architecture/Details/coordinator/01_Architecture.md#9-通常実行追跡正式配布の分離)へ接続する。CRDD独自署名・Manifest・署名Capabilityを通常実行の必須Gateから外し、署名E2E未実施だけを新経路の未成立理由にしない。通常Task・CLI・Workbench助言／候補・OrchestratorのSourceは旧署名Gateの引数・発行・消費を撤去済みである。専用静的検査・Coordinator固有署名Toolは物理撤去済みである。撤去後の全体回帰、本番の実Provider境界と全体E2Eは未成立として維持する。

| 既存Local Item | 維持する検証義務と訂正 |
|---|---|
| `ERB-IT-001`〜`ERB-IT-004`、`ERB-ST-005` | 要求・開始・Effect・取消・清掃・unknown・同じRecovery IDを維持。署名拒否で終わっていたCaseを本来の拒否条件まで到達させる。未署名通常入口から実隔離・結果帰還まで新しい実測が必要 |
| `ERB-UT-023` | 許可と結果分類を維持。署名／本文Hash一致や観測Homeの値だけでは送信・Repository／Home利用を許可しない |
| `ERB-ST-009`、`ERB-IT-014` | 既存修復の安全な運用介入・現在実資源観測を維持。旧署名版・Release chainによる再入場は旧方式比較基準であり、Commit／Hashへ置換しない。旧記録はフロントAI移行完了まで現在制御へ採用しない |

反証は、①未署名でも現在認可・固定入口・用途・Home・隔離条件が成立すれば実行へ到達、②署名成功／Hash一致だけでは実行許可0、③必要Artifactの差は同一性不成立として停止しPublisher偽装とは混同しない、④Root／入口／必要Hash観測不能は新Effect0、⑤既発行Effect・清掃不明・元Recovery IDを保持、⑥任意配布署名の失敗と通常Runtimeが独立、を用いる。通常Consumerの旧Gate撤去と、その取消・回収条件は現行Source・試験で確認する。専用静的検査・Coordinator固有署名Toolは退役済み、旧回復fixtureは未移行であり、過去成功・Case数・署名結果から新経路全体のPassを推定しない。新Local Itemを機械的に増やさず、Source切替時に既存項目の導出・Test・Evidence接続を再照合する。

旧署名資格の発行・消費・失効と一回消費／5秒寿命状態は退役した。旧資格の専用二Caseは退役し、旧Moduleを含む固定十八Pathの明示不存在と、現在の入口・Task・Native Sourceの旧依存不存在を確認する。Process poison／drainの入力読取り0は現在のTask入口でget・ownKeys・descriptorを確認し、External Send・Runner・fresh Processの既存義務を維持する。旧資格試験の撤去によってQA Local Itemの成立数を増減せず、撤去後の全体回帰や実境界の未成立を隠さない。

明示保持のCLI接続は`PRL-IT-012`／`PRL-ST-001`で確認する。現在修復IDだけの単独操作を受理し、欠測・不正・重複・全doctor操作との両順序混在を拒否する。実parserと本番router本文、CLI関数本文が同Root・Signal・exact ID・必須`retain`を既存APIへ一回渡すことを照合し、目的欠測・通常修復化・ID差替え変異を同じOracleで拒否する。保持の開始前取消はRoot／API 0、保存後取消は既存保持事実を巻き戻さない。表示前解除、解除不明・表示失敗後の再実行0、保持／履歴true・completion false・exit 2を確認する。不正／混在は実binでも引数処理で拒否し、子Process要求counterを観測する。これはCLI搬送と既存実Writer・保持／保存後取消試験の共同根拠であり、退避物実体の引渡し・新Task資源不存在・全Filesystem Effect 0を主張しない。

## 修復操作と保存の限定確認に対する限定確認

現在の公開回復入口も、本文不正・元版相関が不一致のpending・未知entry・binding項目破損を、技術回収前に拒否しなければならない。注入直後を基準に拒否直後の領域全文／実体と両Host実体を比較し、同exact ID、cleanup／history／completion非成立、保存・出版入口とHost回収0を個別に確認する。安全なRepository借用や読取りの到達を処置と同一視しない。fixture復元後だけ同じ正常回復へ進み、実WriterとHost回収の正到達をspy結合の肯定対照とする。旧journal／pointer形式の互換性や、正規foreign Repositoryの受理保証はこの確認の対象外である。

Host初期化の生成失敗・同期I/O不明・初期化前後の実Process喪失・rename後successor ID・同bytes別Identity・cached ID拒否は、既存Host記録試験をOwnerとする。Repository-localの明示親へ固定し、PRL-IT-013とERB-IT-003の接続を維持する。既定OS一時領域を選ぶ本番Callerの保証は明示親試験から推定せず、未置換の既定親Caseを保持する。

論理故障確認では、現在本文と私有beforeの両Bufferを、実行結果ではなく故障段階から実modelで再導出した期待全文・改訂・元版Hash・本文Hashへ照合する。同じcleanup値の追加版とcodec合法な元版Hash差も同じOracleで拒否する。正常二形・故障24形の限定確認は独立レビュー残指摘0であり、下記の実Process拒否とは別に論理故障Gateを閉じる。実Writer内部・Kernel／Filesystemの故障成立や実Dockerを証明したものではない。

Host清掃Ownerの故障反応は、現行のOwner照合とHost回復調停の本番本文を同一realmで評価する。各条件のMap・Owner・本文・故障は独立させ、処置前のRoot／Lock／世代失効・fresh本文差・Reader不明／解放不明・Lease保存拒否ではHost処置0を要求する。Host回復のblocked／例外、処置後のRoot不明、読戻し不明・解放不明・terminal記録欠測を成功へ変換しない。確認済みterminal本文だけをprivateへ反映し、停止状態が確定した同Ownerからの追加処置を拒否する。pending保存前後の実Writer故障はHost記録の結合試験へ接続し、旧Token二版・Marker・専用Host checkpointの代役は維持しない。この論理反証を実Writer／Kernel／Filesystemの内部故障や実Docker成立の根拠にしない。

初期Taskの清掃二切断は既存`ERB-IT-003 / PRL-IT-013`で、pending保存の三確認後と、物理Host回収後・confirmed Writer本体呼出前を実子Process強制終了に接続する。各子の終端後に親が元Root／markerの実体または両不存在、同exact ID、Home排他再取得、finally非実行、Writer到達数、非対象本文／Host実体保全を観測する。既存resource-cleanup同値保存による改訂更新を含め、実model候補の全文・改訂・元版Hashを要求し、状態名や固定版数だけで代替しない。pending保存前の要求拒否では実Writer本体とHost処置0、清掃済みからのfresh confirmed保存拒否では実Writer本体0・Host再処置0・元版と両不存在維持を確認する。公開operationRetained=nullから保持を推定せず、親がexact対象の現在本文残存を観測する。最後の正常fresh子だけが履歴一回・対象除去を確定する。同呼出し内の清掃後保存故障、Owner・Root失効、読戻し・排他解放不明と清掃故障は上記の論理反証で別に確認し、実Processの部分拒否から推定しない。

分割修復の完了は、同じ回復IDの技術結果と修復記録の確定から確認する。記録がない場合に履歴から完了を推定しない。途中保存からの再入場と他の記録の保全は分割保存の実ファイル試験で確認し、値検査・物理保存・CLI・実Dockerを別の確認範囲として扱う。

公開CLIの既存`PRL-ST-001`関連試験では、実parserとdoctor分岐が現行の修復／保持／再起動／Task回復と通常doctorをそれぞれのcompositionへ渡すことを確認する。旧close／adopt／after-repairと署名Root引数は、旧仕様で合法だった完全形と順序違いもUsage拒否し、Root・Writer・Process処置0を確認する。分類を無効化する変異を同じ呼出し列Oracleが拒否する。新規取消の下位signal搬送とEffect前停止、取消済みexact metadata再確認の成功を分け、解除失敗で一次理由を上書きしない。公開結果は終了済み・保持済み・保持判断待ち・停止の共同fieldとexitCode、getter／Proxy拒否・内部値非公開を確認する。この限定配線試験を実Dockerの修復・全体E2E成立へ昇格しない。

## 現行のNode・公式CLI・共通Lockの検証条件

修復の現在組立ては、上位が確定したDI初期設定と同じ操作IDを使い、準備・各Effect前の保存・技術要求・観測結果・終了処置を相関する。準備拒否、取消、現在Owner／元版不一致、必須通知の拒否・例外・Promise返却では後続Effectを発行しない。要求後の保存不明は未発行へ戻さず、同じCheckpoint・一次失敗・回復参照を保持する。

Docker Desktopの停止・起動はDIの公式CLIへ接続し、正常終了・停止状態・既存Backend確認を区別する。OS上の全Process不存在やDirectoryへの全アクセス終了の証明へ拡大しない。Directory処置は上位設定に結合したRoot・親・Link・元実体をNode.jsで確認し、退避前後、元Path再出現、部分成功・観測不能・Rollback不能を区別する。退避Root単位の削除で対象外の兄弟・現在sourceを変更しない。

`ERB-IT-014`のDesktop CLI試験は、状態出力の解析を通常試験で、Windowsの操作経路をWindows専用試験で確認する。後者は本番モジュールを利用し、CLI実体の観測、子プロセスとロックを有限の代役に置く。固定実行先・環境・作業ディレクトリ・待機期限、差替えや排他喪失時の未発行、取消後の終了確認とロックの扱いを照合する。実Desktopの操作や全プロセスの終了を証明する試験ではない。

取消の受付、Process終了、診断・結果搬送、資源回収と操作排他の終了を別々に観測する。遅延・重複通知で一次結果を上書きせず、終了後の追加Effect・購読・Listener残存を確認する。Node.js移管を旧Native Job／SID／DACL／Handle保護の同等保証とは扱わない。

意図／要求／結果の保存切断、解放不明、同ID再入場、別Scope・Operation・実体の拒否、元失敗と非対象State全文保全を既存ERB-IT-003／ERB-IT-014へ接続する。通常Node所在・実体観測とRoot単位清掃はERB-IT-001～004の現在Ownerの試験へ接続し、退役APIのframeや特殊entry識別を要求しない。純粋model・代役・実Filesystem・実Dockerを別の根拠として記録し、未実施の実境界をPassへ換算しない。

物理排他は共通wx Lockを利用し、Scope・保持区間・保存CAS・業務回復条件は各Ownerに残す。競合・通常解放・初期化残存・descriptor終了不明・Crash残存を区別し、不明なら保全する。一般回復は全関係Process停止下、長期LeaseはCoordinatorの既存同期プロトコルに従う。旧Pipe／Supervisor／Native Mutexとの相互排他を仮定しない。


## 現在Host記録の所在解決に対する限定確認

途中保存の再入場は、既存EMの`resource_publication`／`execution_history`／`execution_completion`とexact Docker回復IDをHost世代へ一貫して搬送する。取得前後とfresh観測で同じHost全文・操作ID・Lock保持・記録現在性を要求し、別Docker／OP・Host差・Reader不明・解放不明を拒否する。通常Reader成立後は途中保存の受付を捨て、同Ownerで後から現れた別pendingへ流用しない。途中保存の受理はHost更新・物理削除の許可ではなく、両処理は通常Reader成立までEffect 0で拒否する。保持設定の現在性は既存の履歴入力が担当し、旧Host専用Readerや任意読取りcallbackを作らない。

履歴の物理接続では、`ERB-IT-014`にcheckpoint前後、history rename前後、confirmed保存前後の六故障点からの別Process再入場を接続する。正常・結果欠測は維持し、旧Host清掃A／B／C専用Readerの自動再出版は退役する。通常Readerは短命材料を拒否し、履歴専用Readerだけが元版・固定候補全文・行Hash・File実体・設定を照合する。HostはEMの同じ操作記録と通常回復で、Lease解放一保存、Host清掃pending／terminalの二保存、全解放後の結果終端一保存を独立した期待本文へ照合する。改変したpending／canonical履歴、余分File、保持設定差は処置0で拒否し、元本文を保持する。同Owner失敗後再発行、時刻再採番、行重複、他操作変更、残存短命物を反証する。旧live結果を合成せず、履歴確認から配送成立を推定しない。

公開Consumerの再入場では、準備が受理した履歴出版途中を退役確認が通常Readerで自己拒否しないことも同項目で確認する。通常Readerの解放確認付き拒否・同じ操作のHost Rootの明示不存在・現在Host記録のterminal／confirmed・既存の終了出版との非競合だけでCurrent History Readerへ一回接続し、元版全文・exact ID・fresh Ownerと既退役を要求する。専用読取りの拒否／値欠測／本文差／解放不明／例外、読取り後Owner喪失、未退役、Host残存、別出版では処置0とする。実保存途中から同IDの正式Consumerで履歴一件・元失敗／実行事実／結果保全・対象だけ除去・短命物不存在を確認し、内部Readerの成功だけで公開再入場成立とはしない。

配送登録の同項目では、保存済み利用側によりOrchestratorだけexact一件を登録し、CLI／Workbenchの登録書込み0と操作保持を確認する。登録pending前後・marker回収前の故障から別Processで再開し、結果ID・元結果・一次失敗・履歴・非対象操作不変と短命物0を観測する。登録前の結果参照拒否、登録後のexact参照、同一登録再入場のWriter0、偽Owner・Host再出現・未解放・保存失敗／例外／排他不明後の同Owner再発行0を反証する。登録だけを耐久ACK・操作整理・利用者への返却成功・全体完成と扱わない。

現在Root専用の技術回収組立ても`ERB-IT-014`で確認する。開始前取消・不正入力、準備拒否、各下位停止／例外、解放false／例外、段階間の六つの取消点、既Host不存在・Host出版途中を反証し、取得後解放一回・失敗後の次段0・元理由と解放理由の独立保持を観測する。実Host領域／共通wx排他・Writerを使う未要求資源の肯定経路で、同じ結果・一次失敗・非対象操作・履歴を保持し再入場の追加保存0を確認する。この模擬／実Host境界は、実Docker要求中の取消や本番CLI／Workbench返却の証明ではない。

組立ての取消入力にはProxy trap 0を含める。準備／各Writerの観測済み解放不明と例外を分離し、保存確認済みの履歴・配送事実を後続失敗で消さないことを全返却fieldとexact呼出し列で照合する。実Host再入場ではstate／history／pending／lockに加えて、初回前にexact操作へ結合したHost Rootへの書込み・再作成・削除も0とする。同本文の再保存と自己生成Root再作成・削除の正対照で観測器の検出を確認し、実再入場前に正対照を清掃して観測列を消去する。対象Hostはphase／cleanup以外の用途・Receipt・時刻・資源を全文比較し、兄弟Hostは全文とRoot／全直下実体を保持する。解放済みOwnerでの資源回収・Host清掃は拒否し、下位Effect 0を要求する。

保存marker専用清掃の旧義務は入口とmarker自体の撤去に伴い退役した。ERB-IT-014/PRL-IT-011ではcurrent/pending/historyの不正・不一致・未知File・旧marker・link/hardlink・観測不能を拒否して本文を保全すること、fresh読取り、同Owner借用・再取得拒否・解放済みOwner拒否を確認する。marker unlink専用の例外は現役のpending作成・rename後・最終読取りの停止点へ移す。fresh観測は前回Writer成功・Task完了・実資源回収を意味しない。新しい限定結果は変更トレースへ記録し、旧marker清掃の局所Passを流用しない。

現在回収の履歴値契約は、固定時刻の維持、初回候補・exact pending・canonical行ありの再導出、同ID異内容・重複・余分行・必須行欠落・不正本文の拒否、保持設定変更によるpending全文差の拒否を既存`PRL-UT-006`と関連`ERB-IT-014`へ接続する。純粋関数の成功は候補の一致だけを表し、実出版・保存読戻し・fresh Process再入場の証明ではない。`ERB-IT-014`では、この候補をRoot／File実体・元版・現在Ownerへ結合するReader／Writerと、保存途中各段の故障注入を別に確認する。

終了保存の追加反証では、解放直後の実Root再出現による拒否、除去後のfresh exact Owner再入場、Writer確認途中のRoot／marker present・unknown・観測例外を確認する。再起動checkpointは要求4値×清掃4値×結果3値を照合し、記録なし・再起動不要・結果確定済みの閉集合以外は候補生成／物理Writer 0とする。`confirmed / confirmed / result=null`の拒否を外す変異が誤成功することを検出し、元結果・一次失敗と再起動記録の保持を確認する。

再起動の現行検証（`ERB-IT-003`／`ERB-IT-014`）は、分割保存の公開入口、実ファイルと排他、代役のExecutorで行う。同一範囲の2操作にはHostとProvider Homeの排他が各2つある。2件目のHomeが使用中なら、発行・印の作成・記録更新は行わず、先に取得した排他を解放する。正常時は、発行前、受付通知、終了通知を同じ要求・範囲で照合し、終端版を確定名へ置換する直前に4つのロックがないことを確認する。処理後と再送後には4つの再取得・解放を実行し、再送では再発行しない。対象外の生存中Hostとは別に、範囲内のもう一方のDocker記録・Host記録とHostディレクトリ・配下についても、本文と実体が変わらないことを確認する。

現行では再起動と技術回復を別に検証する。再起動の成功・未発行と判明した失敗・発行後の既知失敗は、別プロセスのCLIで同じ回復参照を使い、どの結果でも確定済みの再起動記録を保って元Hostを回収し、Taskの終端は変更しない。旧単一保存の履歴の行数、改訂数、CLI出力は現行の契約にしない。実Dockerを使った再起動の成立はこれらの試験から主張しない。

発行前の短期ロック解放が不明になる試験は、実ファイルに元の取得世代が残ったことを観測する。試験の元ロックを片付けた後も、同じ要求で再起動は発行されず、受付の印や結果は保存されないことを確認する。公開結果は元の回復参照と後片付けの未確認を返し、内部のロックや保存段階を含めない。

再起動の結果保存が不明な場合は、保存のみ未確認で現在の認可があるときだけ短期ロックの解放を確認済みとする。解放未確認・認可失効・保存後の失効は、いずれも解放確認に変換しない。元の保存結果から判断し、別の回復参照やロック証明を作らない。

認証資源だけが作成結果不明のケースは、ほか4資源を未要求とし、再起動の成功を分割保存の実Writerで固定してから、別プロセスで公開回復を呼ぶ。代役のExecutorが認証資源だけの名前・所有ラベルと観測要求を照合する。通常の回収から不存在が通知されても確定せず、専用の二組の確認後に専用の不存在記録だけを一度保存する。不明の発行状態とIDなし、確定済みの再起動記録を変更せず、元Hostだけを回収する。別Hostの配下・記録・排他、試行と実行枠の不変、元HostとHomeの排他の再取得、同じ回復参照での再送が対象記録を再書込みせず対象Hostへ処置しないことも照合する。

下層では、通常回収が同じ未受領の認証資源に対して照会だけを発行し、設定の片付け結果を確認する。この試験ではProcessと設定ディレクトリを代役にする。現行のCLIは固定の設定パスを使い操作ごとの設定を作らないため、旧 `cli-config.contract.test.ts` は撤去した。専用観測の名前のみ、名前とラベルの二系統×二組の引数、ラベル側の失敗非確定、専用設定の実体の不存在は `recovery-executor.contract.test.ts` で確認する。実Dockerは起動しない。

Docker技術終端の保存では、置換前に失敗して途中版が残る場合と、置換済みだが読戻しだけが観測不能の場合を別の実保存試験で確認する。後者は確定済みの記録と同じ回復参照を保全し、観測が戻った後の再送で再置換、Hostの再作成・再清掃を行わない。短期の観測用ロックはこの不変条件の対象外とする。

`ERB-IT-014`の通常回収終端では、同じ所有者の全排他を逆順に解放し、拒否・例外・確認不能では終端を書き込まないことを確認する。五つの資源の終了、Hostの不存在と清掃確認、遷移解消、旧操作の無効化と元版一致が揃った場合だけ、既存結果の状態・理由を保持して清掃確認を更新する。結果が未保存なら、要求を発行していない場合は `work_docker_recovery_not_issued`、発行後に回収を確認した場合は `work_docker_resources_recovered` を使う。回収が確認できなければ確定しない。一次失敗は欠測も含めて維持する。実Host領域、共通の排他、状態の書き込みで、本文・改訂・別操作の保全と一時物の不存在を観測する。有限代役は前提拒否と重複処理の有無の確認に限る。終端保存だけを履歴・配送の完了とみなさず、Coordinatorの確定通知と管理CLI・Workbenchの用途別応答は別に確認する。

fresh回収Ownerと途中Writerの局所確認は`ERB-IT-003`／`ERB-IT-014`へ接続する。実現在状態と既存排他で、稼働Host／Homeの拒否、元Owner失効後のexact取得、対象だけの保存・全他操作保全、コピー・別種Owner・二度目使用拒否、解放後の同参照再取得を確認する。部分取得・Host marker差・保持失効・元本文競合・保存解放不明は実準備本文の故障注入で全逆順解放と追加Writer停止を反証する。排他取得が不明な場合は回収確認trueへ畳まない。途中OwnerでHost清掃確認、Lease解放や新しい完了結果を保存できないことを拒否例とする。これらはHost marker存続中の接続だけであり、DI実回収、Host marker削除後の真正終端、fresh回復全体とE2Eを成立済みとしない。

`ERB-IT-003`では、元Ownerまたは現在Repositoryの単一操作が保持するexact RootをHost／Probe Readerへ渡すことを確認する。tokenだけのOS tmp探索は行わない。実CLI・現在Schemaの二操作・実Reader／既存の共通wx排他で、単一Host／Probeの搬送、0件・複数・旧token・別Repository・非Probeの処置0を反証する。処置境界はspyとし、実Docker清掃と区別する。読取り欠測・解放不明・例外は実private本文の局所故障注入でnull拒否を確認し、その成功を実Kernel終了の根拠にしない。Host記録専用試験は、Root削除後の同親marker読取り、Hash／Root名差・link拒否、実Owner保持中の回復拒否とOwner終了後のHost領域不存在を別に確認する。Local Item全体のPassへ昇格せず、fresh Recovery Writerと実Docker回収は未確認として残す。

旧記録後専用入口の退役は`ERB-IT-014`とCLI契約の`PRL-IT-012`へ接続する。旧flagは実parser／binで`doctor_arguments_invalid`・exit 64となり、同期Process要求0とRoot解決・回収・修復の分岐前での拒否順を確認する。全Process APIや全Filesystem Effectの一般的な不存在証明へ拡張しない。現在の通常入口・exact ID・元失敗／兄弟保全は既存CLI二形、identified／unknownと発見ID保存後処置は現在資源回収・実Writerの既存対照を共同根拠とする。旧chain本文VM一件を退役するが、旧形式専用Caseは対応する旧APIとともに退役し、現在の開始／終了Capability・入力拒否は残す。実再ログオン・実Daemon・初期publication等は未確認Gateとして保持し、旧Case撤去をその成立へ換算しない。旧入口退役時点では配布検査の当該Consumerだけを外していたが、後続の専用署名方式退役により残る本番Manifest Gateも撤去した。v0.21比較と正式配布の歴史記録は維持し、現在の実行Gateへ戻さない。通常五入口と回収Sourceへの旧専用API再導入を反証する。

## 既存Ownerの局所検査と実Providerの手動確認

`ERB-UT-044`は専用Homeの所在、Provider分離、Repository横断の共通Home、Nodeによる実体確認と非開示を検証する。Doctorの方針記述は設定の説明に限り、OSの保護・認証が成立した証拠とはしない。専用Grantや候補評価の撤去を、実環境での成立へ換算しない。

Home Node観測の内側契約改訂10では、成功候補と入力拒否の両方で旧Helper／Native専用field・観測Capabilityの不存在とProcess Effectなしを確認する。現役のPath・Link・実体差・旧Lock・観測不能の拒否を維持し、Provider・所在・実体Hash・共通Home識別Hashの四値を直接返す。観測結果は許可tokenではなく、専用Map・TTL・一回消費を持たない。実Home wx排他と実Process／DIの終了確認は各Ownerの検証へ接続する。

`ERB-IT-032`の実Providerの確認は[手順書](../../../19_Workflows/01_Coordinator_Runtime.md#workspace-task-verification)に従い、合成試験の成功から実環境の合否を推定しない。

## 1. 情報源と網羅条件

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
|---|---|---|---|---|
| [REQ-000045](../../../01_Discovery/Definitions/REQ-000045/requirement.md) | `req-000045.qa-000006` | Requirement Definition（成立条件・失敗・検証意図） | 外部作用（Effect）の前に範囲、送信許可、実行者と確認者が確定する。成功、失敗、取消の各終了経路で候補、プロセス、Docker等の資源状態を追跡できる。残存資源または回復義務を正常終了へ畳まず同じ実行識別情報で再入場できる。正常完了、外部送信拒否、実行途中取消、確認失敗、清掃不能を通し、各段階の決定権限、結果、残存、回復対象の識別情報を観測する | IT | `ERB-IT-004`、`ERB-IT-003` |
| [REQ-000044](../../../01_Discovery/Definitions/REQ-000044/requirement.md) | `req-000044.qa-000006` | Requirement Definition（成立条件・失敗・検証意図） | モデル、設定内容、役割割当、CLI配置をSchemaと接続部対応で検証する。登録、Host可用、認証、処理許可を別々に判定する。構成変更後も既存接続部の起動、取消、結果意味が変わらない。既存モデル追加、設定内容変更、CLI移動、未知モデル、Host不可、認証不足を与え、外部変更の前の選択と拒否を観測する | IT | `ERB-IT-001`、`ERB-IT-004`、`ERB-IT-006` |
| [REQ-000044](../../../01_Discovery/Definitions/REQ-000044/requirement.md) | `req-000044.qa-000006` | Requirement Definition（成立条件・失敗・検証意図） | 新実行基盤と既存接続部の認証、起動、取消、結果、回復Semanticsを比較する。差がある場合は設定Aliasでなく専用接続部と機能 契約を持つ。実環境で開始から終了後清掃までを段階的に検証する。既存接続部互換と非互換実行基盤を用意し、構成受理、接続部選択、取消、結果、回復、清掃を観測する | IT／ST | `ERB-ST-005`、`ERB-IT-001` |
| [REQ-000046](../../../01_Discovery/Definitions/REQ-000046/requirement.md) | `req-000046.qa-000006` | Requirement Definition（成立条件・失敗・検証意図） | 各試験段階の責務と重複しない完成主張を定義する。外部境界は正常系から取消、清掃、回復まで実環境で観測する。変更意味から成立済み機能と回帰対象を選び、最終E2Eを最初の結合にしない。局所、外部単体、一連の状態変化、隣接1～2 Block、公開入口の順に故障を注入し、発見段階と診断可能性を観測する | IT | `ERB-IT-004`、`ERB-IT-002`、`ERB-IT-032` |
| [UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md) | `uc-000059.qa-000006` | UC Definition（利用者成果・重要場面・重要な失敗） | AI実行環境の認証・起動・取消・結果取得・回復のどこに違いがあり、故障時に何が利用可能かを理解できる。重要場面「一つの失敗を全体障害と判断する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。認証・起動・取消・結果取得・回復の違いを同じ失敗へ畳む表示と、利用可能な機能まで停止する判断を反証する | IT／ST／UAT | `ERB-IT-001`、`ERB-ST-005`、`ERB-UAT-007` |
| [UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md) | `uc-000057.qa-000006` | UC Definition（利用者成果・重要場面・重要な失敗） | 新しいモデルへ追随するとき、コード改修を待たず検証済み構成を更新し、実効選択と再選定理由を理解できる。重要場面「AI提供元で実行する前のモデル確定」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。未知設定の黙示代替、非対応モデルの実行可能表示および無説明選択を反証する | IT／ST／UAT | `ERB-ST-005`、`ERB-IT-004`、`ERB-IT-006`、`ERB-UAT-007` |
| [IA-000003](../../../03_IA/History/IA-000003/ia_definition.md) | `ia-000003.qa-000006` | IA Definition（情報・関係・状態・見つけ方） | 失敗後に再接続、再試行、回復、清掃を取り違えず、二重作用を避ける。UC-000046: 開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）。UC-000048: 失敗後の作用なし／作用済み／不明、回復要／不要。UC-000049: 進行中（active）／切断（disconnected）／結果取得可能（result_available）／回復必要（recovery_required）／確定済み（settled）。UC-000060: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） | IT | `ERB-IT-004`、`ERB-IT-001`、`ERB-IT-002` |
| [IA-000013](../../../03_IA/History/IA-000013/ia_definition.md) | `ia-000013.qa-000006` | IA Definition（情報・関係・状態・見つけ方） | コード改修なしに検証済み構成を更新し、実効選択と理由を理解する。UC-000057: 有効（valid）／無効（invalid）／利用可能（available）／利用不能（unavailable）／選択済み（selected） | IT／ST | `ERB-IT-004`、`ERB-ST-005`、`ERB-IT-006` |
| [IA-000020](../../../03_IA/History/IA-000020/ia_definition.md) | `ia-000020.qa-000006` | IA Definition（情報・関係・状態・見つけ方） | 実行基盤の一部が故障したとき、故障した境界と影響を受ける能力を見分け、利用できる範囲まで一律に停止しない。UC-000059: 各境界の利用可能（available）／停止（blocked）／不明（unknown）。全体停止と分ける | IT | `ERB-IT-004`、`ERB-IT-002` |
| [UI-000005](../../../04_UI/Definitions/UI-000005/ui_definition.md) | `ui-000005.qa-000006` | UI Definition（認識・操作・Feedback・失敗表示） | 実際に起きたことと故障箇所を根拠から切り分けられる。UC-000063: 実行事実を出所と観測時点付きで比較する: 記録済み／未記録／記録結果不明を含む実行事実の取得: 出所・時点・観測状態と記録状態を保持する: 未観測や記録結果不明を0、正常または未記録へ畳む。UC-000059: 故障した境界と影響する能力を特定する: 一つの失敗を全体障害と判断する直前: 失敗した場所・影響範囲・利用可能性を分ける: 一律の失敗表示で無関係な能力まで停止する。UC-000063／IA-000004: 記録済み（recorded）／未記録（not_recorded）／記録結果不明（unknown）、観測済み（observed）／未観測（not_observed）／不明（unknown）。評価は事実と別: 実行→記録状態→観測→根拠→評価→改善候補。UC-000059／IA-000020: 各境界の利用可能（available）／停止（blocked）／不明（unknown）。全体停止と分ける: 故障→境界→影響する能力→継続可能範囲→回復 | IT／ST | `ERB-IT-004`、`ERB-ST-005` |
| [UI-000010](../../../04_UI/Definitions/UI-000010/ui_definition.md) | `ui-000010.qa-000006` | UI Definition（認識・操作・Feedback・失敗表示） | 仕事に合うToolとAIモデルを根拠付きで選び、安全に変更できる。UC-000055: 固定Commitに対応するツール／実行基盤と利用可能性を知る: 発見したツール／実行基盤を起動する直前: Commit・配布集合・Manifest・実行基盤の対応を検証する: 版不一致・欠落実行基盤・改ざんManifestを対応版と誤認する。UC-000057: AIモデル選択を検証可能な構成として更新する: AI提供元で実行する前のモデル確定: 構成変更を検証し実効選択を観測可能にする: 未知または非対応のモデルを実行可能と表示する。UC-000055／IA-000011: 利用可能（available）／利用不能（unavailable）／未確認（unverified）／停止（blocked）: 仕事→必要能力→登録Tool→配布根拠→起動。UC-000057／IA-000013: 有効（valid）／無効（invalid）／利用可能（available）／利用不能（unavailable）／選択済み（selected）: 設定→検証→利用可能候補→選択→理由・再選定条件 | IT | `ERB-IT-004`、`ERB-IT-001`、`ERB-IT-006` |
| [SPEC-000009](../../../05_SPEC/Definitions/SPEC-000009/spec_definition.md) | `spec-000009.qa-000006` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 原因未確定と確定済みを分け、Providerごとの差を保持する。境界: 診断対象内／対象外、原因確定／未確定を分け、診断から修復Effectを発行しない。失敗: 一つの失敗から全機能停止や原因を断定しない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可された小規模Probeだけを実行し、Provider仕事や修復Effectを発行しない」と矛盾する結果を返さない。失敗: 一つの失敗から全機能停止や原因を断定しない。副作用: 許可された小規模Probeだけを実行し、Provider仕事や修復Effectを発行しない。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `ERB-IT-004`、`ERB-ST-005` |
| [SPEC-000015](../../../05_SPEC/Definitions/SPEC-000015/spec_definition.md) | `spec-000015.qa-000006` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: コード変更なしで構成を更新でき、選択理由と適用範囲を確認できる。境界: 許可値／未知値、利用可能／利用不能を分け、不正構成を暗黙fallbackしない。失敗: 未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「採用時だけ構成を保存する。選択はProvider実行Effectを発行しない」と矛盾する結果を返さない。失敗: 未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。副作用: 採用時だけ構成を保存する。選択はProvider実行Effectを発行しない。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `ERB-IT-004`、`ERB-ST-005`、`ERB-IT-006` |
| [ARCH-000008](../../../06_Architecture/Definitions/ARCH-000008/architecture_definition.md) | `arch-000008.qa-000006` | Architecture Definition（責務・境界・状態・故障） | 境界ごとのavailable／blocked／unknownと相関IDを返し、診断成功をTask成功へ読み替えない。観測手段に許可された最小Probeだけを使う。所有する責務: 外部境界ごとの到達、受理、開始、結果搬送、終了状態の観測。所有しない責務: Provider Task、Docker修復、再起動、結果採用。主な外部境界: OS Process、Docker、Network、外部CLI。SPEC-000009: 一つの失敗から全機能停止や原因を断定しない。Effect: 許可された小規模Probeだけを実行し、Provider仕事や修復Effectを発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT／ST | `ERB-IT-004`、`ERB-IT-001`、`ERB-ST-005`、`ERB-UT-034`、`ERB-UT-036`、`ERB-UT-044` |
| [ARCH-000010](../../../06_Architecture/Definitions/ARCH-000010/architecture_definition.md) | `arch-000010.qa-000006` | Architecture Definition（責務・境界・状態・故障） | Toolのavailable／unavailable／unverified／blockedと、モデル構成のvalid／invalid／selectedを分ける。同梱技術CatalogはAI Adapter、Repository別希望設定・保存は構成モデル、選定と実行判断はCoordinatorが所有する。所有する責務: Repositoryに適合するTool能力の発見、AIモデル構成の検証・選択理由。所有しない責務: Tool実行、Provider利用可能性の捏造、Repository Binding。主な外部境界: Repository設定、Tool Package、Provider Preflight。SPEC-000014: Tool一覧の閲覧だけで実行Authorityを発行しない。Effect: 読取り専用で候補を返し、Toolまたは配布物を実行・変更しない。SPEC-000015: 未知モデルや不正構成を暗黙fallbackせず、構成変更を実行許可にしない。Effect: 採用時だけ構成を保存する。選択はProvider実行Effectを発行しない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | UT／IT／ST | `ERB-UT-016`、`ERB-IT-017`、`ERB-IT-004`、`ERB-ST-005`、`ERB-IT-003`、`ERB-IT-006`、`ERB-UT-033` |
| [ARCH-000004](../../../06_Architecture/Definitions/ARCH-000004/architecture_definition.md) | `arch-000004.qa-000006` | Architecture Definition／詳細設計（Provider結果境界） | Provider固有出力の解釈をAI Adapterへ分離し、正規化だけをTask・実行・回収の完成へ昇格しない | UT／IT | `ERB-UT-032`、`ERB-IT-001`、`ERB-IT-002` |
| [ARCH-000015](../../../06_Architecture/Definitions/ARCH-000015/architecture_definition.md) | `arch-000015.qa-000006` | Architecture Definition／詳細設計（結果と公開境界） | 曖昧な構造化結果を拒否し、生Provider出力を公開しない。共通結果判定とProvider固有解析を分ける | UT | `ERB-UT-032`、`ERB-UT-044` |

### Architecture詳細設計入力

[lock](../../../06_Architecture/Details/lock/01_Architecture.md)の`lock.cooperative-file-lifecycle`を既存`ERB-IT-003`へ接続する。実Processの競合、正常解放、Crash残存、元世代・File／親実体、初期化・close不明、停止下の明示再入場を確認し、自動回復・PIDによる奪取を期待しない。Scopeと保持区間・保存CASは各利用側の既存項目で確認する。共通Primitiveの成功から全Ownerの業務完成・実運用切替・全体QAを推定しない。新Local Itemは追加しない。

保持確認ではファイルを開き直さず、同じ長さの本文改変や同一本文の別実体を拒否する。保持確認に成功しても、descriptorを閉じる途中で本文が変わった場合は削除せず保全する。

[Executor](../../../06_Architecture/Details/executor/01_Architecture.md)の単段実行・同期証拠・取消／終了待ちを、既存`ERB-IT-002`／`ERB-IT-004`の移管後反例へ接続する。新しいLocal Itemを増やさず、非AIの固定callback・元Owner照合を実Docker／実Provider成功に読み替えない。

`ARCH-000008`とDocker Isolation詳細設計の環境観測・unknown保持から、`ERB-UT-034`へbackend一覧の純粋分類を導出する。旧WSL試験の`PRL-UT-006`はTask状態／Authority義務であり、この分類へ流用しない。関連する上位義務は`ERB-IT-014`／`ERB-ST-009`であり、UT成功は実環境観測・停止・回復・Authorityの成立を代替しない。

Engine観測移管では既存`ERB-IT-014`／`ERB-IT-001`へ、再起動と修復の固定構成差、Publisher前後変化、明示pipe不存在と観測不能、close不明を接続する。回収不明は同一操作の初回・待機再観測で共有し、以後の観測0、最終blocked、元のexact IDと現在の操作cleanup値保持を確認する。移管した三Caseの判定内容は維持し、合成境界の成功を実Publisher・実pipe・再起動完了へ拡張しない。新Local Itemは追加しない。

AI Adapterの解決済み公開境界では、既存`ERB-UT-023`へPlanの許可参照・固定Schema・内容条件との相関、`ERB-UT-016`へ認証の終了不明と非0成功文面の拒否、`ERB-UT-032`へEnvelopeと非0終了分類を接続する。`ERB-IT-002`／`ERB-IT-004`はExecutorの計画搬送・通知待ち・取消・清掃と型付き助言の直接配送を確認する。未信頼JSON／保存Readerは検査を維持し、同Processの検査済み内容をJSON再生成して再解析しない。Coordinatorの実行前照合は、現在操作と選定の相関・非対応Modelの拒否・候補以外の非発行を `ERB-UT-023` で確認する。実在する利用可能性を固定値で代用せず、`ERB-IT-006` の既存検証義務を残す。構成選択・保存・実Provider境界のITを代替しない。有限試験を実AI・実認証・実Docker成立へ読み替えない。

同じ選定事前照合におけるHost実体確認の重複撤去は、`ERB-UT-023` で管理確認一回・Git確認一回、管理拒否とRepository欠測・改訂差・観測不能の失敗分類を確認する。`PRL-IT-012` では実ファイルによる登録結合と変更後のGit改訂拒否が、通常照合と選定事前照合の両方で成立することを確認する。

`ERB-UT-016`の認証入口反証は、両Providerのstatus／loginへHome観測拒否を与え、一次理由と回復分類の保持、認証開始0を確認する。明示的なEffect 0は清掃未確認にせず、Effect不明・残存ありを清掃成功へ変換しない。旧Helper終了fieldをNode観測の清掃根拠に使用しない。

`ERB-IT-003`のDoctor公開結果確認では、現行の診断が形式名や改訂番号を含まない項目集合であり、未使用の合成環境由来の転送名・フィルタ成功の項目や検査が存在しないことを確かめる。Hostの認証変数名は値を記録せず、Providerの方針、今回の隔離Probeの観測、未評価を分ける。診断順と終了整理を維持し、方針表示や削除した合成判定を実隔離の成功や検証免除へ読み替えない。

Provider差の純粋検証は、`ARCH-000004`／`ARCH-000015`の結果変換と`ARCH-000010`の技術Catalog・Repository選択境界を、AI Adapter詳細設計§7の公開契約へ具体化して導出する。`ERB-UT-032`は既存ITの実CLI終了を、`ERB-UT-033`は実課金防止を証明しない。課金方針はCoordinator詳細設計§7のAPI key fallback／追加購入非対応を引き継ぎ、未実装の有料APIを新機能として採用しない。

| 詳細設計領域 | 受け取る成立条件 |
|---|---|
| [executor](../../../06_Architecture/Details/executor/01_Architecture.md) | Provider単段の準備・取消・終了待ちと固定callback／終了結果の相関。`ERB-IT-002`／`ERB-IT-004`へ移管後反例を接続する。 |
| [coordinator](../../../06_Architecture/Details/coordinator/01_Architecture.md) | 実行編成、外部作用、回収・回復。未改造公式CLIの配布と局所起動は`ERB-IT-031`、通知と最終結果は`ERB-UT-023`で確認する。通常の試行の取消とServer喪失後の回収は、[公開入口と分割保存の検証](../QA-000003/quality_definition.md#共通実行ownerの配置追従)と本書の中断回収試験で扱う。 |
| [ai-adapter](../../../06_Architecture/Details/ai-adapter/01_Architecture.md) | Provider構造化結果の純粋解析・正規化／拒否を`ERB-UT-032`、Subscription限定の方針記述を`ERB-UT-033`へ接続する。実CLI、課金、Process、取消、cleanupは別の義務である。 |
| [docker-isolation](../../../06_Architecture/Details/docker-isolation/01_Architecture.md) | Docker技術処理・環境依存の下位集約、環境共通API、技術結果／通知の相関。上位の許可・正本状態・Task進行は所有しない。現行Windows実装の保持と未対応環境の新Effect前停止を区別する。Probeの作成・観測・回収は`ERB-IT-004`が確認する（純粋分類の`ERB-UT-038`は退役）。 |
| [verification-runner](../../../06_Architecture/Details/verification-runner/01_Architecture.md) | 外部境界試験の段階と、実行者が確認する子Processの結果・観測不能を含む終了条件 |
| [design-system-builder](../../../06_Architecture/Details/design-system-builder/01_Architecture.md) | 任意の定義一式からの登録・値の解決・評価、Web描画と閲覧画面の生成、失敗時の前回出力の保持 |
| [visual-preview](../../../06_Architecture/Details/visual-preview/01_Architecture.md) | Repository内Visual Root、localhost HTTP、読取り専用配信およびListener清掃 |
| [workbench-server](../../../06_Architecture/Details/workbench-server/01_Architecture.md) | Production localhost Server、Browser UI、公式ロゴ、実Visual Profileおよび終了後資源 |

| [execution-model](../../../06_Architecture/Details/execution-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |

退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. Lifecycle全体

```text
[入力／構成]
      ↓
[要求] ≠ [受理]
      ↓
[開始] ≠ [完了通知]
      ↓
[外部Effect] ≠ [結果搬送／観測]
      ↓
[子Process・Container・handle・Mountの終了]
```

## 3. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Required | 状態遷移、理由分類、相関とbackend一覧の純粋規則 | N/A | 定義済みの純粋分類を外部Effectなしで独立して反証する必要がある |
| IT | Required | Adapterと実CLI／Process／Containerの直接境界から関連2 blockまで | Related 2 Blocks | 起動だけでなく搬送、取消、回収、終了後を局所化するため |
| ST | Required | 公開入口から実Runtime結果と全資源終了まで | System/E2E | 局所境界の成功を利用者経路全体へ一般化しないため |
| UAT | Conditional | 外部Runtime停止・回復を利用者が判断する場面 | User Acceptance | 人間判断が公開操作に含まれる場合に必要 |

### 条件区分の適用

本表は「検証項目」に置く定義の条件区分を示す。旧`ERB-ST-011`／`ERB-IT-012`は旧handoffとの比較に限り、分類上の掲載を現行の必須実行とみなさない。`ERB-ST-030`は撤去済みTask CLIの履歴専用であり、退役欄へ移した。ID・元の判定条件・過去の証拠を別の意味へ転用しない。

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
|---|---|---|---|
| 正常 | Required | ERB-IT-001、ERB-UT-016、ERB-IT-031、ERB-UT-033、ERB-IT-032 | 通常の成立経路と固定課金方針の記述を独立して確認する。 |
| 境界 | Required | ERB-ST-042、ERB-IT-006、ERB-UAT-007、ERB-IT-008、ERB-IT-010、ERB-ST-015、ERB-IT-018、ERB-ST-019、ERB-IT-020、ERB-IT-021、ERB-ST-022、ERB-UT-023、ERB-UT-034、ERB-UT-036、HST-UT-001、ERB-UT-024、ERB-UT-040、ERB-UT-041、ERB-UT-042、ERB-UT-043、ERB-UT-044、ERB-UT-045、ERB-UT-046、ERB-UT-047、ERB-IT-048、ERB-ST-049、ERB-ST-050、ERB-IT-051、ERB-ST-052、ERB-IT-053、ERB-UT-054、ERB-UT-055、ERB-UT-056、ERB-UT-057 | 値、Authority、情報、責務、localhost配信範囲、Browser lifecycle、Workbenchの公開・通信境界、AI結果の形式、Provider実行計画と収録資産の固定値、対照試験器の欠測時の判定、公式助言のDocker隔離、実Browser観測、現在設定・処置入力の値境界、Design System Builderの定義と生成物の境界、または利用者判断の境界を確認する。故障注入ERB-IT-002は異常へ分類する。 |
| 準正常 | Required | ERB-IT-004、ERB-ST-005 | 継続可能な分岐、保留、観測不能または診断状態を成功へ畳まない。 |
| 異常 | Required | ERB-IT-002、ERB-UT-032 | 起動・搬送・終了の失敗と不正Provider構造化入力の拒否を区別して確認する。 |
| 回復 | Required | ERB-IT-003、ERB-ST-009、ERB-ST-011、ERB-IT-012、ERB-ST-013、ERB-IT-014、ERB-IT-017 | 失敗・取消後に同じ回復参照と義務で安全に再入場できることを確認する。ERB-ST-011とERB-IT-012は旧方式の比較専用で、現行実行の必須対象外とし、公開Serverの取消・中断は共通実行の検証と分担する。 |

公式CLI移行では、旧内部改造に対する`ERB-IT-024`～`ERB-IT-029`を現行の必須集合から除外する。旧6項目の詳細は基準Commit `823cb32deaa0e21a28aad73942ab5a05a9aa0950`の本定義で追跡し、現行の検証項目表には残さない。IDを別の意味に再利用せず、過去の成功を新方式の成功へ流用しない。公式CLI内部のTool登録禁止とJS能力不存在は現行CRDDの保証対象ではない。

公式CLIの配布と局所起動は`ERB-IT-031`、有限な通知分類と唯一の最終結果は`ERB-UT-023`が扱う。`ERB-ST-005`では現行Serverの公開Task試行から公式CLI、結果、終了後の資源を総合確認する。試行の取消・中断・再入場の公開側は[共通実行Ownerの配置追従](../QA-000003/quality_definition.md#共通実行ownerの配置追従)の`PRL-IT-012`／`PRL-IT-013`と回復の総合試験`PRL-ST-004`に接続する。技術資源の回収と結果の確認は`ERB-IT-003`／`ERB-IT-004`で分ける。旧Task CLIの実測をこの集合へ算入しない。現在の公開Serverと実Provider・Dockerを組み合わせた取消・中断・終了後資源は未確認であり、代役の成功だけで全体Passにしない。

2026-10-14のDocker Isolation責務分離では、`ERB-UT-023`のExecution Plan構築断面に固定Docker構成の純粋反証を接続する。九purpose、固定隔離flag、Workspaceなし／読取り／書込み、Init／対話の組合せ、不正所在・資源・Proxy・payloadの拒否と計画の不変性を確認する。Task Router、送信許可、結果正規化の全義務をこの断面だけで満たしたとは扱わない。実Processの開始・搬送・取消・終端は`ERB-IT-002`、観測不能・Effect前停止は`ERB-IT-004`、現在のServer喪失と資源終端は上記の公開側・技術側の検証に分ける。設計正本は[Docker隔離詳細](../../../06_Architecture/Details/docker-isolation/01_Architecture.md)、抽出中の状態と限定結果は[CHGの現在計画](../../../99_Roadmap/Changes/CHG-000082/second-stage-plan.md#順序9の抽出進捗--2026-10-14)を参照する。

### Docker技術Owner・環境共通境界への追加導出 — 2026-10-14

人間の追加指示とDocker隔離詳細設計§4／§6から、既存Local Itemの対象断面を次へ接続する。新しいLocal Itemや通知基盤を機械的に追加しない。先行候補の通常隔離・実Docker成功を、Desktop実処理の移管や上位のOS知識除去の成立へ流用しない。現在は設計・試験接続の更新中であり、以下の追加断面は未検証として保持する。

| 導出元 | 対応Local Item | 追加して反証する条件 | 到達範囲・終了後条件 |
|---|---|---|---|
| 下位技術Owner・環境共通API | `ERB-IT-001`、`ERB-ST-005` | Coordinator／OrchestratorのDocker制御にOS選択・Desktop型・コマンド・Path・WSL知識が残る、旧Desktop record／phaseを現在判断へ流用、下位から上位import、上位callbackがDocker実処理を代行する反例 | Source／公開契約と本番利用側。汎用Platform Access・配布Trust・履歴・診断表示は別母集団で判定し、未対応Linuxを成立済みにしない。旧形式の移行はフロントAIが行い、Runtimeの二重Schemaを作らない |
| 通知と返却結果の相関 | `ERB-UT-023`、`ERB-IT-002`、`ERB-IT-004` | 要求・受理・開始・完了の混同、コピー／別Operationの結果、遅延・重複通知、callback例外・Promise／不正戻り値・部分更新後throw、OS固有reasonによる上位再試行 | 純粋相関と関連Blockの実接続。同期・直列、例外後／最終返却後のcallback 0、登録参照0を観測。一次失敗・cleanup・配送不成立・未確定保存を別に保持し、二重Effectと完了状態の巻戻し0 |
| 取消・Server喪失・同じ回復参照での再入場 | `ERB-IT-003`、`ERB-IT-004`、`PRL-IT-012`、`PRL-IT-013` | 通知未着から不存在を推定せず、別起動や別対象への処置、保存不明の成功化を拒否する | Serverの待受喪失と実保存、有限の技術代役で回収・終端を照合する。稼働中の実Docker資源や実Providerを含む終了後の観測は別に行う |
| 許可済み運用介入の下位実処理 | `ERB-ST-009`、`ERB-IT-014` | 採用した公式CLI／Node契約、操作相関・取消・終了・回収条件を欠落させる、未許可再起動、部分Effect／不明を成功化、旧fence／IDを別操作へ流用 | 既存Windows／Docker境界。介入の実行許可は別に確認し、Source移管の許可を再起動許可へ読み替えない。旧`ERB-ST-011`／`ERB-IT-012`は移行元保証の比較だけに使用し、新義務を付けない |

## 4. 検証項目

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `HST-UT-001` | 境界 | UT | 履歴の保持・出版条件 | ARCH-000004／ARCH-000008の履歴参照保護・exact出版・不明保持 | N/A | 正規化済み合成行、期限境界、必須行欠測、行／要約Hash差、同ID異本文、pending差とhostile Buffer | 履歴保持と操作ごとの出版候補処理へ入力する | 行順・本文・Hash・拒否結果・Buffer参照 | 元行順と本文を維持し、必須相関は選別前に全件照合。不正条件を空成功へ畳まず、同じ行の再追記なし。Proxy拒否・own equals非評価・独立コピー | 独立期待値と既存履歴試験のassertion | 保存・実資源はなくメモリだけで終了 | Automated |
| `ERB-UT-024` | 境界 | UT | 保存証拠の一回接続と失効 | 認証終了・履歴・完了の保存 | N/A | 代役の保存成功・例外、不明用途・混在入力 | 実装から抽出した保存操作を隔離した評価環境で実行する | 書込み要求数、発行結果、終了後の証拠と遅い再確認 | 保存を一回だけ要求し、正常・異常の両方で証拠を失効する。不明用途と用途が混在した入力は書込み前に拒否する | 代役での確認。物理保存の成立とは区別する | 実AI・Docker・保持物は操作しない | Automated |
| `ERB-UT-040` | 境界 | UT | 共通ロック受付 | 取得要求の入力検査と保存先観測の開始条件 | N/A | 相対Directory、不正名、空・空白入りの識別値、正しい要求に対する観測例外 | `acquireLock`へ固定要求を渡す | 拒否理由と観測・open回数 | 不正入力は観測0。正しい要求でも保存先を観測できないときはopenせず拒否する | 固定入力と代役の呼出し記録 | ファイル・記述子を作らない | Automated |
| `ERB-UT-041` | 境界 | UT | プレビュー倍率の換算 | 指定倍率からChromiumズーム段階への変換 | N/A | 既定倍率、拡大、縮小、0・負値・NaN・正の無限大 | 固定倍率を換算処理へ渡す | ズーム段階と許容誤差、拒否理由 | 既定は0、拡大と縮小は対応する正負の段階。正でない値と非有限値は`visual_zoom_factor_invalid`で拒否する | 固定期待値・拒否理由との比較 | ブラウザー・ファイル・通信は使用しない | Automated |
| `ERB-UT-042` | 境界 | UT | Provider実行計画・収録資産／純粋契約 | AI AdapterのClaude／Codex実行計画契約、認証定義、Imageへ収録する設定・隔離・結果Schema資産 | N/A | 宣言済みの計画契約定数、認証定義、Codex境界診断の固定payload、同Packageの資産bytes（LFへ正規化）と期待Hash | 計画契約・認証定義・境界診断を取得し、資産bytesのHashと内容を照合する | 契約名・改訂、CLI制約とEffect非発行の記述、認証候補、Task SettingsのProvider Home／外部Tool deny、隔離シェル・hookの固定Path、診断の承認優先順・sandbox値、結果Schemaの形、各資産のSHA-256 | 宣言済み定数・期待Hash・固定Pathと一致する。subscription OAuth候補だけを残しAPI課金経路を拒否する。Schemaは公式対応部分集合のexact形とする。計画の記述だけで実行Authorityを発行しない。ビルド入力と実資産の一致はCheckerのリポジトリ検査、実CLI・Process・Containerの成立は`ERB-IT-001`、Image収録とunknown gateは`ERB-IT-004`で別に確認する | 固定期待値・期待Hashとの比較 | Process・Docker・通信・Provider Effect 0 | Automated |
| `ERB-UT-043` | 境界 | UT | Claude Bash隔離／対照試験器 | `ARCH-000008`・Docker Isolationの判定器と結果投影 | N/A | 資格・通信・書込みの合成観測、不正な観測先、合成の子プロセス結果 | ローカルPythonで固定の代役を渡す | 合否、固定の失敗分類・結果、外部処置の呼出し有無 | 隔離の観測不能や欠測を合格にせず、不正な観測先では処置せず、生の結果を投影しない | 固定入力と期待値の比較。Python不在は未実施 | ローカルPythonの終了を確認し、実Docker・通信・Provider Effectは0 | Automated |
| `ERB-UT-044` | 境界 | UT | Owner-local Validation | 既存OwnerのProvider Home・権限・隔離・Secret・egress・診断・Identity文法 | N/A | 各既存試験の正常・不正・境界値 | 既存Ownerの局所規則を反証する | 既存の判定・拒否理由・機密非開示 | 元の具体的検査を維持し、全体Trustや実行許可の判定器へ集約しない | 固定した対象・入力、観測結果と未確認範囲を記録する。秘密値や不要な絶対Pathは保存しない | 局所試験のEffect 0。既存assertを削らない | Automated |
| `ERB-UT-045` | 境界 | UT | Design System Builder／名前の独立性 | `06_Architecture/Details/design-system-builder`のBuilderソースと定義 | N/A | 定義から作った名前の一覧、理由付きの許可 | ソースの識別子・文字列を一覧と照合する | 残った名前の場所と、使われない許可 | 許可の範囲外の名前が0。使われない許可も0 | 固定した対象・入力、観測結果と未確認範囲を記録する | 読取りだけ | Automated |
| `ERB-UT-046` | 境界 | UT | Design System Builder／属性の用途 | 部位の名前から決める用途の標準 | N/A | 用途を書いた属性と省いた属性、標準の規則に当たる名前 | 用途を求める | 求めた用途 | 書いた用途を優先し、省いたときだけ標準の規則に従う | 固定した対象・入力、観測結果と未確認範囲を記録する | 純粋計算 | Automated |
| `ERB-UT-047` | 境界 | UT | Design System Builder／共通の属性の継承 | 定義の`extends`→受け継ぐ属性 | N/A | 全部・一部・複数・段階のある継承、継承のない定義、不正な範囲 | 継承を組み立てる | 受け継いだ属性、公開しない属性、拒否理由 | `extends`に書いた相手と範囲だけから受け継ぎ、名前で補わない | 固定した対象・入力、観測結果と未確認範囲を記録する | 純粋計算 | Automated |
| `ERB-UT-054` | 境界 | UT | Design System Builder／構成の契約 | 構成の定義→検査・JSONへの変換 | N/A | 架空の部品の条件・繰り返し・差し込み・操作・表示用の計算、公開Interfaceと差し込み先の要求・個数・名前の付いた契約、塗りの層・枠の配置・変形・動きの値と、未接続・型違い・名前の衝突・範囲外の値・以前の書き方、確認・通知（Message）の宣言と種類ごとの引数、見本の具体例・参照・応答の前提と、その誤り、重ねる領域と覆わせない領域の位置、対話が閉じた後の焦点の行き先、問い合わせの結果の要約の比較、確認と離れる前の確認の宣言・番号・順の確認、画面遷移の抽出の条件の計算、質感の登録と値の誤り、キャンバスの配置と移動・拡縮の計算、照合のための文字のそろえ方 | 構成を検査し、JSONへ変換して戻す | 検査結果、拒否理由、往復後の構成 | 正しい構成はJSONと往復でき、誤りは所有者と経路を示して拒否する。確認の答えは、待っている確認と番号が合う最初の一つだけを使い、離れる処理は、すべての同意を得たときに一度だけ行う。条件の計算は、すべての値の組み合わせで元の式と同じに成り立つ。焦点は、開く前の操作、頼まれた行き先の順に決まる。キャンバスは、項目を重ねず、つかんだ点を指の下に保つ | 固定した対象・入力、観測結果と未確認範囲を記録する | 純粋計算 | Automated |
| `ERB-UT-055` | 境界 | UT | Design System Builder／文言の解決 | 文言の辞書→解決・件数・翻訳用の一覧 | N/A | 直接・継承・製品上書き・未翻訳の訳、ほかのロケールだけにある訳、仮文言と同じ訳、引数の過不足と波括弧の誤り | ブランドとロケールを替えて解決し、件数と翻訳用の一覧を作る | 解決した文と出典、翻訳済みの件数、拒否理由、一覧の行 | 決めた順だけで解決し、ほかのロケールを代わりに使わない。意味IDを一度だけ数える | 固定した対象・入力、観測結果と未確認範囲を記録する | 純粋計算 | Automated |
| `ERB-UT-056` | 境界 | UT | Design System Builder／定義書の読取り | 定義書→本文・概要・HTML | N/A | 1文ごとに改行した段落、見出し・一覧・表・コード・強調、閲覧画面にあるページとほかの文書へのリンク、読めない書式・重なったID・宛先のないID・形の違う表 | 定義書を読み、HTMLへ変換する | 概要、変換したHTML、拒否理由 | 文字を要素として解釈せず、読めない書式は場所を示して拒否する | 固定した対象・入力、観測結果と未確認範囲を記録する | Repository内の一時領域 | Automated |
| `ERB-UT-057` | 境界 | UT | Design System Builder／系列の自動配色と、対比で割合を決める混色 | 元の色・描画面・描く形・系列の一覧→系列の色。混色の式・重ねる面・目標の対比→割合と色 | N/A | 架空の元の色と明暗の描画面の組、系列の並べ替え・絞込み・追加・0件、色を明示した系列、表の数を超える系列、塗りなしの元の色。混色は、対比が足りる組・足りない組・届かない組、透けた面、不正な書き方 | 系列の色と、混色の割合を求める | 系列ごとの色、描画面との対比、隣の系列との差、混色の割合・色・理由 | 同じ入力からは同じ色になり、並べ替えと絞込みで変わらず、追加しても前の色が変わらない。描画面との対比3を保ち、隣り合う系列を見分けられる差を持つ。明示した色は変えない。混色は、足りれば書いた割合のまま、足りなければ届く最小の割合にし、届かなければ最も高い対比と理由を返す。面が決まらない指定と不正な書き方は拒否する | 固定した対象・入力、観測結果と未確認範囲を記録する | 純粋計算 | Automated |
| `ERB-IT-048` | 境界 | IT | Design System Builder／配色の評価 | 部品の宣言→入れ子の構成→評価する色の組 | Direct Boundary | 架空の部品の入れ子、継承・利用・上書き、下地が決まらない構成、付随の色を使う文字 | 評価の組を作る | 組の経路、重複、未評価の理由 | 実際に置く面で評価し、決められない組と、付随の色の組は、合格とせず理由を示す | 固定した対象・入力、観測結果と未確認範囲を記録する | Repository内の一時領域 | Automated |
| `ERB-ST-049` | 境界 | ST | Design System Builder／定義一式の差し替え | 公開CLI→任意の定義一式→出力 | System/E2E | 別名の製品・ブランド・テーマ、共通のUIだけ、製品だけ、不正な定義、公開の処理の誤った呼び出しと実装の欠落、公開した入力・処理・通知の変更、UIが置く画面の契約の欠け・複数の配置・親のない画面、取り込んだCRDD、Webの実装・見本の欠落と変更、見本のフォルダーの余分なファイル・場所・名前の違い、定義のひな型、文言の辞書・訳・参照の誤りと増減、操作の先・表示の条件・Messageの応答を一つずつ変えた定義、同じ構成の条件・繰り返し・差し込み・応答、操作のきっかけと処理の書き方の違い、量の上限を超える定義、画面遷移のページの選択と絞込み、差し替えの各段の失敗・中断・競合、同時の実行と強制終了、子プロセスの起動の失敗と止められない子プロセス、旧版の出力への部分生成、試験の同時実行の枠と入口・残りを確かめられないとき、UI-libの出力先にある製品のファイル・手で変えた生成物・別のUIの生成物 | CLIとTypeScriptの関数で生成・問い合わせを行う | 出力、終了値、誤りの所有者と経路、前後のハッシュ、読んだファイルとモジュールの一覧 | 定義だけに従って出力し、失敗では前回の出力を残し、戻せなければ退避した旧版と場所を残す。先に終わった別の生成と、ほかの実行の領域に触れない。試験の同時の数は、プロセスをまたいで上限を超えず、入口の失敗・強制終了でもプロセスと領域を残さない。残りを確かめられない終わりは失敗にし、終わりを確かめられない子プロセスの領域は残して所在を示す。部分生成でも、画面遷移の図が表示できる。配置の検査・描画・見本・画面遷移の抽出が、同じ構成を同じに読む。元の定義とBuilderを変えない。問い合わせと画面遷移の抽出はWebの実装を読まず、その有無や変更で結果が変わらない。画面遷移の図と一覧は、変えた定義だけに従って変わる。抽出は、起きる移動を黙って落とさず、決まらないものを確定にせず、上限に当たった所を理由とともに示す。ページは、見方を替えても選択と絞込みを保つ。UI-libは、同じ定義から場所によらず同じ中身になり、閲覧画面・見本・Node.jsの処理を含まず、生成したファイルのほかを変えない | 固定した対象・入力、観測結果と未確認範囲を記録する | 作業領域と子Processを回収する | Automated |
| `ERB-ST-050` | 境界 | ST | Design System Builder／写した出力の閲覧 | 写した出力→`file:`→実Browser | System/E2E | 架空の最小の定義から作った出力 | 目次・部品・試行・画面・製品とテーマの選択と、置いた部品への依頼・離脱の確認・戻る操作、塗り・位置・変形・動きの指定と解除、ロケールの切り替えと文言の一覧の絞り込み、質感の切替と描けない環境の再現、キャンバスの移動・拡縮・選択を行う | 要求したURL、表示、選択の復元、依頼先・焦点・遷移の回数・履歴の状態、計算済みの塗りと位置 | 定義・Builder・通信なしで閲覧できる。質感を描けないときは不透明な基本の面を示し、描画の資源と置く写しの数は上限を超えない。キャンバスは、動かしても文字を選ばず項目を押さない | 固定した対象・入力、観測結果と未確認範囲を記録する | Browser Process 0、Profile 0 | Automated |
| `ERB-IT-051` | 境界 | IT | Design System Builderとworkbench-ui／正式な定義 | `04_UI/Definitions`→値・公開属性・描画・利用関係 | Direct Boundary | 正式な定義、一か所だけ変えた反例、共通のTokenを一つずつ仮の値にした反例、共有する描画とデータを異なる書き方で参照する架空の画面 | 解決・公開契約・Web接続・参照の記録・利用・画面の処理・画面遷移・Messageの検査を行う | 値、参照の経路、属性の到達、利用部品、拒否理由 | 公開した属性がすべて描画へ届き、利用定義と実際の描画が一致する。共通のTokenの変更は、意味を共有する属性だけへ届く。画面遷移は、人が確かめた入口・段・確認と一致し、行けない表示へ線を引かない。画面の束は、共有する描画とデータを二重に持たない。別のスレッドで求めた画面遷移は、順に求めたものと一致し、失敗と中止ではスレッドを残さない。日付と時刻を選ぶ部品は、選べる値だけを一度ずつ知らせ、補正しない | 固定した対象・入力、観測結果と未確認範囲を記録する | Repository内の一時領域 | Automated |
| `ERB-ST-052` | 境界 | ST | Design System Builderとworkbench-ui／正式な定義の閲覧 | 生成した閲覧画面→実Browser | System/E2E | 試行の全案・全標本、画面、部品の見本、不正な登録、製品のUI-libと定義の変更が届く試験の選択 | 比較・設定・復元・初期化・逆引き、確認・通知の応答と割り込みを操作する | 観測した所属・状態・計算済みの色と太さ、誤りの表示 | 入口や配置によらず同じ標本は同じ結果になり、登録の誤りは理由を示して止まる。確認には一度だけ答え、取消では入力と選択が残る。画面を離れた後も、共通の通知が残る。通知は、下の操作の行を覆わない。UI-libの公開する描画は、製品の型の設定ですべて読み込める。日付と時刻はブラウザーの標準の選ぶ画面を出さずに選べ、取消では値が変わらない。積み上げの棒は、系列の間を空けても値の割合の位置を変えず、値のある系列を消さない。左右に分けるどの画面も、共通の切替を同じ場所に一つだけ置き、片方だけの表示をまたいで比率・焦点・選択・入力を保つ。一覧の行の段数は、一覧の実際の幅で決まり、一つの一覧で混ざらない。更新の結果は、どの見せ方でも見えている所に一つだけ示す。隠れた側へ焦点を残さない。狭い幅でも更新の結果を横書きのまま読め、比較の根拠から表へ戻っても、広い幅の見せ方を変えない。入りきらないパスは途中を省き、直近のフォルダーとファイル名を残す。別タブで開く操作は、更新と表示の切替の間にあり、選んだ対象のまま同じ画面を開く | 固定した対象・入力、観測結果と未確認範囲を記録する | Browser Process 0、Profile 0 | Automated |
| `ERB-IT-053` | 境界 | IT | Design System Builder／試行の登録 | 試行の登録→出力 | Direct Boundary | 正しい登録と、入口・案・ブランド・参照・素材の誤り | 試行を出力する | 出力と拒否理由 | 誤りは対象の製品とファイルを示して止まり、固定した素材の変化を見逃さない | 固定した対象・入力、観測結果と未確認範囲を記録する | Repository内の一時領域 | Automated |
| `ERB-UT-036` | 境界 | UT | 実行環境修復／現在値と純粋遷移 | `ARCH-000008`・DI技術checkpoint／Coordinator修復variant | N/A | 初期値、固定8処置と旧9処置Schemaの拒否、三用途実体、Task／修復の混在、発行・確認・回収と保持判断の境界値 | 復号・前後遷移と固定対象の次版候補をメモリ内で検査する | exact ID・元版・対象外全文、意図／発行／結果、一次失敗と回収失敗、実体・保持判断と終端の相関 | 意図前発行、unknown再発行・既知結果巻戻し、順序飛越、実体置換、偽Task値・kind混用・旧Schemaを拒否する。ready単独やcodec成功を全体完了へ昇格しない。他操作を変更しない | 固定入力区分と前後assertion。DI技術値、Coordinator相関、Task回帰を別々に評価する | Process／Filesystem／Docker Effect 0。実Writer・排他・fresh再入場・実修復はIT／STで別確認 | Automated |
| `ERB-UT-034` | 境界 | UT | Docker backend一覧／純粋状態分類 | `ARCH-000008`・Docker Isolationの環境観測→固定Process結果の分類 | N/A | UTF-8／UTF-16正常一覧、失敗exit・signal・error・stderr・容量超過、不正encoding／文法、登録欠落・重複・稼働集合不整合 | 登録と稼働の固定一覧結果を分類する | stopped／running／unknownと入力差分を記録する | 成功した整合一覧だけを分類し、不明を空成功やstoppedへ畳まない。一時点の分類をEngine停止・Process不存在・再起動完了・Authorityへ昇格しない | 固定入力分類、結果とOracle判定。生環境一覧・秘密値・Host Pathは保存しない | Process／Filesystem／Docker／Provider Effect 0 | Automated |
| `ERB-UT-032` | 異常 | UT | Provider構造化結果／純粋変換 | 未信頼JSON・Codex／Claude Envelope→AI Adapter | N/A | 単一正常結果、重複key・末尾データ・不足Envelope、Codexの16KiB直前・一致・超過、およびTurn metadata不正／cost上限の反例、非0終了値と有界なProvider失敗Envelope。 | Provider正規化と共通JSON解析を固定値で実行する。同じ計画へ非0終了と固定失敗Envelopeを与える。 | 入力UTF-8 bytes、正規化値、blocked分類、固定契約field、生出力非公開を観測する。終了値・固定失敗理由・内容nullを観測する。 | 唯一のexact結果だけを受理し、不正入力を部分公開せず、生出力を返さない。Codexは16KiB以下だけを受理する。報告回数をCLI上限とは比較せず、cost上限を実課金・Process終了保証へ昇格しない。正規の非0失敗はProvider別の固定分類とし、未知内容から原因を推測しない。実CLI終了・Process終了・cleanupは証明しない。 | 固定入力分類、返却値、拒否と契約fieldの判定。生Provider出力・秘密値は保存しない | 実Provider／Filesystem Effect 0、Process起動0 | Automated |
| `ERB-UT-033` | 正常 | UT | Subscription課金方針／純粋記述 | AI Adapter課金方針公開操作→固定記述 | N/A | 既存Subscription限定方針と未実装有料APIの前提条件 | 方針記述を取得してfieldと条件を照合する | 暗黙fallback・追加購入・設定単独Authorityの否定と未実装条件を観測する | Subscription限定、API key fallbackと追加購入非対応を維持し、利用者設定だけで実行Authorityを発行しない。将来条件は未実装の記述である | 固定field・条件、非発行と判定。実課金防止の証明にはしない | 実Provider／課金／Filesystem Effect 0 | Automated |
| `ERB-IT-031` | 正常 | IT | 公式配布／公開起動 | Coordinator固定配布→Docker→公式Codex CLI／Host | Related 2 Blocks | 検証済み公式CLI・同版Host・既存bwrap、固定DockerfileとImage、認証情報なし | 配置用Imageを作成し、network none・非root・read-onlyのコンテナで版表示と実行物Hashを確認する | 公式版、三実行物Hash、実Image Digest、終了コード、起動Warning、コンテナ終了後状態 | 未改造公式CLIの版と三Hashが、対象Imageの固定配布Identityと一致する。CLI Source BuildとPatchを必要とせず起動する。Warningを消去せず、実助言・取消・署名成立とは区別する | 固定配布Identity、版、Hash、局所起動と終了後判定の要約。実行ごとの大きな書庫を作らない | Provider依頼0、認証情報使用0、試験コンテナ不存在を確認する | Automated |
| `ERB-IT-032` | 正常 | IT | Reviewer／Task Contract | 分割試行とReviewerの実境界 | Direct Boundary | 承認された合成Task、作業領域、実行役と独立レビュー役 | 人間の明示承認後、手順書の作業領域検証を組合せごとに実行する | 同じ試行の編集・読取り専用レビュー・終了後の資源と回復参照 | 合成試行の識別子と実Providerの役割を照合する。途中失敗を正常に読み替えない | 固定した対象・入力、観測結果と未確認範囲を記録する。秘密値や不要な絶対パスは保存しない | 実AIを代役で代替しない。回収未確認なら試験物と元の回復参照を保持する | Manual |
| `ERB-IT-001` | 正常 | IT | External Contract／Lifecycle | Adapter→実CLI・Process・Container | Direct Boundary | 固定CLI・Process・Container、相関ID、終了後資源Observer | 外部実行を開始し完了まで観測する | ERB-IT-001として、「外部実行を開始し完了まで観測する」前後のAdapter→実CLI・Process・Containerについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 構成、要求、受理、開始、結果、完了を同じrunで相関 | ERB-IT-001、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「構成、要求、受理、開始、結果、完了を同じrunで相関」および終了後条件「すべての所有資源の終了を独立観測」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | すべての所有資源の終了を独立観測 | Automated |
| `ERB-IT-002` | 異常 | IT | Fault Injection／Lifecycle | 所有Process→標準入出力・停止要求・close→終了確認・資源観測 | Adjacent 1 Block | 起動・搬送・取消・closeの各境界へ故障を注入できる固定Task | handle取得後、write後、kill要求後にそれぞれ失敗させる | ERB-IT-002として、「handle取得後、write後、kill要求後にそれぞれ失敗させる」前後の所有Process→標準入出力・停止要求・close→終了確認・資源観測について、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 前段階の成功を後段階の成功にせず、原因段階を返す | ERB-IT-002、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「前段階の成功を後段階の成功にせず、原因段階を返す」および終了後条件「終了不明をcleanup成功にしない」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 終了不明をcleanup成功にしない | Automated |
| `ERB-IT-003` | 回復 | IT | Cancellation／Recovery | Task Runtime→Controller→外部Runtime→Recovery | Related 2 Blocks | 実行中Task、取消Authority、重複・遅延通知と部分結果の注入点 | timeout、cancel、重複通知、遅延close、部分結果を順に発生させる | ERB-IT-003として、「timeout、cancel、重複通知、遅延close、部分結果を順に発生させる」前後のTask Runtime→Controller→外部Runtime→Recoveryについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 状態遷移、結果搬送、Effect、回収を独立に評価 | ERB-IT-003、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「状態遷移、結果搬送、Effect、回収を独立に評価」および終了後条件「残存する場合は回復義務を保持」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 残存する場合は回復義務を保持 | Automated |
| `ERB-IT-004` | 準正常 | IT | Unknown State／Safety | Observer→Effect Gate | Direct Boundary | 実行可能性、現存Processまたは終了後不存在を観測できない環境と、[独立レビューの機密保護](#現行の独立レビューの機密保護)の対照 | 観測不能なまま状態判定と次のEffectを要求する。独立レビューは機密名と遮蔽可能な機密本文を分ける | 対照ごとにIdentity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 観測不能はavailable／absent／doneへ丸めず安全に停止する。機密名で投影できなければ対象レビューを起動しない。本文を遮蔽できれば有限代役のレビューを許し、合成入力に機密値を含めず、是正を起動せず、安全な所見を読み返せる | ERB-IT-004、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、枝ごとのOracle判定と終了後条件を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 観測不能では追加外部Effect 0。機密保護の対照では代役資源とリポジトリ内の試行ロックが残らない | Automated |
| `ERB-ST-005` | 準正常 | ST | Observability／Scenario | 公開入口→外部Runtime→結果・終了後診断 | System/E2E | 同一固定Taskの正常例と各故障例、機密を除く相関ログ契約 | 全例を実行し、段階別診断を収集する | ERB-ST-005として、「全例を実行し、段階別診断を収集する」前後の公開入口→外部Runtime→結果・終了後診断について、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 入力／構成から終了後までの段階、理由、相関を記録 | ERB-ST-005、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「入力／構成から終了後までの段階、理由、相関を記録」および終了後条件「Path、Credential、Secret、生Provider出力を含まない」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | Path、Credential、Secret、生Provider出力を含まない | Automated |
| `ERB-IT-006` | 境界 | IT | Configuration／Selection | AIモデル構成→Schema検証→利用可能性確認→選択結果 | Related 2 Blocks | 許可値、未知値、Schema違反、利用不能モデル、採用前候補、採用済み構成を含む固定入力 | 構成を検証し、選択と採用を別操作として要求する | 構成Revision、Schema判定、Provider利用可能性、実効モデル、選択理由、再選定条件、構成保存回数、Provider Effect回数を入力別に記録する | 未知・不正・利用不能を暗黙fallbackせず、実効モデル、選択理由、再選定条件を返す | ERB-IT-006、構成Revision、Schema判定、Provider利用可能性、実効モデル、選択理由、再選定条件、保存回数、Provider Effect回数およびOracle判定を保存する。Secret、生Provider出力および絶対Pathは保存しない | 採用時だけ構成を一回保存し、選択だけではProvider Effect 0 | Automated |
| `ERB-UAT-007` | 境界 | UAT | Acceptance／Diagnosis | 外部Runtimeの状態・構成・影響範囲→利用者判断 | User Acceptance | 正常、部分故障、利用不能、未知構成を含む診断結果 | 利用者が継続、再選択、停止または回復を判断する | 表示された状態、選択理由、不完全性および利用者判断を記録する | 故障境界と影響範囲を理解し、未知状態を正常として継続せず、AIモデル構成を根拠付きで選べる | ERB-UAT-007の診断結果、利用者判断、選択根拠および終了後状態 | 判断前に新しいProvider Effect 0 | Manual |
| `ERB-IT-008` | 境界 | IT | Provider Home／Preflight | Provider Home設定→Directory検証→Process Gate | Direct Boundary | 正常Home、欠落、file、link／reparse、別Repository、権限不足の各fixture | Provider起動前にHomeを検証する | 入力Home分類、解決結果、検証理由、Provider Process Effect回数を記録する | 正常な所有Directoryだけを受理し、不正・不明時は理由付きで停止する | ERB-IT-008、Home分類、検証結果・理由、Provider Process Effect回数およびOracle判定を保存する。絶対Pathは保存しない | 不正・不明時のProvider Process Effect 0 | Automated |
| `ERB-ST-042` | 境界 | ST | ClaudeのBash隔離／実Image | 固定Claude Task Image→`CLAUDE_CODE_SHELL_PREFIX`の隔離シェル→`bwrap`→作業領域 | Related 2 Blocks | 本番Image、本番Task設定、組織管理設定（代役APIのため`forceLoginMethod`だけを除いた版と、異常終了・Timeout・不正出力・空出力のhook 4版）、空の試験用作業領域・認証領域、ループバック待受、`--network none`・非root・固定seccomp | 対照試験`claude-bash-probe-runner.py`と、代役試験`claude-bash-cli-fixture.py`の`--run`系3モード、`--isolation-only`（hook 5版）、`--isolation-only --missing-shell`、`--reclaim-on-timeout`、`--reclaim-on-cli-kill`、`--cwd-carryover`（別々のBash呼出しで`cd`→`touch`）を実行する。別に、隔離シェルで長時間の子を起こしたコンテナを`container rm --force`で削除する。直接試験`claude-bash-shell-direct.sh`で、作業Directoryの受渡し（返却、`/work`外・symlinkを指す値・正規化されていない値・複数行・記録の位置へ置いたsymlink・Directory・失敗時の拒否、前の記録の消去、NUL、終了値、引数の形）、`/tmp`の本体との共有（`TMPDIR`・`mktemp`・Pythonの一時Directory）と、FIFO・デバイスFileの作成拒否・symlinkの作成可を確認する。停止試験`claude-bash-shell-stop.sh`で、隔離シェルへのTERM・KILL・HUP、親だけのSIGKILLで子が残らないことを確認する | 隔離外と隔離内の到達可否、作業領域の書込み、`.crdd`の目印の可視性、ツール結果のエラー有無、隔離内の前景・別sessionの子の残存、CLI終了、コンテナの不存在 | 隔離内は資格・環境変数・待受に到達せず、書込みは作業領域と、本体と共有する同じ操作の`/tmp`に限られ、`.crdd`の目印は見えない。hookが失敗しても同じ。隔離シェル欠落ではコマンドが実行されない。BashのTimeoutではCLIの生存中に子が回収され、背景へ移らない。本体の強制終了後、隔離シェルの停止後とコンテナ削除後に子が残らない。作業Directoryは`/work`配下の実在Directoryを指す正規化済みの実体パスだけが本体へ戻り、それ以外は戻らない。`/tmp`は本体と同じ実体で、コマンドの一時Fileは`/tmp`に作られる。別々のBash呼出しで`cd`の効果が持ち越される。FIFO・デバイスFileは作れない。観測不能・期限切れは合格にしない | Image Digest、使用した設定版とモード、各モードの合否と固定理由。生の出力・資格は保存しない | 試験コンテナ・Network・作業領域が残らない | Hybrid |
| `ERB-ST-009` | 回復 | ST | Docker Repair／Recovery | 同じ修復Identity→上位設定の専用Root→公式CLI→Node退避→Engine観測 | System/E2E | exact Repair ID、`Docker/run`と`docker-secrets-engine`の既知2領域、停止中またはハングしたDocker、初回起動失敗、Engine readiness Observer、単一Probe Timeout、全体起動期限、現在Schemaで開始した操作の再入場 | 同じRepair IDで公式CLI同期stopの正常完了・status停止状態・既存Backend確認を観測し、必要な領域処置・起動・Engine確認へ進む。Timeoutや接続不能を全Process停止とみなさない | 元ID・領域Identity、CLI要求と終了・status、Backend／Engine、意図／結果、一次失敗・回収と操作排他の終了を別々に記録 | 未完了Effectは再発行せず、Nodeの対象・Link・実体確認と退避前後照合を満たす範囲だけ処置する。元Path再出現・部分成功・観測不能・Rollback不能は保全停止。公式CLI停止をOS全Process不存在や全アクセス終了の証明へ拡大しない | exact Repair ID・各段階の観測と失敗・未確認、終了結果、元状態と非対象の保全を記録 | 操作所有のCLI子終了・操作用排他・対象資源の処置を個別確認。不明は同じ回復参照で保持。Host全体のProcess不存在は要求しない | Hybrid |
| `ERB-IT-010` | 境界 | IT | ランタイム間の引継ぎと再開 | Source Runtime→Handoff記録→Destination Runtime | Related 2 Blocks | 正常Contextに加え、Task／Project Identity不一致、Revision不一致、必須Context欠落、Authority追加、再構成不能Contextの各固定入力 | 各ContextでHandoffを発行し別Runtimeから再入場する | Handoff Identity、Task／Project Identity、Revision、必須Context充足、Authority差分、Effect件数、拒否理由、再入場結果を両Runtimeで相関する | 正常時はIdentityとRevisionを保持する。不完全・不一致・Authority拡大時は推測補完も完了扱いもせず、同じHandoff Identityで不足を返す | ERB-IT-010、両Runtimeの相関Identity、Revision、必須Context判定、Authority差分、Effect件数、拒否理由、再入場結果を保存する | 正常時は送信元の所有資源0・重複Effect 0。拒否時はDestination Effect 0 | Automated |
| `ERB-ST-011` | 回復 | ST | 旧Docker Session Handoff／Recoveryの比較専用項目 | 旧handoff／chain接続（現Runtime非適用） | System/E2E | 旧入力とOracleは比較専用節で保全 | 現Runtimeで旧Reader・adoption・旧記録追記を実行しない | 旧専用項目と現在適用範囲の区別 | このIDへ別意味の現在回復義務を付けない。現在の再入場は既存ERB-IT-003／004／014とPRL-IT-013へ接続 | 旧Oracle・旧Evidenceを保持し、新経路の根拠にしない | 旧項目の非適用を旧義務成立やPassへ変換しない | Hybrid |

### ERB-ST-009の段階的な外部境界確認

| 段階 | 確認対象 | 主な反証 |
|---|---|---|
| 1. 領域単体 | `Docker/run`と`docker-secrets-engine`を別々に観測し、exact Identityと既知lockを確認する | 一方だけ確認、再帰探索、未知error、観測中の内容変化 |
| 2. Effect単体 | 期限超過時にProcessが残る場合は停止意図を先に耐久化して一回だけ停止する。停止後にEngine既知停止とProcess不在をfresh確認する。各退避の意図も先に耐久化し、Effect直前にsource／lock Identity、target不存在およびHost静止状態を再確認してから同一親へrenameし、結果を記録する | 単一Probe Timeoutの停止済み扱い、停止intent後中断、停止部分成功、rename後settlement前中断、個別socket削除、別Directory退避、観測後のDocker再起動、Identity差替え |
| 3. 領域間結合 | 失敗起動世代とSecrets Engineを同じRepair IDで順序付きに退避し、各Effect前に先行退避結果とHost停止状態を再確認する | 一領域の成功を全体成功へ昇格、別Repair IDへの逃避、旧Effect再発行、一領域退避後のProcess再出現 |
| 4. 再起動結合 | 両領域の退避後に再起動を一回だけ発行する。confirmed後の既知未起動と単一Probe Timeoutは180秒の全体期限内で読取り再観測する | 起動結果不明時の再発行、片側未完了での起動、単一Probe Timeoutでの即時停止、取消・Trust変化・一般エラーの再試行 |
| 5. 回復全体 | Engine、Process、新しい2領域、退避2領域、3 Effectのconfirmed settlementおよび操作終了・CLI子の終了観測・操作排他解放を確認し、同一実行内で計測できた起動所要時間を参考値として保存する | Engineだけの成功、いずれかの新旧世代欠落、部分回復、全体期限超過、未確認Effect、資源残存、再入場時の起動時間推測 |
| 6. 版更新・再入場 | 現在Schemaの同Repair IDと現在実資源をfreshに確認して再入場する。旧記録・旧世代はフロントAI移行確認まで新Effect 0、元unknownとexact義務を保持する | 旧署名／chainのRuntime採用、旧Reader／adoption／旧記録追記、旧Effect再発行、観測不能の完了化 |

各段階の局所試験がPassしても次段階の成立を推定しない。現在Schemaで開始した操作について、初回起動失敗、既知2領域のIdentity／lock／Process、fresh観測、同じRepair IDでの再入場、一次Effect再発行0、取消と終了後状態を確認する。旧記録・旧世代の反例はフロントAI移行確認まで新Effect 0、既発行Effectのunknownと同じexact義務保持を期待する。旧署名版の採用・chain追記は現在STの成功Oracleへ含めない。未署名固定入口・必要Artifact・現在許可から実境界へ到達する新しい根拠が必要である。

| `ERB-IT-012` | 回復 | IT | 旧Docker Repair Handoffの比較専用項目 | 旧handoff／chain接続（現Runtime非適用） | Related 2 Blocks | 旧入力とOracleは比較専用節で保全 | 現Runtimeで旧Reader・adoption・旧記録追記を実行しない | 旧専用項目と現在適用範囲の区別 | このIDへ別意味の現在回復義務を付けない。現在の再入場は既存ERB-IT-003／004／014とPRL-IT-013へ接続 | 旧Oracle・旧Evidenceを保持し、新経路の根拠にしない | 旧項目の非適用を旧義務成立やPassへ変換しない | Automated |
| `ERB-ST-013` | 回復 | ST | ランタイム間の引継ぎシナリオ | Source Runtime→Handoff→Destination Runtime | System/E2E | 同じContext Identity／Revision、切断、Destination拒否、Authority差 | SourceからDestinationへContextを移送し再開する | 両Runtime状態、Identity、Revision、Authority差、結果を記録する | 未確認Context補完やAuthority昇格なしに同じIdentityで再開する | Source／Destination状態、結果、判定 | Source二重実行0 | Automated |
| `ERB-IT-014` | 回復 | IT | Docker Repair／Restart Boundary | 現在Snapshot・準備Owner→DI固定操作・Engine Observer | Related 2 Blocks | stale socket、Engine停止、restart受理、ready未確認、複数Recovery、Scope追加・欠落・置換、Host／Home競合、Reader／Writer解放不明、要求前・受付・終端保存不明 | 修復または検証付き再起動を要求し、現在Rootとexact操作、対象のHost／Home排他を固定して同じcheckpointとDI公開入力へ結合する | 元版・Scope・Lock順、要求前保存、実受付、Engine観測、一次／cleanupと配送、対象Recoveryの終了状態を観測する | fresh Scope／元版・保存読戻し・更新Lock解放の確認前は要求0。過去unknownを未発行や成功へ戻さず、再起動後Task回復は選択したexact対象だけとする | 入力、元版・Scope差、Lock順、保存結果、要求・実受付、技術結果、対象別終了状態、判定 | 未確認時は同じ回復義務保持、他操作・元Task結果変更0、全解放を逆順に試行する | Automated |
| `ERB-ST-015` | 境界 | ST | Boundary Progression | 局所Gate→直接境界→Lifecycle→公開入口 | System/E2E | 段階別結果と下位未Pass／未実行反例 | 下位Gate成立時だけ次の境界を実行する | 各段階の開始条件、結果、未開始理由を記録する | 下位未成立のまま上位境界を開始せず公開入口まで順序を保つ | 段階結果、実行順、判定 | 禁止上位Effect 0 | Automated |
| `ERB-UT-016` | 正常 | UT | Authentication／Lifecycle Contract | Claude再認証Plan→Provider Home排他→耐久Intent／Command世代→認証Probe→exact cleanup | N/A | 固定Provider Home Identity、正常・途中失敗・観測不能・競合・既存Intentの各固定入力 | 再認証Lifecycleを依存差替え境界で実行する | mount、実行順、秘密入力非表示案内、内部Proxy alias／port、Probe、資源不存在、`idle`／`in_flight`、回復Identity、後発Effect件数を記録する | Repository／Workspace／API keyを接続せず、秘密入力をCRDDが反響せず非表示・一回入力を事前案内し、内部Proxy接続が実装の固定待受port `8080`と一致し、Probeと全資源不存在が揃った場合だけ完了する。不存在時の空stdoutと`[]`は明示stderrとの組合せだけ受理する。別port、任意stdout、競合、観測不能、旧Command in-flightでは追加Effect 0または安全な失敗として同じ回復Identityを保持する | ERB-UT-016、固定入力、実行順、固定Proxy port、結果理由、Command世代、回復Identity、Effect件数および終了後資源状態を保存する。Path、Credential、Secret、生Provider出力は保存しない | 正常時は所有資源不存在かつ耐久記録settled。未確認時は同じ回復Identityを保持 | Automated |
| `ERB-IT-017` | 回復 | IT | Authentication／Durable Recovery | 子Process→Provider Homeの共通wx排他→耐久Intent／Command世代→fresh Process再入場 | Direct Boundary | 固定Provider Home Identity、active Intent、`idle`または`in_flight`、所有資源、不意のProcess終了 | Lockとactive Intentを持つProcessを終了し、fresh Processで同じ再認証を開始する | Process終了、Lock再取得、Recovery ID、Command世代、資源所有権、Intent状態、後続Effect順序を記録する | `idle`では所有資源不存在の確認後だけ再入場してsettledへ閉じる。`in_flight`では旧Command終了を推定せずDocker Effect 0で同じRecovery IDを保持する | ERB-IT-017、固定Identity、子終了、Lock再取得、Intent／Command世代遷移、Docker Effect列、Oracleおよび終了後状態を保存する。Path、Credential、Secret、生Provider出力は保存しない | idle回復後は所有Docker資源0、耐久記録settled、共通wx排他の解放確認。in-flightではactive記録と手動回復義務を保持 | Automated |
| `ERB-IT-018` | 境界 | IT | Local HTTP／Read-only Preview | Repository内Visual Root→localhost HTTP Listener→Browser相当Consumer | Direct Boundary | LinkでないRepository相対Root、HTML／CSS、Directory、Traversal、Encode済みSeparator、Junction、不許可Methodおよびclose | Previewを一時Portで開始し、GET／HEAD／Healthと拒否入力を要求して終了する | Bind Address、Status、Header、本文、拒否結果、Health、close後Connectionを記録する | `127.0.0.1`だけへBindし、通常FileのGET／HEADだけを返す。Path越境、Link、Directory、書込みMethodを拒否し、内部Absolute Pathを公開しない | ERB-IT-018、固定Fixture分類、Request分類、Status、Security Header、read-only判定、close後Connection拒否およびOracle判定を保存する。Absolute PathとFile内容全量は保存しない | Repository書込み0、Listener 0、Connection 0 | Automated |
| `ERB-ST-019` | 境界 | ST | Actual Browser Zoom／Visual Gate | Repository内Visual成果物→localhost Preview→専用Chrome Profile→Rendered DOM観測 | System/E2E | SHA-256で固定した公開CLIから検証器までの実行閉包、全HTML・CSS・画像、Browser版、100%／200%／400%、1280×960 Window、文字12px下限、操作対象32px下限、画像読込、横OverflowおよびFocus順 | 条件ごとに専用ProfileでChromeを起動し、実Zoom反映後のRendered DOMと終了後資源を観測する | 指定倍率、DPR、実効Viewport、Scroll幅、最小文字、最小操作対象、正の`tabindex`、画像総数・成功・失敗、正常終了受理、実終了経路（normal／sigterm／sigkill／unknown）、Process Tree、DevTools、Profile、Preview Listenerを記録する | 全画面・全倍率で実Zoomと画像読込が成立し、表示不適合が0件である。Listenerは接続拒否だけを不存在とし、timeout・分類不能・資源残存または終了経路unknownをPassにしない | ERB-ST-019、観測時HEAD、入力Manifest、Browser版、対象一覧、倍率、Window寸法、集約測定値、Oracleおよび資源別終了後状態を保存する。DOM本文、Absolute Path、Profile Path、PIDおよびDevTools Endpointは保存しない | Browser Process Tree 0、DevTools Listener 0、専用Profile 0、Preview Listener 0、Repository書込み0 | Hybrid |
| `ERB-IT-020` | 境界 | IT | Browser Lifecycle Observation | localhost Listener／所有Browser Process→終了後観測 | Direct Boundary | 応答しないが接続を受理するListener、close後の接続拒否、不正Port、遅延正常終了するProcess、Signalまで残るProcess、親終了後も残る子Process、同じPIDと異なる世代Identity、未検証Identity、順不同の親・子・孫、および前段cleanup失敗 | TCP接続状態と所有Process終了を局所境界で観測する。終了要求直前にTreeを再取得し、正常終了期限後だけexactな世代Identityを再確認してGraphの深い順にFallback Signalを発行する。cleanup段へ失敗を注入する | present／absent／unknown、normal／sigterm／sigkill／unknown、子孫Fallback有無、Signal順、Tree不存在、cleanup実行順および集約Errorを相互に区別して記録する | 接続拒否だけを不存在とし、timeout・分類不能をunknownへ保つ。親終了後に残る子Processへ限定Fallbackを実発行して最終0件を確認する。同じPIDでも世代Identity不一致または安全なIdentity未確認ならSignal Effect 0とする。残存Processは孫→子→親の順に処置し、一段のcleanup失敗後も後続清掃を各一回試行して全Errorを集約する | ERB-IT-020、Listener三値反例、遅延正常終了、SIGTERM fallback、残存子Process fallback、世代Identity不一致／未検証Effect 0、深度順、cleanup失敗後の後続段実行、Error集約、Oracleおよび終了後状態を保存する。Port、PIDおよび実行Pathは保存しない | Test Listener 0、所有Child Process 0 | Automated |
| `ERB-IT-021` | 境界 | IT | Workbenchの公開・通信境界 | 検証済み作業リポジトリと現在の認可 → CRDD ServerのREST・公開仕様 → Workbenchに相当する利用側 | Direct Boundary | 固定の画面資産と経路、単体セッション、共有の許可済み対象と拒否入力、プロジェクト検索・状態・カーソル、Topic／Meeting、成果物、作業領域・試行・判断・AI履歴、AI選定、開発用仕様の有効化 | 一時ポートのServerへ、画面と固定資産、セッション、認可済みリソース、別対象・不正入力・拒否されるメソッドを要求する。OpenAPIの全経路・説明を検査し、代表操作を実HTTPの結果と照合する。AI選定の読取り・保存と本文なしのHEADを確認する | HTTPの経路、状態コード、ヘッダー、本文と公式ロゴ、許可された対象と失効後の公開結果、入力・応答の定義、AI選定の設定ファイル前後、Serverのclose完了と新規接続の拒否 | 対象と現在の認可を確かめた情報だけを返し、他のリポジトリを代用しない。GETのHEADでは本文を返さず、AI選定のHEADは設定を変更しない。Gitの状態照会は形式名・版欄のない変更四区分を返し、OpenAPIと画面の入力検査も同じ形を受理する。OpenAPIは現行の公開経路・入出力・失敗応答を記述し、全操作に要約と応答説明があり、HEAD以外には操作説明もある。開発用のSwagger UIは明示した単体ローカル接続だけに、操作送信を無効にした設定で配信する | 固定の操作名、経路と状態、可否の比較、契約・観測結果だけを保存する。資格、応答の機密本文、絶対パス、ファイルやロゴの全内容は保存しない | Serverのcloseが完了し、以後の新規接続を拒否する。処置前の認可拒否では発行せず、発行済みの処置は結果の非開示と区別する | Automated |
| `ERB-ST-022` | 境界 | ST | Workbench Actual Browser／Visual Gate | Workbench Production Server→専用Browser Profile→Rendered DOM観測 | System/E2E | 固定したProduction Source、公式Logo、Desktop／Tablet／Mobile、100%／200%／400%、文字下限、操作対象下限、画像読込、Overflow、Focus順、Browser正常終了猶予および所有子Process残存 | Production Serverを起動し、各Profileと倍率で主要Screenを実Browser表示する。必須画面TargetのReact commit後に画像集合を取得して確定を有限時間待ち、終了時は終了直前Tree取得、正常終了、exactな世代Identity限定Fallback、最終不存在確認を順に行う | Browser版、Profile、倍率、実効Viewport、Scroll幅、最小文字、最小操作対象、画像成功・失敗、Focus順、未接続状態、終了経路、子Process fallback有無、終了処理・Tree観測所要時間および全資源終了を記録する | 公式LogoとDirection Aの情報階層がReactで表示され、Server Shell、未接続、描画途中または画像読込み途中を成功扱いせず、評価した不適合を隠さない。PIDだけで別Processを終了せず、正常終了猶予後も残る同一世代Identityだけを限定処置し、最終不存在を確認する。人間が許容したProfile不適合は理由と範囲をEvidenceへ残す | ERB-ST-022、固定Revision、対象Profile、倍率、集約測定値、Brand Asset結果、許容判断、終了経路、fallback有無、終了所要時間、Oracleおよび資源別終了後状態を保存する。DOM本文、Absolute Path、PIDおよびProfile Pathは保存しない | Browser Process Tree 0、専用Profile 0、Workbench Listener 0、Repository書込み0 | Hybrid |
| `ERB-UT-023` | 境界 | UT | Providerの計画・有限実行・結果の検査 | 検証済みの選定と許可された入力投影 → AI Adapterの計画と結果解析／Executorの有限実行境界 | N/A | 現在操作とCatalogの内容識別、元の選定・役割・試行・Homeの一致と不一致、許可済み参照、取消、Provider例外、清掃不明、未知通知・複数JSON・投影外参照 | Provider別の計画とParserに固定投影・有限結果を渡し、公式CLIの通知と一件の最終結果を分離する。Executorの試験では元の計画・選定・回復参照を有限依存へ渡し、開始前拒否から取消・終端・回収観測までの搬送を確かめる | 操作と選定の一致、許可参照、通知と最終結果の分類、開始・取消の件数、一次失敗、回収確認と元の回復参照、非開示を観測する | 準備と実資源取得を区別する。不一致や開始前拒否でProvider要求を出さず、開始後の取消・遅延・例外で元結果と回復参照を保持し、回収未確認を成功にしない。許可外、曖昧又は不正な結果は部分公開せず、通知、生本文、資格を返さない | 固定入力の分類、通知と結果の区別、元の計画・回復参照との相関、処置の件数と終了条件を記録する。Prompt、投影本文、Repository Path、資格、生Provider出力は保存しない | 有限依存以外の外部Effect 0、開始前拒否でProvider要求0、終端後の追加取消配送0。実資源とHomeの排他・回収は`ERB-IT-004`等の別項目で評価する | Automated |

旧Workbench相談入口、用途の振り分け、専用Packet・回復登録を一続きに検証した構成は過去の実装に限る。現在の`ERB-UT-023`が担う選定・資源記録・設定・有限実行の各検証は本書の個別義務に従う。現行Catalogの読取り接続は`RCM-IT-005`、実資源と公開回復は結合・総合試験で確認し、この局所項目だけから成立を推定しない。

Providerの診断は、現行Executorで実行前の構成と終了後の観測を分けて確認する。有限の隔離層から終了値127を受けたとき、操作・回復参照、終了値の分類、回収観測と一次失敗が対応し、標準出力・標準エラーの本文やHomeの場所は通知および結果に出さない。診断の未登録・同期例外・非同期拒否は、要求数、確認済みの清掃とHome解放、完了結果を変えない。この試験では実資源の回収は確認しない。

同じ有限実行では、認証照会の非0終了を文面にかかわらず拒否し、終了0でも未認証・観測不能なら本体を起動しないことを確認する。認証の診断は後続操作の失敗に持ち越さない。最初の作成予定の保存通知に失敗した場合は要求0、本体の保存通知を待つ間は本体の要求0とする。作成予定の通知後、発行前に取り消した場合は、同じ用途・資源準備で未発行を一度通知し、その通知が例外・拒否で終わっても要求を出さない。作成・起動要求を試みてハンドルが得られなかった場合は未発行の通知を作らない。作成の結果と回収を確認できないときに未発行へ戻さないことは、Docker隔離の公開入口を通す有限試験で確認する。保存の確定と再入場はCoordinatorの分割Docker記録の試験で別に確認する。

`ERB-IT-004`の本番隔離入口は、上位からのCLI・環境・OS指定、未知field、Proxy、Accessorをgetter／観測前に拒否する。公開Factory実本文から実Candidateへ接続し、最下位だけの模擬で正常要求列、初回CLI観測失敗、同snapshot再確認失敗、環境不明と短期cleanup時の再確認を検証する。CLI二理由を区別し、環境例外を同じ例外のまま保持、不明時の新Process0と設定専用領域を作らないことを確認する。CLI／Engine／最小環境／Process終端方式は独立した固定期待で照合する。この局所接続を実Docker・Host全体の成立へ昇格しない。

`ERB-UT-023`のDocker技術計画断面は、既存命名の全文、二namespace、小文字64hex Identity、suffixとlabel、63／64文字境界、乱数Bufferの7／8／9・31／32／33byteと取得例外の同一性を確認する。旧上位UT一件はDIの既存Suiteへ移し、新Local Itemは作らない。上位`PRL-UT-014`では両Providerの同期prepareから取得列`[8,32]`、五名・labelと九commandの搬送を照合する。最初の不正Bufferでも二度目取得を維持し、取得例外以後は取得しない。不成立時はProvider開始0・Docker要求0とする。準備時には物理Home Leaseを取得せず、架空のMount返却を要求しない。純粋計画の成功は実Docker成立を意味しない。

`ERB-UT-023`ではWorkbenchの明示AI実行を選定不要のnoneへ畳まない。beneficial／explicit_user_delegation、明示した完全選定、Coordinator役割およびOperation Identityを要求fieldとして検査する。Home前の事前確認は許可tokenを発行せず、現在OperationとProvider適合を確認する。元の不変選定と試行番号、Node観測のHome四値を同期prepareへ直接渡し、用途別Packet・技術五項目投影・実行記録との一致を確認する。Selection Grant専用正例を成功件数へ数えず退役し、Provider開始前拒否と現役Packet・取消・Recoveryの反証は維持する。

`ERB-UT-023`の助言初期化失敗では、下位作成境界の清掃確認true／false、分類のない例外および取得済み参照あり／なしを分ける。Operation未返却だけで清掃未確認へ読み替えず、既知trueは維持、false／未知は停止とする。初回Runtime結果の私有分類、元結果Objectへの結合、copy後の非結合、公開JSONへの参照非漏えい、Provider開始0およびpoison要否を観測する。これは現在Process内の初回結果までの契約であり、後段投影・Request Owner・fresh Process再入場、実資源不存在または実清掃成功の証明にはしない。

`ERB-IT-021`のNode実行閉包ケースでは、Workbench CLI入口とRuntime value import／re-export／literal dynamic import Graphを固定入力とし、type-only参照を実行依存へ数えず再帰走査する。到達Source、外部module specifier、`.tsx`および`workbench-ui` Package到達を観測し、Serverへ到達する一方でBrowser描画Module、`.tsx`、`workbench-ui` Packageおよび`react`／`react/*`への到達が0であることをOracleとする。Evidenceには固定Tree、入口、到達Source集合Hash、外部module集合、除外したtype-only宣言数、禁止到達件数およびOracle判定を保存し、Source本文と絶対Pathは保存しない。MCP入口の相対参照はカタログ・サービスもたどり、REST受付、OpenAPI配信またはSwaggerへの実行時importに到達しないことを確認する。

同じ依存境界試験で、Workbench UI自身の実行依存を辿り、Server型を参照する場合も型専用のパッケージルートだけを許す。Server内の操作・通信ファイルへの型参照は許さず、型専用ルートの実行時解決と、旧 `./api`・`./mcp` の解決を拒否する。`./cli` だけが実行入口に解決されることも照合する。

`ERB-IT-021`のうち、取得した本文・公開項目・認可の相関はServerのHTTP境界で確認し、不正応答を描画前に拒否する条件はWorkbench UIの応答検査で反証する。UI側の合成応答は実Serverとの接続成立の証拠にはしない。

Serverの正常停止では、試行とstdioの終了を個別に保留し、一時ポートへ新規接続する。新規のRESTとMCPは `503`、既存のヘルス応答は不変、いずれかの終了待ちが残る間は待受を維持、すべての終了後は新規接続を拒否する。停止通知から再入しても同じ終了処理を待つ。既存接続が残る間に待受を外から閉じた反例では、終了イベントより先に喪失を観測し、試行の停止を始め、起動側へ異常を一度伝え、正常終了にしない。回収済みの判定、実Dockerの資源、製品CLIの異常終了自体はこの代役では観測しない。

作業定義の書込み（`PRL-IT-012`）は、単発Taskの作成が通る正対照を置く。次の同じ作成要求は本文の受信中に待受を閉じ、既存接続から残りを送る。応答の未搬送と保存ファイルの不変を分けて観測する。

中断回収は、代役の接続結果と実ファイルを使う。観測不能ではTask・Queue・実行枠を変更せず、元の起動を確定できる場合だけ処置する。`PRL-IT-013` では短期競合の再入場、旧起動と前の回収担当による書込み・解放の拒否、Docker環境起動の未確認、別Home世代とロック親の差し替え、枠解放直後の結果喪失を反証する。複数段階では前段の途中版・欠落を確認不能とし、末尾だけを処置して前段の記録を保つ。`ERB-IT-004` は実ファイルのHost・Provider Homeを元の取得と照合し、技術資源の回収と長期ロック解放の後だけ試行を確定する。`PRL-IT-012` の公開取得では `interrupted` の確定を回収中・不明・外部作用の不明から区別する。実Dockerで発行した資源の回収は、この試験群の結果に含めない。

同じ結合試験で、停止下の公開回復入口からHost単独・Dockerありの両方で試行の最終保存に再入場する。見回りを経ていない試行でも、明示回復が固定した回収世代と同じ終了時刻を使う。終了証跡の欠落、確定版と途中版をともに別の回収世代へ変えた場合、別の回復参照では保存しない。試行照会では投影中に同名記録の差し替え・消失・途中版追加を起こし、不明の結果に回復IDを含めない。認可が操作案内や技術記録の照合中に失効した場合は、応答全体を止める。公開HTTPの別プロセス回帰は実際の待受喪失を観測し、未発行で回収を確認できた場合と、発行済みで資源の回収を確認できない場合を分ける。どちらも他方の作業領域の実行枠と完了を保つ。

回収自身の中断は、試行状態・待機行の置換直前（`PRL-IT-013`）と、Host／Provider Homeの取得証跡の置換直前（`ERB-IT-004`）に注入する。短期ロック残存中、別の変更を含む途中版、内容が同じでも別実体の長期ロック、終了証跡のない終端途中版では処置しない。停止下で短期ロックを処置した後、照合した同じ途中版だけを確定し、資源処置とは分離する。停止下の明示回復への切替では、元の実行枠と親を確認し、試行確定と14日整理が同じ終了証跡に結び付くことを検証する。

中断の断面と入口の照合を次に示す。「同条件」は、同じ保存断面を再入場させる試験で、該当断面の実プロセス強制終了を個別に試験した意味ではない。「手順」は停止下で札を処置し、見回りで再入場する分担。「終端前」は終了結果や14日整理を許可しない共通条件で、各セルの独立した試験実績ではない。

| 断面 | 同じ見回り | 再起動した見回り | 停止下の明示回復 | 公開照会 | 14日整理 |
| --- | --- | --- | --- | --- | --- |
| R0: Docker環境起動中 | 実行モデル「終了未確認のDocker環境起動を保全」 | 同条件 | 従来のDocker回復。D4の起動中断をCLIから一律に確定しない | 未確認 | 対象外 |
| R1: Host準備前 | 実行モデル「旧起動を止め、同じ回収世代で未発行のHostと実行枠を閉じる」 | Server「初回の外部処置を発行する前にServerが止まれば」 | 技術記録なしで代替処置しない | 同じServer試験で `interrupted` | 技術記録なし |
| R2: 最初のTask途中版 | 実行モデル「回収状態の同じ途中版だけを元の試行と実行枠に結び付けて進める」 | 同条件 | 手順 | 同試験で見回り結果の公開前に個別は未確認、Objective進捗は部分結果を返さない | 終端前 |
| R3: 担当確定後、資源回収中 | Coordinator「前担当の観測子が使う設定と元のロックを保全する」（回復観測用と固定名の通常設定の両方）、Docker隔離「担当失効と最終取消はspawn前に止まる」 | 同条件。実Docker子の強制終了は未実施 | 停止確認を省略しない。Coordinator「停止下の明示回復は元の実行が残した固定名の空configだけを片付けて回収へ進む」、Docker隔離「停止下の明示回復は残存した固定名の空configだけを片付ける」で中身あり・リンクを保持 | 回収中又は未確認 | 終端前 |
| R4: 長期ロック取得証跡の途中版 | Coordinator「元の長期Host／HostとHomeロックごと自動で回収」取得証跡の再入場 | 別担当への切替を同試験で反証 | 手順 | R2と同じ公開判定。R4の独立した公開試験なし | 終端前 |
| R5: 資源回収後、Queue更新前 | Coordinator「元の長期Host／HostとHomeロックごと自動で回収」 | 同条件 | Queueが残る場合は手順 | 終端前 | 終端前 |
| R6: Queueの途中版 | 実行モデル「待機行除去の同じ途中版だけを短期ロック処置後に確定」 | 同条件 | 手順 | 終端前 | 終端前 |
| R7: 終端候補、元の枠が残る | 実行モデル「実行枠解放直後に中断しても同じ結果を確定する」の解放直前 | 同条件 | 実行モデル「自動回収から明示回復へ切り替えても終了時刻と14日整理を維持する」の元の枠残存 | 候補は公開終端にしない | 終端前 |
| R8: 元の枠解放後、証跡前 | R7の実行モデル試験の直後・別世代枠の対照 | 同条件 | R7の切替試験の元の枠解放後 | 同じ実行モデル試験で回収中 | 終端前 |
| R9: 終了証跡の途中版 | Coordinatorの取得証跡再入場の中で同じ証跡を途中へ戻す | 同条件 | 同試験で元の枠の解放と同じ候補を照合して停止下CLIから再入場 | 終端前 | 終端前 |
| R10: 終了証跡の確定後、Task終端前 | Coordinatorの取得証跡再入場の中で明示回復側から引継ぎ | 同条件 | 同試験。元Host観測不能なら技術ロックを新規発行しない | 終端前 | 終端前 |
| R11: Task終端の途中版 | R2の実行モデル試験の `settled` 断面 | 同条件 | Coordinatorの取得証跡再入場で正しい候補と別世代・別参照を区別 | 未確認 | 終端前 |
| R12: 明示回復自身の実行枠の解放失敗 | 実行モデル「元の実行枠を外した直後に別世代が入ると確定しない」 | 同条件 | 実行モデル「自身の実行枠を残したまま終了証跡を書かない」で解放拒否・直後の別世代を確認。証跡後に別作業が取った枠はCoordinatorの対照で維持 | 終端前 | R7の切替試験で同じ時刻から処置 |

公開境界の横断確認は、Serverの結合試験「起動したServerの見回りは中断した別Serverの試行をCoordinatorの回収入口へ渡して確定する」（`crdd-server/tests/integration/cycle.contract.test.ts`、`PRL-IT-013`）で、起動直後の見回りが元Serverの中断を観測し、回収対象を回収入口へ一回渡して、その結果を添えて同じ候補を確定することを確認する。この試験は実行モデルとCoordinatorの公開入口を代役にする。旧い実プロセス間回収の試験は撤去した。現在の故障注入は、RESTとMCPが共用するServerの応答組立てを通す。認可の失効時は応答全体、選択したHost記録の同名・同内容の別実体への置換と別nonceの途中版の出現時は回復参照だけを抑止する。実行モデルのDocker回復参照でも、選択した記録と対象外と判定した別起動の記録をそれぞれ同名・同内容の別実体へ置換し、別nonceの正規の途中版を追加して、照合が成立しないことを確認する。いずれも実ファイルと合成の認可・観測を使い、実Docker・実AI・通信ごとの故障注入は行わない。終了証跡の同一性と期限はR9～R12の実ファイルおよび文書の点検で、直接 `terminal` を読む判断・調停・配信・Coordinatorはコードの条件と既存試験で照合する。65断面をすべて個別の実OS試験で実行した結果ではない。

作業定義の操作案内では、複数の操作、書込み不可の空配列、調停・試行中の改名のみ、依存先の削除不可を比較する。RESTとMCPで同じ案内を返すこと、表示名だけの更新は本文・試行を変えず、本文の更新は使用中には拒否することを確認する。画面では送信可能な操作名を表示条件とし、OpenAPIとMCPの定義が各操作名を許すことを別々に照合する。

`ERB-IT-021`のUI配布閉包ケースでは、`40_Develop/workbench-ui/dist/client` の `index.html`、`workbench.css`、`assets/workbench-client.js` を固定Pathとし、次の段階を分けて確認する。Viteは `workbench-ui/src/index.html` を入口として3点を生成し、配信されたHTMLが固定のCSS・JS URLを参照することを確認する。3点はWorkbench配布物の入力であり、Coordinatorの署名実行閉包へ無条件に含めない。`/index.html` を含む既存画面URLとCSS・JSの固定URLを維持し、許可対象外の配信や配布物欠落時の起動を拒否する。旧配置でのBuild成功は過去の根拠として保持するが、新配置の成功へ流用しない。

| 段階 | 条件・操作 | 観測 | Oracle | 現在状態 |
|---|---|---|---|---|
| 1. Build／Git追跡 | Vite Buildを実行し、固定Pathの生成物とGit追跡集合を確認する | Build結果、固定3点の存在、`git ls-files`の収載、追跡配布物の差分 | Build成功、固定3点が通常Fileとして存在し、同じPathがGit追跡対象であり、再Build後に意図しない差分がない | OPEN — 固定候補で確認 |
| 2. Source Commit収載 | 固定候補CommitのTreeを確認する | Commit、Tree、固定PathのBlob | 固定Pathが配布元のSource Commitへ収載されている | OPEN — 移管Commit後に確認 |
| 3. Workbench配布物収載 | 固定Source Commitから提供するWorkbench配布集合を確認する | Source Commit、固定Path、Asset Hash、配布集合 | 配布集合にSource Commitと同一の固定3点が存在し、起動時Buildや未追跡追加を必要としない | OPEN — 新配布集合で確認 |
| 4. 配布Runtime直接起動 | Build Toolchainを持ち込まず、Workbench配布入口を起動する | Runtime import Graph、HTTP起動、Shell／Asset応答、終了後Listener | Node RuntimeがReact／Viteへ依存せず、固定配布物を既存URLで配信して直接起動でき、終了後Listenerが残らない | OPEN — 新配布入口の直接起動で確認 |

Evidenceには各段階のCommit／Tree、固定Path、Asset Hash、Git追跡判定、Runtime外部module集合、HTTP応答、終了後状態およびOracle判定を保存する。Source本文、絶対PathおよびBundle本文全量は保存しない。前段Passから後段成立を推定せず、旧署名候補を新しい配布閉包の根拠へ流用しない。

初回起動期限後の実環境反例では、公式CLIの同期stop正常完了・statusの停止状態・既存Backend／Engine確認を区別し、同じRepair IDと各Effect前の保存へ相関する。CLIの停止契約を全Process不存在や全アクセス終了の証明へ拡大しない。未確定Effectは再発行せず、元Pathの再出現・観測不能・取消では後続Effectを発行しない。処置・結果搬送・操作終了・CLI子終了・排他解放の未確認は元の回復参照へ保持する。旧3Effect記録を現在Schemaへ読取り投影する互換処理は要求せず、旧Schemaを現在記録として補完しない。実Docker境界の実施結果は別に記録し、模擬・Filesystem試験から成立を推定しない。

`ERB-ST-022`の機械観測部分は、[Phase 5 Workbench実Browser Visual Gate](../../../99_Roadmap/Changes/CHG-000082/Evidence/260928-1028_phase5-workbench-actual-browser-visual.md)で15画面、3表示Profile、3 Zoomの27条件を不適合0・許容例外0で完了し、[純粋CSR移行](../../../99_Roadmap/Changes/CHG-000082/Evidence/260928-1745_phase5-workbench-pure-csr.md)で全画面DOMのBrowser React所有への移行後も同じ27条件を再観測した。人間UAT、実Provider E2EまたはShared Server配置の成立へは読み替えない。

活動表示の限定Browser試験は、専用Chromeで本番の活動Panelへ合成の取得断面を順に渡す。別Repositoryに同じQueue IDを与え、順序変更で元の選択を保ち、一時的な一覧欠測と他方だけが戻る場合のどちらでも自動切替せず、明示選択後だけ表示を切り替えることをDOMで確認する。専用ProcessとProfileを回収する。合成の取得断面を使うため、通信、全画面のVisual Gate、人間UATの成立には数えない。

同じ限定Browser試験では、単発試行とObjective配下の試行に中断観測を与え、回収未確認なら同じ試行IDで再実行せず管理担当者に確認を依頼する案内を表示する。中断の確定を取得した後は案内を外し、処置の追加送信がないことを確認する。通常の引渡し中・確定済みでは案内しないことと、案内から回復要求を発行しないことは応答表示の結合試験でも確認する。

活動表示のケースは、`40_Develop/workbench-ui` の `npm run test:shared-access-browser` に含まれる。このケースだけ再実行する場合は、`npm run build` の後で [共有アクセスのブラウザー試験](../../../40_Develop/workbench-ui/tests/system/shared-access-browser.contract.test.ts) を Node.js の `--test-name-pattern` で「Workbenchは実行目標の進捗を古い選択や別リポジトリから返さない」に絞る。共有アクセスの別ケースを `CRDD_WORKBENCH_BROWSER_CASE` で指定した場合、活動表示のケースは実行しない。通常回帰にはいずれも含めない。

Windowsでこの専用ブラウザー試験を実施する環境では、所有プロセスの親子関係と起動世代をCIMで観測できることが必要である。制限付き環境で所有プロセスの一覧を観測できない場合、終了要求を受理したことだけでは試験を成功にしない。CIMの観測だけを自己所有Nodeプロセスで切り分ける限定確認と、専用Chromeで終了後の資源まで観測する本試験は区別する。 `ERB-IT-020` の代役では、起点PIDが欠けた状態と終了値0を組み合わせ、確認不能、PID欠測の理由、親・子孫への停止要求なしを照合する。

公式CLI移行では内部改造024～029の成立を現行保証として要求しない。配布と局所起動は`ERB-IT-031`、通知分類は`ERB-UT-023`が扱う。現在の試行の取消と中断は上記のServer・分割保存の検証に接続する。公式設定だけを操作不存在の証明にせず、Docker境界の観測と実Providerの総合確認は区別する。

`ERB-UT-016`の状態確認は、両Providerの終了0／1とAI Adapterが認識する正規未ログイン出力を組み合わせて、`completed / unconfirmed / authenticationConfirmed:false`を返すことを確認する。Codexのstderr通知と既存の固定read-only警告、ClaudeのJSON否定と空stderrを同じ結果へ変換する。終了1の肯定出力・未知stderr、他の終了値、終了欠測、不正・曖昧・混在出力、起動失敗、Signalは確認不能として拒否する。取消・Process終了不明・回収不明は確認完了にせず、既存回復参照を保持する。loginの非0とTask実行許可にはこの受理条件を適用しない。生Provider出力・資格値・認証期限の推測を結果へ追加しない。

`ERB-UT-023`のClaude助言Turn metadata不正では、実Executorへ項目欠落、null・boolean・文字列・配列・Object、0・小数・安全整数超過を与える。固定理由とcleanupを維持し、`turnCountDiagnostic`の型名と数値表記は信頼された終端観測の一次失敗だけに残る。負数の拒否はAI Adapterの解析試験で確認する。2・3・17・最大安全整数は正常Envelope／Schemaとcleanupを満たせば受理し、診断へ残さない。Taskの両役割とboolean Probeでも正の安全整数を要求上限と比較せず受理し、CLI上限到達・非0終了・不正Schemaを成功へ畳まない。Codexの終端一件・失敗なしの検査、Timeout、取消と回収は維持する。`turnCountDiagnostic` はCoordinatorと実行モデルの試行・履歴には引き渡さない。上限比較で数値3を拒否した過去の検証は当時の結果であり、現行の受付・保存の保証に数えない。生出力・任意文字列・余分な項目・不正な相関は下位の検証で拒否する。外部AIの再送や実境界の成功はこの非AI試験から主張しない。

## Semantic Coverage Pilot

この表はQuality Local Itemが検証する設計上の意味だけを正方向で宣言する。逆方向の一覧は生成し、本文の類似表現から推測しない。

| Local ID | Semantic Key |
|---|---|
| `ERB-IT-004` | `coordinator.candidate-review-boundary` |
| `ERB-ST-005` | `coordinator.external-boundary-diagnostics` |
| `ERB-IT-006` | `coordinator.provider-selection-boundary` |

## 5. 段階的結合と評価

`ERB-ST-015` は、外部境界の試験を実際に進めた順序と、先行の条件が成立しなければ後段を始めないことの検証義務である。Checkerが返す計画や試験未起動の観測はその合格根拠にしない。実施者による段階別の開始・結果・未開始の記録で確認し、現行の確認は未完了とする。

固定Fakeによる状態遷移、実CLI／Processとの直接境界、関連1〜2 block、必要な公開入口STの順で確認する。低い層のPassを実AI Provider、実Network、課金、公開Capabilityの成立に流用しない。

旧General Task検証の取消・終了義務はWorkspace方式へ移す。既存`EST-ST-003`と`PRL-ST-001/003`における取消ACKとcompletionの分離、遅延・重複Signal、join不明、Source前後照合、元回復参照は維持する。上位Toolの作成済みUUIDは、開始throw・結果欠測・Workspace結果欠測でも未作成扱いにしない。Task終端・cleanup・未解決回復なし・元対象一致を確認できない場合、Worktreeを保持して回収未完了を返す。Task一次失敗とWorktree終了失敗は別に観測する。

`ERB-IT-003/004`は現在OwnerのNode観測・共通wx排他・取消と終了の確認へ接続する。旧Native種別・共通Worker・親監視・CLI Protocolの復活は要求しない。一般の残存Lockは全関係Process停止下で明示回復し、長期Leaseの用途固定回復はCoordinatorに残す。旧専用試験の退役を成功件数へ加算せず、実Docker・実AI E2Eは局所確認と分ける。

PT／LTは人間が明示した上限と停止／cleanup条件をrunnerが強制できる場合だけ実行する。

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
| [SCR-000005／PRT-000005](../../../04_UI/Details/Areas/operation/SCR-000005/screen.md) | UI-000005 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000010／PRT-000010](../../../04_UI/Details/Areas/configuration-trust/SCR-000010/screen.md) | UI-000010 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [BHV-000009](../../../05_SPEC/Details/BHV-000009/behavior.md) | SPEC-000009 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000015](../../../05_SPEC/Details/BHV-000015/behavior.md) | SPEC-000015 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000005.spec-000009`、`PRT-000010.spec-000015`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

## Docker回復・現在状態縮小の検証補強

### 切替前の検証義務と現在設計の区別

旧修復本体・二Store・hardlink出版の4 Suiteは現行Sourceと試験登録から撤去した。`ERB-IT-012`は歴史的な非適用IDとして保持し、削除した旧Suiteを現在の自動検証根拠にしない。`ERB-ST-011`の旧Session handoff比較Suite・workerと記録3 Sourceも撤去済みであり、現在の自動回帰根拠にはしない。現在の一般回復保証は資源回収・Host遷移・Owner再入場・現在Writer／ACKのSuiteへ対応させる。正式ID・意味・当時のEvidence・設計項目総数は変更しない。現在の修復技術値はDocker Isolation、保存／履歴／終了／保持は現在Writer・Callerの試験へ対応させ、未確認の実境界や項目全体Passを補完しない。

Coordinator詳細の[旧方式の処置表](../../../06_Architecture/Details/coordinator/01_Architecture.md#正常復帰後の検証付き再起動)に従い、旧Release間の引継ぎ専用`ERB-ST-011`／`ERB-IT-012`は移行元の検証履歴として扱う。上の基準項目表はSource切替前の対応を識別するため保持しているが、新Runtimeで同じhandoff chainを再実装・再検証する義務ではない。段階5の撤去前に、以下の現在方式へ実接続と全利用側を対応させ、現行集合・統合表・生成物を一括確定する。旧項目を別の意味へ再利用しない。

| 維持する保証 | 現在方式のLocal Item | 固定候補で確認する反証 |
|---|---|---|
| 同じ操作・回復Identityでの保存と再入場、一次失敗と清掃の分離 | `ERB-IT-003`、`ERB-IT-004` | 別Attempt、元版喪失、観測不能、結果未受理、後続失敗による一次失敗の上書き |
| 必要な人間介入に限定したDocker再起動 | `ERB-IT-014` | 終了済みClaude参照と未解決Codex参照の混在、別の稼働Owner、対象追加・置換、排他不能、要求結果不明、起動未確認 |
| 明示的に選択したHost障害修復の安全条件 | `ERB-ST-009`、`ERB-IT-014` | Task回復からの暗黙修復、個別socket削除、観測不能、未確定Effect再発行。旧Releaseへの引継ぎ成功は現在方式のOracleにしない。 |
| 公開入口から回収・限定終了・新しい試行へ到達 | `PRL-ST-004`（総合）、`PRL-IT-012`／`PRL-IT-013`（Server・保存）、`ERB-IT-003`／`ERB-IT-004`（技術回収） | 旧Workspace再利用、Provider開始後や送信不明への限定終了の誤適用、遅延Create、Server喪失、終了後残存、再送・採用・Commit／Pushの暗黙発行を反証する。代役の観測を実環境の成立にしない |

実行形態、結果とEvidenceは各項目の契約を維持する。履歴の退避だけ、旧Reader削除だけ、新規正常実行だけを移行完了またはRecovery成功としない。現在Sourceに旧方式が残るため、上の二項目を現行集計から除外する処置はSource・全Consumer・実証の対応が固定された後に行う。これは旧互換を新Runtimeへ残す指示ではない。

本節は[Coordinatorの技術記録](../../../06_Architecture/Details/coordinator/01_Architecture.md#現在の技術記録)と[分割保存](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md#分割保存)から既存の検証項目へ導出する。旧単一保存の構造や読取り有無を現行の検証義務にしない。

保存再入場の純粋な分類は、[QA-000003](../QA-000003/quality_definition.md)の`PRL-UT-006`で、元版／次版のexact bytes Hash、Repository結合、初回Root条件、明示不存在／観測不能、previous相関、非安全整数・overflowを確認する。返却は非Authorityの処置候補であり、全Snapshot検証、File保存・回収、Root観測、Docker回復の成立は以下の結合・総合義務で別に確認する。

| Local Item | 入力・反証scenario | 観測・Oracle | 終了後条件 |
|---|---|---|---|
| `ERB-IT-003` | 正常終了、取消中清掃、一次失敗後の清掃失敗、技術回収後の試行終端保存不明。 | 一次失敗を保持し、資源の回収と試行の終端確定を別に扱う。 | 清掃や保存が不明なら同じ回復参照を保持する。 |
| `ERB-IT-003` | 元版に結び付く途中版、確定済みの同じ更新、同版別内容、別Owner、置換後の読戻し失敗、初回の元版欠落。 | 許可された同じ更新だけ再入場し、既成立の更新は書き直さない。不一致・観測不能では上書きしない。 | 途中版を確定するか、同じ参照で停止する。履歴から処置権限を復元しない。 |
| `ERB-IT-003` | 要求前保存拒否、Effect後保存失敗、保存成功／排他解放失敗、外部応答待機中の別Writer、回収観測後のrevision競合、fresh Processでの同一pending再入場。 | 要求前はEffect 0。既発行Effectを未発行へ巻き戻さない。保存排他中にHost／Home排他・通知・上位保存・外部応答を待たない。現在Rootと元版を再照合し、旧Process Capabilityを復元しない。 | 短期排他の解放を独立観測。未確定なら同じ回復参照保持、無条件再送0、別操作の記録更新0。 |
| `ERB-IT-004` | 回復参照先不存在、別Attempt、Identity差、重複参照、複製Repository、移動Root。 | Snapshotを操作Authorityとして受理せず、現在のRoot／Owner／資源へ再結合できなければ拒否する。 | 外部Effect 0、別対象削除0、既知参照保持。 |
| `ERB-IT-014` | 清掃済み旧参照＋未解決参照、対象追加・欠落・置換、現在稼働Owner、排他取得不能。 | 終了済み参照と現在の稼働を別に扱う。現在対象の閉集合・非稼働・全排他を確認する前に再起動しない。 | 競合時は再起動Effect 0。未選択Recovery変更0。 |
| `ERB-IT-003`／`ERB-IT-014` | 認証Probe create unknown、遅延create、旧Ownerの遅延start、現在不存在、観測不能、共有書込みMount。 | 限定終了の全条件を個別に確認する。未知を不存在にせず、Provider開始後や送信不明へ一般化しない。 | 成立時も過去unknown維持・旧領域再利用0。未成立なら同じ参照で停止。 |
| `ERB-UAT-007` | 自動回収成功と、再認証／Docker再起動が必要な停止。 | 普段意識しない内部File承認を要求せず、必要な具体操作と影響だけを説明する。 | 人間判断前の新Provider Effect 0。安全な拒否を全体完成へ表示しない。 |

機械確認は現行記録の構造、参照・保存版・本文の相関と固定された用途を扱う。限定終了、遅延要求、元Ownerの停止は独立確認と実境界の観測で扱う。代役の返値だけでは、実資源の不存在や遅延要求の無害化を証明しない。

技術記録の保持と実行知の活動履歴の整理は別の検証対象とする。活動履歴の整理を、未解決の技術記録や保存途中の記録の削除条件にしない。実境界の結果は実行した対象・条件ごとに記録し、この表だけで検証項目を合格にしない。

### 利用形態別の受領条件と資源回収

失敗・取消と回収不明は、分割修復の確定記録で成功と区別する。再入場しても同じ回復ID・一次失敗を保持し、既に発行した技術処置を重ねない。旧修復専用の履歴を発行したり、その存在から工程の成功を判断したりしない。

修復の保持判断は既存`ERB-UT-036`／`ERB-IT-014`で確認する。exact対象・保持待ち・recoveredと技術共同終端の肯定に対し、別ID、保持待ち以外、blocked／cancelled、一次失敗、cleanup／Host不明、未終端slotを拒否する。保持候補の変更はphase／dispositionだけとし、元版・他操作・参照・配送を全文比較する。Repair phaseの許可辺を全組合せで確認し、保持待ちから配送待ちへの飛越しを拒否する。値候補の成功を物理保存・人間引渡し・履歴保存・操作除去の成立へ流用しない。明示入口接続では処置前取消・Owner失効時の保存0、保存後取消で巻戻し0、Native／Docker再操作0を追加確認する。

phaseとdispositionの反証を分離し、codec合法な「phaseだけsettling・判断はpending」の次版を拒否する。判断条件だけを省略するメモリ変異を同じ拒否Oracleで検出し、通常checkpointからrepairing／settlingへ保持済みを混入させる候補も拒否する。保持保存のrename前切断後は、当該呼出しのexact出版完了と通常Readerの共同終端確認によって保持確認を返し、追加Writer・技術取得0、currentは旧pending全文、短命File不存在を実Windowsで確認する。no_pending既保持、出版拒否・確認不明・解放不明、Reader不明・別ID・Owner失効から保持確認を返さない。

再起動結果の一次失敗／片付け失敗分離は既存`ERB-IT-014`で確認する。一次正常・保存拒否・境界拒否・取消・未知例外と、片付け正常・false・throwの直積を観測する。一次成功＋片付け失敗では一次理由null、両失敗では元一次理由不変と片付け理由を別保持し、最終status・reason・再起動完成の既存安全判定を維持する。片付け成功後のsettled保存／境界再確認失敗、外側helper／Lock解放不明・throw、取得時cleanup不明、Context再使用と開始前拒否を含める。未実施cleanupへ失敗を捏造せず、生例外非公開、失敗後の新Effect 0、回収回数と待機完了を確認する。この局所反証は実Docker再起動・旧保存方式・Package全体の成立を証明しない。

修復の結果保存だけが未完了の場合も、既存`ERB-IT-014`で確認する。同exact ID・現在Root／Revision・通常Readerの解放確認を前提とし、`phase=repairing`、outcomeなし、一次失敗が`stage=repair／reason=runtime_repair_effect_unknown`、checkpointのcleanupがconfirmedまたはunknownの場合だけ、技術処置なしにblocked結果を確定する。DI入口・Native取得・Docker Effectが0、変更がphaseとoutcomeだけであることを確認する。cleanup unknownを回収成功へ変えない。対象外理由・欠測・別ID・終了済み・pending・Owner失効では保存0、保存拒否・確認不明・解放不明・例外では成功0と元版保持を確認する。一次失敗なしはこの終了経路へ入らず、既存の技術再観測へ進む対照を持つ。これはpending再確定や実資源回収の成立根拠ではない。

取消済みsignalでも、保存Ownerが有効な上記の記録限定確定は許可する。cleanup二状態の取消済み肯定、Owner失効併発と対象外でのWriter／DI入口0、および共通入口へ取消拒否を戻す変異を同じ結果確認Oracleで拒否する。通常の技術Sessionへ進む前には取消を拒否し、新しい技術処置を発行しない。

修復Ownerから既存履歴付きReaderへの接続をERB-IT-014で確認する。status・本文・排他解放の不成立、例外、直後Owner失効では技術要求や保存へ進まない。未確認を成功へ変えず、元の本文・回復参照・先行の技術結果を保持する。最終current読戻しを一回拒否した実Writerから、fresh再入場だけで既存の履歴/本文を再確認し、技術再取得0・余分な再保存0を検証する。旧marker unlink専用の結果fieldや故障設定は残さない。

未出版修復の保存確定は`ERB-UT-036`／`ERB-IT-014`へ接続する。純粋分類は初回単一空Repair、既存currentへの初期Identity追加、通常checkpoint、新Session候補、既出版同値を区別し、canonical全文を元モデルから再導出する。初回のcheckpoint／結果／参照混入、別ID・Identity・元版Hash差、飛び版、非対象変更、非canonical、同版異内容は拒否する。物理保存は正規marker、固定File集合、Root／Revision／現在Owner、領域と各Fileの実体・全文を読取り排他とWriter排他の両方で確認し、読取りからWriterまでの同bytes別実体も拒否する。通常初期化の新品条件を維持し、初回専用出版だけ物理historyなし・pendingとmarkerの二Fileへ限定する。実WriterのIdentity／checkpoint／outcome保存切断、既出版同値、旧Writerの後着要求、各段の保存／解放不明、取消、出版後のH／Scope不一致を反証する。出版後は通常Readerを通し、旧cleanup pending／unknownや未確定処置からNative実行許可を作らない。未実施の観点は実施済みと表示しない。

再起動要求の縮小では、既存`ERB-IT-003`／`ERB-IT-014`へ次を接続する。単一現在記録の形状・Hash再計算・元版相関と、実Host停止・起動・回収を分けて評価し、モデルだけから実処置成功を主張しない。

| 反証 | 必要な観測と判定 |
|---|---|
| 初回保存失敗、発行前unknown保存失敗、保存後のOwner喪失 | Host要求0、または同じ要求を再発行せずexact不明結果を保持。未発行へ戻さない。更新Writerの排他解放と、操作終端まで保持するHost-wide排他を分けて観測する。 |
| 受付後保存失敗、遅延通知、取消、完了後回収不明 | 元要求の受付／完了、現在許可、回収と結果を個別に確認。取消後に新しい停止・起動Effectを発行しない。 |
| 別要求ID・Scope・Repository・外側操作、同時要求 | Hashを再計算し、元結合を保持。既存Host排他・fresh Scopeなしでは要求0、未選択操作変更0。 |
| terminal後の要求置換、二度目の要求、結果書換え | 一操作一要求と結果不変を確認。旧phaseや署名から現在許可を復元しない。 |
| request／cleanup／resultの不正組合せ、blocked後の回収進行 | 正本の許容表から全組合せを列挙して拒否を確認。blocked後のpending→confirmed／unknownだけを結果不変で許可し、両confirmedだけでcompletedへ変換しない。 |
| Writer更新排他の解放直後の競合、Host-wide排他喪失、別Task／別Repository | Host排他は同じexact Identityで全Effectとcleanup終端まで保持。喪失・差・観測不能なら固定下位の後続Effect 0とする。 |
| fresh再入場時のEngine readyと過去unknown | 要求再発行0、過去成功への変換0。現在の実資源不存在に基づくTask終了は別の既存条件で評価する。 |

`completed`は同じ要求の確認と回収確認が両方成立した場合だけとする。元Taskの一次失敗・結果は別に保持する。公開入口と実環境の確認は既存STへ接続し、上位に生Session・OS別phase・任意技術callbackが残る候補を完成としない。現在は移管先の検証義務であり、新Schema・本番入口・実環境が成立済みとは扱わない。

2026-10-08の採用判断に基づき、`ERB-IT-003`の結果受理前の除去拒否は、固定本番利用形態に必要な受領条件へ適用する。全利用側に耐久Storeを要求しない。過去の実行結果とLocal Item件数は変更せず、次を現在の検証義務として扱う。

| 刺激・状態 | 必要な観測とOracle |
|---|---|
| CLI／Workbenchの通常返却と未閲覧 | 同じ結果を既存返却境界へ引き渡し、UI閲覧や任意保存を待たず資源回収を完了する。候補保全は別に確認する。 |
| Orchestratorの耐久ACK欠落 | cleanup確認は保持するが配送完了にせず、同じ結果のpendingを保持する。Provider再実行・資源復元0。 |
| Orchestratorのtransient降格、Consumer登録欠落 | 本番の固定利用形態と一致せず拒否する。空集合だけを単体利用の根拠にしない。 |
| 別Consumer／操作／結果ACK、任意Hash | 受理を反映せず元相関を保持する。保存Owner内部の確認を任意入力で代替しない。 |
| 一時返却失敗、返却後のProcess喪失 | 返却成功や回答再取得を推定せず、Provider再実行0。真正cleanupとCandidate／一次失敗の保全を維持する。 |
| 中断後回復でCLI／Workbenchの一時回答が消失 | genuine技術Ownerの資源・Host・Lease終端と必要成果物・履歴保全を確認後、対象pending配送0の既存transient条件で操作を閉じる。元回答の再表示・代理受領・新endpointを要求しない。 |
| transient終了整理後の診断render／write失敗 | CLI I/O失敗は区別するが、除去済み操作・回復義務を復元せず、Provider再実行0。診断喪失を耐久配送へ昇格しない。 |
| 終了整理保存不明と診断出力成功 | 出力成功で保存結果を補完しない。元状態・既知の片付け事実と同じ回復参照を保持する。 |
| transient終了の同Owner再試行・偽Owner・Root／Host再出現 | 終了Writer0または同じ試行の停止。借用callbackは保存試行後に失効し、別consumer・durable ACKへ転用しない。 |
| 終了Readerの排他解放不明と正常読取り後のOwner失効 | Readerの解放不明だけを上位cleanupUnknownへ保持する。Reader正常後のOwner／候補不一致は固定拒否とし、成功理由を流用しない。いずれも終了Writer0。 |
| 通常CLIの現在回復接続 | binding不成立・Root不正はDriver0。技術結果の一項目欠落、固定consumerと配送方式の不一致は終了処置0。正常transientは表示前整理、durableはACK待ちで保持する。 |
| Desktop修復の技術観測移管 | Directoryは安定した親実体・64件以内のentry・既知拒否だけをロック根拠とし、nullを不存在へ畳まない。Engine待機は180秒／1秒・unknown即停止・取消後観測0を維持する。DI直接試験とRootの固定FS接続を照合し、上位のcleanup不明stickyと記録順序を保持する。sleep timer自体の取消完了は保証しない。 |
| Desktop修復のHost操作移管 | `ERB-IT-001`／`ERB-IT-014`で公式停止の既存session一回・結果分類、固定backend停止の全引数／環境／上限／pid分類、三用途の固定退避先、Proxy／Accessor拒否、元実体・退避先・親の直前／直後観測を確認する。初回とContinuationで退避先既存時の意味を分ける。上位の保存失敗・取消・境界不一致で下位処置0、結果不明後の後続0と二退避の順序を維持する。模擬境界の成功を実停止・実rename・全Machine完成にしない。 |
| 上位確定の所在設定 | DI初期化の設定とCoordinatorのProvider Home所在をNode処理へ接続する。実行状態はリポジトリ内の実行モデルと短期保存排他の契約で扱い、このAppData設定の対象ではない。未指定・非絶対Path・Link・実体差・観測不能は現在契約で拒否し、Known Folder応答・SID／DACL証明を要求しない。基点変更は未完了記録と旧Process並走を避ける運用条件とする |
| Orchestratorの現在回復接続 | 同じ必須signalでDocker回復をawaitし、exact IDと固定awaiting_deliveryの共同条件を要求する。旧recovered＋IDなしやtransient結果をDockerへ流用しない。待機中の取消・Queue／状態世代／対象義務差でsettled保存・ACK0。同じ回復参照を保持する。 |
| 現行の公開回復照会と回復処置 | 保存済みの回復IDと元リポジトリを照合する。偽造Rootと空IDを読取り・処置の前に拒否する。公開照会では、別リポジトリへ複製した記録を採用せず、未記録と観測不能を区別し、元の本文とロックを変えない。 |
| CLI listener解放不明・表示失敗 | 一次理由と技術事実を保持し、CLI清掃結果を別に返す。終了整理済み操作の復元・再実行0。公開診断へ内部キー・Root・候補・本文・未知fieldを出さない。 |
| transient終了のexact pending／foreign pending／置換後読取り不明 | exact候補だけfresh技術Ownerで出版し、元本文やforeign pendingは拒否・保全する。対象除去後はfresh current/履歴を照合し、元呼出し成功を推定しない。 |
| Candidate公開不明、資源終端不明 | transientを理由に保全や回復義務を解除しない。現在不明を同じ相関で保持する。 |
| 耐久配送待ちで履歴期限到達 | 通常履歴保持とpending配送を分け、未受領結果を期限だけで消さない。既確認の資源を復元しない。 |

助言の初回回復参照は`ERB-UT-023`・`RCM-IT-005`・`PRL-IT-013`で搬送を確認する。Controllerの検証済み引渡しから、同期例外・取消・完了失敗・回収不明・finalize失敗を通じて元Docker参照が失われないこと、不正引渡し後の再捕捉と二重引渡しによる上書きを拒否することを反証する。Host清掃だけをDocker回収完了にしない。実Task SessionとWriterではHost／Docker参照が初回終端へ保存され、同参照は維持できる一方、後付けの別参照・操作差替えは既存guardで拒否されることを確認する。合成代役と実保存の成立を、実AI、実Container作成・回収または保持中の過去試験の終了証明へ一般化しない。

通常CLI接続のSource候補は、追加flagのない入口から現在Rootの技術回収・固定consumer・用途別終了へ接続した。binding不成立・開始前取消・Root拒否、技術共同条件の欠測、policy／配送差、終了保存の欠測、unbind不明、完了後取消、render／write例外、内部field非出力を局所試験する。旧flagは従来入口へ残し、新経路失敗から自動転送しない。固定診断はown data descriptorだけで分岐し、継承getterも実行せず、blocked／完了／耐久受領待ちの相関を検査する。

通常CLI・中断後transient終了の限定範囲は、修正版の局所／CLI33件と実Host24件が成功し、契約／品質の独立再確認は残指摘0。上位Orchestratorの現在回復・非同期待機接続は次の候補として区別する。待機中の取消・拒否・状態改訂・Queue取消と、settled直後取消によるACK0／settled保持、acknowledged直後取消によるfinalize0／耐久ACK保持の実保存反証を追加した。各ACK前ガードの無効化は本番blockの抽出実行と配置照合による限定負対照であり、Production全文の変異試験ではない。

Orchestratorの現在回復接続の修正版関連4File回帰は47/47・失敗／取消／skip0・exit0、自己生成Root残存0。契約／品質の限定最終再確認は全重大度残指摘0。処理・assertion・ID不変のHeader是正後も同じ実測を適用する。

OPEN: 旧入口／署名依存撤去、限定unknown終了Class、実Dockerと全体E2Eは未完了。全試験型の旧契約18件も残る。通常live返却の既存契約は維持し、Local Item全体をPassへ変更しない。

ERB-IT-010／ERB-ST-013は5CのOrchestrator／Coordinator大改修に依存するOPENとして保持する。旧共有ランタイム間の引継ぎのpure prototypeと専用値試験は撤去し、sourceActive:false／destinationEffectIssued:trueを実Owner終了、Effect発行、重複消費防止の観測へ流用しない。QA ID・検証義務・正式Not Run・v0.22対象は変えない。[固定Git履歴と処置](../../../99_Roadmap/Changes/CHG-000082/second-stage-plan.md#旧cros試作品の撤去--2026-10-13)を参照する。

読取り助言の試験器では、Hash対象fieldの欠落・異型と正常null、標準Network ID差、利用者資源の追加・消失、前後のpaused／restartingを反証する。Root検証先行、試験器自身の前後照合でのGit子Process未使用、親GIT_DIRでRevision観測先が変わらないこと、対象文書・Revisionのみの不変主張と全Repository不変非主張を確認する。既存Workbenchの安全なGit読取りは変更しない。合成Ownerと実loopback HTTPによる局所成功を実Provider再試験へ流用しない。

## 過去Effectが未確定の通常継続

同じTask Ownerの編集→レビュー→限定是正→再レビューについて、実AI要求後と同じunknown三値を持つFixtureで接続を確認する。未開始・未送信のFixtureだけで正常継続成立としない。

- 正例はCodex→Claude→Codex→Claudeの段階順序と両Home再利用、真正レビュー・一回限りの是正許可、現在の選定・送信許可（当該依頼の認可）・Workspace整合、旧技術実行の終端が共同成立する場合。旧Identityと三値は不変とする。
- 終了不明、取消不明、別Owner／Task／Host、偽許可・再利用、Workspace差、未解決資源・排他・回復義務は次stage Effect 0で拒否する。
- Owner喪失後は旧記録から未発行stageを再開しない。純粋な保存候補の成立をAuthority・実境界成立としない。
- 保存失敗・競合・排他解放不明でもunknownを既知化せず、元回復参照と一次失敗を維持する。保持中試験物を新Sourceで遡及補完しない。

この節は変更後の検証義務であり、実装・回帰・実AIの通過結果ではない。

## 回復開始と実行診断の区別

回復開始の停止は固定理由と元の回復参照を結果で確認する。回復参照は取得前の欠測、元の参照、別Homeを区別する。実行中の段階通知・境界終了通知の取得試験では、不正・分割・連結フレーム、重複、別操作・別Taskを拒否し、生出力を保存しない。stderrの元の動作を維持し、終了後に復元できない場合は同Processで取得器を再設置しない。これらは実AI・実Dockerの成立とは区別する。

## 候補検査拒否の限定診断

各試行の受動段階診断は同じERB-IT-021へ接続する。現行の実行・レビューの2段と是正2周を含む6段で、変更件数・照合・レビュー判定・分類件数が同じ試行の実保存と相関し、本文・パス・ファイル内容のハッシュを含まないことを確認する。通知例外・拒否でも元の結果・回収・次実行の許可を変えない。取得器の別試行、余分な項目、重複、件数超過、完了時の欠測・逆順、復元不能を反証し、妥当な通知だけを実行・回収成立の証拠にしない。

認証確認等の境界終了診断も同じ取得器で確認する。要求開始・応答待機・Receipt保存の停止点、清掃不明、一次失敗nullと通知欠測、別Task／試行／回復参照、余分field・生本文・重複・合計上限超過・復元不能を区別する。現在Identityとの完全照合と履歴参照だけの帰属を区別し、既存CLIの厳密な通知検査と利用側を追従させる。安全判定・Timeout・保存Schema・実行数が不変であることを対象回帰で確認し、この非AI診断検証を実AI編集成立へ換算しない。

Codexの内部error Itemは総件数とCode Mode文字列一致件数だけを取得し、Tool未使用・コマンド失敗と区別する。Code Mode件数が総件数を超える値、片方欠測、不正値を拒否する。旧transportの両field欠測は旧値のまま読み、零補完しない。これは診断分類の検証であり、内部エラーの原因確定、モデルの編集Tool接続、実AI編集E2E成功を証明しない。

既存のPRL-IT-012、ERB-IT-021の範囲で、非AIのTask制御と検証Toolの搬送を確認する。

- Executor試行0／1で候補取得欠測・Capability欠測・申告Path不一致を区別し、既存の拒否理由とcleanup、次Providerの非発行を維持する。
- 正常完了・認識済みSecret等の別理由では通知しない。通知の同期throw・Promise拒否・欠測でも元結果を変えない。
- 既存コマンド観測の固定Key・安全な整数・非公開flagを共用検査し、生Path・Command・本文・余分fieldを拒否する。
- 同じstderr取得器で回復開始と候補拒否を扱い、一方の欠測で他方の結果を失わない。現在操作の完全相関、履歴とTaskだけの相関、別相関、重複、上限、復元不能を区別する。
- 履歴の読取りは既存Owner保持下のbounded File読取りと既存履歴Decoderへ接続し、履歴からProvider・役割・試行を推定しない。

この検証義務を実AI再送や保持物変更の許可とせず、非AI結果だけで元実AI停止の原因確定・E2E成功を主張しない。

## 複数Stageの終了確定とHTTP待機

- 同じHostの全Stageの準備後にHostを一回清掃し、各Stageを完成保存・即時退役する本番順序で確定すること。後続Stageの保存・退役失敗で成功済み参照を未解決集合へ戻さず、確定後の再送によるstate／history再保存がなく、非対象操作・元履歴が不変であること。
- 元入力差替え・別Stage結果・複製Capability・退役Capabilityを拒否すること。blocked結果の再入場を維持し、durable配送待ちのOwnerを保持すること。
- 三Stageの実Writer処理と単純loopback状態照会を重ね、Server受信→同期処理→応答終了の順序と、子Clientの十五秒以内完了・実終了を確認すること。各受領／確定の有限時計だけを診断し、本文・Path・資格値は記録しない。
- Workbenchの本番HTTP回帰を別に確認し、単純応答試験を全画面Route又は実AI編集の成功へ流用しない。十五秒期限やWriterの不一致拒否を緩和しない。
- 成功receipt後の制御返却でscheduled callbackが次receiptより先に処理されること。取消時も新Provider・再送を発行せず全終端を待つこと。実HTTPではServer受信→初回receipt→応答finish→後続receiptの順を確認し、単一receiptの最大遅延まで保証したとは扱わない。

ExecutorのDomain非依存化では、既存ERB-IT-002／004とPRL-IT-012の範囲で次を確認する。これは実AI・Docker操作の許可ではない。

- Domain解決を拒否した新品ProcessでExecutor公開Rootをロードでき、局所捕捉・内部理由表を公開しない。
- Executorは技術五項目の欠測・余剰・不正用途・Model／Effort／識別種別差と完全選定の混入、技術Planの不一致を拒否する。Coordinatorは元計画の完全選定・役割・試行とPacket相関を準備時に直接照合し、開始時には同じ元記録と技術入力・管理Ownerの結合を再確認する。
- Proxy・accessor・特殊prototype・symbol key・疎配列を実行せず拒否し、入力・許可参照を独立した不変値へ固定する。
- 完了理由の発行集合とDomain保存受理集合を双方向に照合し、未知・欠測を受理しない。旧診断の完全形と新診断の部分欠測を混同しない。
- 上位の完全選定は同じ有効Operation、Taskの役割・試行番号・Packetと直接照合し、差替え・別Owner・終了後を拒否する。保存Identityの完全選定を技術五項目へ置換しない。Taskへの役割の相関は上位準備で検査し、Executorの技術選定へroleを含めた場合は余剰として拒否する。
- Task準備では、操作ID・本文Hash・試行番号の差替えを拒否し、指示をstdinだけで搬送する。Executorには管理Packetや上位試行・利用側相関を渡さず、技術五項目・対象・排他的な実行内容を明示投影する。未知metadataのaccessor非評価、別Plan／別Owner callbackのEffect前拒否を反証する。同期prepare自体は物理資源を取得しない。開始受付でRecovery未引渡しと引渡し後を区別し、後者は元Recovery Ownerとexact参照を保持する。既存StandaloneはCoordinator非存在で同じ技術入力を構築できることを確認する。

### ExecutorのDI結果直接接続の追加反証

- ERB-UT-023では旧Session変換を使わず、本番Attempt開始と有限DIの元Completionを接続する。五資源・九操作・一次失敗段階・Receipt未到達時の作成実ID・同じ回復IDを確認する。
- Executorの通知試験は、旧Session結果を変換せず、現行の隔離通知・資源状態・終了結果を返す有限代役に接続する。開始通知を待っている間の回収、取消時の未発行通知、必須通知が失敗した時点までのEffect件数、元の資源ID・回復参照とHome解放を確認する。隔離側の実Process・実Dockerはこの単体試験の対象外である。
- Process終了不明、回収不明、config終了不明、部分Snapshot、回収観測欠測ではHomeを解放しない。純粋準備拒否は要求0、実行要求時の例外は要求1・再試行0・Snapshot不明・元回復ID保持として区別する。
- Authenticationも用途別のlifecycle処理の結果構築・終端・受動通知へ接続し、任意通知のthrow／rejectで技術結果を変更しない。Probeの空CleanupとAttemptの技術再回収を置かない。
- レビュー結果の搬送と新品Nodeの単独検証も、現行の隔離通知・資源状態・終了結果を使う。有限代役の初期・発行不明・明示未発行・Receiptを区別する。作成中の取消で元IDが返れば次の要求を発行せず、清掃入力と終了結果へ同じIDを渡す。応答待ちと終了確認がともに失敗した場合は終了未確認を維持する。試験結果を実Docker・実AI・本番の保存成立に換算しない。

### Executor通知専用化・構造整理の追加反証

ERB-IT-002／ERB-IT-004の既存義務に対し、次の観測を追加する。実AI・実Dockerの成立とは区別する。

- 通常実行の構成入口はcreateExecutorだけとする（資源・環境を含むRoot関数は5つ）。FactoryはExecutorRequestを受け、完全Planを内部に保持する。返却するExecutorにprepareはなく、startへPlanを渡さない。記録投影は資源名・Image・Modeだけとし、Command・本文・Authorityを返さない。Standaloneロード、旧準備Fileの不存在、Coordinator製品Sourceから私有Executor Sourceへのimport零を検査する。
- 上位の既存記録へのControl aliasは保存・開始成功後だけ結合し、別Owner・コピーControl・別Executor・二重結合を拒否する。回復検索・abandonへControlを渡しても権限へ昇格しない。completion成功／拒否後はalias不存在と取消拒否を確認し、解放未確認の元回復参照は維持する。
- 診断通知は発生箇所で直接呼び、包装関数を残さない。同期throw／非同期rejectでも、同じ結果object・回復参照・回収結果を維持する。cancel／abandonを隣接させ、createExecutor／prepareAttemptの隣接と非公開境界をSource試験で確認する。
- 上位の回復開始失敗は開始結果として検査する。実行中と境界終了の通知については、検証ツールが未知値・余分field・別相関を拒否する。
- 上位で記録確定後にHomeを取得する。競合・未開始記録保存の失敗でも同じ回復参照を保持し、未開始を清掃完了へ変換しない。
- モデル入力はexact五項目の不変コピーを経てAI Adapterの既存Resolverへ四項目だけを渡し、identifierKindを含む一致とCatalog Identity非搬送を確認する。独自のModel／Effort列挙を持たない。
- 基本形の一正本をHome取得前と完全構成照合前に使う。三用途・編集／レビューの正規構成、操作・完全選定・Offering・Mount・資源Identity・Home実体情報・九Command順序の負例を確認する。本文128KiB超も受理し、Path禁止文字、Advice本文Hash差、Command argv差は独立の負例とする。不正基本形で下位開始0、構成診断の固定fieldと秘密非搬送、任意通知失敗の非波及を維持する。選定／Mount Grantを条件にしない。
- 助言参照はAI Adapterの同じ入力ParserをExecutor準備と内容検査で利用する。256・257・1024・1025件と513byte超参照の受理、周辺空白・重複・sparse・symbol・accessor・Proxy拒否、元値変更後の不変性を確認する。不正入力の乱数・Home・隔離Runtime構築は零。Setup理由Mapは継承名を拒否し、未知用途を固定fallbackへ閉じる。
- 必須の通知はvoid／Promise<void>を待ち、throw／reject時は次の新規Effectを出さず技術回収する。任意onCompleted／onDiagnosticの例外を結果へ伝播しない。
- 開始済みProcessの同期技術signalと公開非同期通知を区別する。公開通知pending中も技術回収は一回進むが、Parserは零回、completionは未確定。resolve後だけParser一回、遅いreject・取消ならParser零回・同じID・技術回収事実を保持する。不正Provider結果を即時通知成功と遅延成功の両経路へ流し、理由・一次故障・結果本文・Hash・byte数・清掃を含む同一結果とParser各一回を確認する。
- 上位終端保存throw／非同期rejectではTask成功を返さず、技術的に解放済みのHomeを未解放へ戻さない。七つの必須通知を欠落させたSource変異も拒否する。

## Docker通知と借用観測の責務整理（2026-10-31）

既存ERB-IT-002／004／014の下位シナリオとして、通知未登録、同期void、非同期通知完了、誤Boolean返却、例外、通知待ち中取消、Receipt通知失敗でも元IDで回収することを確認する。認証不成立・内容不正では後続要求0、通知例外でも技術回収継続、一次故障とcleanup不明・exact回復参照の維持をOracleとする。修復のOwner失効は上位ハンドラーの保存前検査、発行直前の借用元生存は下位の既存確認として双方の負例を保持する。再起動発行予定通知の失敗は要求0、受付後通知の失敗は同じ子の終了待機を確認する。通知の完了を耐久保存やTask成功の証明にしない。実AI・実Docker・過去保持物を用いず、実境界の再成立は今回の主張対象外とする。

## Coordinator通知契約の限定回帰（2026-11-01）

既存PRL-IT-005／CPR-IT-001／ERB-IT-002の下位シナリオとして、開始・Operation生成通知の正常void、保存失敗throw／reject、同時重複、待機中取消、終端後拒否、通知拒否後の元completion joinとexact回復ID・清掃観測の保持を検査する。表示・診断は未登録・同期throw・非同期rejectでも結果を変更せず、別の認可拒否ではProvider起動零を維持する。上位保存を始めただけのreturnを処置完了とみなさず、必要処置の未完了中は公開完了を確定しない。共有通知interfaceと通知返却値、Ownerの通常Query／Operationの非変更をSourceと利用側で照合する。実AI八項目の既存Evidenceは維持し、この限定非AI回帰を新しい実AI成立の根拠にはしない。

任意通知の反例では、結果配送・記録結果の同期throw、即時reject、完了後reject、永続pendingを扱う。配送の同期捕捉、元Task完了・回収・exact参照と、記録のunknown／部分成立を保持し、通知の正常復帰を保存成功へ昇格しない。現行の活動診断では `work-attempt-activity.contract.test.ts` が診断を待たずに記録処理を返し、同期例外と即時・後着の拒否を隔離することを確認する。実Writableとの書込み・close・error・期限・disposeの確認は `activity-diagnostic.contract.test.ts` が担う。注入ハンドラー自体の終了を証明したとは扱わない。

Reader受渡しは`bindResultReader`として、記録操作はDependencies直下の`recordTaskAttempt`として確認する。任意の記録結果通知だけを`TaskExecutionCallbacks`へ分離し、保存未設定・保存例外・通知失敗を区別する。同期捕捉の欠測・重複・終了後拒否と、Provider準備操作束の正常・検査拒否・取消は名称整理後も維持する。旧Portや旧Callback型への互換中継を追加しない。

両Providerの準備は同期plan返却と入力拒否を確認し、取消・一回開始・回収は実行Ownerの既存試験へ接続する。開始が停止した場合も、開始結果の固定理由と元の回復参照、資源の状態が不明な場合の保全を確認する。

stdout観測は同期void以外を既存失敗経路へ接続し、Promise成功・即時拒否・後着拒否・pendingでも完了待ちを追加しない。固定Workerの取消ではreadyと所有する子プロセスの終了を別に確認する。模擬Processの終了と自己所有合成子のexit／stdio終了を分け、実Dockerや実Windows資源の全体回収成立は主張しない。退役したPlatform故障購読・Native Protocol・喪失監視を再実装しない。

開発計測の受動Lifecycle通知と進行writerでは、即時・後着Rejectとpendingが元Task・状態順序・Effect回数・計測区間を変更せず、writerのPromiseを表示成功へ昇格しないことを確認する。

助言Commandの内部化では両Provider・推論強度三種・通信条件有無の12構成で既存Adapterのargv・固定Image・通信条件・Workspace非共有を確認する。用途・Provider・Model・identifierKind・推論強度の不整合を補完せず、上位Commandや専用Hashは要求しない。PacketはOperation・完全選定・本文・参照・検査済Policyを意味的Hashへ結合し、一回消費・別Owner拒否・取消・旧形拒否・可変入力の固定を検証する。内部完全Command改変の開始拒否と元Sessionの清掃照合は維持する。通知writeの期限はCoordinator独立の5,000msであり、期限後のwrite callbackが成功へ戻さずtimerとerror／close listenerを解除することを有限timerと実Writableで確認する。実AI・Dockerの新たな実境界成立はこの値計算・模擬試験から主張しない。

Attempt診断・回収移管では、基準版の現在資源回収・Owner再入場・認証unknown閉鎖・元ID保持のCapabilityを対応付ける。ID発見通知失敗又はPromise誤返却では削除0、削除直前Owner失効では追加処置0、部分回収後の保存失敗は同じ回復参照のまま停止する。認証二読取りの一方不明を閉鎖成功へ変換せず、inspect先行なしのcleanup、inspect後の実体変化、Container先行の回収順、Host清掃・Lease・Task進行の非変更を確認する。SourceはExecutor公開APIへ接続する。共通回収通知の継承、同期通知のthrow・Promise誤返却・後着Reject、保存失敗後の同Owner再入場停止を反証する。通常実行の資源終了前後とHome解放後の二通知は統合しない。既存の実AI／Docker Evidenceを新API成立の根拠に流用しない。

環境APIの薄い接続は非AIで検証する。診断はbackend三分類×Engine三分類×cleanup二分類の18組を代役で通し、順序・unknown維持・観測object同一性・再起動要求0を確認する。再起動は元入力・Signal・同期通知・元Promiseと結果の同一性、取消済み入力と下位Rejectの無変換搬送を確認する。既存DIの固定Machine試験とCoordinatorの保存拒否・Owner変化・取消・再入場拒否の回帰を維持し、薄い委譲試験だけで実Desktopの停止・起動成立やHost全体排他を主張しない。実AI・Docker・過去保持物の操作は今回の検証に含めない。

共通資源APIではAttempt同期return・既存通知順・発見保存前の削除0を維持する。Directoryの元input・Signal・Query・Promise・結果の同一性、未知／欠測kindのDI要求0を検証する。Directoryの三値要求と現在不存在、保持照合集合の用途内nullと全体失敗nullを混同しない。既存修復Machine・DI操作の終了確認・二読取り・Scope差・保存失敗・取消・再入場・部分処置を下位とCoordinatorの対象回帰で確認し、共通名への変更だけで実境界完成を主張しない。Recovery管理簡素化・期限自動廃棄・実AI・Docker操作・過去保持物操作は対象外。

認証技術の移管は、Executor単独の両Provider×status/login、通知の同期throw／誤Promise、作成Receipt未確認、Process終了不明のsticky拒否を確認する。Coordinatorは既存の保存・再入場・Home Lock・exact参照の反例を新実行本文へ接続し、旧認証・Recovery Adapterは撤去し、実Executor→共通DIと有限CLI・Process代役へ接続する。DIは元Plan所属、Home／Workspace／Network、実ID構成・明示不存在、共通Process終端を維持する。技術成功・保存成功・Home解放・認証三値を独立して確認し、実AI／Docker成立を非AI試験から主張しない。

固定合成Probeの移管では、既存createExecutor入口からの作成前Intent・実ID保存、通知throw／誤Promise、作成不明、構成不一致、取消、attach終了不明、回収不明、await後のMount差を非AIで確認する。DIの非同期attachは期限・出力超過の元分類、重複取消、例外後join、Listener／Timer解除を確認する。Coordinatorの私有相関はHost ID・Probe ID・Container ID・Root名と同じExecutorの技術結果へ結合し、一回消費と別対象への転用拒否を維持する。技術回収だけでHost清掃・最終Fake判定を省略しない。故障注入・意図的残存は検証入口だけに限定し、実Docker・実AIの成立はこの有限試験から主張しない。

## DI共通入口整理の残件1〜5（2026-11-02）

| 検証対象 | 必須の反証・観測 |
|---|---|
| 構築Owner | Executorの実宣言で開始前構成・認証Receiptを検査し、Proxy・accessor・余剰field・順序・名前・ID差を拒否する |
| 固定Catalog | 引数なしの非秘密metadataが既存Image・Engine・profileを保ち、稼働保証や任意Image許可にならない |
| 技術分類 | DI内部とExecutorが同一の例外分類表を使用し、不明を成功・不存在へ変換しない |
| 保存判断 | Domainの終端判定とDI内部の技術判定を既存の正常・不明・故障fixtureで照合する |
| 公開型 | DIの用途固有・試験専用型を撤去し、実利用側が型検査を通る。型のコピーや逆依存を追加しない |

実AI・Docker・過去保持物を操作しない有限検証と、未実施の実境界検証を区別する。模擬接続を使う試験では、差替え前に実Runtimeを読み込まない。

## DI公開型の相関・同期性（2026-11-03）

環境modeと元入力・結果、資源種別と観測／回収入力の対応を型の正例・負例で固定する。modeとinputの交差混入、Directory観測入力の廃棄転用、未知mode、Containerの同期結果をPromiseとする誤りを拒否する。無指定の共通型は全候補Unionとして扱う。

実行試験では既存の共通入口から元Promiseの同一性、null・unknown、通知・取消・Process終端・Cleanupが維持されることを確認する。型の個別公開削減を、実資源の成功や全体QA成立の根拠にしない。

### DI用途非依存性の追加反証

既存ERB-UT-023／ERB-IT-004／ERB-IT-014の資源照合・接続義務へ次を追加する。有限代役であり実Docker・AIの完了根拠とはしない。

| 検証対象 | 観測とOracle |
|---|---|
| 不透明keyと安全な新用途Label | 既存用途一覧の変更なしで共通実行・回収が完了し、代役の資源集合が空になる |
| ID欠測の対象識別 | 元Intent、exact名／名＋Labelの同一一意実ID、fresh Identity照合、必須発見通知、同ID限定削除と不存在を確認。構成差だけでは拒否しない |
| 発見・通知の相関 | 複数候補・照会間のID差・通知後の名前／Label差替え・通知欠測／Rejectは削除0。旧discovery fieldは入力拒否 |
| 固定Image Catalog | 全既存Imageの許可条件を受理し、未知Image・別User・Entrypoint・外部接続を拒否する |
| Executor投影と保存移管 | 元Snapshot搬送と既存通知・Home排他を維持。新Schemaの本番保存・同じSnapshotの再入場を検証し、旧形式互換Readerは作らない |

### Executorの元Snapshot搬送（2026-11-05・非AI確認）

単独観測・回収のSnapshot入力はDI正本を使う。有限DI代役により、入力・読取りオプション・通知・Session・Completion結果の参照同一性を確認する。取消要求をProcess終了確認へ昇格せず、DIの失敗とCleanup未確認をそのまま返す。入口の不正kind accessor、Proxy、原始値はhook実行・DI呼出し前に拒否する。回収の作成／削除算法や新しい保存状態はExecutorへ追加しない。

初回時点の確認はSnapshot直送の配線に限定した。その後の新保存接続ではDomain資源記録、必須通知、保存読戻し、同じSnapshotによる再入場を別の試験で評価した。現在の旧Adapter撤去・回帰結果と未実施の実境界は次節及びCHG-000082の継続記録で区別する。実AI・実Docker試験と保持物の操作は含めない。Coordinatorの個別回帰にも通常入口と同じHost除外条件を明示する。

### 旧Adapter試験の置換対応（2026-11-05）

旧試験の実装名ではなく保証ごとに置換先を対応付ける。用途別Command実行・旧Session結果を試験内で再現する入口は撤去対象とし、実Executor→共通DI Lifecycleと既存の有限CLI／Process代役を通す。

| 維持する保証 | 現在の試験接続 |
| --- | --- |
| 認証の両Provider・Login／Status・Intent→Receipt→完了 | executor/tests/unit/authentication.contract.test.tsの四構成。元Snapshotと実DI回収まで確認 |
| 開始前取消・外部事前中断・二重開始／終端後拒否 | 同認証試験とlifecycle.contract.test.tsの共通Control試験 |
| 明示取消・Process終了未確認・Cleanup停止 | 同認証試験の終了確認二形。要求受付を最終確認へ昇格しない |
| 必須通知throw／Reject／非void、Receipt保存拒否 | 同認証試験。Effect前停止、元実ID保持、一次理由保持 |
| 単独回収・発見IDの保存前削除禁止・通知拒否 | docker-isolation/tests/integration/isolation-lifecycle.contract.test.ts（実DIのSnapshot Cleanup）。Executorのunit/attempt/recovery.contract.test.tsは公開入口への委譲と不正対象の拒否だけを確認する |
| 単独回収の取消・終了観測通知失敗 | 同回収試験。物理回収と通知成立を別fieldとして確認 |
| 元記録と資源の相関 | Execution Modelの `resource-book.contract.test.ts` と現行Coordinatorの `coordinator-state-storage.contract.test.ts`。共通の資源Bookの閉形式、元Hostと記録の同じ版、途中保存の不明を区別する。分割試行の結合試験では、後段の清掃だけが不明のときも、先行段階の確定版を変えず元の後段回復参照と実行枠を保つ。 |
| Host不存在観測のOwner・Lease・資源集合・再起動条件 | `docker-probe-completion.contract.test.ts` と、別プロセスの回復はCoordinatorの `split-recovery-process.contract.test.ts`で元Host・Homeの排他、資源回収、再起動結果とHost回収を確認し、`coordinator-state-storage.contract.test.ts` で元Homeの解放・同じHostの回収・元Executorの終了を終端保存前に照合する。 |
| 分割修復とDocker Taskの受付、旧履歴の保持境界 | `PRL-IT-013`。未完了・観測不能時の受付拒否、修復の回復参照、既存行の保持と期限後の通常整理を確認する。 |

旧認証・Recovery試験Adapterの二ファイルは撤去し、全Source参照は0件。DomainとCoordinatorの全試験型検査、Coordinator製品strict型検査は成功した。部分回収後の別Owner再入場は既ID追加削除0・証拠Hash保持、最終Completion前のHome Owner喪失は最終記録0・settle0を確認する。同種資源名重複と再起動後の新規Intent禁止は新Book検査で維持する。

分割保存の認証作成の回復では、二組の専用観測、受領の保存前に削除しないこと、認証不存在だけの書込み、処置後の設定の片付けをそれぞれ確認する。観測後に書込み許可を失う場合と設定の片付け確認が得られない場合は、同じ回復参照と元Host・試行を保全し、別資源に影響しない。後者は元Homeの排他も保持する。現行の確認先は `docker-probe-completion`、管理CLIを起動するcrdd-serverの `coordinator-management-cli.contract.test.ts`と分割保存の `docker-home` の試験であり、旧Snapshot専用の試験は退役した。手動の認証作成検証は現行の分割保存に接続し、実Dockerでの実施結果と未実施範囲はCHG-000082を正本とする。


### 五系統の追従漏れの追加反証（2026-11-05）

| 対象 | 確認する条件と試験 |
| --- | --- |
| 入力の非評価拒否 | lifecycle.contract.test.tsで欠測target、外側／内側accessor・Proxy、保護対象差を与え、getter及び乱数呼出し0を確認 |
| 実AI用Toolの製品接続 | provider-attempt-host／provider-real-cli.contract.test.tsで公開Executor→共通DIを通し、両ProviderのEnvelope、編集・レビュー・取消、元記録・子IPC・限定清掃を確認。旧Session代役は経由しない |
| 最後の診断中の取消 | attempt-common.contract.test.ts及びprovider-attempt-host.contract.test.tsで終端診断内の取消を受理し、最終cancelled・内容／Hash／所見非公開を確認。先行blocked理由・元回復ID・回収事実は保持。onCompletedの取消は拒否 |
| Homeの生涯 | 現在HomeのNode実体再確認と共通Lock保持確認、Provider送信前通知中の喪失、assertLive例外、解放拒否を分け、後続Effect0・元回復参照・回収と解放未確認の保持を確認 |
| Operation Identity v5と資源Bookの正例 | Task結果fixtureはOperation Identity v5とEMのsubmission→receipt→cleanupイベントを経由する。旧v4・grantRefを正例として再受理しない |
| 認証資源の限定回収 | `docker-probe-completion.contract.test.ts` で、認証資源だけの作成結果不明、他4資源の未要求、元のIDと受領記録の保全、新しい二組の不存在観測、同じ回復参照での別プロセス再入場を確認する。通常回収の照会と専用観測の固定引数はDocker分離の試験、再起動範囲の排他と非対象記録の保全は `docker-restart-recovery-storage.contract.test.ts` で確認する。 |
| 管理情報 | Executor公開境界試験でExecutor／DIの全Symbolの現存Sourceと識別子重複を検査。実AI用Toolの旧試験Runtime参照も拒否 |

実Host／Filesystem境界を実行しない本文局所試験と、実Filesystemを用いるTask保存・再入場の代表結合試験は別の根拠とする。回帰での初回不合格・中断を成功へ換算せず、是正後の固定候補の結果をCHG-000082へ記録する。


## 局所検査・用途候補・初期化失敗Owner — 2026-11-14

RCM-IT-005は新品NodeでState全体検査／CRUD／Storageの解決を禁止し、計画・選定・終了要約の正常受理と不正拒否を確認する。履歴の候補試験はHistory CRUDの局所宣言を抽出して元の観測順・本文・退役条件を検証し、試験のための製品公開は追加しない。Task／Objectiveの候補試験は各operationsへ直接追従する。PRL-IT-012／005の代表実Store試験で通常CRUD・現在認可・CASと履歴再入場・退役条件を確認する。

CoのPRL-IT-013、PRL-IT-005、ERP-IT-008、PPR-UT-006は、Co初期化失敗とEM保存失敗を区別しつつ元Effect・回復参照・解放不明を公開結果とEI診断へ保持する。単発終端の旧試験入力は成功完了と清掃未確認を混在させていたため、既存文法に従うunknown終端へ修正する。製品検査・保存形式・故障条件は緩めない。全体回帰・実AI・Docker・過去保持物は対象外。

## 主体値と捕捉済み選定の受渡し — 2026-11-14

主体値の配置と捕捉済み選定の再利用について、RCM-IT-005は新品Nodeで全State検査・保存層の解決を拒否し、主体値とDecision検査の独立ロードを確認する。RCM-UT-001は初回捕捉値と再発行値の比較、キー順差、未知field、Provider／Model／操作相関差、元封筒の変更を反証する。PRL-UT-006は内部callbackが同じ捕捉値を渡すことと、認可失効・Root差・取消で実行しないこと、不正Resolver返却がID発行・保存・実行前に拒否されることを確認する。有限代役による受付確認を実保存・実Provider実行の証明にはしない。

## 修復49ケースの共有前提と独立状態 — 2026-11-14

単一保存で検証した69条件の構成と結果は、[分離計画](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md)に当時の記録として残す。旧完了読取りの故障注入は、現在の分割修復の検証根拠には使わない。

分割修復の`ERB-IT-014`では、回収不明または進捗保存失敗で未処置用途へ進まず、同じ回復IDで未確認の用途から続けることを確かめる。技術実行の完了と回収・記録の完了を分け、途中取消、処置後の取消、回収不明、一次失敗を理由・保存結果と合わせて検証する。失効や終了後に届く通知は記録を変えない。途中の保持記録は、同じID・実体・期限でだけ確定する。旧修復履歴への出版は分割修復の検証対象にしない。

各ケースで実Lock／pendingの不存在、有限Sessionの未joinなし、Owner失効と自己生成保存領域の回収を確認する。旧出版markerは作成せず、注入した不明・失敗を清掃で成功へ変換しない。全49名・基準assert式との対応、個別選択が1件だけを実行すること、case間の状態混入なしを限定回帰と独立レビューで確認する。追加の履歴保存故障20条件・保持済み再入場5条件も同じ不変準備と直列guardへ接続し、元の全assert・初回/再入場経路を維持した25個別登録と単件選択を確認する。旧53分、および追加2群の旧約28分/約10分と新構成の結果を区別し、全体回帰・実AI／Dockerの成立へ拡張しない。


## 資源値操作の保存非依存 — 2026-11-14

既存ERB-UT-023は資源Bookの初回Intent、Receipt／再発見、正式未発行、清掃観測、既知ID・名前・所有Label差替え拒否とbefore比較を同じ規則で確認する。PRL-UT-006の保存codec試験は正規本文・Hash、閉形式、Getter／Proxy拒否と配列順を維持する。移管した関数本文・公開集合が基準と同じであることも照合する。

RCM-IT-005の独立Moduleロードに、純粋な資源操作の依存閉包を追加する。新品NodeのModule解決でState候補・Attempt／State CRUD・Storageを拒否し、同じ資源のIntent適用と清掃不明・証拠未確定を確認する。子のerrorなし・signalなし・終了0を個別に確認し、一時Fileや実資源を作らない。保存耐久性の根拠にはせず、単一CAS・実保存の代表試験を別に実施する。全体回帰・実AI・Docker・過去保持物は対象外。

## 履歴値生成と保持・出版条件のOwner — 2026-11-14

HST-UT-001の正式な検証項目は4節に定義する。ここではOwner移管と関連試験の接続だけを補足する。

RCM-IT-005の新品NodeロードではState検査・CRUD・Storage・履歴Decoderを拒否し、六つの要約／行生成と保持・出版候補が独立して動作することを確認する。子のerror・signal・終了値とmarkerを個別に観測し、一時Fileを作らない。ERB-UT-036／PRL-UT-006の既存候補試験では、未確認／確認済みの現在Operationに対する必須行欠測・両Hash差、初回confirmed拒否、固定時刻と単調確認、履歴確認前の退役拒否を維持する。

実保存・pending再入場・Reader故障の代表はERB-IT-014の既存試験へ接続する。正常な純粋候補を物理保存・耐久確定・実AI／Dockerの成立とみなさない。新しいSystem／UAT／性能・長時間試験は本内部責務変更では実行せず、全体回帰も保留する。証拠と独立レビュー結果はCHG-000082の分離計画§14.56へ記録する。


## Checkpoint完成操作のOwner移管 — 2026-11-14

既存ERB-UT-023へ、実SourceのsaveOperationCheckpointを有限Reader／候補生成／Owned Writerへ接続する局所反証を追加する。六種が元入力・元操作・同じ候補を一回だけ正しいWriterへ渡し、Writerの不明結果をそのまま返すことを確認する。Reader不明・Owner失効・別操作／回復ID・候補拒否・参照候補復号拒否・未知用途・余分field・getterでは後続保存0とする。入力検査や元のReader順序を変更しない。

これは保存依存を有限代役にしたUnit確認で、物理保存成功・CAS競合解決の実証ではない。既存の資源Book／State遷移と実保存Readerの代表試験を併走し、既存三私有Mapと四保存調停操作の意味・一回消費・失効を変更しない。全体回帰・実AI・Docker・過去保持物は対象外。


## 修復記録APIの命名と現行scope反証 — 2026-11-14

現在の修復の保存と再入場は分割保存の公開操作だけを使う。ERB-IT-014では修復値の2,799入力と八処置・セッションの遷移を維持し、旧単一保存の専用書込みとその試験は現行の検証義務から外す。分割保存の実ファイル試験では回収確定を通常更新で巻き戻せないこと、明示した新セッションだけが開始できること、および古い元版での再送で正本が変わらないことを確認する。

修復Writerの二重scope反証は、対象外Task／別修復／未解決回復の変更・除去、および未解決回復の追加・並べ替えを与える。元guardでは後続0、各guardを除く変異でだけ後続1となり、元本文が不変であることを確認する。撤去済みpendingDeliveriesを復活させず、旧試験の参照ミスを保存Schemaの変更で救済しない。全体回帰・実AI・Docker・過去保持物は対象外。
## 4保存操作の意味Ownerと物理Writerの分離 — 2026-11-14

ERB-UT-024の正式な検証項目は4節に定義する。ここでは保存操作と物理Writerの接続だけを補足する。

旧単一保存での要約固定、履歴書込み、保持設定と同時に照合する条件は[当時の移管計画](../../../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)に記録する。現行の分割保存では活動履歴を書けなくても、確定済みの試行の終端や技術回収結果を変えない。

現在の保存と回復では、同じ保存先・回復参照・対象記録の版・排他を照合する。保存先や親の同名差し替えを観測できた場合は、別の実体に書き込まず、元の記録と不確定の書込みを保全する。保存起点の捕捉と、捕捉済みの実体の再確認は別に検証する。

技術回収と試行終端の確認では、既知の正規ディレクトリと同じ操作IDを使う。対象Hostが残る、別実体に変わる、または現在の所在を確認できない場合は回収済みにしない。同じ回復参照での再入場も含め、[分割保存のHost回復試験](../../../40_Develop/crdd-server/tests/integration/coordinator-management-cli.contract.test.ts)で実体移動と同じ試行への中断確定を確認する。これを実Docker・実AIの回帰成功には数えない。

元プロセスの消失を待つ間にTaskに保存されたプロセスが差し替わった場合は、元の消失を確認できても `interrupted` を保存しない。[Docker回復の保存試験](../../../40_Develop/execution-model/tests/integration/docker-home.contract.test.ts)では差し替え後の本文を維持し、中断確定の途中版も作らないことを確認する。

[実行モデルの境界試験](../../../40_Develop/execution-model/tests/integration/package-boundary.integration.test.ts)では、定義更新・受付・判断・調停・引渡しの読込みを拒否した新品Nodeで技術回復と書込み回復の入口を読み込む。これは依存の確認であり、回復記録の再入場や実資源の回収成功は別の試験で確認する。

Host単独回収では、回収後の元ロック解放と現在認可の確認が揃う場合だけ、中断確定へ渡す内部結果に確定記録の版・本文ハッシュと元の起動を含める。ロック解放が不明、または解放後に認可が失効した場合は、この情報を返さない。Host記録は終端・清掃確定のままで、元の試行・待機行列は変わらないことを確認する。公開結果には内部確認情報を含めない。

通常のHost清掃では、清掃前に取得した照合で管理権限の失効後も元の結果を受理し、別Host・プロパティ定義ごと複製した結果・Proxyを拒否する。Host単独の終端確認も元の清掃結果からだけ取得でき、清掃結果のJSONには内部情報を含めないことを確認する。

Executorの資源終了通知は、元のHome解放を一度試みた後は再利用できない。解放通知と完了は、元の通知と同じ試行に属する場合だけ受理する。解放の失敗、プロパティ定義ごとの複製、Proxy、別の通知は拒否し、内部情報を読もうとして動的なプロパティを評価しない。通知の完了結果と呼出し側の返却値は同じオブジェクトとする。

Host作成に失敗した場合は、清掃が確定した失敗と、保存やロック解放の確認が取れない失敗を区別する。HostとDoctorは元の例外を内部の原因として保持するが、公開理由は固定値とし、Doctorの回復参照は現在の対象を確認できる場合だけ返す。プロパティ定義を複製したエラーやProxyは、清掃状態・回復参照の根拠にしない。

分割試行では、マウント作成に着手する前の認可失効では再試行の余地を残し、着手後の失効では同じマウントを作り直さず元Hostを清掃する。確認済みのHost清掃後は同じ試行でHostを作らない。Docker開始記録が保存されても、その直後に作業領域の現在性を失えば、通知を接続せずExecutorを起動しない。元の記録本文、回復参照、実行枠は保全する。

編集・レビュー・是正の段階では、同じ段階への通知接続を一度に限る。Home解放後に同じ完了を再送しても元の解放結果を返し、後から届いた資源・実行通知では記録を進めない。保存結果が不明な場合に、元の完了の保存だけをやり直し、Executorの再起動や二重のHost清掃が起きないことを確かめる。

Objectiveは、完了した元の試行と同じ実行世代を使って後続へ進む。代役による分割試行で、継続判断の後でも元の試行に沿って進み、非承認・取消・完了直後の認可失効で未開始の後続を起動しないことを確認する。単発試行では開始通知と返却値が同じオブジェクトを一度だけ渡し、確定した完了結果に調停用の情報を含めない。

## 特殊照会の退役と通常Queryの保証 — 2026-11-14

RCM-UT-014はRootから三特殊Queryがなく、通常読取りの旧decisions／runtime／workspaces・未知kind／欠測が認可観測0で拒否されることを確認する。PRL-IT-012では、分割保存の定義変更で置換前・置換通知・読戻し・ロック解放・認可の失敗を区別し、同じ定義の回復参照と別定義の不変を確かめる。旧単一保存の定義変更は製品・試験とも使わない。PRL-IT-005／014の判断保存・継続試験は、単件Decisionと自己生成StateのBlocker内容・対象相関を維持する。認可済みQueryとreadDecisionを同じAuthority契約とは扱わず、失効認可は残る通常Queryで別に確認する。


## 既存Readerへの受付・終了観測接続 — 2026-11-14

PRL-IT-005はqueueを含む四範囲で元のfield参照・一回Reader・intakeだけの出版確認モードを確認する。completionの局所Source確認では元のcompletedOperation引数、完全key捕捉、不正値／getterのRoot観測0、解放不明／読取り拒否／相関不成立の終了確認falseと元診断保全を反証する。ERB-IT-014の実終端保存では、実Driverが確定した同じ履歴直後に公開Readerで相関一致を確認し、別相関・履歴欠測／重複を拒否してState本文不変を確認する。別相関の合成履歴を正例の証拠にはしない。

PRL-IT-013の受付実保存・取消／Owner喪失・受付前後停止は統合ReaderとSource代役へ追従する。既存のCo大規模保存Suiteでは公開呼出しと現行v5要約／未知consumer field拒否を追従し、親全件の未実施を限定実保存の成功で補わない。全体回帰・実AI・Docker・過去保持物は対象外。


## 資源Checkpoint再保存の統合 — 2026-11-14

ERB-IT-014の局所Source反証で、元before／candidate・exact回復参照・Repository結合、fresh Readerの引数、Owner三位置の拒否／例外、分類拒否、Reader不明、片方の本文差によるEffect0を確認する。ERB-UT-036は共通Request捕捉に新種別を追加しても他種別へpublicationを混在させられないこと、nested getterを実行しないことを確認する。

Coの現在状態／pending再入場の実保存Suiteは、新しい完成保存入口へ実Root・旧比較pair・同Owner callbackを接続し、元byteと未知残存の保全、Owner拒否位置、保存後fresh照合を確認する。公開名削減だけを根拠に元pair照合の撤去や異常時の自動再試行を認めない。

## 同版履歴候補の導出と最終検査 — 2026-11-14

旧Task／修復の混在候補生成試験は、旧修復候補の撤去とともに退役した。Task履歴の同一排他と元版の再利用は`PRL-UT-006`、修復の分割保存と既存共有履歴の期限・参照保全は`PRL-IT-013`で区別して検証する。

現行のTask履歴の実保存は、終了要約の二段確定を用いる。値試験の計数をWriter・File・Lockの保証へ一般化せず、公開93項目・保存形式・物理保存条件は不変とする。全体回帰・実AI・Docker・過去保持物は対象外。

## 保存試験Sourceの不変準備共有 — 2026-11-14

既存runtime-core-crudの登録にERB-IT-014を接続し、Leaseを含む固定の保存Source読取り一回・同署名の未束縛factory生成一回、各評価のWeakMap実体とOwnerキーの非共有を観測する。同じ署名でもoverride値は毎回使用し、未知依存名・内部関数override・global名、変異A／通常／変異B／通常、transform・compile・評価・getter失敗と元のgetter評価順を反証する。初回評価に失敗したfactoryは正常準備として保持しない。変異のない試験では不変準備だけを共有し、可変状態の独立を弱めない。

既存Checkpoint三親、Reader故障、Core CRUD／CAS、初期化途中、終端保存の一回証拠を限定回帰へ接続する。Source組立て回数の試験は実保存・CAS・清掃成立の証明ではなく、後者は自己生成領域を使う既存の代表結合試験で確認する。旧終了試験のSource参照は実Ownerのattempt/crudへ追従し、Reader五故障の判定内容は維持する。全体回帰・実AI・Docker・過去保持物は操作しない。

## 資源更新の次値検査の一意化

既存ERB-UT-023の資源記録の試験では、製品のイベント更新と回収更新をそのまま呼ぶ。初回の元値が `null` のときは次の記録の外形を一回、回収更新は元と次を各一回読むことを実体ごとに数える。不正な元値・次値の拒否、Intent／Receipt・ID／Label・回収契約の相関を維持する。ERB-UT-036の終端／未知・例外と公開境界も関連する。計数結果だけでは実資源の不存在や保存の成立を判断しない。

## State局所計算のOwner移管

既存RCM-IT-005の新品Nodeロードで、State検査・CRUD・Storageの解決を拒否し、State値のHash／Lease、Objective定義Hash、Workspace採用拒否、Attempt資源差分と既存の局所検査を確認する。実行時依存とtype-only参照を区別し、Workspace→State検査の逆参照やHistory→Attempt検査を追加しない。

HST-UT-001では要約の元Buffer参照、LF有無・固定Hash・不正入力例外を確認する。既存PRL-UT-006／ERB-UT-036のLease候補・認証差分guard・履歴Task／Repair混在・時刻とHash・一次失敗と対象外保全を、正しい宣言元へ接続して維持する。本文移管で判定やHash対象を変更せず、State同版結合とWriterの最終／fresh検査は維持する。代表保存は自己生成領域で実施し、終了後の回収を確認する。Root93項目・Schema・期限は変更せず、全体回帰・実AI・Docker・過去保持物は対象外。

## 退役した検証項目

`ERB-UT-038`は、検証していた診断Probeの値分類が本番の経路になく、試験用の代役にだけ残っていたため、試験ファイルとともに退役した（D-R4）。Probeの作成・観測・回収の現行の義務は`ERB-IT-004`が持つ。その他の3 IDはPA専用実装とともに退役した。当時の検証定義を識別する元の行を保持するが、現行Required・実行集合・Coverage・Passには加えない。新方式への再実行・代替実装・結果流用は要求しない。現在の必要保証は前掲のNode・公式CLI・共通LockのOracleと既存ITが所有する。過去結果はGit／既存変更記録で追跡する。

`ERB-ST-030`の[当時の検証記録](../../../99_Roadmap/Changes/CHG-000082/second-stage-plan.md#retired-task-cli-verification)には、撤去したTask CLIでの実Ctrl+Cと、レビュー役準備中の親プロセス喪失の観測を残す。現行Serverの試行取消・中断、編集役実行中の親喪失、実Providerを含む総合確認の結果には算入しない。

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `ERB-ST-030` | 回復 | ST | 撤去済みTask CLIの実取消・親プロセス喪失 | 旧CLI入口のみ（履歴） | System/E2E | 旧Task CLIが存在した固定版に限る | 現行版では実行しない | 当時の取消伝播と資源の観測結果 | 撤去したCLIの結果をHTTP・MCPの取消や中断の根拠にしない | 当時の実行記録・資源観測と合否を保持 | 現在のサーバー経路の合否とは別 | Automated |
| `ERB-UT-035` | 境界 | UT | 固定Native所在応答／純粋frame分類 | `ARCH-000008`・Platform Accessの固定所在応答encoder | N/A | 空、NUL、不正UTF-16、32767／32768 code unit、書込み拒否とflush拒否のメモリwriter | 固定magicとUTF-16値を応答encoderへ渡す | 終了分類、出力byte数、用途magicと完全長 | 正常上限32767は0・65546bytes。不正入力は2・出力0。writeまたはflush失敗は3であり成功へ畳まない | 入力区分、戻り値、出力形状のassertion。実OS所在・利用者Identityの証明にはしない | 外部Process／Filesystem／Docker／Provider Effect 0 | Automated |
| `ERB-UT-037` | 境界 | UT | 修復Native相関／純粋frame | `ARCH-000008`・同利用者Mutex名と固定H応答 | N/A | 固定32byte Hash、空出力容量、flush拒否 | 同じ捕捉値からMutex名と41byte H応答を生成する | 旧Mutex prefix、Hash全byte、magic／status／payload、書込み結果 | 同じHashを使い、write／flush失敗を成功にしない。相関値を認可やMutex現在所有へ昇格しない | 純粋入力と全byte assertion。実利用者・Native取得は別IT | Process／Filesystem／Docker Effect 0 | Automated |
| `ERB-UT-039` | 境界 | UT | Native単一entry／同期終端順序 | `ARCH-000008`・Platform Access単一entry観測の取得・照会・解放・応答確定 | N/A | 正常payload、二つの不存在、他open失敗、query／close不明、write／部分write／flush拒否 | private同期処理へ固定closureとメモリwriterを渡す | 全イベント列、同handle搬送、exitと全文／部分出力bytes | open不成立ではquery／close0。成功取得ではquery成否によらずclose一回。close不明では応答0。二つの不存在以外をAへしない。出力失敗は3 | 独立固定行列の順序・値assertion。実Win32と固定配布は別IT | OS Process／Filesystem／Docker Effect 0 | Automated |
| `ERB-UT-038` | 境界 | UT | 診断Probe／純粋結果分類 | `ARCH-000008`・作成ID、実ID／名前／Labelの三軸応答、固定完了JSONと実行事実 | N/A | 完全ID、不正・欠測、UTF-8 64KiB境界、各軸の残存・非0・error、完了JSON・Signal・stderr容量・時間境界 | 作成・三軸不存在・完了の分類へ固定観測値を渡す | status、ID、固定reason、byte数、経過時間、終了値、入力不変 | 作成・不存在・完了の各成功条件を独立評価し、欠測を成功へ補完しない。隔離結果の肯定をSignal／計測値のlifecycle肯定へ転用しない。移管前と同じ条件を保持 | 独立期待値と三軸省略変異、理由優先順と完了条件の反証。実起動・回収は別IT／ST | Process／Filesystem／Docker Effect 0 | Automated |

## 助言Packetの選定受付維持 — 2026-11-18

ERB-UT-023はDispatchとProvider受付で必要な未信頼入力を独立捕捉し、元の不変完全選定をPacket・準備計画へ直接搬送する。余剰field・Getter・Proxy・欠測を拒否し、hook実行0、Adapter／Runtime呼出し0、Provider Effect未発行を確認する。Packet本文Hash・現在Operation・Home実体の検査は維持し、選定借戻しHash・別Grant・TTLを再導入しない。

同じ入力から発行した二件でも使用参照と所有参照を交差させて消費できず、不一致後も元の組は有効であることを確認する。使用参照だけの取消、消費・取消後の再消費、消費・取消後の再取消は成立しない。

ERB-UT-023は計画の非共有条件と、計画・選定・通信先が固定されたまま実行へ一度だけ渡ることを確認する。不正計画、事前取消、実行応答の欠測と回収不明を区別する。Claudeレビューの作業量は、同じ実行要求の読取り0件で準備できることを対照に、負値なら公開Executorが乱数取得と隔離の準備・実行を一度も呼ばず拒否することを確かめる。負値の計画理由 `claude_task_workload_invalid` はAI Adapterの公開計画入口で照合する。RCM-IT-005は初回Root確認が通知参照の読取り前に一度行われ、初回の観測不能を後のContext読取りで補完してProvider実行を始めないことを確認する。

## 開発Source観測の利用側接続

ERB-IT-021の既存Workspace検証試験は、同意なし・不正引数の正式CLIを実Nodeで起動し、現在の計測OwnerへのImport解決後に処置前拒否となることを確認する。合成Sourceは現行v4へ合わせ、前後のScope・内容・実体差の拒否を維持する。読取り試験のID生成は有限代役を明示し、発行した同じ要求IDと取消対象の相関を確認する。製品の取消・期限・回収条件は変更せず、実AI・Dockerを起動しない限定試験として扱う。

分割保存の手動検証入口は、Codexで編集してClaudeで独立レビューする経路と、その逆を、どちらもDirectとIsolationで代役により確認する。指定した役割と提供元が、実際に組み立てた隔離要求、同じ試行の終了記録、片付け前の再照合で一致することを確認する。代役の合格は実Providerや実Dockerの成立の根拠にはしない。

## サブモジュールの読取り専用の引渡し

既存`ERB-IT-014`の分割Directの実保存試験で、配置の確認が返した展開済みの子が、相対パスと `.git` の種別だけでExecutor向けの対象に搬送されることを確認する。子の `.git` を覆う空のファイルとディレクトリがHostの管理領域にあり、中身が入れば保護の変更として拒否し、試行の終了で回収されることを確かめる。子がない場合は項目自体を搬送しない。レビュー役の読取り計画では、子の中身を見せて子の `.git` だけを覆うことを確認する。DirectとIsolationの未展開の子は、実行枠の中で手元のコピーから展開されてから対象として搬送されることを確認する。実Docker上の読取り専用の成立と、実AIによる読取りは含めない。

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
