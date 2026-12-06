# QA-000003 Project実行と回復の検証定義

## Graphの具体Task接続

Objective回復では元Rootの相関観測と既存回復処理の具体接続を使う。PRL-UT-014は空の旧Binding項目だけを拒否し他の照合値を維持することを確認する。旧Objective専用診断の代役は撤去した。結合試験の回復の代役は固有Moduleに閉じる。

PRL-IT-011では、別プロセスから同じ作業領域へ引き渡しても実行枠の取得は一件であることを確認する。別作業領域の対照では、Directの中断結果を確定する直前にIsolationの試行を正常終了させる。Directの終端保存が不明でも元の回復IDで続けられ、Isolationの確定結果・空のQueue・解放済みの実行枠が以後変わらないことを確認する。旧Project単位のQueueと長期Leaseの検証は現行の合否に用いない。

旧方式の候補固定と期待HEADを使った採用は、現在の`PRL-IT-012`の検証条件ではない。現在の作業領域のGitマージは[QA-000007の内容観測と通常マージ](../QA-000007/quality_definition.md#workspaceの内容観測と通常マージの検証条件)で判定する。Gitマージの成立を別Taskの完了やObjectiveの成果受入の根拠にしない。

PRL-IT-013では、停止中のObjectiveを失敗した末尾から再開すると、同じTaskに新しい試行が一件だけ作られることを確認する。以前の終端情報、Task定義、Objectiveの所属・依存関係、別作業領域の待機行列は変更されない。部分再計画や同じTaskを複数のQueueから実行する旧方式は現行の確認条件ではない。

PRL-IT-005のLease回復では、実短期保存Lockを別Ownerとして保持し、初回の読取り競合だけでは回復参照を合成しないことを確認する。待機が取消・再認可拒否で止まる場合はOwner観測0、Lockが解放されてから進む場合はOwner観測1回とし、生存する元Owner・保存本文を保全する。終了したGraphのLeaseだけを回収しても、回復待ちのQueueに対する新規Lease取得を許可しない。正式なQueue再開の反証とは区別する。

現行の即時受付では、作業領域に先客がいるかObjectiveが所有中なら、TaskとQueueを書き換えない。試行の引渡しでは、失敗や観測不能で元の試行・回復参照を保ち、別の作業領域を止めない。これらは実行モデルの分割受付・引渡し試験で確認する。旧Queueの対話優先・ID順や、Directが別の作業領域を待たせる規則は現行の試験へ移さない。

現行の定義照会では、Objective／Taskの対象を分け、読取り中の認可失効や未確定記録から本文を返さないことを確認する。破損・途中版・対象外の保全は、現行の記録を読む入口で検証する。

分割保存の技術回復は、元の回復参照と記録だけで修復結果を確定する。活動履歴の保存が失敗した場合や活動履歴が存在しない場合にも、技術上の確定結果を変更しない。

Hostは通常の読取りと同じ回復参照の途中版を区別する。途中版の観測だけでHostの更新や資源の清掃を許可せず、同じ実体と物理排他で作成・回収することを確認する。

分割保存のDocker技術回復は、実ファイルのHost／Provider Homeロックで、競合と取得不能を区別し、別の所有者に触れず取得済みの分だけを解放することを確認する。両方の取得後に回復記録を読めなくなった場合は、途中保存・Host清掃に進まない。Homeの解放が不明でもHostを解放し、元の回復参照と不明なロックの世代を保全する。実行中の試行と待ち行列は変えない。旧回復APIの解放関数が例外を投げた場合の直接試験とは区別する。

PRL-IT-012ではServerが宣言されたローカル依存からCoordinatorの公開ルートをNodeで解決し、非公開Sourceへのパッケージ下位経路を拒否することも確認する。Server起動だけでは実行Sessionを作らず、MCPの回復結果では元Queueに結合した公開可能なLease参照と内部Storeの参照を区別する。Task保存の故障注入と再試行は同じ元Queueの受付情報を使い、注入前の拒否を故障処置の成立に数えない。

PRL-IT-012／PRL-IT-005は、保存と実Leaseを実装のまま使い、Graphが直接呼ぶ具体Task Moduleの結果境界と、Objective初期化時の具体選定境界を試験側で差し替える。EM保存故障・Process停止・Workspace観測拒否も同じ実Sourceへ接続し、故障発火回数と元入力・元IDのassertを維持する。PRL-UT-006は代役の構築失敗／呼出し拒否後の解除、未完了時の保持と同じ具体入口への到達を反証する。各呼出しのModule Identityは独立し、完了待機後にだけ解除する。immutable Source投影は既存の単発fixtureと共有し、本番の注入Hookへ戻さない。Objectiveの選定・Task組立て代役も固有Moduleで元要求・Stateを受け、同じ完了待機と逆順のfinally解除を維持する。Task組立て・ObjectiveのOwner観測代役の登録／解除失敗でも、先行登録したModuleを逆順に解除する。PRL-UT-014はWindowsの既存観測への搬送と、非Windowsの生存観測0・元所有者付き観測不能も確認する。PRL-UT-014はTask順序・廃止対象の除外・先頭一致・個別入力と許可Path・独立配列・固定選定参照・入力欠測を確認する。初期化前のresume拒否では選定0を確認する。 Task集合の直接組立てはPRL-UT-006で元Root・固定相関ID・重複拒否と外部の相関ID注入拒否を確認する。試験の本文差替えは元Rootと製品の相関IDを維持する。

## 受付済み計画の直接搬送

PRL-UT-014は、公開要求に渡す元計画・同内容コピー・越境・Accessor・Proxy・null・Errorを対照する。受付は一回で、正常値は元入力から独立捕捉・凍結され、その同じ検査済み参照が実行へ搬送される。不正値はBinding・保存・AI実行前に既存の要求拒否となり、Getter／trapを実行しない。元のRepository Context、intake、再送Identityと元回復参照を維持し、回復が必要な位置までは具体観測・処置を行わない。

PRL-IT-005の許可範囲外・余分field等は、廃止した計画callbackの返却ではなく公開要求のplanへ与える。Bindingへの到達0、Stateなし・Task Effect 0と、その受付の既存拒否理由を確認する。PPR-IT-001の固有Task／二Task計画はCallerの要求へ明示し、各Taskの準備と既存実保存・順序・品質受入のassertを保持する。既存試験FileとLocal Test IDを使い、計画代役のための新しい本番Hookを作らない。

## 共通実行Ownerの配置追従

PRL-IT-012の実行・取消・終端保存は、現行の公開入口から `lifecycle/workspace.ts` の分割試行へ接続する。元の試行の完了と資源回収、作業領域の実行枠、保存の確定を区別し、未確定なら同じ回復参照を保持する。取消の応答だけから終了を推定せず、元の実行を観測する。代役の観測結果は実環境での保証に読み替えない。

独立レビューでは、本文の機密を覆う場合と、投影できず起動しない場合を区別する。安全な所見は件数だけでなく、現行の認可付き試行詳細から全件を照会できることを確認する。手動検証は対応外のNodeを処置前に拒否し、指定した改訂・作業領域・回復参照を現行の分割保存と照合する。旧Runnerの出力形式や旧ファイルへの参照の有無は、現行動作の成立根拠にしない。

## CLI統合の境界検証

PRL-ST-001は実CLI Fileの通常importで標準入力読取り・Signal登録・表示出力・操作API呼出しが0であることと、直接起動時に全宣言初期化後の拒否JSON・終了値64を確認する。下位APIのimport初期化そのものの無副作用はこの観測から推定しない。既存の引数、文法、JSON、終了値と秘匿のassertを維持する。

配送のPID・引数・stdin・cwdは実CLI配送宣言と実Node子Process、用途実行の有限代役で確認する。認証／Projectの解除失敗は実CLI操作宣言と既存API・取消bindingの有限代役で反証し、一次結果とexact回復参照の保持を確認する。これらを実Providerや完全な本番Module実行の成立へ拡大しない。取消bindingの型・記号解決と負例、実File受付・診断及び回復表示の既存試験も同じOwnerへ追従する。台帳のIDは維持し、旧所在だけを更新する。

## 要求前終了とHost回収の分離

PRL-UT-006の実モデル試験は、資源記録なしの終了準備について、Lease保持／解放の両方と元失敗の有無・Command観測の欠測／nullを対照する。元失敗と回復参照を保持し、失敗消去・開始済み／不明・送信／共有書込み・Owner活動／不明・Command取得／応答／Receiptの各反証を拒否する。資源判定の成功をHome解放・Host回収・結果確定へ換算しない。

## 受動診断のHost作成撤去

既存PRL-UT-014の実宣言試験で、省略・明示受動・観測例外ではHost作成・清掃を呼ばず、元例外を保持することを確認する。明示隔離だけ元Operationと同じSignalをProbeへ渡して完了を待ち、初期化失敗の元回復参照と表示境界を維持する。診断改訂17の`filesystem.policy: null`、未要求Directoryの`not_implemented`と既存順位置のblockerを固定し、readinessを緩和しない。実Namespace未作成の検証はERB-IT-003を正本とし、有限代役だけから実Filesystem・実Dockerの成立を主張しない。

## Coverage集計と残る循環依存の是正 — 2026-11-18

ERB-IT-001は同名でも別定義位置のFNを区別し、FNDAの同名出現数、FNF／FNHと実件数を照合する。同じ位置の重複、未知名、欠測、余剰、総数・covered不整合の拒否を保持し、FNDAを定義位置へ推測対応させない。退役したProvider Authority専用Coverage集計を継続義務にせず、現役の共有LCOV解析と各Ownerの回帰を区別する。集計成功を未到達分岐のPassへ置き換えない。

PPR-UT-006は通常runTask二回の外側計測を確認し、開発用Session／Operation Contextの結合・失効を通常認可の保証に使用しない。PR-A-04のLease解放・中断再入場・exact証拠と資源不存在の実保存、Workspaceの入力・結果保存・Git後失敗とLease解放の既存試験を維持する。PRL-IT-012の現行全Source母集団で型専用辺を除いた循環を拒否し、同じ走査へ循環・自己辺の反例を与える。公開Rootと保存Schema・安全判定は変更しない。

## 自作許可元と独立Provider Authorityの退役

自作Isolation Profile／Registry、人工的な許可IDとHash・改訂版照合、Local許可元cache・更新期限、独立したProvider AuthorityとPrepared専用期限の検証義務は退役する。専用試験・集計の削除をPassや現役境界の免除へ換算しない。現在Operation・Home／Mount・固定選定・Packet・送信範囲・取消・Cleanup・exact回復参照の共用義務は維持し、実際の準備・開始・回復Ownerへ接続する。

## 表示通知のOwner統合 — 2026-11-18

ERB-IT-002／ERB-IT-004の既存通知試験を同じobservation.tsの実体へ接続し、write完了待ち、backpressure、error・close、5秒期限、後着callbackの無視とListener／Timer解除を確認する。開始通知の一回搬送、通知失敗後の回収、待機中の取消と完了の既存検証を保持する。Provider実行接続からControllerへの実行時依存と旧Reporter定義が残らないことを確認し、公開集合は変えない。Source組立ての限定代役だけを実streamの完了確認と同一視しない。

## Host開始・復帰の調停Owner — 2026-11-18

PRL-IT-013／ERB-IT-003の再入場試験はRecoveryの実調停を実行し、既存保存境界で予定保存・結果保存の拒否を、Operation境界で実Host要求を観測する。予定保存失敗時は実Host要求0、同じ元入力での再入場、元管理参照・exact回復CapabilityとID・Host token・元Plan・五資源観測・清掃checkpointと後段の実Home解放の相関を維持する。予定保存要求回数を実HostのEffect回数と同一視しない。既存の実Writer結合で保存失敗・応答喪失・後継token観測後の再発行0を確認する。

子Process試験も同じ下位境界でHost要求と受付拒否時の変更0を確認する。Controllerへの旧module mockを残さず、RecoveryからControllerへの実行時依存がないことを既存契約試験で固定する。実AI・実Docker・全体回帰の成立は主張しない。

## Host記録ReaderのOwner統合 — 2026-11-18

ERB-IT-003／PRL-IT-013の既存Host記録試験で、明示Root、親・Link境界、Token／Hash、前後実体、改変・読取り不明とRoot不存在を区別する。非既定親の元Owner終了後回収、exact tokenへの別Process再入場を確認する。ERB-IT-014は既存の通常profile一件で、子Processの新しい読取りOwnerと元実保存・清掃Oracleを照合する。

OperationがRecoveryへ実行時逆依存しないことを既存の依存契約試験で確認する。Reader／三値観測の本文・拒否条件は変えず、HostSubmission関数とその故障注入は本単位では維持する。観測のunknownをabsentへ補完せず、実Docker・実AIの成立へ拡張しない。

## 保存接続Sourceの集約 — 2026-11-18

state/transaction.tsへの統合では、PRL-IT-013の単発受付・開始更新・終端・未開始終了・Lease解放と失敗境界を維持する。PRL-IT-011のfresh Queue選択、interactive優先、実Owner待機、scheduled復帰とGetter評価順を確認する。助言の固定依頼ID一致、同ID・別主体の拒否と保存bytes不変、既存Blocker Gateを含むLease借用前の評価順を確認する。元の回復ID・再送・実行回数等のassertを削らず、旧所在へのmodule mockとimportも新しいOwnerへ追従する。

公開Rootの固定集合、Source責務の全件分類、型・設計トレース・台帳と関係文書の限定確認を行う。関数の移動を循環依存の解消や全体回帰成立へ拡大解釈しない。今回試験Rootは既存終了hookだけで回収し、過去保持物は操作しない。

## Owner喪失結合のモデルOwner接続 — 2026-11-18

PRL-UT-006のreserved、開始済みmatched、handoff明示不存在、running不存在拒否の四試験は、検証内容を保持してEMへ移す。集合欠測・余剰・重複・別Operation、世代差、未知入力、非対象行不変と複数Task一世代更新を差分で反証する。同じOperation参照を持つ終了済み行をmatched／verified_absentの双方で用意し、対象外行の参照・本文不変を確認する。PRL-IT-005の実Writerでは明示不存在による相関解除、拒否bytes不変と遷移後再要求の拒否を確認する。

CoordinatorのPRL-UT-014は観測不明による保存0、保存拒否／metadata不正後の後続0と元回復ID搬送を区別する。既存のOwner喪失再入場の実保存結合も確認し、部分断面の有限Port試験だけからOwner不在の実観測成立を主張しない。

## 回復義務更新のモデルOwner接続 — 2026-11-18

再起動・回復では、元の操作・同じ回復参照と元版を照合する。別ID・非終端・異なる世代・認可の失効では処置せず、同じ再入場で別の試行を変更しない。

分割保存では、元プロセスの停止が不明なら起動世代と実行枠を保全して、新しい実行を始めない。停止を確認できた場合も、技術回復は元の試行の資源を回収し、未反映の結果または中断を確定するだけで、AIや後続Taskを起動しない。これとは別に、一時停止に対する継続判断で再開するときは同じ試行を使い、失敗・中断が確定したTaskの明示的なやり直しでは新しい試行を作る。

引渡し前の拒否は `work-attempt-execution.contract.test.ts` で確認する。認可失効で開始しない場合は外部起動・回復記録ともに0件。Queueの選択行の削除が確定しない場合は、返した回復IDから元の試行と記録したロック件数を確認でき、外部起動は0件である。旧実行専用の結果投影は現行の判定根拠に使わない。

## 通常終端のモデルOwner接続 — 2026-11-18

以下は当時の単一保存での検証を記録する。旧Snapshot Writerの専用試験は現行の合否に使わず、終端と回収の現行根拠は[分割保存と技術回復の検証](#分割保存と技術回復の検証)を参照する。

PRL-UT-006のモデル局所五試験を、検証内容を保ってEM snapshot-typesへ移す。清掃未確認・依存充足・相関拒否・結果受領非追加の規則はEMが所有する。Coの取消・品質投影と回復試験のassertは残し、終端準備は既知の状態値へ置き換え、EM私有関数への直接／推移的参照や転送fixtureを追加しない。通常終端の候補・清掃・重複義務・上限文法・Objective／Milestone未受入の差分をモデル側で追加確認する。

PRL-IT-005の保存は同内容の再送でbytes不変、同じ状態本文でも結果事実だけ異なる再送は拒否を確認する。PRL-IT-012は既存Operation原子整理のnormal／save_failure／history_missingを維持し、故障注入先だけを完成した有限更新へ追従する。当時は開始候補の七差分を維持して通常終端の保存後metadata不正を追加した。開始候補の返却を撤去した現在の検証とは区別する。元回復ID・再起動必要性を保持し、確認済み終了へ新たな回復IDを捏造しない。

判断fixtureとWorkspace結合はEM公開の有限終端保存へ接続し、旧受領field拒否の負例候補は既知値として保持する。今回Rootだけを既存hookで回収し、129 Operation長時間例・全体回帰・実AI・Docker・過去保持物は対象外とする。

## 開始前終端のモデルOwner接続 — 2026-11-18

以下は当時の単一保存での反証を記録する。当時専用のWriterと試験は撤去し、現行の開始前拒否・回収は[分割保存と技術回復の検証](#分割保存と技術回復の検証)で扱う。

旧保存の直接試験では、PRL-UT-006が引渡し準備済みの三結果と元世代・試行相関・余分な項目の拒否を確認する。PRL-IT-005は独立した試験用リポジトリで失敗・取消・回復必要を実保存する。同じ受付情報・世代を持つ要求本文に外部の結果事実だけを追加した場合は入力検査で拒否し、元本文は変わらない。結果事実はライター内で生成する。同内容の再送で本文・世代が不変、別相関・後続世代は拒否であることも保つ。この三例の技術操作集合は空であり、実資源の回収の検証とは区別する。

PRL-IT-012の追加一例は、既存の合成技術Operationと確認済み履歴を一件作り、開始前終端の直前にTaskのhandoffとexact参照結合を確認する。同じ有限保存のSnapshot改訂＋1にTask failed／settled、executor_resultの未解決falseと関連Operation除去が揃い、同要求再送でbytesが変わらないことを実Writerで確認する。合成技術完了を実Provider／Process開始の証明にはしない。無関係Operationの全組合せを新kindで確認したとは主張しない。

既存の開始通知前後throw・同期throw・取消・metadata七差分を維持する。開始前終端保存拒否と保存後metadata不正でも元runtime_process回復ID、再起動必要性、unknown・清掃未確認・手動処置必要を返すことを確認する。前者ではhandoff_prepared、後者では保存済みsettledを観測し、応答不明を未実施へ畳まない。今回Rootだけを既存終了hookで回収し、通常終端の129 Operationケース・全体回帰・実AI・Docker・過去保持物は対象外とする。

## 再計画・再試行のモデルOwner接続 — 2026-11-18

旧再試行と部分再計画の専用試験は退役した。定義を変えずに同じTaskへ新しい試行を登録し、重複要求や古い世代で再登録しないことは、分割保存の引渡し・再試行試験で確認する。人間判断は現行の判断操作で確認し、自動分類・自動再開は確認対象にしない。技術回復の世代・ロック・保存不明の確認は別に維持する。対象試験の成功を実AI・Docker・全体回帰の成立へ換算しない。

## Objective結果の完成受付

旧単一保存のObjective一括応答とその入力検査は廃止し、現行の完了条件には使わない。現行の入力検査では、未知の値を文字列へ暗黙変換して既知の識別子や状態として受け付けない。

分割保存では、試行結果、Objectiveの調停進捗と成果受入を別々に確認する。成果受入の判断は、現在の受入条件と同じ調停で完了したTaskの根拠に結び付き、単独のTask完了をObjectiveの受入にしない。現行のHTTP・MCPでは同じ対象を照会し、回収不明を成功扱いせず、認可を失った利用者へ本文や回復参照を返さない。旧Projectの一括件数・Queue ID・作業領域一覧の検査は、現行側へ引き継がない。

## Coordinator Rootの完成操作と独立受付

能力一覧の改訂12は、CLIとパッケージAPIの集合を別々に検証する。Objective開始の旧CLIは正しかった引数をすべて渡しても受付前に拒否し、エラー終了とする。CLIの廃止をもって旧パッケージAPIや保存の撤去を確認したことにはしない。API集合にメタ操作自身や入力検査だけの関数を含めない。

PRL-IT-012の公開Root固定集合は26値・27型の境界を確認する。外部本番ConsumerがないTask内部受付・Node版判定・判断契約定数をRootから外し、活動の真偽値Wrapperは宣言ごと撤去する。内部CLIの受付・Node版検査と判断の契約照合、活動Parserの所有捕捉・余剰値拒否はOwner試験へ維持する。MCPが実使用する受付・結果相関を、公開数だけを理由に削除しない。

## 回復記録の照会

既存PRL-ST-001の回復CLI試験は、新しい`readRecovery`とCLIの保存観測も検証する。四種の参照・観測不能・書込み零回・実Reader／実binの保存不変・非秘密投影の詳細は[外部実行境界の照会義務](../QA-000006/quality_definition.md#現在の回復記録の照会)へ接続し、本項目や全体QAの成功状態を追加しない。

## MCP Coreと任意実行入口の分離

PRL-IT-012のruntime-definition試験は、Coordinator／Executorの読込みを拒否した子で配布CLIのTool一覧・一般CRUD・再読取り・stale CAS・現在認可を維持する。実行系Toolの読込み失敗は当該呼出しだけを止め、読込み中の取消では実行しない。Workspaceは待機前に必要な元入力・配列・行を捕捉し、閉入力違反、待機中の元参照変更、読込み失敗と取消の同時発生を有限子で反証する。PRL-IT-012のSDK結合試験は旧Subpathの非公開、公開SDKのTool一覧、読込み待ちの元入力変更の遮断、Coordinator完成受付による同期結果検査を確認し、従来の入力拒否・結果相関・回復ID搬送を維持する。既存Transportの取消・Owner joinと活動Readerの終了確認は継続する。PRL-ST-001のSource試験は実Provider検証Toolが通常の `--mcp-stdio` を使うことを固定し、撤去済みの世代取得Processを現役の終了確認へ数えない。限定試験の成功を実AI・Docker・全体回帰の成立へ一般化しない。

## Task参照検査の局所化

PRL-UT-006のTask validation試験で、候補・回復・結果のnullable参照を同じ私有文法へ統合しても、null・非空・512文字境界・固定文字集合を変更しないことを確認する。必須参照はnullを拒否する。既存Task状態・Queue・回復候補・保存codecの全assertと公開集合を維持し、参照文法の受理を実在・回復許可・保存成功と扱わない。

## 受付済み計画のexact参照再利用

PRL-UT-014は内部受付の製品宣言を使い、公開要求に含まれる元計画と同内容の別Objectを受付で検査・独立捕捉し、同じ凍結済みrequest.planだけを内部実行へ渡すことを確認する。範囲外・getter・Proxy・null・Errorを含む不正な計画は内部実行へ渡さず、依存へ計画を重複して搬送しない。PRL-IT-005は既存の範囲外計画と未知field／accessor／Proxyの二試験に限定し、自己生成RepositoryでProject保存・Task Effectがないことと終了清掃を確認する。実保存の全正常経路・実AI・Docker・全体回帰の成功へ一般化しない。

## Task引渡し・開始観測のモデルOwner接続 — 2026-11-18

PRL-UT-006の既存EM snapshot-typesで、引渡し準備・開始観測を元世代、Task、Attempt、Operation及び直前phaseへ結合し、拒否理由・元値不変・generation＋1・選定参照保持を確認する。他Owner試験の前提は既知状態fixtureで用意し、製品の可否判定をfixtureの成功から主張しない。PRL-IT-005の自己所有Repositoryで3遷移の保存、直後状態だけの再送とbytes／世代不変、別ID・後続phaseでの再送拒否、既存要求結合を確認する。

PRL-IT-012では通常実行、引渡し準備保存後の取消、開始観測保存後のmetadata不正を対象にする。通知受理集合へ追加するのは保存・metadata捕捉成功後だけとし、保存済みphaseと通知受理を同一視しない。不明結果は同じ元回復IDで終端保存し、終端保存又はQueue／Lease後処理が不明でもID・義務・再起動必要性を返却から落とさない。実AI・Docker及び129 Operation長時間ケースの再実行は本単位に含めない。

## 初期Project生成のモデルOwner接続 — 2026-11-18

当時は旧Project初期生成と単一保存でのQueue同時作成を検証した。旧ProjectのOwner、固定選定、規模、初期値、Queue再送を確認する入口とその専用試験は撤去した。現在の保存成功・認可の根拠に、この結果は使わない。

現行の定義作成は、不正な対象・アクセサー・Proxyを処置前に拒否し、リポジトリ外のパス、存在しない依存、循環を許可しない。受入条件の本文はパスに変換せず、正規の読み書き対象とは別の本文として確定ファイルに保存されることを `work-admission.contract.test.ts` で確認する。初回準備の中断と、受け付けた同じ試行の再送も現行の試験で確認する。

## 開始候補と予約の同一モデルOwner — 2026-11-18

当時の単一保存の開始候補と予約は退役した。現行の受付・引渡しと終端は、分割保存の対象試行、同じ回復参照、対象別の排他で確認する。

現行の試行引渡しでは、依存を満たしたTaskだけが進み、同じ作業領域で試行が競合しても二重に引き渡さず、回収が不明な元の実行枠を解放しないことを確認する。一方の作業領域で取出しが止まっても、別の作業領域の試行は進められる。旧方式の固定並列枠・Path／Conflict Key・親子Pathによる開始候補選定は現行の検証条件ではない。Coordinator側は引渡し後の状態遷移と表示・搬送の検証を保持する。

当時のPRL-IT-005は初回保存の同じ新品Rootで、保存Stateと非永続の開始候補のProject／世代相関、予約のgeneration＋1、古い世代・予約済みTaskの拒否と保存bytes不変を確認した。CoのPPR-UT-006は同版の開始候補を表示へ搬送し、欠測や別世代を待機へ補完しないことを確かめた。有限Executor結合では、予約保存後だけHandoffと実行へ進む条件を維持した。実AI・Docker・全体回帰の成立とは区別する。当時のPRL-IT-012は二Taskの直列進行と、初回読取り・予約・引渡し・開始観測・終端保存の候補搬送不正を対照した。確認済み候補の再捕捉省略を、保存結果が異なる境界の照合省略とは扱わなかった。

当時の候補metadata由来の停止は、初回・recovering／settled保存後・最終読取りでも既知の元回復ID・種別・Process再起動必要性を維持する。PRL-UT-014の有限Source接続とMCP搬送で、公開Promiseへの例外漏出なし、projection null、unknown、清掃未確認、手動確認必要、元ID集合一致、停止後の追加Effectなしを確認する。未解決状態にIDがない場合も成功へ補完しない。分割保存の試行・Objective進捗の照会では、認可済みの正本を読み、別の試行を返さず、不存在と観測不能を区別する。旧スナップショットの状態照会は検証対象から除く。

## 履歴・退役の完成操作への直接接続 — 2026-11-18

PRL-IT-012の既存実保存試験で、参照中の採用結果の保持、Queueの終了と実行IDの保持、再送時不変、通常Task Lease証拠の退役を確認する。Coordinatorの履歴・退役専用転送Sourceは撤去し、EM完成操作へ渡すRoot確認・保持設定の初回取得とfresh確認・一呼出し一時刻・理由・保存順序を維持する。WorkbenchのERB-IT-021では既存清掃判断のSourceを有限代役で評価し、Root不明・設定欠測・設定変更は清掃不可、固定時刻と設定再確認の引数を照合する。新しい試験IDは追加せず、実AI・Dockerや実検証Scriptの成功を主張しない。

## 実ObjectiveからMCP結果への搬送試験Owner — 2026-11-14

PRL-IT-012の実Objective受付からWorkspace観測のMCP投影までの一試験は、MCPのruntime-activity-adapter ITへ移す。元のCo受付・実Git／保存・有限Provider・開始通知・全assertとQueue／HEAD確認を維持し、共通準備はCoの既存workspace-surface fixtureを利用する。Coの業務試験では同じfixtureを引き続き使い、下位からMCP Parserを読まない。今回生成したRootの清掃・不存在確認を必須とし、既存保持物は対象にしない。正式項目の成功状態や実AI／Dockerの評価は変更しない。

## 公開入口のSource配線検査Owner — 2026-11-14

PRL-IT-012の公開Root自己迂回拒否はCoordinatorのpublic-owner-boundary、利用側からの直接接続はWorkbenchのexecution-activity-source ITとMCPのruntime-activity-adapter ITが所有する。元のRoot三assert・利用側各一assertと変異負例を維持し、Source配線だけの成功から実行時認可・Transport疎通・Reader終了を推定しない。新しい正式項目や全体Passは追加しない。

## 未接続Temporary Operationの退役 — 2026-11-12

旧署名準備の未接続Temporary Operationは実装・専用試験ごと退役した。当時確認したpurpose513文字／allowedContent65件は現行の自動試験対象に含めない。他の現役State・Task・候補保存の検証義務は変更しない。現行の保存・回復の検証定義は[QA-000008](../QA-000008/quality_definition.md#分割保存の観測更新回復)を参照する。旧一時操作の退役判断は[当時の変更記録](../../../99_Roadmap/Changes/CHG-000082/change.md#未接続temporary-operationの退役--2026-11-12)に残し、退役を正式項目全体の成功・免除へ読み替えない。

## 実行モデルの24 Source配置への追従 — 2026-11-12

既存のState／History／Decision／Task／Attempt／Workspaceの検査・保存・終了・回復項目を、各モデルのcrud／validation／typesとstorage/store／lockへ対応付ける。正式項目のID・評価を移動だけで変更しない。Source抽出・私有import・故障注入を新Ownerへ接続し、Stateの短命Mapと一回使用Protocolを同じ実体で確認する。旧PathのWrapperや試験用のRoot公開を追加せず、機密検査はCoordinatorの送信境界試験で確認する。

保存先・Schema・Hash・Identity・Lock・CAS・現在性確認・保持条件・部分Effect／Cleanup・回復参照は維持する。EM既存32 Suiteと影響する利用側の限定結果は変更Evidenceへ記録し、全体回帰・実AI／Docker・過去保持物の成立を主張しない。

## 内部要求・結果・検証Toolの残存量制約撤去 — 2026-11-12

単発Task内部APIの旧Prompt32,000文字・AllowedPath1,024件、Advice公開DTOの100項目／100参照／参照512・本文32,000文字、開発受付JSON64KiBとAdvice準備の各旧量境界を超える有効入力を対照する。外側の元回復ID129件以上と検証記録17件以上を末尾まで保持し、末尾不正は元IDの保全・不完全判定と区別する。Timeline31件、計測設定128KiB、LCOV32MiB、追跡Reader8MiB・相対Path512の内容側制限も同契約で追従する。

型・非空・閉Schema・相関／一意性・Path／Secret・選定・一回consumeと認可／通知／取消・Cleanupは維持する。Session100、Authority／Origin、Root全長、HTTP／MCP／CLI入力、子Process出力、固定Fake Profile・Turn／試行／期限は別枠として変更しない。限定局所・模擬境界と実Git等を区別し、実AI／Docker・全体回帰・過去保持物は操作しない。

## Task準備・Provider入力・結果診断の容量追従

既存PRL-UT-014と準備／Plan契約で、8KiB超objective、17件・各1KiB超の受入条件、128KiB超Prompt／Provider入力、65件Reviewer診断を受理する対照を確認する。Packet相関・正の安全整数・分類合計・Task実条件数・Secret／Path・Role／Authority不正は引き続き拒否する。ADのTask／Advice結果とWorkbench Owner Artifactの全量搬送は各Ownerの限定試験へ接続し、Transport／Process出力上限・Timeout・実行回数は別契約として維持する。CodexのSource SchemaとImage準備入力Hashを非Docker契約で照合し、実Imageの更新・実AIの成功とは扱わない。

## 回復・受領情報の後段容量拒否撤去

既存Task Adapter・状態遷移・受領保存・Cleanup適格性・MCP結果・回復投影では、129件の回復ID／義務／引渡し／終端／受領を扱う契約を確認する。正常集合の末尾まで保持し、129番目の不正世代・不正Hashや重複・未参照・能力不一致・未清掃を拒否する。実処置や資源不存在を配列の大きさから推定しない。

分割保存の個別試行では、終了または回収が不明なら元の起動世代・実行枠・回復参照を保全し、試行照会に終端結果を出さない。旧単発結果に257件の回復IDを配列で載せる形式は、現行の個別試行結果の検証対象としない。

検証Readerと複数結果の集約は、257件の正規回復IDを切り詰めず保持し、量だけで曖昧としない。不正値・単数／複数の相関差・重複を不明として残す。実AI・Dockerを使わず、実保存・模擬依存・実Source宣言の局所評価を区別して結果を記録する。全体QA・E2Eの成功とはしない。

## 保存前のモデル件数・本文容量制限の撤去

当時は単一Projectの129 Objective／1,025 Taskなどの集約を検証した。現在の定義にはこの旧集約を使わない。現行の実保存では、Task・Objectiveの受入条件130件と、Taskの許可パス130件を長い値も含めて確定ファイルから直接確認する。記録全体の容量は、分割保存で16 MiB超の正常な本文を書き込んで読み戻せることを別に確認する。重複、未参照の値、相関不正、本文不正、競合の検査と容量は区別する。

候補selection1,001件・関連CHG101件・長Pathは実Source検査とDomain捕捉、64MiB超Fileと4,097文字Commitは実Gitで確認する。大量selectionの全Git発行と局所入力検査、制限環境のfixture生成失敗と製品判定は区別する。現行のファイル読取り試験は`file-snapshot`として台帳に接続し、過去Evidenceの名前や安定Context IDは変更しない。正式項目全体のPassへ合算せず、実施結果と未実施範囲はCHG-000082へ残す。全体回帰・実AI・Docker・過去保持物はこの局所確認の対象外。

## 内部保存と診断表示の容量制限撤去

Domainの内部State・履歴の16MiB、AI選択設定1MiB、通信設定16KiB、Blocker／Decision蓄積4,096件・技術記録64件による独自拒否を撤去する。不正Schema・UTF-8・相関差・Lock／Revision競合の拒否は維持する。単一保存Stateの16 MiB境界の直前・一致・超過は容量制限撤去時に確認した結果であり、同じ旧形式の試験は維持しない。現行の分割記録は、`work-handoff.contract.test.ts` の共通Codecの試験で16 MiB超の保存・再読取りと、元版が異なる更新の拒否を確認する。Readerの容量引数・旧公開上限定数や互換別名は残さない。実体の多重照合そのものの簡素化は別扱いとする。

Source診断・表示の独自容量／取得件数／切詰めを撤去した対照を既存ERB-IT-004、RFD-IT-005／008へ接続する。この先行段階ではHTTP・MCP・CLIの受信、Git Object展開・再帰深度、子Process出力上限を変更しなかった。全体回帰・実AI・Docker・過去保持物は対象外。

## Git Object取得の独自容量・展開制限撤去

後続の人間判断に基づき、Git Object Readerの容量・File数・Pack数・Path byte数・再帰深度の独自拒否を撤去する。旧64KiB／64MiB超の全量読取り、深いTree／Deltaと共有subtreeを既存RFD-IT-008／012へ接続し、Hash・宣言サイズ・checksum・不正参照・mode・Path・Link・Secret検知等の拒否は維持する。OFS自己参照とTree／REF循環の検査を容量制限で代用しない。HTTP・MCP・CLI受信量と子Process出力・Timeoutは不変更。Pack512MiB超・Index96MiB超の巨大実境界、全体回帰・実AI・Docker・過去保持物はこの限定確認では未実施とする。メモリ不足等でRuntime／OSが終了する場合の結果返却は保証しない。正式項目全体のPassとは分離し、実測結果はCHG-000082へ記録する。

## Coordinator借用Treeの独自容量・件数制限撤去

既存RFD-IT-013へ、実File64MiB超・70段／全Path1,024byte超、整合したFilesystem代役による20,002 File・合計256MiB超の全量観測とdescriptor終了を接続する。大量条件は本番のGit選択本文と有限なVC応答で全件を選択し、実File読取り本文と実descriptorの代役で全byte読取り・終了を確認する。File数倍の実Git起動や旧Inventoryの復元は行わず、大量条件の局所成立を実Commit成立とは表示しない。借用Workspaceの実Git試験では一つの追跡ファイルを編集し、Direct／Isolatedの開始時点の未確定変更、通常・失敗時の変更結果の搬送、元作業領域とGit参照の維持を確認する。旧1,000／1,001変更の実Git反復は通常回帰の義務とせず、大量Pathの選択と結果の全量保持はそれぞれの局所試験で確認する。別の実Git確認では少数変更の候補生成、許可Path65件とReviewerの1MiB超本文取得を確認し、Reviewerの256File超は準備側の試験で確認する。開始固定Commitは元HEADとOIDを同一視せず、内容同一と候補のexact基準を別々に確認する。Git一覧に残るtracked削除はFile読取りの明示削除Selectionへ接続し、基準にも現在にも存在しないPathと区別する。PRL-UT-014では実準備宣言・要求捕捉の後段検査へ同じPath集合とReviewer内容を渡し、Hash・総byte数・文法・Accessor不正を拒否する。Domain保存値の既存CPR-UT-009では終了観測と候補lastResultの1,001 Path・長Pathの保持を反証する。Link・実体変更・未知Capability・内容差・Secret・清掃不明の既存負例は維持する。試験Rootの清掃は自己生成Hostを全件逆順に処置し、失敗を集約・保全して全確認後だけRootを削除する。受信制限、署名予算、子Process出力／Timeoutは対象外。Runtime／OSの限界と致命的OOM等の結果返却非保証を明記し、局所成功を全体回帰・実AI／Docker E2E・正式項目全体のPassへ拡張しない。

## 判断・阻害条件・履歴の統合候補 — 実装中

### 判断の回答・適用と再入場

現行の継続判断は同じTaskの停止中の試行に、成果受入の判断は終了した同じObjectiveの調停に対応させる。要求した本人だけが判断を照会・回答でき、対象が異なる要求、不正入力、別主体の回答を拒否する。回答の保存だけでは試行・作業領域の待ち行列を変更しない。

PRL-IT-014では、回答ファイルの置換直後に応答が失われても、その判断IDで確定済みの回答を確認する。同一回答の再送は元の結果を返し、異なる回答の再送・別主体は拒否する。判断ファイルの置換が合計1回であり、判断ディレクトリに同じ判断の1ファイルだけが残ること、対象Taskと待ち行列の本文が変わらないこと、ロックが解放されることを確認する。

継続の適用前に元の試行と起動世代を照合する。適用の保存・引渡しが不明なら、新しい試行を作らず元の回復参照を返す。成果受入では、現在の条件と同じ調停で完了したTaskの根拠を照合し、同じ判断の再適用で成果を重複更新しない。REST・MCPの状態照会と現在認可は公開契約の試験で確認する。実保存の試験は実AI・Dockerの結果を代替しない。

判断が停滞していても、技術回復は許可された同じ元の対象だけを扱う。判断の履歴とは独立して、途中記録・回復ID・実行枠の保全を確認する。

継続判断・成果受入は、同じ停止試行、回答者、元の調停の根拠、再送と閉鎖を照合する。保存準備は現行の定義操作を使い、判断試験のためだけに別の保存入口を用意しない。

## 終了記録の改訂と前版相関 — 2026-11-11

既存PRL-UT-006へ、正常終端の候補がCleanup有無にかかわらず読取り元から一改訂だけ進む確認を接続する。資源未受領／記録あり、元版Hash差・同一改訂、Provider開始済み・外部送信不明・未受領Snapshotの混入・観測不明を反証する。安全条件不成立では候補保存0、保存拒否・解放不明では元の拒否・回復参照を保持する。対象はDomain自身のruntime-transitions UTとattempt/settlementであり、物理CASと保存後の確認はQA-000006の既存保存ITに分ける。正式項目・判定条件の追加や緩和はしない。

## 長期Leaseの共通Lock接続

PRL-IT-012の既存取得・解放・Owner喪失回復に、wx Fileへの接続と二回復者の反証を追加する。新Local IDや正式Pass数は増やさない。対象は[長期Lease設計](../../../06_Architecture/Details/coordinator/01_Architecture.md#long-lease-common-lock)とDomainのfresh候補・短期保存境界である。

取得途中の実Process停止、confirm失敗、内容／実体／親差、通常解放・二重解放、close／削除／保存不明を同じ元回復IDへ結合する。唯一の未確定取得Intentからの回復は、取得前不存在・Owner明示不在・世代・固定親・bounded通常単一Link File・stat＋元内容Hashの再照合を全て成立条件とする。条件不足や旧Directoryは削除0。同期回収false／throw／Promise・不存在不明は成功保存しない。

同じIntentを観測した回復AとBを交錯させ、A回収後に新Ownerを取得してから遅延Bを再入場させる。Bの物理処置0、新OwnerのFile bytes・世代不変、元Queue／終了証拠のfresh不一致を観測する。回収後の保存不明はIntentを残し再取得を拒否する。既存の実Process取得競合試験と、決定的な割込み点の結合試験を区別する。fixture所有Rootだけを回収し、全体回帰・実AI／Docker・過去保持物は操作しない。Source・限定実行・独立レビューの結果は変更記録へ接続する。

### Core公開入口の分離確認 — 2026-10-28

現行の初回準備は、未初期化と観測不能を区別する。Directの配置確定が中断した場合は、途中版を保持し、通常受付の再送では上書きせず、同じ途中版を明示回復した後に通常受付を続ける。

`PRL-IT-012`ではCoordinator／ExecutorのModule解決を拒否した実子ProcessからMCPとWorkbenchのPackage Rootを読み、正式Factory／HTTPを通して初期化・定義CRUD・保存・再読取り・古いCAS拒否を確認する。MCPの既存同期結果Inspectorも同条件で同期呼出しし、単体Toolだけの読込み成功で上位入口の成立を代用しない。Automation区画の非対象保全と保存不明は既存Domain実保存シナリオで別に確認する。

公開CLIの起動だけでは実行Ownerを読み込まず、認可済みの明示開始・照会・取消で既存Task Sessionへ接続する。初回読込み中の取消ではSessionを構成せず、再起動後の照会・取消は元の保存済み依頼IDを渡す。`--docs` ではWorkbenchのAI実行を構成しない。有限代役を使うbin構成試験と、実HTTP／実保存試験を別の根拠とする。共有接続の動的読込み待機中の失効・Root差・取消では、Policy又はWorkspaceの実観測前に停止する。定義POSTの有限搬送上限は既存48MiB＋16KiBを維持し、Domain内部保存上限とは独立させる。HTTP上限超・不正Token・閉入力違反では保存Effect零を確認する。

これらの結果は変更計画へ記録し、Executor単独・全結合実AI・保存先の実データ移行又はQA項目全体の合格へ拡張しない。

MCPの配布Launcherも同じModule拒否条件で実起動し、単体stdioで実行系Toolの列挙と一般定義の保存・再読取り・CAS・対象ID不一致を確認する。単体のHTTP待受は、拒否hook下でHTTP APIが利用でき、MCPを公開しないことを確認する。実行Ownerの欠測は当該Toolの固定エラーであり、待受けや一般定義の操作は停止させない。不正なNode版と旧MCPフラグは起動前拒否として反証する。Transportの合成Tokenは本番Credentialではなく、Domainの認可・OS本人証明と同一視しない。

共有MCPの実行対象・本人・公開前認可の照合は、QA-000009の `EST-IT-010` で確認する。

## Runtime Domainの追加シナリオ — 2026-10-27

Caller Task Graphの[公開入力契約](../../../06_Architecture/Details/execution-model/01_Architecture.md#public-api)を既存PRL-IT-012／013とPRL-ST-001の下位シナリオへ接続する。すべてNot Run。新しいLocal Itemや結果件数は発行しない。

| 反証する条件 | 必要な観測／Oracle |
|---|---|
| Task A→Bの依存とTask固有指示・条件・Path | Fake Executorの入力と順序、Task別Review入力を比較する。global objective／Objective条件で欠測補完されない |
| taskInputsの欠落・重複・余分、Task定義の重複・孤立・循環 | 受付／Provider Effect前に拒否。明示された拒否段階と件数、既存正本不変を観測 |
| 書込み範囲外・読取り範囲外・Path境界／不正入力 | read/writeそれぞれの既存正規化・包含検査を通ること、指示文字列で権限が拡大しないこと |
| 同IDで指示・条件・依存・宣言順だけ変更 | Planと全Task入力を含む受付Hashの不一致、AI再実行0、既存状態・元参照保全 |
| 全体128KiB等のTransport量・要素数・文字数境界 | 現行上限を維持。Task数に応じた自動緩和・切り捨て・別Store退避なし |
| Owner喪失後にHashだけ残存、新Task指示欠測 | 本文復元・自動再開・指示生成0。停止前に完了したTaskやunknown・未解決参照を巻き戻さない |
| CLI／MCP等の旧形式・新形式・取消／応答喪失 | 新版の閉じた入力、既存同ID照会・取消・exact回復参照。互換包装や再POSTによる自動再送なし |

Task実行／Review条件、Objectiveの集約受入条件、実行全体のMilestone条件は別のOracleで確認する。Task成功から上位acceptや文書更新を自動生成しない。Mapだけで実保存・Process終了・実AIを成立扱いにせず、各既存QA Ownerの必要な実境界へ接続する。

文書のMilestone／Roadmap／WBSと実行状態の[用途境界](../../../06_Architecture/Details/execution-model/01_Architecture.md#model-boundary)を既存PRL-IT-008／012へ接続する。Objectiveの成果受入やTaskの完了だけで文書の進捗・正式受入を変更しないこと、Callerが明示した文書処理以外の文書更新を発行しないことを負例とする。小・中規模Taskの分解済み入力はCallerの責務であり、自動文書解析・WBS生成・同期を新しい完了条件にしない。現行公開入口の1 Objective＋1 Task包装と目標のTask Graph搬送を区別し、後者はNot Run。値・APIの移管が文書管理の別正本を作らないことを確認する。

[API・状態境界の引渡し](../../../06_Architecture/Details/execution-model/01_Architecture.md#verification)を既存項目の下位シナリオとして受け取る。新しいLocal Itemを発行せず、旧Passを継承しない。以下はすべてNot Run。

| 既存項目 | 対象／正常条件と反証 | 観測・終了条件 |
|---|---|---|
| PRL-IT-012、PRL-ST-001 | Coordinatorを読込み不能にしてDomain／MCP／WBのPlan・Task・判断・設定の許可されたCRUDと再読。Coreから暗黙実行・Provider認証・Docker呼出しを反証 | 実module閉包、公開結果、外部呼出し件数、Server／子Process終了・試験Root回収。単なるoptional引数や未起動だけでは合格にしない |
| PRL-UT-006、PRL-IT-012 | 全体改訂／Hashと対象定義Hashを別々に不一致にし、定義編集・削除・判断を拒否。技術field混入、別対象同本文、参照中の定義変更を反証 | before／after全区画、対象Hash、拒否理由。非対象・Automation・受領・元unknown参照が不変 |
| PRL-IT-012 | 検証済みRootだけ有効、内容権限失効、処置直前／返却前失効、偽Context、Catalog偽造・未照合 | 認可確認位置、値の非開示、出版発行0又は元unknown、固定選定不変。生出力・資格を記録しない |
| PRL-UT-006、PRL-IT-013 | 五種Context・初期化・履歴の正規順序、一回消費、偽造・再使用・Owner失効・別種類を反証 | 元Ownerの各I/O前後確認、失敗後も再使用不可、同じexact回復参照。保存から技術終了を推定しない |
| PRL-IT-013 | Domainへ移した固定ファイルI/Oの同名置換・既観測消失・nlink・過大・不正名、Owner前後失効、open／write／fsync／close故障、読戻し不成立 | 同じ実体Mapと動的境界照合、open前のEffect記録、例外伝播、失敗後の残存保持を合成Filesystemで確認。低水準I/O成功をWriter全面移管・Core CRUD完成としない |

既存判断・根拠ID・受入の接続確認は同正本§4.1へ記録した。既存属性で進め、新しい非管理完了API・状態を追加しない。PRL-IT-008の既存6件は今回成功したが、元のMap結合に限り、新Domain・実保存・Surface接続はNot Run。根拠IDだけでTask完了・cleanupを生成できない負例は維持する。保存先は未有効。外部AI・Docker実境界・保持物は今回の文書反映に含めない。

## 検証HTTP子の診断追加（ERB-IT-021）

正常応答・終了0でもstderr警告があれば既存どおり拒否し、最初のProcess故障段階、終了値、固定Signal分類、警告バイト数、終了要求の有無だけを保持する。後続のpipe故障・終了通知による一次段階の上書き、終了要求から終了確認への昇格、不正frame・未知診断fieldの受理、生出力・秘密値の搬送を反証する。HTTP15秒・親監視20秒・終了確認2秒は維持し、通常完了・切断・期限・同ID取消・回復参照の保持を既存結合試験で確認する。検証Toolの成功を実Provider E2E成立へ換算しない。

## 公開操作・Objective再設計の検証再開 — 2026-10-24

[今回の設計方針](../../../06_Architecture/Details/coordinator/03_Task_Architecture.md#公開操作とobjectiveの再設計方針--2026-10-24)と[実施段階](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md)に従い、内部構造と公開契約の検証を分ける。Objective六Sourceの連続回帰64件と直接回帰・限定独立確認は同計画§9、本番`public-*`撤去後の境界・利用側・独立確認は§10へ接続する。後続のWorkspace／品質受入結合36件も成功。新設定本番接続の全体完了へ拡張しない。新API・CLI・認証・設定の本番切替の試験実績は未取得とする。旧Sourceの成功を新方式の結果へ換算しない。

| 単位 | 維持・確認する検証義務 |
|---|---|
| Objective六Source | `PRL-IT-012`の型専用・純粋依存閉包と実Owner、`PRL-IT-005/013`の受付・重複拒否・保存・回復接続、既存Task遷移。要求拒否、実行集合・結果の相関、取消、Owner喪失、再入場と応答喪失を維持 |
| 保存凍結 | 同一Symbolのimport先追従以外の六Source本文差分0。Schema・CAS・排他・受付世代・履歴・受領・整理順を変えない。型移動だけで公開APIの意味を変えない |
| `public-*`撤去と正式API | CLI／MCP／Workbench、利用側閉包、公開値・型、認証主体・Root・Revision・同意を全数追従。内部deep import・旧Path barrel・二重判断で置換しない |
| CLI変更 | `PRL-ST-001`等の公開入力・終了結果と既存取消試験。新しい対象→操作文法と余分引数拒否、TTY／JSON、bounded stdinと秘密入力の分離、取消join、回復参照を維持 |
| 後続認証・AI選択 | QA-000006／009等の外部境界OwnerとAI Adapterの既存Profile・Catalog検証へ接続し、新Schema・新しいProvider loginの必要な項目を確定してから実装。未対応拒否だけで新Capability完成としない |

不足する情報、観測不能、未知Model／分類、設定競合、Home不明、cleanup不明は成功・不存在へ丸めない。実AI・実認証・実Docker等は別承認の検証として区別する。②のAI再試行と保持物の観測／操作は行わない。


独立評価器・旧署名・旧codec専用の開発義務は撤去した。通常実行・保存・共通Lock・回復は既存Ownerの契約で維持する。具体的な残存確認はQA-000010に従い、旧方式の本文・試験を残さない。

## Task受付と引渡しの検証

[Task受付と実行開始の境界](../../../06_Architecture/Details/coordinator/03_Task_Architecture.md#task-acceptance-execution-boundary)に従い、`work-admission.contract.test.ts` と `work-handoff.contract.test.ts` で、受付確定、元の試行への引渡し、別作業領域への非波及、取消と終端を分けて確認する。受付や引渡しの結果が不明な場合は元の参照を保ち、別の試行の開始・完了に読み替えない。

公開境界では、受付・応答の状態と同じTask・試行の照会を対応付け、通信の切断を試行への明示取消や自動再送と混同しない。代役で確認した受付・取消・回復から、実AIの起動、外部処理の成立、回収完了を推定しない。

## 分割保存と技術回復の検証

過去の単一保存、受領待ち、配送の終了記録を対象にした条件と結果は[当時の統合計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#375-保存統合bの最終確認)に残す。現行の試行・実行枠・判断・技術記録の検証には、その試験結果を流用しない。

| 境界 | 反証と観測 |
|---|---|
| 定義・途中版 | 実ファイルで開けない途中版・部分書込み・確定失敗・置換後の応答喪失を分ける。確定版と別の記録を保全し、同じ書込みが不明なら回復参照を保持する。残った途中版を再送で上書きしない。[受付・保存](../../../40_Develop/execution-model/tests/integration/work-admission.contract.test.ts) |
| 引渡し・取消・排他 | 同じ作業領域への二重引渡し、古い取消による新しい試行の変更、解放未確認を成功にすることを反証する。解放と回復記録の保存がともに不明なら元の短期ロックを保全する。[実行枠](../../../40_Develop/execution-model/tests/integration/work-handoff.contract.test.ts) |
| 判断の回答と適用 | 回答の確定と試行への処置を区別する。異なる対象・停止世代では適用せず、回答の応答喪失は同じ確定結果を返す。適用開始の保存が不明なら処置せず、待機行列の反映が不明なら同じ回復参照を保ち再処置しない。[判断を含む受付](../../../40_Develop/execution-model/tests/integration/work-admission.contract.test.ts) |
| 起動・段階・回収 | 同じ試行の開始、段階完了、Process終了、資源の回収、試行の終端保存、実行枠の解放を別々に観測する。実行を再発行せず、同じ参照で処置する。技術操作や試行の記録の欠測から回収を推定しない。[試行と取消](../../../40_Develop/coordinator/tests/integration/work-attempt-execution.contract.test.ts)、[公開回復](../../../40_Develop/coordinator/tests/system/recovery-matrix.contract.test.ts) |
| 公開入口と中断 | HTTP・MCPで受付と完了を区別し、CLIは元の試行の結果を待って取消する。規格外の入力を処置前に止め、公開結果の再取得と新規実行を区別する。[CLIの終了と取消](../../../40_Develop/coordinator/tests/integration/task-cli-cancellation.contract.test.ts)、[公開試行の並行検証](../../../40_Develop/crdd-server/tests/system/work-attempt-parallel.integration.test.ts) |

型や値の局所試験は、実ファイル・実Processの排他と再入場の試験を代替しない。代役の提供元・Dockerによる成功を、実AI・実Dockerと組み合わせた試験の結果に数えない。

## 作業領域の対象・並行実行とGitの検証

[実行先の結合と検証境界](../../../06_Architecture/Details/coordinator/04_Task_Detailed_Design.md#workspace接続の実装順序と移管先)に従い、保存・回復の対象であるリポジトリと実際に編集する作業ツリーを区別する。DirectとIsolationの両方で、先行Taskの終端と後続Taskへの引継ぎを確認し、Task完了・取消・回復で作業領域を削除したり自動でコミット・マージしたりしないことを観測する。

- 同一作業領域は二重に実行せず、別作業領域の受付・実行に妨げが波及しないことを[並行試行](../../../40_Develop/crdd-server/tests/system/work-attempt-parallel.integration.test.ts)で確認する。
- 作業領域の作成・破棄、実行枠を取れない場合の拒否、同じ破棄要求での続行、同じ対象以外を処置しないことを[作業領域の結合試験](../../../40_Develop/crdd-server/tests/integration/workspace-operation.contract.test.ts)で確認する。
- Gitマージは通常のGitの結果を観測し、Objectiveの成果受入の根拠にしない。Git単独の正常試験を、認可から操作後の状態までの上位結合試験の代替にしない。

成果物種別: Quality定義
Quality ID: `QA-000003`
検証目標: Objectiveの受付からTask実行、判断、取消、回復、結果および終了後資源までを一つのLifecycleとして確認する
主な試験段階: Unit／Integration／System／User Acceptance
状態: Canonical
維持責任者: Qual-Lab

現在入場の検証は`PRL-IT-013`で所有する。通常Readerの不在拒否を維持し、専用Readerでは同じ短期排他内の二度の明示不存在とRoot／排他生存・解放確認だけを初回入場可へ変換する。既存空領域、途中出現、不正本文、pending、未知物、Root失効と解放不明を拒否する。安定本文に別Task・未解決・配送・修復があっても入場観測では全域拒否せず、後続beginの同Home・未終端修復拒否と対にする。Task通常／開発・CLIは検査対象と同じRootを運び、結果は可否・有限理由・排他解放だけとする。旧全域在庫に由来する`CASE-RECOVERY-ADMISSION`は廃止し、現在観測不能の`CASE-OPERATOR-TRANSFER-ADMISSION`を保持する。限定試験は実Filesystemと模擬Kernel排他を区別し、実Docker・回復全体成立を主張しない。

## 1. 情報源と網羅条件

`PRL-IT-012`と`PRL-ST-001`は、旧adopt／close／after-repairと署名Root引数を未知引数として拒否し、Root解決・Writer・Process処置より先にUsage拒否へ到達することを確認する。単独・値付き・現行回復との混在両順序、Help非掲載と現行repair／retain／restart／recoverの肯定搬送を対にする。旧形式の表示はフロントAIの移行へ案内し、廃止CLIを再案内しない。旧署名chainの互換再生、実Docker再起動、認証以外のunknown終了はこの入口検証の保証に含めず、歴史Evidenceを保持する。旧Desktop記録・旧回復APIは撤去済みであり、未証明の実境界は現在Ownerの残件として区別する。

Snapshot検査の既存ヘルパーへ接続する際は、Descriptor自身の`value`を要求し、prototypeの継承値をdata propertyと誤認しないことも`PRL-UT-006`で反証する。隔離realm内で汚染を構築し、通常dataの受理・get/set未定義accessorの拒否・getter呼出し0を同時確認する。旧継承判定へ戻す変異が同じOracleを破ることを確認し、Hostのprototypeを変更しない。共有ヘルパーを使うRecordとArrayの利用側へ単体回帰を適用する。

`PRL-IT-012`の責務境界確認では、Orchestrator詳細設計のFile分類と実Source全数を照合し、未知File・重複・空の純粋集合を拒否する。純粋判定の実行時閉包、型だけの所有境界、決定論的組込みsymbolを分け、型importから値importへの変更、保存／接続処理・外部Rootへの辺、内部型Path、乱数・現在時刻・待機の追加を反証する。正常現物を同じOracleで受理したうえで各反例の固有拒否理由を確認する。結果配送型の内部実装参照を撤去しても、三状態・五項目参照・終了観測を保持し、Adapterをcastなしで型接続する。状態受理のgetter未実行・Proxy拒否・閉集合・不変Snapshotは`PRL-UT-006`の既存Oracleを維持する。この検査を実Host・Docker・公開Transport全体の成立へ昇格しない。

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
|---|---|---|---|---|
| [REQ-000002](../../../01_Discovery/Definitions/REQ-000002/requirement.md) | `req-000002.qa-000003` | Requirement Definition（成立条件・失敗・検証意図） | 外部作用（Effect）の前に範囲、送信許可、実行者と確認者が確定する。成功、失敗、取消の各終了経路で候補、プロセス、Docker等の資源状態を追跡できる。残存資源または回復義務を正常終了へ畳まず同じ実行識別情報で再入場できる。正常完了、外部送信拒否、実行途中取消、確認失敗、清掃不能を通し、各段階の決定権限、結果、残存、回復対象の識別情報を観測する | ST | `PRL-ST-004`、`PRL-ST-003` |
| [REQ-000003](../../../01_Discovery/Definitions/REQ-000003/requirement.md) | `req-000003.qa-000003` | Requirement Definition（成立条件・失敗・検証意図） | 目的から導いたタスクと関係、節目を同じプロジェクトの識別情報で追跡する。目的、受入条件、人間へ戻す判断点から、委ねる範囲と節目の完了条件を説明できる。判断待ちや競合を成功へ丸めず、人間判断を同じ一連の状態変化へ戻す。全タスクの成功だけでなく、統合結果と受入条件が成立した時だけ上位達成を表示する。中断や失敗の後は、記録された同じ目的・節目・判断点から、再試行・回復・再開のどれを行うか区別できる。分岐タスク、部分成功、競合、判断待ち、再計画、統合拒否、停止後再開を与え、上位状態と再入場点を観測する | UT／ST／UAT | `PRL-ST-004`、`PRL-UAT-002`、`PRL-UT-006` |
| [REQ-000022](../../../01_Discovery/Definitions/REQ-000022/requirement.md) | `req-000022.qa-000003` | Requirement Definition（成立条件・失敗・検証意図） | 作成時に責任者、用途、保持、清掃、回復条件を記録する。成功、失敗、取消の全終了経路で残存と削除可否を判定する。参照中、由来不明、観測不能、回復途中を削除せず明示状態で返す。全終了経路、プロセス crash、清掃再入場、参照中、由来不明、期限超過を作り、残存、回復、最終不存在を観測する | ST | `PRL-ST-004`、`PRL-ST-003` |
| [UX-000002](../../../02_UX/Definitions/UX-000002/ux_definition.md) | `ux-000002.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 実行前に誰へ何をどこまで任せるかを理解し、暗黙の範囲拡張なく仕事を委ねられる。候補結果を安心して受け取り、停止・失敗後も入力、取消、回復の選択を人間が保持できる。重要場面「外部作用（Effect）の前の委任境界」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。対象範囲の拡張、未承認決定権限および不明な実行主体を反証する | IT／ST／UAT | `PRL-ST-004`、`PRL-IT-005`、`PRL-UAT-010` |
| [UX-000003](../../../02_UX/Definitions/UX-000003/ux_definition.md) | `ux-000003.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 内部ログを読まず、実行中・待機・停止と現在必要な判断を理解できる。現在状態から、同じ処理の再試行、残存状態の回復、同じ目的・節目への再開のどれを選ぶべきか理解できる。現在状態に応じて、待つ、追加情報を入力する、取り消す、回復するのどれを行うかを人間が選べる。重要場面「応答がなく待機か停止かを判断する場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。無反応、偽の進捗、AI提供元差の誤表示、停止中の実行表示、および再試行・回復・再開を取り違える案内を反証する | ST／UAT | `PRL-UAT-002`、`PRL-ST-004` |
| [UX-000004](../../../02_UX/Definitions/UX-000004/ux_definition.md) | `ux-000004.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 失敗後に状態確認、再試行、回復および清掃を取り違えず、外部作用（Effect）の二重実行を避けて次の行動を選べる。重要場面「同じ外部作用（Effect）を再発行する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。無条件Retry、古い決定権限、AI提供元差の隠蔽および外部作用（Effect）の二重実行を反証する | IT／ST／UAT | `PRL-ST-004`、`PRL-IT-005`、`PRL-UAT-002` |
| [UX-000005](../../../02_UX/Definitions/UX-000005/ux_definition.md) | `ux-000005.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 内部タスクを逐次操作せず、目的・受入条件・統合状態から節目の完成と必要な判断を理解できる。節目が停止した場合も、受入条件と現在状態を失わず、同じ目的・節目・判断点へ再開するかを判断できる。重要場面「タスク成功と節目完成を区別する」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。タスク数や部分成功を完成へ畳む表示と、停止後に目的・受入条件・判断点を失った別の節目として再開する挙動を反証する | ST／UAT | `PRL-UAT-002`、`PRL-ST-001`、`PRL-UAT-010` |
| [UX-000021](../../../02_UX/Definitions/UX-000021/ux_definition.md) | `ux-000021.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 応答喪失後に新規実行せず、現在の利用権限で同じ依頼の状態・結果・回復義務へ戻れる。重要場面「再実行するか判断する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。再接続時の外部作用（Effect）の二重実行、古いセッションの決定権限および別依頼への誤結合を反証する | IT／ST | `PRL-ST-004`、`PRL-IT-005` |
| [UX-000022](../../../02_UX/Definitions/UX-000022/ux_definition.md) | `ux-000022.qa-000003` | UX Definition（利用者成果・重要場面・重要な失敗） | 失敗後に残存の由来・影響・再入場先を理解し、必要な回復を行って不存在まで確認できる。重要場面「削除または回復を選ぶ場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。清掃要求だけの完了表示、別処理の巻込みおよび不明状態での削除を反証する | ST／UAT | `PRL-ST-004`、`PRL-ST-003`、`PRL-UAT-002` |
| [IA-000002](../../../03_IA/Definitions/IA-000002/ia_definition.md) | `ia-000002.qa-000003` | IA Definition（情報・関係・状態・見つけ方） | 内部Taskを逐次操作せず、何をどこまで誰へ任せ、何をもって受け入れるか理解する。UX-000002: 準備中／許可待ち／実行中／停止。権限発行前後を分ける。UX-000003: 開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）。UX-000005: Task完了とObjectiveの成果受入を区別する | ST／UAT | `PRL-ST-001`、`PRL-UAT-002`、`PRL-ST-004` |
| [IA-000003](../../../03_IA/Definitions/IA-000003/ia_definition.md) | `ia-000003.qa-000003` | IA Definition（情報・関係・状態・見つけ方） | 失敗後に再接続、再試行、回復、清掃を取り違えず、二重作用を避ける。UX-000003: 開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）。UX-000004: 失敗後の作用なし／作用済み／不明、回復要／不要。UX-000021: 進行中（active）／切断（disconnected）／結果取得可能（result_available）／回復必要（recovery_required）／確定済み（settled）。UX-000022: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） | ST | `PRL-ST-004`、`PRL-ST-001`、`PRL-ST-003` |
| [UI-000002](../../../04_UI/Definitions/UI-000002/ui_definition.md) | `ui-000002.qa-000003` | UI Definition（認識・操作・Feedback・失敗表示） | 任せた範囲と進行状態を理解し、必要な時だけ判断する。UX-000002: 複数AIへ任せる範囲と権限を理解する: 外部作用（Effect）の前の委任境界: 委任状態・停止理由・回復先を行動可能に示す: 暗黙の範囲拡張や回復不能。UX-000003: 現在の実行状態と必要な判断を確認する: 応答がなく待機か停止かを判断する場面: 観測時点・停止理由・必要な判断を行動可能に示す: 古い観測や一律表示を進捗・完了と誤認する。UX-000002／IA-000002: 準備中／許可待ち／実行中／停止。権限発行前後を分ける: 目的→範囲と担い手→許可→実行。UX-000003／IA-000002: 開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）: Task→現在状態→判断要否→待機・入力・取消・回復。UX-000003／IA-000003: 開始可能（ready）／実行中（running）／入力・判断待ち（waiting）／停止（blocked）／完了（completed）／失敗（failed）: Task→現在状態→判断要否→待機・入力・取消・回復 | IT／ST／UAT | `PRL-IT-005`、`PRL-UAT-002`、`PRL-ST-001` |
| [UI-000003](../../../04_UI/Definitions/UI-000003/ui_definition.md) | `ui-000003.qa-000003` | UI Definition（認識・操作・Feedback・失敗表示） | 失敗後に同じ作用を重複させず、安全な回復方法を選べる。UX-000004: 再試行・回復・清掃の違いを理解する: 同じ外部作用（Effect）を再発行する直前: 外部作用（Effect）状態・回復対象の識別情報・終了条件を示す: 結果不明の処理を新規実行して外部作用（Effect）の二重実行を起こす。UX-000022: 残存資源の由来・保持・清掃・回復を理解する: 削除または回復を選ぶ場面: 残存・観測不能・不存在を区別する: 名前や経過時間だけで由来不明物を削除する。UX-000004／IA-000003: 失敗後の作用なし／作用済み／不明、回復要／不要: 失敗→作用状態→同じ依頼の結果→回復処置または再試行。UX-000022／IA-000003: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消。UX-000022／IA-000012: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認 | IT／ST | `PRL-ST-004`、`PRL-ST-003`、`PRL-IT-005` |
| [UI-000012](../../../04_UI/Definitions/UI-000012/ui_definition.md) | `ui-000012.qa-000003` | UI Definition（認識・操作・Feedback・失敗表示） | 必要な情報を限定して渡し、切断後も同じ仕事へ戻れる。UX-000019: 必要な情報だけを出所付きで渡す: 外部境界へ情報を出す直前: 情報源・改訂版・選択理由を保持する: 全量投入・秘密情報混入・古い仮説の現在値化。UX-000021: 切断後に同じ依頼へ戻る: 再実行するか判断する直前: 同一識別情報の照会を再実行より先に示す: Timeoutを未実行とみなし新規外部作用（Effect）を起こす。UX-000019／IA-000014: 準備済み（prepared）／送信済み（sent）／受領済み（received）／返却済み（returned）／停止（blocked）: 情報源→選択→仕事用情報一式（Context Package）→Task→結果（Result）→元の仕事。UX-000021／IA-000014: 進行中（active）／切断（disconnected）／結果取得可能（result_available）／回復必要（recovery_required）／確定済み（settled）: 再接続→同じ依頼（Request）→現在権限→状態・結果→回復義務。UX-000021／IA-000003: 進行中（active）／切断（disconnected）／結果取得可能（result_available）／回復必要（recovery_required）／確定済み（settled）: 再接続→同じ依頼（Request）→現在権限→状態・結果→回復義務 | ST／UAT | `PRL-ST-004`、`PRL-ST-001`、`PRL-UAT-002` |
| [SPEC-000002](../../../05_SPEC/Definitions/SPEC-000002/spec_definition.md) | `spec-000002.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 受理結果から実行対象・未委任判断・完了条件を一意に確認できる。境界: 委任範囲内／範囲外、判断主体一致／不一致を分け、未委任範囲を受理しない。失敗: 不足・競合・未承認範囲はEffect前に停止し、暗黙に補完しない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「受理前はEffect 0。受理後はTask作成だけを許し、Provider Effectは別状態とする」と矛盾する結果を返さない。失敗: 不足・競合・未承認範囲はEffect前に停止し、暗黙に補完しない。副作用: 受理前はEffect 0。受理後はTask作成だけを許し、Provider Effectは別状態とする。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `PRL-ST-004`、`PRL-ST-001`、`PRL-IT-005` |
| [SPEC-000003](../../../05_SPEC/Definitions/SPEC-000003/spec_definition.md) | `spec-000003.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: ready・running・waiting・blocked・completed・failedを観測根拠付きで区別する。境界: Task識別情報一致／不一致、観測済み／観測不能を分け、別Taskの状態を返さない。失敗: 観測不能や古い状態を進行中・完了へ推定しない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「読取り専用。TaskやProvider Processを変更しない」と矛盾する結果を返さない。失敗: 観測不能や古い状態を進行中・完了へ推定しない。副作用: 読取り専用。TaskやProvider Processを変更しない。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `PRL-ST-003`、`PRL-ST-001`、`PRL-IT-005` |
| [SPEC-000004](../../../05_SPEC/Definitions/SPEC-000004/spec_definition.md) | `spec-000004.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 作用不明時は新規実行せず、同じ回復対象の識別情報と許可された次の行動を返す。境界: Effectなし／成立済み／不明、回復Identity一致／曖昧を分け、不明時に再実行しない。失敗: 古い権限、曖昧な識別情報、作用不明では再発行を拒否する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「本SPECは次の行動を分類する。実際の回復Effectは別のCapability取得後に限る」と矛盾する結果を返さない。失敗: 古い権限、曖昧な識別情報、作用不明では再発行を拒否する。副作用: 本SPECは次の行動を分類する。実際の回復Effectは別のCapability取得後に限る。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `PRL-ST-004`、`PRL-IT-005`、`PRL-ST-001` |
| [SPEC-000005](../../../05_SPEC/Definitions/SPEC-000005/spec_definition.md) | `spec-000005.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 処置の発行だけで完了せず、終了後確認によって義務を解消する。境界: 対象Root／隣接Root、由来確定／不明、終了後確認済み／未確認を分ける。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0」と矛盾する結果を返さない。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。副作用: 対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | ST | `PRL-ST-004`、`PRL-ST-003` |
| [SPEC-000017](../../../05_SPEC/Definitions/SPEC-000017/spec_definition.md) | `spec-000017.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 情報搬送と実行、結果生成と結果帰還を別状態として返す。境界: Request Identity一致／不一致、接続中／切断、結果あり／未取得を分け、別依頼を再発行しない。失敗: 応答喪失を未実行とみなさず、別依頼として再発行しない。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可時だけ情報搬送または結果取得を行う。応答喪失後はProvider Effectを再発行しない」と矛盾する結果を返さない。失敗: 応答喪失を未実行とみなさず、別依頼として再発行しない。副作用: 許可時だけ情報搬送または結果取得を行う。応答喪失後はProvider Effectを再発行しない。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | ST | `PRL-ST-004`、`PRL-ST-001`、`PRL-ST-003` |
| [SPEC-000028](../../../05_SPEC/Definitions/SPEC-000028/spec_definition.md) | `spec-000028.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: exactなTaskへの取消要求後、Process終了と終了後資源を観測し、取消完了を返す。境界: Task／試行／世代／取消権限の一致と不一致を分け、別対象へ取消を発行しない。失敗: 要求受理だけを終了とみなさず、終了観測不能時は結果不明と回復義務を保持する。観測不能: 不明を取消完了へ丸めず、取消の重複発行と新規Provider作用を0に保つ。失敗: 対象Identity不一致、古い世代、権限不一致、既に確定した結果または作用状態不明では、取消を新規発行しない。副作用: 検証済みの対象Taskと試行に限り、取消要求を一度だけ発行する。Providerの新規実行、別Taskの変更または正本更新は行わない。終了を確認できない場合は同じRecovery Identityへ未解消義務を結び、取消要求を再発行せず回復または再確認へ戻す | ST | `PRL-ST-003`、`PRL-ST-004`、`PRL-ST-001` |
| [SPEC-000029](../../../05_SPEC/Definitions/SPEC-000029/spec_definition.md) | `spec-000029.qa-000003` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: exactな判断点へ許可された判断を記録し、同じTaskを再開可能にする。境界: Task／判断点／世代／決定権限の一致と不一致を分け、別対象へ判断を適用しない。失敗: 許可外入力や古い判断をEffect 0で拒否し、判断待ち状態を保持する。観測不能: 判断記録済みか不明な時に重複記録または新規Task作成を行わない。失敗: 古い世代、別Task、別判断点、許可外の選択肢、権限不一致または既に処置済みの判断はEffect 0で拒否する。副作用: 検証済みの判断点へ判断または入力を一度記録し、同じTaskへ再開可能通知を一度だけ渡す。新しいTaskや試行は自動作成しない。記録後に再開結果を観測できない場合は、判断を重複記録せず同じTaskの状態照会または回復へ戻す | IT／ST／UAT | `PRL-UAT-002`、`PRL-ST-004`、`PRL-IT-005` |
| [ARCH-000004](../../../06_Architecture/Definitions/ARCH-000004/architecture_definition.md) | `arch-000004.qa-000003` | Architecture Definition（責務・境界・状態・故障） | 委任、状態照会、再試行／回復選別、清掃、引継ぎを同じRequest／Task／Recovery Identityへ結ぶ。ただし受付、実行、Recovery、清掃は独立した状態機械と終了条件を持つ。所有する責務: Objective／Task受付、Project-level状態、判断待ち、取消、Recovery義務、再入場、結果。所有しない責務: Provider選定、OS操作、Transport、人間の採用判断。主な外部境界: Coordinator Execution Port、状態Store、人間判断。SPEC-000002: 不足・競合・未承認範囲はEffect前に停止し、暗黙に補完しない。Effect: 受理前はEffect 0。受理後はTask作成だけを許し、Provider Effectは別状態とする。SPEC-000003: 観測不能や古い状態を進行中・完了へ推定しない。Effect: 読取り専用。TaskやProvider Processを変更しない。SPEC-000004: 古い権限、曖昧な識別情報、作用不明では再発行を拒否する。Effect: 本SPECは次の行動を分類する。実際の回復Effectは別のCapability取得後に限る。SPEC-000005: 由来不明、参照中、観測不能は削除せず、義務を保持する。Effect: 対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0。SPEC-000017: 応答喪失を未実行とみなさず、別依頼として再発行しない。Effect: 許可時だけ情報搬送または結果取得を行う。応答喪失後はProvider Effectを再発行しない。SPEC-000028: 取消要求の受理を終了とみなさず、競合完了と終了観測不能を区別する。Effect: exactなTask／Attemptへ取消を一度だけ発行し、新規Provider実行は0。SPEC-000029: 古い世代、別判断点、重複または競合を成功へ丸めない。Effect: 判断を一度記録して同じTaskへ再開可能通知を渡し、新規Task／Attemptは作らない。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | ST | `PRL-ST-004`、`PRL-ST-001`、`PRL-ST-003` |
| [ARCH-000005](../../../06_Architecture/Definitions/ARCH-000005/architecture_definition.md) | `arch-000005.qa-000003` | Architecture Definition（責務・境界・状態・故障） | Objectiveの受入、差戻し、判断待ちを、検証済みProject・対象・世代・判断Authorityへ一度だけ記録する。読取り投影、Task完了、Provider結果または下位状態から上位受入を推定しない。所有する責務: 公開判断操作、Decision記録、競合・重複・古い世代の拒否。所有しない責務: Task作成、Provider Effect、Projection生成、受入結果の自動決定。主な外部境界: Project運営者、Coordinator、Execution ModelのState Writer。SPEC-000002だけが限定した記録Effectへ到達し、SPEC-000006／SPEC-000007の読取り要求からは到達できない | UT／IT／ST／UAT | `PRL-UT-007`、`PRL-IT-008`、`PRL-ST-009`、`PRL-UAT-010` |
### Architecture詳細設計入力

| 詳細設計領域 | 受け取る成立条件 |
|---|---|
| [coordinator](../../../06_Architecture/Details/coordinator/01_Architecture.md) | 実行編成、Authority、外部Effect、候補、回収・回復と[Task詳細](../../../06_Architecture/Details/coordinator/03_Task_Architecture.md)のObjective／Task、Objective受入判断、Task内判断、取消、公開結果 |

| [execution-model](../../../06_Architecture/Details/execution-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |

退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. Lifecycle

```text
[受付]
   ↓
[実行権限と対象を固定]
   ↓
[実行] → [判断待ち] → [判断返却]
   │
   ├→ [取消] → [全資源の終了観測]
   └→ [失敗分類] → [exact Recovery Identity] → [再入場] → [settlement]
   ↓
[結果]
   ↓
[資源不存在または未解決の回復義務]
```

## 3. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Required | 状態遷移、Identity、取消・回復判定 | N/A | 外部Effect前に状態機械を反証するため |
| IT | Required | Orchestrator、Execution Port、Controller、Storeの直接・隣接結合 | Related 2 Blocks | 受付・判断・取消・回復を原因層で局所化するため |
| ST | Required | 公開入口から実行・結果・回復・全資源終了まで | System/E2E | Lifecycle全体の完成を確認するため |
| UAT | Required | 利用者が判断待ち、取消、回復結果を理解して選ぶ場面 | User Acceptance | 人間の判断権限と利用者成果を含むため |

### 条件区分の適用

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
|---|---|---|---|
| 正常 | Required | PRL-ST-001、PRL-ST-009、PRL-UT-014 | 通常の成立経路を独立して確認する。 |
| 境界 | Required | PRL-UT-006、PRL-UT-007、PRL-UT-015、PRL-UAT-010、PRL-IT-011、PRL-IT-012 | 値、Authority、情報、責務または利用者判断の境界を確認する。 |
| 準正常 | Required | PRL-UAT-002、PRL-ST-003 | 継続可能な分岐、保留、観測不能または診断状態を成功へ畳まない。 |
| 異常 | Required | PRL-IT-005、PRL-IT-008 | 不正入力、故障または拒否経路を通常成功へ畳まない。 |
| 回復 | Required | PRL-ST-004、PRL-IT-013、PRL-IT-014 | 失敗・取消後に同じIdentityと義務で安全に再入場できることを確認する。 |

## 4. 検証項目

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `PRL-UT-015` | 境界 | UT | 判断・阻害条件・履歴の値契約 | Domainの要求・回答・適用・失効・退役候補と履歴codec | N/A | 対象・世代・質問・選択肢・回答・適用結果、正規／不正な元判断 | 通常回答、保留、未適用、後日適用、明示無効化、時間経過、旧期限契約、異種選択、片側更新、getter／Proxy、履歴重複・部分行を入力する | 候補全区画、元本文不変、回答／適用日時、固定拒否、イベントIDと本文 | 質問と回答理由を保持し、回答と適用を区別する。保留でBlockerを解消せず、片側更新・不正元判断・未来回答混入を拒否する | 固定候補版、入力差分、返却値、イベント本文、例外・getter評価数、Oracle結果 | 元値不変、保存・Provider・Docker Effect 0 | Automated |
| `PRL-IT-014` | 回復 | IT | 判断の回答確定通知を失った後の同一回答の照会 | 実行モデルの認可付き回答・照会→分割保存と対象ロック | Direct Boundary | 自己生成Repository、停止中の単発試行、同じ試行を指す継続判断 | 回答確定直後の通知喪失、その判断の照会、同じ回答・異なる回答・別主体の再送 | 判断ID、回答、置換回数、判断・Task・待ち行列の本文、残るファイルとロック | 同じ判断の確定済み回答を返し、最初の置換以外を発行しない。別回答・別主体を拒否する | 固定候補版、故障到達、前後の保存本文と返却値、Oracle結果 | Taskや待ち行列を変更せずロックを解放する。外部AI・Docker・過去保持物の操作0 | Automated |
| `PRL-ST-001` | 正常 | ST | Scenario／Lifecycle | 公開HTTP→Coordinator→分割保存 | System/E2E | 二Taskが依存順に進むObjective、一つの作業領域、編集とレビューの有限代役 | 公開入口から調停を始め、二試行の終端と成果受入前の状態を照会する | Objective／Task／試行／作業領域のID、各役割の開始と回収、依存順、前の編集、成果受入の状態、Gitの変化を別々に観測する | 同じ作業領域で先行Taskの変更を引き継ぐ。試行の完了をGitのコミットやマージ、Objectiveの成果受入へ昇格しない | 固定した改訂版・対象と、試行・回収・未確認範囲を保存する。機密値と生Provider出力を保存しない | 確定した試行の資源は回収され、Objectiveの成果受入は明示判断まで未成立 | Automated |
| `PRL-UAT-002` | 準正常 | UAT | Decision／Resume | 公開入口→判断待ち→人間判断→同一Task再開 | User Acceptance | 人間判断が必要な実行中Task、判断待ち状態、再開用Identity | 判断待ちまで進め、人間判断を返して再開する | PRL-UAT-002として、利用者の選択、判断理由、参照した根拠、理解できなかった項目および未判断範囲を記録する | 自動継続せず判断待ちと必要情報を返し、判断返却後だけ再開 | PRL-UAT-002、固定した参加条件と入力、利用者の選択・理由・参照根拠、未判断範囲、Oracle判定「自動継続せず判断待ちと必要情報を返し、判断返却後だけ再開」および終了後条件「一度だけsettle」を保存する | 一度だけsettle | Hybrid |
| `PRL-ST-003` | 準正常 | ST | Cancellation／Cleanup | 公開入口→Runtime→Provider・Process→資源Observer | System/E2E | 実行中Task、取消Authority、Provider・Process・資源Observer | 公開入口から取消を要求する | PRL-ST-003として、「公開入口から取消を要求する」前後の公開入口→Runtime→Provider・Process→資源Observerについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 取消要求、Provider／Process終了、結果、cleanupを別々に観測 | PRL-ST-003、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「取消要求、Provider／Process終了、結果、cleanupを別々に観測」および終了後条件「未終了資源がある間は成功にしない」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 未終了資源がある間は成功にしない | Automated |
| `PRL-ST-004` | 回復 | ST | Recovery／Fault Injection | 公開入口→Runtime→耐久Store→回復再入場 | System/E2E | Effect成立が不明になる故障点、同じTask・Recovery Identityの耐久Store | 故障を発生させ、公開入口から同じIdentityで再入場する | PRL-ST-004として、「故障を発生させ、公開入口から同じIdentityで再入場する」前後の公開入口→Runtime→耐久Store→回復再入場について、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 自動再試行せずexact Recovery Identityを最初の失敗結果から耐久記録、再入場、settlementまで保持 | PRL-ST-004、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「自動再試行せずexact Recovery Identityを最初の失敗結果から耐久記録、再入場、settlementまで保持」および終了後条件「回復義務がsettleするまで通常完了にしない」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 回復義務がsettleするまで通常完了にしない | Automated |
| `PRL-IT-005` | 異常 | IT | Contract／Authorization | Task State／Candidate Store→Authority Gate／Integration Record→Runtime | Related 2 Blocks | 別Task状態、変更済み範囲・Authority、cleanup要求だけ、正規Candidate Identity、改変・短縮Candidate Identityの各反例 | 各反例で再開、完了またはIntegration Record作成を要求する | Task／Candidate Identity、phase／state遷移、Integration Record、結果field、Effect件数、資源残存数および失敗理由を記録する | 別Identity混入、範囲拡張、未確認cleanupを理由別に拒否し、正規Candidate IdentityはConsumer独自の長さ制限で拒否・短縮・再採番せず完全に保持する | PRL-IT-005、固定した改訂版・環境・入力Identity、Integration Record、状態遷移、結果field、Effect／資源件数、Oracle判定および終了後条件を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 拒否時は追加Effect 0。正常時は完全なCandidate Identityを持つRecord一件 | Automated |
| `PRL-UT-006` | 境界 | UT | State Machine／Authority | Task状態遷移とAuthority判定 | N/A | 正常遷移、判断待ち、競合完了、古い世代、別Task Identityの各入力 | 状態更新、再開、取消、完了をそれぞれ要求する | PRL-UT-006として、「状態更新、再開、取消、完了をそれぞれ要求する」前後のTask状態遷移とAuthority判定について、入力差分、判定結果、欠落・重複・不一致および理由codeを記録する | 許可した遷移だけを返し、不正遷移を理由別に拒否する | PRL-UT-006、固定入力「正常遷移、判断待ち、競合完了、古い世代、別Task Identityの各入力」、観測した差分と理由code、Oracle判定「許可した遷移だけを返し、不正遷移を理由別に拒否する」および終了後条件「Provider・Process・Store Effect 0」を保存する | Provider・Process・Store Effect 0 | Automated |
| `PRL-UT-007` | 境界 | UT | 現行のTask・Objective・試行の入力 | 実行モデルの局所値検査 | N/A | 合成ID・定義・依存関係 | 不正ID、対象外パス、未定義の依存、循環、余剰項目を与える | 入力の捕捉結果と拒否 | 閉じた値域と対象の相関を守る | 固定候補、入力と結果の対照 | 永続書込みと外部処置なし | Automated |
| `PRL-IT-008` | 異常 | IT | 成果受入の認可と再入場 | 現行の判断操作→分割保存 | Direct Boundary | 終了したObjective、現在の受入条件、同じ調停で完了したTaskの試行 | 別主体・別試行・根拠の欠落、判定後の条件変更、保存結果不明と再送を与える | 対象判断と無関係な判断、Objective・Task・Queue本文、公開理由 | 許可された本人・対象・根拠だけを記録し、同一判断の再送で適用を繰り返さない。不明を未適用と断定しない | 固定改訂版、入力の相関、前後の記録、理由、故障到達と再観測結果 | 判断以外の変更と新しい試行の開始なし | Automated |
| `PRL-ST-009` | 正常 | ST | 明示受入・状態投影 | 公開HTTP→実行基盤→分割保存 | System/E2E | Direct／Isolation、同じObjectiveの二つの完了試行、認証済み利用者 | 成果受入を要求し、後続Taskの根拠を指定して回答・適用・再送・照会する | 判断と根拠、Objective・Task・Queue本文、GitのHEADとIndex、実行段階と代役資源 | 回答と適用を区別し、同一再送では適用済みの同じ判断を返す | 固定改訂版、前後の状態、対象ID、HTTP結果、処置と資源の観測 | 判断以外の変更0、後続起動・コミット・マージなし、代役資源の回収を確認 | Automated |
| `PRL-UAT-010` | 境界 | UAT | Acceptance／Non-inference | Project運営者によるObjectiveの成果受入 | User Acceptance | 終了したObjective、Taskの根拠、受入条件、任意のMilestone | 利用者がTask完了と成果受入を区別し、根拠を確認して判断する | 利用者の選択、判断理由、参照した根拠、理解できなかった項目および未判断範囲を記録する | 利用者がTaskの完了を受入済みと誤認せず、対象Objectiveを特定できる。Milestoneの進行状態を成果受入と混同しない | 固定した参加条件と入力、利用者の選択・理由・参照根拠・未判断範囲を保存する | 閲覧だけでは判断・Task・Git・ロードマップは変更されない | Manual |
| `PRL-IT-011` | 境界 | IT | 資源の終了・競合 | 作業領域のQueue→実行枠→試行の終端・回復 | Related 2 Blocks | 同じ作業領域の二重取出し、別作業領域にある中断試行と実行中の試行 | 別プロセスで取出しを競合させ、元の中断を回復中に別試行を完了し、未確定の回復を再送する | 各Task・試行・実行枠の世代、回復ID、Queue、終端を別々に観測する | 同一作業領域の二重取得なし。元の回復だけを確定し、別試行の終端・解放を妨げず、再送でも変更しない | 元の試行・起動世代・回復IDと両作業領域の観測結果 | 確認済みの実行枠だけを解放し、不明な終端を成功として返さない | Automated |
| `PRL-IT-012` | 境界 | IT | Application Contract／Transport | UI・CLI・MCP Adapter→Coordinator公開操作→Core | Related 2 Blocks | 同一のProject Authority、workType／choice、Core結果と、Authority追加・成功意味変更・field欠落・Reviewerへの明示choice誤伝播を含むTransport反例 | 各入口から同じ公開操作を要求し、受付で固定したExecutor／Reviewer選定をCoreへ搬送する | Adapter入力、Core入力、固定選定、Authority差分、Core結果、公開結果、Effect件数および拒否理由をTransport間で比較する | Transportは選定を再解決せず、ReviewerへExecutorの明示choiceを継承せず、Authority、成功条件または回復意味を新設しない。搬送確認と固定選定Grantの下位安全検査は別Oracleとし、搬送成功だけでGrant成立を主張しない | PRL-IT-012、Transport別入力・結果、固定選定、Authority差分、Effect件数、拒否理由およびOracle判定を保存する | 正常時は同じCore Effect一件。選定不一致・不正入力ではProvider Effect 0 | Automated |
| `PRL-IT-013` | 回復 | IT | Recovery State／Re-entry | Task／Recovery Store→再入場Application | Related 2 Blocks | 同じTask Identityの取消済み、Effect不明、cleanup未確認、回復可能状態、同じRuntime Stateに複数Recoveryが残る状態 | Recovery recordを読み同じTaskへ再入場し、複数件では選択したexact Recoveryだけを順次処置する | Task／Recovery Identity、全Inventory、対象Scope、状態、再発行Effect、終了後義務を記録する | 別Taskや新Authorityを作らず同じRecovery義務を継続し、未選択Recoveryを削除または完了化しない | Identity、Inventory差、状態遷移、Effect件数、判定 | 重複Effect 0、別Task 0、未選択Recovery変更0 | Automated |
| `PRL-UT-014` | 正常 | UT | 公開操作の意味と選定搬送 | Coordinator Objective入力・固定選定組の搬送／下位の選定境界 | N/A | 分類・明示選択の有無、十項目の選定組、未知field、動的入力と内部Path。下位の旧入力拒否・現在Operation相関反例は各既存Suiteで別評価する | Objective入力を固定し、同じ設定由来の選定組をTaskへ搬送する。下位の選定・開始・取消は各OwnerのOracleで検査する | 正規化入力、選定組、拒否理由と操作別の下位判定を、責務を混ぜず確認する | 搬送は完全な値を保持し、再選定・Authority発行を行わない。既存下位の選択・Authority・成功／回復条件は別Oracleを維持し、純粋搬送の成功から実開始・回収成立を推定しない | Transport別入力、選定の全項目・出所、旧入力拒否、下位ごとの独立結果 | 外部Effect 0 | Automated |

PRL-UT-006の状態遷移・現在Operation・Home実体・完全選定・Packet・回復相関等の現役義務は維持する。Local Source／Provider Authority／Selection Grant／Home Mount Grantと専用Store・期限の試験は退役し、撤去をPassに数えない。起動前の元管理参照と現在Operation・Provider・用途・役割・試行・Packet本文の照合は既存の開始受付で確認し、偽参照・別Operation・現在性不明を処置前に拒否する。完全選定と試行番号は計画・実行記録で保持し、人工選定ID／借戻しHashを要求しない。実Provider／全体E2Eは別の未確認範囲として保持する。

## Semantic Coverage Pilot

`PRL-ST-001`／`PRL-ST-003`／`PRL-ST-004`の実Provider検証Reportは、同exact回復操作の公開7相・Identity／世代と、同じ公開再入場結果・耐久ACK・現在終了確定を共同根拠とする。旧global Inventory空を要求・主張せず、取消や別操作の不存在へ転用しない。取消は正常完了またはProcess Tree終了を持つ同Identityの完全なProvider清掃通知を必須とし、通知欠測・Container／Network不存在未確認は検証blockedとする。公開取消結果に残るruntime_process義務とunknownは別事実であり、Provider清掃肯定やReportの検証completedから解消済みへ変更しない。Report上位のcleanup／manual／Process再起動／Effectも各公開実値を保守合成する。固定子Process・合成入力による本試験の成功を実Provider E2Eや項目全体Passへ換算しない。

この表はQuality Local Itemが検証する設計上の意味だけを正方向で宣言する。逆方向の一覧は生成し、本文の類似表現から推測しない。

| Local ID | Semantic Key |
|---|---|
| `PRL-ST-001` | `coordinator.objective-lifecycle`<br>`orchestrator.objective-task-lifecycle` |
| `PRL-ST-003` | `coordinator.cleanup-before-result` |
| `PRL-ST-004` | `coordinator.recovery-obligation`<br>`orchestrator.durable-before-effect`<br>`orchestrator.recovery-obligation` |
| `PRL-IT-005` | `coordinator.provider-effect-authority`<br>`orchestrator.task-authority-narrowing` |
| `PRL-UT-007` | `orchestrator.acceptance-decision-authority` |
| `PRL-IT-008` | `orchestrator.acceptance-decision-authority` |
| `PRL-ST-009` | `orchestrator.acceptance-decision-authority` |
| `PRL-IT-011` | `orchestrator.queue-lease-lifecycle` |
| `PRL-IT-012` | `orchestrator.transport-neutral-application-contract` |

## 5. 評価とEvidence

Lifecycleの一部を直接関数で呼ぶ試験は原因層の根拠とする。公開CapabilityのPassには、本番と同じCompositionから事前状態を作り、公開結果、全資源の終了または回復義務までを同じrunで観測する。EvidenceはIdentity、状態遷移、Effectの有無、回復参照、終了後資源を分けて保持する。

## 6. 実行制限

PT／LTは人間が上限、費用／Credit、中止条件、cleanupおよび対象環境を明示した場合だけ実行する。未許可はEffect 0とし、必須の性能／長時間要求がない限り通常の監査だけを停止しない。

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
| [SCR-000002／PRT-000002](../../../04_UI/Details/Areas/operation/SCR-000002/screen.md) | UI-000002 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000003／PRT-000003](../../../04_UI/Details/Areas/operation/SCR-000003/screen.md) | UI-000003 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000012／PRT-000012](../../../04_UI/Details/Areas/operation/SCR-000012/screen.md) | UI-000012 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [BHV-000002](../../../05_SPEC/Details/BHV-000002/behavior.md) | SPEC-000002 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000003](../../../05_SPEC/Details/BHV-000003/behavior.md) | SPEC-000003 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000004](../../../05_SPEC/Details/BHV-000004/behavior.md) | SPEC-000004 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000005](../../../05_SPEC/Details/BHV-000005/behavior.md) | SPEC-000005 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000017](../../../05_SPEC/Details/BHV-000017/behavior.md) | SPEC-000017 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000028](../../../05_SPEC/Details/BHV-000028/behavior.md) | SPEC-000028 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000029](../../../05_SPEC/Details/BHV-000029/behavior.md) | SPEC-000029 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000002.spec-000002`、`PRT-000002.spec-000003`、`PRT-000002.spec-000028`、`PRT-000002.spec-000029`、`PRT-000003.spec-000004`、`PRT-000003.spec-000005`、`PRT-000004.spec-000002`、`PRT-000012.spec-000017`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

## Host回復の相関・排他と保存

現行の `PRL-IT-013` は `docker-probe-completion` で、別プロセスの元所有者・同じ回復ID・HostとHomeの排他を実保存で確認する。生存中または排他残存中は処置せず、終了確認後も元の実体と版にだけ処置する。認可失効、異なる実体、記録の観測不能を成功にせず、対象外の保存・実体は不変とする。単一保存での旧Owner復帰・履歴化・Writer境界の当時の結果は変更記録に保持し、この試験の現行保証には用いない。

同一Host／Home直列の`PRL-IT-013`では、同じ管理Owner・Host領域で2回の技術終端を保持し、実保存nonce／回復IDの一意性、各版の先行記録・非対象全文不変、実Home排他の解放と再取得、Host token復帰、交差した証明の拒否、最後の真正Host清掃一回と逆順終了保存・履歴相関を確認する。`PRL-UT-006`は同Host lineage、旧操作全文不変、Lease解放・旧Owner disabled、五資源終端・実行評価既知・清掃未要求・結果未固定・再起動なし・未解決資源義務なしの共同条件を確認する。条件単独のdecode成功反例、同じ開始版での旧操作正常化、別Host／別Root・token・directory identityと、同Host条件省略／disabled保存省略のメモリ反例を拒否する。保存・読戻し・解放不明で正常completeや清掃Capabilityを発行しない。物理marker identityは各正常遷移で変わり得るため一致条件にせず、既存のfresh実体照合とHost lineageを区別する。正常1／2回と別Process放棄回復を個別に評価し、旧3Caseは保証対応後の撤去済み固定候補として独立確認する。正常解放はcomplete前の元tuple false、complete後の真正別Owner・別operation ID・別回復ID各一軸falseと元tuple true継続、finalize後の元tuple trueを確認する。実Docker・unknown要求終端・全体完成は未成立のまま分離する。

現行の公開回復照会・回復処置では、同じリポジトリ参照を装った偽造値や空の回復IDを受付前に拒否する。正規の元リポジトリ・元IDだけを照会し、別ID／別リポジトリの未記録と、別リポジトリへ複製された記録や読取り失敗の観測不能を区別する。元の技術記録・試行とロック一覧は不変である。旧上位相関の配列探索は移管しない。

現行の分割保存では、同じ回復IDで既知資源の不存在を再観測する場合と、資源を今回回収する場合を区別する。専用の認証観測を得ても、設定の片付けが確認できない場合や現在の書込み許可を失った場合は、認証不存在・回収終端を書かず、元のHost・試行と対象外の記録を保全する。検証は `docker-probe-completion` が担う。旧単一保存の履歴と回収順序を照合する試験は退役した。

現行の分割保存では、`docker-probe-completion` で実IDを削除前に保存・再読取りすること、認可失効や元版の確認不能で処置しないこと、再入場が同じIDで残りの資源だけを扱うことを確認する。`docker-home` は元の技術記録・試行の確定版と途中版、ロック解放不明、認証資源の不存在を検証する。構成差・削除失敗・残存の確認は引き続きDocker隔離の `resource-recovery`、環境・CLI・設定・終了の確認不能は `recovery-executor` が担う。これらの模擬応答から実Dockerデーモンや実Providerでの成功は主張しない。現行の回復は旧履歴と未受領配送を終端判定に使わない。

現行の `PRL-IT-013` では、`docker-probe-completion.contract.test.ts` の分割保存試験で、元の回復参照を使う別プロセスの再入場、未確定の読戻しを成功にしないこと、確定済みのHostを再清掃しないことを確認する。置換前の失敗では同じ途中版だけを確定する。置換は済んだが読戻しに失敗した場合は、観測が戻った再送で確定記録を確認し、試行の状態を変更しない。対象外のHostの不変は同じ試験ファイルの認証資源回復で確認する。旧単一保存のCLI出力、改訂番号、履歴の順は現行の検証条件に含めない。

現行の `docker-restart-recovery-storage.contract.test.ts` は、再起動後と同じ要求の再送後に、対象外の生存Hostの記録本文、領域実体と物理ロックが変わらないことを確認する。別プロセスから元の参照で技術回収する確認は `docker-probe-completion.contract.test.ts` が担う。旧改訂・履歴の一致は現行の終端条件に移さない。

Hostを作る前の拒否・取消と、作成の意図を保存した後の取消・作成失敗は `coordinator-state-storage.contract.test.ts` で区別する。前者はHost記録を作らず、後者は元の記録を確定して実体とロックを残さない。同じProbeの回復では、読取り不能・別参照・失効した所有者・差し替えられた管理領域を受理せず、正規の実体と同じ回復参照が確認できた場合だけ進む。この検証は `host-recovery-record.contract.test.ts` の現行経路に置き、旧単一保存のHost専用試験は退役した。

`PRL-UT-006`の旧同期排他controllerと未使用解放集約の局所試験は退役した。共通JSON保存の削除四状態はDomain Modelの私有分類UTで維持し、現在のSnapshot再入場は元版／次版Hash・Repository結合・初回Root・unknown・不正版を既存UTで確認する。旧Journalのmove十六組・directory清掃分類は旧本番Consumer撤去に伴い退役し、現行回復の根拠にしない。現行の全解放・一次失敗保持・解放不明停止はKernel／現在WriterとDI回収試験へ接続し、純粋分類の成功を実OS回収の証明にしない。


同じ`PRL-UT-006`でHost Lockの取得待機後の世代再検証も確認する。待機前の所有者・世代参照と記録Hash値を捕捉し、待機中の失効、所有者／Identity／世代の置換、記録Hash変更、別Lock設定、再観測不能を一件ずつ与える。不一致では後着した新Lockだけを一回解放し、既存Lockへの操作0、旧世代への公開0を確認する。解放の実終端前は結果を返さず、解放throw・不明はprocess停止対象へ分類する。Lockなしの既知取得失敗は元分類を保つ。Lockなしの回収不明と取得例外はfreshに再検証し、同じ現在世代だけ失効とContext Capability取消へ接続する。不一致・観測不能では旧世代変更0、既存Lock操作0を保ち、全例でprocess停止対象とする。Lockを伴う回収不明と、後着Lock解放の確認付き失敗も分類を保持する。これは局所settlementの観測であり、実OS排他、Root清掃、作成前排他または旧形式の非使用を証明しない。

直前のHost Lock局所試験は、待機後の照合と下位処置の発行条件を確認する。局所Passだけから実在する所有権・非使用・Lock・不存在を証明せず、実観測と処置の既存義務はQA-000006へ接続する。

同じ`PRL-UT-006`で共有回復Directoryの初期化を確認する。既存成功、mkdir成功、mkdirのEEXIST競合をfresh検証へ戻し、共有Directory削除0・他Task記録操作0を確認する。初期観測unknown／throw、mkdir結果不明、EEXIST後の不正Path・reparse・Identity読取りthrow・unknown、既存Directory検証失敗を拒否し、`cleanupConfirmed:false`／回復IDなしを保持する。Root・marker作成前の拒否とnamespace状態不明を全Effect 0へ畳まない。試験依存は実Filesystemを操作せず、このUTの成功を実OSの境界保証または実清掃へ昇格しない。




同じ`PRL-UT-006`でDocker診断回復のHost排他接続順を確認する。現在の本番関数bodyを変更せず局所依存へ接続し、正常、Token／Host世代／親の不正、取得null／例外、取得後の記録不明、Docker依存失敗、解放不明、Host Root名差およびHost nonce差の十一経路を与える。Probe nonceとHost nonceは異なる値にする。未取得では対象Rootの記録読取り0・Docker利用0、取得後の対象差・記録不明ではDocker利用0を確認する。同じ排他ObjectをHost清掃へ渡し、取得後の失敗でも一回解放する。解放不明では成功・清掃確認を返さず、現在のexact回復参照、手動回復の必要性と清掃未確認を保持する。これは本番bodyの呼出順・結果相関のUTであり、実排他、Docker回収、実フォルダ不存在、旧三Rootの非使用または全Recoveryの成立を証明しない。

旧AppData回復一覧に依存したHost排他省略と、旧controllerによる外側観測中の一時解放・再取得の試験は退役する。現在の`PRL-IT-013`は、Host／Homeの長期排他と短期State排他、観測後の元版全文・exact回復ID・現在Ownerの再確認、部分取得失敗時の全解放と解放不明時の後続処置拒否を確認する。実Kernelの競合・待機中の所有・解放後失効とProcess終了後の再取得は既存Kernel Lock試験、現在の資源／Owner・再起動準備の故障処理は各現行Suiteへ対応付ける。検証報告のIdentity・Schema・Hash・byte・不完全組拒否・削除分類はExecutorのreport UT／ITが所有する。これは本番判断Stateの保存試験の代替ではない。旧directory回復の試験を現在state／DI回復の根拠へ使わず、PR-A-04は現在WriterとDI回収の試験へ接続する。Host記録の遷移相関は既存recovery-recordへ統合し、旧専用UT2件を同Ownerへ移す。移管した共通JSON保存＋Host記録＋DI Probe記録と既存Host ITを含むcoverageの閾値90/70/80を維持し、Snapshot分類は別のUT3件と実Writer回帰で確認する。旧coverageと同一母集団とは表示しない。値保存・Lock取得・局所fixtureの成功を、実資源不存在、旧Owner終端または全Recovery成立の証明にしない。

同じ`PRL-UT-006`と`PRL-IT-013`で、再起動最終観測の要求状態・Effect不明を既存finalizeから保存する契約を確認する。上位unknown・回収confirmed・結果blocked・最終not_issued・Effect不明falseだけを新しい終了許容形とし、上位の未発行化や再起動成功へ変換しない。上位issued／confirmedとの矛盾、最終unknown／issued、Effect不明true、回収不明、欠測・余分field・Proxy／getter、旧result、確定後の全field変更と二要求目を拒否する。completed側の最終confirmed・Effect不明falseも共同要求する。実finalize→Writer読戻し→終端／履歴へ接続し、両利用側が同じ純粋判定を使うこと、Task資源終了・Owner退役・Host不存在・Lease・排他・履歴の各条件を壊した反例とEffect条件省略変異を確認する。通知／保存／解放不明は未発行確定へ補完しない。現在保持する旧形式の実証結果を推測移行せず、本契約の実装・検証は未完了として追跡する。



Host終端専用環境の十五入力区分は、本番未使用入口の撤去に伴い2026-11-09に退役した。削除を成功へ換算しない。`PRL-UT-006`の共用環境試験は維持し、共通の本番関数bodyへ合成OS・所在を与え、Windows固定の取得不能を空環境へfallbackしないこと、Profile要求時だけ検証済み値を付与することを確認する。既存の台帳IDは追跡用に維持するが、Host終端環境の提供や実OS所在・保護・正常保存の成立根拠として扱わない。

`PRL-UT-006`の現在状態モデルでは、再起動記録と資源要求の保存順序を次の組合せで確認する。

| 条件 | 必要な判定 |
|---|---|
| 再起動checkpoint初期化と資源変更を同じ更新へ混在する | requestだけでなく、資源配列全体の差を拒否する。 |
| 初期化後に要求を新たに`intent_saved`・`issued`・`unknown`へ進める | 全五用途で拒否する。同じ遷移が初期化前に成立する正対照も確認する。 |
| 初期化前のunknown正規化、同値保持、実ID発見、既知IDの通常回収 | 既存の許容遷移を維持し、再起動を認証専用の能力へ狭めない。 |
| 保存順序だけが成立し、実観測や専用終了Writerが未接続 | 遅延要求排除・旧Owner終了・実再起動・認証unknown終了・全利用側完成を主張しない。 |

現在回収Ownerの退役接続は`ERB-IT-014`で確認する。真正な準備・同Root／Host世代・対象のHost操作／Provider Homeの排他・元版全文一致を前提に、active／unknownからphaseとownerEffectだけを変更し、他の実行評価・資源・一次失敗・結果・履歴・他操作を保持する。既退役の書込み0、後期状態拒否、各lock・Reader・Writer・読戻し不明後の後段処置0、保存後取消と全解放を反証する。メモリWriterによる境界試験と、実Kernel排他・実Writer・実読戻しを通す保存試験を区別する。退役成功を孤立CLI終端・遅延create無害化・資源不存在や限定unknown終了の根拠にしない。

`PRL-IT-013`の分割Docker受付では、`docker-home.contract.test.ts` で実Writerの保存直前に同じHomeの別プロセス要求を入れる。共通ロック中は別要求の書込みを許さず、保存確定後は同じHomeの未解決記録だけで拒否し、別Homeの登録はできることを確認する。正本・途中版の破損や不正なDocker記録名では記録を変えず、Host読取り後に回復領域を差し替えた場合はどちらの領域にも書き込まない。旧単一保存の全ファイル検査やHEAD不変条件を現行へ戻さない。

放棄と回復は `docker-probe-completion.contract.test.ts` の公開CLIと実保存・物理ロックで確認する。元Hostを解放すると、それまで有効だった元の起動証明は使えない。Homeの物理ロックだけを解放しても元の未解決記録があれば、別の試行のDocker開始記録は確定できない。元の回復が確定した後だけ、同じHomeで別の試行のDocker開始記録を確定できる。正本・途中版・リポジトリ結合・Docker記録名が不正な回復要求は、清掃・保存を発行せず、本文・実体・試行・既存ロックを保全する。他用途のファイルは回復の対象にも拒否理由にもしない。

`PRL-IT-013`の別プロセス回復では、試行を実際に引き渡した子が、Host開始またはDocker発行前の記録を確定する。生存中と、子の強制停止または清掃を伴わない正常終了の直後は、元のロック・Host・試行を保全する。終了通知とOS上の元起動の消失を確認し、試験が元の実体・本文・世代に一致したロックだけを外した後、同じ回復参照を公開CLIへ渡す。元Hostの清掃確定と同じ試行の中断、対象外のHost・Docker記録・Home・実行枠の保全、再送時の不変を `docker-probe-completion.contract.test.ts` で確認する。終了未確認と排他残存を清掃済みにせず、自動回収や実Dockerの成立を示すものではない。

同じ別プロセス試験で、認証作成の発行意図を現行Writerで確定してから子を強制停止する。子通知のハッシュと元の確定記録・試行を照合し、子の生存中とロック残存中は認証資源の清掃・照会も行わない。試験がロックを外し、代役の再起動結果を現行Writerで確定した後だけ、公開CLIが同じIDの認証資源の不存在を確定し、元の試行を中断として閉じる。再送では清掃・照会を繰り返さない。実OSの停止と現行の保存・回復を使うが、Dockerの再起動や資源の観測は代役である。

着手保存の拒否と、着手・短期排他解放が確定した直後の停止は `docker-probe-completion.contract.test.ts` で確認する。同じHostだけが別CLIで回収され、非対象の保存・実体・排他は変わらない。終端の途中版がなく元の場所が不在の場合は、物理削除でも別の場所への移動でも確定しない。同じ回復IDの再送でも、移動先への清掃、HostおよびDockerの確定書込み、試行・非対象の変更はない。不在だけを回収済みにした旧試験は撤去した。試験が自身の停止済み子のロックを処置するときも、全数照合で後続の実体差がある場合、または最初の削除直前に本文差がある場合は一件も削除しない。削除直前はその対象を再照合する。旧形式の改訂、履歴行、旧Docker記録の削除やstdoutの形は現行の検証に数えない。

Host単独回復では、通常照会で書かず、明示CLIの同じ回復IDで元のHost終端途中版そのものを確定する。版の違い、同一HostのDocker開始記録、元の場所にある別実体、真偽が確認できない回収結果では処置しない。置換後も同じ親と現在性を確認し、書込み先と親の差し替えを成功扱いにしない。既に確定した場合は再出版せず、別Hostと試行の状態を変えない。

Docker回復IDでは、未発行の無効化後と、発行済み資源を確定解放した後の両方で、同じHost終端途中版からDocker終端へ進む。Home使用中とHost保存拒否では出版せず、Host保存拒否では取得したHomeをHostより先に解放する。発行済みでは同じ試行で閉鎖済みの別段階を保存し直さず、未閉鎖・別試行・途中版の別段階があれば対象も変更しない。Host確定後にDocker終端保存が止まっても再送はDockerの途中版だけを確定し、実Docker要求・清掃・試行の変更は発行しない。対応する旧の終端Writer拒否の代役は撤去した。

認証資源の発行・受領・受領記録の確定前後・本体起動直前で停止する場合は、`coordinator-state-storage.contract.test.ts` で確認する。現行Executorに通知失敗と回収未確認を返し、本体起動を行わず、同じHost、Task・試行、発行意図または受領記録を保つことを確認する。回収未確認時は製品がHomeの排他を保持する。試験終了時の明示解放は試験が所有する排他の後処理に限り、資源の回収や製品の自動解放を示さない。別プロセスの強制終了・回復と、Docker実資源の不存在の根拠にはしない。

認証作成の故障注入は、現行の手動親が使う工程を直接呼び、最初の故障点以後の処置が0であることを確認する。固定Docker引数、受領のない削除・別ID・重複の拒否、段階外のbridge差・非対象資源の変化、不在準備前後での元版の保持、清掃前実体差や清掃後不明を追試する。元のプロセスと保存版は別プロセス試験、再起動・受領の確定と不存在観測は分割回復とDocker分離の試験で担当する。旧統括本文を文字列として実行する代役は退役し、現行の代役による結果を実Dockerの通し確認とは区別する。

分割保存の認証回復試験では、元Hostに結び付いた通常のWriterで発行意図を保存し、別Hostを拒否して保存を変えないこと、旧版を現在として扱わないことを確かめる。子通知の代役を同じ試行と回復IDの確定版に結び付け、記録ハッシュ、受領前のチェックポイント、未起動・未送信・未書込みを照合する。認証資源は手動試験子と同じ固定構成で、専用Homeのみを読取り専用でマウントし、ネットワークを使わない。Taskの予定マウントとは区別する。ほかの4資源は発行せず、現行の回復条件に必要な未発行の記録だけを持つ。代役による試験は実Docker検証の成立には数えない。

手動試験は分割保存に切り替えた。子は開始版と発行意図版を同じ回復IDに結び、親から同じID・版の許可を一度受ける。作成直前にも元の空の専用Homeと同じ実体であることを照合する。親は子の実プロセスと確定版・三つのロックを作成許可前に確認し、子の終了とOS観測の後に同じロックだけを処置する。公開再起動・回復は同じ回復IDを使い、資源の実IDと受領保存を照合できない場合は削除しない。不在モードでは製品側の削除がないことと、確定した不存在の記録を確認し、終了後の独立した二回の照会と区別する。現行の手動親の実Docker確認は未実施であり、旧統括の故障注入結果を流用しない。

## C前のCoordinator受付整理の検証条件

`PRL-ST-001`の`coordinator-launch`と`PRL-IT-012`のCLI検証は、受付一本化後も通常Commandと起動用途の違いを確認する。対象は[Coordinator設計の利用者入口](../../../06_Architecture/Details/coordinator/01_Architecture.md)と[事前整理対応表](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#13-c前のcoordinator事前整理)。

- importだけでは通常操作・固定Script・入力待ちを開始しない。
- bin直Taskの拒否と、templateの上位Task／project配送を区別する。
- Node、TTY、NUL、機械出力、help、旧mode拒否と終了値を維持する。
- 固定Script配送と通常handler配送を分け、同一PID、argv1、空文字・Unicode・引用符等のliteral引数、stdin bytes、cwd、終了値と例外秘匿を実子で確認する。合成handlerは搬送の観測だけに用い、製品へ試験用公開APIを追加しない。
- 既存回復CLIの取消待機、同じexact回復参照と結果表示を維持する。合成試験の成功から実Docker・認証・外部AIの成立を推定しない。

保存・Host・Providerの残る整理はこの受付試験の成功へ含めず、既存の保存・回復・所有者再入場の検証へ別途接続する。過去Evidenceや正式QA全体の結果を受付整理だけで更新しない。

Provider準備のPRL-UT-014と共有の通知・失敗・排他義務は維持する。本番未接続のHost終端記録と専用caller Leaseの退役により、そのin-process-lifecycle専用試験接続を撤去する。加えて本番未使用の端末・確認コードと旧Root／AppContainer受付の専用試験を退役し、共有Pipe・通常Process poison・Provider Home・SID反例を維持する。Namespace・通常Recovery・共有Pipeの成立を代替なしで削除したことにはしない。

C前の現在配置は`execution`／`storage`／`external-send`／`cli`とし、同じQA Local Item・Symbol IDのままSourceとUT Pathを追従する。再入場分類UTは`storage/model-reentry`から純粋値モデルを直接検査し、現在stateのSettlement Writer、共通JSONのDomain committed-json、Host callerのhost-submissionの確定順はそれぞれ現行ITで検査し、退役した旧Journal試験を新版の根拠へ流用しない。未接続の旧PR03候補と、その後の未接続RootObservation候補は退役する。旧wire五Caseを現在PAの保証へ転用せず、[退役軸と現行試験の対応](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md#142-未接続platform-access候補の退役)を保持する。

## Workspace・診断Folderの解体に伴う検証

以下は保存の分割前に行った配置変更の検証であり、当時の版・保存器・試験接続を記録する。現行の技術記録、回復の判定と試験は[分割保存と技術回復の検証](#分割保存と技術回復の検証)を参照する。

Taskの未消費Packet・Mount失効では、成功・拒否・観測不能・例外を独立して与え、失効各一回、残る失効と終了処理の継続、元の一次理由・exact回復参照・清掃未確認・再利用禁止を確認する。poison通知とRecovery放棄の例外でも元結果を失わせず、Host物理清掃だけの成功で失効未確認を補完しない。

Source配置の変更からWorkspace管理・診断の成立条件を変更しない。既存のRepository結合・借用Tree・変更Snapshot試験で、別Operation／偽Capability、Revision変化、Git実体差替え、保護マスク改変、dirtyを含む差分、Reviewer投影と容量・秘密検査を維持する。通常結合とSettlementの再検証条件差を消さず、借用Treeを自己生成一時物として清掃しない。現役Node／VCによるRoot・Link・実体観測と、観測不能時の拒否を保持する。

Git観測の移管では、Version Controlの現在改訂・HEAD／Tree・前後差替え・欠測とLinked Worktreeを実Gitで確認し、Orchestratorの受付・状態・採用が同じ公開操作へ接続されることを閉包検査する。Coordinatorの実行制限を汎用観測の権限へ昇格しない。

doctor、修復Owner／結果、再起動、Probeの要求・完了・取消・exact回復、計測と検証用Grammarは既存Suite／Local ItemのOracleを維持しPathを追従する。Probeの私有Mapは一実体とし、検証専用操作のConsumerはscripts／試験に限定する。要求前unknown保存・同じ参照・取消join・二保存・Lease解放と終了確定は別々に観測する。今回の有限代役・実Git／Filesystem／Processの成功から、実Docker・外部AI・全体QAの成功は主張しない。②のAI再試行・保持物操作は検証範囲外。

自作Profile／Registry、Local Source、独立Provider Authority、Selection／Home Mount Grant、Prepared Storeとその専用Coverageは退役する。PRL-UT-006等の共用項目全体は撤去せず、現在Operation・Home実体・完全選定・Packet本文・送信範囲・実取消・実Cleanup・exact回復参照の検証義務を現役Ownerで維持する。Rootは不変とし、Operation Identity v5ではgrantRefを持たず旧v4を拒否する。Root字句検査と現役Node／VC観測、秘密情報検査の条件・返却値とgetter／Proxy反証、Workspace・Decision・実行入力・結果取込の接続を維持する。未知Secret不存在へ保証を拡張せず、独立Trust評価器を開発残件へ戻さない。過去保持物は操作せず、互換Readerや自動補完を追加しない。

Docker固有記録の移管では、DI Rootの技術回復IDと、Coordinatorのstate/probe-recordが所有するProbe保存・読戻し、およびHost／終端／再起動要求相関を分けて照合する。記録Hash、nonce、元参照、同じRoot・子実体、部分欠測、link・置換・不正文法の拒否、書込み・読戻し・状態遷移のOracleは維持する。汎用JSON確定・同意保存・上位判断保存・現在状態の原子単位を変更しない。通常回帰とWindows保存Case、実Docker確認を区別し、先行runの結果を移管後の固定候補へ転記しない。

固定選定の実行接続では、完全選定十項目の各一項目差、操作・役割・試行番号・Packet本文Hash差、旧Profile／Route入力の拒否を反証する。完全選定は不変の元計画から直接渡し、事前確認不成立ならHome観測・Packet発行・Provider Effectを0とする。Selection発行／借戻しHash／TTL／未消費失効と準備Store消費を前提にせず、同期prepareの計画、実Home排他、取消・回収と元参照の相関を確認する。Operation Identity v5とProject Snapshot v6は旧形式を補完せず拒否し、保存・読戻し後だけDocker Effectへ進む。Owner喪失の再入場では現在設定／Catalog読取りと本文再実行を0件とする。Packet失効の拒否・不明・例外は実清掃と区別して元理由・exact回復参照と清掃未確認を保持する。合成試験は実AI・認証・Docker又は公開利用側の全面成立を証明しない。

## 保持設定の試験Owner — 2026-11-15

活動履歴の保持は実行インテリジェンス、技術回復の保持は分割記録の規則に従う。技術記録は活動履歴の確定や保持日数を前提としない。

## State候補と観測調停の試験Owner — 2026-11-15

旧単一保存のLease取得予約は撤去した。現行の分割引渡しでは、別プロセスからの同時取得、古い世代からの解放拒否、解放不明時の元参照の保全を確認する。旧方式の操作や状態名を現行の検証に数えない。

分割保存の終端では、実行枠が消えた後も解放を確認できなければ元の試行を保全し、Taskの削除と別世代への処置を止める。書込み・復旧は同じ元版と回復参照で照合し、対象外の記録を変えない。



## 保存正本と投影の型契約 — 2026-11-14

既存PRL-UT-006の保存codec契約に、基準の展開形と保存正本／二投影の双方向代入・key集合一致の型確認を追加する。正本の19field、ProjectDefinitionと管理Projectの差、正本のnullableと投影のnon-null、readonly改訂／配列／元版、Lease実体のoptionalとnull許容を保持する。型負例は未使用の検査用関数に置いて実行せず、期待エラーが出ない場合にtscが失敗する。runtimeのtrue配列だけを型成立の証明にしない。

通常のcodec往復・本文Hash・閉形式・初期化／投影の既存反例も限定実行する。型だけの整理から保存成功・実資源の安全・全体回帰成功を推定せず、結果と独立確認はCHG-000082の分離計画§14.57へ接続する。

## 内部旧入口と結果再検査の撤去 — 2026-11-18

PRL-UT-006は、単発結果のWorkspace観測を一回独立捕捉し、不正Path拒否・用途／Workspace相関・保存失敗時の非成功を維持する。PRL-IT-012は全Coordinator Sourceの依存確認と併せ、未使用八関数、Objective専用取消Map、試験専用Signal転送入口が復活していないことを確認する。既存CLI取消試験は実Signal接続処理へ直接接続し、取消一回・同じPromiseの待機・登録失敗時の巻戻し・Listener解放を維持する。ProcessのCleanup不明時の停止は維持する。未接続drainは後続の内部生成・開発計測整理で撤去した。

## 回復済み参照の有限確定 — 2026-11-19

PRL-UT-006は、`task_recovery_finalize`の閉入力、対象集合の非空・一意性、Project／Task／回復ID、元世代、Attempt／Operationの保持、Cleanup・未解決・終端phaseを確認する。古い世代を同一再送の成功へ補完しない。統合Snapshot試験では同じ有限候補を既存のOperation退役・Task終了根拠の固定へ接続し、履歴未確認・別Attempt・Task省略の拒否を維持する。

PRL-UT-014はCoordinatorがState全体や世代加算を渡さず、同じ対象集合と期待世代を既存更新Portへ送ることを確認する。fresh観測差・未回収・保存拒否・保存後候補欠測では、通知を進めず元のexact回復IDを初回停止結果に保持する。旧Portと任意State受付の全面撤去、試験準備の移管、実Filesystemの新しい一体経路、全体回帰・実AI／Dockerは、この局所確認の完了範囲へ含めない。

## 利用側の試験準備を有限受付へ接続 — 2026-11-19

PRL-IT-005／011／013の現行の検証では、公開入口でTaskを受け付け、対象試行と元の保存版を使う。活動照会は出所・認可・部分失敗を分けて確認する。

この移行は任意Stateの保存保証をConsumer側の試験準備で代用するものではない。低位の保存競合・破損試験のOwner整理と、旧Port／任意State受付の撤去は別に完了を確認する。

開始前の取消、引渡し後の観測不明、別プロセスからの回復を分ける。元の起動世代と回復参照、途中版、物理排他を観測し、別の試行の誤起動や書込みがないことを確認する。

## 保存Reader反証のOwnerと有限Portの再送 — 2026-11-19

PRL-IT-012の本文破損と試行の不整合は、分割保存のTask定義と試行の認可付き照会で確認する。正規に受け付けた試行を基に、必須欄欠落・別ID・引渡し世代欠落・調停相関欠落・中断元欠落・実行中の試行の重複とI/O異常を与え、不在にせず読取り不能を返すこと、確定版・途中版・待ち行列が不変であることを照合する。確定版がある場合と途中版しかない場合を分け、通常照会から途中版の本文を返さない。確定の観測では途中版を不明とすることを別に確認する。旧単一保存固有のSchema・改訂連鎖の試験は移さない。固定容量を超える保存・再読取りと古い版からの更新拒否は分割保存の共通Codecで確認する。

当時のCoordinator側は、同じ有限Task開始の直後再送では保存本文を保ち、異なる実行権限による再送を拒否した。保存先と結合を閉じる入口は、選定値・Project世代・Leaseの各条件を保持した。当時はQueue／Leaseの六試験を初回受付へ統合していたが、現行の分割引渡しの検証件数には含めない。

## 任意State保存入口の撤去と結果事実の内部生成 — 2026-11-19

以下は当時の単一保存の検証である。専用のSnapshot Writerと旧Queueを用いた試験は、現行の分割保存には移さない。現在の保存・回復の根拠は[分割保存と技術回復の検証](#分割保存と技術回復の検証)を参照する。

当時はPRL-IT-005／012の準備でProjectとQueueを同時に受け付け、正規の状態を用意してから用途を限定した要求を内部Writerへ渡した。任意の状態やJSON本文の公開保存は認めず、既存の受付情報と世代が正しくても外部の結果事実を追加した要求は拒否した。元のTask／試行／操作と未解決観測から結果事実を内部生成し、同一再送の際は保存済みの版との相関を検証した。

採用結果の参照の有無での段階退役、別ProjectのLease証拠保全、閉Queue履歴の一回確定、旧受付とMilestone差の拒否は、当時のEMの保存・履歴試験で扱った。任意の参照値を作る公開保存APIは追加せず、私有Snapshot Writerで確認した。合成観測から、実Hostの不存在や実排他の解放までは主張していない。

pendingの作成拒否・部分作成・置換・観測不能・既存物・遅延履歴・現在本文不明は、当時の試験Writerで正規の状態とQueueを用意した後の有限Task更新で反証した。Decision対象の改訂番号には実際のTask準備と適用結果を使った。旧容量境界のbytes検査は当時のEM私有Writerの範囲であり、現行の分割保存の容量契約ではない。

## 内部生成・開発計測・Process停止の限定検証

Local許可元と独立Provider Authorityの専用試験・Coverageは退役する。PRL-UT-006の現在Operation・Home／Mount・固定選定・Packet・取消・回復の共用義務は現役Ownerに維持し、退役機構を別名で再実装しない。計測用Contextを通常認可へ混入させない。

PPR-UT-006は通常runTask二回の外側計測、明示主体・別ID、旧設定拒否、期限・取消の最終返却待機、Timer／Listener解放、回復参照・一次結果保持を確認する。専用Session／呼出し制約／段階Timingの3試験は退役し、削除をPassへ数えない。PPR-IT-010の本来のClock／来歴の検証義務は既存Ownerへ維持し、退役した開発Timingの試験へ戻さない。ERB-IT-004はServerなしの現行11Package・Scope v6、対象外のPackage／.crddの不変、対象内の内容・実体差、旧容量境界の両側、途中変更拒否を自己生成Rootで確認する。PRL-IT-012は製品Sourceが開発Scriptへ逆依存しないことと、旧専用入口・Context・会計の不存在を確認する。

PPR-UT-006の取消・期限反証では、通常Taskと同じ待機後の閲覧認可を確認し、元結果・exact回復参照・清掃状態が保持されることを検証する。取消と正常完了が競合する場合も二件目を開始せず、認可の失効を取消の代用にしない。

PRL-UT-014は本番経路で使用するProvider Home観測、Repository解決、Owner生存観測へ直接接続する。非対応・欠測のOSと不正ProviderではHomeを読まず、Root不正では別Rootへ切り替えず、PID不存在と観測不能は区別する。未接続のAdapter宣言・選択だけを試す旧項目は退役し、成功数へ加算しない。これらの局所結果を全OSの対応やProject開始全体のEffect 0への保証には拡張しない。

計測結果取得後の出力Directory差・書込み例外でも、元Task結果・一次理由・cleanup・exact回復集合を保持する。出力未確認は副次失敗として返し、Taskの再実行、回収成功の捏造、Path・生例外の公開を行わない。標準出力自体の搬送失敗は成功として扱わない。

退役したdrain専用token試験と合成claim専用Plan／Evaluator試験は成功件数へ数えず撤去する。PRL-IT-005のpoison後の入力読取り0・Effect前拒否・fresh Processと、ERB-UT-023の助言Effect非発行は維持する。Doctorの説明契約は既存の三試験で維持し、実AI・Docker未実施を実境界成立と扱わない。

限定回帰の結果と独立レビューは[変更計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-consolidation-plan.md)で追跡する。全体回帰・実AI・Docker・過去保持物は今回の対象外。

## Package外の開発Source観測利用側

PRL-ST-004はMCP所有の正式検証入口を不正引数だけで実Node起動し、Import解決後に検証未開始・子未開始・回収確認済みの既存拒否結果となることを確認する。Sourceの正常値は現行v5だけとし、旧v2／v3／v4・不正Hash・欠測・途中差を成功へ昇格しない。新規Objective構築では`operation: "start"`を明示し、現行の完成受付が受理することと旧fieldを拒否することを維持する。これらは実Provider検証Tool自体の契約試験であり、実AI・Dockerの成功証拠ではない。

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
