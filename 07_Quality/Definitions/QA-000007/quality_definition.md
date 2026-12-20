# QA-000007 リポジトリ境界とFederationの検証定義

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

分割前の利用者成果の検証範囲は[旧番号との対応](../../Analysis/UX/quality_analysis.md#既存の検証目標との対応)で確認する。現行UCへのリンクは旧検証結果の引き継ぎを意味しない。

## v0.22の初回設定・管理境界

現在の初回設定は、Host CLIで明示的に開始し、確認済みの外部アカウントを最初の管理者として保存する。旧接続鍵の提示・交換・限定接続確認を記述する以下の旧方式の条項と過去結果は、現在の受入条件・合格根拠にはしない。現在のMCP公開境界は [QA-000009の EST-ST-015](../QA-000009/quality_definition.md#3-検証項目) が所有する。

- `RFD-IT-024`：初回保存前に本人・入力・対象保存先を確認する。成功時は管理者を一人だけ確定し、旧鍵を発行しない。保存ロック内で、現在状態または未確定保存ファイルが存在する場合と、保存先の実体が一致しないか観測不能の場合は新規保存しない。旧方式固有の保存先は探索しない。
- `RFD-IT-025`：元の保存材料と現在状態を確認し、不明を未初期化へ読み替えない。既存管理者の再紐付けでは新しい利用者を作成せず、旧紐付けの認可を無効にする。現在状態を推定で補わない。
- `RFD-ST-026`／`RFD-UAT-027`：実Hostからの外部ログイン・初回設定・再紐付けの縦断と利用者理解はそれぞれ別に評価する。局所的な保存・合成認証・拒否試験では合格としない。

## リポジトリ登録時の配置確認

登録の既存試験では、本人・管理許可・期待改訂・入力が不成立なら対象ディレクトリを観測しないことを確認する。認可後も、観測不能、固定文書の不一致、許可ルート外、配置の再確認失敗で保存前に止まる。登録と内容へのアクセス許可を分けて確認し、これを正式項目全体の合格へ換算しない。

アクセス解決は、単体と共有を区別する。共有は現在の本人・登録とGitホストでの実効権限を評価し、対象・Manifest・接続先の不一致、解放不明を許可にしない。Gitが必要な実行定義ではServerで取得できないとき操作を拒否する。

## 選択Commitの多重起動削減 — 2026-11-20

RFD-IT-029の既存Worktree試験で、1,001個の同一Blob選択と空白・日本語・引用記号を含むPathを実Gitへ渡す。Blob書込み一回・Index更新一回、全変更Path、通常Index／HEAD／Refの不変を確認する。同OIDを期待する二件目だけ内容を変えた負例は、先行Effectを保持して拒否し、一時領域の回収を確認する。実私有Tree読取りの有限応答では正規複数行・空応答を肯定対照とし、終端NUL欠測、空レコード、重複、要求外、非0を拒否する。Gitの30秒期限・出力条件は変更しない。VC単体の成立とCoordinator全量搬送の成立は分けて記録する。

削除元Tree観測の非0終了は、既存の`commit_create_git_failed`を維持し、一時物回収と通常Index／HEAD／Refの不変を反証する。一括Tree照合によって削除前の失敗理由や拒否順序を変更しない。

## 未接続Root保護候補の退役 — 2026-11-19

専用のRoot保護Policy評価・合成Root観測候補は現役のRoot／Path／認可判断に使われていないため、その二試験と登録を退役する。RFD-UT-006のRepository・Project・Binding・Grant・Exposureの既存規則は維持し、未接続候補の削除を当該項目全体の免除や成功へ数えない。Node／VC／各保存Ownerの実体・Link・Root差、現在認可、Lock／Revision、観測不能時停止の検証は従来の実Ownerで継続する。

## モデル接続試験を利用側へ配置 — 2026-11-14

既存RFD-IT-013のCore定義Context→実Writer試験はWorkbenchのruntime-definition IT、RFD-IT-019の許可集合→実本文版→Portfolio試験はWorkbenchのmanagement ITへ移す。全assert・実認可・保存／本文観測・同じfixture清掃を維持し、AM単独の認可検査と上位接続を分離する。内容認可結果のAM所有型とEM受入型は、同じ実値の双方向代入で確認する。新しいQA項目や全体Passは作らない。

## VC管理Fileと内容操作の内部容量追従 — 2026-11-12

VCのGit管理FileReader二経路、local ignoreの解析・更新・再読取り、Path／Tree Cursor・Merge本文・Git User設定とWorktree探索の旧量制約を、同じ完成操作と利用側へ接続する。実Gitで構成できる大きいconfig／exclude／packed-refs等は新品のRepository-local Fixtureで確認し、OS上で生成できない全Path長・巨大列挙の局所対照は実Git境界の成功と区別する。元File／Root／Link・OID／Ref文法・Lock／Revision・Effect／Cleanupの確認と、Process maxBuffer・Ref長Policy・ページ取得枠は維持する。実AI／Docker・全体回帰・過去保持物は操作しない。

期待sizeで読取りBufferを確保しても、その直後の一byte読取りによるEOF観測を省略しない。大きい正常Fileと、期待size後の余分byte・短読・close回数を実Readerへの局所代役で対照し、前後metadataだけから直接EOFを観測したと推定しない。旧容量上限を戻す処置ではない。

## Git Object取得の独自容量・展開制限撤去 — 2026-11-12

既存RFD-IT-008／012で、固定File読取りの旧64KiB／64MiB超、70段Tree／OFS・REF Delta、別Pathで共有するsubtreeの正常取得を確認する。旧`maximumBytes`入力とReader契約の容量fieldは廃止し、未知field拒否・Accessor不実行を維持する。Hash／checksum／宣言サイズ・不正Delta命令／参照・Path／mode／Link・出力先・内容検査の負対照を維持する。

固定ファイル読取りの公開入口では、OFSのゼロ距離・途中で切れた距離とREFの自己参照を拒否し、同じPack内の正常なBlobは読めることを確認する。自己参照に差し替えたTreeは、参照するOIDと内容のHashが一致しないため、確定した不在ではなく読取り不能となる。私有関数への局所入力による試験は廃止し、祖先循環ガードそのもの、祖先集合の解放、距離読取りの内部エラー理由と読取り位置は公開試験の観測範囲に含めない。

Runtime・OSのメモリ／Buffer／Stack限界は残り、致命的OOMやOSによる終了時に結果が返る保証はしない。Pack512MiB超・Index96MiB超の巨大実データは今回未実測とし、Source上の上限撤去と通常Pack回帰を区別する。既存Local Item・正式結果は増減せず、全体回帰・実AI・Docker・過去保持物は対象外。HTTP・MCP・CLI受信量と子Process出力・Timeoutは変更しない。

## 内部管理状態の固定容量制限撤去 — 2026-11-12

既存RFD-UT-028／RFD-IT-021で、旧16MiBを超える有効JSONの解析・User登録・保存と再読取りを確認する。登録時はmanifestが旧1MiBを超えても内容が有効なら登録でき、巨大な不正manifestは拒否してdescriptorを閉じることをRFD-IT-002で対照する。判断H13以降、manifestの読取りは呼出し側（Server）が行い、PROJECT_CONTEXTの内容（巨大・不正を含む）は登録条件にしないことも同じ試験で確認する。登録後に公開範囲を設定し、同じ大容量manifestで現在アクセスと集合再観測も成立することを確認する。RFD-IT-017では大きな状態でも資格生成段階へ進むことと、乱数／KDF／衝突故障時の保存0・Secret返却0・失効事実保全を確認する。容量だけの拒否は撤去し、Schema・現在認可・改訂・元操作・Lock・実体・出版不明の条件は維持する。HTTP・MCP・CLI受信上限は今回対象外。既存項目と正式結果は増減せず、限定実測と全体QAを区別する。

## AM公開集合の追従 — 2026-11-11

既存`RFD-UT-020`の公開集合断面を[AMのRoot公開境界](../../../06_Architecture/Details/access-management/01_Architecture.md#public-surface-closure)へ追従する。実行時30関数とSourceの明示26型を別々の固定集合へ完全一致照合し、内部5関数・3型のRoot再公開を拒否する。保存・鍵交換・Host準備の内部能力を廃止せず、その試験だけを既存宣言元へ接続する。本番Workbench／MCPは残すRoot公開を利用する。既存項目・件数・正式結果は増減せず、限定回帰の実測は変更記録へ残す。局所の成功から実Host／UATや全体QAの成立を推定しない。

後続の内部整理では公開30関数・26型を維持し、Outcome3型の明示契約化と交換Snapshotの型Owner移管を行う。`RFD-IT-017`／`018`の旧個別発行Reader4ケースは、現役の資格管理Readerへ接続する。提示三状態・現在失効、認証・管理者制限、非開示、初回途中・先行材料・読取り／清掃／解放不明を同じ実Filesystem境界で確認する。旧APIの発行ID／User ID引数検査・単件不一致は専用API撤去により適用対象外とし、管理一覧がその引数を受けるとは記載しない。管理者の一覧からの整理済み対象不存在と非認可者の情報非開示を分ける。旧Reader専用処理は残さず、共有の資格構成型とWriterは保持する。正式項目数・結果の変更や検査の緩和はしない。

## Workspace保存値の純粋検査 — 2026-11-06

旧候補の専用保存検査 `RFD-UT-030` は保存互換の撤去に伴い現行の義務から除外した。IDは別の義務に流用せず、当時の結果は変更記録に残す。



B4の借用Tree読取りはVCの`workspace/observation.ts`へ移管する。`RFD-IT-029`でdirty・未追跡・削除・容量境界とHEAD／Index不変、既存`RFD-IT-013`／`PRL-IT-013`の上位結合でPath・case・link／hardlink・深さ・File数・容量・途中差とレビュー投影を維持する。採否・許可Path・Secret・Task Capabilityは上位に残し、Git Snapshotへの置換や既存dirty破棄を行わない。正式結果と歴史Evidenceは配置変更だけでは更新しない。

## Workspaceの内容観測と通常マージの検証条件

公開Workspace操作は、単体では起動時に確定したリポジトリ、共有では明示対象への本人のGitホスト実効権限を使う。`RFD-IT-009`／013とSTで、別対象・権限不足・紐付け喪失・実体差の処置前拒否、待機後の認可、内部パスや秘密を返さないことを確認する。

Workspace内容の読取りでは、親の受付を同じ観測にまとめても、記録と現在の子WorktreeのHEADが異なる場合に変更一覧・ファイルを返さないこと、通常マージに未ステージの作業ファイル変更を含めないことを実Gitで確認する。

VCの単件ファイル読取りでは、全体の`status`を使わず、差分前後の登録とHEADが指すCommitを別々に確認する。Linkedで差分取得直後にHEADまたはWorktreeロックが変わる場合と、直Branchまたはdetached HEADがCommit以外を指す場合は結果を返さない。外部フィルター設定時の拒否と発火なし、内容差し替え・削除・バイナリの扱いも確認する。

同じ段階で親の配置を直接Branch照会に再利用する場合でも、その応答直後に子のGit管理領域が差し替われば、ファイル差分を発行せず停止する。
親指定の単件読取りでは、子の直接読取りと結果が一致し、子の相対Path・Branch・期待HEADが別、子が同じ親の別Worktreeの管理領域を指す、または読取りの途中でHEADが移動した場合は結果を返さないことを実Gitで確認する。

`RFD-IT-029`では通常コミットを入力に、二親マージ、マージ済みの再観測、別Worktreeの拒否、競合をGitに残すことを検証する。未ステージの内容は取り込まない。固定コミット間の差分は現在の作業内容と混ぜない。
記録済みGit資源の回収は、期待OID、実体、使用中のブランチを照合する。Refの除去をGit Objectの抹消と同一視しない。外部実行を含む上位の成立は別に評価する。

## 保存Identity観測の検証条件

RFD-IT-001／002では、normal／linked RepositoryのIdentityを一つの現在配置観測から既存の結果形状で返すこと、偽CapabilityはFilesystem探索前に拒否することを実Filesystemで確認する。構造グラフの照合までの間にRoot／共通管理領域／配置種別の差替え・reparse・観測不能があれば拒否する。次の呼出しでは改めて観測し、完全復帰後の再成立を許す。内部の配置観測をPackage公開APIに追加しない。利用側の別段階でのOwner／Lock失効、書込み・置換・読戻しの拒否条件は既存の保存試験で引き続き確認する。所要時間は計数器なしの同じ合成fixtureで別比較し、性能改善だけを安全条件の成立根拠にしない。

## Workspace方式の追加検証条件（2026-10-17）

`RFD-IT-029`では、通常Repositoryの既存CommitをWorktreeの準備なしで読み、別親・未選択差分・Blob／modeの不一致を拒否し、現在のHEAD・Index・作業内容を変更しないことを確認する。Linked Mergeでは対象Worktreeだけを進め、同じ二親と期待Treeを確認できる場合だけ再適用なしで成功する。親が一致してもTreeが違えば拒否する。上位のMerge中断・保存失敗からの再入場はServerの既存試験で確認する。

配置付き受付は通常／Linkedの両方で一度の観測と既定形の維持を`RFD-IT-001`／002で確認する。固定Objectの検査が正常時に設定本文を初末の二度だけ読み、途中の設定変更・`commondir`出現を発見した場合は後続のGit読取りを発行せず、最後の読取り後の変更でも成功しないことを`RFD-IT-029`で確認する。Merge準備の登録一覧は通常の正本採用で一回、Linkedでは従来の二回を確認する。

前提となる二AdapterのGit読取りは、既存`RFD-IT-005`／008の局所断面として`git-read-command.integration.test.ts`で確認する。外部Diff・textconv・fsmonitorの発火対照→新経路での非発火、元差分とindex bytes、親Git環境／core.worktree差替え、literal Path、linked worktreeを実Gitで観測する。起動失敗・期限・上限と既存理由の保持はProcess差替えで別確認する。新公開API・管理State・実Dockerは使わず、この局所改善をGit Worktree管理や新方式Local Item全体のPassへ昇格しない。

clean／process filterは実Gitの発火対照を置き、新経路では設定存在時にdiffを発行しない拒否を確認する。標準設定観測の正規の不存在と異常・不正出力を区別し、拒否・不明で後続diff0をProcess差替えでも確認する。filter無効化による意味の違う差分は返さず、LFS等の未対応と設定観測の非原子性を限界として保持する。

[Workspace詳細](../../../06_Architecture/Details/coordinator/05_Workspace.md)に従い、`RFD-UT-006`は対象と操作、`RFD-IT-001`／002／008は配置・観測不能、`RFD-IT-009`／013は単体・共有の対象一致と現在認可を検証する。`RFD-ST-003`／004は許可外対象の非開示を確認する。

本節の新方式はすべてNot Run。既存Local Itemの元結果・旧方式のEvidenceは維持し、新方式の実装／接続／実測へ継承しない。詳細Schema・操作許可・dirty／Commit処理の未決は該当実装前の停止条件とする。条件区分は正常・境界・準正常・異常・回復を扱い、UTの値判定、ITの実保存／実Git／実Mount、公開ST、利用者UATを相互代替しない。

`RFD-IT-021`の汎用Store実Filesystem境界は共通wx処理へ接続し、`tests/integration/filesystem-store-lock.contract.test.ts`でRoot／Path境界、同じScopeのReader／Writer、元例外と解放不明の分離、未知の残存停止、PIDベース回復公開入口の不存在を確認する。旧Worker構築とオンライン回復の期待は、採用したA案の適用範囲では現行保証としない。共通LockのITで正規Process間の競合・通常解放・Crash後のFile残存・有限試験の全利用者停止後の明示再入場を観測し、AM／AI設定のITで利用側を結合する。wxは作成を排他するが、所有照合と削除を一体の原子操作にはしない。観測した所有不一致・不明は保全し、非協調Processの最終照合後置換は保証しない。全Consumer・清掃・Recoveryの協調と単一Host・ローカルFilesystemが前提である。旧署名ASTの任意Source改変拒否は再実装しない。CurrentStateも共通wxへ切り替え、同じScopeの競合・Crash残存・停止下再入場を実Node子で確認する。広い保存回帰と初期化失敗の利用側搬送は確認継続中であり、局所2件成功を全保存契約のPassへ昇格しない。

成果物種別: Quality定義
Quality ID: `QA-000007`
検証目標: Repository Root、Repository ID、Project ID、Binding、現在の利用者と管理権限、Gitホスト上の実効権限、Workspaceを別の情報として解決すること。
主な試験段階: Unit／Integration／System／User Acceptance
状態: Canonical
維持責任者: Qual-Lab

## 1. 情報源と網羅条件

現在の実行結果と未観測範囲は[Access Management再編の集約検証結果](../../../99_Roadmap/Changes/CHG-000082/Evidence/261014_access-management-verification.md)とQuality Centerが所有する。以下の局所接続時点のCase数・未接続・Not Run表示は当時の範囲に限り、現行全体の評価として再利用しない。本定義の検証義務と後続実Host ST／人間UATは維持する。

共有GitのBrowser候補は`RFD-ST-015`へ接続する。作業領域パネル（Directを含む）のフォームからの一件のStage／Unstage／Commitと、公開先・Branch・Revisionを表示して確認した通常Pushを自己生成Git／local bare Remoteで観測する。二重送信、確認欠落、未選択Root、処置後GET故障、不正応答、blockedと対象切替後の遅延結果を反証し、再取得はGETだけに限定する。既知完了を後続故障で消さず、旧Git状態とフォームを隠す。局所Browser成功は共有配置・公開Launcher・実行中Git取消や任意hookのProcess tree不存在を代替しない。

共有Workbenchの主体分離は既存`RFD-IT-013`／`RFD-ST-003`／`RFD-ST-022`で確認する。ある利用者の外部ログインが別のブラウザーに本人性を付与せず、各要求は現在の紐付けと当人のロールへ結び付く。共有MCPはOAuthの現在の認可を用いる。失効を別の主体へ波及させず、操作確認値だけで認証しない。合成HTTPの成功を実Browser・実アカウントのST／UATに流用しない。

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
| --- | --- | --- | --- | --- |
| [REQ-000051](../../../01_Discovery/Definitions/REQ-000051/requirement.md) | `req-000051.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | リポジトリ取得後、別Serverなしで標準ツールとAI作業を開始できる。共有Server停止中もリポジトリ内で完結する更新と検証を完了できる。横断入口と手元入口で同じ操作の意味が変わらない。共有Server未設定、停止、利用可能の各状態でリポジトリ内代表作業を実行し、依存と結果差を観測する | IT | `RFD-IT-009` |
| [REQ-000049](../../../01_Discovery/Definitions/REQ-000049/requirement.md) | `req-000049.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | 情報要素ごとに情報源、改訂版、利用範囲を保持する。許可されない、取得不能、競合する情報を推測で補完しない。Packageはタスク目的に必要な最小範囲で、中央の永続正本にならない。単一プロジェクト、複数リポジトリ、複数プロジェクト、部分アクセス、競合を与え、Package内容と欠測、根拠到達を観測する | ST | `RFD-ST-010` |
| [REQ-000056](../../../01_Discovery/Definitions/REQ-000056/requirement.md) | `req-000056.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | 一リポジトリと複数リポジトリのプロジェクトを同じ結果契約で投影する。読めないリポジトリを不存在または正常と扱わず、開示可能な不足だけを示す。同一責務の複数情報源は探索順で選ばずConflictとして返す。完全、部分アクセス、欠測、重複責務、競合改訂版を組み合わせ、投影と非開示を観測する 一プロジェクト一リポジトリと一プロジェクト複数リポジトリを同じ識別情報規則で表せる。リポジトリ名や配置ではなく検証済みBindingからプロジェクト所属と基点フォルダを解決する。同じProject IDでもリポジトリごとの責務とアクセス境界を保持する。単一、複数、移動後基点フォルダ、偽装パス、重複識別情報を与え、Binding解決と拒否を観測する | UT／IT／ST | `RFD-ST-004`、`RFD-IT-001`、`RFD-UT-006` |
| [REQ-000014](../../../01_Discovery/Definitions/REQ-000014/requirement.md) | `req-000014.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | 各AI入口が同じ共通規範と対象正本へ到達できる。AI固有制約を保持しつつ共通判断を入口で再定義しない。同じ変更で入口ごとの行動差がある場合に理由を追跡できる。複数AI入口から同じ代表作業を開始し、読んだ正本、適用規則、権限境界、差分理由を比較する | IT | `RFD-IT-011` |
| [REQ-000051](../../../01_Discovery/Definitions/REQ-000051/requirement.md) | `req-000051.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | 本番ツールのGit利用箇所が履歴管理 Port経由になっている。通常の読取り、編集、Communication操作が未Commit状態でも成立する。CommitやTreeが必要なリリース／根拠境界だけ明示的に改訂版を要求する。未Commit、別Branch、Git 接続部置換、リポジトリ境界不明、リリース固定改訂版を用い、各機能と拒否を観測する | UT／IT | `RFD-IT-002`、`RFD-IT-005`、`RFD-UT-006` |
| [REQ-000029](../../../01_Discovery/Definitions/REQ-000029/requirement.md) | `req-000029.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | Project ID、Repository ID、Repository Roleを分け、Repository Projectionは自らのRole内だけを表す。範囲外Contextを存在開示権限なしに列挙せず、Federationは現在のPrincipalが参照可能なRepositoryだけを対象にする。人間・複数AI・MCP・Workbenchが同じRepository Contextへ到達できることを確認する | IT／ST／UAT | `RFD-IT-011`、`RFD-ST-010`、`RFD-UAT-007` |
| [REQ-000055](../../../01_Discovery/Definitions/REQ-000055/requirement.md) | `req-000055.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | Project ContextからOwner情報と作業対象へ進み、Tree／Diff／Stage／Commit／通常Pushを扱う。Remote・Branch・送信Commitを確認し、Push拒否・通信断・結果不明を成功や暗黙再送へ畳まない | IT／ST／UAT | `RFD-IT-014`、`RFD-ST-015`、`RFD-UAT-007` |
| [REQ-000057](../../../01_Discovery/Definitions/REQ-000057/requirement.md) | `req-000057.qa-000007` | Requirement Definition（成立条件・失敗・検証意図） | 事前登録・招待再発行、表示名、ロール変更、Repository登録・解除を現在の管理認可で判定する。managerはadministratorの表示名やロールを変更できない。共有アクセスは本人の外部ログインとGitホストの実効権限で判定する。ブラウザーとMCPで資格を代用せず、未知・不明・非許可を成功や内容開示にしない。 現在の外部主体・内部利用者・対象登録と本人のGitホスト実効権限を確認する。許可外の存在・名称・件数を開示せず、部分可視を全体の成功へ変換しない。 | IT／ST／UAT | `RFD-UT-020`、`RFD-UT-032`、`RFD-IT-021`、`RFD-ST-022`、`RFD-IT-031`、`RFD-IT-032`、`RFD-IT-033`、`RFD-IT-034`、`RFD-UAT-007`、`RFD-ST-003`、`RFD-ST-004`、`RFD-IT-013`、`RFD-IT-019` |
| [UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md) | `uc-000026.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | 横断機能、Commit済み状態または特定の履歴実装を前提にせず、現在リポジトリで日常作業を開始・継続できる。重要場面「横断利用へ切り替える判断」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。共有Server未設定、未Commitまたは履歴管理の接続部障害による無関係な作業停止を反証する | IT／UAT | `RFD-IT-005`、`RFD-UT-006`、`RFD-UAT-007`、`RFD-IT-009` |
| [UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md) | `uc-000031.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | 論理プロジェクトを一つに見ながら、参照・実行・回復の対象リポジトリと基点フォルダを取り違えずに選べる。重要場面「外部作用（Effect）対象を確定する直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。名前やパスの類似だけから対象識別情報を推定する操作を反証する | IT／ST／UAT | `RFD-ST-004`、`RFD-IT-001`、`RFD-UAT-007` |
| [UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md) | `uc-000050.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | 運用者の許可範囲にある登録対象だけを扱い、本人のGitホスト実効権限で読み取りと書き込みを別々に判断する。管理権限と内容権限を区別し、拒否・確認不能・部分利用を分け、非開示対象の名前・存在・件数を出さない。 | ST／UAT | `RFD-ST-003`、`RFD-ST-004`、`RFD-UAT-007`、`RFD-ST-022` |
| [UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md) | `uc-000027.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | Projectの状況から作業対象へ進み、差分を選んでCommitし、Remote・Branch・送信Commitを確認して通常Pushする。Workbench以外の経路も維持し、拒否・通信断・結果不明時に既知状態と次行動を理解できる | IT／ST／UAT | `RFD-IT-014`、`RFD-ST-015`、`RFD-UAT-007` |
| [UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md) | `uc-000051.qa-000007` | UC Definition（利用者成果・重要場面・重要な失敗） | 確定した未設定での明示的な初回設定、現在認可された通常管理、既存管理者の再紐付けを区別する。回復は同じ利用者と保持情報を維持し、旧紐付けのセッション・認可を失効させる。結果不明なら同じ対象と元の処置を確認し、自動再実行しない。 | IT／ST／UAT | `RFD-IT-021`、`RFD-ST-022`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |
| [IA-000006](../../../03_IA/History/IA-000006/ia_definition.md) | `ia-000006.qa-000007` | IA Definition（情報・関係・状態・見つけ方） | 論理Projectを一つに見ながら、情報源、物理Root、不完全性を取り違えず現在地を判断する。UC-000030: complete／partial／開示制限（restricted）／stale／競合あり（conflicting）／不明（unknown）。UC-000031: 確認済み（verified）／未確認（unverified）／曖昧（ambiguous）／利用不能（unavailable）。UC-000039: complete／partial／開示制限（restricted）／stale／競合あり（conflicting） | IT／ST | `RFD-IT-002`、`RFD-IT-001`、`RFD-ST-003` |
| [IA-000023](../../../03_IA/History/IA-000023/ia_definition.md) | `ia-000023.qa-000007` | IA Definition（情報・関係・状態・見つけ方） | Project ID、Repository ID、Repository Roleで投影範囲を定め、Role外Contextを推測表示せず、Principalが参照可能なRepositoryだけをFederationする。人間、AI、MCPおよびWorkbenchが同じRepository Contextを利用する | IT／ST／UAT | `RFD-IT-011`、`RFD-ST-010`、`RFD-UAT-007` |
| [UI-000007](../../../04_UI/Definitions/UI-000007/ui_definition.md) | `ui-000007.qa-000007` | UI Definition（認識・操作・Feedback・失敗表示） | 人間、複数AI、MCPおよびWorkbenchが同じRepository Project Contextを利用し、Consumer固有Storeを作らず、Repository Role外を推測表示しない | IT／ST／UAT | `RFD-IT-011`、`RFD-ST-010`、`RFD-UAT-007` |
| [SPEC-000011](../../../05_SPEC/Definitions/SPEC-000011/spec_definition.md) | `spec-000011.qa-000007` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: Consumerを変えても同じRepository Project Contextを返す。境界: Repository Role内外とPrincipalの参照可能範囲を分ける。失敗: Consumer固有Store、Role外推測または独自の現在状態を作らない。副作用: Project Contextを読取りで返し正本を変更しない | IT／ST／UAT | `RFD-IT-011`、`RFD-ST-010`、`RFD-UAT-007` |
| [IA-000007](../../../03_IA/History/IA-000007/ia_definition.md) | `ia-000007.qa-000007` | IA Definition（情報・関係・状態・見つけ方） | 一つのRepositoryで日常作業を完了し、必要な時だけ横断情報へ進む。UC-000026: 手元で利用可能（local available）／横断情報源を利用不能（cross-source unavailable）でも継続可能 | IT／ST | `RFD-ST-003`、`RFD-ST-004`、`RFD-IT-009` |
| [IA-000009](../../../03_IA/History/IA-000009/ia_definition.md) | `ia-000009.qa-000007` | IA Definition（情報・関係・状態・見つけ方） | 本人・外部主体・登録・運用者の許可範囲・読み書きと管理能力を個別に識別し、拒否・確認不能・部分利用と非開示を区別する。初回・通常管理・回復の条件を分け、回復では同じ利用者と保持情報、失効した旧セッション・認可、不明時の元処置を分ける。 | IT／ST／UAT | `RFD-ST-003`、`RFD-ST-004`、`RFD-UAT-007`、`RFD-IT-021`、`RFD-ST-022`、`RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |
| [UI-000006](../../../04_UI/Definitions/UI-000006/ui_definition.md) | `ui-000006.qa-000007` | UI Definition（認識・操作・Feedback・失敗表示） | 普段のRepository作業を保ちながら、対象の取り違えを防げる。UC-000026: 現在リポジトリだけで日常作業を完結する: 横断利用へ切り替える判断: 手元を既定にし横断を任意に保つ: 共有Server未設定で手元作業まで止まる。UC-000031: プロジェクト・リポジトリ・基点フォルダを区別して対象を確認する: 外部作用（Effect）対象を確定する直前: 各識別情報と物理基点フォルダの結合を明示する: 同名や近いパスを同じ対象と誤認する。UC-000031／IA-000006: 確認済み（verified）／未確認（unverified）／曖昧（ambiguous）／利用不能（unavailable）: Project→Repository→Binding→検証済みRoot。UC-000026／IA-000007: 手元で利用可能（local available）／横断情報源を利用不能（cross-source unavailable）でも継続可能: Repository→手元の正本→作業、必要時だけ横断表示 | IT／ST | `RFD-IT-001`、`RFD-ST-004`、`RFD-ST-003`、`RFD-IT-009` |
| [UI-000008](../../../04_UI/Definitions/UI-000008/ui_definition.md) | `ui-000008.qa-000007` | UI Definition（認識・操作・Feedback・失敗表示） | 管理の対象と変更前後、拒否・保存確認・保存後不明を区別して表示する。managerにはadministratorの表示名変更を許さず、管理許可を内容取得の保証として表示しない。通常のログインと管理セッションを区別し、登録解除をRepository本体の削除や進行中処理の終了と混同しない。 | IT／ST／UAT | `RFD-UAT-007`、`RFD-ST-022`、`RFD-IT-032`、`RFD-IT-033` |
| [SPEC-000010](../../../05_SPEC/Definitions/SPEC-000010/spec_definition.md) | `spec-000010.qa-000007` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 横断機能やCommit済み状態がなくてもRepository-local作業を開始できる。境界: 検証済みRoot／隣接Root、Binding一意／曖昧を分け、別Repositoryを選ばない。失敗: 名前やPath類似から別Repositoryを選ばず、曖昧時はEffect 0で停止する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象解決は読取り専用で、Repository・worktree・Git状態を変更しない」と矛盾する結果を返さない。失敗: 名前やPath類似から別Repositoryを選ばず、曖昧時はEffect 0で停止する。副作用: 対象解決は読取り専用で、Repository・worktree・Git状態を変更しない。本SPEC固有の回復経路は設けず、失敗理由と安全な戻り先を返す | IT／ST | `RFD-IT-001`、`RFD-ST-004`、`RFD-IT-002`、`RFD-IT-005`、`RFD-UT-006`、`RFD-IT-009` |
| [SPEC-000031](../../../05_SPEC/Definitions/SPEC-000031/spec_definition.md) | `spec-000031.qa-000007` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 選択差分だけをCommitし、確認したRemote・Branch・Commitを通常Pushする。境界: 空変更、Untracked、Conflict、Upstreamなし、Remote差分ありを区別する。失敗: Commit失敗、Push拒否、認証失敗、通信断、結果不明を成功へ畳まず誤対象へ送らない。観測不能: Push結果を確認できなければ自動再送せず、既知状態と再観測先を返す。副作用: Stage領域、Local Commit、Remote BranchへのEffectを別々に観測する | IT／ST | `RFD-IT-014`、`RFD-ST-015` |
| [SPEC-000012](../../../05_SPEC/Definitions/SPEC-000012/spec_definition.md) | `spec-000012.qa-000007` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 操作別入力、現在の管理権限と期待改訂を確認して保存する。改訂競合、処置前拒否、確定後の観測不能を分け、確定済みの更新を未保存へ戻さず暗黙に再送しない。初期化は検証済み外部主体と未初期化の確認を要求する。 | IT／ST／UAT | `RFD-ST-003`、`RFD-IT-013`、`RFD-ST-016`、`RFD-IT-017`、`RFD-IT-018`、`RFD-UAT-007`、`RFD-IT-021`、`RFD-ST-022`<br>初回設定: `RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |
| [ARCH-000009](../../../06_Architecture/Definitions/ARCH-000009/architecture_definition.md) | `arch-000009.qa-000007` | Architecture Definition（責務・境界・状態・故障） | verified／unverified／ambiguous／unavailableを分け、local／cross-sourceの対象範囲を明示する。GitはAdapterの一実装であり、通常作業全体へCommitを要求しない。所有する責務: Repository Root検証、Repository／Project Identity、Binding、選択差分のStage／Commit／確認済み通常Push。所有しない責務: Force Push、Branch作成、Merge、Rebase、Remote設定管理。読取りと変更Effectを分け、Stage、Commit、Remote反映および結果不明を個別に観測する | IT／ST | `RFD-IT-001`、`RFD-ST-004`、`RFD-IT-002`、`RFD-IT-005`、`RFD-UT-006`、`RFD-IT-009`、`RFD-IT-014`、`RFD-ST-015` |
| [ARCH-000013](../../../06_Architecture/Definitions/ARCH-000013/architecture_definition.md) | `arch-000013.qa-000007` | Architecture Definition（責務・境界・状態・故障） | アクセス管理は利用者・外部紐付け・登録・現在の管理認可と保存を所有する。Serverは通信と本人のGitホスト実効権限の確認を所有し、認可済み対象だけを投影する。Host CLIの初期化・再紐付けと、MCPの管理書込み非公開を確認する。 | UT／IT／ST／UAT | `RFD-ST-003`、`RFD-ST-004`、`RFD-IT-013`、`RFD-ST-016`、`RFD-IT-017`、`RFD-IT-018`、`RFD-IT-019`、`RFD-UAT-007`、`RFD-UT-020`、`RFD-IT-021`、`RFD-ST-022`<br>初回設定: `RFD-IT-024`、`RFD-IT-025`、`RFD-ST-026`、`RFD-UAT-027` |
表のHost鍵交換・限定接続は切替前の検証義務であり、v0.22の公開CLIの操作ではない。現行は `crdd-server` の初期設定・再紐付けモードで本人確認し、アクセス管理が検証済み主体を保存する。現行入口の限定確認は[初回Host設定の導出対応](#host-bootstrap-trace)を参照する。

### Architecture詳細設計入力

| 詳細設計領域 | 受け取る成立条件 |
| --- | --- |
| [access-management](../../../06_Architecture/Details/access-management/01_Architecture.md) | 現在認可と鍵管理 |
| [管理API・保存設計候補](../../../06_Architecture/Details/access-management/02_Management_State_and_API.md) | 登録解除両除去・鍵3分岐の論理条件。物理保存・配送観測は未成立 |
| [mcp-server](../../../06_Architecture/Details/mcp-server/01_Architecture.md) | Transport変換、公開Schema、Session、結果搬送 |
| [各モデルの保存配置](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md) | Repository-local／OS管理Root、用途、保持、清掃、回復 |
| [version-control](../../../06_Architecture/Details/version-control/01_Architecture.md) | Repository境界、Revision、差し替え可能な履歴管理Adapter |
| [workbench-server](../../../06_Architecture/Details/workbench-server/01_Architecture.md) | Repository Worktree操作、単体／共有モードおよび既存Authorityの利用 |


退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Required | Identity、Binding、Grant、Exposureと9 Role分担行×三Roleの純粋判定規則、初回条件・四状態・分岐、およびWorkspace候補要求・保存値 | N/A | FilesystemやSession接続前に区別を反証するため |
| IT | Required | Version Control Adapter、Repository Root、Stage／Commit／通常Push、Session、Workspaceと通常7保存操作と初回設定の保存・読戻し・新Process再観測境界 | Related 2 Blocks | Root解決、変更Effectおよび権限伝播を段階的に確認するため |
| ST | Required | Workbenchから確認済み通常Push、Credentialから複数Repository投影、通常管理と初回Hostの実入口から結果・受領・通常接続まで | System/E2E | 利用者操作から外部EffectまでとFederation全体を確認するため |
| UAT | Required | 初回Host設定の達成・四状態と次行動、および利用可能・利用不能なProject範囲を理解する場面 | User Acceptance | 採用済み初回設定の利用者達成・理解を確認するため（他のWorkbench／MCP体験は条件付き） |

### 条件区分の適用

本表は各検証項目の主分類を一つに揃える。複数区分を横断する刺激・Oracleは各項目本文に保持する。`RFD-ST-016`は発行・記録・提示の段階別部分成立と不明を扱うため準正常を主分類とするが、同じ項目のexact Recovery再入場、対象・失効範囲、秘密非保存等の反証を削除しない。

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
| --- | --- | --- | --- |
| 正常 | Required | RFD-IT-001、RFD-ST-003、RFD-IT-005、RFD-IT-017、RFD-ST-022、RFD-IT-024、RFD-ST-026 | 通常の成立経路を独立して確認する。|
| 境界 | Required | RFD-ST-004、RFD-UT-006、RFD-UAT-007、RFD-IT-008、RFD-IT-009、RFD-ST-010、RFD-IT-011、RFD-IT-013、RFD-IT-014、RFD-IT-018、RFD-IT-019、RFD-UT-020、RFD-IT-021、RFD-UT-023、RFD-UAT-027、RFD-IT-029、RFD-UT-031、RFD-UT-032、RFD-UT-033、RFD-IT-031、RFD-IT-032、RFD-IT-033、RFD-IT-034、RFD-UT-035、RFD-UT-036 | 値、Authority、情報、責務または利用者判断の境界を確認する。RFD-UT-023は旧方式の履歴分類に限り、現行の試験選定や受入根拠には使わない。 |
| 準正常 | Required | RFD-ST-016 | 発行／記録不明と確定後提示結果未確認を分け、同じ元Identityの再観測と別の明示Operationを区別する。通常発行・通常管理の部分成立反証は各項目本文に保持し、交換Recoveryを付与しない。 |
| 異常 | Required | RFD-IT-002、RFD-IT-012、RFD-UT-028 | 不正入力、故障または拒否経路を通常成功へ畳まない。|
| 回復 | Required | RFD-ST-015、RFD-IT-025 | Push結果不明時の再観測と初回途中状態の再入場を確認する。ST016に含まれる各鍵交換内のexact Recoveryと、確定後の別Operation／別Recovery交換の区別も同項目の本文に保持する。|

## 3. 検証項目

RFD-ST-016、RFD-IT-017／018の旧鍵交換・発行・独立失効は、安定IDと過去Evidenceを追跡するために残す。現行の試験選定・合否判定には用いない。

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `RFD-IT-001` | 正常 | IT | Repository／Identity | 開始Path→Version Control Adapter→Repository Manifest | Adjacent 1 Block | 通常Root、入れ子worktree、submodule、検証済みmanifestの各fixture | 各開始PathからRepositoryを解決する | RFD-IT-001として、「各開始PathからRepositoryを解決する」前後の開始Path→Version Control Adapter→Repository Manifestについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 開始Pathから最寄りの有効Rootを検証し、Repository／Project／Bindingを区別 | RFD-IT-001、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「開始Pathから最寄りの有効Rootを検証し、Repository／Project／Bindingを区別」および終了後条件「対象外RootへEffect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 対象外RootへEffect 0 | Automated |
| `RFD-IT-002` | 異常 | IT | Filesystem／Security | Path Observer→Version Control Adapter→Effect Gate | Related 2 Blocks | fake .git、reparse・link、不正中間Root、manifest不一致の各fixture | 各PathからRepository解決とEffectを要求する | RFD-IT-002として、「各PathからRepository解決とEffectを要求する」前後のPath Observer→Version Control Adapter→Effect Gateについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | Rootを推定せず理由と判定不能を返す | RFD-IT-002、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「Rootを推定せず理由と判定不能を返す」および終了後条件「Filesystem／Git Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | Filesystem／Git Effect 0 | Automated |
| `RFD-ST-003` | 正常 | ST | ユーザー認証／現在認可 | Workbenchの外部ログイン → 現在の利用者と対象権限 | System/E2E | 外部紐付け・三ロール・Gitホストの実効権限、紐付けや権限の喪失、単体利用 | ログインし、同じ対象に対する許可・変更後の拒否を確認する | 現在の利用者、対象、セッション、内容の応答 | 単体に共有資格を要求しない。共有では現在の本人・対象・権限に応じ、無関係な変更だけで拒否しない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Hybrid |
| `RFD-ST-004` | 境界 | ST | 認可／非開示 | 現在の本人・登録・実効権限 → Repository投影 | System/E2E | 無効資格、登録なし、読み取り権限なし、管理権限だけ、観測不能 | 対象の解決と内容取得を試みる | 現在認可、対象、情報の返却と保存の差分 | 許可外の対象・情報を公開せず、不明を空の成功へ変換しない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Automated |
| `RFD-IT-005` | 正常 | IT | Adapter／Compatibility | Orchestrator Port→Version Control Adapter | Direct Boundary | Commit済み・未Commitの同値Treeと、同じPortを実装するVersion Control Adapter | 両状態・両Adapterで同じRepository操作を実行する | RFD-IT-005として、「両状態・両Adapterで同じRepository操作を実行する」前後のOrchestrator Port→Version Control Adapterについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | Commit SHAだけに依存せず、Port契約の必要情報で成立 | RFD-IT-005、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「Commit SHAだけに依存せず、Port契約の必要情報で成立」および終了後条件「Git固有機能をCoreへ漏らさない」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | Git固有機能をCoreへ漏らさない | Automated |
| `RFD-UT-006` | 境界 | UT | Identity／Revision Policy | Project・Repository・Binding・Grant・Exposure・改訂版要否の判定規則 | N/A | 単一・複数Repository、重複Identity、範囲外Grant、未Exposure、未Commit通常操作、未固定Release／Evidence操作の各入力 | 対象Project、利用可能Repository集合および操作ごとの改訂版要否を判定する | Identity判定、操作種別、改訂版有無、許可範囲および拒否理由を記録する | Identityを混同せず、通常操作は未Commitで成立し、Release／Evidence境界だけ未固定改訂版を拒否する | 入力Identity、操作種別、改訂版状態、判定結果、拒否理由および終了後Effect 0。絶対Pathは保存しない | Filesystem・Session・Repository Effect 0 | Automated |
| `RFD-UAT-007` | 境界 | UAT | 管理と内容アクセスの理解 | 画面の案内 → 利用者判断 | User Acceptance | 単体／共有、管理可否と内容権限が異なる例、登録解除、観測不能 | 利用者が、次に操作可能な入口と確認方法を判断する | 判断、説明、観測不能時の案内 | ログイン・管理・内容アクセスを区別し、解除を削除、結果不明を無変更と解釈しない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Manual |
| `RFD-IT-008` | 境界 | IT | Snapshot／Consistency | Version Control Port→working tree・revision Observer→単一Snapshot | Direct Boundary | 同じRepositoryの固定状態と、観測途中でworking tree／revisionを変更する競合fixture | Snapshotを一回取得し全利用側へ渡す | Snapshot Identity、working tree状態、revision、observed_at、各Consumer受領Identity、途中変更前後の値、一時出力件数を記録する | 一回の観測結果だけを全Consumerが使い、観測途中の変更を同一Snapshotへ混在させない | RFD-IT-008、Snapshot Identity、working tree・revision・observed_at、Consumer受領集合、競合検出、Oracle判定を保存する。絶対Pathは保存しない | 一時出力0、Repository Effect 0 | Automated |
| `RFD-IT-009` | 境界 | IT | Optional 共有Server／Local Equivalence | Repository-local入口→任意共有Server接続→同一Repository契約 | Related 2 Blocks | 共有Server未設定、停止、利用可能の三状態と、同一Repository・代表作業 | 各状態で同じRepository-local更新と検証を実行する | 入口、共有Server状態、入力・結果Contract、Repository差分、外部依存、Effect件数を記録する | 共有Server未設定・停止でもlocal作業が成立し、利用可能時も操作意味とRepository結果が変わらない | RFD-IT-009、三状態の契約・差分・依存・Effect比較を保存する | 共有Server停止時の共有Server Effect 0、Repository外Effect 0 | Automated |
| `RFD-ST-010` | 境界 | ST | Context Package／Provenance | Repository Projection→Context Package→Consumer | Related 2 Blocks | 単一・複数Repository／Project、部分アクセス、競合、欠測を含む固定Context | 目的限定Packageを生成しConsumerへ渡す | 要素別Source、Revision、Scope、欠測・競合、Package Identity、保持先、Consumer受領内容を記録する | 許可された最小範囲だけを含み、欠測・競合を推測補完せず、Packageを永続正本にしない | RFD-ST-010、要素別provenance、Scope、欠測・競合、Package lifecycle、Oracleを保存する | Consumer終了後Packageを正本として残さず、元正本Effect 0 | Automated |
| `RFD-IT-011` | 境界 | IT | AI Entry／Canonical Resolution | AI入口→共通規範→Canonical Source→行動計画 | Related 2 Blocks | 複数AI入口、同一代表作業、入口固有制約、同一Canonical改訂版 | 各入口から作業計画と適用規則を解決する | 入口Identity、読んだ規範・Canonical Source・Revision、Authority境界、行動差と理由を記録する | 共通判断を入口で再定義せず、差は入口固有制約に根拠を持ち、同じCanonical Sourceへ到達する | RFD-IT-011、入口別規範・Source・Revision・制約・差分理由を保存する | 未承認Effect 0、Canonical Source変更0 | Automated |
| `RFD-IT-012` | 異常 | IT | Repository Observation／Resource Lifecycle | 検証済みRoot→Repository Observation Port→regular file／directory | Direct Boundary | Root内の通常file／directory、Root外Path、symbolic link、junction、読取り不能・観測不能を含む固定fixture | Repository相対Pathのfile／directory観測を要求する | 要求Root／相対Path、entry分類、reason、開始・終了後handle数、一時成果物数を記録する | Root内regular entryだけを観測し、Root外・link／junction／読取り不能・観測不能を区別して拒否し、観測不能を不存在へ畳まない | RFD-IT-012、固定fixture Identity、entry分類、拒否理由、handle／一時成果物件数、Oracle判定および終了後条件を保存する。Secretと絶対Pathは保存しない | 開いたhandle 0、一時成果物0、Repository Effect 0 | Automated |
| `RFD-IT-013` | 境界 | IT | 現在認可とDomain入力 | 現在の本人・登録・Gitホスト権限 → 認可済み集合 | Related 2 Blocks | 別主体・対象、失効、登録解除、権限不足、観測不能、許可集合の欠測 | 内容と投影を要求し、待機中や次要求で条件を変える | 現在認可、許可済み集合、本文の読取り、結果公開 | 許可された対象だけを渡す。現在性の喪失後は内容を公開せず、観測不能を不存在へ畳まない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Automated |
| `RFD-IT-014` | 境界 | IT | Version Control／External Effect | Workbench Application Port→Version Control Port→Git Adapter→Remote | Related 2 Blocks | 検証済みRepository、選択差分、空変更、Untracked、Conflict、Upstreamなし、Remote差分あり、Push拒否のfixture | Stage／Unstage、Commit、確認済み通常Pushを順に要求する | 選択集合、各Effect発行・確認、Commit Identity、Remote・Branch、Push受理／拒否／不明、Process終了を記録する | 選択差分だけをCommitし、確認済み対象だけへ通常Pushする。失敗・不明を成功へ畳まず自動再送しない | 入力Identity、Effect段階、正規化結果、終了後状態、process／handle件数。秘密値と絶対Pathは保存しない | Force Push 0、結果不明時の再送0、process／handle 0 | Automated |
| `RFD-ST-015` | 回復 | ST | Workbench／Push Lifecycle | Workbench操作→Application→Version Control Adapter→Remote→結果表示 | System/E2E | Tree／Diff表示、選択差分、Commit内容、確認済みRemote・Branch・Commitと、成功／拒否／通信断／結果不明の各経路 | 利用者が差分を選びCommitし、送信対象を確認して通常Pushする | UI状態、利用者確認、各Effect、Remote結果、終了後Tree、再観測先を記録する | CommitとRemote反映を区別し、拒否・失敗・不明を表示する。結果不明時は同じ対象を再観測して人間判断へ戻す | 固定したScenario、操作、表示、Effect、Oracle、終了後状態。Credentialや生出力は保存しない | 暗黙再送0、Force Push 0、誤対象Effect 0、残存process 0 | Hybrid |
| `RFD-ST-016` | 準正常 | ST | 鍵交換／段階別結果 | 通常Workbench／Host対話CLI→Access Management | System/E2E | 指定／全員交換×通常Workbench／Hostの4組、既存ユーザー・administrator、各段階失敗／Process喪失。不明発行／記録と確定後提示未確認を別scenarioにし、現在管理者認証未接続・喪失、一般認可失敗、非administrator、遅延旧応答、管理Credential認証なしのログイン済みHost操作者による指定／全員交換を与える | 事前表示・条件付き確認・交換と元exact Recoveryへの再入場。元発行／記録不明では再観測だけを行う。確定発行・記録後の提示未確認では現在administratorが既存交換を別操作として明示選択。管理者として接続できない時だけ既存Host交換を選ぶ。Hostは鍵行全byteの実TTY write callback成功と、その時点までのerror／取消なしを観測。Workbenchは当該administrator要求に束縛した応答全byteの実HTTP finishと、その時点までのerror／取消なしを観測する。| 非秘密元発行Identity・Credential ID、元操作／別操作・別Recovery、各交換内の失効前exact結合、失効／発行／記録／提示、表示・確認回数、遅延応答。耐久読戻しと新Processの同じexact Recovery・現在Authorityを別に観測。各Surface観測後の非秘密exact Binding fresh照合とconfirmed別出版。| 4組の対象・失効範囲・既存発行先・保持情報を表示し3組だけ明示確認。指定は先の鍵を含む対象全旧有効資格→同じ既存userIdへ1資格、全員は先の鍵を含む全旧有効資格→指定既存administratorへ1資格・他者は通常再発行／再配布。元発行／記録不明は元Identity再観測・新交換0、交換由来だけ元exact Recovery。確定後提示未確認からの別交換は別Operation／Recoveryで旧事実保持、各交換内部だけsame exact。Secret保存・再表示・自動再発行0。通常Workbenchの非administrator鍵呼出し0。Hostはログイン済みローカル操作者を信頼し、追加Credential認証・OS昇格を要求しない。Host案内は現在administrator認証未接続・喪失時の既存2操作で、一般認可拒否を迂回しない。提示前unconfirmed確定、一回出力、サービス側観測後confirmedを別出版。本人受領は観測外・追加確認なし。遅延旧通知で交換後資格をconfirmedにしない。出力成立はClient受領／DOM描画／人間閲覧ではなく、将来の通信成功も保証しない。| 非秘密元／別Identityとexact Recovery、各Effect・段階別既知／不明、表示・確認・遅延応答、保持情報差分、Oracle。Secret・生応答本文を記録しない | User ID・表示名・Role・詳細権限・登録・Product Data保持。処置前不明はEffect前停止、処置後は既知事実・同じ交換Recovery保持。失効確定／発行不明は未完了。旧資格再有効化・rollback・Bootstrap・破損修復0。失効鍵の遅延利用案内0。別交換成功≠旧Secret受領・元処理rollback・開始済み取消完了。重複発行0 | Hybrid |
| `RFD-IT-017` | 正常 | IT | 通常鍵発行 | 同一Process Workbench→Access Management | Direct Boundary | 現在administrator、既存／不明userId、発行・非秘密結果記録不明、発行／記録確定後の提示結果未確認（本人受領は観測外）、manager／developer、Roleから鍵権限付与の反例 | 通常発行を要求し、各失敗段階の結果を再観測する。発行・記録確定後の提示結果不明は現在administratorの明示選択へ渡し、ここから交換を自動開始しない。資格はpresentation:not_attemptedで保存し、同資格を別改訂のunconfirmedへ出版・読戻し・短命清掃／Lock終了後に限りSurfaceへ渡す。 | 認可、対象userId、Credential IDと別の非秘密元発行Identity、発行・記録・提示、表示・新発行・旧失効・交換Recoveryの回数、対象外情報の前後差分。提示前unconfirmedの出版・読戻し・清掃／Lock終了とSurface出力順、出力後confirmedの別出版、非秘密exact Bindingと遅延通知を観測。not_attemptedとunconfirmedの別改訂・保存順、出力開始の前後。 | 既存ユーザーへ1資格、一度表示。元通常発行で旧失効0・交換Recovery 0。不明対象はEffect前停止。発行／記録不明は元発行Identityと既知事実で再観測し、新交換0・unresolvedKeyExchangesへの通常発行格納0。発行・記録確定後は「発行済み・受け渡し未確認」を保持し、Secret再表示・保存・自動再発行0。非administrator・Role設定からの鍵権限付与は拒否・鍵操作呼出し0。操作administratorへ一度だけ提示・追加受領操作0。サービス側出力境界への全byte引渡し≠Client受領／DOM描画／本人閲覧。unconfirmed以後の再表示0、遅延確認はfresh相関不一致なら更新0。unconfirmed確定前のSurface出力0。出力観測後は非秘密exact Bindingでfresh照合してconfirmedを別改訂へ出版し、失効・交換・別改訂・別要求ならconfirmed更新0。 | 非秘密元発行Identity・Credential IDの別相関、各段階の既知／不明、対象版・Oracle・差分。Secretは記録しない | 他資格・ユーザーID・表示名・Role・詳細権限・登録・Product Data不変。確定発行を後続提示故障でunknownに戻さず、未確認を未受領確定にしない。後続の別明示交換を元通常発行の旧失効0条件と混同しない | Automated |
| `RFD-IT-018` | 境界 | IT | 独立鍵失効 | 同一Process Workbench→Access Management | Direct Boundary | 現在administrator、exact資格IdentityとuserId結合／不明・不一致、他資格、manager／developer、Role設定から鍵権限付与を試みる反例。unconfirmed資格の提示通知遅延中に独立失効。 | 独立失効を要求する。失効後、同じ資格で次の要求を送る。遅延した非秘密提示通知を渡す。 | 対象結合、失効対象、他資格状態、発行・Secret・交換Recovery件数。保持対象情報の処置前後差分を比較する。次要求の拒否とEffect件数。提示確認更新件数と失効保持を別観測。遅延callbackのcaptureが非秘密資格ID・元発行／提示operation・期待改訂・検証済みRootだけで、Secret captureがないことをSource照合する。 | exact資格だけ失効する。不明・不一致はEffect前停止。別資格へ対象を拡張しない。非administratorとRole設定からの鍵権限付与は拒否し鍵操作呼出し・発行・失効0。失効済み資格の次要求は拒否・Effect 0（開始済み処理の取消は保証しない）。遅延通知で失効資格のpresentationをconfirmedへ変えず更新0・有効化0。非秘密Bindingによる同Lock fresh照合は維持し、失効資格や別対象のconfirmed出版0。 | 非秘密対象・結合・失効確認・拒否理由 | 他資格失効0、発行0、Secret 0、交換Recovery 0、userId・username・Role・Role詳細権限・Repository登録・Product Data・他資格不変 | Automated |
| `RFD-IT-019` | 境界 | IT | 認可済みContext集約 | Access Management許可集合→Domain→Workbench／MCP | Related 2 Blocks | 認可済み単一／複数集合、partial、conflict、欠測、集合欠落 | 集合を渡してContext・Portfolioを集約する | 渡した集合、Reader呼出し、Source・Coverage・競合・欠測・結果 | 認可済み集合だけを集約しpartial/conflict/source coverageを保持する。集合欠落は停止。認可・Credential・交換RecoveryをDomainへ移さない | 非秘密集合・出所・観測・拒否。正式Evidenceは新実行で生成 | 未許可read 0、全Registry・旧Grant fallback 0、正本更新0 | Automated |
| `RFD-UT-020` | 境界 | UT | 固定管理権限判定 | 現在Role→現行操作と対象ロールの純粋判定 | N/A | 三ロールと現行管理操作の組合せ、登録予定Role、既存Role前後、表示名だけ、未知Role／対象 | 許可・拒否・判定不能を判定する | 入力・分岐・判定理由。I/O呼出しのない純粋関数を確認する | managerはadministratorの表示名・ロールを変更できない。管理許可とリポジトリ内容の認可を混同しない。不明は許可にしない | 非秘密入力・期待値・実判定・Oracle。資格値なし | Filesystem・鍵・Repository Effect 0（純粋実装を確認） | Automated |
| `RFD-IT-021` | 境界 | IT | 通常管理の保存境界 | 通常管理 → アクセス管理 → 保存 | Direct Boundary | 操作別入力と対象、現在ロール、期待改訂、保存・解放・応答の故障 | 管理操作を実行して保存と結果を比較する | 処置前拒否、確定改訂、正本と未確定材料、公開結果 | 競合・非認可は保存せず、確定済み処置と公開・解放不明を分け、暗黙に再送しない。解除で本体を削除しない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Automated |
| `RFD-ST-022` | 正常 | ST | 通常管理の公開縦断 | Workbenchの管理セッション → 保存 → 結果表示と再観測 | System/E2E | 三ロール、正規操作・競合・権限外、保存後の応答喪失 | 公開入口で操作し、結果表示と次の観測を確認する | 管理画面の可否、正本の差分、現在結果、応答喪失後の挙動 | 許可済みの操作だけを保存し、改訂競合を分ける。保存後不明から未保存・再送を推定しない。 | 対象改訂、入力区分、判断・Effectの観測。秘密値は記録しない。 | 対象外・保存の副作用と未確認結果を別に記録する。 | Hybrid |

| `RFD-UT-023` | 境界 | UT | 初回設定の純粋判定（旧方式・現行選定外） | 初回条件・状態・分岐（I/Oなしのため外部境界非該当） | N/A | 双方確認済み未初期化＋明示開始、単一File欠落、既存、確認済み途中、読取不能・破損・Lock競合・未解決回復 | 各入力の開始可否と次の処置を判定する | 状態・許可／拒否／判定不能・分岐理由、I/O呼出しなし | 双方未初期化確認と明示開始だけ新規作成許可。既存は拒否、途中は元試行再観測、観測不能は停止。欠落や不明を許可へ畳まない。通常9 Role分担行の判定を流用しない | 非秘密の入力・期待値・分岐・Oracle | UUID／鍵／Filesystem Effect 0を純粋実装で確認。外部状態不存在の証明にはしない | Automated |
| `RFD-IT-024` | 正常 | IT | 初回設定の保存境界 | 確認済み外部主体 → AM → 管理状態 | Direct Boundary | 新規、既存、未確定保存ファイル、実体不一致、観測不能、取消 | 初回保存を試行し、結果と保存先を比較する | 管理者数、本人紐付け、出版、排他終了、既存ファイル | 成功時は同じ外部主体を管理者一人に紐付ける。現行の管理状態か未確定材料が既にある場合、保存先の実体不一致・観測不能、保存前取消では出版しない。旧方式固有の保存先は探索しない。接続鍵を発行しない | 非秘密の入力区分と保存・終了結果 | 既存ファイルの変更0を観測し、観測不能を不存在と見なさない | Automated |
| `RFD-IT-025` | 回復 | IT | 初回不成立・既存管理者の回復 | Hostの再入場 → AMの既存状態確認・再紐付け | Adjacent 1 Block | 未確定材料、観測不能、競合、外部主体の変更 | 再入場・明示的な再紐付けを行う | 現在の利用者ID、紐付け、改訂、出版、旧紐付けの拒否 | 途中・観測不能を未初期化へ丸めない。再紐付けは管理者を追加せず旧認可を無効にする | 非秘密の元対象、失敗分類と確定結果 | 旧保存物・同じ利用者IDを保持する。取消と保存確定は別に記録する | Hybrid |
| `RFD-ST-026` | 正常 | ST | 初回Host設定の公開縦断 | 実Host CLI → 外部ログイン → 保存 → 共有Workbenchの管理セッション | System/E2E | 新規、初回失敗、既存管理者の再紐付け | 実Hostから開始して本人確認し、保存・次回ログイン・管理操作を観測する | 本人との相関、初回・再紐付けの結果、旧紐付けでの拒否、Listenerと保存ロック終了 | 許可したHost入口でのみ初期化し、本人確認前に管理者を作らない。失敗で別の利用者を作らない。実縦断を合成認証だけで合格にしない | 非秘密の実行結果、終了後観測と対象版 | 鍵・トークンを記録しない。所有Listener・一時物・ロックの終了を観測する | Hybrid |
| `RFD-UAT-027` | 境界 | UAT | 初回設定と再紐付けの利用者理解 | 運用者 → Host手順とWorkbench | User Acceptance | 初回設定、ログイン失敗、管理者の外部アカウント変更 | 案内を使い、現在必要な操作を選び、結果と次の行動を説明する | 操作選択、初回と復旧の区別、対象管理者と未確定の理解 | 初回と既存管理者の再紐付けを混同しない。配布鍵の取得や交換を必要と誤認しない | 同意範囲の利用者観測と未確認事項 | 参加者の許可範囲を守り、不明を成功にしない | Manual |
| `RFD-IT-029` | 境界 | IT | Git Lifecycle／Concurrency／Fault | Orchestrator明示要求→Version Control→実GitのWorktree／Branch／Ref | Direct Boundary | 同RepositoryのDirectと二Isolated、clean／dirty、固定対象Commit、参照中Commit、競合、別Processの共有Ref更新、作成／登録／取込／除去の各途中失敗 | 許可された作成・読取り・通常コミットの明示マージ・除去を実行する。競合または応答喪失後は同じ対象・コミットのGit途中状態と履歴を確認する | 要求／受理／実Git結果、HEAD／Ref／Worktree登録／実体、元dirty・他Task成果、Lock解放、Task相関・記録と未解決参照を前後比較 | Direct選択だけではWorktree生成0。明示取込前に対象コミット・正本・認可を再確認。競合はGitに残し、応答喪失後も件名と二親で確定結果を照合して二重取込0。継続利用で参照中のCommit・明示破棄範囲外の未保全成果の破棄0。不明は停止し別対象を処置しない | 固定Source／Git版・環境・合成Repository、段階と対象の相関、前後観測・失敗と再入場・Oracle判定。秘密値・製品本文・許可外Pathは保存しない | 短期Git処理・試験Process／Lockを終了。明示破棄した試験物の不存在と、保持対象・共有Git・他Workspaceの非破壊を確認。不明は同対象残件として保持 | Automated |

| `RFD-UT-031` | 境界 | UT | 外部本人確認 | ログインモジュール→合成発行者 | N/A | 発行者、署名、ブラウザー相関、再送、期限 | 開始した取引の応答を検証する | 本人確認結果、相関、一回消費 | 正しい署名と同じブラウザーだけを一度許可し、不一致・再送・期限切れを拒否 | 固定改訂版と非秘密の入力分類・結果 | 不正応答による本人紐付け・セッション発行0 | Automated |
| `RFD-UT-032` | 境界 | UT | 外部Gitホスト認可 | Gitホスト連携→合成本人／App権限 | N/A | 現在セッション、登録参照、不完全な応答、失効 | 連携とリポジトリ別の許可判定を要求する | 本人権限、App権限、対象、連携継続 | 両権限と対象一致を要求し、別対象・未対応ホスト・観測不能を許可しない | 固定改訂版と権限分類・結果。資格値は記録しない | 不許可時のGit送信0。実サービスとの通信なし | Automated |
| `RFD-UT-033` | 境界 | UT | 起動設定 | 共有OAuthとGitホストの環境入力→構成 | N/A | 合成クライアント、署名材料、ホスト一覧、部分設定、重複 | 起動環境を構成に変換する | 構成有無、拒否分類、秘密環境の残存 | 部分設定・重複・不正値は拒否し、子に秘密設定を残さない | 固定改訂版、設定の有無と拒否結果。秘密値は記録しない | 不正設定で待受開始0 | Automated |
| `RFD-UT-035` | 境界 | UT | Git操作の文字列受付 | ブランチ名と作業ツリー相対パスの検査 | N/A | 正規名、空・不正な階層、区切り、絶対パス、Root可否 | 固定入力を各値検査へ渡す | 受理、正規化した値、拒否理由 | 正規名だけを受け付け、相対パスを正規化し、空はRoot許可時だけ受け付ける | 値と固定の失敗理由の比較 | Git・ファイル操作なし | Automated |
| `RFD-UT-036` | 境界 | UT | RESTの書き込み結果 | 実行・Workspaceの結果からHTTP応答を分類する純粋処理 | N/A | 登録済み拒否理由、未知理由、副作用や回復が未確定の結果 | 固定の分類関数に結果を渡す | 状態コード、固定エラーコード、詳細の公開可否 | 既知の理由は明示した応答になる。未知の理由は詳細なしで503、未確定の副作用や回復義務は入力拒否・衝突より優先する | 固定改訂版と非秘密の分類結果 | HTTP送信・保存・Git操作なし | Automated |
| `RFD-IT-031` | 境界 | IT | 管理者の対話と回復 | Host CLI→ローカル一時待受→合成本人確認 | Direct Boundary | 初回／復旧、旧コマンド、非対話、別ブラウザー、取消 | 起動引数を検査し、一時受付と確認を進める | 終了値、本人確認、取消後の受付終了 | 許可した対話だけを進め、相関しない確認・旧コマンドを拒否する | 固定改訂版、相関の有無、終了値、受付閉鎖 | 未確認時の対象変更0。取消後の一時受付なし | Automated |
| `RFD-IT-032` | 境界 | IT | 招待の一回消費 | 管理者の事前登録→本人の引受→試験用保存先 | Direct Boundary | 招待、別本人、再送、保存障害、再紐付け | 招待を引き受け、過去要求を再送する | 一回消費、紐付け、改訂、既知保存結果 | 同じ招待を二度使えず、既知保存を保持し、紐付け変更後の旧接続は許可しない | 固定改訂版、保存段階と非秘密の結果 | 不許可時の紐付け更新0。秘密を保存・出力しない | Automated |
| `RFD-IT-033` | 境界 | IT | ブラウザーセッションと管理認可 | 共有HTTP→ブラウザーセッション→現在認可 | Direct Boundary | 通常と短命管理、未ログイン、旧鍵、紐付け変更 | 画面、通常操作、管理操作、ログアウトを要求する | 接続方式と本人確認、操作別の現在認可、セッション終了 | 旧鍵を共用せず、未ログイン時は旧鍵フォームを出さず、管理権限と通常権限を分離し旧セッションを拒否 | 固定改訂版、表示と認可結果。Cookie値は記録しない | 権限のない管理操作・旧入口による保存0 | Automated |
| `RFD-IT-034` | 境界 | IT | MCP OAuthと対象資源 | 組込み認可サーバー→ローカルHTTP→合成MCPクライアント | Direct Boundary | 正規と重複コード、期限切れ、対象違い、別インスタンス | コード交換、トークン照会、失効後の再照会を行う | 対象、照会結果、失効、再利用拒否 | 正規コードと対象に限って成立し、失効・重複・期限差・別資源や別インスタンスを拒否 | 固定改訂版、対象と拒否分類。コード・トークン値は記録しない | 不正トークンによるTool実行0。試験待受終了 | Automated |

### 通常管理の完全な導出対応

状態Schemaの純粋検査は`RFD-UT-028`としてNew導出する。Canonical／MeaningはARCH-000013／`arch-000013.qa-000007`、Source ModelはAccess Management詳細§4.5と「純粋Schema検査への具体化」、Model Itemは完全Snapshot・容量・現在／歴史参照・初回／交換段階相関。管理判定UT-020、観測分類UT-023、保存IT-021／024とは入力・Oracle・観測境界が異なるため分ける。

| Local Item | Condition Class | Test Level | 対象 | 観測境界 | 外部境界段階 | fixture | 刺激 | 観測 | Oracle | 記録 | 終了後条件 | 方法 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `RFD-UT-028` | 異常 | UT | 管理状態の純粋Schema | UTF-8 bytes→完全Snapshot検査（I/Oなし） | N/A | v2完全baseline・初回4変種・presentation三値・初期／確認資格ID相関・交換3段階・参照矛盾・raw byte境界・旧v1／旧receipt等余分field | Package公開parseへUTF-8 bytesを入力 | parsed／invalid・固定理由・状態形状 | 閉集合・ID一意・現在参照・段階相関成立だけparsed。完了初回の履歴ID整理は許可。16 MiB超過をparse前拒否、壊れたUTF-8を拒否。入力を補完・修復しない v1・旧delivery／receipt／normalConnectionを補完受理しない。初期資格の歴史的元発行と確認対象の同User結合を分け、未知presentation・未生成ID・現在参照欠測を拒否。| 非秘密Scenarioと結果のみ | File／鍵／認可Effect 0。parse成功≠保存・配送成立 | Automated |

RFD-UT-028はSource／Test Symbolと試験台帳へ接続する候補で、正式結果はNot Run。全13定義は191項目（QA-000007は28項目）となる。旧190項目の表示は追加前の履歴である。既存IT／ST／UATは未実行を維持する。

| Local Item | Canonical ID／Meaning ID（既存導出キー） | Source Model | Model Item |
| ---| ---| ---| ---|
| RFD-UT-020 | ARCH-000013／arch-000013.qa-000007 | Architecture Definition／Access Management詳細 | 9 Role分担行の管理判定、通常管理と内容認可の分離 |
| RFD-IT-021 | REQ-000057／req-000057.qa-000007、SPEC-000012／spec-000012.qa-000007、ARCH-000013／arch-000013.qa-000007 | Requirement Definition／Behavior Detail／Access Management詳細 | BHV-000012、操作別入力、変更前認可、保存・読戻し、失敗段階 |
| RFD-ST-022 | UI-000008／ui-000008.qa-000007、SPEC-000012／spec-000012.qa-000007、ARCH-000013／arch-000013.qa-000007 | UI Detail／Behavior Detail／Workbench詳細 | SCR-000008、PRT-000008、PRT-000008.spec-000012、BHV-000012、通常管理の公開縦断 |
| RFD-UAT-007（旧方式の更新履歴） | 旧UX-000013／ux-000013.qa-000007、旧UX-000035／ux-000035.qa-000007 | UX Definition／UI Detail | 固定分担と操作対象の理解、更新受理と内容利用の区別。理解観測だけで保存成立を証明しない |

UTの外部境界はN/A（I/O前の純粋判定）、ITはDirect Boundary、STはSystem/E2E、UATはUser Acceptance。上流のIA・REQ・UX・UI・SPEC固有条件は情報源表から同じ項目へ統合し、別の重複Local Itemを作らない。

<a id="host-bootstrap-trace"></a>

### 初回Host設定の完全な導出対応

Google方式では、Hostの明示確認、管理者と本人紐付けの同時保存、鍵発行0を確認する。局所確認では `access-management:integration:host-entry` がAMの初回保存・本人照合・既存状態および途中材料の保全を検証する。`crdd-server:integration:host-admin` はServerが所有するHost CLIの引数の排他条件、非対話時の保存なし、旧鍵コマンドの拒否、合成応答による一時待受の終了を検証する。鍵方式のCLIを通す証拠は現行の公開境界の根拠にしない。実対話端末から保存と共有ログインまでを通す確認と、実Google接続は未評価。局所結果を `RFD-ST-026` または `RFD-UAT-027` 全体の合格にしない。

管理状態は初回設定の途中段階を持たない。`access-management:integration:state-file-store` は、現行状態に未知の項目がある場合に上書きせず、付随する保存材料も保持することを検証する（台帳から外れた旧 `access-management:integration:initialization-storage` の付替え先）。`access-management:integration:host-entry` は別プロセスの同時初期化で一件だけ保存され、読戻し不一致と保存後の排他解放不明では初回設定の完了を返さないことを検証する。この確認は合成環境のAM保存境界に限る。

#### 外部ログインと共有認可の限定確認

外部提供元は代役とし、実アカウント・実運用の保存先は使用しない。以下は試験が観測する境界の定義であり、全体合格を示さない。

対象項目は検証項目表の RFD-UT-031、RFD-UT-032、RFD-UT-033、RFD-IT-031、RFD-IT-032、RFD-IT-033、RFD-IT-034 を参照する。

`RFD-IT-033`：Cookieを持たない試験要求で、外部ログインとGit連携の戻り先がHEADを405と `Allow: GET` で拒否し、本文と新規Cookieを返さないことを確認する。無効な既存Cookieの消去とは区別する。未設定のログイン提供元と不正なクエリの組合せは400、未登録のGit連携先はクエリを評価する前に404とする。全体上限では、本人の既存枠を使えない要求をログイン開始・戻りで503にする。有効な本人セッションからの再ログインは同じ本人の枠を置き換え、他の利用者の既存セッションは維持する。

`RFD-IT-013` の共有RESTでは、同じ本人の本文受信枠を二つ確保し、本文を送らないままTask作成・試行の開始と取消・Objectiveの一時停止と終了と再開を呼び出す。Gitホストの権限を問い合わせず保存を変えないこと、`503 request_body_capacity_unavailable` で接続を閉じて `Retry-After` を付けないことを確認する。枠の解放後、認可不足または認可を確認できない場合は従来どおり `execution_definition_unavailable` になることも対照する。MCP HTTPの受信時の503はTool呼出し前の通信エラーとする。

`crdd-server:integration:mcp-oauth` では現行のMCP入口で、有効なOAuth資格がないと操作一覧を返さず、提示された値も応答へ出さないことを確認する。旧初回資格と廃止済みの接続確認メソッドに固有の試験は現行の検証根拠から外し、初回保存・回復の検証義務は維持する。

以下の旧接続鍵に関する導出は変更経緯であり、現行の外部ログイン・OAuthの受入条件には用いない。

今回の目標は[AMの限定接続契約](../../../06_Architecture/Details/access-management/02_Management_State_and_API.md#25-初回限定接続の具体契約)とv2 Schema切替案から導出する。通常の本人受領は観測外、初回だけ同鍵の完全な限定要求と確認保存で接続成立を検証する。以下は既存項目内の反証区分で、新しいLocal Itemではない。旧v1 Parserや旧受領方式の局所成功を新版へ流用しない。

| 反証区分 | 既存項目 | 期待結果・観測 |
| --- | --- | --- |
| 提示前／提示後の故障 | RFD-IT-017、RFD-ST-016 | unconfirmedの出版・読戻し・材料清掃・Lock終了が出力に先行。一回出力後の記録故障も再表示0。サービス出力と本人受領を区別 |
| 遅延提示通知・独立失効 | RFD-IT-018、RFD-ST-016 | 非秘密exact Bindingをfresh照合し、失効・交換・別改訂・別要求なら確認更新0。旧鍵・別鍵の復活0 |
| 完全要求／不正要求 | RFD-IT-024、RFD-ST-026 | MCPは正規server/discoverだけ、Local Workbenchは閉じた専用connect POSTだけ確認処理へ。不正Header・JSON・Envelope・ID・method、tools/list／call、未知・重複・不足Form field・Action Token不正は確認出版0。KDF一致・HTTP到達だけで成功にしない |
| 保存・取消・競合・応答喪失 | RFD-IT-025、RFD-ST-026 | 保存前取消は更新0、保存開始後は終了を待つ。確認出版・読戻し・短命清掃・Lock終了が応答に先行。応答喪失後もcompletedを保持し、次要求で再観測。同Bindingは一出版、古い候補は更新0 |
| Host交換後の初回確認 | RFD-IT-025、RFD-UT-028 | 元attempt／user／initialCredentialId保持、新confirmationCredentialIdへの同改訂Binding。新提示confirmed後だけ接続可能。旧token拒否、旧提示不明の上書き0 |
| v2形状・初回完了条件 | RFD-UT-028、RFD-IT-024 | presentationと初期／確認資格の相関を完全検査。v1・旧field・余分fieldを補完しない。parse成功だけで保存・提示・接続を証明しない |
| 利用者達成・理解 | RFD-UAT-027、RFD-UAT-007 | 追加受領ボタン不要、通常の引渡しは製品外。初回Host提示・限定接続確認・次要求の通常利用を区別し、途中を完了と誤認しない |

Local Workbenchの接続POST内のfresh通常認証は資格の現存確認だけで、本人・内容・管理・鍵操作を公開しない。RFD-IT-025／ST-026は確認後取消・応答喪失後のcompleted保持と、次HTTP要求での現在認可を別に観測する。RFD-UAT-027は一回の利用者接続操作の後に通常画面読取りへ進むことを確認し、追加ACKやJSON-RPC操作をLocal利用者へ要求しない。内部関数の局所成功はこれらの公開縦断・利用者達成の代替ではない。

TTY／HTTP／Browserの提示観測、保存・資源終了、ユーザー理解を別Oracleで検証する。正式表示名「発行済み・受け渡し未確認」は製品側の提示結果未確認を示し、対象本人が未受領だったという確定には使わない。Evidenceは非秘密の分類・Identity相関・順序・結果だけとし、Bearer・生Secret・Verifier・salt・Root Path・対象外User情報を残さない。v1実在棚卸しとフロントAI移行は未実施、新Source・本番入口・正式191項目はNot Run。この設計差分の独立レビューは待機中であり、実装Readyを表示しない。

| Local Item | Canonical ID／Meaning ID | Source Model | Model Item・統合理由 |
| ---| ---| ---| ---|
| RFD-UT-023 | ARCH-000013／arch-000013.qa-000007 | Architecture Definition／Access Management詳細 | access-management.host-initialization、初回条件・四状態・純粋分岐。New: 通常管理9 Role分担行とは別判定 |
| RFD-IT-024 | REQ-000057／req-000057.qa-000007、IA-000009／ia-000009.qa-000007、SPEC-000012／spec-000012.qa-000007、ARCH-000013／arch-000013.qa-000007 | Requirement／IA Definition／Behavior Detail／Access Management詳細 | BHV-000012、初回元試行の確定読戻し・UUID・同user資格・結果。New: 既存ユーザーへの通常発行・通常管理保存とは別前提 |
| RFD-IT-025 | REQ-000057／req-000057.qa-000007、IA-000009／ia-000009.qa-000007、SPEC-000012／spec-000012.qa-000007、ARCH-000013／arch-000013.qa-000007 | Requirement／IA Definition／Behavior Detail／Access Management詳細 | BHV-000012、初回3時点Process喪失・新Process再観測・別交換引渡し。New: 初回試行は交換Recoveryではない |
| RFD-ST-026 | UI-000008／ui-000008.qa-000007、SPEC-000012／spec-000012.qa-000007、ARCH-000013／arch-000013.qa-000007 | UI Detail／Behavior Detail／Host・Workbench詳細 | SCR-000008、PRT-000008、PRT-000008.spec-000012、BHV-000012、初回公開縦断。New: 通常管理の実Workbench入口と異なる |
| RFD-UAT-027 | REQ-000057／req-000057.qa-000007、旧UX-000035／ux-000035.qa-000007、IA-000009／ia-000009.qa-000007、UI-000008／ui-000008.qa-000007 | Requirement／UX／IA／UI Definition・UI Detail | SCR-000008、PRT-000008、初回の達成・理解。New: 通常管理の理解とは別Scenario |

6工程の情報源表と7品質分析から初回5項目とv2 SchemaのUT028へ統合する。完全なCanonical／Meaningの母集団は情報源表のREQ-000057、旧UX-000035、IA-000009、UI-000008、SPEC-000012、ARCH-000013と各既存qa-000007導出キーであり、上表は主たる観測Ownerを示す。工程固有の情報・体験・表示条件も情報源表から非UTの4項目へ接続する。複数Sourceの同じ意味を重複項目化しない。MCPの初回設定・状態照会非公開は[QA-000009／EST-ST-015](../QA-000009/quality_definition.md)へSame統合し、鍵の正のEffectと公開面の負の確認を分離する。初回5項目・UT028と更新EST-ST-015はNot Run。RFD-UT-023のSource／Test候補接続を除き、具体保存・サービス側提示／初回限定接続観測・Source／Test・実環境・Evidence接続はOPEN。正式評価はNot Runで、定義接続は実行・保証成立を意味しない。

## 二Surface再編の現在認可・鍵境界

以下は既存二Surface契約である。新Workspace対象の認可・実Git操作については冒頭の追加条件と次の新規項目を適用し、既存Roleや閲覧範囲から新操作の許可を補完しない。

### Workspaceの実Git Lifecycle

導出元: Canonical ID `ARCH-000009`、Meaning／Obligation Key `version-control.git-workspace-lifecycle`、Source Model [Workspace詳細§5・§7](../../../06_Architecture/Details/coordinator/05_Workspace.md#5-状態競合終了条件)、Model Item「Git作成・Merge・終了」。Tree／Diffの読取りとは別の書込み境界である。作成・明示削除はVersion Controlの[作業ツリー管理](../../../40_Develop/version-control/src/checkout.ts)、対象解決・観測は[作業ツリーの対象解決](../../../40_Develop/version-control/src/worktree.ts)、マージは[通常マージ](../../../40_Develop/version-control/src/merge.ts)、実Gitの部分検証は[作業ツリーの結合試験](../../../40_Develop/version-control/tests/integration/worktree-management.integration.test.ts)に接続する。上位入口を含む正式項目全体の評価はNot Runのままとする。UUIDと専用ブランチ／配置は作業領域の正本に従う。

`RFD-IT-029`では、利用者が指定したIsolationを明示的に破棄し、専用作業ツリー・Git登録・専用ブランチを確認する。未コミット・未追跡・無視対象の変更も破棄範囲に含む。実行中、Gitのロック、対象不一致・観測不能では処置を発行しない。作業ツリーだけを削除したところでブランチ削除が失敗した場合は、同じ破棄で確認できた残りだけを処置する。既に取り込んだコミット、別作業領域、他の用途のファイルは保全する。採否記録・期限付き保留、利用者が送る期待HEADは条件としない。Commit Objectの即時消去は求めない。下位の実Git試験だけで公開操作を含む項目全体をPassとしない。

`RFD-IT-029`のサブモジュール観測では、実Gitの合成リポジトリで次を確認する。子の規則はDirectとIsolationで同じであり、Task開始の直前に子を展開・変更しない。

- 分類: gitlinkどおり・版違い・未展開。`.git` があってもHEADのない子は、DirectでもIsolationでも未展開とする。別の管理領域を指す `.git`、Isolationのディレクトリ形式の `.git`、`.git` のない非空ディレクトリは拒否する。
- 開始の判定: 版違いの子は戻さずに開始する。未展開の子は `workspace_submodule_unexpanded`、手元に固定子コミットがない子は `workspace_submodule_fetch_required` で止める。
- 手動の展開: 指定した子1件だけを手元のコピーから記録された版へそろえる（Isolationの初回展開、版違いのそろえ、Directの未展開の初期化）。`changed` は、子に未コミットの変更・未追跡のファイルがあると確かめた場合だけ返し、子を触らない（版違いの子も、HEADのない子の切替えに失敗した場合も同じ）。Directで子の `.git` がファイルで、所有を確かめた管理領域（`.git/modules/<name>`）を指し、HEADがない子は、その管理領域で記録された版へ切り替える。子の変更の有無を確かめられない場合と、Directで子の `.git` がディレクトリ形式の従来形式の子（版違い・HEADなしとも）は、確認できないとして止め（`unconfirmed`）、変更がなくても `changed` にせず子を変えない。DirectとIsolationで同じ扱いとし、人が子を直す。HEADのない従来形式の子は一覧では未展開のままとする。DirectでIndexとHEADのgitlinkが違う子、作業ツリーの `.gitmodules` がHEADと違う子は展開せず、確認できないとして止める。作業ツリーの `.gitmodules` がCRLFでもDirectの子を展開できる。展開後に子がgitlinkどおりと観測できた場合だけ成功とする。取得後の展開も確かめる。
- 中断と破棄: Isolationの展開を、認可確認を順に打ち切って途中で止め、管理領域の印で段階（管理用リポジトリ、子の管理領域、子の `.git`、取得）を判定する。初回展開の全中断点の状態から破棄できること、各段階の状態から次の展開で続きから合わせられることを確かめる。版違いをそろえる再展開も全中断点で止め、その状態から破棄できることを確かめる。版違いの子があるIsolationも破棄できる。
- マージ: マージ前にgitlinkどおりだった子だけが新しい版へ追従し、人が別の版へ動かした子、手元に新しい版がない子、取得元にフィルタ設定がある子は動かさず `staleSubmodules` に返す。マージ前に未展開だった子は `staleSubmodules` に含めない。宣言の不一致と認可の失効では追従しない。
- 他の作業領域を指定すると `workspace_unavailable` となる。

孫の展開、リモート取得、子の権限確認、実Docker上の書込み拒否はこの確認に含めない。子を記録された版へ展開するとき、子のどのブランチからもたどれないコミットがあっても止めないこと（人間判断J1、[CHG-000082 段階7](../../../99_Roadmap/Changes/CHG-000082/change.md#段階7directとisolationの共通化)）も確認に含めない。この挙動は判断で受容した残存リスクであり、Passへ数えない。

子の一覧と手動の展開の公開入口は、`40_Develop/crdd-server` の結合試験に接続する。振る舞い（状態・展開結果の同一性）は `RFD-IT-029`、認可（作業領域の現在の認可と単体の前提）は `RFD-IT-013` に併記する。`workspace-operation.contract.test.ts` の「子の一覧と手動の展開はDirectとIsolationで同じ状態と結果を返す」と、`http-execution-definition.contract.test.ts` の「子（サブモジュール）の一覧と展開はDirectとIsolationでRESTとMCPが同じ結果になる」が対象である。これらの試験の結果はこの定義では評価しておらず、Passを記録しない。

段階7のDirectとIsolationの共通化（[CHG-000082 段階7](../../../99_Roadmap/Changes/CHG-000082/change.md#段階7directとisolationの共通化)）は、次の項目へ接続する。

| 変更 | 接続する項目 | 対象試験 |
| --- | --- | --- |
| U1：Directのpushも上流名とローカル名が同じ場合だけ送信する | `RFD-IT-014` | `40_Develop/version-control/tests/integration/change-publication.integration.test.ts` |
| U2：Directの書込み認可を登録済みの作業領域の確認に統一する | `RFD-IT-014` | `40_Develop/version-control/tests/integration/change-publication.integration.test.ts`、`40_Develop/crdd-server/tests/integration/repository-action.integration.test.ts` |
| U3と単体の前提：単体モードのObjective・Task・試行・判断・作業領域の操作（読取り・書込みとも）にManifestとGitのメールを求め、欠ければ403 `repository_manifest_missing`・`git_principal_unavailable`（Git設定を読めない場合を含む）、保存先またはManifestを判断できなければ503 `execution_definition_unavailable` で拒否する。単体書込みでのManifestなし403・壊れたManifest 503・メールなし403（いずれもEffect 0）を含む。書込み中の再認可の試験はなく、未評価とする | `RFD-IT-013` | `40_Develop/crdd-server/tests/integration/repository-action.integration.test.ts` |
| 子の手動展開の結果：変更を確かめた場合だけ `changed`、確かめられない場合と従来形式の子は `unconfirmed`（HEADなしの従来形式は一覧で未展開のまま・展開は止まり子不変、版違いの従来形式は変更がなくても `changed` にせず止まる） | `RFD-IT-029` | `40_Develop/version-control/tests/integration/submodule-observation.integration.test.ts` |
| U6：Direct専用のRepositoryパネルを撤去し、作業領域パネルへ統合する | `RFD-ST-015` | `40_Develop/workbench-ui/tests/system/shared-access-browser.contract.test.ts` |

これらの試験の結果はこの定義では評価しておらず、Passを記録しない。

段階8・9の子の操作と作業領域どうしの取り込み・取得（[CHG-000082 段階8・段階9](../../../99_Roadmap/Changes/CHG-000082/change.md#段階8段階9サブモジュールの操作d8と作業領域どうしの取り込み取得d7)）は、次の項目へ接続する。観点は各試験が実際に確かめている範囲だけを書く。

| 観点 | 接続する項目 | 対象試験 |
| --- | --- | --- |
| Directの子の追加・版の切替え・外すはIndexを変えない。追加中は一覧の `uncommitted` に出て配置の確認が `workspace_submodule_uncommitted` で止まり、ステージで子のHEADをgitlinkとして登録してコミットした後は開始できる。切替えは手元にある版を通信せずに使う。変更のある子は外さない。外すと子の作業ツリーと手元のコピーが消え、gitlinkの削除はステージで確定する | `RFD-IT-029` | `40_Develop/version-control/tests/integration/submodule-change.integration.test.ts`（Directの子の追加・切替え・削除） |
| Isolationの子の追加は専用の管理領域で行い、Worktreeの `modules` を作らない。取得はDirectの手元のコピーへ書き、Directの作業ツリーには展開しない。外すと専用の管理領域と所有記録から消える。追加・外した子が残っても、所有の記録から作業領域を破棄できる（管理領域だけが残る子と展開中の子の混在を含む） | `RFD-IT-029` | 同上（Isolationの2件） |
| 子の追加は名前・パスの包含と、残った手元のコピーとの包含を `workspace_submodule_conflict` で拒否して衝突先を返す。外すは中断しても同じ呼出しで続ける | `RFD-IT-029` | 同上（包含と衝突、外すの再試行） |
| Isolationの記録の子のパスにある `.git` のない利用者の内容は破棄で触らない。Isolationで子のパスを移したコミットでは、旧パスに所有する子が残っていなければ記録のパスを移して展開する | `RFD-IT-029` | 同上（M1・R4の2件） |
| 宣言を読めなくても子を含まないステージは続ける。未コミットの子の判定はファイル名の符号化に左右されず、起動直前にIndexのgitlinkを確かめ直す | `RFD-IT-029` | 同上（R1・R2・L6） |
| コミット・取り込み・プルで宣言から外れた子は、条件を満たす子だけ作業ツリーの残りと手元のコピーを消して `retiredSubmodules` で返し、宣言名だけの変更は触らない。Direct・Isolationのどちらの取り込み先でも自分の手元のコピーを消す。プルは整理の後に、追従する子の手元にない版をローカルのbareリポジトリから取得してそろえる | `RFD-IT-029` | 同上（コミット・取り込み・プルの3件） |
| 共有の子の取得は手元にある版なら通信路を開かず、使用中の資格の入替えは結果不明、手元のコピーの許可しない設定は拒否する | `RFD-IT-014` | 同上 |
| 宣言のない埋め込みリポジトリはステージで `prepare_rejected` とし、Indexを変えない | `RFD-IT-029` | 同上 |
| 上流の取得は明示refspecだけを取り、追跡参照を更新してHEADを変えず、`FETCH_HEAD` を書かない（`--no-tags`・`--no-recurse-submodules`・`--no-write-fetch-head`）。同名の上流がなければ `retrieval_upstream_not_configured`。プルは見ていたHEADが違えば `commit_merge_target_changed` で取り込まず、一致すれば取り込む（試験は早送りの取り込み） | `RFD-IT-029` | 同上 |
| 取り込みは同じ作業領域どうしを拒否し、Isolation→Isolation、Direct→Isolation、Isolation→Directで名義付きのマージコミットを作る。未追跡のファイルとぶつかる取り込みは `commit_merge_worktree_changes` で止め、HEAD・Indexを変えない。取り込み元の先端が違えば取り込まない | `RFD-IT-029` | 同上 |
| 単体の取得の通信は `GIT_ALLOW_PROTOCOL=https:ssh`・`GIT_PROTOCOL_FROM_USER=0`・`SSH_ASKPASS_REQUIRE=never`・`GCM_INTERACTIVE=never`・`GIT_TERMINAL_PROMPT=0`・`LC_ALL=C`・`GIT_ASKPASS`・`credential.interactive=false`・`core.sshCommand=ssh -o BatchMode=yes` で起動し、URLを起動引数に出さない | `RFD-IT-014` | 同上（Directの子の追加） |
| 共有の子の取得は、連携済みホストのhttpsと同じホストへ解決される相対URLだけを本人トークンで取得し（`GIT_ALLOW_PROTOCOL=https`、トークンを起動引数に出さない）、他ホスト・file・sshを拒否する。既にある版は通信しない | `RFD-IT-014` | 同上（共有の子の取得） |
| 子のURLの解決（共有の相対URL、ポート・利用者情報・file等の拒否、単体の絶対パスと基準のない相対URLの拒否）、`core.sshCommand` への入力抑止の付け方（未設定・ssh・plink・シェルの区切りを含む指定）、sshの既知の文言によるホスト未確認・認証失敗の分類と未知の文言 | `RFD-IT-014` | 同上（URL・ssh・分類） |
| 単体pushの送信先の確認で `core.sshCommand` を観測する | `RFD-IT-014` | `40_Develop/version-control/tests/integration/change-publication.integration.test.ts` |
| Serverの取り込みはDirectとIsolationを区別せず、取り込み元か取り込み先の実行枠が使用中なら待たずに止めて何も変えない。処置した両方の作業領域を取り出し役へ知らせる。同じ作業領域・取り込み元の先端の違い・取り込み元なしは取り込まない。書込み権限を失っていれば作業領域を観測する前に拒否し、共有で名義を確認できなければ取り込まない | `RFD-IT-029` | `40_Develop/crdd-server/tests/integration/workspace-operation.contract.test.ts`（作業領域どうしの取り込み） |
| Serverの取得・プル・子の操作は、上流がない・共有の取得資格がない・file URL・存在しない子・既知の機密を含む入力で、通信も変更もしない | `RFD-IT-029`、`RFD-IT-013` | 同上（条件を満たさない取得・プル・子の操作） |
| 単体の取得・プル・子の追加・切替え・取得は、ManifestまたはGitのメールがなければ403（`repository_manifest_missing`／`git_principal_unavailable`）で拒否する（試験は状態コードと理由だけを確かめ、本文の読取り順・通信の有無は確かめていない） | `RFD-IT-013` | `40_Develop/crdd-server/tests/integration/repository-action.integration.test.ts` |
| 共有の取り込みは、連携した本人の名義を読めなければ403 `git_commit_identity_unavailable` でHEADを変えず、読めればRESTとMCPで同じく取り込む | `RFD-IT-013` | `40_Develop/crdd-server/tests/integration/access-capabilities.integration.test.ts`（WorkspaceはWorkbenchとMCPから同じ現在認可・実Gitへ接続する） |
| 取り込み・取得・プル・子の操作の理由を明示表でHTTPへ分類し、表にない拒否と結果不明を503で返す。ホスト未確認・認証失敗は422 | `RFD-IT-029` | `40_Develop/crdd-server/tests/unit/api-outcome.contract.test.ts` |
| Workbenchの取り込み先の選択、取得・プル、子の操作の画面 | `RFD-ST-015` | 未実施（実ブラウザー）。画面は実装済みで、実ブラウザー試験は別に接続する |

実行枠と登録の排他の固定順（`execution-model` の `work-admission.contract.test.ts`、追跡 `PRL-IT-013`）と、Coordinatorの起動前の `workspace_submodule_uncommitted`（`coordinator-state-storage.contract.test.ts`、追跡 `ERB-IT-014`）は、それぞれの項目を所有する[QA-000003](../QA-000003/quality_definition.md)・[QA-000006](../QA-000006/quality_definition.md)へ接続し、この定義では重ねて接続しない。

次は試験で確かめておらず、未評価とする。

- 外部のGitホストからのプルでの子の自動取得（N3を含む。ローカルのbareリポジトリでの取得だけを確かめた）、取り込み先がIsolationの場合の子の追従
- 共有の上流の取得・プルの本人トークンの扱い、実際のGitホストとの通信
- 単体MCPのpushを1回の呼出しで送ること（判断H7。Tool一覧と説明の照合だけ）
- 実際のsshによる入力抑止と失敗の分類（代役と文言の照合だけ）
- 入れ子の実行枠・登録の排他の解放が不確定になった場合
- 外す・取り込み・プル・コミットで、未コミットの変更がある子を残すこと（`kept_uncommitted`）と、その他の `kept_*`・`removal_unconfirmed` の返却。外したときに子の中の無視されたファイルも消えること（試験は子のディレクトリが消えたことだけを確かめている）
- 競合で止まった取り込み・プルの後、競合を解決したコミットでの整理
- 競合・Q9で止まった作業領域で、Objectiveの待機中の試行を失敗で閉じること（判断b）、Objectiveが保持する作業領域での受付（Q15）
- マージのコミッターの名義（試験は作成者 `%an` だけを確かめている）
- Workbenchの契約試験（`browser-connection.contract.test.ts`・`view-response.contract.test.ts`）の、この定義の項目への接続
- Serverの取得の受付（他ホスト・ポート・利用者情報・クエリ・失効・資格が現在でない・Gitホストで未連携）でのRESTとMCPの一致

これらの試験の結果はこの定義では評価しておらず、Passを記録しない。

最新の[Access Management詳細](../../../06_Architecture/Details/access-management/01_Architecture.md)、[Workbench詳細](../../../06_Architecture/Details/workbench-server/01_Architecture.md)、[MCP詳細](../../../06_Architecture/Details/mcp-server/01_Architecture.md)、[文書モデルの詳細](../../../06_Architecture/Details/document-model/01_Architecture.md)から導出する。旧共有方式の詳細は比較用であり、最新契約の正本にしない。

| 検証対象 | Local Item | 責務境界 |
| --- | --- | --- |
| 通常管理の固定判定・保存・公開縦断 | RFD-UT-020、RFD-IT-021、RFD-ST-022、RFD-UAT-007 | 7種別の現在認可と各操作・対象・改訂の整合を検証する。解除は対象登録だけを外し、本体・対象外を保持する。内容認可や開始済み実行の停止結果とは別に観測する。 |
| 移行前の通常発行・独立失効・交換 | RFD-IT-017、RFD-IT-018、RFD-ST-016 | 旧方式の追跡用。現行のOAuthや初回設定の合格判定には用いない。 |
| 認証・現在認可 | RFD-ST-003、RFD-IT-013、RFD-ST-004 | 管理能力と内容Accessを分離し、他ユーザー情報も現在の参照権限で判定 |
| 認可済み集約 | RFD-IT-019 | RFD-ST-010の目的限定Package／Provenanceとは別のOwner接続 |
| 共有MCPの管理境界 | [EST-ST-015](../QA-000009/quality_definition.md) | OAuthと現在認可を確認し、管理書込み・内部管理状態・Host初期化は一覧にも呼出しにも出さない。 |

AI履歴と操作の履歴の照会もRFD-IT-013の認可済みリポジトリを対象にする（旧活動照会は撤去した）。許可されていない場合は履歴を読まず、故障・不正結果・観測不能を正常な空結果にしない。Serverは許可されたProject・リポジトリ・検証済みRootだけをCoordinatorへ渡し、資格・ロール・管理改訂・紐付けは搬送しない。読取り前・公開前・次ページの各要求で現在の認可を確認する。対象集合の変更やRoot観測不能では継続を拒否し、GitのHEAD変更だけでは拒否しない。履歴からTask・Objectiveの現在状態を読まない。実履歴と継続位置の契約は[QA-000004](../QA-000004/quality_definition.md#活動履歴の観測条件)、入口間の同等性と取消はQA-000009と接続する。公開HTTPのHost／Origin／TLSと非開示はRFD-ST-004、プロセス終了はEST-ST-013で別に確認し、代役だけでRFD-IT-013全体をPassとしない。

### 最新契約の実行状態

以下は移行前の局所実行の履歴である。「現在」「未接続」は当時の状態を指し、現行契約の合否には用いない。

通常User／Role管理4操作をRFD-IT-021の一部へ局所接続した。6 Case追加、AM全41 Case・静的3軸成功、固定13ファイルの限定独立再レビューPass・残指摘0。三Role・対象三Roleの36実保存組、UUID前容量拒否、非開示拒否、対象外不変、先行pendingと今回操作・出版後故障、認可前base／next材料保持・巨大入力の早期拒否を確認した。Repository／Exposure管理と公開縦断ST／UATは未接続で、IT021全体と191項目の正式評価はNot Run。以下35 Caseは4操作接続前の認証局所結果である。

RFD-IT-013の資格→User→現在Role投影部分をAM専用`authenticateCredential`入口へ局所接続した。既存保存ITに2 Caseを追加し、AM全35 Case・静的3軸成功、固定13ファイルの限定独立再レビューPass・残指摘0。IT024では保存済み初回資格の認証後もbyte不変・stage不変・配送／受領／通常接続非更新を確認する。IT013のExposure・実アクセス・Domain搬送と公開ST、本番Consumer、正式191項目評価はNot Run。以下の認証主体・現在Role未接続表示はこの部分接続前の履歴であり、内容認可や本番成立へ拡大しない。

RFD-ST-003、RFD-ST-004、RFD-IT-013、RFD-UAT-007、RFD-ST-016、RFD-IT-017〜019、RFD-UT-020、RFD-IT-021、RFD-ST-022は **Not Run**。旧IDのEvidenceは旧契約の履歴であり、新契約のPassへ流用しない。現在はRFD-UT-020／023／028、IT021保存部分、IT024相関・User・初回資格保存部分、IT017／018のNode crypto技術部分のSource／Test Symbolと候補局所実行を接続済み。正式191項目結果／Evidence評価はNot Run。IT017／018の保存・発行確定・失効・認証主体・現在Role・提示・本番入口、上記以外の未接続部分はOPEN。固定管理分担・内容語彙・Schemaの現在契約は各正本に従い、本番Consumer完成を推定しない。Profile管理Roleはmanager／administratorに確定したが、追加区分のSourceとMCP実HTTPは局所候補へ接続済みで、本番Launcher／Workbench搬送は未接続である。新しい権限FrameworkやBootstrap修復は導出しない。

## 4. 評価とEvidence

情報源表と検証項目の対応は、旧UX-000058・旧UX-000059とIA-000009を入力とした当時のもの。UC-000050は旧項目と一部だけ対応し、分割したUC-000051～UC-000054は個別の再照合を待つ。旧版の試験結果は現行UCに引き継がない。
RFD-IT-024／025、RFD-ST-026、RFD-UAT-027の現行本文は、外部主体による初回設定と既存管理者の再紐付けを扱う。
同じ識別子を使った旧接続鍵の導出表・試験・結果は、現行の入力や合格根拠にはしない。
対応項目で一意に観測できない読み書きの非対称・非開示、明示確認の欠落、回復の全保持情報とセッション・認可の失効、元処置だけの再確認は、[UX品質分析](../../Analysis/UX/quality_analysis.md#現行の共有利用管理の検証接続と未接続条件)でOPENとする。

### 旧共有バックエンドの試作品撤去後の未成立範囲

現行の外部アカウントでの初回設定では、旧入力の分類を対象にしたRFD-UT-023の専用試験を撤去した。識別子は旧方式の追跡に限って維持する。現行の保存競合と保存先実体の差し替えは、実際の初回保存入口を通るRFD-IT-025の限定試験で扱う。

RFD-ST-010の旧Context Package値試験とRFD-IT-011の旧AI計画copy試験は本番Consumer未接続の試作品であり、現行Sourceから撤去する。ID・検証義務・正式Not Run・v0.22対象は維持する。RFD-ST-010はDomainの認可済みSource／Portfolio集約が入力側の部分接続であり、目的限定Package Identity・Consumer lifecycle・終了後第二正本0はOPEN。RFD-IT-011は複数実AI入口のSource／Revision・規則・制約・差理由比較がOPEN。既存フロントAI案内やCheckerの正本到達だけを全体成立へ流用しない。先行部分撤去で保持したRFD-IT-009の局所値試験も、2026-10-14の旧共有バックエンドの全撤去で削除した。実Repository操作を行わないため新版の成立へ流用せず、実Repository-local入口の三状態比較はOPEN・正式Not Runを維持する。旧試験は[固定Git履歴と処置](../../../99_Roadmap/Changes/CHG-000082/second-stage-plan.md#旧cros試作品の撤去--2026-10-13)から追跡する。

旧方式の初回資格保存・端末提示・限定接続の観測は切替前の履歴であり、現行の初回設定を成立させない。現行は外部本人確認、既存状態の不変、確定した初回保存と既存管理者の再紐付けを別に確認する。正式Local Item／Evidence評価は個々の結果と対応付ける。

通常管理のPassは各Local Itemの段階・Oracle・終了後条件で判定する。管理認可、対象と改訂、書込み後の現在状態、対象外データ不変、応答不明と明示処置の区別を確認する。切替前の公開範囲除去や鍵交換に対する結果は、現行OAuth・登録解除・外部紐付けのPassへ加えない。

Repository集合を対象とする項目のPassは、利用可能なRepository集合と、不在／非開示／判定不能の分類を別に観測した場合だけとする。Evidenceは絶対PathやCredentialを複製せず、検証済みIdentity、現在の登録・本人のGitホスト実効権限、拒否理由、失効を相関できる形で保持する。

初回5項目は各項目の段階・Oracle・終了後条件で判定する。下位項目の成功を初回全体完了へ流用しない。

## 追加試験種別の適用

| 種別 | 適用 | 確認する範囲 | 実行許可 | 未実行時の扱い |
| --- | --- | --- | --- | --- |
| RT | Required | 変更した意味と利用側から、再実行する既存Local Itemを選ぶ | Changeの通常検証範囲 | 未選択の範囲を明示し、選択した回帰の結果で評価する |
| PT | N/A | 現在のQuality Contractに性能成立条件がないため非該当 | N/A | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |
| LT | N/A | 現在のQuality Contractに長時間成立条件がないため非該当 | N/A | 未実行をPassへ読み替えず、明示的なRelease条件でない限り通常監査を停止しない |

## UI／SPEC Detailからの観測条件

Source Definition由来の検証義務を維持し、Detailは具体的な観測境界として同じ検証目標へ統合する。

| Detail Source | Source Definition | 追加する観測条件 | 処置 |
| --- | --- | --- | --- |
| [SCR-000006／PRT-000006](../../../04_UI/Details/Areas/project-context/SCR-000006/screen.md) | UI-000006 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000008／PRT-000008](../../../04_UI/Details/Areas/configuration-trust/SCR-000008/screen.md) | UI-000008 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する。両除去と部分結果、旧処理終了不明、発行・記録不明／発行済み・受け渡し未確認、別明示交換／管理者非接続時Host、遅延失効鍵の表示をScreen／Partで観測する | Mapped |
| [BHV-000010](../../../05_SPEC/Details/BHV-000010/behavior.md) | SPEC-000010 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000031](../../../05_SPEC/Details/BHV-000031/behavior.md) | SPEC-000031 | Tree、差分選択、Stage、Commit、Push確認、Remote結果および再観測をBehavior境界で観測する | Mapped |
| [BHV-000012](../../../05_SPEC/Details/BHV-000012/behavior.md) | SPEC-000012 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する。同一受付操作・採用改訂の登録／Exposure両除去、元発行Identity再観測、各交換exact／別交換、既知Effectと現在認可をBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000006.spec-000010`、`PRT-000006.spec-000031`、`PRT-000008.spec-000012`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

## 保存途中再入場候補への接続 — 2026-10-11

[AM保存設計§4.3](../../../06_Architecture/Details/access-management/02_Management_State_and_API.md#43-保存途中の再入場候補--2026-10-11)の反証を既存項目へ接続する。RFD-IT-021は通常7保存操作のbase／next／unknown照合、古いpending・改訂再利用・操作相関不一致、部分材料・link／Root差、出版後読戻し／清掃／解放不明を確認する。出版済み事実と未完了を分離し、対象外不変・暗黙再Effect 0を観測する。RFD-IT-024は初回current不在＋pending存在を未初期化へ畳まないこと、currentの耐久相関読戻しがUUID／鍵Effectに先行すること、二重作成0を確認する。通常保存のpending廃棄を初回・鍵処置へ流用しない。新IDや実行結果を追加せず、190項目・Not Runを維持する。完全Schema、物理Owner、初回・鍵段階の具体処置が未確定の間は試験実装Readyや保存Gate成立を主張しない。

RFD-IT-021ではpending削除・不存在確認後から応答前のProcess喪失と、別操作による後続改訂も比較する。現在状態と元要求不明を分離し、確認済み出版の保持・自動再実行0を観測する。遅延Effectなしには旧Owner終了・排他終了の観測を必要とし、pending削除だけをOracleにしない。古いSchema適合Snapshotだけ残る電源断反例では現在read成功から鍵／認可の安全再開を推定しない。具体方式・保証範囲が未決のため、新しい電源断試験や品質項目を今回追加しない。

## 保存保証の評価範囲 — 2026-10-12

[REQ-000057の人間判断](../../../01_Discovery/Definitions/REQ-000057/requirement.md)により、電源断後の最新改訂保持と旧鍵・旧権限の再受理防止はv0.22の受入保証に含めない。上段の「保証範囲が未決」は採用前の履歴で、この判断待ちは解消した。電源断試験や新Local Itemは追加しないが、対象外を安全性Passや過去Evidenceによる代替と表示しない。

通常保存・読戻し、Process喪失、改訂競合、破損・観測不能時の拒否、通常稼働中の明示失効と現在認可のOracleは維持する。物理電源断以外の突然停止は未評価。既存190項目・Not Runと保存実装未成立は不変であり、この判断記録を試験結果にしない。

## 保存データ具体化候補への接続 — 2026-10-12

保存データの具体化候補（AM保存設計§4.4）は既存RFD-IT-021／024と鍵境界項目へ渡す。閉じたSchema、重複・孤立参照、旧KDFとの一致、salt／Verifierの公開0、Root作成後故障の既知Effect、初回相関前のUUID／鍵Effect0、失効資格整理後の旧鍵拒否、未解決参照保持を反証する。WindowsのmodeだけからACL保護を推定せず、私有Native処理の存在から本番接続を推定しない。新Local Item・試験結果は追加せず、190項目・Not Runを維持する。

## Windows固有の追加保護の評価範囲 — 2026-10-12

[REQ-000057の人間判断](../../../01_Discovery/Definitions/REQ-000057/requirement.md#対象外)により、AM専用Windows ACL検査・修復・Native保護接続は受入保証から外す。前節の私有Native接続確認を追加の必須試験にしない。対象外をACL安全性Passや実行Evidenceへ変換しない。任意Path・link・Root差の拒否、生Secret非保存、salt／Verifierの公開DTO・log・Evidence流出0、通常認可・破損拒否は既存義務として維持する。既存190項目・Not Runは不変更。他Packageの保護試験は対象外化しない。

## 通常発行・独立失効の保存接続の反証 — 2026-10-13

RFD-IT-017／018では、現在administrator・初回completed・期待改訂・exact対象・未解決交換0と、材料処置・容量予約前の乱数／KDF／新発行／新失効0を直接確認する。発行では既存資格の完全保持、一資格だけの追加、元発行IDと資格IDの分離、not_attempted提示状態、保存・読戻し・清掃・Lock故障時のSecret返却0と自動再発行0を照合する。短命Secret返却だけでWorkbenchの一度提示成立とはしない。

独立失効では、exact一件だけのrevoked変更、他資格・元発行ID・presentation・User／Role／登録の保持、次要求認証拒否、遅延提示通知の更新0を観測する。既失効の同request ID／同対象、同ID／別対象、別ID／同対象、失効出版後の応答喪失を反証し、追加改訂0・元要求completed推定0・現在失効保持を要求する。現在失効の認可済み読取りは成功Receiptではない。新資格・Secret・交換Recovery・履歴の追加0を照合する。これは既存Local Itemの具体化であり、試験実装・正式結果・Workbench本番接続の成立は未確認のままとする。

資格発行事実の専用読取りはRFD-IT-017／018の補助観測へ接続する。元発行IDとUserのexact相関から改訂・資格ID・User ID・元発行ID・提示状態・現在失効だけを投影し、Secret／salt／Verifier・他資格・内部Pathを含めない。現在record不在は未取得で、未発行・元要求失敗・削除を推定しない。提示三状態と失効、初回途中、現在資格失効、非管理者、別User、未知／整理済みrecordを反証する。材料を処置した要求はfact0として次のfresh要求で観測し、先行Actor降格、破損／孤立材料、読取り・清掃・Lock解放不明でも旧事実を返さない。通常管理read四kindとMCP公開面は維持し、この局所観測からWorkbench本番接続・元失効要求completed・正式Local ItemのPassを推定しない。

鍵交換の準備候補はRFD-IT-013／017の局所断面として、四経路の現在資格照合と完全Parserへ接続する。指定旧資格集合・既存発行先・必要な確認・期待改訂、非管理者・未知対象・全員発行先非administrator・表示集合差・歴史ID再利用・既存交換を反証する。初回同UserのHost指定だけと、完了後の旧資格0件のHost開始を区別する。拒否では候補相関・失効・新資格追加0、成功でもprepared候補だけで入力不変とする。実保存・各段階の故障／Process喪失・競合・提示・Host／Workbench本番Consumerは後続接続が必要で、正式Local ItemのPassへ昇格しない。

交換保存の局所接続はRFD-IT-013／017を中心に、四経路の三出版、自己／全員失効後の同要求admission、次要求の現在別管理者／Hostを反証する。previous省略の通常新規開始ではprepared耐久確定前の三値null／null／not_started、previous指定の引継ぎでは旧record三値を保持して新prepared耐久確定後だけ新record三値へ同時切替することを確認する。各段階のprepare・rename・読戻し・清掃とLock故障、容量・生成故障、拒否Actorの材料保持、stored再入場生成0／Secret0、初回新確認Bindingと旧資格0件を照合する。実Processを三出版の前後で終了し、base保持停止とnext処置後のfresh継続を区別する。同ID・別対象・全員／指定の実競合では一採用と敗者生成0を観測する。core保存成功でも未解決recordと未提示は残るため、実提示・record整理・公開Consumer・正式191項目のPassを推定しない。

交換状態の専用読取りもRFD-IT-013／017の補助観測として、三段階と保存済み新資格の提示三状態、exact改訂・起点・旧集合、非秘密の閉集合、読取り前後のcurrent不変を反証する。Workbench起点の自己交換で旧鍵が失効した場合は旧Bearerを拒否し、Host観測では起点workbenchを保持する。Host起点recordのWorkbench観測を継続許可へ変換しない。初回途中は同UserのHost指定だけとし、未知参照・record不在・観測／清掃／解放不明は固定未取得とする。材料処置要求の事実0と次fresh観測を区別する。提示確認済みの整理と未確認から別明示交換への一出版置換は別の検証対象であり、Readerの成功で代替しない。

交換終了の局所保存はRFD-IT-013／017へ、初回Binding保持の断面はIT024へ接続する。四経路の引継ぎで旧stored→新preparedを一出版とし、新旧相関・現在認可・完全集合・確認・6／7改訂余裕・三段階の再送由来を検査する。新prepared確定前は旧recordの三値、確定後は新recordの三値を返し、要求operationと混線させない。終了処置は提示confirmed、新資格有効・旧資格全失効・現在認可・期待改訂・新終了operationを必須とし、record以外の全field保持を比較する。終了の出版・読戻し・清掃・解放不明と実Process喪失は元相関を保持し、記録不在から終了済みを推定しない。保存Owner専用の既存状態Readerによる確定材料清掃は、公開Actorの認可や終了成功の証明に転用しない。並行要求・初回・改訂上限・現在認可変更の残断面と、本番提示／公開Consumer・正式Local Item全体を別に評価する。

### 非鍵管理の公開接続の検証具体化候補 — 2026-10-13

この節の表と後続の検証計画は、四read＋七保存や初回限定discoverを含む旧方式の履歴であり、現行の受入条件には用いない。候補文書から正式191項目のNot RunをPassへ変えない。

現在は[WorkbenchのHTTP管理操作](../../../06_Architecture/Details/workbench-server/01_Architecture.md#621-httpの管理操作と結果)と[独立したMCPの公開契約](../../../06_Architecture/Details/mcp-server/01_Architecture.md)を別の入口として確認する。

| 既存項目 | 追加する観測と反証 |
|---|---|
| RFD-IT-013 | Header認証後の現在Role／資格失効を次のWorkbench要求または独立MCP list／callへ反映。全ロールの通常認証・本人照会を維持し、MCPの管理一覧と管理書込みは未登録として拒否する。管理情報の返却と管理保存API呼出しは0。Workbenchではmanagerによるadministratorの登録・表示名変更・ロール変更を拒否 |
| RFD-IT-021 | 七保存の正常、改訂競合、対象不明、先行材料処置、出版・読戻し・清掃・解放不明を利用側へ搬送。解除は同一操作／改訂で登録とExposureの両除去、本体・対象外状態保持。入口固有Store0 |
| RFD-ST-022 | 四readの既存filter、改訂独立、Exposure nullと明示空、管理状態Root／Bindingを入力外とし、応答のPath／Bindingは0。登録対象RootはWorkbenchの明示入力だけで、管理保存Rootと区別する。MCPの管理書込みは一覧・Schema・直接呼出しから除外する。WorkbenchとMCPはともに結果の大きさだけを理由に有効な読取り結果を拒否しない。拒否・既知出版・後段不明はWorkbenchの直接AM POST／CSRで区別する。更新後はfresh読取り、応答喪失で自動再送0 |
| RFD-UAT-007 | manager／administratorが対象・Role変更前後・保持情報、登録と公開、解除と本体削除、既知保存と清掃未確認の違いを理解できる。全Roleの本人表示を管理一覧と混同しない |

Workbenchの閉HTTP入力・直接AM接続と、独立MCPのTool名・閉Schema・dispatchを分け、HTTP取消／終了をQA-000009のEST-IT-002／010・EST-ST-013へ接続する。同期保存前取消のAPI呼出し0と、開始後の完了待ち・応答抑止・保存非rollbackを別に観測する。鍵・Host・初回操作のMCP公開0を維持し、採用する非鍵Toolを旧「非採用Tool」の禁止へ誤分類しない。Workbench登録では認可前Root観測0、入力上限、Host上Pathの説明と既存AM検証を確認する。部分接続や一覧件数から公開Launcher・通常接続・AM全体完成を推定しない。

当時の通常管理の局所検証計画（履歴）: Workbench通常管理接続の反証は既存RFD-IT-013／021とRFD-ST-022へ接続する。単体、旧共有バックエンド、共有ホストのWorkbenchの直接AM七保存の現在認可・結果同値、Workbenchの管理書込みと独立MCPの管理書込みSchema／呼出し0、三Role本人と他User非開示、Role変更／失効後のfresh拒否、公開範囲null／明示空、改訂混在、既知出版と清掃／解放不明を別観測する。実Browserでは全Form・結果／focus・再観測と影響画面の既存Visual profileを評価する。新Local Itemを発行せず、正式行のNot Runを実行前に変更しない。

## 鍵生成・照合の局所技術接続 — 2026-10-12

RFD-IT-017／018のNode crypto技術面を`tests/integration/credential/token-material.contract.test.ts`へ接続する。12/32/16byte生成、当時の接続鍵の固定形式、明示scryptと旧暗黙既定の固定vector一致、不正形式時KDF／比較0、誤SecretとRuntime故障の拒否を確認する。新Local ItemやUT020／028への流用は行わない。保存・発行確定・失効・認証主体・現在Role・提示・本番入口は未接続で、正式191項目評価はNot Runを維持する。

## 初回管理者保存の局所接続 — 2026-10-12

RFD-IT-024のUser保存部分を同じstate保存ITへ接続する。canonical相関から二つの異なるUUIDで単一administratorを保存し、同元試行・別名再要求でも追加生成や名前更新を行わない。不正入力・別試行・非canonical相関はUUID件数0と出版0を直接観測する。出版前拒否で清掃済みと、部分材料／Lock解放不明で清掃未確認を分離する。

User経路固有の二Process競合、pending／replace確定とrename後の実Process喪失、出版後Lock解放失敗、同User再入場を確認する。base材料は保持停止、next材料は清掃し保存済みUserを返す。Root準備・旧入力本番観測・鍵・配送・認証・本番Host・初回全体は未成立。191項目・正式評価Not Runを維持し、過去の相関部分だけの表示は以下の履歴として扱う。

## 初回相関保存の局所接続 — 2026-10-12

本節はUser保存接続前の相関部分接続時点の履歴である。現在はUT023とIT024相関・User・初回資格保存部分までSource／Test候補接続済みで、IT024のHost提示／初回限定接続／次要求の通常認証／本番Host部分とIT025／ST026／UAT027はOPEN、正式全項目評価はNot Runを維持する。

RFD-IT-024の相関部分を既存state保存ITへ接続する。明示開始と双方未初期化の一回観測、固定Roleと空集合を持つrevision 1の排他的作成・正確byte読戻し、同元試行再入場で新規write／callback／User／鍵0を確認する。別試行、partial current、pending／replace残存、旧観測の既存・途中・不明・不正・throwは作成せず保持停止する。実子Processのwrite途中／close後readback前の喪失、二Process競合で採用一件、Lock解放不明で既知出版を保持する反証を接続する。

Root準備・User UUID生成・鍵・配送・本番Hostは未接続で、初回全体Passへ昇格しない。191項目・正式評価Not Runを維持する。旧入力の同じ排他または書込み不能は本番Consumer接続時の確認に残す。

## 通常保存Adapterの局所接続 — 2026-10-12

RFD-IT-021の保存部分を`access-management/tests/integration/state/file-store.contract.test.ts`へ接続する。新Local Itemは追加せず、191項目の正式評価はNot Runを維持する。通常認可・六操作・公開縦断までの項目全体Passではない。

反証は改訂競合時callback0、不正候補時current不変、pending flush後・replace flush後・rename後の実子Process喪失と新入場、base一致通常材料の破棄後に新更新0、鍵由来baseの保持停止、next一致の既知出版保持、partial／孤立replace／current欠測の保持停止、rename失敗、出版後清掃失敗、主FailureとLock解放不明の分離である。子Process終了をjoinし、自己生成試験Rootの不存在を確認する。実Host・生Secret・Provider・Dockerは使用しない。

初回RFD-IT-024・鍵RFD-IT-017／018の本番保存・認可・提示は未接続のまま、通常保存の破棄規則を一般化しない。追加の短命replaceは一件の出版材料であり、履歴保存や新Recovery Storeではない。

RFD-IT-024の通常起動用既存Root Readerは局所Source／Testへ接続した。不在を作成しないこと、既存byte不変、Root／親Link・不正入力・二観測Identity差の拒否を既存Host入口試験で確認する。これは保存内容parse・公開Launcher・通常認証の成立ではなく、それらの本番接続と正式評価はNot Runを維持する。

## AM保存具体化の検証接続 — 2026-10-12

共有Profile管理の追加区分は`RFD-UT-020`へ三Roleの固定許可判定、`RFD-IT-013`の資格→既存User→現在Role断面へ現在資格・初回完了・Roleの用途限定解決、`RFD-UAT-007`へ管理表示と鍵管理の違いを接続する。manager／administratorは許可、developerは拒否、失効・初回未完了・管理状態不明ではStoreを呼ばず、観測不能をdeniedへ畳まない。Header認証後のRole変更を次のtools/listとCallへ反映し、非管理者へCatalog存在・内容・件数を開示しない。Profile内容・CRUD・改訂・結果相関はQA-000001の`RCM-IT-005`、Tool公開・実行／取消／清掃は`RCM-IT-010`、旧systemAdmin Consumerから新契約への移行閉包は`RCM-ST-012`を参照する。`RFD-IT-021`／`RFD-ST-022`は通常7 AM保存操作（User4＋Repository3）を対象にし、Profileへ流用しない。資格→現在Role断面の確認からExposure・Domain搬送や本番全体成立を推定しない。固定管理判定の母集合は9 Role分担行・11認可要求種別を目標とし、旧Sourceの10操作試験から追加区分の成立を推定しない。既存191 Local Item・正式Not Runを維持する。RFD-UT-020／RFD-IT-013の当該断面はSource候補へ、RCM-IT-005／010は実HTTPと実Catalogの反証へ接続済みであり、本番Launcher／Workbenchは未接続である。Catalog依存を構成した局所候補ではmanager／administratorが19 Tool、developerが15 Tool、Catalog未構成時は15 Toolとする。

[保存契約§4.5](../../../06_Architecture/Details/access-management/02_Management_State_and_API.md#45-現在状態容量鍵保存の固定方針--2026-10-12)を既存項目へ接続する。項目追加・実行済みへの変更は行わない。

| 既存項目 | 追加する反証・観測 |
|---|---|
| RFD-IT-021 | 旧16MiB超の有効状態の解析・更新・保存・再読取り、未知field・重複・孤立参照拒否、Workspaceから管理操作を暗黙付与しない、RootとRepository Identity再検証、解除でExposure同時除去・本体削除0 |
| RFD-IT-024 | 初回排他的作成とrevision 1完全baselineの全項目・3Role初期値・空集合検査、partial currentを未初期化へ戻さない、相関読戻し前のUser／資格Effect 0、User保存後に同じIDを再観測、旧容量上限を理由に生成を拒否せず、生成・保存故障時に成功を返さない |
| RFD-IT-017／RFD-IT-018 | 通常発行の完全Credential＋元発行ID同時出版、出版前Process喪失で永続資格0／元要求不明、出版後同ID再観測、交換対象集合先行、失効・新資格保存・提示の個別確認、秘密非保存／再表示0、未解決参照中の資格整理0、別交換から旧受領を推定しない |

全項目はNot Runを維持する。旧固定容量上限は撤去済みであり、無限容量や資源不足時の成功を保証しない。実装時に判別Union・相関不変条件・保存前後の観測を具体試験へ接続し、文書追加や安全な拒否だけから保存全体成立を表示しない。

前節までの内容権限語彙・容量・初回／鍵段階の未確定表示は候補時点の履歴で、現在方針はAM設計§4.5を使う。操作別認可は追加せず内容Workspaceだけを固定する。機械Schema・状態組合せ・公開API・物理保存／本番接続・配送観測・移行実行は未完了。Profile管理等の既存Owner判定をこの範囲から暗黙付与しない。

Host交換の保存・提示・終了compositionはRFD-IT-017へ局所接続し、初回共通TTY移管の保持はIT024／025で反証する。指定／全員、一write前のunconfirmed確定・提示後confirmed・最新改訂で終了、各Root Lock終了とTTY callback joinを観測する。新token保存後の取消はTTY0／finish0でも保存済み相関を保持し、TTY中の取消／故障／遅延通知は再表示0・確認0・終了0とする。stored再入場の未確認は別明示交換へ、confirmedだけ表示0で整理する。結果・状態・診断へSecretを保存せず、共有streamのend／destroyとwrite falseによる再送をしない。提示開始・確認・終了のrename故障はcompositionで、提示保存の清掃・Lock故障は既存Writer試験で反証する。Host CLIは初回指定・通常指定／全員・prepared／revoked継続・stored置換・confirmed整理・材料処置要求の停止と次fresh要求を観測する。実Host TTYは未確認の別断面で、IT成功をST016・正式Local Item全体・本番入口全体の完成へ流用しない。

資格管理一覧の専用ReaderはRFD-IT-013／017の補助観測へ接続する。同改訂のactor・User候補・資格Metadata・未解決交換相関だけを現在administratorへ返すこと、manager／developer・失効・初回途中・破損・読取り／清掃／解放不明でSnapshot0、先行材料の非認可保持と処置要求の事実0・次fresh観測を反証する。Secret／salt／Verifier／Root／内容／Repository情報を含めず、不変コピーとする。readManagementState四kindとMCP鍵非公開は維持し、Reader局所だけをWorkbench本番／HTTP提示／実Browser／正式Local Item全体のPassにしない。

旧方式を操作した実ブラウザー確認は履歴であり、現行の合格根拠にしない。現行は外部ログイン、管理セッションで許可された操作、操作結果とその後の現在投影を確認する。

### 許可集合と実本文の局所搬送

同期本文Reader開始後の取消はopen／close hookで直接反証する。当該本文open1／close1、後続本文0、固定`-32603`、結果fieldなし、暗黙再実行0を期待する。開始前の`-32800`と区別し、EST-IT-014の今回接続は開始前取消だけの部分範囲とする。既存の全体検証義務は変更しない。

先行段階ではProject Context専用MCP Resolverの実HTTP試験を追加した。Header通常認証後の本文待機中にExposureを解除した場合は正常空Portfolio、資格失効の場合は固定内部エラーとし、どちらも旧許可対象の本文open 0を確認した。反復要求では毎回実本文を読み、二件目の本文欠測では全体を固定エラーへ閉じた。初回未完了はHandlerなし、開始前取消は対象読取り0、当時のTool一覧はContext二つだけであった。この段階はRFD-IT-013／019の部分接続の履歴で、現在構成は次段落とする。

本段落は公開入口切替前の局所確認履歴である。当時の構成ではAM Resolverを公開MCP入口へ接続し、Workbenchは専門Ownerへ直接接続する。旧MCP Resolver／Shared Hostは撤去済みだが、旧共有バックエンドの全撤去と正式191項目の評価は未完了である。当時の`createAccessMcpResolver`はContext二操作、Topic／Meeting十二操作と活動一操作に、Catalog構成時のProfile四操作を加えた局所実HTTP候補へ接続する。RFD-IT-013の部分確認では、現在Role／Exposure／失効の次要求反映、本文待機中の解除／失効からTopic保存0、非許可`-32602`、集合／Root／構成不明`-32603`、manifest Project不一致の登録／更新0、同Project許可集合だけのRelation判定を照合する。実HTTPのTool一覧は条件付き十五／十九操作で、Catalog依存を構成した局所候補ではmanager／administratorが19 Tool、developerが15 Tool、Catalog未構成時は15 Toolとする。全十二操作のRepository ID必須と未知field拒否、Context二操作と活動へIDを追加しないSchemaを確認する。活動では現在認可→実保存Reader→固定結果へ接続し、同Project全出所・実Git改訂、空認可の非開示、公開解除・失効の次要求反映を確認する。鍵は非公開、ProfileはAM現在認可による局所Source・実HTTP候補へ接続済みで、旧共有バックエンド／共有ホストと公開Launcher／Workbenchの本番切替は未完了。正式191項目Not Run、RFD-ST-003全体未Pass、保存開始後rollback非保証を維持する。

先行するRFD-IT-019の部分接続では、認可済みRoot・manifestから本文版とContextの4項目Sourceを搬送し、本文不明を全体停止していた。2026-10-14の人間承認後は、stateを含む5項目Sourceへ更新し、認可・Root不明と文書未確認・競合を分離する。正常＋未確認、正常＋三Identity競合、Root不成立の全体拒否、現在集合の公開前差、失効・取消、外国本文／Identity／版の非開示、Nullable版と状態相関を本番MCP／Workbenchで反証する。文書未確認・競合は本文・Role・版がnull、missingは明示的な中立Snapshot未提供に限り、Filesystem不存在と観測不能を推定で統合しない。管理改訂は本文版へ流用しない。新方式の本番結合・表示・対象回帰とSource／契約の独立確認は実施済みで、具体結果と適用範囲は集約検証結果へ追跡する。先行結果を新Passへ流用せず、複数本文の原子性と正式191項目の全体評価は別に保持する。

活動接続の追加反証では、Root Aへ既存Writerで保存した現在状態とRoot BのEI履歴を同じ実HTTP応答で観測する。両Sourceの実Git改訂、現在Owner、Project／MilestoneとTask件数、Event ID・Repository・時刻・状態・理由を照合する。Aの公開解除後はSourceと現在投影からAを除き、Bの履歴を保持する。全解除は非開示、失効は401である。旧共有バックエンドの読取り境界では選択集合とのSource exact相関も確認し、入力重複・余剰SourceとEvent・不足Sourceを拒否してID非開示を確認する。順序が異なる同集合は受理する。常時absent／空履歴の限定変異がこの正対照で失敗し、Sourceを完全復元後に成功することを確認する。新保存Schema・Store・Role・回復機構は作らない。

通常Surfaceの認証入口はRFD-IT-013／024の部分接続として、初回途中の有効資格が本人確認では成功しても通常接続では固定拒否になることを確認する。未完了・未知・失効資格ではpending処置・対象Repository観測0、本人投影なしを確認する。初回completedの現在有効資格だけを同改訂の本人へ結合し、状態・清掃・Lock解放不明を成功へ畳まない。MCP Handler・HTTP本番搬送は別に確認し、この保存試験だけでSurface成立を主張しない。

### 同要求の許可集合の検証範囲 — 2026-10-12

RFD-IT-013／019の追加局所確認は、同管理改訂での全許可範囲保持、Repository一意性、各固定manifest一回観測、認証済み空集合、有効資格でも初回未完了なら固定拒否・保存材料不変・能力返却0、次要求の公開解除反映、認証・pending不成立時の対象観測0、実体・解放不明の集合非返却とする。集合の管理改訂を本文の版へ流用しない。本番Consumer・本文集約搬送・性能／lifecycle・全体ST／UAT・正式191項目はこの局所確認だけで成立としない。

### 内容実アクセス解決の局所接続 — 2026-10-12

RFD-IT-013の現在資格→Role内容範囲→Exposure→登録Binding→実Repository観測をAM専用入口へ接続した。既存保存ITに、三Roleと管理能力／内容許可分離、Context欠測、公開解除後の次要求、認可前・pending異常時の対象観測0と許可成功の正対照、Binding改ざんのSchema拒否・byte不変・材料0、manifest欠測／不正／ID差／超過・Git消失、Lock解放不明時の能力非返却を追加した。AM全54 Case・静的3軸成功、固定9ファイルの限定独立再レビューPass・残指摘0。正式191項目評価はNot Run。本番Consumerの要求限定使用・能力cache禁止・Domain搬送と全体STは未接続。技術的Root能力の型自体に失効保証があるとは扱わない。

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
