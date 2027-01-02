# Quality Integration

## v0.22固定改訂の全体回帰 — 2026-11-28

- `702263917` を基準に15パッケージを回帰し、Server全件の直列再確認後は**3,916件中3,907件成功、失敗0件、スキップ9件**。初回のServer2件の失敗は別に保持した。Windows専用段階は239件成功、実ブラウザーは是正後の共有アクセス13件と表示1件が成功。これらを通常回帰へ重複計上しない。
- 実AIは固定合成入力で8件、実Dockerは固定の資源で15件が成功した。単体カバレッジは記録のみで、v0.22の合格条件ではない。
- 対象改訂版、是正、並行負荷時に残る不確実性、未検証の境界は[固定改訂の回帰記録](../99_Roadmap/Changes/CHG-000082/Evidence/261128_fixed-regression.md)を参照する。リリース判定は含めない。

## 並列Workspace・パッケージ公開参照の回帰 — 2026-11-26

- 通常回帰は4,064件を実行し、4,054件成功、Checkerの試験準備に由来する失敗1件、既定スキップ9件。失敗した1件は製品コードを変えずに是正し、対象の再試験に成功した。全15パッケージの静的検査に成功した。
- 実Dockerは15件、実AIはCodex・Claude各4件の計8件がすべて成功。実AIは固定合成入力だけを送り、実開始後の取消と試験用資源の回収を確認した。
- 差分の識別値・初回の失敗・再確認・実施範囲は[回帰記録](../99_Roadmap/Changes/CHG-000082/Evidence/261126_workspace-package-regression.md)に保持する。今回の結果を全QAやリリースの合格には読み替えない。


## Claude助言：失敗診断の追加と再確認 — 2026-11-25

- Claude助言が分類不能な非0終了を返した場合、既存の失敗理由を維持し、出力の形式だけを固定値で報告する。生出力・認証情報は保持しない。AI Adapter、Executor、単段試験CLIの限定回帰は計22件成功し、3パッケージの型検査も成功した。
- 診断追加直後の1回は、助言の起動前にサブスクリプション認証の確認が終了コード1・未ログインで停止し、助言は送信されなかった。試験プロセス・コンテナ・ネットワークの回収と失敗記録の保持を確認した。この試行では再ログインや自動再送を行っていない。
- 人間によるClaude専用環境への再ログイン後、認証済みを確認し、合成入力で助言・編集・レビュー・取消を各1回実施して**4件すべて成功**した。助言・編集・レビューの結果、実プロセス起動後の取消、4件のプロセス終了・コンテナとネットワークの回収・試験領域の清掃を確認した。先行するCodexの4件と合わせ、両Providerの計8件が成立した。再ログイン後のClaude試験は下記基準コミットに作業差分（本記録追記前の差分識別値 `dd031fc569c34938db9dbb95e78cde0a0f5dce4b`）を加えて実施した。
- 再ログイン後は正常完了と取消のみを観測しており、追加した非0終了診断の実AIでの出力と、先行するClaude助言の終了コード1の原因は未確認。上の限定回帰を実AIの失敗経路の確認に代用しない。

## 実AI・実Docker：認証回復と観測の是正 — 2026-11-25

- 実AIの初回試行は、通常試験が実際のProvider Homeに残したロックで起動前に停止した。試験の書込み先を合成領域に限定し、人間が承認した残存ロック5件だけを再照合して退避した。削除はしていない。
- 退避後、Codexの助言・編集・レビュー・取消は4件すべて成功した。Claudeは助言で実プロセスが開始したものの終了コード1で停止した。子プロセスの終了、操作資源の回収、試験記録の保持を確認した。失敗原因は未確定。Claudeの編集・レビュー・取消は実施せず、自動再送もしていない。
- 実Dockerの初回は15件中12件成功。失敗した認証回復の再入場、署名観測の試験参照、Desktop状態の出力形式を是正した。是正後は**15件すべて成功**（ホスト9・隔離1・観測2・Workspaceマウント3）。認証回復が同じ記録と新規管理領域で成立し、今回の試験用資源が回収されたことを確認した。以前の失敗で保持したDocker資源には触れていない。
- 認証の限定回帰56件、Desktop出力の契約試験10件、CoordinatorとDocker Isolationの静的検査が成功。独立レビューで指摘された、探索途中の観測失敗と初回不存在の混同を反証試験付きで修正し、再レビューで解消を確認した。
- 最終実Dockerは `7ffce02aa89a83ff3062c17c9a67cb930e6055f7` に作業差分（記録追記前の差分識別値 `077b31189798c6a893bbb7a874b3f946672931fd`）を加えて実行した。外部Registryの通信試験と、本是正後の全パッケージ回帰は未実施。下記の既存全体回帰は対象改訂版と範囲が異なる。

## ファイルI/O・Git観測整理：Windows試験是正後の全体回帰 — 2026-11-25

実AI・実Dockerを除く対象範囲で**全体回帰に合格**した。**4,018件中4,009件成功、失敗0件、スキップ9件**。15パッケージの静的検査とリポジトリ全体の文書検査にも成功した。

- 前回失敗したWindowsのフォルダ移動は、試験用の実体に限って `EPERM` を短い上限付きで再試行するよう是正した。故障注入と実際の差し替えを通す限定13件×3回と、今回の全体回帰で成功した。製品処理・判定条件は変更していない。
- CoordinatorのWindowsホスト142件とProcess Gate 3件はすべて成功。129件を蓄積するTask終端保存は約63.3秒で成功した。
- 実AI・実Docker・外部実通信は未実施。前回までの失敗は下記に保持し、上書きしない。

[是正内容・固定差分・パッケージ別結果](../99_Roadmap/Changes/CHG-000082/Evidence/261125_file-io-git-regression.md#file-io-git-regression-final-20261125)を参照。

## ファイルI/O・Git観測整理：是正後の全体回帰 — 2026-11-25

前回の失敗20件は是正後の直列回帰で再発しなかった。全体の結果は**4,018件中4,008件成功、1件失敗、9件スキップ**。新しい失敗1件のため、全体回帰は合格として扱わない。

- 新しい1件は、Coordinator試験が自己生成したリポジトリを移動する際のWindows `EPERM`。実体を差し替えた後の判定には到達せず、同じ差分での単独1件・対象ファイル全体13件は成功した。原因は未特定。
- 15パッケージの静的検査、EMの398件、CoordinatorのWindowsホスト142件・Process Gate 3件はいずれも成功。129件の蓄積を扱うTask終端保存は約66.2秒で成功した。
- 実AI・実Docker・外部実通信は未実施。過去の結果を置き換えず、下記に保持する。

詳細は[是正後の回帰結果](../99_Roadmap/Changes/CHG-000082/Evidence/261125_file-io-git-regression.md#file-io-git-regression-recheck-20261125)を参照。

## ファイルI/O・Git観測整理後の全体回帰 — 2026-11-25

実AI・実Dockerを除く今回の全体回帰は**不合格**。4,018件中3,989件成功、20件失敗、9件スキップ。書式とimportの最小是正後、全15パッケージの静的検査は成功した。

- 失敗は実行モデル15件、Coordinatorの通常試験3件・Windowsホスト試験2件。Coordinatorの通常試験を単独で再確認したところ、Git準備時の失敗1件は再現せず、直接実行後の品質受入とWindows上位ビット付きファイルIDの2件は再現した。Windows Process Gate（当時の名称。H14で廃止し、現行は `Windows Only:` 試験）は3件すべて成功した。
- 実AI、実Docker、外部実通信は未実施。Coordinatorの実Docker用ホスト試験とDocker IsolationのWindowsホスト試験は対象外で、スキップ件数にも含めない。
- 129件を蓄積するTask終端保存の試験は今回の回帰中に約71秒で成功した。単独での同条件比較ではない。

[対象差分・パッケージ別結果・失敗の内訳](../99_Roadmap/Changes/CHG-000082/Evidence/261125_file-io-git-regression.md)を参照。下記は別の候補に対する過去の結果で、今回の合否には流用しない。

## 実Dockerと実AIを除く全体回帰 — 2026-11-25

### 対象と実行条件

- 対象は基準Commit `c0e3b428d22a4135154565748208e96aaa2fdcba`に、ステージ済みの変更と本節の是正を加えた未Commitの作業ツリーである。固定Commitの結果としては扱わない。
- 実行順はAGENTS.mdの回帰手順に従う。各Packageは`npm test`（静的検査と通常試験）で実行した。CoordinatorはPortable試験、Windowsホスト試験、Windows Process Gate（当時の名称。H14で廃止し、現行は `Windows Only:` 試験） 3件の順で実行した。CRDD ServerとDocker IsolationのWindowsホスト試験も含めた。
- 実Docker、実通信、実AIの試験は、専用の環境変数を設定しない限り既定でスキップされる。今回は設定していない。

### 最終結果（2026-11-25、二回目の全体回帰）

| 対象 | 成功 / 件数 | 対象外 |
|---|---|---|
| CoordinatorのPortable試験 | 1,470 / 1,473 | 3 |
| CoordinatorのWindowsホスト試験 | 142 / 142 | 0 |
| CoordinatorのWindows Process Gate | 3 / 3 | 0 |
| checker | 475 / 476 | 1 |
| execution-model | 358 / 358 | 0 |
| crdd-server | 339 / 339 | 0 |
| docker-isolation | 323 / 328 | 5 |
| document-model | 245 / 245 | 0 |
| access-management | 183 / 183 | 0 |
| executor | 160 / 160 | 0 |
| version-control | 96 / 96 | 0 |
| ai-adapter | 47 / 47 | 0 |
| execution-intelligence | 45 / 45 | 0 |
| configuration-model | 30 / 30 | 0 |
| workbench-ui | 20 / 20 | 0 |
| lock | 15 / 15 | 0 |
| visual-preview | 13 / 13 | 0 |
| docker-isolationのWindowsホスト試験 | 6 / 6 | 0 |
| crdd-serverのWindowsホスト試験 | 1 / 1 | 0 |
| 合計 | 3,971 / 3,980 | 9 |

全Packageの静的検査とリポジトリ全体のChecker（Markdown 1,207件、リンク15,338件）はError 0、Warning 0だった。

### 初回の結果と是正（2026-11-24）

初回は、静的検査の不合格4 Package、CoordinatorのPortable試験の失敗14件（小試験3件を含み、親試験は11件）とWindowsホスト試験の失敗3件を検出した。静的検査の是正後に初めて試験まで進んだCRDD Serverでも、失敗3件を検出した。親試験単位の失敗は計17件である。失敗はすべて、ステージ済みの変更に試験が追従していなかったことが原因で、本番の不具合ではなかった。

| 原因 | 対象 | 処置 |
|---|---|---|
| 依存未インストールと書式・Lint | lockの依存欠落、Coordinatorの試験1件の書式、CRDD Serverの試験の文字列連結4箇所と未使用import 1件 | `npm ci`と書式・Lintの是正。`package-lock.json`は変更なし |
| Reviewerの読取り方式の変更 | 7件。Codex Reviewerの起動引数、秘密を含むファイルの遮蔽、Reviewerへの投影証跡、試験補助のReviewer用マスク指定 | ReviewerがWorkspaceを読み取り専用で直接読み、秘密を含むファイルを空の同型Mountで覆う方式へ期待値を追従した。本文で秘密を検出した場合は覆ったうえでReviewerを起動し、レビュー範囲の不完全として候補を採用しないことを確認する形へ書き換えた |
| 呼出し方や件数の変更 | 6件。回復時の保存先の受け渡し、Sourceを切り出す試験の依存、Host試験の場合分けの件数、同じブロックでの変数の再宣言、整形で変わった文字列への変異 | 本番と同じ値の受け渡しを代役へ追加した。新しい分岐（Repositoryを取得できない場合）を場合分けに加えた |
| HEADの再観測をしない方針 | 修復中にHEADを動かす試験 | 修復・回復ではGit配置とHEADを再観測しない設計に合わせ、HEADが動いても結果、履歴、終了まで保存されることの確認へ書き換えた。試験名も同じ意味へ変更した |
| 保存領域の使用規則 | CRDD Serverの保存領域検査2件 | Lease・Process処理が受付で確定した保存ディレクトリから保存先を求める方式を認め、内部用の解決関数は引き続き拒否する形へ追従した。Reviewerの名前除外で`.crdd`を比較する3箇所はPath構築ではないため、その比較式だけを検査対象から外した |
| 借用先の確認 | CRDD Serverの借用Workspace試験1件 | 次節の製品変更に合わせ、Directで期待HEADを指定しない場合の受付を確認する形へ変更した |

### 製品の変更

借用先の結合`bindBorrowedExecutionTarget`から、HEADが指すCommitとTreeの実在の確認を外した。結合では、配置の確認、実体の再照合、`.git`と`.crdd`を覆う準備を維持する。期待HEADが指定された場合の照合も維持する。設計文書は[Coordinator](../06_Architecture/Details/coordinator/01_Architecture.md)と[Workspace](../06_Architecture/Details/coordinator/05_Workspace.md)の該当文を同じ内容へ更新した。

この変更には専用の試験を追加しない。通常のTask実行では、開始時のRepositoryの結び付けがHEADのCommitを記録し、以降も同じHEADであることを照合するため、HEADのCommitの存在は手前で保証されている。Commitが必要なIsolatedの作成、候補の固定、取込は、Version Controlがその時点で確認する。外した確認と結果が異なるのは、HEADの参照が残ったままCommitのデータが失われた場合だけである。この場合を正しい動作として固定する試験は作らない、と人間が判断した。

外部の独立レビューは、借用Workspaceの試験が実行前の確認しか通っておらず、今回の変更を検出できないことを指摘した。指摘は正しかった。結合まで通す試験の作成を試みたが、上記の理由でHEADの無い状態はRepositoryの結び付けで拒否されるため、提案された形の試験は今の設計では成立しなかった。

### 長時間試験の計測

`Task終端保存は確認済みOperationだけを原子的に整理する many_operations`は、1件で約4〜7分かかった。一時的な計測を入れて単独で実行し（全体約340秒）、内訳を取った。計測用のコードは計測後に撤去した。

| 処理 | 129件の合計 |
|---|---|
| 履歴の保存`saveRecoveryHistory` | 約229秒（1件あたり約1.8秒） |
| 開始記録の登録`saveOperationStart` | 約21秒 |
| 状態の読取り`readState` | 約22秒 |
| 試験側の準備（Repository検証と借用） | 約1.4秒 |

当時の単一保存では、時間の大半を回復履歴の保存に使っていた。測定は実際の旧Writerで生成した129件を対象とし、書込みを省略した試験との比較ではない。回復履歴の旧公開操作は撤去済みで、この測定は現行の分割保存・試行活動の性能を示さない。

### 未実施の範囲と残るリスク

- 実Dockerを使う`codex-executor-sandbox.integration.test.ts`は、Windowsホスト試験から外して未実施とした。`test:docker-isolation-host`と実AIの試験も未実施である。
- Codex Reviewerの起動引数から`--sandbox read-only`を外し、名前付き権限`crdd-workspace-reviewer`だけにした変更は、実AIでの成立を確認していない。`--sandbox`が名前付き権限を上書きするという変更理由は、コードのコメントにだけ残っている。
- `codex-executor-sandbox`は実Dockerを使うのにWindowsホスト試験へ分類されている。このため、AGENTS.mdでは回帰からこのファイルを外す規則で運用している。分類の見直しは今回の対象外である。
- この結果は全体QAの完成、実境界の成立またはRelease可能を意味しない。

## EIの正式Local Item登録 — 2026-11-11

判断State／History統合のPRL-UT-015／PRL-IT-014をQA-000003へ追加し、同定義は16項目、全13定義は205項目となった。新規2項目はDomain内部の値契約と直接保存境界を対象とし、Coordinator公開入口の成立を意味しない。QA-000012のGroup保持・Query／Summary・Coordinator計測接続をERP-IT-006／007／008として正式登録し、導出元のAnalysis、条件区分、検証項目、中央Local集合へ接続した。2026-11-11時点に全13定義を再計数した設計集合は205項目（QA-000003は16項目、QA-000012は10項目）。過去の日付付き199項目等は各時点の集合であり、現在のPass数ではない。既存ST／UAT・評価候補・時間的出所・全Filesystem Effect 0の義務は緩和しない。[範囲と検証](../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md#ei-qa-link-closure)を参照する。

## PA退役の限定確認 — 2026-11-11

PAのSource・Native成果物・専用工具を撤去し、開発SessionのSource／Git根拠と既存Ownerの制御へ接続した。限定試験と独立レビューを実施し、旧Nativeの保証を新方式へ流用しない。現在の構成、検証結果と制約は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#pa最終退役とsourcegit根拠の維持--2026-11-11)を正本とする。以下のNative残存記述は当時の履歴であり、現在の残件ではない。全体回帰は引き続き保留し、実AI・実Docker・過去保持物は操作していない。

## Runtime StateのNode.js接続 — 2026-11-10

Runtime専用の本番Native呼出しと公開入口を撤去し、固定保存先のNode初期化・実体再照合を既存Storeへ統合した。旧Native保護3試験の成功を流用せず、正常／未作成、途中File、Junction、Root置換、残存Lock、相対設定、部分作成失敗の7追加ケースを実Filesystemで確認した。Provider HomeのNative故障試験は維持する。限定回帰は重複を除き11ファイル155件が成功し、型検査3構成、書式・警告検査、独立再レビューも成功した。既存Host試験2件の固定環境値の期待漏れは試験だけを是正し、検査を緩めず再実行した。試験物は各試験の清掃で回収した。全体回帰・実AI・Docker・過去保持物操作は実施していない。Native内部Protocol・配布物は残存し、PA全廃とはしない。[変更と保証境界](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#runtime-stateのnodejs接続と祖先handle保持の削減--2026-11-10)を参照する。

## Gitメール由来の要求主体 — 2026-11-10

VCの実Git・bin、DMのメール主体検査、Coordinatorの明示CLI引数、Workbench／MCPのローカル入口を接続した。Git設定の実効値・Main／Linked・global include・未設定／不正設定・CLI JSON、メールの大小文字保持と予約prefix不正の拒否を限定試験で確認する。一般のID検査、Native保護・wx排他・保存形式は不変更。メールを本人認証と扱わず、AM入口は既存認証IDを維持する。

本版の限定回帰は10ファイル78件、型検査は7構成で成功した。修正後の再実行は重複計上せず、先行版の54件も流用していない。書式・警告・エラー・差分空白検査が成功し、独立レビュー指摘の是正後、最終再レビューは追加指摘0件。試験物は各試験の清掃で回収した。全体回帰は保留し、実AI・Docker・過去保持物は操作していない。[変更と検証範囲](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#gitメールによる要求主体と明示cli搬送--2026-11-10)を参照する。

## 操作主体とRuntime State保存先の分離 — 2026-11-10

Decision Storeから操作主体の返却を撤去し、上位の主体を判断・実行記録へ伝播する。公開操作・人間判断の是正後回帰19件が成功し、主体欠測・不正でStore open 0、要求との主体不一致拒否、別主体の期限切れ記録のCAS 0と元記録維持を確認した。Coordinatorの製品／試験、Workbench、MCPの型検査と変更Sourceの書式・警告検査が成功。独立レビューの指摘を是正し、再レビューで追加指摘0件。

配布利用側まで再照合し、既存ローカル主体観測を保存非依存へ移管してProject CLIから明示搬送した。不正RootではNative観測・実行とも0、元のRoot拒否理由を維持する。追加入口11件、Worktree・受入等を含む先行40件、MCP定義3件も成功し、再実行の重複を除く7ファイル54件が成功した。配布入口を含む5構成の型検査と最終独立再レビューが成功し、追加指摘0件。試験物は各試験のcleanupで回収した。全体回帰は保留し、実Native保護・実AI・Docker・過去保持物は操作していない。Native保護・既存保存形式は変更せず、AMユーザーへ全入口が統一されたとは主張しない。[変更範囲と制約](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#操作主体とruntime-state保存先の分離--2026-11-10)を参照する。

## Local AppData専用入口退役とMatrixの終了確認 — 2026-11-10

未使用のLocal AppData専用TS API・試験とNative専用mode／frameを撤去した。共用Known Folder取得は保護／Helper内部で維持し、公開一覧・台帳・旧Host代役を追従した。明示targetのNative release Build、固定配布exe、Bootstrap Hashを同期し、公開観測のbootstrapVerified:trueを確認した。配布物は独立した読取り確認でもHash・サイズが一致した。

Matrix両子はready前失敗も元子停止→既存10秒枠のclose確認を経て返る。一次理由と取得済IDを保持し、停止失敗・close事実を別fieldで返すScript契約revision 3へ追従した。ID未取得の子発行後失敗も手動確認要とし、終了未確認でRecoveryを発行しない。局所18件（Rust3、PA3、Checker2、Coordinator10）が成功。固定Node実子2つのSIGKILL・closeと購読解除も含む。型・整形・Warning検査、Rust Clippy／書式、独立レビューは成功し必須残指摘0件。合成Artifact試験物は当該試験のfinallyで回収した。

全体回帰は人間の指示で保留。実Matrix・実AI／Docker・Native保護／修復実境界は未実施であり、PA全廃や全体QAの合格とはしない。過去保持物は操作していない。[変更・配布・検証境界](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#local-appdata専用入口退役とmatrix失敗時の終了確認--2026-11-10)を参照する。

## 任意Desktop管理設定の分離 — 2026-11-10

共通のWindows所在・ユーザーHomeに任意の`desktop.userDataDirectory`を追加した。Desktop未指定の通常初期化、入れ子の捕捉・コピー・凍結、欠測時のDesktop操作発行前拒否と、単独Directory二入口の設定搬送を確認した。修復三経路のPA Known Folder再取得を撤去し、上位が確定した所在を信頼する保証変更を明記した。Path・実体・Scope・保存／IPC・Helper・期限の条件は維持する。

DI関連68件、Executor接続9件、Coordinator起動／Matrix対象3件とメモリ修復結果26件が成功。各型検査、変更Sourceの書式・警告検査、実行／Task設計対応検査が成功し、独立レビューの動作上の必須残指摘は0件。試験Filesystem資源・Native・実AI／Docker資源は作成していない。全体回帰は人間の指示で保留し、Linux／macOS・Engine単独対応、実Windows Desktopの成立、PA全廃を主張しない。[変更・検証と限界](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#任意desktop管理設定の分離--2026-11-10)を参照する。

## PA外の子環境と旧診断口 — 2026-11-10

未使用のCoordinator環境導出口・専用型・二Profileを撤去し、取消分類と必要保証は維持した。空の必須操作集合は既存resolverが拒否し、全保証を宣言したAdapterでも取消対応を誤成立させない。回復Matrixの固定Node子は既存Coordinator設定とNode.jsの所在確認へ接続し、Windowsの自動補完を空値で中立化した13項目だけを搬送する。

局所19件、Coordinator本番・試験の型検査、整形・警告検査、実行／Task設計対応検査が成功し、独立レビューは必須残指摘0件。実子の環境要約確認では秘密値や試験Fileを作成・保存していない。全体回帰は人間の指示により他の残件整理後まで保留。実Matrix・実AI・Docker・過去保持物は操作せず、PA自身のNative保護と旧Host／Native試験のPA利用は残す。全体QA・PA全廃の完了ではない。[変更・結果と限界](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#pa外の子環境と旧診断口の整理--2026-11-10)を参照する。

## DIの明示初期化 — 2026-11-10

DIの限定環境を`initializeIsolation`と`IsolationSettings`へ接続し、二所在のコピー・凍結、可変入力のコピー・固定とgetterの拒否、三用途・単独回収・Desktop操作の搬送を確認した。DI407成功・5対象外、Executor114成功、Coordinator限定8 File99成功。型・書式・警告検査と実行／Task設計対応検査、独立再レビューが成功した。今回の失敗試験が残した4合成Rootと専用TEMPは全量・実体照合後に回収し、全5 Rootの不存在を確認した。

Native APIによる独立したWindows所在証明から、上位設定を信頼するNode.jsのPath確認への保証変更を明示する。PA自身のNative環境・Provider Home保護は維持する。実AI・実Docker、Host実境界、Coordinator全体回帰と全体QAの合格は今回の結果に含めない。[変更記録と回収照合](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#diの明示初期化と子process環境--2026-11-10)を参照する。

## Host回復4失敗の是正 — 2026-11-09

Domainの資源未発行判定と、Coordinator試験の旧Home Owner・所在・wx停止下再入場を是正した。元4件は4成功、共有Workerの認証代役5形と親停止1形も成功。Domain全484件、Coordinator周辺26件、Executor Home境界2件、Lock14件、局所反証2件と型・書式・Lintが成功した。途中候補の失敗と、周辺試験のOS Temp準備失敗は履歴として分け、検査や保護Policyを緩めずに是正した。

今回の修正中に作成した8試験Rootと専用TEMPは、元実体・Hash・関連Process停止を確認して回収し、全9 Rootの不存在を確認した。その後の人間承認で以前の再現調査4 Root、中断回帰1 Root、空のWorkspace旧2 Rootも回収・不存在確認した。古いHost試験物などDocker影響未確認分は保持継続。物理回収は当時の中断・失敗結果を成功へ変更しない。実AI／実Docker・Coordinator全体回帰は今回未実施であり、先行120分回帰を変更後全体の根拠にしない。詳細と候補別結果は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#4失敗の是正と関連回帰--2026-11-09)、現在の回収状況は[保持物の限定回収](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#承認済み保持物の限定回収--2026-11-09)を参照する。

## Host限定fixture是正の停止 — 2026-11-07（履歴）

以下は当時の経緯である。親120秒中断のWorkspace旧2領域と60分中断回帰領域は、その後の人間承認で回収済み。現在の限定回収状況は上記11月9日節と変更記録を参照し、当時の「未回収」を現在値として扱わない。

最新候補は、人間の追加承認によりCoordinatorの認証限定終了を一般cleanup保存より先に選ぶ最小修正を適用した。Domain保護・DI／Executor製品Sourceは不変。関連メモリ12試験、Domainの一般Writer拒否1試験、関連回帰62件、型・書式・lintと限定独立Source再レビューが成功した。認証の改訂数期待値は一般保存を重ねない14更新へ追従し、一般cleanup保存0回も明示検査した。同じ候補でHost28形が成功し、各成功形の新品領域を回収・不存在確認した。前回の通常回帰は再開時に最終集計を回収できず結果不明となった。制限環境のrename／junction拒否のうち10件は通常権限下で同一試験成功を確認済みで、11月9日のWorkspace限定確認は22成功・約164秒で完走し、当該新品領域を回収した。通常回帰の一回取り直しは親集約枠60分で中断し、最終集計なし・全体結果不成立となった。過去実績74.3分を着手前に照合できていなかった実行計画の不備であり、製品不合格へは換算しない。Source1,133ファイルの不変を確認し、捕捉TAPと新しい領域を保全した。そのrunの自動再実行は行わなかった。続いて人間が承認した120分枠の新しい一回は、同Source・同母集団・非並行・新品TEMPで完走し、1,731成功・失敗0・取消0・skip5（約68.8分）となった。開始前後のSource1,133ファイルHashは一致した。結果記録・Process照合・Identity／閉集合／Hash再照合の後、今回Rootだけを回収しENOENTを確認した。結果・回収条件の独立再レビューは残指摘0。今回のHost Windows／Windows Process Gate除外portable通常回帰は完走した。一方、過去の二つの親120秒時間切れRootを含む旧保持試験物は未回収で、過去影響確認・全体QAは未完了。実AI・実Docker・全体QA合格は主張しない。以下は先行経緯であり、現在値は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#認証終了の保存順序是正現在)に集約する。

先行の是正候補では全子入口のProcess既定拒否、同期／非同期の明示分類、Native読取りの固定条件、通常CLI／直接回収の同じ代役応答を接続した。メモリ内七試験とCoordinator型・書式・lint検査は成功した。限定レビュー後のHost代表四例は合成応答の不一致で不合格停止し、Proxy環境の空文字固定と試験のundefined期待の差を試験側で是正した。診断は元例外を遮断し、非秘密の数値位置等だけを返す。以下の是正未完了記述は先行停止時の履歴とし、現在候補の結果は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#認証終了の保存順序是正現在)で区別する。

その後、identified／none／null_outcome／AはHost保存・清掃・新品Root不存在まで成功した。Aで判明した再入場引数とasync回収APIの待機漏れは試験側だけで是正し、メモリ八試験・静的検査・独立再レビューが成功した。残24形は失敗時停止で確認中であり、未実行分は合格に含めない。ガード適用後の先行失敗四Rootだけは、元Identity・全manifest再照合後に個別回収・不存在確認済みで、過去のDocker影響未確認分は保全を継続する。

追加許可された今回の所有Labelに限定するDocker読取りは、固定Engine Pipeが存在せずexit 1で停止した。最初のContainer一覧一件だけを要求し、残りの要求は発行していない。資源の現在不存在・過去Effect 0は未確認である。Docker起動・再起動・更新・削除は行わず、試験物は保全を継続する。自作の空configは回収・不存在確認済みである。

通常none形は現行保存契約への追従後に成功したが、特殊形・全件回帰は未合格である。同期だけの試験代役が非同期Process入口を覆っていないことを確認し、実Docker CLIが発行された可能性を否定できないため試験を停止した。今回の親子Process残存0は確認したが、実資源への影響・過去Effect 0は未確認。Docker読取りも追加許可なしには行わず、試験物は保全中である。非同期入口の是正・非Process反証・独立レビューと回収は未完了。[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#host限定fixture是正の途中停止--2026-11-07)を現在の停止根拠とする。

## NamespaceのNode統合 — 2026-11-07

通常回復Namespaceの保護Policy変更を人間が承認し、本番生成を既存Node処理へ直接接続した。最終PA73・Coordinator記録／生成／再入場42・Checker20・VC13件が成功した。Rust30件（実環境向け9件未実施）、DI402件（5件対象外）、Executor114件も成功。型・書式・Clippy・Catalog431件整合を確認した。一方、追加したHost限定回帰は既存fixtureの親準備と資源記録契約の不整合で失敗し、今回試験物を保全中である。今回対象のSource・文書の限定独立再レビューは完了し、残る必須指摘は0件。退役したSID／DACL・祖先HandleのOracleをNode成功へ換算せず、全体回帰・全清掃・正式QA全体・実AI・Dockerの成立を主張しない。[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#namespace初期化のnode統合--2026-11-07)が配布物Hash・原因の境界・残件を所有する。

## Namespace旧子の撤去 — 2026-11-06（履歴）

親＋Recovery Directoryの保護を維持し、旧終端子の作成・検査・専用診断を退役した。PA96・Coordinator8・Checker35・VC13件とNamespace純値／Protocol4件が成功した。新品自己生成fixtureでは作成・reuse・不適合拒否・旧子無変更・回収後不存在を確認した。既存保持物や保護Policyは変更していない。結果・制限環境でのEffect前停止・Node統合未実装は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)へ接続し、正式QA全体へ一般化しない。

## 本番未使用の端末・旧Root観測の退役 — 2026-11-06

端末5 Source・旧Root観測・Reader登録・AppContainer受付・未使用停止Wrapperと専用試験を退役した。共有Home Hash・SID反例は存続Ownerへ移し、共有Pipe・Namespace・実停止能力は維持する。PA96・Coordinator24・Executor7・Checker35・VC13件成功、Rust28成功・12既存ignored、旧CLI拒否2成功、Catalog439件valid。正式QA全体・実AI／Docker E2Eへ一般化しない。[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)に独立レビューと未実施範囲を接続する。

## 未接続Host終端機能の退役 — 2026-11-06

Host終端記録・専用caller Leaseと専用検証を代替なしで退役した。Namespaceの共有処理・診断は維持し、共有Pipeと通常Recoveryは変更しない。限定回帰はPA108・Coordinator25・VC13・Checker35件成功。Rust全target確認、Namespace関連4件成功・4件ignored、旧CLI拒否1件成功。Catalog444件validは静的整合であり、正式QA全体の成立ではない。独立レビューの現在結果・影響範囲は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)へ接続する。実AI・Docker・過去保持物は操作しない。

## Checker全体回帰50失敗の是正 — 2026-11-06

試験前提・故障注入・依存コピー・固定期待値の六系統を試験側で是正し、最終全体回帰は23 File／432 Case、431成功・失敗0・取消0・既存対象外1、exit0で完走した。静的検査、Catalog449件整合と独立レビューの指摘是正も完了した。製品Source512 Fileは作業前後で完全一致し、公開API・探索・安全検査は変更していない。既存二Suiteの台帳終了後確認事項だけを追従し、Suite ID・QA／Local Item・段階は維持した。

Repository自身のChecker実行は別軸で3,760指摘（リンク／アンカー3,753、品質関係・件数7）により未合格であり、npm test全体Gate・正式QA・Releaseの成立とはしない。以下の「全体回帰未成立」は各先行候補の履歴である。結果、是正範囲、未実施は[変更記録](../99_Roadmap/Changes/CHG-000082/checker-responsibility-boundary.md)に集約する。実AI・Docker・過去保持物は操作していない。

## Checkerの責務境界 — 2026-11-06

Checkerは成果物・ID・参照・台帳・関係の構造整合に限定し、Source内部の命名・Header・skip推定を撤去した。コード規約の意味は独立レビュー、構文・型・書式は言語標準ツールが確認する。関連Checker26件とDomain15件は成功し、Catalog449件validを確認した。構造登録の成功は試験実行・合格ではない。責務境界整理直後の候補では診断・集計契約等の全体回帰が未成立だった。今回の試験回帰の現在結果は上節へ更新した。以下の命名・Header全体未合格の記述は旧検査時点の履歴として保持し、Source全件是正済みへ読み替えない。[変更記録](../99_Roadmap/Changes/CHG-000082/checker-responsibility-boundary.md)に受理条件の変更と未確認範囲を記録する。

## 11SuiteのUT／IT接続是正完了 — 2026-11-06

人間承認によりQA-000007に`RFD-UT-030`を一件追加し、DomainのWorkspace保存値・入力形式を確認する既存二Caseへ接続した。ARCH／DetailのQuality分析・検証設計・Quality Center・Symbol Manifestを追従し、公開集合／実Gitの不適合な接続をこのSuiteから撤去した。対象11Suiteの段階・台帳・全Headerの限定照合、Domain二Case再実行と静的検査は成功した。新義務の正式Local Item評価や全体QA合格は主張しない。実GitのIT-029と過去Evidenceは維持する。全体Header検査の別件と命名・コメント課題は残る。直下の判断待ちは承認前の履歴であり、今回の現在状態ではない。詳細と検査範囲は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)を参照する。実AI・Docker・過去保持物は操作していない。

## 既存試験のUT／IT接続是正 — 2026-11-06、10Suite是正・1Suite判断待ち

Executor七SuiteとCoordinator二Suiteは型・純粋値・有限依存のUTとして既存ERB-UT-023等へ接続し、DI isolation-lifecycleは本番Owner同士を有限CLIへ接続するITとしてERB-IT-004へ追従した。Domain workspace-technical-contractは純粋検査UTだが、既存の公開集合RCM-UT-014、共通Outcome RCM-UT-016、実Git RFD-IT-029とは観測義務が異なる。独立確認で便宜的なUT付替えを撤回し、対象限定のQA義務追加の判断待ちとする。関連107試験と四Package静的検査は成功したが、分類一件と全体Header・命名検査は未完了。規約の全固定tag要求や命名分類の費用をChecker実装の逸脱と区別して[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)へ整理した。規約・Checker判定・正式結果は変更しない。実AI・Docker・過去保持物は操作しない。

## 横断構造Checkerの是正と未完了範囲 — 2026-11-06

PA整理後の既存4失敗について、Rust試験名・公開Module期待値・自動試験登録とHeaderを是正した。関連試験129件（Coordinator9・DI22・Executor58・Domain13・VC2・Workbench25）とRust compile-checkは成功したが、全件走査で責務コメント・参照2,770件、命名1,557件、型分類不能1件の計4,328件と、既存11Suiteの検証段階不一致が露出した。同じ宣言への重複指摘を含む検出件数であり、固有識別子数ではない。横断Checkerは未合格である。Catalog450件validは静的結果であり、検証実施や全体QA合格を意味しない。独立確認を経て広域改名・QA ID付替えを停止し、追加範囲の人間判断を待つ。その後の10Suite是正と残る一件は本書先頭で区別する。実AI・Docker・過去保持物は操作しない。詳細は[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md)に集約する。

## PAの標準API直結と子環境入口 — 2026-11-06

既存PRL-UT-014のPID三値・不正入力時のOS照会0をCoordinatorのLease Owner試験へ移し、PAの専用観測API・Source・旧試験登録を撤去した。既存PRL-UT-006とEST-ST-003の環境検証は共通子環境のOS固定・Profile選択へ追従し、非Windowsの空環境とWindows固定取得不能、Profile欠測、Host TMP／TEMPを区別した。PA143／143、DI402成功・既存対象外5、Coordinatorの限定29＋5＋6件と関連静的検査は成功した。横断構造試験の既存4失敗は未解消であり、全体QA合格としない。実AI・Docker・Host Windowsの実修復・過去保持物操作は対象外とする。[変更記録](../99_Roadmap/Changes/CHG-000082/platform-access-source-structure.md#標準api直結と子環境の重複撤去--2026-11-06)へ結果を集約し、PA全廃・Native不要の実証へ昇格しない。

## Version Controlの技術理由と保存相関 — 2026-11-06

VCのCandidate由来の技術理由をCommit生成・Merge・コピー・差分・一時Index回収へ分離し、既存QA-000007のGit操作・内容読取りとCoordinatorのWorkspace保存試験へ接続した。Domain／Coordinatorの業務Candidateは維持し、旧成功理由の拒否、新成功理由とCommit相関、一次失敗とCleanup未確認の保持を確認した。最終VC全回帰84／84、関連保存・Git試験8／8、純粋契約3／3、関連Object読取り・配置41成功・環境対象外1、静的検査と限定独立再レビューを確認した。公開入口・安全検査・処理順序・期限は変更しない。対象結果と試験領域の是正、実行環境による制約は[変更記録](../99_Roadmap/Changes/CHG-000082/version-control-source-structure.md#candidate由来の技術理由内部名の是正2026-11-06)へ集約し、限定回帰を全体QA成立へ昇格しない。実AI・Docker・過去保持物操作と旧保存物の自動移行は対象外である。

## DI内部関数名と利用側の追従 — 2026-11-06

DI内部22関数の責務名への改名は、既存ERB-IT-004の公開／内部境界、ERB-IT-014の修復・再起動の有限結合、ERB-IT-001の固定Trust契約へ接続した。DI402成功・既存対象外5スキップ、Executor113／113、修復記録47／47、再起動・認証create模擬26／26、Directory bootstrap拒否対照1／1、Trust固定値1／1と関連静的検査を確認した。型・Source切出し・VM注入・namespace参照と現行Architectureを追従し、保存形式・IPC名・公開7関数・判定と期限は維持する。実AI・Docker・Host Windows実Writer／Helper・過去保持物操作は対象外であり、既存の未成立範囲は成功へ昇格しない。[変更記録](../99_Roadmap/Changes/CHG-000082/docker-isolation-source-structure.md)に結果と限界を分離して記録する。

## DI固定構成Ownerと内部型 — 2026-11-06

固定構成のImage Ownerへの統合とDI内部型の短縮は、既存ERB-UT-023（固定値・I/Oなし）、ERB-IT-004（公開境界）、ERB-IT-014（環境操作・修復の有限境界）へ接続した。DI全回帰402成功・既存対象外5スキップ、Executor113／113、保存・利用側の有限試験47／47、関連静的検査と独立再レビューを確認した。追加のHost Windows実Writer試験は中断であり、有限試験の成功と区別する。今回の試験Rootだけは対象確認・回収・不存在確認済みだが、Host全体の資源不存在や実Writer成立は主張しない。実AI・Docker・過去保持物操作は対象外とし、既存の全体QA課題は解消済みにしない。[変更記録](../99_Roadmap/Changes/CHG-000082/docker-isolation-source-structure.md)に条件と限界を記録する。

## Version Controlの公開契約とMain／Linked対照 — 2026-11-06

既存QA-000007のRFD-IT-005／008／014とQA-000001のRCM-IT-004へ、既存Request／Result型のRoot参照、現在Fileの比較基準省略、Main／Linkedの対象分離を接続した。新しい品質項目は追加しない。VC全回帰84／84（実Git・契約・故障代役の試験を含む）、公開Workspace結合1／1、利用側型検査と独立再レビューは成功した。SHA-256は既存Root入口の拒否対照であり、対応成功ではない。制限下の広範囲試験失敗や従来の全体QA未成立を解消済みへ変更しない。試験条件・失敗の区別と結果は[変更記録](../99_Roadmap/Changes/CHG-000082/version-control-source-structure.md#本是正の結果2026-11-06)を参照する。実AI・Docker・過去保持物操作は対象外である。

## 実AI編集とHTTP照会の検証分離 — 2026-10-30

ERB-IT-021の編集ToolはCoordinator公開APIで受付・wait・exact同ID取消・closeを行い、Domain保存の同Request終端を照合する。新しい試験専用子ではAI開始を禁止し、Docker観測だけを合成化し、実Git・Domain保存・両Workspaceの通常コミット／二親マージ／回収を確認する。HTTPを使う既存の通常受付・取消・応答喪失・期限の試験は別に維持する。

開始拒否、wait失敗、期限Abortと取消一回、取消失敗／別ID／未回収、close失敗、Domain欠測／Lock未解放／別ID／非終端／status・reason・cleanup・回復参照・Project・Owner・Lease不一致を反証する。正常結果があってもDomain照合不能なら編集検証成功を返さない。元結果・一次理由と回復参照、既存の全清掃Gate・Source不変確認を維持する。実AI再送・実Docker・過去保持物操作はこの非AI検証に含めず、UI／HTTPの既知故障を解消済みとは扱わない。

## 公開Taskの成功理由と一次失敗の分離 — 2026-10-29

PRL-UT-006では公開・保存の両completedだけ一次失敗nullとし、成功reason保持、片側完了・取消・失敗・不明・記録欠測の既存原因とexact回復参照の保全を確認する。ERB-IT-021の本番Owner／実保存／HTTP子Client結合では、非nullの成功理由がreasonへ残りprimaryFailureだけnullとなることと、取消理由が消えないことを確認する。既存の十五秒期限・清掃Gateは維持し、外部AI・Docker・過去保持物操作は行わない。過去実試験の終了値2を遡及変更せず、今回の非AI是正を再実AIの成功又は元試験の終了値0とは扱わない。

## Docker独自PID上限の撤廃 — 2026-10-29

人間が採用した独自上限撤廃に合わせ、各Containerの生成引数へPID上限を付けないこと、構成照合・回収でPidsLimitの欠測／null／0／-1／外部設定値を固定値不一致として拒否しないことを非AIで確認する。Identity・Image・UID・RO root・capability・Init・Mount・Networkの既存反例は維持する。実Dockerの新規起動・実AI・過去保持物処置は別途承認対象であり、非AI回帰を編集E2E成立へ読み替えない。

## HTTP受信前待機の非AI切り分け — 2026-10-29

ERB-IT-021の検証Clientで要求生成・Header送出直前の時刻を閉形式で搬送し、欠測、逆順、区間外、余分fieldを反証する。専用HTTP子と合成Serverだけで、Server側event loopを有限停止してもClientは送出直前へ到達し、Server受信前の遅延として区別できることを確認する。既存の独立Server＋親22秒停止、通常・切断・15秒期限、同ID取消、応答喪失後の継続を維持する。Observer例外は元結果を変えず、本文を保存せず、時計購読とTimerは終了する。これを過去の実AI試験における停止原因の確定、実AI E2E成功、Timeout緩和の根拠には使わない。

## 合成Taskの説明文限定確認 — 2026-10-29

既存ERB-IT-002の試験専用観測では、元normalizerの返却object／例外同一性、再解析・Secret検査の例外、2048 UTF-8 byte超過・制御文字・Path・秘密風値、呼出し欠測・余剰・role順序差・複数Task・清掃不明を非AIで反証する。専用子Processで実consumerへのModule接続と終了を確認する。ERB-IT-021ではDirect一Taskだけの検証分岐を確認し、Isolatedへ自動進行させない。本文は表示代役への受渡し以外へ返さず、結果JSON・File・自動Logへ保存しない。実AI・端末表示は別途承認が必要であり、未信頼の説明文を故障の実測へ昇格しない。

表示前に結果記録成功とDirect一件の試験物処置結果の相関を確認する。物理削除済みを必須とはせず、故障証拠の意図的保持と実行資源cleanupを区別する。実consumer接続試験は、専用子の実Controller→有限Command→結果正規化→終了の経路でCodex編集・Claudeレビューを順に確認し、実Docker・認証・外部AIは使わない。

## Codex内部errorの有限診断 — 2026-10-29

固定CLIがWarningもerror型へ投影することを前提に、既知警告文面との補助一致を検査する。同一messageのWarning投影と通常ErrorItemの区別不能、全文定型の前後差・改行・未知本文・上限超過の不一致、総数と未分類件数の非減算、本文非搬送をERB-UT-032で反証する。ERB-IT-021では閉形式・総数上限・旧field欠測を維持し、この一致をTask成功や警告由来の確定へ使わない。

既存ERB-UT-032／ERB-IT-021で、[AI Adapterの語句観測契約](../06_Architecture/Details/ai-adapter/01_Architecture.md)を検証する。Host起動・protocol・Tool等の合成errorが異なる有限観測へ変換されること、複数語句の重複、未分類・message欠測、本文／Path／秘密風値の非搬送を確認する。Executorの閉形式検査は部分field、総数超過、負数・非整数・非有限値と未分類との矛盾を拒否する。旧診断の欠測を零補完せず、Coordinatorの公開投影と検証Toolまで値を維持する。語句の観測だけで実Hostの故障原因・発生点・権限不足を確定せず、非AI試験を実AI E2E成功へ算入しない。実行許可・採否・清掃・Timeoutの条件は変更しない。

## Core独立契約の統合状態 — 2026-10-27

DomainのAPI入出力・単一保存設計を、[ARCH追加分析](Analysis/ARCH/quality_analysis.md)、[QA-000003](Definitions/QA-000003/quality_definition.md)、[QA-000008](Definitions/QA-000008/quality_definition.md)、[検証計画](03_Verification_Design.md)へ接続した。設計時点ではSource未実装・追加条件は全件Not Runだった。その後の共通保存・CRUD・公開入口・Executor分離のSource接続と非AI結果は[移管記録](../99_Roadmap/Changes/CHG-000082/runtime-responsibility-realignment-plan.md)を正本とし、当初の未実装表示を現在状態へ流用しない。実データ移行・実AI／Docker・人間操作は別に未実施であり、過去の199項目や局所成功を新契約全体の達成数へ換算せず、全体品質・Release可能とはしない。

B2の端末出力移管で補助Unit項目`EST-UT-016`を追加し、現在の設計集合は13定義・199 Local Itemとなった。検証項目の閉包へ反映したが、正式Pass数・過去Evidenceは更新しない。以下の198項目等の集合は各追加時点の基準として区別する。

## Workbench Framework移行の検証接続（2026-10-20、未評価）

[移管計画](../99_Roadmap/Changes/CHG-000082/workbench-framework-structure.md)のExpress／React Router／TanStack Query置換は既存のWorkbench義務へ接続する。HTTP／操作保存はCPR-IT-010／012、通常公開と取消・終了はERB-IT-021、配置とBody搬送はEST-IT-010・RFD-IT-013、画面・公開CLI・Browser lifecycleはERB-ST-022の現行Local Itemを維持する。Framework導入だけを根拠に項目をPassへ変更しない。

HTTPは基準のMethod・大小文字・末尾slash・HEAD・URL／Query・Header重複・Host／Origin・形式／容量／圧縮・静的配信を比較する。認証前拒否ではOwner呼出しと書込み0、配送後切断では元の結果・取消・Owner joinを別に観測する。Listener closeだけから保留要求・AI Ownerの終了を推定しない。

明示Routeへの接続ではERB-IT-021でraw dot segment・encoded dot segment・absolute-formのWorkspace拒否／旧Candidate拒否・管理HEAD非接続を確認する。absolute-form内の二重slash Pathがhealth・表示・管理・Workspaceの正常入口へ変わらない反証も含める。EST-IT-010／RFD-IT-013では不正Originと不正URLの組合せを421・AM観測0、正規Originの不正URLを固定500・AM観測0として観測し、Expressの先行Path解析や自動応答へ流さない。前段待機後の取消確認をSource照合し、既存の管理保存・一度だけの鍵応答・初回接続・現在認可・取消joinを移管先の本番接続で再検証する。

単体・共有GET編成の移管では、repository-view／shared-viewの本番接続で未知Path・Methodの既存拒否、共有の未処理返却、現在認可の再照合、GETとHEADの通知消費差を維持する。設定・表示状態をawait前に複製せず、同じ参照から従来時点の値を読むこともSource照合する。HTTP・CLI・Browserと利用側閉包を再実行し、今回の局所結果をClient Framework移行や実AI成立へ流用しない。

Repository・Record・AIの明示POSTでは、既存ERB-IT-021へ絶対URL正規化後の配送前拒否・二重slash拒否・末尾slash拒否を追加する。CPR-IT-010／012、RFD-IT-013、EST-IT-002等の既存結合で、単体303／共有JSON、Gitの選択変更だけの処置、Record保存後失効／例外／切断、Profile保存後認可変更、共有活動読取りの取消joinを再確認する。表示変数の集約では、同じ参照を読むこと・更新順・GET通知消費・単体AIと共有Sessionの分離をSource差分へ照合する。変数の参照置換5件と抽出後の局所成功だけでは全回帰・Browser集合の成立を主張しない。

Browserは既存URL・検索・戻る／進む・直接URLと、Principal／Repository切替・失効・pagehide／pageshowを検証する。旧Cache／応答／Tree／Mutation callbackの混入、失敗時の旧内容保持、二重取得、自動再送を反証する。鍵の入力・一度だけの提示をQueryだけでなくMutation Cacheにも渡さない。現行GETの通知消費を考慮し、自動再取得で通知を失わない条件を確認する。

Client配置の移管では、型・純粋検査・選択URL生成を分けた宣言本文と、元の通信・Navigation本文の同値性を照合する。全Browser・通常結合・CLIを再実行し、Node依存閉包はclientへの実行時到達とReact混入を引き続き拒否する。生成Bundleは固定Pathの通常File・Git Indexとの一致を確認し、Source移動によるByte差を検査の免除理由にしない。

React Router置換ではERB-ST-022の実Browserで戻る／進むのfresh取得、同一URLの一回取得、hash-onlyの取得0、遅延応答の取消・非採用、失敗先URLで旧Treeを表示しないことを観測する。既存のGET検索・選択Repository・接続切替・pagehide／pageshow・POST操作の検証は維持する。Sourceでは独自History／POP／Navigation世代の不存在、Router Signal搬送、dispose・Root終了・資格解放を照合する。実Browserの合成終了イベントを実BFCache採用の保証へ広げない。

Query接続ではERB-IT-021の合成I/Oと実Queryで、同用途連続取得、旧finallyと新要求の分離、Caller／Query両取消、接続終了、offline保留なし、失敗再送0、Query／Mutationの終了後Cache空を反証する。秘密風例外は固定理由へ縮小し、鍵専用操作はMutationの許可集合外で送信0とする。ERB-ST-022では既存の接続・権限・管理保存・Profile・内容保存・Git・画面遷移を正式Bundleで回帰する。画面分割は状態寿命と既存DOM・操作回数を維持し、全Client TSXを通常の整形・型・Lintへ接続する。合成取消やCache空から実業務のrollback・実AI成立を推定しない。

表示helperと起動Ownerの移動では、ERB-IT-021の固定Asset・Content-Type・HEAD・未知Path・旧拒否を維持する。CPR-IT-010／012、RFD-IT-013等の本番Reader接続で、Record読取りから資格観測への順序と例外・通知消費が変わらないことを照合する。ERB-ST-022の公開CLIで移動後のdist読取り・起動終了を再確認し、Version Controlの既知Consumer集合と現行SymbolのPathを追従する。固定Assetの共通化を、health形状の統一や新しい静的公開Rootの許可として扱わない。

Build・静的・通常Integration、公開CLI、Browser管理、Visualの集合を区別する。既存の通常`npm test`はIntegration中心であり、System全件完了ではない。外部AI・Docker・②保持物は今回の試験対象外で、実Providerや全体QA・Releaseの未評価を局所回帰から昇格しない。

## MCP公式SDK移行の検証接続（2026-10-20、未評価）

最終接続候補は同じFactoryをHTTPとstdioの要求別SDKへ接続する。既存EST-IT-002へ同一IDの逐次性・出力callback待機・実行中取消とOwner join・小frame待機総量を追加する。公式Clientのmodern固定接続を既存EST-ST-012（公開stdio Process）とEST-ST-003（実HTTP）で確認する。旧Router試験は同じFactoryのSDK受付へ移し、元入力の拒否条件は維持する。局所回帰と独立レビューの完了は、実Provider・Repository全体QA・Releaseの成立を意味しない。

AI履歴Tool（`crdd.list_ai_history`・`crdd.get_ai_history`）と操作の履歴Tool `crdd.list_history` はリポジトリ一件を対象にする（旧 `crdd.get_execution_activity` は撤去）。共有の明示指定、単体の省略と別対象の拒否、現在認可、RESTとの結果一致を確認する。AI履歴の不正な条件と取消済みの要求をReaderの前に拒否することは既存EST-IT-014で確認する。

[移行計画](../99_Roadmap/Changes/CHG-000082/mcp-server-sdk-structure.md)は既存のEST-ST-012／013／015、EST-IT-002／010、CPR-IT-012と初回接続のRFD義務を維持する。AM内部理由・非公開fieldの投影はAMのRFD-UT-020へ、MCPの公開Outcome搬送・byte上限・取消は既存access-management-results試験へ接続する。試験fixtureの旧内部形注入を型付き公開結果へ追従し、不正理由・prototype名・秘密fieldの反証はOwner側へ移す。AM実装・公開契約は変更しない。

HTTPのSDK置換では正常Tool結果だけでなく、不正／重複JSON、未知field、初回確認前後取消、保存成功後のSDK拒否・切断、進行中Ownerのjoin、Signal／Socket終了を同じ公開入口から確認する。SDKが標準で持つ未公開操作を暗黙に有効化しない。HTTPの局所成功をstdio、旧Router撤去、実Client・実Provider、全体QAまたはReleaseの成立へ換算せず、正式項目のOPEN／未評価を維持する。

## Workspace方式の追加統合（2026-10-17）

秘密区分の変更は隔離義務QA-000006の既存Local Itemへ条件追加し、[DI共通方針](../06_Architecture/Details/docker-isolation/01_Architecture.md#workspace-isolation-policy)をDirect／Candidateへ同じ基準で適用する。開発用`.env`の許容と、本番資格・Provider認証・AM鍵の保護を分離する。旧隠蔽試験は当時の反例として保持し、新方針の不合格や正式Passへ流用しない。件数・正式Not Runは変更しない。

Merge後分析と資料更新はTask義務`PRL-ST-001`／`PRL-IT-013`、保存義務`RDL-IT-001`／003へ接続する。分析失敗・取消・再入場、元Merge結果／Ref保持、自動Rollback／修正／Merge再発行0、対象Commitと資料保存の相関を分ける。RFD-IT-029のGit処置だけで後続分析・資料更新の成立を代替しない。

[ARCH追加分析](Analysis/ARCH/quality_analysis.md#workspace方式からの追加導出2026-10-17)の六導出を、Task＝QA-000003、コード候補／人間採用＝QA-000005、隔離＝QA-000006、Repository／内容認可／Git境界＝QA-000007、配置・保持＝QA-000008へ統合する。単純なArtifact増加でQA-IDを追加しない。実Git Worktree／Branch／MergeのLifecycleは既存読取りOracleに収まらないため`RFD-IT-029`をNewとし、他は既存Local Itemの方式別追加条件とする。Direct CRUD・Topic／Meeting提案の意味をコードCandidateへ吸収しない。

現設計集合は13定義・198 Local Item。追加は1件、試験実行・正式Pass増分は0。新方式はすべてNot Runであり、旧Bundle／DI／共有入口のEvidenceは旧対象へ維持する。変更した義務へ適用できない元結果を、新方式の現在Passへ集約しない。詳細なOracle・観測は各QA定義、対象別実行計画は[検証設計](03_Verification_Design.md)が所有する。以下の旧局所経過は当時の結果として保持する。

2026-10-13の旧Shared Host撤去候補：旧GatewayのREST／MCP同一Origin、health、HTTP入口stdin EOFは廃止対象で、新しい二Surfaceの義務へ移植しない。TLS／Origin／Signal／Socket終了は現streamable-http、現在認証・非開示・Profile／活動／内容／Relationはaccess-capabilities、残す4 Adapter Caseはai-profile-adapter／runtime-activity-adapterへ接続する。旧GatewayのRFD-ST-004観測は過去Evidenceとして保持し、新STのPassへ流用しない。正式191項目・QA ID・Not Runを維持する。以下の旧局所結果と未接続表示は当時の範囲である。

2026-10-19にartifact-signing／official-asset-governanceの専用機能を廃止した。該当する旧設計単位は現在のCoveredから外し、既存表のOPENで旧方式の現行未被覆を明示する。廃止した専用機能の再実装待ちではない。素材権利・必要Artifact同一性等の残る上流義務は別に評価する。

成果物種別: Quality統合分析
状態: Canonical
維持責任者: Qual-Lab

移行前の統合候補（現行の受入条件ではない）：最小鍵提示と初回限定接続を既存QA-000007／QA-000009へ接続する。通常提示と本人受領観測外、初回限定discoverと次要求の通常Authorityを分離する。提示前保存・遅延通知・v2相関・保存／応答故障は各Local ItemのOracleで判定し、正式191項目・Not Runを維持する。今回12文書は独立レビュー待ち、Source・本番Consumer・実境界・移行は未完了。以下の旧局所件数を現在候補の実行結果にしない。

直前の活動接続結果はAM現在認可から活動OwnerへのMCP搬送で、関連5Packageの283 Case・静的3軸・Workbench Buildと限定独立再レビュー残指摘0を確認した。詳細は[活動接続の局所結果](../99_Roadmap/Changes/CHG-000082/second-stage-plan.md#現在認可mcpと直接利用側の実装候補--2026-10-12)を参照する。共有Profile管理のmanager／administrator許可は文書24件の独立再レビューを完了し、追加区分のSource・実HTTPは局所候補接続済みである。AM60／AI Adapter30／旧共有バックエンド34／MCP68／Workbench33の計225 Case・静的3軸とWorkbench Build成功。旧共有バックエンド／Workbenchは旧比較Consumerの回帰であり、新RoleのWorkbench本番接続ではない。固定候補の限定独立再レビューはPass・残指摘0で、Repository全体Checkerの既知3057 errorsは未解消。本番Launcher／Workbench・鍵配送・旧REST撤去は未完了。Catalog依存を構成した局所候補ではmanager／administratorが19 Tool、developerが15 Tool、Catalog未構成時は15 Toolとする。QA-000001とQA-000007の既存義務へ接続し、191 Local Itemの正式Not Runを維持する。以下の件数・未接続表示は当時の局所履歴で、現在の完成証明へ流用しない。

前段の認証接続はRFD-IT-013の資格→User→現在Role投影部分と、RFD-IT-024の初回状態非更新。AM全35 Case・静的3軸成功、固定13ファイルの限定独立再レビューPass・残指摘0。同一Lock／改訂、本人情報の閉包、失効・破損・解放不明拒否を観測した。

初回資格保存接続時点の局所履歴：RFD-IT-024の相関・User・初回資格保存部分までSource／Test候補を接続済み。AM全33 Case・静的3軸成功、固定10ファイルの限定独立再レビューPass・全重大度の残指摘0。配送／受領／通常接続、認証・現在認可・本番Host／Consumerは未成立。設計集合191項目の正式評価Not Runを維持する。以下の29 Case以前は各接続時点の局所履歴である。

鍵生成・照合の技術層は既存RFD-IT-017／018のNode crypto部分へ接続する候補である。新Local Itemを追加せず、保存・現在認可・失効・交換・配送・本番Surfaceとの未接続を維持する。AM全29 Case・静的3軸成功は技術局所実行、191項目の正式評価はNot Runである。

以下は初回資格保存接続前の履歴である。初回管理者保存をRFD-IT-024のUser部分へ追加接続した。canonical相関、保存済み同Userへの再入場、生成前拒否、保存途中Process喪失、二Process競合、出版後Lock解放不明を局所確認する。Root準備・鍵・配送・認証・本番Host・初回全体は未成立。新Local Itemは追加せず191項目・Not Runを維持する。下段のUser生成未成立はこの部分接続前の履歴である。

2026-10-12の通常保存Adapter局所実装は既存RFD-IT-021の保存部分へ接続した。新Local Itemを追加せず設計集合191項目を維持する。AM全19 Case・静的3軸成功は部分実行であり、現在認可・六管理操作・初回／鍵処置・公開縦断の全体成立とは分離する。正式項目評価Not Run、Quality Ready未成立を維持する。

以下はUser・初回資格保存接続前の履歴である。初回相関の保存部分をRFD-IT-024へ追加接続した。既存Rootでの排他的baseline作成・読戻し・exact再入場・部分書込み保持・二Process競合・解放不明を局所確認する。Root準備、User生成、鍵、配送、本番Host、初回全体は未成立。191項目・Not Runを維持する。

## 1. 統合の責務

工程別Quality分析で全件処置した検証義務を、意味単位の検証目標へ`Same／New／Merge`で統合する。工程別分析を置き換えず、複数工程の成立条件を一つの検証目標へ接続してもSource固有条件を失わない。

### 1.1 Release適用範囲

Canonical設計集合と個別Releaseの検証対象を分ける。Local Itemを後続版へ移しても、定義、未観測状態およびSource Relationは削除しない。移管はPass、実装済みまたは検証済みを意味しない。

| 対象 | Local Item数 | Release上の処置 |
|---|---:|---|
| Canonical設計集合 | 209 | [Quality Centerの設計集合](01_Quality_Center.md#設計集合)と同期する。先行191項目に共有OAuth・外部ログイン・Gitホスト認可の7項目を加えた198項目、旧Task CLIの `ERB-ST-030` を退役した後の205項目は当時の値。その後、一括試験実行の `CQS-IT-012`・`CQS-ST-012` を退役して203項目とした。さらに、配布物の導入判断と公式素材の検証定義を廃止し、2項目を外部実行境界の検証定義へ移して196項目とし、Design System Builderの10項目を加えて206項目とした。文言の解決の `ERB-UT-055` を加えて207項目、定義書の読取りの `ERB-UT-056` を加えて208項目、系列の自動配色の `ERB-UT-057` を加えて209項目とした。退役した項目（[QA-000006の退役項目](Definitions/QA-000006/quality_definition.md#退役した検証項目)を含む）は現行の件数に含めない。項目数はPass数ではない |
| v0.21 Group A | 130 | v0.21のQuality Gateで評価する。108件観測済み、22件未観測 |
| v0.21からの移管母集団 | 46 | 持越しと後続追加の一覧。現在の個別観測と採用Release Scopeとの対応は[算定Owner](05_Current_Implementation_Reality_Audit.md#13-移管母集団の処置とrelease適用範囲)を参照し、本表で件数を再定義しない |

移管母集団は、v0.22の採用済みRelease Scopeそのものではない。`ERB-IT-018`は[固定された直接境界根拠](../99_Roadmap/Changes/CHG-000082/Evidence/261002_visual-preview-direct-boundary.md)へ接続した。既存Prototype Relationは対象指示として保持するが、完成根拠へ読み替えない。独立Trust評価器・汎用Policy管理は今回の人間判断で開発対象から外した。現在の件数・未観測項目は[Reality Audit](05_Current_Implementation_Reality_Audit.md#12-relation是正結果)、完成範囲は[Roadmap](../99_Roadmap/01_Roadmap.md#12-v0220--project運営複数repository)とScope探索を正本とする。

## 2. Architecture横断モデルの処置

未改造の公式CLIの配布・局所起動と通知・結果は、`coord.codex-provider-runtime`から`ERB-IT-031`と`ERB-UT-023`へ接続する。公開試行から公式CLIを起動し、終了後まで観測する総合確認は`ERB-ST-005`の現行Task経路で扱う。改造CLI固有の024～029と撤去したTask CLIの検証は履歴であり、現行の必須集合・成功根拠に含めない。

現在の試行の取消とServer喪失後の回収は、[共通実行の検証](Definitions/QA-000003/quality_definition.md#共通実行ownerの配置追従)で公開側を、[技術回収の検証](Definitions/QA-000006/quality_definition.md)で資源を扱う。実ローカル待受・実保存と有限代役の観測は、実Provider・Dockerを含む現在のServer経路の総合結果とは区別する。

横断モデルはCanonical IDとは別のIDを発行しない。Architecture全体にまたがる成立条件を、該当する検証目標へ次のように接続する。

| 検証目標 | [Component／責務](../06_Architecture/02_Component_and_Responsibility_Model.md) | [境界／Interface](../06_Architecture/03_Boundary_and_Interface_Model.md) | [Runtime／Data Flow](../06_Architecture/04_Runtime_and_Data_Flow_Model.md) | [故障／回復](../06_Architecture/05_Failure_Recovery_and_Resilience_Model.md) | [配置／実行](../06_Architecture/06_Deployment_and_Execution_Model.md) |
|---|---|---|---|---|---|
| Repositoryと契約移行 | Required | Required | Required | Required | N/A: Runtime配置を所有しない |
| 変更と品質状態 | Required | Required | Required | Required | N/A: 配置差を品質状態の条件にしない |
| Orchestrator lifecycle | Required | Required | Required | Required | Required |
| 投影と出所 | Required | Required | Required | Required | N/A: 投影の意味は配置方式へ依存させない |
| 候補の昇格 | Required | Required | Required | Required | N/A: 正本への昇格契約を特定Process配置へ固定しない |
| 外部Runtime境界 | Required | Required | Required | Required | Required |
| RepositoryとFederation | Required | Required | Required | Required | Required |
| Runtime Data lifecycle | Required | Required | Required | Required | Required |
| 外部送信とTransport | Required | Required | Required | Required | Required |
| 実行記録の公開と再利用 | Required | Required | Required | Required | Required |
| 成果物の理解と工程引継ぎ | Required | Required | Required | Required | N/A: 配置方式ではなく成果物の理解と意味伝播を確認する |

`N/A`は横断モデルを確認しないという意味ではなく、そのモデルが当該検証目標の成立条件を所有しない判断である。


## 3. Architecture詳細設計領域の処置

| 詳細設計領域 | 検証単位 | 接続する検証目標 | Local Item | 処置状態 | 未確認／再評価条件 |
|---|---|---|---|---|---|
| [access-management](../06_Architecture/Details/access-management/01_Architecture.md) | `access-management.current-authorization` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-UT-020`、`RFD-IT-013`、`RFD-IT-033`、`RFD-ST-003` | Covered | 現在の管理認可・対象の認可を検証義務に対応付ける。現行実境界の合格を示さない |
| [access-management](../06_Architecture/Details/access-management/01_Architecture.md) | `access-management.visibility` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-013`、`RFD-ST-004`、`RFD-UAT-007` | Covered | 許可外の対象と秘密の非開示を扱う。実画面の受入結果は別に追跡する |
| [access-management](../06_Architecture/Details/access-management/01_Architecture.md) | `access-management.persistence-outcome` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-021` | Covered | 短期排他内の期待改訂、確定保存と応答不明の区別を検証する。旧鍵の部分回復とは別の導出キー |
| [access-management](../06_Architecture/Details/access-management/01_Architecture.md) | `access-management.host-initialization` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-024`、`RFD-IT-025`、`RFD-IT-031`、`RFD-ST-026`、`RFD-UAT-027` | Covered | 確認済み外部主体による初回設定・明示的な再紐付けを検証する。実アカウントと人間受入の結果は別に追跡する |
| [docker-isolation](../06_Architecture/Details/docker-isolation/01_Architecture.md) | `docker-isolation.lifecycle` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-001`、`ERB-ST-005` | Covered | 元操作・固定構成・実ID・所有Handle終端と不存在を段階別に確認する。新Workspace全Provider実境界は未評価 |
| [docker-isolation](../06_Architecture/Details/docker-isolation/01_Architecture.md) | `docker-isolation.failure-recovery` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md)<br>[Project実行と回復](Definitions/QA-000003/quality_definition.md) | `ERB-IT-003`、`ERB-IT-004`、`PRL-ST-004` | Covered | 一次失敗・清掃不明は技術境界、公開入口から同じ回復参照で再入場する義務は総合試験へ対応付ける。Server喪失後の稼働中の実Docker資源の回収と、実障害での追加二領域の継続は未確認 |
| [docker-isolation](../06_Architecture/Details/docker-isolation/01_Architecture.md) | `docker-isolation.security-boundary` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-001`、`ERB-ST-005`、`ERB-UAT-007`、`ERB-ST-042` | Covered | 作業Tree・Git／内部状態・認証Homeの用途別Mount境界を確認する。局所構成から任意link・全Provider・利用者確認の成立を推定しない |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coord.codex-provider-runtime` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-031`、`ERB-UT-023`、`ERB-ST-005` | OPEN | 配布と局所起動、下位の通知・結果契約、現行Task試行の総合確認を個別に評価する。局所起動を実Providerとの通信や終了後資源の回収の成功へ流用しない |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `coord.provider-attempt` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-032` | Covered | Provider構造化結果の純粋解析・正規化／拒否だけ。実CLI、終了、取消、cleanupは既存IT／STで別評価する |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `coord.provider-selection` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-033` | Covered | Subscription限定の方針記述だけ。実課金・認証・Provider実行や実行Authorityの成立を示さない |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `ai-runtime.catalog-validation` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-UT-001`、`RCM-UT-002` | Covered | 閉じたSchema、秘密値・任意実行入口拒否を局所試験で観測済み |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `ai-runtime.profile-resolution` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-UT-001`、`RCM-IT-005` | OPEN | Consumer間Identity一致は観測済み。採用済みSnapshotの実Provider注入を再評価する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coordinator.provider-availability` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-023` | OPEN | 現在操作と技術選定の照合を確認する。実行時のHome・認証やERB-UT-044の局所入力・権限・隔離は別の確認であり、実行許可の成立を推定しない |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `ai-runtime.catalog-adoption` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-005`、`RCM-IT-010` | Covered | 旧候補のリポジトリ／共有側で保存競合時のEffect 0を観測。現行AI選定の合格根拠には使わない |
| [ai-adapter](../06_Architecture/Details/ai-adapter/01_Architecture.md) | `ai-runtime.profile-administration` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-010`、`RCM-ST-012` | OPEN | Workbench選択Repository設定とMCP旧四Toolの全Role不在を確認する。全宣言Consumer・実Credential・人間操作は未確認を維持する |
| [checker](../06_Architecture/Details/checker/01_Architecture.md) | `checker.generic-core` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>[成果物の理解と工程引継ぎ](Definitions/QA-000013/quality_definition.md) | `RCM-UT-001`、`RCM-UT-002`、`RCM-IT-009`、`RCM-IT-010`、`AUH-IT-002`、`AUH-IT-003`、`AUH-ST-006` | OPEN | `RCM-IT-010`の共有ServerにおけるTool公開境界はv0.22へ移管し、残る項目の意味妥当性を独立レビューする |
| [checker](../06_Architecture/Details/checker/01_Architecture.md) | `checker.distribution-entry` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-008` | Covered | なし |
| [checker](../06_Architecture/Details/checker/01_Architecture.md) | `checker.declared-derived-closure` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-003`、`RCM-IT-004` | Covered | 意味妥当性と移行採用は独立レビューで確認する |
| [checker](../06_Architecture/Details/checker/01_Architecture.md) | `checker.test-runner-lifecycle` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-007` | Covered | 所要時間そのものを品質合否に使わない |
| [contract-migration](../06_Architecture/Details/contract-migration/01_Architecture.md) | `contract-migration.consumer-closure` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-003`、`RCM-IT-004`、`RCM-IT-005`、`RCM-ST-012` | OPEN | `RCM-ST-012`は実Consumerの署名E2E観測待ちである |
| [contract-migration](../06_Architecture/Details/contract-migration/01_Architecture.md) | `contract-migration.vertical-migration` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-003`、`RCM-IT-005`、`RCM-ST-012` | OPEN | 外部実境界は署名E2Eで再評価する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coord.provider-selection` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-016`、`ERB-IT-017`、`ERB-IT-006`、`ERB-IT-008` | Covered | Claude再認証の実Provider／実Home境界は署名STで再評価する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coord.provider-attempt` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md)<br>[外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `ERB-IT-001`、`ERB-IT-002`、`ERB-IT-004`、`ERB-ST-005`、`EST-ST-003`、`EST-ST-005` | OPEN | 独立レビューの遮蔽と起動前拒否は有限代役で確認する。実Providerでの編集とレビューの組合せは別に再評価する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coord.task-recovery` | [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md) | `PRL-ST-003`、`PRL-ST-004`、`PRL-IT-013` | Covered | 実Processの取消・競合完了・再入場で再評価する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coord.docker-repair-handoff` | [Project実行と回復](Definitions/QA-000003/quality_definition.md)<br>[外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `PRL-ST-004`、`ERB-ST-009`、`ERB-IT-014` | OPEN | 現行の実機停止・修復・再起動と再入場を評価する。旧Release間の引継ぎは比較履歴であり、現在の未検証の代用にしない |
| [execution-intelligence](../06_Architecture/Details/execution-intelligence/01_Architecture.md) | `execution-intelligence.record-read` | [実行記録の公開と再利用](Definitions/QA-000012/quality_definition.md)<br>[投影と出所](Definitions/QA-000004/quality_definition.md) | `ERP-UT-006`、`ERP-IT-006`、`ERP-IT-007`、`PPR-IT-012` | Covered | 入力構造のUTと現Query／Summary・Coordinator活動ReaderのIT。旧Reader Portの試験成功は継承しない |
| [execution-intelligence](../06_Architecture/Details/execution-intelligence/01_Architecture.md) | `execution-intelligence.state-projection` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-UT-006`、`PPR-IT-012` | OPEN | EI専用Task投影は退役。ActivityはCoordinator。上位義務全体の成立・UATは別評価 |
| [execution-intelligence](../06_Architecture/Details/execution-intelligence/01_Architecture.md) | `execution-intelligence.temporal-provenance` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-UAT-009`、`PPR-IT-010`、`PPR-UT-013` | OPEN | EI旧鮮度分類は退役。上位の時間的出所義務・既存Ownerは維持し、未評価 |
| [execution-intelligence](../06_Architecture/Details/execution-intelligence/01_Architecture.md) | `execution-intelligence.evaluation-candidate` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-IT-004`、`PPR-UAT-008`、`PPR-UT-014` | OPEN | 現EIは評価候補を生成しない。ARCH-000007の上位義務を削除・免除しない |
| [execution-intelligence](../06_Architecture/Details/execution-intelligence/01_Architecture.md) | `execution-intelligence.record-publication` | [実行記録の公開と再利用](Definitions/QA-000012/quality_definition.md) | `ERP-IT-001`、`ERP-IT-002`、`ERP-IT-003`、`ERP-ST-004`、`ERP-IT-008` | Covered | 複数作成側の実境界で再評価する |
| [mcp-server](../06_Architecture/Details/mcp-server/01_Architecture.md) | `mcp.stdio-transport` | [投影と出所](Definitions/QA-000004/quality_definition.md)<br>[候補の昇格](Definitions/QA-000005/quality_definition.md)<br>[外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `PPR-UT-006`、`CPR-IT-001`、`EST-IT-001`、`EST-IT-002`、`EST-IT-010`、`EST-ST-012` | OPEN | 既存stdio Transportは維持し、Workbenchを含む四Surface同等性`EST-IT-010`はv0.22へ移管する |
| [mcp-server](../06_Architecture/Details/mcp-server/01_Architecture.md) | `mcp.localhost-http-transport` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>[外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `RFD-ST-004`、`EST-IT-001`、`EST-IT-002`、`EST-ST-013` | OPEN | 二Surface化のHost／Origin／TLSと公開HTTP終端をQA正本へ具体化した。旧Gatewayの非開示観測は履歴であり、新経路の成功へ流用しない。実配置・全資源終端は段階5〜7で確認する |
| [活動Context](../06_Architecture/Details/document-model/02_Activity_Context.md) | `project-operation.context-lifecycle` | [候補の昇格](Definitions/QA-000005/quality_definition.md) | `CPR-ST-005`、`CPR-IT-006`、`CPR-UAT-007`、`CPR-IT-008` | OPEN | Topic／Meeting Record Readerは成立。永続Store、全CRUD、Outcome移管、Authorityおよび安全な削除はv0.22で継続する |
| [活動Context](../06_Architecture/Details/document-model/02_Activity_Context.md) | `project-operation.project-projection` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-IT-001`、`PPR-IT-002`、`PPR-ST-005`、`PPR-UT-006`、`PPR-UAT-015` | OPEN | v0.22でProject ProjectionとWorkbench利用側を一体で再開する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coordinator.task-lifecycle` | [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md)<br>[投影と出所](Definitions/QA-000004/quality_definition.md) | `PRL-ST-001`、`PRL-UAT-002`、`PRL-ST-003`、`PRL-ST-004`、`PRL-IT-005`、`PRL-UT-006`、`PRL-IT-011`、`PPR-UT-006` | Covered | なし |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coordinator-task.candidate-adoption` | [明示Gitマージ](Definitions/QA-000005/quality_definition.md) | `CPR-IT-006` | Covered | 明示マージの局所結合。実Providerでの編集から始める一連の経路は、この試験の観測に含めない |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coordinator.acceptance-decision` | [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md) | `PRL-UT-007`、`PRL-IT-008`、`PRL-ST-009`、`PRL-UAT-010` | Covered | 物理StoreはDevelopmentで選択する |
| [coordinator](../06_Architecture/Details/coordinator/01_Architecture.md) | `coordinator.public-application` | [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md)<br>[外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `PRL-ST-001`、`PRL-IT-012`、`EST-IT-001`、`PRL-UT-014` | Covered | なし |
| [executor](../06_Architecture/Details/executor/01_Architecture.md) | `executor.single-provider-attempt` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-002`、`ERB-IT-004` | OPEN | 単段Owner・通知失効・元結果・取消と終了を移管後の非AI回帰で確認する。実AI／Dockerは別許可・未実施 |
| [quality-change-control](../06_Architecture/Details/quality-change-control/01_Architecture.md) | `quality-change-control.audit-set-integration` | [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-IT-001`、`CQS-IT-003`、`CQS-IT-004`、`CQS-ST-008` | Covered | 専門判断の妥当性は各監査で確認する |
| [quality-change-control](../06_Architecture/Details/quality-change-control/01_Architecture.md) | `quality-change-control.remediation-reentry` | [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-IT-001`、`CQS-IT-004`、`CQS-IT-009`、`CQS-ST-009` | Covered | 人間のRisk受容が発生した時点で再評価する |
| [各モデルの保存配置](../06_Architecture/Details/execution-model/03_Repository_Storage.md) | `runtime-data.repository-local-storage` | [投影と出所](Definitions/QA-000004/quality_definition.md)<br>[Runtime Data lifecycle](Definitions/QA-000008/quality_definition.md) | `PPR-UT-006`、`RDL-IT-001`、`RDL-ST-002`、`RDL-IT-004` | Covered | 現行Path移行はReality Auditで確認する |
| [各モデルの保存配置](../06_Architecture/Details/execution-model/03_Repository_Storage.md) | `runtime-data.shared-server-runtime-root` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>[Runtime Data lifecycle](Definitions/QA-000008/quality_definition.md) | `RFD-ST-003`、`RDL-IT-001`、`RDL-IT-003` | OPEN | Runtime Data分類はv0.21で維持し、共有Serverの保存領域と実接続の照合`RFD-ST-003`はv0.22へ移管する。同じ検証義務の追跡を維持する |
| [semantic-coverage](../06_Architecture/Details/semantic-coverage/01_Architecture.md) | `semantic-coverage.meaning-compilation` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-IT-004`、`PPR-UT-016` | Covered | Pilot解除条件は別Changeで判断する |
| [semantic-coverage](../06_Architecture/Details/semantic-coverage/01_Architecture.md) | `semantic-coverage.relation-coverage` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-IT-004`、`PPR-UT-017`、`PPR-IT-018` | Covered | 全Subsystem展開は別Changeで判断する |
| [semantic-coverage](../06_Architecture/Details/semantic-coverage/01_Architecture.md) | `semantic-coverage.bundle-publication` | [Runtime Data lifecycle](Definitions/QA-000008/quality_definition.md) | `RDL-ST-002`、`RDL-IT-007` | Covered | 同時公開競合は実装拡張時に再評価する |
| [verification-runner](../06_Architecture/Details/verification-runner/01_Architecture.md) | `verification-runner.catalog-closure` | [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-UT-010`、`CQS-IT-011` | OPEN | 台帳の検査と変更からの選定を確認する。計画は実施結果ではない |
| [verification-runner](../06_Architecture/Details/verification-runner/01_Architecture.md) | `verification-runner.stage-execution` | [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-UT-010`、`CQS-IT-011` | OPEN | 段階順は計画の単体試験、公開結果への搬送と未起動は結合試験で確認する。先行失敗後の停止と実施結果は実行者の記録で別に確認する |
| [verification-runner](../06_Architecture/Details/verification-runner/01_Architecture.md) | `verification-runner.resource-intensive-gate` | [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-IT-013`、`CQS-ST-013` | OPEN | PT／LT未登録の台帳で条件不足の拒否と、条件充足時も計画専用で試験未起動となることを確認する。実項目選定・実行・上限の強制・回収は別に確認する |
| [verification-runner](../06_Architecture/Details/verification-runner/01_Architecture.md) | `verification-runner.boundary-progression` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-002`、`ERB-IT-004`、`ERB-ST-015` | OPEN | `ERB-ST-015` の段階順と先行未成立時の停止は未確認。Checkerの試験未起動の確認をこの根拠にせず、実施者の段階別記録と実環境のIT／STで確認する |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.definition-driven` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-045`、`ERB-UT-046`、`ERB-UT-047`、`ERB-IT-048`、`ERB-ST-049`、`ERB-IT-051` | Covered | 別の定義一式を渡しても、その定義だけに従って生成・評価することを確認する |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.composition` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-054`、`ERB-IT-051`、`ERB-ST-049`、`ERB-ST-052` | Covered | 一か所の構成の変更が描画・利用関係・構造の表示へ反映され、誤りは止まることを確認する。計算どうしの依存は持たせていない |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.strings` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-UT-055`、`ERB-IT-051`、`ERB-ST-049`、`ERB-ST-050` | Covered | 訳の解決の順、件数、使う場所、誤りの停止を架空の製品で確認する。正式な訳と、実際の言語としての品質は未確認 |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.output-replacement` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-ST-049`、`ERB-IT-053` | Covered | 失敗・中断・競合で前回の出力を失わないことと、同時の実行が互いの領域を消さないことを確認する。機器の停止による書込みの途切れは未確認 |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.renderer-neutral-query` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-ST-049`、`ERB-IT-051` | Covered | Webの実装と見本を読まずに、同じ問い合わせの結果を返すことを確認する。Web以外の描画先での利用は未確認 |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.ui-library` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-ST-049`、`ERB-ST-052` | Covered | 架空の製品とUI-000021で、型・描画・同じ中身になること・上書きの保護を確認する。今のWorkbenchとの接続は、画面の採用の後に確認する |
| [design-system-builder](../06_Architecture/Details/design-system-builder/01_Architecture.md) | `design-system-builder.portable-viewer` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-ST-050`、`ERB-ST-052` | Covered | 写した出力を`file:`で開いて確認する。Chromium以外は未確認 |
| [visual-preview](../06_Architecture/Details/visual-preview/01_Architecture.md) | `visual-preview.local-read-only-preview` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-018` | Covered | localhost読取り専用配信境界を確認する |
| [visual-preview](../06_Architecture/Details/visual-preview/01_Architecture.md) | `visual-preview.browser-lifecycle-observation` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-020`、`ERB-ST-022` | Covered | Listener三値観測、親Browser正常終了／Fallback分離、親終了後に残る子Processへのexactな世代Identity限定Fallback、Identity不一致／未検証時のEffect 0、Graph深度順、cleanup失敗後の後続段実行・Error集約および最終不存在をITで確認する。Workbench実Browser STはReact commit後の全表示条件と通常終了時の資源0を確認する |
| [visual-preview](../06_Architecture/Details/visual-preview/01_Architecture.md) | `visual-preview.actual-browser-zoom` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-ST-019`、`ERB-ST-022` | Covered | 固定Visual成果物の実Browser Zoom 15条件とWorkbench Production DOMのcold相当・連続実行各27条件で、表示品質、画像確定、終了所要時間および終了後資源0を確認する |
| [version-control](../06_Architecture/Details/version-control/01_Architecture.md) | `version-control.root-capability` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-001`、`RFD-IT-002` | Covered | Windows／Linux実境界で再評価する |
| [version-control](../06_Architecture/Details/version-control/01_Architecture.md) | `version-control.snapshot-port` | [投影と出所](Definitions/QA-000004/quality_definition.md)<br>[RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `PPR-UAT-009`、`RFD-IT-008` | Covered | 代替Version Control Adapter実装時に再評価する |
| [version-control](../06_Architecture/Details/version-control/01_Architecture.md) | `version-control.change-publication` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-014`、`RFD-ST-015` | Covered | Stage／Unstage／Commit／確認済み通常Push、通信断、Remote再観測不能、暗黙再送0およびForce Push 0を観測済み |
| [version-control](../06_Architecture/Details/version-control/01_Architecture.md) | `version-control.contract-migration-closure` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-IT-003`、`RCM-IT-004`、`RCM-ST-012` | OPEN | 未使用の合成集合比較API・専用試験は撤去。Root・Snapshot・実利用側閉包の確認と、公開・Release・Recovery等の実System観測を区別し、未実施義務は維持する |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.component-boundary` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-ST-005` | OPEN | Production Sourceと公開Application Contractの接続後に再評価する |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.interface-boundary` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-021` | Covered | 現行の固定Route、loopback、Security Headerと拒否境界だけを確認する。旧相談・候補操作の検証と、AI Adapterの読取り専用結果の検証はこの入口の成立根拠に含めない |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.view-state` | [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-UAT-015` | OPEN | Production DOMで欠測・制限・判断不能を反証する |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.interaction-sequence` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-014`、`RFD-ST-015` | Covered | Token付きProduction HTTP境界と実Browser表示を分け、操作完了後の再観測失敗でもEffect結果を保持することを観測済み |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.resource-flow` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-021`、`ERB-ST-022` | Covered | Server lifecycleをIT、15画面の実Browser Process／Profile／Listener終了後不存在をSTで観測した。正常終了猶予、exact Identity限定Fallback、最終不存在、画像確定待ちおよび終了所要時間を、cold相当と連続実行の各27条件で再確認済み |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.failure-recovery` | [明示Gitマージと候補の昇格](Definitions/QA-000005/quality_definition.md)<br>[RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `CPR-IT-006`、`CPR-ST-005`、`RFD-ST-015` | OPEN | 明示マージの内容競合、応答喪失後の同要求、実行枠の解放不明を結合試験で確認する。他の部分成功・結果不明からの安全な再入場は全画面で未確認 |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.mode-variation` | [外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `EST-IT-001` | OPEN | Repository単体と共有Serverで、同じ許可済み操作の結果の意味を確認する |
| [workbench-server](../06_Architecture/Details/workbench-server/01_Architecture.md) | `workbench.screen-composition` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-021`、`ERB-ST-022` | Covered | ITで公式ロゴとShellを固定し、Production DOMのDirection Aを15画面×3表示Profile×3 ZoomのSTで観測済み。人間UATは別義務として維持する |
| [lock](../06_Architecture/Details/lock/01_Architecture.md) | `lock.cooperative-file-lifecycle` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-003` | Covered | 協調する単一Hostでのwx取得・元世代照合・一回解放・初期化／Crash残存の停止を既存項目へ接続する。各OwnerのScope・保存・CAS・Task判断は既存の利用側検証に維持する。実運用切替・共有Filesystem・全体QAの成立ではない |

各行は詳細設計のQuality引渡し表にある検証単位をそのまま保持する。`Covered`は設計上の接続が完了した意味であり、実装・実行・合格を意味しない。`OPEN`は未確認事項を既存Local Itemへ丸めず、再評価条件とともに保持する。


### 初回Host設定の詳細設計入力

| 詳細設計領域 | 検証単位 | 接続する検証目標 | Local Item | 処置状態 | 未確認／再評価条件 |
|---|---|---|---|---|---|
| [Access Management](../06_Architecture/Details/access-management/01_Architecture.md) | access-management.host-initialization | QA-000007 | RFD-IT-024、RFD-IT-025、RFD-IT-031、RFD-ST-026、RFD-UAT-027 | Defined／Not Run | 確認済み外部主体を使った初回保存と既存管理者の再紐付けを区別する。旧鍵提示・限定接続・旧形式移行は[切替履歴](../99_Roadmap/Changes/CHG-000082/change.md#access-management-retired-design)であり、現行の試験条件ではない。実アカウントと利用者受入は別に評価する |
| [MCP](../06_Architecture/Details/mcp-server/01_Architecture.md) | 共有OAuthと管理境界 | QA-000009 | EST-ST-015（Same更新） | Defined／Not Run | 現在のOAuth認可で許可された操作だけを一覧・呼出しへ通す。無資格・無効資格・権限外の要求で、内容・保存変更・秘密返却はない。管理書込み・内部状態・Host初期化は非公開とする |


| [configuration-model](../06_Architecture/Details/configuration-model/01_Architecture.md) | `configuration-model.package-boundary` | [QA-000001](Definitions/QA-000001/quality_definition.md) | `RCM-UT-014` | OPEN | 詳細設計の同じ導出キーでReader・保存・終了を区別。試験の意味を変更せず、上位搬送・実境界・全体Passへ換算しない |
| [configuration-model](../06_Architecture/Details/configuration-model/01_Architecture.md) | `configuration-model.configuration-contracts` | [QA-000001](Definitions/QA-000001/quality_definition.md) | `RCM-UT-002` | OPEN | 詳細設計の同じ導出キーでReader・保存・終了を区別。試験の意味を変更せず、上位搬送・実境界・全体Passへ換算しない |
| [configuration-model](../06_Architecture/Details/configuration-model/01_Architecture.md) | `configuration-model.configuration-storage` | [QA-000001](Definitions/QA-000001/quality_definition.md)<br>[QA-000008](Definitions/QA-000008/quality_definition.md) | `RDL-IT-001`、`RCM-IT-005` | OPEN | 詳細設計の同じ導出キーでReader・保存・終了を区別。試験の意味を変更せず、上位搬送・実境界・全体Passへ換算しない |
| [document-model](../06_Architecture/Details/document-model/01_Architecture.md) | `document-model.package-boundary` | [QA-000001](Definitions/QA-000001/quality_definition.md) | `RCM-UT-014` | OPEN | 現在Ownerの設計導出と既存Local Itemへの接続。今回の限定確認は全項目Pass・全Consumer・実境界の成立を意味しない |
| [document-model](../06_Architecture/Details/document-model/01_Architecture.md) | `document-model.document-contracts` | [QA-000001](Definitions/QA-000001/quality_definition.md) | `RCM-UT-016`、`RCM-IT-011` | OPEN | 現在Ownerの設計導出と既存Local Itemへの接続。今回の限定確認は全項目Pass・全Consumer・実境界の成立を意味しない |
| [document-model](../06_Architecture/Details/document-model/01_Architecture.md) | `document-model.document-storage` | [QA-000004](Definitions/QA-000004/quality_definition.md)<br>[QA-000005](Definitions/QA-000005/quality_definition.md)<br>[QA-000008](Definitions/QA-000008/quality_definition.md) | `CPR-IT-010`、`CPR-IT-011`、`PPR-IT-018`、`PPR-IT-019`、`RDL-IT-007` | OPEN | 詳細設計の同じ導出キーでReader・保存・終了を区別。試験の意味を変更せず、上位搬送・実境界・全体Passへ換算しない |
| [execution-model](../06_Architecture/Details/execution-model/01_Architecture.md) | `execution-model.package-boundary` | [QA-000001](Definitions/QA-000001/quality_definition.md) | `RCM-UT-014` | OPEN | 現在Ownerの設計導出と既存Local Itemへの接続。今回の限定確認は全項目Pass・全Consumer・実境界の成立を意味しない |
| [execution-model](../06_Architecture/Details/execution-model/01_Architecture.md) | `execution-model.execution-state` | [QA-000003](Definitions/QA-000003/quality_definition.md)<br>[QA-000006](Definitions/QA-000006/quality_definition.md) | `PRL-UT-006`、`ERB-IT-014` | OPEN | 現在Ownerの設計導出と既存Local Itemへの接続。今回の限定確認は全項目Pass・全Consumer・実境界の成立を意味しない |
| [execution-model](../06_Architecture/Details/execution-model/01_Architecture.md) | `execution-model.state-publication` | [QA-000003](Definitions/QA-000003/quality_definition.md)<br>[QA-000006](Definitions/QA-000006/quality_definition.md)<br>[QA-000008](Definitions/QA-000008/quality_definition.md) | `RDL-IT-001`、`PRL-IT-013`、`ERB-IT-014` | OPEN | 詳細設計の同じ導出キーでReader・保存・終了を区別。試験の意味を変更せず、上位搬送・実境界・全体Passへ換算しない |

## 3.1 退役した設計単位の処置

以下は現行詳細からの引渡しではない。旧単位を消して義務を免除せず、現在Ownerの対応・撤去保証・未接続を区別する。全行OPENであり、旧Coveredや過去試験を現在の成立へ流用しない。旧Domainの依存・公開・配置・結果・保存は上記3モデルへ、利用側閉包・配布IdentityはChecker／Coordinator／Releaseへ戻す。PAのEffect前記録・対象相関・終了と回収はCoordinator／DI／Executor／Lockの既存契約に残し、SID／DACL／Handleと私有Native Protocolは撤去する。旧共有バックエンドの認証・認可はAM、活動は文書モデル、投影はCoordinator／Workbench。独立Trust評価器・公式素材の専用記録機能は開発残件から外す。既存Ownerの確認と素材文書による人間判断は維持する。

| 領域 | 処置の追跡キー | 保持する目標とLocal Item | 現在の処置 |
|---|---|---|---|
| `domain-model` | `crdd-domain-library.dependency-direction` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>`RCM-IT-009`、`RCM-IT-013` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.public-surface` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>[成果物の理解と工程引継ぎ](Definitions/QA-000013/quality_definition.md)<br>`RCM-IT-009`、`AUH-IT-002`、`RCM-UT-014` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.source-layout` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>`RCM-IT-009`、`RCM-IT-015` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.consumer-closure` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>`RCM-IT-003`、`RCM-IT-004` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.result-boundary` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>[成果物の理解と工程引継ぎ](Definitions/QA-000013/quality_definition.md)<br>`RCM-IT-011`、`AUH-IT-002`、`RCM-UT-016` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.repository-boundary` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>`RFD-IT-012` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `domain-model` | `crdd-domain-library.distribution-identity` | [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md)<br>`RCM-IT-008`、`RCM-IT-009` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| アクセス管理 | `access-management.workspace-access-boundary` | [RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>`RFD-ST-003`、`RFD-ST-004`、`RFD-IT-013`、`RFD-ST-016` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| 横断投影 | `workbench.repository-federation` | [投影と出所](Definitions/QA-000004/quality_definition.md)<br>[RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>`PPR-IT-001`、`PPR-IT-002`、`PPR-ST-005`、`RFD-ST-004`、`RFD-IT-009`、`RFD-ST-010` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| ランタイム間の引継ぎ | `coordinator.context-handoff` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md)<br>[RepositoryとFederation](Definitions/QA-000007/quality_definition.md)<br>[外部送信とTransport](Definitions/QA-000009/quality_definition.md)<br>`ERB-IT-010`、`RFD-IT-011`、`EST-UAT-009`、`ERB-ST-013` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `platform-access` | `platform-access.process-boundary` | [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md)<br>[外部Runtime境界](Definitions/QA-000006/quality_definition.md)<br>`PRL-ST-003`、`ERB-IT-001`、`ERB-IT-002`、`ERB-IT-003`、`ERB-IT-004`、`ERB-UT-044` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |
| `platform-access` | `platform-access.docker-repair` | [外部Runtime境界](Definitions/QA-000006/quality_definition.md)<br>[Runtime Data lifecycle](Definitions/QA-000008/quality_definition.md)<br>`ERB-ST-009`、`RDL-ST-002`、`ERB-IT-014` | OPEN。旧機構の成立要求ではなく、上記現在Ownerで必要な義務を照合する。未知の保持物は変更しない |

## 4. 検証項目の閉包

Source IDごとの検証義務は各工程の`Analysis/<工程>/quality_analysis.md`、Architecture横断条件は§2、詳細設計から受け取る条件は§3が所有する。各Quality定義は、それらを次のLocal Item集合へ具体化する。[退役したTask CLIの検証](Definitions/QA-000006/quality_definition.md#退役した検証項目)は履歴欄だけに保持し、この集合に含めない。Local Itemをこの表に載せるだけでは意味Coverageとせず、個別Definitionの刺激、観測、期待理由および終了後条件を独立レビューする。

外部Runtime境界の `ERB-ST-011` と `ERB-IT-012` は旧方式の比較専用である。定義との対応は下表に残すが、現行の必須試験と成功根拠には含めない。

| 検証目標 | Local Item集合 | 入力Coverage | Architecture入力 |
|---|---|---|---|
| [Repositoryと契約移行](Definitions/QA-000001/quality_definition.md) | `RCM-UT-001`、`RCM-UT-002`、`RCM-IT-003`、`RCM-IT-004`、`RCM-IT-005`、`RCM-UAT-006`、`RCM-IT-007`、`RCM-IT-008`、`RCM-IT-009`、`RCM-IT-010`、`RCM-IT-011`、`RCM-ST-012`、`RCM-IT-013`、`RCM-UT-014`、`RCM-IT-015`、`RCM-UT-016` | 6工程のAnalysis §3 | 本書§2／§3とchecker／contract-migration／crdd-domain-library／version-control |
| [変更と品質状態](Definitions/QA-000002/quality_definition.md) | `CQS-IT-001`、`CQS-IT-002`、`CQS-IT-003`、`CQS-IT-004`、`CQS-ST-005`、`CQS-UAT-006`、`CQS-UAT-007`、`CQS-IT-008`、`CQS-ST-008`、`CQS-IT-009`、`CQS-ST-009`、`CQS-UT-010`、`CQS-IT-011`、`CQS-IT-013`、`CQS-ST-013` | 6工程のAnalysis §3 | 本書§2／§3とquality-change-control |
| [Orchestrator lifecycle](Definitions/QA-000003/quality_definition.md) | `PRL-ST-001`、`PRL-UAT-002`、`PRL-ST-003`、`PRL-ST-004`、`PRL-IT-005`、`PRL-UT-006`、`PRL-UT-007`、`PRL-IT-008`、`PRL-ST-009`、`PRL-UAT-010`、`PRL-IT-011`、`PRL-IT-012`、`PRL-IT-013`、`PRL-UT-014`、`PRL-UT-015`、`PRL-IT-014`、`PRL-UT-016`、`PRL-UT-017`、`PRL-IT-017` | 6工程のAnalysis §3 | 本書§2／§3とDomain内部の判断State／History、orchestrator／coordinator／platform-access |
| [投影と出所](Definitions/QA-000004/quality_definition.md) | `PPR-IT-001`、`PPR-IT-002`、`PPR-IT-003`、`PPR-IT-004`、`PPR-ST-005`、`PPR-UT-006`、`PPR-UAT-007`、`PPR-UAT-008`、`PPR-UAT-009`、`PPR-IT-010`、`PPR-UT-011`、`PPR-IT-012`、`PPR-UT-013`、`PPR-UT-014`、`PPR-UAT-015`、`PPR-UT-016`、`PPR-UT-017`、`PPR-IT-018`、`PPR-IT-019`、`PPR-UAT-020` | 6工程のAnalysis §3 | 本書§2／§3とWorkbenchの横断投影／execution-intelligence／mcp／project-operation／orchestrator／runtime-data／version-control |
| [候補の昇格](Definitions/QA-000005/quality_definition.md) | `CPR-IT-001`、`CPR-UAT-002`、`CPR-UAT-003`、`CPR-IT-004`、`CPR-ST-005`、`CPR-IT-006`、`CPR-UAT-007`、`CPR-IT-008`、`CPR-IT-010`、`CPR-IT-011`、`CPR-IT-012` | 6工程のAnalysis §3 | 本書§2／§3とCoordinator・CRDD Server・Version Controlの現行接続 |
| [外部Runtime境界](Definitions/QA-000006/quality_definition.md) | `ERB-IT-001`、`ERB-IT-002`、`ERB-IT-003`、`ERB-IT-004`、`ERB-ST-005`、`ERB-IT-006`、`ERB-UAT-007`、`ERB-IT-008`、`ERB-ST-009`、`ERB-IT-010`、`ERB-ST-011`、`ERB-IT-012`、`ERB-ST-013`、`ERB-IT-014`、`ERB-ST-015`、`ERB-UT-016`、`ERB-IT-017`、`ERB-IT-018`、`ERB-ST-019`、`ERB-IT-020`、`ERB-IT-021`、`ERB-ST-022`、`ERB-UT-023`、`ERB-IT-031`、`ERB-UT-036`、`ERB-UT-034`、`ERB-UT-032`、`ERB-UT-033`、`HST-UT-001`、`ERB-UT-024`、`ERB-UT-040`、`ERB-UT-041`、`ERB-UT-042`、`ERB-UT-043`、`ERB-UT-044`、`ERB-IT-032`、`ERB-ST-042`、`ERB-UT-045`、`ERB-UT-046`、`ERB-UT-047`、`ERB-IT-048`、`ERB-ST-049`、`ERB-ST-050`、`ERB-IT-051`、`ERB-ST-052`、`ERB-IT-053`、`ERB-UT-054`、`ERB-UT-055`、`ERB-UT-056`、`ERB-UT-057` | 6工程のAnalysis §3 | 本書§2／§3とcoordinator／crdd-server／docker-isolation／platform-access／visual-preview／design-system-builder／workbench／lock |
| [RepositoryとFederation](Definitions/QA-000007/quality_definition.md) | `RFD-IT-001`、`RFD-IT-002`、`RFD-ST-003`、`RFD-ST-004`、`RFD-IT-005`、`RFD-UT-006`、`RFD-UAT-007`、`RFD-IT-008`、`RFD-IT-009`、`RFD-ST-010`、`RFD-IT-011`、`RFD-IT-012`、`RFD-IT-013`、`RFD-IT-014`、`RFD-ST-015`、`RFD-ST-016`、`RFD-IT-017`、`RFD-IT-018`、`RFD-IT-019`、`RFD-UT-020`、`RFD-IT-021`、`RFD-ST-022`、`RFD-UT-023`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027`、`RFD-IT-029`、`RFD-UT-028`、`RFD-UT-031`、`RFD-UT-032`、`RFD-UT-033`、`RFD-IT-031`、`RFD-IT-032`、`RFD-IT-033`、`RFD-IT-034`、`RFD-UT-035`、`RFD-UT-036` | 6工程のAnalysis §3と初回接続節、Detail3処置行 | 本書§2／§3とaccess-management／domain-model／mcp-server／workbench-server／version-control |
| [Runtime Data lifecycle](Definitions/QA-000008/quality_definition.md) | `RDL-IT-001`、`RDL-ST-002`、`RDL-IT-003`、`RDL-IT-004`、`RDL-UT-005`、`RDL-UAT-006`、`RDL-IT-007` | 6工程のAnalysis §3 | 本書§2／§3とplatform-access／runtime-data |
| [外部送信とTransport](Definitions/QA-000009/quality_definition.md) | `EST-IT-001`、`EST-IT-002`、`EST-ST-003`、`EST-IT-004`、`EST-ST-005`、`EST-UAT-006`、`EST-UAT-007`、`EST-UAT-008`、`EST-UAT-009`、`EST-IT-010`、`EST-ST-011`、`EST-ST-012`、`EST-ST-013`、`EST-IT-014`、`EST-ST-015`、`EST-UT-016`、`EST-UT-017` | 6工程のAnalysis §3 | 本書§2／§3とcoordinator／crdd-server／mcp／orchestrator／platform-access／workbench-ui |
| [実行記録の公開と再利用](Definitions/QA-000012/quality_definition.md) | `ERP-IT-001`、`ERP-IT-002`、`ERP-IT-003`、`ERP-ST-004`、`ERP-IT-005`、`ERP-UT-006`、`ERP-UAT-007`、`ERP-IT-006`、`ERP-IT-007`、`ERP-IT-008` | 6工程のAnalysis §3 | 本書§2／§3とexecution-intelligence |
| [成果物の理解と工程引継ぎ](Definitions/QA-000013/quality_definition.md) | `AUH-UAT-001`、`AUH-IT-002`、`AUH-IT-003`、`AUH-ST-004`、`AUH-ST-005`、`AUH-ST-006` | 6工程のAnalysis §3 | 本書§2／§3とchecker／crdd-domain-library／crdd-server |

## 5. UI／SPEC Detail入力の現在状態

| Source Layer | 対象 | 現在状態 | Qualityでの処置 | 戻り条件 |
|---|---|---|---|---|
| Definition | v0.21のUI／SPEC Definition | Covered | 既存Quality AnalysisとQA Definitionへ統合済み | N/A: v0.21契約で閉包済み |
| Detail | 20 SCR、20 PRT、32 Interaction、30 BHV | Covered | [Detail Quality分析](Analysis/Detail/quality_analysis.md)で全数処置し、Source Definition由来の既存QAへ具体的観測条件として統合する | Product固有Visual／CMPを発行した時に再分析する |

## 鍵の期限なし方針の接続 — 2026-10-11

鍵の期限なし（2026-10-11）は既存QA-000007／RFD-ST-003・RFD-IT-013・RFD-UAT-007へ統合する。時間だけ経過した同じ有効鍵、明示失効・交換後の旧鍵、Role／詳細権限／Exposure変更後の現在認可を別に評価する。新Local Itemなし、更新項目Not Run、Source／Store／本番資格接続・新Evidence未完了。

## Checklist

- [x] 全Canonical IDを一件以上のQuality Analysis行で処置した
- [x] Source固有の成功、失敗、Riskおよび未確認事項を保持した
- [x] UI／SPEC Definition由来とDetail由来の検証義務を区別して統合した
- [x] Source ID、検証目標、試験段階およびLocal Itemを一意に接続した
- [x] 5横断モデルと全Architecture詳細設計領域を処置した
- [x] Quality Integrationだけで第三の要求・設計・検証契約を作っていない
- [x] 上流の未確認事項をUAT、OPEN義務または上流再開のいずれかへ処置した
- [x] 検証目標とLocal Itemの重複、孤立および未接続を残していない
- [x] 現行Source、TestまたはEvidenceからCanonical検証義務を逆算していない
