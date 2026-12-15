# Workbench Server詳細設計

最終更新日: 2026-12-15

## CRDD Server共通操作への接続

既存HTTP入口は起動形態を維持し、非秘密配置設定と許可集合からのTopic／Meeting操作構成を[CRDD Serverの標準入口](../../Definitions/ARCH-000012/architecture_definition.md#crdd-server共通入口の公開契約)へ委譲する。Workbenchのフォーム・資格検査、保存後の公開前確認、画面応答はHTTP側に残す。共通実装からWorkbenchやMCPの起動コードへ逆依存しない。

<a id="server-git-lifecycle"></a>

### CRDD ServerのGit利用と処置の所有

<a id="coordinator-management-cli"></a>

#### Coordinatorの管理サブコマンド

Serverの公開CLIは、Coordinatorの診断・認証・回復・保守を管理サブコマンドとして受け付ける（判断H11。撤去したCoordinator CLIからの移管）。先頭の引数が `doctor`・`recovery`・`maintenance`・`auth`・`capabilities`・`help` の場合、Serverは起動せず `src/cli/admin.ts` へ配送する。実際の管理操作ではCoordinatorの正式APIを一回呼び、`capabilities` と `help` はServerが所有する同じ目録を表示するだけで正式APIを呼ばない。

| 撤去前 | 現在 |
|---|---|
| `coordinator doctor [--isolation] [--json]` | `crdd-server doctor [--isolation] [--json]` |
| `coordinator recovery resume <id> [--restart-docker] [--json]` | `crdd-server recovery resume <id> [--restart-docker] [--json]` |
| `coordinator recovery finish-direct-initialization [--json]` | `crdd-server recovery finish-direct-initialization [--json]` |
| `coordinator recovery inspect <id> [--json]` | `crdd-server recovery inspect <id> [--json]` |
| `coordinator maintenance repair [--retain <id>] [--json]` | `crdd-server maintenance repair [--retain <id>] [--json]` |
| `coordinator auth status codex\|claude [--json]`・`auth login codex\|claude` | `crdd-server auth status codex\|claude [--json]`・`auth login codex\|claude` |
| `coordinator capabilities --json`・`help` | `crdd-server capabilities --json`・`help` |

能力一覧のJSONは、対象環境（`profile`）、管理サブコマンド（`commands`）、既定のCoordinator公開API（`operations`）、実行許可を発行しないこと（`executionAuthorityIssued: false`）を返す。形式名や改訂番号は含めない。公開APIの目録に一覧表示自身、入力検査関数、Objectiveを操作するCLIは載せない。

人向けの次の操作の案内とhelpの各行は `crdd-server` で始まる。`crdd-server --help`・`-h`・引数なしはServerの意味のままとし、管理操作の一覧は `help` で表示する。管理サブコマンドはREST・MCPへ公開しない。

<a id="repository-environment-preparation"></a>

#### Coordinatorへ渡すリポジトリ環境

CoordinatorはVersion Control・構成モデル・文書モデルをimportしない。Serverは既存の `service/repository.ts` の `prepareRepositoryEnvironment` で、Version Controlの完成操作と構成モデルの読取りから[リポジトリ環境](../coordinator/01_Architecture.md#repository-environment)を組み立てて渡す。各操作は呼出しごとに観測し、結果を保持しない。設定の操作（Manifest・追加通信先・AI選択・Coordinator／EIの保持設定）は、Coordinatorが渡したRootを構成モデルで読み、AI選択は同じ時点のADの技術カタログで検査してから、Coordinatorの入力型へ変換して返す（判断H13）。Workspaceの先頭評価は同じファイルの `prepareEvaluationEnvironment` を使い、Rootを検証できない間も評価を始める（開始者の判定などは従来どおり進み、Rootの検証が要る段階でCoordinatorが止める）。この場合はローカル除外を登録しない。

| 利用側 | 用途 | `.crdd/`・`.crdd-tmp/` のローカル除外 |
|---|---|---|
| 取り出し役（`service/dispatch.ts`） | `evaluateWorkspaceHead` の評価ごと | 登録する。組み立てられなければその評価を行わず、次のきっかけと見回りに任せる |
| AI履歴照会（`service/activity.ts`） | `listAiHistory`・`getAiHistory` | 登録しない |
| 中断資源の回収（`service/attempt.ts`） | `recoverInterruptedWorkResources` | 登録しない |
| 管理サブコマンド（`cli/admin.ts`） | 診断・回復・保守・認証 | `doctor --isolation` と `maintenance repair` の新規開始だけ登録する |

試行の段階と任意の活動記録失敗の診断は、起動側が明示した出力先だけに通知する。ServerのCLIは単体・共有とも標準エラーを渡し、MCPの標準出力には混ぜない。取り出し役は一つの診断先を評価間で共有し、終了時に活動記録の監視を外す。出力先を省略した場合や診断の初期化・書込みに失敗した場合も、受付、取消、結果と回収の確定には影響しない。

Serverは試行の実行管理を作るときと、隔離資源を扱う管理CLIの操作開始時にHost所在を取得し、Docker Isolationの初期化に渡す。実行管理内では、取り出しと中断の見回りが同じ設定（初期化不能なら欠測）をリポジトリ環境へ渡す。認証操作はリポジトリ環境を作らず、初期化した設定だけを受け渡す。環境変数やHost所在をREST・MCP・CLI引数から指定する入口は設けない。

除外の登録は既存の `prepareRepositoryWorkDirectory` を使い、新しい排他や記録を作らない。AI選定設定の保存前の登録（`service/configuration.ts`）も同じ登録処理（`session/access.ts` の `registerRepositoryRuntimeIgnore`）を使う。管理された `.crdd/` と使い捨ての `.crdd-tmp/` を、Version Controlの `registerRepositoryLocalIgnore` の一回の呼出しで同じ `.git/info/exclude` へ、Root直下だけに効く行（`/.crdd/`・`/.crdd-tmp/`）として登録する。下位の同名Directory（例: `template/.crdd/`）は除外しない。各行は既存行（先頭 `/` のない旧形式の行を含む）を保持してRoot固定の行が未登録のときだけ追記し、重複させない。足りない行は既存の排他内で一度に置換する。置換前の認可失効では除外Fileを変えず、置換後に読戻せない場合は一括登録の結果不明と回復参照を返す。登録の後に除外が消されてもCoordinatorは気づかない（受容した残存リスク）。

<a id="host-admin-cli"></a>

#### 管理者の初回設定・再紐付け

Serverの公開CLIは `--initialize` で初回管理者を設定し、`--link-admin` で既存管理者を再紐付けする。どちらも通常起動と排他的で、Hostの対話と本人確認用の一時ループバックだけを使い、Workbench・MCPは起動しない。共有Workbenchと同じOIDCクライアントで外部主体を検証するが、ブラウザーのセッションは発行しない。確認候補を得たら一時待受を閉じ、同じ端末で確認を完了した場合だけ、検証済みの `issuer` と `subject` をアクセス管理の正式操作へ渡す。中断や確認不能時は保存を開始しない。保存先と保存確定の判断はアクセス管理に残す。

外部本人確認の通信、ブラウザーとの相関、一回消費は `session/login.ts` に共通化する。`session/login-providers.ts` の登録表に置く提供元プロファイルは、固有の設定の読取りと検査、発見先、発見文書の発行者、検証済みトークンの発行者とテナント、確認済みメール、アカウント選択を所有する。CLI環境と内部起動引数を同じプロファイルで検査し、共通側は設定の項目数やテナントの形式を固定しない。OIDCライブラリの署名、発行者、audience、nonce、PKCEの検証を通過し、さらにプロファイルの条件も満たしたトークンの発行者と主体だけを返す。発見文書を直接渡してライブラリの発行者検査を迂回しない。メールで本人を結び付けない。共有起動で保存済み管理者を照合するときはトークンを持たないため、保存してよい具体的な発行者・テナントの範囲は発行者の検査にも含める。

共有起動は `CRDD_LOGIN_PROVIDERS` に明示された登録済みの提供元だけを有効にする。WorkbenchとMCP同意画面へ渡すのはそのIDと表示名だけ。管理者設定CLIの `--provider` も同じ登録表で検査する。提供元IDは英小文字で始まる英小文字・数字・ハイフンの1〜64字とする。現行のIDトークンによる本人確認・メール確認に適合する提供元は、提供元定義と登録表への追加で構成する。`LoginProviderDefinition<C>` は取込み対象の環境変数名と設定の読取り・検査を宣言し、検査済みの型 `C` を使って発行者とテナントを判定する。v0.22の実提供元はGoogleだけとする。

ブラウザーのログインは `POST /api/session/login/:provider`、招待は同じ入口の `/invitation`、応答は `GET /api/session/login/:provider/callback` を使う。提供元が異なればログイン途中の状態とブラウザー照合Cookieの送信先も別になる。未設定の提供元を別の提供元で代替しない。Host端末での管理者設定の一時応答は `/api/session/host-admin/callback` に分ける。

単体の `GET /api/session` は、起動先リポジトリに結び付いた `mode: "single"`、`repositoryId`、用途限定の `actionToken`、記録・Git操作の可否を返す。両モードともHostが一致し、Originヘッダーがあれば同じOriginである場合だけ開示し、応答は保存させない。HEADは本文を返さない。単体ではログイン・ログアウトや管理セッションを作らない。共有の本人確認は既存のCookieセッションを使う。

追加候補の仕様照合（実接続・採用は対象外）:

- [Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc): 組織と個人アカウントで利用可能なテナント入口が異なる。テナント一覧を持つ合成プロファイルで、発見文書の発行者のひな形と、IDトークン中の具体的な発行者を照合する経路を確認する。対応追加時には[発行者・テナント・署名鍵の結合](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens#validate-the-issuer)と、招待に使うメール確認の信頼性を実提供元で確認する。合成試験からMicrosoftログインの提供開始は判断しない。
- [Yahoo! JAPAN ID連携](https://developer.yahoo.co.jp/yconnect/v2/userinfo.html): メール確認情報がUserInfoにある。招待時にUserInfoを使うなら、検証済みIDトークンと主体が一致し、そのメール種別について提供元の確認が招待条件を満たす場合に限る。現在のIDトークンからの同期抽出だけで対応済みとはみなさない。

#### 共有Serverのプロセス所有

共有Serverは、アクセス管理の同じ保存領域につき一つのプロセスだけを起動する。短期の状態保存ロックとは別に、確定済みの保存領域で `shared-server.lock` を取得してから共有OAuthを組み立て、待受を開始する。ブラウザーセッション、OAuth状態、Gitホスト連携と実行の即時失効通知はそのプロセスが所有する。待受ポートを替えても同じ保存領域を並行使用しない。単体モードにはこのロックを課さない。

初期設定・管理者復旧・共有起動は、OSユーザーの標準領域に固定された同じ `qual-lab/crdd-server` を使う。Windowsの基準は Local AppData、Linuxの状態保存の基準は XDG State（既定は `$HOME/.local/state`）である。明示したXDG基準もユーザー専用領域を前提とする。環境変数でインスタンス名を選ばず、旧領域の探索・互換・自動移行は行わない。

`app.ts` が共有ロックと待受・終了を所有し、共有モードのときだけブラウザー認証・管理経路・MCP OAuthを同じ待受へ接続する。認証・セッション・同意の処理は `session/` が所有する。単体モードでは共有用のOAuthを読み込まない。HTTPとMCPは相手側のハンドラーや保存型に依存しない。MCPのトークン照会と同意参照には、それぞれ名前の付いた契約を使う。非同期のHTTP／MCP／OAuth処理は同じHTTP基盤の取消・終了待ちに接続する。同期配信の開発者向け文書はこの待機処理を使わない。

マイルストーンのHTTP経路と開発用OpenAPIは `transport/catalog.ts` から、メソッド、パス、利用者向けの説明、入出力の定義を得る。MCPにも公開する一覧・個別取得は同じ説明と選択子を参照する。`/milestones/current` は現在のマイルストーンのHTTP経路であり、OpenAPIの操作名 `get_current_milestone` はMCPツール名ではない。

Project文脈とAI履歴も同じ操作表から、HTTPの経路、公開スキーマ、共通の説明を得る。Project一覧の検索・ページ指定はHTTPの経路に限り、個別の文脈はHTTPではリポジトリで、MCPではプロジェクトで選ぶ。共有MCPの個別取得ではリポジトリも必要となる。AI履歴の条件・ページ指定と既定件数は両入口で共用し、結果は現在認可されたリポジトリに限る。

Task詳細・試行詳細・Objective進捗の公開スキーマは `transport/catalog.ts` に置き、OpenAPIとMCPが必要な形を参照する。試行・実行定義・判断の結果と、HTTP専用操作の固定診断は `transport/outcome.ts` が分類する。通信方式ごとの応答処理と現在認可の確認は、引き続き各入口が担当する。

Workbenchが使うメソッドと経路の組は、Expressの登録表を正本とし、Serverの型専用入口から公開する。UIは送信先を組み立てる際にその型を参照する。Workspaceは操作名との対応も照合する。型は認可や起動モードごとの経路の有効性を保証せず、Serverが要求ごとに判断する。Browserの配布物にServerの実行コードは含めない。

作業領域どうしの取り込みは `POST /api/repositories/{repositoryId}/workspaces/{workspaceId}/merge` で受け付ける。パスの作業領域が取り込み先で、本文 `{sourceWorkspaceId, sourceCommit}` で取り込み元とその先端を指定する。DirectとIsolationのどちらも取り込み先・取り込み元にでき、同じ作業領域どうしは400とする。HTTPとMCPのどちらも順番待ちや自動再送をしない。取り込み先と取り込み元の実行枠を確認し、通常のGitマージを一度発行する。競合はGitの途中状態として取り込み先に残し、HTTP 409で返す。応答が不明なら取り込み先のGit履歴と途中状態を確認する。マージ専用の回復記録は作らない。

登録済み作業領域の作成・破棄・マージはHTTPとMCPで同じサービスを使う。これらの書込みと、変更一覧・ファイル差分の読取りでは、応答直前の公開可否を同じ規則で確認する。登録一覧は既存のページング処理を共用する。書込みを明示的に拒否した場合は固定理由だけを返し、操作後に認可を確認できない場合は対象や回復参照を公開しない。HTTPの状態コードとMCPのTool結果への変換、応答取消はそれぞれの通信境界に置く。

アクセス管理は、発行済みの保存領域から正規ディレクトリを返すだけとする。共有Serverの排他は、Serverが共通ロックを直接使って取得・保持・解放する。アクセス管理の短期保存ロックは引き続きアクセス管理が所有する。

正常停止は新規の要求を止め、受付済みの要求、試行、見回りの終了を待ってから待受を閉じ、共有Serverのロックを解放する。送信途中の本文を待ち続けないよう、停止開始時点のHTTP接続は閉じる。停止中の新規接続では既存の `GET`／`HEAD /health` だけに応答し、他の要求は `503` と接続終了で拒否する。待受の予期しない停止を検出した場合は新規の処置を止め、起動プロセスを所有する製品CLIは異常終了する。これを下位資源の回収確認には使わない。ロックを取得できない、実体を照合できない、または終了を確認できずロックが残った場合は、次の共有Serverを起動しない。共有Serverのロックは停止下の明示処置を維持する。

#### 共有モードのGitホスト連携

共有HTTPの実行定義・Workspace・実行の書込みは、リポジトリに対する本人の書込み権限を確認してから本文を読む。この三つも、他の共有書込み経路とMCP HTTPと同じ、本人ごとに同時2件の本文処理枠を使う。満杯なら本文を読む前に `503 request_body_capacity_unavailable` を返して接続を閉じる。実行定義と実行は4 MiB、Workspaceは既存の16 KiBで制限する。権限が確認できない場合は本文を待たず拒否する。受付の許可によって、保存や結果公開時に必要な現在認可・配置の確認を省かない。

ログイン済みの画面は `GET /api/session/git` から有効な連携先のID・ホスト名・表示名・現在のセッションでの連携有無だけを取得する。未ログイン時には一覧を返さず、ログイン済みでもアクセストークンや内部の連携参照は返さない。

Workbench UIの接続・管理操作では、画面がフォーム入力、取消の寿命、受け取った結果の表示を担当し、HTTP要求の経路とJSONの組み立ては `workbench-ui/src/api/` が担当する。ブラウザーの表示状態をServerの認可に代用しない。

明示ログアウトとGitホスト連携解除は、対話資格をCRDD内で直ちに無効にしてから、設定済みの提供元へ個別トークンの失効を要求する。ログアウトと対話資格の期限切れでは、アクセス管理に保存したGitHub連携を維持する。明示連携解除は当該連携の保存上の解除を確認してから外部の個別失効を要求する。監視はアクセス管理の変更通知と定期照会により元の連携の失効を観測する。保存を確認できない場合は503とし、外部失効を発行しない。GitHubでは当該Appの資格で利用者トークンだけを失効させ、Appのインストール資格や認可全体は対象にしない。リダイレクト、自動再送、資格の永続保管は行わない。外部応答が確認できなければ502と固定の結果識別子 `git_host_revocation_unconfirmed` を返し、CRDD内の無効化は取り消さない。同じ連携の解除が進行中ならその結果を待つ。解除対象の対話資格が既になければ200と `git_host_link_absent` を返し、外部失効を確認した204と区別する。ログアウト・Server再起動などで現在のセッションに元の連携への参照がない場合、永続連携を自動で解除しない。受付済み試行の連携を明示解除するには、同じGitHubアカウントへ再連携してから解除する。受付の接続が切れても、既に発行した失効要求は上限5秒まで待ち、切断済みの応答には書き込まない。

起動設定はホストと提供元の識別子で照合する。ログインとGitホストの実装は識別子を `id` に揃え、`defineLoginProvider` と `defineGitHostProvider` で定義する。資格の項目の解釈・検証は提供元に任せる。`GitHostProvider<C>` は資格用の環境変数の接頭辞を宣言できる。設定を検査して得た型 `C` とホスト識別を結合して、ホスト固有の操作を構成する。CLIから共有起動へ渡す際も資格を再び解析しない。画面の登録可否は共有管理の応答で判定し、Gitホスト固有の応答ヘッダーは使わない。

- CRDDへのログインは本人確認、Gitホストへの連携は外部リポジトリの操作に使う。GitホストのアカウントだけでCRDDにログインしたり、利用者や管理者を作成したりしない。
- CLIとライブラリの共有起動はGoogleログイン、共有MCP OAuth、有効なGitホストを必須にする。管理側は共有起動環境の `CRDD_GIT_HOSTS` でホスト・提供元と資格の環境変数名を選ぶ。v0.22の対応は `github.com`／`github` の組だけとする。未設定・空の一覧・未対応ホスト・有効ホストの資格欠測は起動前に拒否する。変更は再起動で反映し、以前のプロセスのセッションは引き継がない。単体起動はこの設定を使わない。
- Gitホストの実装は提供元の種類で引き、起動時に設定したホストと `apiBase` に操作を結び付ける。資格欄 `providerData` の読取り・検査は選択された提供元が担当し、共通側は資格の種類を知らない。共有HTTPとMCPは同じ設定済みホストを使い、設定と保存済み参照の提供元またはホストが異なる場合は資格を送信しない。
- HTTPは `/api/session/git/:hostConnectionId` で設定済みのホストを選ぶ。既定ホストの識別子は提供元名（v0.22では `github`）、他のホストは `提供元.ホスト名` とし、同じ提供元でも衝突しない。`github.com` ではGitHub Appに同一Originの `/api/session/git/github/callback` を登録する。トークンはホストごとの連携領域に置き、画面・MCPクライアント・Coordinatorに返さない。明示解除はそのホストの本人連携だけに作用する。
- リポジトリ登録と内容公開を分ける。対応ホストを有効にした共有起動では、登録を短命の管理セッションを持つ `manager` または `administrator` に限る。Serverはローカル設定に明示された単一HTTPS `origin` を読み、起動時に設定した同じホスト用の本人資格だけで安定した対象IDを確認する。別ホストには資格を送らない。設定された接続先の照合であって、ローカルで変更された内容の由来や安全性の証明ではない。外部照会はアクセス管理の保存ロック外、保存直前のRole・改訂・ディレクトリ・接続先の再照合は既存Writerで行う。アクセス管理にGit履歴・実行能力・資格を渡さない。
- 共有の内容操作は、CRDDで確認した本人と登録済みリポジトリを、Gitホストの現在の実効権限へ結び付ける。CRDDのロール別内容範囲や公開範囲では判定しない。AMは本文を読まずに現在の本人と連携登録の識別子を照合し、Serverは本人の実効権限を確認してから同じ登録・ディレクトリ・接続先を再確認する。Project、Topic、Meetingと実行の内容操作はHTTP／MCPからこの認可を使用する。未登録、非連携、別の実体、確認不能では旧認可やホスト自身の資格へ戻らない。

ログイン提供元の許可と有効なGitホストの指定は別の管理者設定とする。CRDDは事前登録した利用者のみを受け付け、自己登録や自動作成は提供しない。Gitホスト側のアカウントも作成せず、組織のアカウント発行と命名に委ねる。利用者が連携するのは、有効なホスト上の既存アカウントだけとする。

新しい提供元の追加に備えて共通化するのは次の境界とする。検証済みログイン主体は発行元とその主体IDの組でCRDDユーザーに対応付け、メールアドレスの一致では結合しない。Gitホストは提供元・ホスト・安定リポジトリIDを使い、現在の利用者が読み取り・書き込みできるかを観測する。認証の往復・トークン交換・外部権限照会だけを提供元固有の接続側に置く。提供元によらずCRDDの利用者登録・セッション・ロール・現在認可の正本を共有し、MCPクライアント用トークンもGitホスト資格として取り扱わない。

- [GitLab](https://docs.gitlab.com/api/project_members/) はホストとProject IDを識別に使える。上位グループの継承を含む照会はあるが、照会資格から見えない招待元や、自前運用の版・構成差がある。所属が見えないだけで権限なしとせず、本人の実効権限として解釈できる範囲を実接続時に確認する。
- [Bitbucket Cloud](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-workspaces/) は利用者・リポジトリのUUIDを返す。一方、[資格の種類によって権限の照会に制限がある](https://developer.atlassian.com/cloud/bitbucket/rest/)。本人資格なしの監視を安全に実施できると確認するまでは監視非対応とする。Data Centerは別の提供元として扱う。

CRDD Serverのサービスが対象と許可、変更の発行時点を決める。HTTP・MCP・UIはコマンドを組み立てず、失敗時に自動再送しない。ステージと解除は `/api/repositories/{repositoryId}/workspaces/{workspaceId}/staging` の `POST` と `DELETE ?path=…` とし、MCPと同じサービスで指定されたDirectまたはIsolationのインデックスだけを変更する。ファイル本文・コミットは変えず、実行中の作業領域は待たずに拒否する。Git操作の成立条件は[VCの共通ライフサイクル](../version-control/01_Architecture.md#vc-usage-lifecycle)を参照する。

DirectとIsolationは同じ規則で扱い、違いは置き場所だけとする。Directはリポジトリ自身の作業ツリー、Isolationは `.crdd/workspaces/<id>/worktree` の別のWorktreeである。

- ステージ・ステージ解除・コミット・pushは、DirectでもIsolationでも、本人（`principalId`）と登録済みの作業領域の確認（`observeAuthorizedWorkspaceRegistration`）を同じ規則で行う。Task取出しと同じWorkspace実行枠を使い、使用中なら待たずに409を返し、Git書込みを発行しない。別の作業領域が使用中であることだけでは拒否しない。
- 読取りもDirectとIsolationで同じ認可を使う。Directだけの読取りの近道はない。単体では、Objective・Task・試行・判断・作業領域の操作に、読取り・書込みとも、リポジトリのManifest（`.crdd/config/repository-manifest.json`）とローカルGitのメール（`user.email`）が必要である。読取り・書込みとも、Manifestがなければ403 `repository_manifest_missing`、Gitのメールがなければ（Git設定を読めない場合を含む）403 `git_principal_unavailable`、保存先またはManifestを判断できなければ（壊れたManifest等）503 `execution_definition_unavailable` とする。Gitの書込みも同じ前提で拒否するが、作業領域やManifestを確かめられずまだ処置していない場合は503 `workspace_unavailable`、入力形式が不正なら400 `invalid_request` とする。ステージ・解除・コミット・pushは書込み直前に現在の認可を再確認する。処置後の応答直前にも確認し、確認できなければ503 `repository_action_outcome_unconfirmed` として詳細は返さない。操作者は確認したメールとする。

分割WorkのIsolation作成は、既存の基点・未コミット変更の確認を使い、旧Queue IDには結び付けない。表示名をGit作成前に確定し、Gitの作成後に待機行列を公開する。破棄は実行中・受付済みのWorkがないと確認して行う。途中で止まった登録も、[保存設計](../execution-model/03_Repository_Storage.md)に従い対象を照合できる場合は、同じIDへのRESTのDELETEまたはMCPの破棄で片付けられる。破棄の中断後は別プロセスから同じ操作を使う。Workbenchの登録一覧に出るのは公開済みの作業領域だけである。

共有Objectiveの開始・再開は、Gitホスト連携を通した実行先と現在認可を確定できない場合、受け付けず、外部実行にも進まない。CRDDにログイン済みでも、旧資格やリポジトリ登録だけでは代替しない。単体実行先の選択はこの制約の対象外とする。

起動環境の検査と取込み後の削除は `cli/environment.ts` が所有する。Gitホストの設定は `git-host/configuration.ts` で一度検証し、資格を列挙できない構成として起動処理に直接渡す。起動処理は検証済み設定からServerごとの接続・観測状態を作る。ブラウザー受付は提供元固有の実装を参照せず、`git-host/host.ts` が所有する開始・取消・完了の契約を使う。Gitホスト側で観測した権限は、アクセス管理が確認するCRDD内の現在認可に代わらない。公開する操作・URL・支援するホストの集合はこの分割で変更しない。

```text
現在の接続資格・Repository認可
  ├─ Taskを実行する
  │    → EMのProject／Queue／Workspaceと保存配置を確認
  │    → 実行候補だけ渡す → CoordinatorがLease内で実体を確認
  ├─ 作成・廃棄・作業領域どうしの取り込み
  │    → 現在状態と期待値を確認 → 既存排他と処置意図
  │    → VCで処置・読戻し → EMへ結果を保存
  └─ Repositoryを明示操作する
       → Stage／Unstage／Commit／Pushの一操作をVCへ委譲
       → 技術結果を返す（成功とは別に観測不能・発行済みを保持）

表示だけ → 認可済み対象を観測 → Tree・選択差分を返す
改名だけ → Rootと権限を確認 → EMへ名称を保存
```

- `service/workspace.ts` は作業領域の選択・寿命と、複数の作業領域の実行枠を固定順で取る処理を所有する。実行候補の引渡しにGit確認を重ねず、作成時も了承されていない未コミット変更は引き継がない。部分処置は同じ対象へ再入場する。
- `service/git.ts` は作業領域どうしの取り込み・上流の取得・プルと、作業領域のGit操作の要求の読取り・名義・結果の写しを、`service/submodule.ts` は子（サブモジュール）の一覧・展開・追加・版の切替え・外す・取得を所有する。
- `service/repository.ts` は明示されたGit操作を配送する。共有のコミットには連携で確認した本人の名義を使い、共有の送信には本人のGitホスト資格を使う。単体ではローカルのGit設定を使い、送信先・Refを明示確認する。
- ファイルツリーと選択ファイルの差分は別の読取りで扱う。ステージ差分は選択ファイルだけをGitに指定し、全ファイルの変更一覧を先に計算しない。別要求への観測結果の持ち越し、採用・廃棄・Push後の読戻しの省略はしない。

<a id="workbench-ui-http-contract"></a>

### ブラウザとHTTPの接続

`workbench-ui` は同一Originへ明示操作を送り、接続資格の変更後に旧応答を採用しない。通信取消や失敗によって保存操作を自動再送しない。表示と画面内の要求管理はUI、認証・認可と保存操作の受付は `crdd-server` が所有する。WorkbenchのReact依存は、HTTPサーバーの実行時依存ではない。

両パッケージの依存を導入し、`npm --prefix 40_Develop/workbench-ui run build` で生成するBundleを `npm --prefix 40_Develop/crdd-server start` から配信する。後者は起動前にもUIをビルドする。既存の起動引数、URL、資格の取扱いは変更しない。

## 検証HTTPの時刻と終了確認

検証Toolの`completedAt`は子Process、`closedAt`は親がclose待機後に採取する壁時計である。表示値は補正せず保持し、親子の数値の大小を処理順序の保証に使わない。利用先は計測snapshot／summaryであり、Taskの成功・Recovery・Cleanupを判定しない。固定Schemaと正整数検査、子Process内の既存時刻相関は維持する。

終了確認の正本は、既存HTTP子の結果frameと実`close`の共同確認である。[Node.js 24.19の契約](https://nodejs.org/download/release/v24.19.0/docs/api/child_process.html#event-close)に従い、frame到達だけで返却せず、Processと標準入出力の終了後の通知を待つ。親子の共通時計・補正値・新fieldは追加しない。検証ではframe到達済みのclose遅延、親時計の逆転、重複closeを与え、close前の返却・計測通知0、close後の各一回と元値保持を外側から照合する。

## 検証Toolの開発Source観測接続

Server経由のTask・Workspaceの開発検証は、[Coordinatorの固定ソース範囲](../coordinator/01_Architecture.md)にServer自身を加え、`crdd-server/development-source-snapshot` で内容・実体を前後照合する。追加範囲を指定するのはServer側の検証だけであり、Coordinator単体の計測・試験はServerを必要としない。異なる版の照合値を使い回さず、過去の記録を変更しない。入口の実CLI拒否や合成ソースによる検証を、実AI・Dockerの成功には換算しない。

作業領域の手動検証は、[ソース照合の共通処理](../../../40_Develop/crdd-server/tests/support/verification-source.ts)からGitの改訂を取得する。実装と異なるチェックアウトの改訂は採用せず、試行結果の集計から独立して判定する。

## 単発依頼IDの搬送と結果欠測

## AMとモデルの接続試験Owner — 2026-11-14

実行定義の結合試験は、実際の認可結果を分割保存の初回Task作成・再読取りへ接続する。管理の結合試験は、アクセス管理の許可集合から文書モデルの実本文を読み、本文版を中立SourceとPortfolioへ保持する。両試験は実Writer／Readerを使い、アクセス管理単独の権限・失効・対象差の拒否試験とは区別する。

## AI履歴ReaderのSource接続検査 — 2026-11-14

AI履歴ReaderがCoordinator公開Rootに直接接続することは `execution-activity-source` の試験で確認する（配布MCPから統合Serverを経てAI履歴Readerへ至る接続は `execution-activity-adapter` が確認する）。PRL-IT-012の接続先を変えず、読取りだけの確認は実HTTP・認可・取消・Reader終了の検証と区別する。

<a id="summary-observation-owner"></a>

## 診断表示用の説明文観測の撤去 — 2026-12-12

Serverの説明文観測（`tests/support/task-summary-observation.ts`）と、それを使う診断表示（`verify-workspace-summary`）・専用の二試験は撤去した。AI Adapter内部の解析を試験側で再実行しており、作業役の説明文は公開の解析結果に含まれないため、下流の内部への依存なしに残せなかった。「作業役・レビュー役の出力が正式な解析入口へ届く」ことは、Executorの試験（`executor/tests/unit/task-summary-delivery.contract.test.ts`）で公開入口を観測して確認する。説明文を人間の端末に表示する診断は現在提供しない。

## 3モデル分離への接続 — 2026-11-12

Workbenchはdocument-model／execution-model／configuration-modelの公開操作を必要な役割で別々に利用し、画面用の結合は自身が行う。AM RootはAM型を直接搬送する。文書読取りの期待値はManifestから3Identityへ投影し、保持設定を通常Queryの常時ガードにしない。共通JSON／Snapshot／汎用Root Helperを旧DMから取得せず、既存の入力・保存Ownerへ必要分を局所化する。

移管後の限定回帰・独立確認は実施中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。保存Schema・Path・Lock・既存の公開失敗情報を変更したとは扱わない。

## AI編集検証とHTTP検証の分離 — 2026-10-30

実AI編集ToolのTask完了待機とWorkspace操作を既存Coordinator Package APIへ直結し、Workbench Server起動・画面全体GET・定期HTTP照会を外す。実行終了後はDomain正本の同Request状態と照合する。画面情報の取得失敗を実AIの実行失敗へ読み替えない。HTTP受付・表示・取消の非AI結合試験は維持し、Browser向けHTTPや製品UIの契約は変更しない。一時回答本文は元Ownerが所有し、Domainへ追加永続化しない。実AI E2Eの結果をWorkbench HTTPの成立根拠に使わず、既知の受信前待機・event loop停止は独立した未解決故障として保持する。

## 検証HTTPの受信前待機の観測 — 2026-10-29

検証専用Clientは一要求の`requestCreatedAt`と`headersSendingAt`を既存時刻へ加える。[Undiciの診断契約](https://undici.nodejs.org/api/DiagnosticsChannel)に従い、前者は要求object生成、後者はsocketへの最初のbyte書込み直前であり、送達・Server受理の証明ではない。同じrequest objectだけを相関に用い、本文・Header・socket・URLを診断結果へ複製しない。欠測を0へ補完せずnullで保持し、専用Processの終了と購読解除を維持する。

Serverを所有する検証Processは、100msの短命Timerで最も大きい一回の遅延区間`expectedAt/observedAt/delayMs`だけを保持する。これはevent loopの処理機会が遅れた観測であり、同期I/O・CPU・OSスケジューリング等の原因判定ではない。時刻未採取はnull、観測終了でTimerを解除し、製品Serverへ常駐監視を追加しない。Client送出直前・Server受信・Owner処理・応答と区間を照合し、最悪Timer区間が一致しないだけで他の停止不存在を推定しない。HTTP15秒／Workspace60秒、取消・元結果・資源回収は変更しない。

## Core定義の直接操作と任意Automation — 2026-10-28

分割した実行定義はリポジトリ直下で扱う。作成の応答はサーバー採番のUUIDを返す。 `PATCH` の `title` は `definition` と独立して変更でき、定義照合や成果受入を変えない。ObjectiveとTaskの削除は、それぞれ `DELETE …/objectives/{objectiveId}`、`DELETE …/tasks/{taskId}` で本文を受け付けない。成功は `200` と対象ID、使用中は `409`、可否または結果が不明なら `503` を返す。旧Milestone配下の削除は提供しない。変更要求は同一オリジンで受け付け、対象と操作はURLとメソッドで指定する。単体で操作できるのは起動リポジトリだけである。共有は本人のGitホスト実効権限を読み取り・書き込み別に照合し、GitHubではAppの権限も確認する。保存や公開の成否が不明なときは自動再送しない。

Task作成の応答が届かない場合は、作り直す前に一覧を確認する。サーバーがすでに公開したTaskは残るため、再作成すると別のTaskになる。中断した所属Taskの未公開分の扱いは[保存設計](../execution-model/03_Repository_Storage.md)に従う。

Objectiveを削除する場合は、そのObjectiveに所属するすべてのTaskと試行を同じ操作で削除する。Workbenchでは削除対象と、所属Taskも削除されることを明示して確認する。別Objectiveの依存、未完了の試行、未閉鎖の判断、未解決の回復がある場合は削除前に拒否する。中断後も `DELETE /api/repositories/{repositoryId}/objectives/{objectiveId}` を本文なしで使う。対象が削除中なら残りを削除し、対象が存在しなければ404を返す。作成のたびに新しいUUIDを採番し、削除済みのIDを指定して再登録する入口はない。Workbenchは再開を改めて確認し、自動再送しない。AI実行、判断承認、待ち行列への投入、文書計画の同期は行わない。HTTPの本文上限は保存容量とは別に、分割定義は4 MiB、作業領域の登録は16 KiBとする。

所属Taskの単独削除は、既存の `DELETE …/tasks/{taskId}` と `crdd.delete_task` の共通処理で行う。調停や未完了試行に使われている場合は競合、別Taskが依存している場合は `definition_referenced` とし、HTTPではいずれも409を返す。Taskを消した後に索引の更新が中断した場合は、自動再送せず、再取得してから同じ削除操作で整理できる。

削除の応答が届かなかった場合、WorkbenchはObjective一覧を読み直す。削除中の行は `objectiveId`、`title`、`deleting: true` を、現在の書込み権限を確認できた利用側に返す。読取りだけの利用側にはその行を出さない。続行の確認画面は最新の一覧から得た表示名とUUIDを示す。削除後に同じ表示名で作成しても別のUUIDになり、元の削除要求は新しいObjectiveを指さない。

分割定義の操作は、対象解決後にServerが実行モデルまたはCoordinatorの定義操作へ渡す。定義の読み書きだけでは試行・待ち行列への登録やAI起動を行わない。実行の状態は保存したTask IDと試行IDで照会する。`--docs` のWorkbenchではAI実行を構成しない。

分割Work定義を使う操作は対象リポジトリ直下に置く。ProjectやMilestoneは経路の親リソースにしない。Milestoneとの任意の紐付け・一覧の絞り込みは後述する。分割保存の経路は単一保存を読み書きせず、未準備や両方式がある場合も自動で切り替えない。

| HTTP（リポジトリ配下） | 処理と応答 |
|---|---|
| `GET /workspaces`、同HEAD | 登録済みWorkspaceのIDと表示名をIDの昇順で返す。既定20、最大50件で、継続には直前ページの最後のIDを指定する。現行保存がまだなければ、何も書かずDirectだけ（`[{"workspaceId":"direct","name":"Direct"}]`）を200で返す。現行の初期化が未確定または観測不能なら503。正式な待機行列を公開していない作業領域と破棄中の作業領域は一覧に含めず、Worktreeの稼働状態も返さない |
| `POST /workspaces` | 独立作業領域のID・表示名・基点のブランチとコミットを指定する。表示名は前後の空白と制御文字を含まない1〜128文字とする。本文は16KiBまで。定義がなくても、認可・入力・Gitの基点を確認した後に必要な保存先を準備できる。Git作成と登録の確定後に201。必要な準備が不明ならWorktreeを作らず、503に確認できた回復参照を添える。同じIDが破棄中か、未コミット変更を引き継がないことに未同意の場合は409 |
| `DELETE /workspaces/{workspaceId}` | 本文なしで独立作業領域を破棄し、確定後に200。未コミット変更も消える。不存在は404、待機・実行中または調停中は409。Directへの破棄要求は拒否し、リポジトリの作業ツリーや変更を削除しない |
| `GET /workspaces/{workspaceId}`、同HEAD | Direct・IsolationのIDと表示名を返す。Gitの状態や待機行列は読まない |
| `PATCH /workspaces/{workspaceId}` | `{ "name": "…" }` でDirect・Isolationの表示名だけを変更する。実行枠が使用中または破棄中なら409 |
| `GET /workspaces/{workspaceId}/changes`、同HEAD | Direct・Isolationとも、コミット済み・ステージ済み・未ステージ・未追跡のファイルを分けて返す。Isolationは正本との共通祖先、Directは自身のHEADを基準とするためコミット済みの一覧は空になる |
| `GET /workspaces/{workspaceId}/files?path=…`、同HEAD | ツリーと同じGit列挙にあるファイルから、現在の本文を取得する。MCPは `crdd.get_workspace_file`。本文取得に独自の容量上限は設けない。選択した作業領域への現在の読取り権限が必要で、`.git`・`.crdd`、リンク先、機密を含む本文は公開しない |
| `GET /workspaces/{workspaceId}/tree?ignored=true`、同HEAD | Gitの標準除外で除外された未追跡ファイルを名前だけで一覧する。`.git`・`.crdd` は内部の名前も一覧しない。通常のツリーと継続カーソルを共用せず、本文読取りの対象にも加えない。MCPは `crdd.get_workspace_tree` に `ignored: true` を指定する |
| `GET・POST /workspaces/{workspaceId}/ignore`、`DELETE /workspaces/{workspaceId}/ignore?path=…`、`GET /workspaces/{workspaceId}/ignore/check`（GETはHEADも提供） | 作業領域直下の `.gitignore` の利用者区画の一覧、行の追加・完全一致削除、Gitによる除外理由の取得。追加は本文 `{pattern}`、削除は本文を持たず `path` にパターン1行を指定する。MCPは `crdd.list_workspace_ignores`、`crdd.add_workspace_ignore`、`crdd.remove_workspace_ignore`、`crdd.check_workspace_ignore`（削除も `pattern`） |
| `GET /workspaces/{workspaceId}/submodules` | 子（サブモジュール）の一覧。読取りだけ。200で `{status:"available", head, submodules:[{path, gitlink, head, state}], uncommitted:[{path, name, change}]}` を返す。子の `head` はHEADがなければnull、`state` は `expanded`・`different`・`unexpanded`・`fetch_required`。`uncommitted` は未コミットの子の追加・削除（`name` は宣言名かnull、`change` は `added`・`deleted`）。MCPは `crdd.list_workspace_submodules` |
| `POST /workspaces/{workspaceId}/submodules/expand` | 本文 `{"path":"<子の相対パス>"}`（このフィールドだけ）で、指定した子1件を手元のコピーから記録された版へ展開する。200で `{status:"completed", path}`。同じ要求の繰り返しは同じ結果になる。通信・ステージ・コミットはしない。MCPは `crdd.expand_workspace_submodule` |
| `POST /workspaces/{workspaceId}/submodules` | 本文 `{path, url, revision, name?}` で子を追加する。`revision` は完全なコミットIDかリモートのブランチ名。外部と通信し得る。既存の子（残骸を含む）と名前・パスが同じか包含する場合は409 `workspace_submodule_conflict` で、衝突した子を `details: {name, path}` に返す（`path` は手元のコピーだけの場合null）。MCPは `crdd.add_workspace_submodule` |
| `PATCH /workspaces/{workspaceId}/submodules?path=…` | `path` に子の相対パスを指定し、本文は `{revision}` だけで版を切り替える。版が手元になければ取得する。MCPは `crdd.update_workspace_submodule`（`path` と `revision`） |
| `DELETE /workspaces/{workspaceId}/submodules?path=…` | 本文を使わず、`path` に指定した相対パスの現役の子を外す。未コミットの変更がないことを確かめてから、子の作業ツリー、その作業領域の手元のコピー、`.gitmodules` の節（Directでは `.git/config` の登録も）を消す。親のIndexは変えない（gitlinkの削除は利用者のステージで確定する）。途中で止まっても同じ要求で続きから行う。通信しない。MCPは `crdd.delete_workspace_submodule`（`path`） |
| `POST /workspaces/{workspaceId}/submodules/fetch` | 本文 `{path}` で子の記録された版をDirectの手元のコピーへ取得する。展開はしない。MCPは `crdd.fetch_workspace_submodule` |

除外パターンの変更は現在の書込み権限とステージ・コミットと同じ作業領域の排他を使う。ファイル全体に独自の容量上限は設けず、管理区画がないファイルは変更せず `workspace_ignore_unmanaged` を返す。標準区画や保護領域（`.git`・`.crdd`・`.crdd-tmp`。大文字小文字を区別しない）の除外を解除する否定行は追加できず、`workspace_ignore_protected_path` を返す。`check` は Git が返した該当行のパターン・区画・行番号、親フォルダーによる除外を返す。別の `.gitignore` や Git 設定の規則が原因の場合、ルートの管理区画ではないため区画は `null` とする。既知の機密情報を含むパターンは追加・公開せず、既存の機密行を完全一致で削除することはできる。

ステージは同じ排他の下で選択範囲の本文を検査する。既知の機密情報を見つけたら `prepare_secret_detected` と拒否したリポジトリ相対パスを返し、選択範囲を一切ステージしない。コミット・push・ステージ解除は検査しない。この検査は既知の形式だけを対象とし、CRDD外の同時編集やGit操作を隔離する機能ではない。
| `GET /workspaces/{workspaceId}/diff`、同HEAD | `path` と `comparison` を指定する。`staging` はDirect・IsolationでHEADからインデックスまでの差分と、インデックスから作業ツリーまでの差分を分けて返す。未追跡ファイルは状態だけを返す。`working` は現在HEADから作業ツリーまでの正味の差分。`committed` はIsolationと正本の共通祖先からの差分で、Directでは404を返す |
| `GET /workspaces/{workspaceId}/status`、同HEAD | `{repositoryId, workspaceId, changeSet, publicationTarget}` を返す。Workbenchは両IDが選択対象と一致する場合だけ応答を反映する。`changeSet` は四区分のパスだけを持つ。Isolationで上流がなければ未設定とし、Directの公開先で補わない |
| `POST /workspaces/{workspaceId}/merge` | 本文 `{sourceWorkspaceId, sourceCommit}`。パスの作業領域（取り込み先）へ、取り込み元の先端を通常のGitマージで取り込む。競合は取り込み先の作業ツリーに残す。外部と通信しない。MCPは `crdd.merge_workspace` |
| `POST /workspaces/{workspaceId}/fetch` | 本文 `{}`。作業領域のブランチと同名の上流ブランチだけを取得し、200で `{status:"fetched", workspaceId, branch, revision}`。作業ツリーは変えない。MCPは `crdd.fetch_workspace` |
| `POST /workspaces/{workspaceId}/pull` | 本文 `{revisionIdentity}`（利用者が見ていた作業領域のHEAD）。上流を取得してから `/merge` と同じ処理で取り込み、結果も同じ形で返す。MCPは `crdd.pull_workspace` |
| `GET /tasks`、同HEAD | Task ID、表示名、所属ObjectiveのID（未所属は `null`）をTask ID順に返す。既定20、最大50件。次ページでは `continuation` を `cursor` に渡す。定義本文・試行・待機行列は含めない |
| `GET /history`、同HEAD | 操作の履歴を新しい順に返す。`limit` は既定20、最大50。次ページでは `continuation`（`YYYY-MM-DD.<byte位置>`）を `cursor` に渡す。各項目は `entryId`・`occurredAt`・`principalId`・`operation`・`outcome`・`target`（IDだけ）。認可はリポジトリの読取りと同じで、本文・表示名・パス・Gitの出力は返さない。保存先を観測できなければ503。MCPは `crdd.list_history` |
| `POST /tasks`、`POST /objectives` | 認可・入力検査を通過した最初のObjectiveまたは単発Taskの作成は、必要な保存領域も準備する。定義自体が確定してから201、IDと同じ定義の照会先を示す `Location` を返す。呼出側はIDを指定せず、表示名 `title` を指定する。表示名の重複は許容し、所属の衝突は409 |
| `GET /tasks/{taskId}`、`GET /objectives/{objectiveId}`、各HEAD | 確定済みの表示名、定義、所属または依存関係を返す。途中ファイルしかなければ404、正本の破損・観測不能は503。Objectiveの調停の操作を確かめられない場合は、定義だけを返して操作を案内しない。Attempt・実行・回復状態は含まない |
| `GET /tasks/{taskId}/attempts/{attemptId}`、同HEAD | Taskの確定ファイルにある対象Attemptの状態と実行先Workspace IDを返す。終端では結果も返す。確定版に対象がなければ404、確定版の破損・観測不能は503。途中ファイル・Queueを読まず、実行先へ問い合わせない。共有では読取り前にGitホストで現在の権限を照会し、明示拒否は403、観測不能は503。起動せず失敗で閉じた試行は `failureReason` を返す。待機中の試行には、照会時に待機行列・所有Objective・実行枠から求めた待機の理由を `waitingReason` として添える（保存しない） |
| `POST /tasks/{taskId}/attempts/{attemptId}/cancel` | 空のJSON `{}` で、待機中又は停止確認済みの同じ単発試行を取り消した場合は200。現在実行中の試行（Objective配下を含む）へ通知した場合は202。待機中のObjective配下の試行、取消先を確認できない引渡し済み試行、他の結果で終端、処置競合は409。観測不能は503 |

単体は起動先とManifest、共有は本人セッションと対象の読取り・書込み権限を区別して、処置前と応答前に照合する。書込みは受信前に認可し、同一オリジンのJSONを通常は4MiBまで、作業領域の新規登録は16KiBまで受け付ける。既存の機密検査を作成と照会に適用するが、外部モデルを起動しない。処置不明のエラーに定義・内部パス・ロックの元参照は含めない。現在認可が残る場合だけ、保存記録の照会に使う非権限の `recoveryId` を返すことがある。

定義・判断・作業領域の操作は、Serverが解決した対象に結び付く読取り・書込みの認可を共用する。保存先と主体をまとめる処理は権限を発行せず、現在認可はそれぞれ `authorizeWorkRead`／`authorizeWorkWrite` が確認する。操作名とProject／Milestoneを再指定する旧認可は持ち回らない。

Objectiveの個別取得・進捗、Taskの個別取得、個別・最新の試行取得は、案内できる操作を `availableActions` に含める。Objectiveの個別取得は機密チェック済みの定義と同じ保存断面から案内を作り、進捗と同じ判定を使う。調停の一時停止・終了と、保存済み単発試行の取消は実行モデルで判定し、調停の一時停止・終了・再開の公開する結果の形はCoordinatorが返す。実行中の取消は、同じリポジトリの実体・試行に属する現在の実行をサーバーが確認できた場合だけ案内する。開始者本人に限らず、書込みの案内を受ける利用者（リポジトリの書込み権限者）へ案内する（D-R7）。書込み不可の利用者には空配列を返す。案内は操作時の認可・状態確認を代替しない。

TaskとObjectiveでは、同じ更新入口の `title` だけを送る操作を `rename`、`definition` を含む操作を `update` として別々に案内する。試行・調停が本文を使用中でも、共通の書込み条件を満たせば改名は案内する。削除は、所属・依存、判断、未完了の試行と回復記録を削除の前提確認と同じ処理で観測できた場合だけ案内する。定義の操作を判断するための保存・回復処置は照会から行わない。Workbenchはこれらのボタンを進捗ラベルから推測せず、対応する操作名を受け取った場合だけ表示する。

Objectiveの進捗に含まれる試行でも、現在取消可能な実行を照合できた場合だけ、試行の `availableActions` に `cancel` を載せる。Workbenchは保存上の実行中状態だけでは取消ボタンを表示しない。

Taskの個別取得の `availableActions` にある `start` は、新しい試行の案内である。未完了試行がある、所属Objectiveが調停中である、保存状態が確かめられない、または実行を引き継ぐ機能が未構成の場合は `start` を案内しない。待機中の試行の取得結果は取消だけを案内する。いずれも受付の予約ではない。開始要求は選択された作業領域・認可・現在の状態を改めて確認し、その時点で新しい試行を受け付けるかを決める。

試行の取得結果には、同じ試行を引き渡し直す操作を案内しない。待機中の試行はServerの作業領域ごとの取り出し役（受付済みの試行を順に起動するServerの処理）が起動し、待機中に案内する操作は取消だけである。

Taskの個別・最新試行とObjectiveの進捗は、認可済み照会の際に、引渡し元プロセスの消失を確認できれば、`state: "dispatching"` と `executionObservation: "interrupted"` を返す。公開するのは保存先・試行・起動世代が観測前後で一致する場合だけとし、PIDや時刻は返さない。中断を検出した試行の取消・再開や、同じ調停の継続は案内しない。これは試行の終端や資源の回収を示さず、別ホストや観測不能は中断としない。

回収中は `executionObservation: "recovering"`、自動回収を確認できない場合は `"unconfirmed"` を返す。後者では、元の起動の技術記録を現在認可の下で照合できた場合だけ、処置権限を持たない `recoveryId` を返す。RESTとMCPは試行照会・Objective進捗とも、現在認可と操作案内を確認した後、読んだ記録の正規名・実体・確定本文を再照合する。変化や途中版があれば回復参照だけを外す。元の試行の中断を確定した後は `state: "terminal"` と `outcome: "interrupted"` を返す。自動回収では外部送信や書込みの有無が不明であることを `executionEffects: "unknown"` で区別する。Workbenchは単発でもObjective配下でも[次に取る行動](../../../04_UI/06_Current_Interface_Reference.md)を表示し、操作を発行しない。

実際に処置するServerを元の回収世代に保存する。別の巡回は、保存した担当がまだ元の待受を使っているか不明な間は処置せず、接続拒否か同じ待受の自己保持を確認した場合だけ担当を比較更新する。元の長期ロックの照合、資源の回収、解放の証拠は[分割保存の契約](../execution-model/03_Repository_Storage.md#分割保存)に従う。

Serverの待受開始後に、照会やログインを待たずに最初の見回りを行い、前回の終了から1分後に次を始める。巡回対象の照合は `service/scope.ts` が所有する。単体は起動時のリポジトリだけを対象とする。共有は起動設定で許可され、登録時に確認した実体とOriginが現在も一致するリポジトリだけを対象とする。照合値がない既存登録は巡回せず、認可済み照会に限り元プロセスを観測する。見回りは各作業領域の取り出し役も起こし、待機中の先頭を評価させる。見回りの照合・回収には、Gitホストへの問い合わせや利用者の資格を使わない。取り出し役が行う開始者の判定は、下記の試行の受付に従う。

処置を知らない `service/timer.ts` が重複開始を防ぎ、終了時は新しい周期を予約せず進行中の処置を待つ。 `service/cycle.ts` の見回りでは、現在の対象ごとに整理・観測の順で進め、整理の失敗は他の対象や読取り観測を止めない。巡回の観測処理自体が例外で中断した場合は、その周期の中断結果を公開せず、残りの整理は続ける。個別のPIDの照会が失敗した場合は、そのプロセスだけを観測不能としてほかの観測を続ける。技術記録の整理は起動済みServerだけが実行モデルの[保持契約](../execution-model/03_Repository_Storage.md)に従って行う。保持日数は対象のリポジトリの `coordinator.json` の `technicalRecordRetentionDays`（設定ファイルがあれば必須、なければ14日）を、構成モデルで巡回のたびに読んで渡す。起動時の値を使い回さず、読めない・欠けている・不正な場合は削除させない。期限が過ぎた確定記録だけを対象とし、CLIやAPI要求に整理の権限は渡さない。Windowsでは同じ見回りで `service/attempt.ts` が引渡し済みのTaskを短期ロックなしで読み取る。同じホスト・OS起動・PID・プロセス生成時刻を持つ試行のOS照会は、一巡回につき一度とする。

登録の途中保存・変更、保存先の置換、観測不能では対象の処置または公開を止める。見回りは同一ホストに限って（元Serverの判定も `service/cycle.ts` が行う）、記録された実待受への直接接続が拒否された場合、または別インスタンスの元待受のアドレスを自分が現在保持する場合だけを回収候補とする。接続成立時は応答を読まず、待受の観測は回収権限にしない。照会は同じ保存先・試行・起動世代を照合し、ホスト・インスタンス・回収世代を公開しない。回収の書込みと確定は[実行モデルの契約](../execution-model/03_Repository_Storage.md)に従う。見回りの回収は別の試行を取り消さない。試行の起動は取り出し役の評価だけが行う。Server終了時は新しい処置を止め、処置・観測の終了を待ってから共有Serverの排他を解放する。

作業領域登録の変更でも同じ現在認可を使い、旧Queue IDは受け取らない。RESTの結果不明は503で、MCPの拒否・結果不明は同じ理由コードのTool失敗で表す。自動で再送・巻き戻しを行わない。Workbenchの登録パネルはこのREST経路を使い、処置後は登録一覧を読み直す。

`DELETE …/workspaces/{workspaceId}` は、同じ対象を明示的に再送すると中断した破棄の残りを片付ける。別の作業ツリーが専用ブランチを使用中、または対象の外にあるファイルは削除しない。使用中など破棄を断った場合は409、観測できなければ503。Workbenchの「破棄を再試行」も同じDELETEを使う。残存ロックの回収は別の操作とする。

登録済み作業領域の差分は、旧保存の基点や旧Queueを読まない。作業領域とGitの実体を観測の前後で照合し、共通祖先が一つに定まらない場合や破棄途中は不明として扱う。コミット済みとステージ済みの一覧には観測した同じ固定HEADを使う。未コミットのファイル差分はHEADから作業ツリーまでの正味であり、ステージ済みと未ステージの変更が相殺すれば差分は空になる。差分の経路は未追跡ファイルの本文を返さない。Gitのツリーに載る本文は専用の `/files` で読み取る。MCPは同じ読取り処理を使用し、Workbenchは一覧時のHEADと基点に合う差分だけを表示する。

作業領域どうしの取り込み（`/merge`）とプル（`/pull`）は、取り込み先と取り込み元（プルでは取得した上流の先端）を通常のGitマージで一度だけ取り込む。事前シミュレーション、マージの待ち行列、専用の回復記録は持たない。マージコミットの作成者とコミッターは、共有では連携した本人、単体ではローカルのGit設定の名義とし、確認できなければ403 `git_commit_identity_unavailable` で取り込まない。成功は200で `{status:"merged"|"already_integrated", workspaceId, head}` を返し、`/merge` では `sourceWorkspaceId`・`sourceCommit` も返す。gitlinkが変わり、新しい版へ追従しなかった子がある場合は、`merged` の応答に `staleSubmodules`（子の相対パスの配列）を付ける。プルでは、追従する子のうち手元にない版を同じ資格で自動取得してから追従させ、取得できなかった子を `staleSubmodules` に含める。取り込みで宣言から外れた子は、追従・取得より先に[整理](../version-control/01_Architecture.md#workspace-submodule-retire)し、該当があれば `retiredSubmodules: [{name, path, result}]`（`result` は `removed`・`kept_uncommitted`・`kept_in_use`・`kept_unobservable`・`kept_unauthorized`・`removal_unconfirmed`）を付ける。取り込み自体は成功のままとする。競合で止まった場合は整理しない。コミット（`POST …/commits`、`crdd.commit_workspace`）も、成功後に同じ整理を行い、該当があれば応答に `retiredSubmodules` を付ける。Workbenchは `staleSubmodules`・`retiredSubmodules` の子を通知に表示する。

上流の取得・プル・子の追加・版の切替え・子の取得は外部と通信し得るため、ステージ・コミット・pushと同じGit書込み経路（Origin・操作トークン・JSON）で受け付ける。取り込みと子を外す操作は通信しない。共有では、要求ごとに本人の取得資格を受け入れる。取得・プルも作業領域を書き換える操作として、Gitホストでの本人の書込み権限を要求する（2026-12-11の判断H6。読取り権限だけの共同作業者は取得・プルできない）。取得資格は登録済みoriginのHTTPS URLと、連携済みホストの厳密なHTTPS URL（ポート・利用者情報・クエリ・断片なし）だけを受け、取得のたびに宛先・現在の認可・連携の資格を確かめてから本人のトークンを渡す。単体では、ManifestとGitのメールを本文を読む前に確認し（欠ければ403）、ローカルのGit設定で通信する。 RESTのGit書込みの認可には、作業領域の取り込みやローカルのGit変更も含め、当該要求の切断・取消と待受の現在性を結び付ける。待機後、Gitへの配送直前と結果公開前にも確認する。切断から発行済み処置の取消・巻戻しを推定しない。URL・通信方式・入力待ちの抑止の規則は[Version Controlの取得](../version-control/01_Architecture.md#workspace-retrieval)に従う。Gitの期限は1回の取得ごとに120秒で、取得中は同期実行のためServerの応答が止まる。

子（サブモジュール）の一覧・手動の展開・追加・版の切替え・外す・取得は、DirectとIsolationで同じ規則・同じ結果とする。規則は[Version Controlの子の規則](../version-control/01_Architecture.md#workspace-submodule-rules)と[子の操作](../version-control/01_Architecture.md#workspace-submodule-changes)に従う。どの操作もステージ・コミットしない。手元のコピーを片付ける専用の操作はない（判断H1で撤去）。

作業領域のGit操作（取り込み・取得・プル・子の操作・コミット）は、作業領域の既存の書込み排他（`runAuthorizedWorkWorkspaceMutation`）の実行枠だけを使い、新しいロック・回復記録・管理台帳は追加しない。二つの実行枠を取る場合は入れ子にし、固定順（`direct` が先、次にIsolationのUUID昇順）で待たずに取る。どれかが使用中なら409 `workspace_conflict`（`details.reason` は `workspace_busy`）で何も変えない。

| 操作 | 取る実行枠 | 登録の排他（`includeRegistration`） |
|---|---|---|
| 取り込み | 取り込み先と取り込み元 | 取り込み先がDirectの場合だけ、Directの実行枠に続けて取る（宣言から外れた子の整理でDirectの手元のコピーを消し得るため） |
| 上流の取得 | 対象 | 取らない |
| プル、子の追加・版の切替え・取得 | Directと対象（子の手元のコピーはDirectにあるため。対象がDirectなら一つ） | Directの実行枠に続けて取る |
| 子を外す | 対象 | 対象がDirectの場合だけ、Directの実行枠に続けて取る |
| コミット | 対象 | 対象がDirectの場合だけ、Directの実行枠に続けて取る |

Isolationだけを対象にする外す・取り込み・コミットは自分の実行枠だけを取り、他の作業領域の手元のコピーは消さない。

登録の排他は、Isolationの作成・破棄と同じ `workspace-registration` のロックで、Directの手元のコピーを変える操作をIsolationの作成と排他する。Objectiveが保持する作業領域でも、実行中の試行がなければ取り込み・プル・子の切替えを受け付ける。処置の後は、処置した作業領域ごとに取り出し役を起こし、実行枠の空きを待つ待機中の試行を評価させる。書込みの直前ごとと公開の直前に現在の認可を確認し、処置の後に確認できなければ結果を公開せず503 `workspace_outcome_unconfirmed` を返す。

取り込み・取得・プル・子の追加・版の切替え・外す・取得の拒否は、明示表でHTTPの状態に分類する（`transport/outcome.ts`）。表にない理由は既知の拒否として扱わず、結果を確かめられない503で返す。MCPはHTTPと同じ理由を `{status:"blocked"|"unconfirmed", reason}` のTool失敗で返し、表にない拒否はMCPでも `status:"unconfirmed"` とする。Version Controlを呼ぶ前のServer自身の失敗は拒否（blocked）とし、作業領域がなければ404 `workspace_missing`、観測できなければ503 `workspace_unavailable`、操作の読込みに失敗した場合も503 `workspace_unavailable` で返す。理由を結果不明へ置き換えるのはVersion Controlを呼んだ後だけとする。

| HTTP | `error` | 理由（`details.reason`） |
|---|---|---|
| 400 | `invalid_request` | 本文の形式不正、`commit_merge_input_invalid`（同じ作業領域どうしを含む）、`retrieval_input_invalid`、`workspace_submodule_invalid_input` |
| 404 | `resource_not_found` | 対象がない、または対象への書込みが許可されないと確認できた。確認できない場合は503 `workspace_unavailable` とし、処置後の結果不明とも区別する |
| 403 | `retrieval_not_authorized`、`git_commit_identity_unavailable` | 共有の取得資格がない、名義を確認できない |
| 404 | `resource_not_found` | `workspace_missing`、`workspace_submodule_not_found` |
| 409 | `workspace_conflict` | `workspace_busy`、`commit_merge_source_changed`、`commit_merge_target_changed`、`commit_merge_in_progress`、`commit_merge_conflict`、`commit_merge_driver_unsupported`、`commit_merge_worktree_changes`（未コミットの変更とぶつかり、Gitが始める前に止めた）、`retrieval_upstream_not_configured`、`workspace_submodule_conflict`、`workspace_submodule_changed`、`workspace_submodule_declaration_unsupported` |
| 422 | `repository_action_rejected` | `retrieval_url_unsupported`、`retrieval_revision_unavailable`、`retrieval_rejected` |
| 422 | `remote_host_unverified`、`remote_authentication_failed` | 単体のsshでホストを確認できない・認証できない（入力を求めずに失敗した） |
| 503 | `workspace_submodule_unconfirmed` | 子の変更の有無を確かめられない、従来形式の子 |
| 503 | `workspace_unavailable` | `retrieval_target_unavailable`、`workspace_unavailable` |
| 503 | `workspace_outcome_unconfirmed` | `commit_merge_outcome_unknown`、`retrieval_outcome_unknown`、`workspace_submodule_outcome_unknown`、`workspace_result_withheld` と表にない理由 |

子の一覧と手動の展開の理由は次のとおり。

| HTTP | 理由 | 意味 |
|---|---|---|
| 400 | `workspace_submodule_invalid_input`、本文の形式不正は `invalid_request` | 作業領域IDまたは子のパスが不正 |
| 403 | `workspace_submodule_not_authorized` | 現在の読取り権限がない。書込みの対象を拒否できる場合は詳細なしの404 `resource_not_found`、観測不能は503 `workspace_unavailable` |
| 403 | `workspace_submodule_secret_detected` | 一覧に既知の機密情報を含む |
| 404 | `resource_not_found` | 作業領域または指定した子がない。MCPは `{status:"missing"}` |
| 409 | `workspace_submodule_fetch_required` | 記録された版が手元にない |
| 409 | `workspace_submodule_changed` | 版違いの子またはHEADのない子に未コミットの変更・未追跡のファイルがあると確かめ、触らなかった。確かめた場合だけ返す |
| 409 | `workspace_conflict`（`details.reason` は `workspace_busy`） | 作業領域を使用中 |
| 503 | `workspace_submodule_unconfirmed` | 子の状態、子の変更の有無または展開の結果を確認できない。Directで子の `.git` がディレクトリの従来形式の子（版違い・HEADなしとも）と、Directの `.gitmodules`／IndexがHEADと違う場合も含む。変更を確かめられない場合の扱いはDirectとIsolationで同じ。人が子を直す |

Taskの実行試行は `POST …/tasks/{taskId}/attempts` で受け付ける。同じTaskに未完了の試行があれば新しい試行を受け付けず、409の `work_attempt_not_ready`（`details.reason` は `task_in_use`）を返す。受付済みのまま止まった試行は、取り消してから開始し直す。書込み認可と対象作業領域の実体確認を行う。サブモジュールの状態で受け付けられない場合は、409の `details.reason` に `workspace_submodule_uncommitted`（未コミットの子の追加・削除がある。他の子の判定より先）、`workspace_submodule_unexpanded`（未展開の子がある。HEADのない子を含む）、`workspace_submodule_fetch_required`（未展開の子の記録された版が手元になく、権限のある人の取得待ち）を返す。DirectとIsolationで同じ規則であり、版違いの子では止めない。開始の直前に子を展開しない。Objectiveの開始・継続も同じ理由を返す。202と `Location` は待機行列への登録を示し、実行の起動を保証しない。受付後は、Serverの作業領域ごとの取り出し役が先頭を起動する。取り出し役は起動直前に、試行に保存した開始者の現在の権限を判定する（開始者の判定は下表）。判定不能なら記録を変えずに据え置き、失効なら起動前に `start_authorization_lapsed` で閉じる。引渡しの後、起動を確定する前に開始者または作業領域・権限を再確認できない場合は、失効と区別して `start_authorization_unobservable` で閉じる（結果未確定ではなく、失敗で確定している）。引渡しの後に失効とするのは、権限の監視が失効の合図で止まった場合だけである。Serverの再起動後も、起動時と定期の見回りで同じ先頭を評価する。再起動後も、単体・共有とも下表の現在の権限を判定する。待機中の試行には、照会時に求めた待機の理由を `waitingReason` として添える（下表）。この値は保存しない。保存先を使えない場合は受付済みのまま照会が503となる。それ以外は起動せず `failed` で終端し、受付時と同じ理由コード、又は `workspace_changed`、`start_authorization_lapsed`、`start_authorization_unobservable`、`work_execution_plan_unavailable`、Docker開始の理由等を `failureReason` に保存する。開始した利用者の権限が失効した場合は、起動を引き継いだServerの所有の下で閉じる。引渡しの前に保存先の権限まで失った場合は閉じずに受付済みのまま残し、引渡しの後なら記録を閉じても、失効した呼出元へは結果を返さない。結果を返さずに閉じた場合、同じ作業領域の次の先頭は次のきっかけか見回り（前の巡回の終了から1分後）まで評価されない。状態照会はTaskを正本とし、応答不明時の `GET …/attempts/latest` でも待機行列や旧形式へフォールバックしない。MCPはHTTPと同じ操作を提供する。ツール名は `crdd.start_work_attempt`、対応するOpenAPIの `operationId` は `startWorkAttempt` とし、操作の入口や入力はこの命名では変えない。

| 開始者 | 許可 | 失効（`denied`） | 判定不能（`unknown`） |
|---|---|---|---|
| 単体 | 現在のGitメールを読めて（形式が正しい）、対象のリポジトリと書込み権限も確認できる。開始者のメールとの一致は求めず、試行の名義は保存済みの開始者のまま（D-R7） | 共有の開始者 | Git設定を読めない。メールが未設定・形式不正。対象のリポジトリや書込み権限を確認できない |
| 共有 | アクセス管理の本人・元のGitHub連携・元の登録世代と登録Rootが一致し、GitHub Appの照会で該当アカウントの書込み以上の権限を確認できる | 元の本人・連携・登録の確定した失効、GitHubの読取り以下の権限、単体の開始者 | アクセス管理・対象・GitHub Appの観測不能 |

共有では受付・継続・判断の適用で、対話として認可した本人・対象・GitHub連携の識別子を試行に保存する。資格は保存せず、取り出し役にも保持しない。複数のGitHub連携があっても保存済みの連携だけを評価し、資格更新やログアウト、MCP認可の取消、セッションの期限切れによって既受付の試行を失効させない。対話の各操作は引き続き元のセッション・資格を要求する。明示解除後に同じアカウントを連携し直しても、旧試行の連携は復活しない。リポジトリ登録を解除した場合も、同じID・Root・GitHubリポジトリを再登録して旧試行を認可しない。監視中にGit設定が変わった場合は、保存ロック外でOriginを再照合する。同じOriginには監視を続け、別のOriginを確認したら試行を止め、確認不能なら新しい処置を許可しない。GitHub以外は未対応。

| 待機の理由（`waitingReason`） | 導出の条件（`deriveWorkAttemptWaitingReason`） |
|---|---|
| `attempt_not_next` | 作業領域を別のObjectiveが所有している、又は所有Objectiveの先頭でない。又は、待機行列でこの試行より先に起動できる試行がある |
| `objective_paused` | 作業領域を所有するObjectiveが一時停止中 |
| `workspace_busy` | 先頭だが、引渡し済みの試行がある、又は実行枠が使用中 |
| なし | 先頭ですぐに起動できる（取り出し役の評価を待つ）。待機行列の途中版・登録を確認できないなど、導出できない場合も付けない |

取り出し役の保存I/Oの各段の確認は、リポジトリ直下と `.git` の実体の識別とManifestだけを見る（案1）。`.git` の差替えは検出するが、`.git/config` の破損などの内容の変化は各段では検出せず、引渡しの直前に全体を確認し直して拒否する。起動中の確認の読み直しの削減（案A）は[保存設計](../execution-model/03_Repository_Storage.md#分割保存)に従う。

作業領域、Objective、Task、Topic、Meetingの一覧・個別取得・作成・更新・削除は、同じ動詞と対象を使う。OpenAPIの `operationId` は `listTasks`、`getTask`、`createTask`、`updateTask`、`deleteTask` のような `camelCase`、MCPツール名は `crdd.list_tasks`、`crdd.get_task`、`crdd.create_task`、`crdd.update_task`、`crdd.delete_task` のような `snake_case` とする。作業領域の更新は表示名のみ、削除はIsolationのみで未コミットの変更も消す。既存のリポジトリをServerの管理対象に加える・外す操作は `register`／`unregister` と呼び、リポジトリの作成・削除とは区別する。調停の開始や一時停止はCRUDではないため操作固有の動詞を使う。

分割Objectiveの開始は `POST …/objectives/{objectiveId}/start` と `crdd.start_objective` で受け付ける。開始本文は `workspaceId` のみで、先頭Taskは実行モデルが選ぶ。202の `Location` は先頭Attemptの照会先であり、調停全体の進捗ではない。確定後はServerが元リポジトリの同じ調停を所有し、通信が切れても継続する。起動の判定は取り出し役が保存済みの開始者で行う。共有側は同じ登録先・捕捉したOriginと現在の権限を監視し、単体側は各起動直前に短期保存ロックの外でGit本人を再確認する。未引渡しの同じ先頭だけは、前の調停が停止中などの既知の待機状態から開始できる。

進捗は `GET …/objectives/{objectiveId}/progress` と `crdd.get_objective_progress` で読む。認可済みの呼出元に、調停状態、所属TaskのID・表示名と今回の試行を返す。定義の一覧・詳細・進捗でCoordinatorが公開対象に既知の機密を見つけた場合、値は公開せず、RESTでは403 `definition_not_permitted`、MCPでは同じ理由の `blocked` とする。Serverは進捗の中断観測だけを重ねる。Objectiveの不存在は404、保存途中・競合・読取り不能は503とする。HEADは同じ状態コードで本文を返さない。過去の調停、定義本文、実行世代、成果の達成判定を含めない。ただし、開始待ちの先頭が起動前に失敗して開始前（`idle`）へ戻った場合だけ、各Taskの最後の試行を結果・`failureReason` とともに返し、操作は案内しない。この最後の試行には、以前の調停や単独開始の結果も含まれ得る。回復参照は、中断回収を確認できない今回の試行について、上記の公開条件を満たした非権限の参照だけを含める。

WorkbenchのObjective選択は `GET …/objectives` とHEADを使う。各項目はObjective ID、表示名、調停状態、Workspace IDを持つ。Task・Queue・履歴は読まない。既定20件・最大50件でIDの固定順とし、継続時は直前ページの最後のIDを除いた後続を読む。ページ間の固定Snapshotは保証しない。認可済みの保存先で対象がなければ空の200、未準備・観測不能なら503とする。画面は一覧と選択したObjectiveの進捗から現在状態を描画し、実行履歴は独立して読む。

調停の明示終了は `POST …/objectives/{objectiveId}/end` と `crdd.end_objective` で同じ処置を行う。指定Objectiveの今回の試行をすべて終端済みと確認できた場合だけ作業領域の所有を解放する。進行中・待機中・回復待ちの試行は止めず、Taskの結果や成果受入を変更しない。Workbenchは実行を止める操作と区別し、終了応答の後は最新の進捗を照会する。

AI履歴（`GET …/ai-history`・`GET …/ai-history/{attemptId}`、`crdd.list_ai_history`・`crdd.get_ai_history`）は、試行の段ごとのAI実行の記録と継続位置を返す（詳細は後述のAI履歴の節）。TaskとObjectiveの現在状態は専用の照会を使う。履歴の取得はTaskやWorkspaceの保存配置の確認に依存しない。Objectiveに所属しないTaskの段は `objectiveId: null` とし、Workbenchには「単発Task」と表示する。履歴の欠落や書込み不能は現在の試行状態へ反映しない。

操作の履歴（`GET …/history`、`crdd.list_history`）は、実行モデルが保存する確定した操作の記録であり、AI履歴とは別である。RESTとMCPの共通処理が、定義の作成・改名・更新・削除、試行の受付・取消、調停の開始・一時停止・継続・終了、判断の要求・回答・適用・閉鎖、作業領域の登録・改名・破棄・取り込み、ステージ・解除・コミット・送信、取得・プル、子の操作の確定後に一行を記録する。取り出し役は試行の終端（開始者の名義）、起動前に失敗で閉じた試行と調停の末尾での終了（取り出し役の名義）を記録する。結果は完了（`completed`）、既知の理由での拒否（`rejected`）、取り込みの競合を取り込み先の作業ツリーに残した競合（`conflicted`、拒否と違い作業ツリーは変わっている）、結果を確かめられない未確認（`unconfirmed`、Gitの `unknown` を含む）、試行の終了だけが使う `failed`・`cancelled` に分類する。認可・入力の拒否（取得の認可の拒否を含む）、実行受付に到達する前の拒否（`attempt_dispatch_unavailable`）、対象の不在は記録しない。各行の `principalId` は操作した主体（単体はGitメール由来の主体、共有はCRDDの利用者ID）であり、リポジトリの読取り権限者には他の利用者の行も同じ主体IDのまま返す（隠さない。D-R2）。本文・表示名・パス・URLは記録しない。記録の失敗は操作の結果を変えず、Serverの診断出力へ理由だけを出す。照会は同じProcessで先に受け付けた同じリポジトリの記録を待ってから読む。保存形式は[保存詳細設計](../execution-model/03_Repository_Storage.md#操作の履歴)に従う。

分割保存のTask一覧はリポジトリ直下の `GET …/tasks` とHEADで取得する。返すのはTask ID、表示名、所属ObjectiveのID（所属なしは `null`）、継続位置で、定義本文・実行試行・待機行列は含めない。ページング、現在の読取り認可、未準備・観測不能の扱いはObjective一覧と同じとする。MCPは `crdd.list_tasks` で同じ投影を使う。

Objectiveの作成は表示名と目的・受入条件などの定義を指定し、`taskIds` と `dependencies` は読み取り結果にだけ含める。既存ObjectiveへTaskを追加するときは `objectiveId`、先行する既存Taskがあるときは `requires` を指定する。RESTの作成POSTと対応するMCP Toolで入力と結果の扱いを共用する。

Objective／Taskの一覧・登録・個別取得はMCPにも同じ業務操作として公開する。保存先は最初のObjectiveまたは単発Taskの作成時に準備し、初期化だけの公開操作は持たない。定義の入力項目はOpenAPIとMCPで共用し、保存は同じサービスへ接続する。登録のHTTP 201と `Location` はHTTPの表現であり、MCPも同じ登録済みIDを返す。失敗時は公開可能な同じ競合理由・回復参照を使い、内部のロック参照や、公開直前に認可を失った結果は返さない。

`PATCH …/objectives/{objectiveId}` と `PATCH …/tasks/{taskId}` の本文は `definition` に変更する項目だけを持つ。成功は200とID、定義を使用中の調停・試行がある場合は409と共通の理由 `definition_in_use` を返す。MCPの更新ツールも同じ認可・入力・保存処理を使う。

通信時のサイズ上限は既存のままとする。分割定義のHTTPはJSON本文4MiB、MCPはJSON-RPCのメッセージ全体128KiBが上限であり、同じ定義が両方の通信で同じ大きさまで送れることを意味しない。

Workbenchの単発Task欄は未所属のTaskを選び、`GET …/tasks/{taskId}/attempts/latest` で確認する。開始は新しい試行の受付だけであり、返されたTask・試行IDを `Location` と照合する。待機中の試行は取り出し役が起動し、Workbenchは取消だけを提供する。取消は表示した試行を指定する。応答喪失後は同じ要求を自動再送しない。共有の単発Taskは、Objectiveの調停と同じく、受付で捕捉したOriginを利用する。設定が変わったか観測できない場合は、その処理で別のOriginを読み直して続行しない。現在の認可と権限の監視は別に維持する。

Workbenchの実行目標画面は、開始・一時停止・継続・試行の取消要求に資源別のREST経路を使用する。共有の閲覧画面に書込み操作は表示しない。開始時だけ明示したWorkspaceを送り、それ以外は対象IDをURLへ入れる。画面のボタンは現在観測した候補を示すだけで、権限・対象・終了の最終判定はServerに任せる。既知の受付・拒否と結果不明を分けて表示し、正本を読み直す。対象切替に伴う画面要求の中断は、Serverが受け付けた実行の取消にはならない。

Objectiveの継続は `POST …/objectives/{objectiveId}/resume` と `crdd.resume_objective` に統一する。一時停止からは同じ試行を使い、現在の調停の末尾が失敗・取消・中断で終端確定していれば、同じTaskと作業領域で新しい試行を作る。回収未確認の中断観測だけでは継続しない。HTTPの202にはObjective進捗の `Location` を返し、MCPと同じ受付結果を返す。受付後に応答が不明なら自動で再送せず、進捗で現在の末尾試行を確認する。

再試行を待機行列に登録できた場合は、新しい試行IDを受付結果として返す。その後に配置を確認できない、または引渡しを登録できない場合でも、保存済みの受付を未確定には戻さない。利用者はその試行IDを照会し、同じ依頼を送り直さない。Serverに実行を引き継ぐ管理機能がない場合は、両入口とも保存前の拒否として返す。

一時停止は `POST …/objectives/{objectiveId}/pause`（本文は `{}`）で行う。書込み権限が必要で、引渡し済みのAttemptを取り消さず、Workspaceの論理的所有権も解放しない。調停状態の保存が確認できたときは200で、既に一時停止中なら同じ結果を返す。未開始など調停を所有していない場合は409とし、待機順を変更しない。

取り出し役が後続のTaskを作る段階で開始者の失効を判定した場合は、後続を作らずにObjectiveを一時停止にし、進捗に `pauseReason: "start_authorization_lapsed"` を添える。作業領域の所有権は保持する。本人が継続すれば続きから進み、続けない場合は明示終了で解放する。判定不能なら一時停止にせず据え置く。評価後に別の利用者が継続した場合は、その継続を優先して一時停止にしない。開始前（`idle`）へ戻すと最初のTaskからやり直すため、この経路では使わない。

現在実行中の個別取消は、現在の書込み認可（開始者本人に限らない。D-R7）、同じリポジトリの実体、対象のTask・Attemptおよび起動時の内部参照が揃う場合だけ通知する。調停の先頭を追跡する参照は取消に使わない。取消通知だけで結果を決めず、元試行の回収と終端を確認する。取消終端は後続を開始せず、Objectiveの論理的所有権を解放しない。所有の解放は先述の明示終了で別に行う。Server所有の実行は、単発・調停と単体・共有を問わず、利用者の取消とは別に、Server終了による終端保存の待機終了を通知する。

単発Taskの前回試行が終端済みなら、通常の試行開始では新しい試行を登録する。同じTaskに未完了の試行がある間は `task_in_use` で拒否する。

継続は `POST …/objectives/{objectiveId}/resume`（本文は `{}`）で、書込み権限と保存された調停を確認する。Gitの配置確認を挟んでも、実行モデルが下見で結び付けた元の保存先と末尾を使い、別の実体へ引き渡さない。継続を保存すると調停を実行中へ戻し、一時停止の理由（`pauseReason`）を外し、開始者を継続した本人へ置き換える。後続の試行の起動は取り出し役が行う。202の `Location` は調停の進捗照会先であり、Taskの起動を示さない。保存後は通信が切れても止めない。出力は要求の現在認可を、起動は取り出し役が判定する開始者の現在の権限を使う。取り出し役のないServerや、対象GitHub Appの実行監視が未構成の共有Serverは、単発Taskの試行開始、Objectiveの開始・継続、再開する判断の適用を保存前に `attempt_dispatch_unavailable` で拒否する。取得結果には実行・継続を案内せず、変更・取消・停止は別に現在の権限を判定する。受付済みの試行をAppの照会不能だけで失効させない。Serverの終了は新しい評価を始めず、実行中の評価の終了を待つ。

## Core API接続の目標 — 2026-10-27

作業定義と判断の操作は[実行モデルの公開契約](../execution-model/01_Architecture.md#public-api)へ接続する。定義の読み書きや状態照会だけの要求ではProviderやDockerを起動しない。Serverは確認済みの対象と現在の認可を区別し、Browserに保存権限・生Controller・Host Pathを渡さない。作業領域へのAIによる編集はTask試行で扱い、Workbenchには相談の入口を置かない。現在のHTTP契約と限定確認は上節を参照する。

Objective・Taskの定義、試行、判断の経路・公開名・説明・入力は `transport/catalog.ts` の操作表から得る。HTTPでURLに置く対象IDは、MCPでは引数に置く。最新試行の固定経路は個別試行IDより先に照合する。保存、認可と結果の公開可否は、操作表ではなく既存のサービスと受付が判定する。継続判断の回復IDは、HTTP・MCP共通の最終応答で元の記録を再照合する。記録だけが確認できないときは回復IDを外し、認可失効時は判断IDも公開しない。保存済みの判断や待ち行列は応答処理では変更しない。

Objective・Taskの定義、試行、判断は、成功・失敗の説明とHTTPの応答スキーマも同じ操作行に持つ。OpenAPIはその定義から、受付と確定結果の違い、結果不明時の回復参照、照会のHEADで本文を省く規則を記述する。実行結果そのものの分類や現在認可は、引き続きサービスと受付が担う。

## 検証HTTP子Processの失敗診断

合成編集の検証Toolは、確認済みRepository-local tests内に標準`mkdtempSync`で新品Rootを確保し、固定日付Root・保持済み試験物へ再入場しない。作成後のRoot検査・子Directory作成が不成立の場合も、exact Rootと固定理由をconsole結果へ残し、未確認Rootには書込み・削除を行わない。`--preflight`はAI受付分岐へ入らず、合成編集・現行の作業領域サービス・分割保存・Git統合と回収だけを確認する。直接作業領域の保存はTask定義の作成・削除で準備し、試行や旧保存は作成しない。新しい管理State・Registry・実行Ownerは追加しない。

検証HTTP子への入力はstdinのEOF待ちを使わず、Node標準IPCで一つのJSON文字列だけを送る。子は一件受領後にIPCを切断してから検査・HTTPへ進み、型不正・parse拒否・HTTP失敗でも通信路を残さない。親の256KiB事前検査と子のUTF-8容量再検査、曖昧JSON・閉じたshape・loopback／固定route検査は維持する。親のstdioはstdin ignore・stdout/stderr pipe・ipcを明示し、send例外／callback失敗／channel欠測・送信前切断は既存pipe故障へ接続する。send falseはbackpressureとして再送せず既存監視で待つ。送信後のdisconnect自体を入力受理又はHTTP成功の証明にせず、従来のframeと実closeを共同確認する。Token／Formはargv・env・File・logへ移さず、追加のRuntime子・Worker・Queueを作らない。未到達・子早期終了・取消も既存の有限監視と元子一回の終了要求で扱う。

読取り検証Toolの`httpTiming`は、固定段階（initial／start／observe／cancel／close）とClient／Server／Ownerそれぞれの観測番号、要求開始・headers受信・本文完了・親close処理、Server受信・finish、Owner.observe開始・終了の時刻だけを保持する。512件での収集切詰めとlimit／dropped fieldを撤去し、観測例外だけをobservationFailuresへ計上する。本文・Token・生URLは保持しない。ClientとServerの番号は独立した相関候補で、同一IDの証明ではない。時刻・固定経路・段階と欠測を併せて評価し、未完了・相関候補複数から正常を補完しない。診断購読は対象listenerのloopback portと固定経路に限定し、Client終了後、Server／Task Ownerの終了待ちより先に解除する。snapshotは取得時点であり、解除前に開始したOwner観測の終了時計は後で確定し得る。製品HTTP・Task Lifecycle・期限・認可を変更しない。

編集検証Toolも同じ三境界時計を再利用する。Owner.observe wrapper・Client callback・Server bind・固定段階・購読解除を一組で接続し、最後に既存evidenceの`httpTiming`へ投影する。Workspace操作の時計は従来の別投影を維持し、Task観測と混同しない。欠測・相関候補複数を単一の停止区間へ補完せず、計測の成功を実AI編集又は全体QAの成立へ拡張しない。

検証ToolだけのHTTP子Processは、既存の拒否理由に任意の`clientProcess`診断を添える。値は最初の故障段階、終了値、固定Signal分類、stderrバイト数、終了要求の有無だけとし、生出力・自由な例外文・Tokenは含めない。起動・pipe・出力上限・警告・監視期限の最初の故障は後続通知で上書きしない。Process終了後のframe／失敗frame／応答frameの拒否は別段階にする。

警告だけでも拒否する現行条件、同IDの取消と回復参照は維持する。検証ツールが認める作業領域のGET（`/api/repositories/{repositoryId}/workspaces` の一覧・個別取得・差分）はHTTP上限60秒・親の子Process監視65秒とする。Workbenchのセッション取得 `GET /api/session` はHTTP15秒・親20秒を維持する。子の終了確認2秒は共通で、任意の期限を受け取る公開入力は追加しない。60秒は有限の待機上限であり、あらゆるRepositoryの成功や性能を保証しない。終了要求を終了確認やTask取消成功と同一視せず、Taskの一次結果とHTTP故障を分離する。正常な通信失敗frameの子側診断はそのまま保ち、親Process故障の診断を通信原因へ置換しない。

### リポジトリ別AI選定の設定と保存

技術カタログはAI Adapter、二役割（実行、独立レビュー）の既定値・作業分類・分類別上書きの検査と保存は構成モデルが担う。Coordinatorは試行で実際に使う選定を決める。Serverは選択したリポジトリの `.crdd/config/ai-selection.json` を構成モデルの公開入口から読み、他の設定へフォールバックしない。不在は未設定、観測不能は `blocked` として表示する。初期モデルを自動作成せず、技術カタログの対応宣言から認証・利用上限・実行許可を推定しない。

AI選定は `/api/repositories/{repositoryId}/ai-selection` をGETで照会し、PUTで保存する。PUTは同一Origin・操作トークン付きの閉じたJSONで、対象はURL、操作トークンはヘッダー、本文は設定だけを受け付ける。単体は起動時に確認したリポジトリIDと実行先だけを使う。共有ではマネージャー／管理者の設定管理権限に加え、登録済みの対象への本人の実効権限を要求する。照会には読み取り権限、保存には書き込み権限が必要である。ブラウザーからの共有の保存には、同じ本人の有効な短命管理セッションも必要とする。現在設定の再取得は通常セッションで同一Originへ送信する。待機後・保存処置前後・公開前に既存の対象照合、現在許可と取消を維持する。パスや資格を本文で受け付けず、アクセス管理の保存ロックを設定保存へ持ち越さない。

共有のAI選定はブラウザーセッションで受け付ける。ブラウザーセッションに `Authorization` ヘッダーを併記した要求は拒否する。

AI選定のGETは、同じリポジトリの設定状態 `selection`、技術カタログ `catalog`、追加通信先 `additionalHosts`、現在の保存可否 `canSave` を返す。技術カタログは内容ハッシュと `models` だけを含む本文を返し、形式名や改訂番号は含めない。追加通信先は既存のネットワーク設定を読み、許可済みのホスト名だけを返す。確認できない場合は `null` とし、通信先への接続は行わない。共有の `canSave` は、書込み権限と同じ本人の有効な管理セッションがそろう場合だけ真となる。画面はこの値を使い、PUTは値を認可の証明にせず独立して判定する。公開前の対象と現在認可の再確認、PUTの保存応答は維持する。Workbenchの概要にはこれらの項目を載せない。

有効な設定入力と現在認可を確認した後、ServerがGit除外登録と設定領域の準備を行う。除外結果を確認できない場合は設定を保存せず、現在認可を確認できる応答に限り、元の回復参照と未確認区分を保持する。構成モデルへ渡すのは確認済みの絶対ディレクトリと保存要求であり、Gitの識別値は渡さない。

HTTPとMCPは、AMの認可結果から取得したディレクトリを文書・設定の読取りに渡す。Gitを使う処置と、既存の実行モデルがGit入力を必要とする操作は、対象を選んだ後にServerがGit配置を確認する。許可集合を得たことをGit操作の成立や公開の保証とはみなさない。

構成モデルは短期ロック内で読んだ現在値を公開直前に再照合し、設定の読戻しで保存を確認する。画面が読んだ改訂は送らず、ロックを通らない外部エディターを含む完全な同時更新防止は保証しない。`saved`・`conflict`・`blocked`・`unknown` を区別し、保存後の失効・切断・応答喪失を未保存や巻戻しに変換しない。現在の認可を確認できた保存失敗の `details` には `status`、`reason`、`snapshot: null` を返す。準備失敗時は `setupFailure` に処置の実行・確認状態と回復参照を含める。`unknown` では `publication`、`cleanupConfirmed`、`recoveryId`、`temporary` を返し、保存の成立と一時ファイルの回収を区別する。

ブラウザーは同じリポジトリの画面にだけ応答を反映し、判明済みの保存結果は後続の取得が失敗しても保持する。再取得はGETで行い、保存を自動再送しない。二役割の提供元・モデル・推論強度、分類と上書き、JSON欄は同じ下書きを編集する。未設定時に初期モデルを自動補完しない。同じ対象の通常更新では下書きと保留要求を保持し、対象変更や画面離脱で取り消す。

作業領域の編集は単発Taskの試行、またはObjectiveの調停から受け付ける。AI選定の設定画面はリポジトリ選択後だけ表示し、表示用の選択から送信権限を発行しない。相談の会話はMCPクライアント側で保持する。

変更経緯と旧方式の検証結果の扱いは [CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md#workbenchの旧方式の整理) を参照する。

### Repository通信条件の表示

単体接続では検証済みRoot、共有接続では現在認可した選択RepositoryのRootから、非秘密の通信条件を要求ごとに取得する。追加通信先（`additionalHosts`）の表示は参考情報であり、開始要求に表示時の設定ハッシュを含めない。Coordinatorは各段のTask Packet発行時に追加通信先を読み直し、そのPacketに固定する。試行中の設定変更は発行済みのPacketには影響せず、後続の段に反映される。ログイン用途へ追加Hostを搬送しない。

表示JSONはAuthorityを持たず、通信不能・取消・失効を成功や旧内容の再利用へ変換しない。Repository／主体／設定の切替時は古い選択・確認を残さない。追加のSession・Registry・承認台帳を設けず、既存の受付・取消・結果搬送を利用する。新Proxy Imageの実通信確認前に、表示成功を実強制や全E2Eの成立として扱わない。

### Framework移行の採用境界 — 2026-10-20

Workbenchは `workbench-ui/src` と `crdd-server` に分け、Expressルート、操作別受付、HTTP共通処理と公開応答型を `src/transport/http.ts` に置き、表示・リポジトリ・管理の業務操作は各責務の所有元につなぐ。React＋ViteのCSRを唯一の画面Rendering方式として維持し、ServerのHTTP RoutingをExpress 5、ClientのNavigationをReact Router、Serverデータ取得をTanStack Queryへ移す。Domain・認証認可・実行状態・Git操作の正本は既存専門Packageに維持し、WorkbenchからMCPへ依存しない。UX／IA・Visual再設計はこの移行へ含めない。

Repository別AI設定を単体接続で保存する場合、受付で確定した対象と書込み用に確認したRepositoryの正規パスを完全一致で照合する。構成モデルが要求する保存中の再認可と応答前には、書込み用Repositoryの配置をその時点で一度ずつ観測し、受付時の対象と照合する。共有接続では、設定管理権限および選択Repositoryへの現在認可と、Git操作先の現在配置を別々に確認する。異なる段階への観測結果の持ち越しは行わない。

Frameworkの既定動作を既存保証の代替と推定しない。HTTPの大小文字・末尾slash・HEAD・未知Method、raw Header・Host／Origin、Bodyの形式・容量・圧縮、固定拒否・静的配信、取消・要求join・Owner closeを基準契約へ照合する。認証前のBody読取りや静的fallbackを追加しない。巨大な旧分岐へのcatch-all接続は中間状態であり、移行完了ではない。

Clientは既存の同Origin・非永続資格・接続世代・容量制限・redirect拒否を共通通信境界に維持する。接続・鍵操作の秘密入力と一度だけの鍵応答はQuery／Mutation Cacheへ入れない。Principal／Repository切替、失効、pagehide／pageshowでは旧要求・Tree・Cache・遅延callbackを分離し、取得失敗時の旧内容を現在値として表示しない。Query取消を既発行Effectのrollbackとみなさず、Mutationは自動再送しない。

操作の通知はWorkbenchが操作応答から表示し、画面取得GETで共有通知を消費しない。自動再試行・復帰時取得は、認可範囲と取消を確認してから導入する。共有契約は実際に両側が使う非秘密DTOと純粋検査だけを置き、Domain契約や巨大Client Modelを丸ごと複製しない。

これは採用済み設計であり、実装・検証完了の表示ではない。Source対応、基準Capability、検証集合と進捗は[変更計画](../../../99_Roadmap/Changes/CHG-000082/workbench-framework-structure.md)で追跡する。

#### アクセス管理とWorkspaceの経路

現在のWorkspace操作はリポジトリとWorkspace IDを対象とし、ProjectやQueueのIDを入力に取らない。単体のリポジトリとManifestの照合は `service/scope.ts`、共有での権限と実体の照合は `session/access.ts` が所有する。HTTPの本文・応答と作業領域の操作受付は `transport/http.ts`、公開経路は `transport/catalog.ts`、Git処置の調停は `service/workspace.ts`・`service/git.ts`・`service/submodule.ts`、記録と状態遷移は実行モデルが所有する。

作業領域の経路、MCP名、入力、成功・失敗のHTTP応答定義は `transport/catalog.ts` の同じ操作表を正本とする。状態照会はHTTP専用とし、照会のHEADは本文を省く。Git書込みも同じ操作行を参照し、対象IDはURLから、ステージ解除のパスはクエリーから得る。Pushは共有HTTPと共有MCPでは指定コミットを本人の資格で登録済み上流へ送る。単体HTTPは本人が確認した送信先を要求する。単体MCPは1回の呼出しで同名の上流へ送る（送信先の識別は入力しない）。

ディレクトリの実体の読み取りは `service/scope.ts` にそろえる。`lstat` で末端のリンクを追わず、実体を確認できない場合は同じ対象と見なさない。共有の許可ルートは従来どおり実パスに解決してから、固定したルートの実体と厳密な配下であることを照合する。単体の起動先、試行・巡回も同じ実体の読み取りを使い、認可の確認と失敗の返し方は各操作が持つ。

Workspace管理の受付では、操作Capability・正規Directory・Linked判定をVersion Controlの同じ配置観測から受け取る。Linkedの管理操作は保存排他を取得する前に拒否する。

登録済みの作業領域の読取り・作成・改名・破棄は分割保存に接続する。作成・破棄の保存と排他は[保存設計](../execution-model/03_Repository_Storage.md)を正本とする。破棄の途中で停止した場合は、同じ作業領域のDELETEまたは同じMCP Toolで残りを処置する。Git処置の待ち時間を短期保存排他へ持ち込まない。

`transport/http.ts` は生ヘッダーによる公開Origin検査をExpress内部のURL解釈より先に行い、解析したURLを`href`の絶対URL形式で渡す。二重slashのPathを次の解析でauthorityへ読み替えず、従来のpathname・searchの意味を保つ。URL内のOriginを認証・認可へ転用しない。dot segment・absolute-formをExpressの別の受理集合へ暗黙に変更しない。不正な公開案内は421、案内正常でURL解釈不能なら固定500とし、AM・Body・Ownerを観測しない。大小文字・末尾slashを厳密に扱い、管理HEADはGET処理へ暗黙に接続しない。

要求前段は成果物の指定とリポジトリ指定の重複を検査し、共有では現在のブラウザーセッションと対象の権限を確認してから個別操作へ渡す。処理済み要求は後続処理を呼ばず、待機後に同じ取消シグナルと応答の切断を確認する。公開Origin前段は同期の拒否とURL解釈だけで、非同期の前段から個別処理までは `transport/http.ts` の一つのControllerと待機処理で追跡する。

`transport/http.ts` は管理セッションの受付、操作別の管理HTTP、作業領域のHTTP受付を担当する。旧鍵を使う初回接続や鍵処置は実行しない。共有の管理書込みとリポジトリ登録はHTTPだけで受け付ける。作業領域の共有認可はMCPと同じ現在のリポジトリ・結び付け・実体を照合し、単体接続は起動リポジトリに固定する。処置前の入力拒否と処置開始後の結果不明は区別し、途中の取消が操作の終了を保証するとは扱わない。

RESTでは作成・取得・一覧の対象を複数形の名詞、状態遷移や副作用の起動を対象配下の動詞にし、動詞の経路はPOST（置換はPUT）、Git操作には `commits`・`push`・`merge` の語を使う。Serverの疎通は `GET /health`（または本文なしのHEAD）で取得する。応答契約は `crdd/server/health` であり、AI・Repository・回復の正常性は表さない。

開発用OpenAPIは公開するリソース別の契約を示す。共有ブラウザーが使う `/api/session/**`、`/api/access/me`、`/api/users/**`、`/api/repositories` の登録管理などは、外部クライアント向けの契約にせず、Cookie・同一Origin・管理セッションを前提とする画面専用経路として意図して掲載しない。画面専用のログアウト、管理セッション終了、Gitホスト連携解除のDELETEも本文を受け付けず、本文付き要求ではセッションや連携を変更しない。

Portfolioの検索・20件ページ・条件結合Cursorは `service/project-context.ts`、認可済みのTopic／Meeting一覧と本文／関連情報の取得は `session/access.ts` に置く。本文欠測と読取り例外の既存処置を維持する。記録詳細画面の公開応答型は `transport/http.ts` が所有する。構成状態を `surface` に一度だけ含め、検索済みページと適用条件を別に返す。Workbench UIの `src/api/view.ts` が同種の状態とページを記録一覧へ結び付ける。Serverの表示状態・通知消費・AI結果の所有先はこの単位では変更しない。

#### リポジトリ・記録・AI選定の操作受付

リポジトリの操作とAI選定のHTTP受付は、操作担当へ現在の認可を渡す。Topic／Meetingは単体・共有とも同じリソース別HTTPとし、記録操作の結果を画面取得から分離する。共有のAI選定GET／HEADは、指定リポジトリへの認可と設定に関する公開可否を確認する。Server内に相談セッションは設けない。

`transport/http.ts` はHTTPの公開応答型を定義する。画面表示用の非永続状態は公開型とは別に扱う。起動Compositionが同じ寿命のobjectを所有し、各受付へ必要なfieldだけを型で渡す。資格・認可Snapshot・Root Authority・Owner・Task／Workspace正本は追加せず、状態のclone・Store・Reducer・汎用更新API・新Lockも作らない。await後の現在値読取り、結果更新、投影再取得、失敗時unknown化、GET通知消費の時点を変えない。共有契約・Client画面分割・Queryは本番経路へ接続し、実AI・実Hostの人間操作確認とは分けて評価する。

#### 表示投影・固定配信・起動Owner

主画面はブラウザーで組み立てる。セッションで接続を確認し、選択リポジトリの `/context` と同じリポジトリの `/topics`、`/meetings`、認可された `/ai-selection` を取得する。記録の本文・関連・個別の操作は詳細画面が専用の項目経路で扱い、一覧に含まれる全記録を個別に読み直さない。

`workbench-ui/src/index.html` をViteの入口とし、Reactと `src/styles/workbench.css` を同じBuildで処理する。公開素材のコピー元は設けず、固定名のHTML・CSS・JSを `workbench-ui/dist/client` へ生成し、Git管理する。`app.ts` は検証済みRepositoryのロゴとUI配布物3点を起動時に読み、読取り不能ならListen前に停止する。`transport/http.ts` は固定のCSS・ロゴ・JS URLからメモリ内の配信内容を選ぶ。HTMLは `/index.html` を含む既存の画面Routeだけで使い、任意の静的Rootやリクエストごとのファイル読取りは追加しない。healthはAsset選択から分離し、既存応答を維持する。

成果物一覧の参照候補と出典節はDocument Modelの共通ArtifactとProject Context Parseが所有する。`service/project-context.ts` は固定文書の追加・重複排除・表示名と現在の実体の確認を担当し、Markdownのリンクは再解析しない。本文は作業ツリーの成果物を既存の実体境界で読み、Gitの比較基準や追跡状態を受付条件に追加しない。版と補足リリース情報の読取りは `service/roadmap.ts` が担当し、文書の解析はTopic／Meetingと同じく既存のDocument Model APIに委ねる。

公開起動入口 `./cli` は `crdd-server/bin/crdd-server.ts` に接続し、内部の組立ては `src/app.ts` が所有する。同一ポートのHTTPとMCPの組立て、Listen、保留要求・AIセッションを含む終了は起動本体が所有する。`transport/http.ts` がExpressのルート・操作別受付・接続と取消・共通の応答ヘッダーとOrigin検査を、`transport/openapi.ts` が開発用のOpenAPIとSwagger UIを所有する。MCPのHTTP入口には起動側から共通のOrigin検査と本文拒否後の接続処理だけを渡し、REST受付を読み込ませない。旧起動ファイルへの互換転送は残さず、既存のCLI引数・終了順序は維持する。

Gitホストの接続・権限観測の共通契約は `git-host/host.ts`、提供元の対応表は `git-host/configuration.ts` に置く。組立て時に選択したホストまたは登録済みのホストを明示して呼び、リモートURLから資格の送信先を選ばない。v0.22の対応先は `github.com` のみ。未対応ホストは通信せず拒否する。GitHub固有のURL、App権限の追加確認、応答形式とアカウントIDの数値解釈は `git-host/github.ts` に閉じ込める。共通層のアカウントIDは不透明な文字列とし、CRDDの認可やブラウザーのセッションはここで所有しない。

Gitホスト間の共通契約は、同じ本人とリポジトリに対する現在の実効権限（読み取り／書き込み）を返し、拒否と観測不能を区別する。対象は `{ provider, host, repositoryId, providerData }` で渡す。GitHubでは本人の権限に加え、GitHub Appのインストールと内容の権限を提供元固有の条件として確認する。インストールIDは `providerData` に置き、通信前のIDの解釈・検査はGitHub実装だけで行う。Appの可否やインストールIDを共通の権限結果としては返さない。

HTTPフォーム内のJSON、MCPのHTTP本文・stdioフレームのJSON構文検査は `transport/parse-json.ts` で共用する。受付と公開スキーマに共通の識別子と作業領域の入力（ブランチ名・リポジトリ相対Path・コミットメッセージ・差分の比較対象）の書式も同じ純粋部品が定義し、公開スキーマの入力欄は `transport/catalog.ts` がその書式から組み立てる。CLIとサービスはHTTP・MCPの受付を読み込まず、書式だけを利用する。対象ディレクトリの実体照合は `service/scope.ts` が担う。解析済みの値は各受付で必要項目を確認し、待機後にも使う値の確定は各操作が行う。入力をすべて複製する共通処理は置かない。

共有では、HTTP APIはブラウザーのセッションを使う。公開Originを確認した後、`/api/` の資格ヘッダー付き要求は個別操作へ配送しない。旧接続・管理・鍵操作はルート登録せず、管理セッションがあっても旧操作は行わない。同じ待受でもMCP用トークンとOAuthの発行・照会は、それぞれの専用受付で扱う。単体は信頼できる個人PC向けで、HTTPにMCPやログインを追加しない。

HTTPのHost・Origin・媒体型・操作トークンの判定は `transport/http.ts` で共有する。リポジトリ配下のREST書込みは、Task・Objective・試行・作業領域・Git・判断・Topic／Meeting・AI選定を含め、同一Originと現在の `X-CRDD-Action-Token` を要求する。本文のある操作は本文を読む前に照合し、本文なしの削除にも同じ条件を適用する。トークンの欠落・不一致・重複は403で拒否し、現在の書込み認可は別に確認する。読取り、MCP、管理用フォームトークン、ログインの条件は変えない。省略可の受付でも、Originが送られた場合は単一の同一Originに限る。リバースプロキシ由来の転送ヘッダーは、公開Originの入口で別に検査する。

リポジトリの書込み先が存在しない場合と、確定した認可でその対象に書けない場合は、対象の詳細を添えず404で拒否する。ログインしていない場合の401、Origin・操作トークン不正、Gitホスト未連携、単体のManifest・Gitメール不足などの403は別に扱う。Gitの確認済み送信先が現在の送信先と一致しない場合も、書込み権限がないという意味にはしない。観測不能や、処置の発行後に公開できる結果を確認できなくなった場合は、未発行の404に置き換えない。

共有の接続画面には、有効なログイン提供元と本人確認の状態を別々に渡す。Workbenchは手入力の接続鍵を受け取らず、タブ内に保持したりHTTPへ送信したりしない。本人確認前には利用できるプロジェクトの内容を返さず、管理画面は共有の管理セッションから操作別APIを使う。単体画面に共有の管理パネルは表示しない。

接続画面と主画面の表示応答は、旧鍵の一覧や交換状態を含まない。旧鍵だけの要求では資格を照合せず、非公開のリポジトリ一覧や本文を返さない。現行ブラウザーセッションと `Authorization` ヘッダーを併記した表示要求も拒否する。共有の一覧・本文は現行セッションとGitホスト上での本人の実効権限を使い、選択済みの画面の活動は対象リポジトリだけを読む。本文を返す直前まで対象・認可を再確認し、切断後は成功本文を送らない。

Googleログインの保留は5分・128件までとする。期限切れを除いた後も満杯なら、既存の保留を維持して新しい開始を503で拒否する。確立済みのブラウザーセッションは別枠で、`CRDD_SHARED_SESSION_LIMIT`（全体、既定128）と `CRDD_SHARED_SESSION_LIMIT_PER_ACCOUNT`（同じ本人と紐付け、既定4）で制限する。発行から30分を固定の有効期間とし、アクセスで延長するアイドル期限は設けない。使用されないセッションも最長30分で枠を明け渡す。

ログイン開始と認証の戻りで空きを確認する。開始時に枠は予約しない。全体が満杯なら有効な本人セッションからの再ログインだけを開始でき、認証後に同じ本人の枠を置換できることを確認する。招待は新しい枠を確認してから消費する。拒否は `shared_session_capacity_reached` の503と `Retry-After: 30` を返す。再試行時に空きがあることは保証しない。既存セッションは同じ本人の新しいセッションを発行した後でのみ閉じ、他の利用者は追い出さない。

容量整理は明示ログアウトではなく、MCP同意の失効や実行取消を発行しない。明示ログアウトはアクセス管理で本人を確認できない場合でも当該ブラウザーのセッションとCookieを失効させ、確認できなかった外部失効は成功と表示しない。

管理セッションの開始・終了は `transport/http.ts` が受け付け、Host・Originを確認してCookieを発行・消去する。`session/session.ts` は通信から独立したセッション表、期限、容量、管理セッションの発行、ログアウト時の失効の順序を所有する。管理セッションは通常セッションの期限を超えず、開始時に観測不能なら新しい管理Cookieを返さない。

管理画面は、アクセス管理が返す操作の許可、登録・変更できるロール、対象者ごとの表示名変更と招待再発行の許可を使う。利用者一覧と対象別の許可は同じ保存改訂から返す。利用者一覧と登録リポジトリ一覧はHTTPでのみ公開する。管理書込みは表示時の許可を信用せず現在の状態で改めて認可する。

公開OriginがHTTPSの場合、ブラウザー照合・通常セッション・管理セッションのCookieは `__Host-`、`Secure`、`Path=/` を使い、`Domain` は付けない。ログイン照合Cookieは提供元ごとに別名とする。不正値・同名の複数値は資格に使わず、セッション操作で消去する。ループバックHTTPは同じホストの別ポートからCookieを隔離できないため、同一端末の利用者とローカルサービスを信頼できる検証用途とし、共有の運用にはHTTPSを使用する。

共有Serverは接続元IP別の受付制限を実装しない。共有の公開経路では、認可・トークン・ログイン開始の頻度制限を公開側のリバースプロキシが所有する。容量枠はレート制限の代わりではない。公開側で制限しなければ、大量の未認証要求で保留中の処理が入れ替わり、正規の利用者もログインや接続許可をやり直す場合がある。運用手順は[共有OAuthの起動設定](../../../19_Workflows/04_MCP_Server.md#shared-oauth-startup)を参照する。

明示ログアウトで現在の本人を確認できたときは、そのブラウザーセッションと、同じ利用者のMCP認可サーバー側セッション・同意・未交換コード・発行済みトークンおよび対話用Gitホスト資格を無効にする。別の利用者の認可は変更しない。ログアウトは新規利用を止めるが、開始済み実行の取消にはしない。通常のブラウザー期限切れはこの失効を発火しない。Cookieの欠落・期限切れなどで本人を確認できないときはブラウザーCookieだけを消して401を返し、Workbenchでは再ログイン後に改めてログアウトするよう案内する。状態を観測できないときは失効を実行せず、再試行できる。

MCPトークンの主体はCRDD利用者と外部ログインの結合IDのみとする。Gitホストの連携参照は、本人が同意した時点のホスト別の組をサーバー内のGrantに保持し、トークン照会結果には含めない。同意を最新の表示ごとの一回限りの確認値で結び付け、別タブの古い表示や、表示から許可までに連携が変わった状態では確定しない。MCP要求では有効なトークンと同じGrantから対象ホストの参照だけを選ぶ。他のブラウザーや後から連携したアカウントを代用しない。

GitホストのアクセストークンはGitホスト連携が持ち、ブラウザーセッションは参照だけを持つ。ホストごとにCRDD利用者・外部ログインの紐付け・GitホストのアカウントIDがすべて同じ場合は、再連携でも参照を変えずにトークンと期限だけを更新する。同じ参照へのMCP同意と開始済み実行は維持する。別アカウントへの切替はブラウザーの参照だけを変更し、従来の同意先や実行先を付け替えない。別ブラウザーに参照を自動で継承しない。ブラウザーの通常終了は連携を失効させず、Gitホストの期限で対話用トークンを消去する。明示ログアウトでは同一利用者の全ブラウザーから連携参照を外し、実行監視に必要な参照はトークンなしで維持する。明示の連携解除は対象を失効させ、実行にも通知する。参照だけでは現在認可を成立させない。

HTTPとMCPは、要求用の接続の組み立てを `session/access.ts` で共用する。参照の出所は分離する。HTTPは受付時と同じブラウザーセッション・ホスト連携、MCPは現在のトークンと同意に結び付く連携だけを渡す。対話用資格の照会と実行監視の開始は別操作とし、監視を開始する処理が対話用資格を再取得することはない。

実行対象のManifestとGit接続先の照合も同じ処理を使う。要求の実行前には現在のセッションと登録を確認し、開始済み実行の監視では元の本人・連携・登録対象を確認する。比較部分は共用しても、確認する資格とタイミングは混同しない。設定が読めないことと、設定が別対象に変わったことを区別する。

共有の受付と実行中の寿命は `service/attempt.ts` が扱う。受付は、待機行列への保存の確定までは通信の取消を受け、確定後は通信の切断を実行の取消にしない。起動は取り出し役が行い、保存済みのTask・AttemptからWorkspaceを決め、元のRepositoryと本人を固定して書込み認可を照会する。起動済みのExecutorに対する取消と完了は元の実行へ結び付け、取消を通知しても元の完了と清掃を待つ。

実行中は明示取消・連携失効・対象変更を監視する。外部照会は同じ途中の照会へ合流し、権限を観測できない間は新しい処理を許可しない。終了時は購読を解除して同じ外部照会の終了を待ち、結果の公開には元要求で新しい外部照会を行う。受付時の短い外部照会期限は結果公開に流用しない。

単体・共有のHTTPとMCPは `service/attempt.ts` へ同じ試行を渡す。Queue登録が確定するまでは通信取消を受ける。確定後は同じServerが試行を引き継ぎ、正常応答や途中切断を明示取消には変換しない。待機中の認可は保存済みの開始者・連携・対象と現在の観測を使い、MCP・ブラウザーの対話資格を使わない。Serverは作業領域ごとの取り出し役の評価中の状態と起動した試行の取消先をメモリに保持する。待ち順と実行枠はCoordinatorが守る。取り出し役は先頭を一つずつ評価し、閉じた・前進した・起動後に終わった場合は次の先頭を続けて評価する。続けて評価する前にはイベントループへ制御を返す。待機・判定不能・例外では止まり、次のきっかけで評価し直す。評価器（Coordinator）を読み込めない場合と、起こした後で対象（リポジトリのディレクトリ実体やListener）が現在のものでなくなった場合も、そのきっかけを消費して直ちに再試行しない。直ちに再実行を繰り返すとServerが照会に応答できなくなるためであり、その間は次のきっかけか見回り（前の巡回の終了から1分後）まで評価しない。きっかけは受付・待機中の取消・継続・判断の適用・試行の終了・見回り（Serverの起動直後を含む）である。一時停止・明示終了・明示の回復の終結・作業領域の操作で空いた実行枠は、次の見回りで拾う。評価時に読んだ開始者と引渡し時の保存済みの開始者が異なれば、別の世代として起動しない。

取り出し役はCoordinatorへ、評価全体の取消と権限の監視を分けて渡す。取消は新たな発行を止めるために使い、すでに保存を始めた引渡しの後始末を認可失効として中断しない。権限の監視だけが止めた場合は、取消ではなく開始者の失効として閉じる。実際の失効と対象の変更は引き続き処置と公開を制限する。

Serverの終了待ちは、引き継いだ試行の完了だけを待つ。元の通信切断を実行へ配線せず、完了時に応答用の再認可や回復IDの組立てもしない。実行中の共有権限監視、明示取消、Coordinatorによる終端保存と回復参照の保全は維持する。結果を読む要求では、その読取り時点の認可を検査する。

分割試行の応答は、現在認可を通過した結果からRESTとMCPが同じ結果表を参照して組み立てる。HTTPは受付の202と照会先、固定エラーと公開可能な回復参照を表し、MCPは操作結果とToolの成否を表す。通信の取消や認可失効時の非公開は、この結果表による変換より先に判断する。

受付・状態変更・不存在・未確定の結果は、操作ごとに利用側が必要とする項目だけを詰め直す。内部のロック参照、ホストのパス、起動世代は返さない。保存された回復を確認できる場合は、内部参照から切り離した公開用の回復IDを使う。

両方の入口で同じ対象解決を使用し、明示拒否・観測不能を区別する。RESTでは書込みの本文を読む前にこの認可を確認する。調停の内部完了は、どちらでも今回の受付・照会の成功として扱わない。

試行の結果は実行サービスが保持し、RESTとMCPは応答の直前に同じ公開判定を呼ぶ。取消済みの要求には結果を渡さず、対象解決の後に現在認可を確認できない場合は、回復参照や対象を含まない確認不能として返す。保存やQueueへの受付が確定済みでも、この応答のために取り消さない。

<a id="work-attempt-review-details"></a>

個別・最新のTask試行の終端応答では、保存された独立レビューの判定・指摘件数・周回数に加え、機密検査を通った最後のレビューだけを `reviewDetails`（要約と指摘一覧）として返す。本文が保存されていない場合はこの項目を省く。Objectiveの進捗、定義一覧、操作履歴、技術回復には本文を含めない。Workbenchでは試行パネルに本文を文字列として表示し、Objective進捗から開く場合は対象の個別試行だけを照会する。

実行役のAIが作業を完了できなかったと報告して止まった試行は、終端 `failed` と理由 `reason: "executor_reported_failure"` を返す。最初の編集段なら `review` を持たず、是正の段なら直前のレビューの判定・件数・周回数を持つ。AIが書いた理由は、機密検査を通って保存された場合だけ、個別・最新の照会で `executorFailureDetails`（`summary` だけ）として返し、`reviewDetails` とは同時に返さない。停止理由 `reason`（`executor_reported_failure`・`independent_review_not_approved`）は起動後の結果であり、起動前の失敗理由 `failureReason` とは、個別・最新照会とObjective進捗のどちらでも同時に返さない（保存側と同じ排他。公開スキーマとWorkbenchの応答検査も同じ組合せを拒否する）。Objectiveの進捗・一覧・履歴には本文を含めない。Workbenchは理由を「実行役のAIが完了できなかったと報告（レビューせずに停止）」と表示し、本文を文字列として表示する。レビューの要約は既存の周回数から「周回Nのレビュー」と番号付きで表示し、この理由の試行に付く要約は「前の周回の独立レビュー」として、今回の周回の判定と区別する（保存・公開の形は変えない）。Objective進捗の「結果の詳細を表示」は、レビューの本文を「独立レビューの詳細」、実行役の理由を「実行役が報告した理由」の見出しで区別する。

独立レビューの上限で停止した試行の継続判断を開くには、既存の `POST …/decisions` または対応するMCPツールで同じTaskと試行を指定する。現在の停止に対応する[保存済みの判断](../execution-model/03_Repository_Storage.md#分割保存)だけを元の回答者に返す。HTTPは、その判断を初めて公開した場合は201、既に公開済みの判断を返す場合は200とする。前の周の判断は再度開かず、照会には書込みを加えない。

状態競合・観測不能について認可済みの処置情報がある場合、HTTPの `details` とMCPの失敗結果には同じ `status`、固定の `reason`、利用できる場合は公開用の `recoveryId` または元試行の `taskId` と `attemptId` の組を載せる。HTTPの状態コード・固定の `error` とMCPの `isError` は搬送形式の違いに限る。

Task一覧・Workspace登録一覧の保存を確認できない場合と、登録済み作業領域の変更・差分を確認できない場合も、認可済みの同じ固定理由を返す。公開時に認可を確認できない場合は理由の詳細を含めない。

試行の新規受付・再開は、Coordinatorの引渡しと同じ[実行先の配置確認](../version-control/01_Architecture.md)を用いる。Direct・Isolationのどちらも、Gitの未解消競合を確認できる場合はObjectiveに属さない通常の単発Taskだけを受け付ける。利用者は専用モードを指定しない。受付・調停の再開を保存する直前にも、Gitを起動せず観測したマージ状態を照合する。別の有効な作業領域の受付には影響しない。

Directのマージ競合は、REST・MCPの通常の単発Taskで作業ツリーの本文を直し、別の明示的なステージとコミットで確定する。試行が完了しても未解決のインデックスと `MERGE_HEAD` は自動で変更しない。マージを確定するコミットの親は競合前のDirectの先端と取り込むコミットとする。

HTTPの取消は、元Executorの取消先が生きている間に同じ実行へ通知できた場合だけ202を返す。待機中の試行の取消と、元Executor完了後の保存・再認可は202の対象にしない。元の実行を捕捉しなかった場合は、指定された論理Attemptの現在の保存状態に対して待機・停止済みの取消を試みる。認可待ちに捕捉した旧登録の取消を再入場後の新登録へ渡さない。Server停止は新規の起動登録を閉じ、同じ実行の完了を待つ。

Work保存後のQueue除去には[保存側の再試行上限](../execution-model/03_Repository_Storage.md#分割保存)を適用する。Server停止専用の中断は追加しない。残存するQueueロックは自動で外さず、上限後に元の引渡しを保全して、この待ちがServerの終了を無期限に妨げないようにする。

対話資格の保持上限はホストごとに128件、同一CRDD利用者につき8件とする。同一連携の更新は枠を増やさない。新しい参照で枠を超える場合だけ、期限内のブラウザー・MCP同意から参照されていない最古の記録を整理する。利用者の上限ではその利用者の記録だけを候補にする。安全に整理できる記録がなければ、新しい連携だけ拒否する。Serverの終了では対話資格とセッションを破棄するが、アクセス管理が保存した本人のGitHub連携と登録世代は残る。

共有のHTTP APIでGitを書き換えるときは、ブラウザーセッションと登録済みの対象への本人の実効的な書込み権限を確認する。ステージ・解除・コミットは選択した作業領域だけを変更する。利用者別のインデックスは作らない。送信は登録済みの `origin` に本人のGitホスト資格で行う。Workbenchは利用できる操作を表示するが、操作要求では表示時の一覧を認可の代わりにせず、現在の権限を確認する。

Expressのルート登録、HTTP前段と実行定義・試行・判断の個別受付は `transport/http.ts` に置く。公開経路は `transport/catalog.ts` を使う。本文受信枠は共有Serverで一つ作り、実行定義・試行・作業領域とMCPで共用する。通常のHEADは同じGETの対象・認可・状態コードを使い、本文を送らず、サーバーの画面状態を更新しない。ログインとGitホスト連携のコールバックは状態を確定するためHEADで実行しない。登録済みの経路に対応しないメソッドは実際の登録から作る `Allow` を付けて405、登録されていないAPI経路は404とする。公開Originの検査と共有APIへのAuthorizationヘッダーの拒否は、経路判定より先に行う。画面用経路の選択は維持するが、操作通知はGETで取り出さない。

RESTの状態コードは要求の成否を表す。取得・更新は200、作成は201、受付は202とし、2xxでは操作結果をそのまま返す。取得済みの試行の停止・失敗は本文の状態と結果で示し、対象が存在しない場合の404や、対象自体を観測できない場合の503と区別する。複数の情報を含む応答で一部だけが観測できない場合は、その部分を `unknown` 等で示して200とする。未設定や修正可能な設定不正を観測できたAI選定も200とする。

Taskの試行開始・取消の202は受付を表す。処理の完了は `Location` が示す同じ試行の取得先で確認する。個別試行の再開入口は設けず、単発Taskの未引渡し試行は通常の開始で動かす。Objectiveの再開は維持する。

分割保存の書込みでは、短期ロックの取得競合で処置を始めなかった場合に限り、503と `Retry-After: 1` を返し、固定コードと詳細の理由には `lock_contended` を使う。実行枠の使用中や対象の現在状態による拒否は、具体的な理由を持つ409で返す。観測不能・結果不明の503には再試行ヘッダーを付けず、認可済みの回復参照は保持する。画面は確定した一時混雑と結果不明を区別し、自動再送しない。

試行の開始・取消、Objectiveの一時停止・終了・再開にも同じ規則を適用する。実行モデルの `work_contended` と `lock_contended` は、公開時に共通の `lock_contended` にまとめる。共有HTTPの本文受信枠は短期ロックとは別で、枠の満杯を示す `request_body_capacity_unavailable` には `Retry-After` を付けない。定義・認可を確認できない場合の応答は変えない。

試行開始とObjective開始の202は、待機行列への登録を示す。Objective継続の202は、保存済みの調停へ処理を引き継ぐ受付を示す。いずれもCoordinatorによる実行枠の取得、外部処理の発行・完了を保証しない。処置結果が未確認または手動回復が必要な場合は503とし、認可済みの回復参照はエラーの詳細に残す。Git操作では認可拒否を403、認可後に確認できたGitの拒否を422、改訂競合を409、結果の観測不能を503とする。管理操作でも保存競合は409、保存前の状態が観測不能なら503とし、認可を確認できなかった操作の詳細は返さない。

`/api/` の拒否（4xx）・応答不能（5xx）は `application/json; charset=utf-8` の `{"error":"固定コード"}` とする。競合や結果未確定など、処置判断に使える場合に限り、現在認可済みの結果を型付きの `details` で返す。例外本文、内部パス、入力値は未加工で返さない。既存の回復参照は保持するが、自動再送を許可しない。HEADに本文はない。画面、静的資産、経路判定前のTLS拒否にはこの本文契約を適用しない。

共有の実行定義の書き込みは、本文の収集前にブラウザーセッションと本人の現在の紐付けを確認する。対象に対する書き込み認可と保存前後の再照合は維持する。上限を超えた本文は413で返して接続を再利用せず、実行定義の初回作成は201、AI設定の保存中に現在値が変わった場合は409とする。

固定エラーのコードは `ApiErrorCode` が定義する。MCPと共有する操作で認可済みの結果を返すときは、MCPの構造化Tool結果とRESTの `details` は同じ結果を保持する。共通の判定鍵は `reason` で、RESTの `error` はMCPへ移さない。認可の順序は維持する。

### Client配置と共有表示契約

Browser Build入口は`src/main.tsx`、画面選択は`src/app.tsx`、画面本体は`src/pages/`、独立PanelとShellは`src/components/`とする。小さな共通表示要素は`elements.ts`へ同居させる。接続資格を非永続に保持する既存通信境界は`src/api/connection.ts`、RecordのForm・応答相関は`record.ts`、選択条件を維持するURL生成は`view.ts`が所有する。旧`browser/`への転送は残さない。

HTTPの応答型はServerの各Ownerで定義し、Workbench UIはパッケージの型専用ルートにある表示応答 `ServerViewResponse` や各操作の応答契約を型としてのみ参照する。UIが組み立てる主画面も含む表示型はUI側の `ViewResponse` と区別する。Domain等の正本型をtype importで参照する。表示JSON・AI選択設定・Portfolioの受信検査は `workbench-ui/src/api/response.ts` に置く。実行検証スクリプトと接続試験は、クライアントとして同じ受理条件を利用する。送信済みAI選定設定と保存応答の照合はWorkbench UIの `src/api/ai-selection.ts` が所有し、共通の設定Snapshot検査だけを再利用する。Serverは共有型へ直接接続し、React・Client通信・資格memoryへ依存しない。HTTPの公開操作・通信Schemaは維持する。

ClientのNavigationは次節のRouterへ接続する。`src/app.tsx`は検査済みviewの選択だけを行い、概要・接続管理・Project詳細・Record詳細・原文表示を`src/pages/`へ分ける。共有表示部品は`src/components/`へ置き、移管だけで状態の寿命・Form受付・失敗時の表示条件を変えない。ディレクトリの追加階層は、Node Runtime／Browser Build／純粋共有契約を分けたうえで、API・表示・HTTP受付の独立した利用・試験境界を識別するために採用する。

### React Routerの履歴・取消・Document終了

`src/router.tsx`はReact Router 8.5.0のcreateBrowserRouterを既知7Pathへ接続する。Loaderは`src/api/view.ts`の既存表示取得をRouterのSignalで一回呼び、独自Cacheを持たない。共通親はpending時に旧Outletを描画せず、エラー時は自由な例外本文や旧Modelを使用しない。人間判断により、リンク／GET検索が取得に失敗した場合も遷移先URLを保持して固定エラーを表示する。旧URLへの復元制御は追加しない。

`src/main.tsx`はReact RootとDocument寿命、既知の通常リンク／GET Formの対象判定とRepository選択補正だけを担う。POST・外部・修飾クリック・download・hash-onlyリンクは横取りしない。履歴とPOPをRouterへ委譲し、独自pushState・popstate監視・Navigation世代を撤去する。接続資格の世代は既存通信境界が維持し、画面遷移世代と混同しない。同一URLとhash-only以外のPOPはfresh取得し、hash-onlyは取得しない。Transitionsを無効にしてpendingを旧画面の維持に使用しない。

pagehideではRouterとReact Rootを終了し、この画面が登録したDOM監視を解除して要求世代を無効にする。再入場は新しいRouterとReact Rootから現在のブラウザーセッションで取得する。表示要求の取消を外部操作の巻戻しとは扱わない。表示取得は次節の一経路で行い、画面側で同じ取得を重ねない。

### Query・画面・共有境界の最終配置

`src/api/queries.ts` はTanStack Queryの明示取得を使う。自動再取得・再送をせず、要求ごとの識別子で同用途の独立取得を分ける。画面とQueryの取消を既存通信に伝え、成功・失敗とも当該Queryだけを除去する。画面終了・ログアウト前は要求世代の無効化とともにQueryを破棄する。

2026-10-21の再評価では、この方式を維持する。Repository／Task単位の安定keyなら同時取得共有と選択的invalidateに利点があるが、現行GETには通知消費があり、Caller別の取消と明示取得の分離も必要である。安定keyだけを導入すると取消済みPromiseの共有や取得省略で既存の振る舞いが変わる。現在は共有Cacheを最適化するより、一回取得・主体切替時の取消・非保持をQueryへ集約する利点を優先する。通知消費を分離し、読取りの副作用・接続世代・認可範囲を安定keyへ結合できる段階で再評価する。資格をkeyへ入れる方法や新しい要求Registryは採用しない。

Repository操作の入力規則と処置結果の意味検査はGit操作を担当する `service/repository.ts` に置く。Workbench UIは選択中の画面のフォームだけを送り、HTTP応答を同じ送信と照合して非秘密の状態・理由だけを表示する。Gitの入力制約と処置結果の規則はUIで再実装しない。Record削除後の移動はRouterが所有し、同じ接続世代・Repository・移動先に限定した短命の通知を新しいLoader結果へ渡す。手動History更新、二重GET、永続通知Storeは追加しない。

Workbenchの `src/api/mutations.ts` は業務操作を対応するHTTPメソッドとURLへ一回送る。Mutationは自動再送せず、入力・応答をキャッシュに保持しない。二重送信の拒否、取消、処置後の観測と結果の表示は呼出し側が所有する。

外部ログインと管理セッションをHTTPに接続し、通常のアクセス管理は `session/access.ts` からAMへ委譲する。リポジトリの登録と認可済み集合の解決では、`session/access.ts` が構成モデルでManifestを読み、宣言（照合に使うRepository ID）をAMへ渡す。登録の条件はManifestがあり読めて、そのIDが要求と一致することだけで、PROJECT_CONTEXT.mdの解析・照合は行わない（判断H13）。最初の管理者の登録・紐付けの修復はServerの管理CLIで行う。管理応答の描画前検査はWorkbench UIが所有する。共有リポジトリとGitホスト権限は `session/access.ts` が照合し、実行操作に共通の保存先と主体も `session/access.ts` が結び付ける。定義操作は `service/definition.ts`、ObjectiveとTaskの応答投影は `service/objective.ts` と `service/task.ts`、判断は `service/decision.ts`、試行の受付・記録照会と実行管理は `service/attempt.ts`、AI履歴の照会は `service/activity.ts`、操作の履歴の記録と照会は `service/history.ts` が担当する。判断が確定させた再開は保存先の現在性を確かめてから試行管理へ渡し、最終応答でも同じ保存先を照合する。プロジェクトと成果物の読取りは `service/project-context.ts`、Gitの観測は `service/repository.ts`、Git操作と作業ツリーのHTTP受付は `transport/http.ts` が担当する。Server接続設定と専用設定領域の検査は `service/configuration.ts` に置き、HTTPで設定読取りを公開しない。起動・Reader・注入用の値はパッケージ内部で使い、公開しない。

稼働確認、成果物、AI選定、作業領域、実行系、Topic／Meeting、マイルストーン、文脈、活動の公開操作は `transport/catalog.ts` に置く。HTTP登録とOpenAPIが同じ操作行を参照し、説明・入出力・失敗の定義はOpenAPI側で持たない。HEADは処理結果の本文を返さず、操作ごとに定めたヘッダーを維持する。AI選定の共通パス引数と保存専用の操作トークンは区別する。稼働確認・成果物・AI選定のHTTP専用操作はMCPへ登録しない。

Task・Objective・試行・判断と作業領域の操作では、受付とOpenAPIが同じ操作行のクエリ名・本文受信上限を使う。宣言にないクエリと同じ名前の複数指定を拒否し、値の意味は各操作の入力検査で確かめる。本文の受信上限は分割定義・試行・判断が4 MiB、作業領域の登録・Git書込み等が16 KiB。本文なしの削除・ステージ解除は本文受付枠を使わない。保存容量、MCPの受信上限、受付枠の数・解放条件は変えない。

作業領域の業務処理とOpenAPIの組立てはServerの起動時に接続する。依存が欠けていれば待受を始めない。Coordinatorの機密判定は認可済み要求ごとに取得し、取得不能なら処置を発行せず `503 workspace_unavailable` を返す。排他の中で読み込まず、待機後は要求の取消と現在認可を確認する。共有専用のOAuth・MCP通信とCLIの管理操作は利用形態を選んだ後に読む。単体HTTPが共有のOAuth・MCPへ、MCPの起動・一覧がCoordinator・Executorへ先行して依存しない条件は維持する。

単体で活動、現在または指定のマイルストーンと一覧、Topic・Meetingを扱うには、起動リポジトリの現在のManifestとGitのメールから対象と本人を確定する。`PROJECT_CONTEXT.md` は文脈の読取りにだけ使い、対象や本人の代わりには使わない。読取りの公開前と記録の保存前・公開前には、同じ対象と本人を再確認する。受付で確認できない場合は本文を返さず、記録を変更しない。保存を発行した後で公開可否が不明になった場合は、未保存や巻戻しとは扱わない。RESTと単体MCPはこの判定を共用し、共有の認可と両通信の既存の応答分類は変えない。

ブラウザーの外部ログイン・Git連携・管理のHTTP登録も `transport/catalog.ts` の操作行を使う。外部認証の戻り先は同じ経路定義から生成し、GETのみを許可する。通常のセッション照会は両配置でGET／HEAD、削除は共有側だけに登録する。共有の接続・管理操作をOpenAPIの公開対象に加えない。

HTTPとMCPはObjectiveの調停受付とTaskの試行を同じサービスへ渡す。Objective自身は試行を持たず、Task IDとAttempt IDを使って待機・実行・取消を扱う。試行開始前に同じ作業領域・対象リポジトリと現在認可を照合する。実行中の共有権限の失効は該当する試行に通知し、単なる通信切断は引渡し済みの実行を取り消さない。取消通知と回収の完了は別に確認する。旧Objectiveの子プロセスを製品から起動しない。

AI履歴の応答は実際に記録した段をリポジトリ単位で返し、旧Graphや旧待機行列から現在状態を作らない。段の対象はTask IDとAttempt IDで示し、Objectiveに所属する場合だけObjective IDを含める。

共有MCPのAI履歴・操作の履歴の照会も、読取り前と結果をRPCへ引き渡す前に、今回の認可済みリポジトリの対象が現在も同一かを確認する。読取り中に失効・対象変更が起きた場合は、記録を返さない。

全Client TSXをRoot Biomeの既存ルールへ接続する。Hookの再取得関数は実依存でuseCallbackへ固定し、Token／Repository切替時の既存Owner再生成を維持する。識別子を持たず同値行・セルを許容する静的text表だけは、位置が表示Identityで状態を持たない理由を局所コメントで明示する。状態付き行のindex keyや全体ルールの無効化へ一般化しない。

### Workbenchの横断試験

Serverは実HTTPの受付・認可・応答と検証クライアントの終了を確認する。Workbench UIは自分のSourceと偽のfetchで応答の受理・拒否を確認する。ServerとUIを結合する実ブラウザー2本は最上流の `workbench-ui` が所有し（`tests/system/`）、`test:shared-access-browser` と `test:visual` で明示実行する。Visual PreviewはWorkbench UIの試験用の依存とする。表示の試験は公開のCLI入口（`@qual-lab/crdd-server/cli`）で単体Serverを子Processとして起動する。共有アクセスの試験は読取り回数・時刻・外部ログインの代役を同じProcessで観測するため、同じ公開CLI入口を同じProcess内で読み込んで共有Serverを起動し、アクセス状態はアクセス管理の公開入口で準備・比較する（Serverの内部・試験補助は参照しない）。これらの接続を製品Sourceの依存に追加せず、通常試験・カバレッジには含めない。

Serverは画面配布物の所在（`WorkbenchAssetLocation`：配布物Directoryとロゴの絶対Path）を起動入力として受け取り、所在がない・絶対Pathでない場合は `workbench_asset_location_unavailable` で起動を拒否する。CLIは環境変数 `CRDD_WORKBENCH_CLIENT_DIRECTORY` と `CRDD_WORKBENCH_LOGO_FILE` から読み、欠けていれば終了値2で停止する。配布入口 `template/tools/crdd-server.ts` が同じ版の配布物とロゴの所在を設定する（既に指定された値は上書きしない）。Serverの試験は偽の配布物（`tests/fixtures/workbench-assets/`）を使い、試験・起動前のUI Build（旧 `build:ui`・`pretest`・`prestart`）は行わない。Serverの試験入口は `check`、通常試験の `test:run`、`Windows Only:` の `test:windows`、`Host Process:` の `test:host`、これらを順に実行する `test:all` とする。Executor結果を説明文の観測器に結ぶ確認はServer所有の横断結合試験で独立子を使い、製品単体の集計に含めない。

### 編集・清掃の限定実試験入口

合成編集の試験器 `tests/system/manual/verify-workspace-ai.ts` はHTTPを経由せず、合成リポジトリで試行の受付・終了と結果を確認する。実AIへの送信には明示同意が必要。事前確認ではDirectとIsolationの両方で、分割保存へTask試行を登録し、起動せずに同じ試行を取り消して終端を読み直す。その後、合成ファイルの更新とGit操作を確認する。実AIの検証で受付IDが確定した後に終了を観測できない場合は、再送せず、元の実行を同じIDで一度だけ取り消して所有者の終了を待つ。一次失敗・取消失敗・終了失敗は区別し、受付や終了が不明なら清掃を成功としない。自由な例外本文や資格は記録しない。この試験は公開HTTPでの受付・取消を証明するものではない。

先に検証用のリポジトリ実体を確認し、固定文書のハッシュとAI設定の内容が変わっていないことを照合する。ファイルの変更、ステージ、コミット、マージは試験器が作ったリポジトリだけに限る。試験元のリポジトリ全体について不変は主張しない。Dockerのハッシュ対象は欠落・型不正と正常な `null` を区別する。開始前・終了後ともContainerは `created`／`exited`／`dead` のみ許容し、`paused`／`restarting`／`removing` や状態欠測を無操作とみなさない。

合成試験の独立作業領域では、編集結果をコミットする直前にVersion Controlから実Gitの登録を読む。試験で作った相対パスと専用ブランチ、開始時と同じHEAD、未コミット変更、現在の許可が揃う場合だけステージへ進む。この照合は試験器が別の作業ツリーを操作しないための条件であり、利用者向けの差分取得に期待HEADを加えるものではない。

Dockerの事前照会はDesktop省電力cacheを含み得るため、全ID完全一致をEngine同一世代の証明にしない。既定bridge／host／noneは名前・driver・local scope・default bridge指定を厳密確認し、ID差を専用診断として出す。IPAM／Options／IPv4・IPv6／internal等の捕捉構成差は許容しない。既存Containerと利用者Networkは捕捉属性と集合を保持し、未知追加・消失・欠測・重複は非成功とする。runtimeの個別cleanup確認は独立条件であり、一覧成立やeventsだけで代替しない。構成Hashは観測した属性の比較であり、全設定・Filesystem内容の完全保全を主張しない。結果は限定試験だけの成立とし、全E2Eへ拡張しない。保存台帳・Lock・Recoveryは追加しない。

Workspace再編では[横断契約](../coordinator/05_Workspace.md)に従う。Workbenchの作業領域パネルは同一オリジンのリソース別HTTP APIから、現在の開発認可を経てサーバーの作業領域操作へ接続する。MCPは経由しない。作業領域パネル（`#workspaces`）は、DirectとIsolationのすべての作業領域を扱う唯一の場所である。Directだけの「作業ツリー」パネルはない。

| パネルの内容 | Direct | Isolation |
|---|---|---|
| ファイルツリー・ステージ差分・変更一覧 | 扱う | 扱う |
| ステージ・解除・コミット | 扱う | 扱う |
| push | 扱う。上流ブランチ名がローカルブランチ名と同じ場合だけ | 同じ条件で扱う |
| 上流の取得・プル | pushと同じ表示条件（`repositoryActions` の `push_commit` と同名の上流）で「リモートから取得」「プル」を扱う | 同じ |
| 取り込み | 表示中のコミットを自分以外の作業領域（既定はDirect）へ取り込む。取り込み先にも取り込み元にもなる | 同じ。取り込み後は表示を取り込み先へ切り替える |
| 子（サブモジュール） | 行ごとの「記録された版へ展開」「リモートから取得」「版を切り替え」「外す」、「子を追加」、未コミットの追加・削除の表示。取り込み・プル・コミットの通知に `retiredSubmodules` の子を表示する | 同じ |

Browserの作業領域Panelは一覧の有界取得、作業領域の作成、表示対象の切替と変更確認、作業領域どうしの取り込みと作業領域破棄を分ける。マージ前には取り込み元のコミットを確認し、応答喪失時に自動再送せず再取得へ案内する。旧Bundle candidate/actionを新Git採用の証拠に使わない。編集中の処置はTaskの試行へ接続し、認可と結果公開の確認は通常のTask実行と共通にする。

Workspaceリソースは、正規Hostでのみ受け付け、提示されたOriginも同一に限る。書き込みは同一OriginのJSONを要求し、Pathとメソッドで操作を選ぶ。共有のWorkspaceと実行定義はブラウザーのセッションと、Gitホストにおける本人の対象別実効権限を確認する。GitHubではAppの権限も確認する。旧Bearerや旧公開範囲へ戻さない。処置直前・公開前は現在の認可、連携、Root実体、接続先、対象マニフェストを確認し、Lock中に外部を照会しない。単体は起動リポジトリだけを扱い、従来の作業領域フォームは受け付けない。

成果物種別: Architecture詳細設計
詳細設計領域: workbench-server
状態: Candidate
維持責任者: Qual-Lab

HTTP入口は `crdd-server`、ブラウザーアプリケーションは `workbench-ui` が所有する。WorkbenchとMCPは対等な公開入口であり、Workbenchは単体・共有のいずれでもMCPを経由しない。共有サーバーは現在の認可に基づき、同じホスト上の専門パッケージの公開APIへ直接接続する。画面はReact＋ViteのCSRで構成する。

## 基本設計との関係

別ホストへの旧接続と旧鍵方式の経緯・検証範囲は[切替前の記録](../../../99_Roadmap/Changes/CHG-000082/google-management-session-plan.md#workbenchの旧接続と鍵管理の設計履歴)に置く。

### 管理操作の直接AM接続

本人と、利用者・登録リポジトリの二種の管理読取りはアクセス管理の既存APIへ接続する。共有サーバーの管理書込みは短命の管理セッションと同一オリジンを要求し、対象と操作はメソッド・パスで固定する。フォームトークンは `X-CRDD-Form-Token`、操作IDは `X-CRDD-Operation-Id` ヘッダーで各1件を送る。通常の `X-CRDD-Action-Token` や本文の旧項目は代わりに使えない。JSON本文には操作の項目だけを入れ、登録解除のDELETEは本文を送らない。表示名、管理ロール、登録解除は `session/access.ts` から保存処理へ接続する。現在ロール・対象・保存の基準改訂はアクセス管理が確認する。利用者は改訂を送らない。ロール別内容範囲とリポジトリ公開範囲の設定は、HTTPと管理画面に公開しない。旧Bearerを共有管理の代替入口にしない。

リポジトリ登録はWorkbenchの明示操作に限り、manager／administratorの現在認可はアクセス管理が所有する。共有起動時に運用者が許可した実ディレクトリを固定し、指定先がその配下にある場合だけGit配置を観測する。保存前にも対象実体と配下であることを再確認する。既存登録をHTTP／MCPで利用する場合も、内容取得前に同じ境界を確認する。観測不能・許可外では利用を止めるが、保存済み登録やファイルは変更しない。この配置境界はGitホスト上の本人の権限とは別で、単体起動には適用しない。

### 共有の内容投影

`connection.state` の `portfolio_available` は横断表示の有無だけを表し、ログイン済み・内容取得可能を意味しない。単体表示は `repository`。ServerとWorkbench UIは同じ版で配布し、旧値には対応しない。

共有の内容投影は、現在の本人セッションとGitホストでの実効権限を確認し、許可された現在の登録だけをDomainの本文ReaderとPortfolio集約へ渡す。未連携や許可対象なしを内容取得の成功とは扱わない。認可済み文書の欠測・競合は本文と版のないSourceとして表示し、対象の認可やディレクトリが観測不能なら本文を公開しない。公開直前も対象のManifest・実ディレクトリと現在の認可を照合する。管理Roleを内容の権限に代用せず、内部のパス・Binding・資格はブラウザーへ返さない。これは同一パスの物理実体の不変や、実サービスとの接続を保証するものではない。

明示したリポジトリは、現在の認可で確定する。Topic／Meetingの操作は `session/access.ts` が共通の対象確認と書込み前後の認可に接続し、`service/topic.ts`・`service/meeting.ts` が種別ごとの処置を文書モデルへ渡す。指定先だけが書込みを受け付け、未登録・非許可から起動リポジトリへ切り替えない。共有の記録詳細の関連情報は指定リポジトリ内に限る。確定した実ディレクトリを次の要求の認可証明として使わない。

### ブラウザーの要求と応答

`src/api/connection.ts` は同一オリジンの通信と、古い応答を採用しないための要求世代を所有する。共有セッションを使う要求に限ってCookieを送信する。Serverは毎要求の現在認証・認可を担当する。

同一オリジン以外への送信と呼出し元が指定したAuthorizationヘッダーは拒否し、リダイレクトを追従しない。本文の読取り終了時にReaderを解放し、待機後も要求世代と取消を確認して古い応答を採用しない。自動再送しない。

### CSRの画面遷移

共有の画面読取りは選択したリポジトリを現在の本人セッション、登録とGitホストでの実効権限に結び付ける。公開前の照合で不一致・観測不能・取消を検出した場合は旧内容を公開せず、起動リポジトリや前の要求結果へ代替しない。単体では起動リポジトリだけを扱う。

`src/main.tsx`は既知のMain／Project／Topic／MeetingリンクとGET検索を同OriginのModel取得へ接続する。外部リンク、別タブ・修飾クリック、download、POSTを一律に横取りしない。明示Repository IDを検索・内部移動で落とさず、Serverの現在認可で再解決する。URLのIDを認可証明や物理Rootとして使わない。

表示要求の取消・採用はRouterのシグナルと画面遷移へ委譲する。通信側も待機後に要求世代を確認する。履歴にはセッション資格や業務データのスナップショットを保存しない。戻る操作では現在の状態を取得し、失敗時は遷移先URLで固定のエラーを表示する。

pagehideでは画面の監視・要求・React Rootを終了し、要求世代を無効化する。キャッシュからのpageshow再開では新しいRootから現在のブラウザーセッションでデータを取得し、過去の表示状態は復元しない。合成イベント試験は処理の終了と再開を確認するもので、ブラウザー自身のキャッシュ採用可否を保証しない。

GETによる画面遷移と書込みは別の接続である。共有では、選択リポジトリへ起動リポジトリの実行担当を流用しない。実装・検証の範囲から、未接続の操作まで成立したとは扱わない。

### 選択Repositoryの内容操作と本文への接続契約 — 2026-10-13

共有の書込みは起動リポジトリや前要求の操作を利用しない。Topic／Meetingの対象はURLのリポジトリIDで固定する。同一Origin・Host・Content-Type・本文上限、JSONの重複キー、記録IDとMarkdownの操作別条件を検査してから、その要求のアクセス管理による許可集合を取得する。作成では記録IDをURLに置かず、期待改訂も要求しない。

Topic／Meetingの書込みは許可された指定先で既存Document Modelの操作を一回だけ使う。関連文書の読取りでは同じProjectの許可集合を使う。Gitは選択された作業場所でVersion Controlを使い、ステージ・解除・コミット・明示確認済みの通常公開を維持する。任意コマンド、強制公開、再送、Document Modelへの資格搬送を追加しない。処置の直前に対象と取消を確認し、保存開始後の取消を巻戻しとはみなさない。

処置前拒否、配送後の結果未確認、既知処置後の現在投影未確認を分離する。結果公開前にはC2と取消を確認し、現在認可不成立で対象本文・Metadataを公開しない。確認済み処置を未保存へ書き換えず、非秘密の固定通知で現在結果の公開不可を示す。要求ごとの結果をServer全体の直前結果へ保持しない。

`/change`と`/owner-artifact`も今回の選択Rootを使用する。宣言されたID／Pathだけを既存Readerへ渡し、Owner Artifact Catalogは当該Rootの現在Contextから構成する。読取り後のC2と取消を確認する。Browserは同Originの既存資格搬送で原文を取得し、Reactのtextとして表示する。資格付きURL、任意Path、raw HTML／Markdown実行、起動Rootへのfallbackは追加しない。

これは③の実装対象契約であり、現在の未接続操作の拒否を正常能力の成立証明にはしない。入力待機中の失効・公開変更、同名IDの別Repository、異Project Relation、保存後認可故障・応答喪失・取消、実Git Process終了と要求joinを検証してから旧経路を撤去する。

ステージ・解除・コミットは、単体・共有ともにRESTとMCPで同じ処理を使う。コミットは指定した作業領域のステージ済みの内容だけを対象にする。共有では、本人の実効書込み権限に基づき、`POST …/push` または `crdd.push_workspace` で指定した完全なコミットIDを、登録済みHTTPS `origin` へ一度だけ送信する。DirectでもIsolationでも、送り先は同名の上流ブランチに限る。送信と読戻しに使うURLが登録先と一致しなければ送信しない。本人資格はそのHTTPS宛先だけに有効で、ServerのGit資格やリダイレクト先に渡さない。

共有の書込み権限とGitホスト連携が有効でも、コミット名義を確認できなければ `git_commit_identity_unavailable` でコミット前に拒否する。HTTPでは403、MCPではTool失敗の理由に同じコードを使う。単体HTTPでは確認済みの送信先・ブランチ・コミットが現在の対象と一致するときに送信する。単体MCPの `crdd.push_workspace` は1回の呼出しで、送信先を作業領域の上流（同名の上流ブランチ）に固定し、RESTの単体送信と同じ処理で送信する（2026-12-11の判断H7。送信先の識別 `destinationIdentity` は入力しない）。利用者が見ていた改訂 `revisionIdentity` が現在と違えば `publication_revision_changed`、上流がない・`.`・ブランチ名が違う場合は `publication_target_unavailable` で送信しない。RESTとWorkbenchの単体送信は、利用者が画面で確認した送信先 `destination`・`destinationIdentity`・`branch` と改訂 `revisionIdentity` を要求に含める。欠けていれば400 `invalid_request`、現在の送信先と一致しなければ送信せず403 `repository_action_rejected` を返す。送信先の確認を求める専用の理由コードは返さない。単体MCPでは、利用者が送信ごとに確認しないままAIが同名の上流へ送信し得る（残存リスク。制限は資格とDockerの隔離による）。単体の送信はローカルのGit設定を使い、入力を求めずに失敗する。ホスト未確認・認証失敗は422 `remote_host_unverified`・`remote_authentication_failed` で返す。HTTPのステージ解除は本文を受け付けず、相対パスを `path` クエリで指定する。同一Originと操作トークンの照合、送信後の結果不明と送信前の拒否の区別、結果公開時の認可を維持する。独自の保存や自動再送は加えない。

共有のリポジトリ・Projectの個別操作は、従来の入場前検査（URL・ヘッダーなど）とCRDDログインの確認後、本人のGitHub連携がなければ `403 {"error":"git_host_link_required"}` を返す。書込み本文は従来どおり認可前に読まない。指定ID・登録有無は判定に使わず、GitHubへの権限照会を行わない。横断一覧は従来どおり空の結果を200で返す。Workbenchの一覧では `GET /api/session/git` の連携状態だけから案内と連携ボタンへの導線を出す。連携済みの空一覧や通常の拒否を未連携とみなさない。

AI選定の設定保存は本文の `config` だけを受け付ける。利用者が読み取った改訂は送らず、排他内で読んだ現在値を基準に、公開直前まで対象が変わっていないことを確認する。

最初の定義作成でも、保存先の有無を事前条件として送らない。新規に準備できるかをServerが判定し、旧保存や準備途中を観測した場合は上書きしない。

共有のGit書込み、Topic／Meeting、AI選定、実行定義、Workspace、実行書込みとMCPのJSON受信では、同じ本人ごとの本文処理枠（2件）を使用する。既に受信前に特定できる対象・権限を確認する。枠の満杯は503で拒否し、枠は本文の受信・解析の終端までとする。JSONの容器は最大128層とし、容量上限、重複キー拒否、処置前と結果公開前の再確認を維持する。

Workbenchは単体と共有で同じGit操作パネルを使い、選択ID・操作トークンと画面入力を送信前に照合する。要求ごとの結果を操作・理由・効果・改訂へ相関し、同じ操作の二重送信を拒否する。既知の完了／拒否／不明と最新表示の取得を分離し、取得故障では旧Git状態・操作フォームを表示しない。再取得はGETのみとし、終了・対象切替では要求の取消状態と世代で旧結果を拒否する。共有では接続が成立し、操作が許可された場合だけ有効化する。Git差分・ブランチ・送信先設定の意味はVersion Controlが所有し、Workbench独自の保存・再送・ACKは作らない。

### 選択成果物の原文表示 — 2026-10-13

Owner Artifact一覧は本文表示の成立条件と分離する。通常File・相対Path・実PathのRepository内所属を確認し、開いた実体と読取り前後を照合して文書全体を読む。第一H1を表示名とし、見出しがなければ相対Path表示へ戻す。先頭8KiBによる見出し切詰めと512KiBによる本文拒否は撤去する。handleは成功／失敗ともcloseし、read／close・実体変更の不明では一覧全体をunknownとする。一覧のavailableは掲載対象の観測成立であり、別要求時の本文観測成功を保証しない。新しいCache・Store・公開fieldは追加しない。

Owner Artifactの相対Pathは512文字という独自上限を置かず、Catalog構築・指定本文読取り・選択Query・Browser Modelまで同じ文法で搬送する。`.md`、非空、親参照／空segment／外部URL／絶対Path／逆slashの拒否、exact Catalog membership、realpathのRepository内所属・通常File・非Linkの条件は維持する。選択後の再観測で不成立なら本文を返さず、量制限の撤去をPath認可の拡大や任意文書探索へ変えない。HTTP受信上限・CHG ID文法・Repository ID形式は変更しない。OS／FilesystemのPath限界は残り、任意長の成功を保証しない。

`/change`／`/owner-artifact`のHTML要求は固定の画面枠だけを返し、原文はブラウザーから同じオリジンの成果物リソースへ要求する。共有では明示したリポジトリIDを今回の認可と結び付け、読取り後の取消と認可を確認して公開する。単体は起動時に確認したリポジトリIDを出所とし、別IDは拒否する。

原文専用のHTTP APIでは、リポジトリと変更IDを `/api/repositories/{repositoryId}/changes/{changeId}` のパスで指定する。Owner Artifactは `/api/repositories/{repositoryId}/artifacts?path=…` で相対パスを指定する。画面URLのクエリをそのままAPIへ転送しない。重複・余分な入力と越境を本文観測前に拒否し、パスの実体・通常ファイル・リンクでないことを確認する。開始済みの読取りは完了を待ち、取消・失効・対象の変更を確認した場合は本文を返さない。

`artifact` 応答は出所リポジトリ、共有時の選択、種別、変更IDまたは相対パスと原文だけを持つ。ブラウザーは応答と要求先の一致を確認し、原文をReactの `pre` にテキストとして描画する。MarkdownやHTMLを実行しない。再読込み、別タブ、履歴移動では、共有Cookieが有効でも現在の認可を通して新たに取得する。古い本文や遅延した応答を復元しない。

本文接続は実HTTP・実Browser・全Browser回帰と限定独立レビューで確認した。これは本文能力の限定成立であり、Git操作・通常CLI・共有配置・旧Remote撤去・正式191項目とAM全体完成は別に確認する。

### 単体・共有の記録操作とブラウザー搬送

一覧・詳細のTopic／Meetingフォームは `src/components/record-operation-panel.tsx` から、単体・共有とも操作別HTTPへJSONを一回送る。`recordActionsConfigured` は画面の書込み可否を示すが、認可の証明には使わない。共有で書込みが許可されない場合も、一覧・検索・詳細など許可された読取りは維持する。

送信前にフォームのリポジトリID／操作トークンを現在の画面と照合し、ファイルと重複を拒否する。未選択の `closeMeeting`／`confirmed` はJSONの `false` とし、暗黙に `true` にしない。保留中の二重送信を拒否し、所有する取消シグナルと画面世代で終了後の応答採用を拒否する。応答のHTTP状態・操作理由・作用数と、返された記録の種別・対象IDを照合してから表示値に縮小する。表示値は別要求の保存証明に使わない。

既知completed／blockedと後続fresh取得は別の事実として扱う。再取得が失敗した場合は既知結果を保持し、以前の本文・FormをCurrent表示しない。不正・喪失した保存応答は未保存と判断せず、明示再取得もGETだけを行う。URLのroute／query／選択Repositoryを保持して応答の選択とSignalを再確認する。Detailの削除後は同じRepository一覧へ移り、その他の操作は同じDetailを再取得する。Serverの保存とC2は既存契約のままで、Browser独自の保存、rollback、Session、ACK、Recoveryは追加しない。

この実装候補はTopic／MeetingのBrowser接続であり、未接続Git操作・本文入口・通常CLI・旧Remote撤去や③全体の完成を意味しない。実Browserの操作、二重送信、応答故障、取消と終了後状態を確認してから限定Gateを判定する。

### 活動Ownerの結果と画面投影 — 2026-10-12

同Hostの活動読取り前後では、既存の通信待機処理を一回ずつ通し、切断通知を処理してから要求Signalを確認する。開始前の切断はReaderへ渡さず、開始中の切断は同期読取りを放棄・再実行せず完了をjoinした後で成功本文を抑止する。これは同期Filesystem I/Oの途中中断を保証するものではない。

切替前の同一Hostでの活動照会と検証範囲は[切替前のWorkbench観測](../../../99_Roadmap/Changes/CHG-000082/change.md#workbench-pre-oauth-history)に記録する。

Repository単体の活動Readerも同じCoordinator APIへ直接接続する。構築時にDomain ContextのProject／Repository IDをコピーして固定し、要求Project不一致またはRoot不成立では観測不能を返す。Workbench独自の履歴解析・並び替え・Cursor生成は廃止する。保存済み状態と履歴の表示に、現在HEAD・Push先・upstreamの設定を要求しない。既定20件、上限50件と不正Cursor拒否はOwnerの契約に従う。旧方式の短命Cursorは移行せず、先頭から再取得する。永続状態Schemaは変更しない。保存時点の案内を現在の実行許可として使わない。

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000005](../../Definitions/ARCH-000005/architecture_definition.md) | Project／Portfolio状態を、欠測と根拠を保った画面へ投影する。 | Covered |
| [ARCH-000006](../../Definitions/ARCH-000006/architecture_definition.md) | Topic／Meetingを一覧・詳細・操作Flowへ接続する。 | Covered |
| [ARCH-000009](../../Definitions/ARCH-000009/architecture_definition.md) | 検証済みRepository境界をWorktree表示へ接続する。 | Covered |
| [ARCH-000010](../../Definitions/ARCH-000010/architecture_definition.md) | Repository AI設定と技術Model／Tool Capabilityを選択可能な表示へ接続する。 | Covered |
| [ARCH-000012](../../Definitions/ARCH-000012/architecture_definition.md) | Local／Remoteの入口差を同じApplication意味へ適合する。 | Covered |
| [ARCH-000013](../../Definitions/ARCH-000013/architecture_definition.md) | 現在認可された情報だけを表示し、管理セッションの操作をアクセス管理へ委譲する。管理者の初期登録・再紐付けはHostの管理CLIが担当する。旧経路の内部撤去と実環境検証は残る。 | Partial |
| [ARCH-000015](../../Definitions/ARCH-000015/architecture_definition.md) | Task試行の受付・結果の表示と、作業領域のGit操作を分離する。内蔵相談とWorkspaceの候補採否は提供しない。 | Partial |
| [ARCH-000016](../../Definitions/ARCH-000016/architecture_definition.md) | 現在有効な意図と履歴正本への導線を提供する。 | Covered |
| [ARCH-000017](../../Definitions/ARCH-000017/architecture_definition.md) | 承認済みCRDD公式ロゴをApplication Brandへ使用する。 | Covered |

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | Shell、Server、AdapterおよびPortの責務を分ける。 | [§3](#3-componentと責務) |
| Interface Model | Required | Browser、HTTP、Application Contractおよび外部境界を固定する。 | [§6](#6-interfaceとinteraction境界) |
| Data Flow | Required | Canonical SourceからView ModelとDOMまでの搬送を示す。 | [§5](#5-dataと状態) |
| State Model | Required | loading、ready、partial、restricted、unknown、failedを区別する。 | [§5](#5-dataと状態) |
| Sequence | Required | 要求、受理、Effect、結果、回復を分ける。 | [§6](#6-interfaceとinteraction境界) |
| Failure／Recovery | Required | 部分成功、競合、結果不明および安全な再入場を扱う。 | [§8](#8-failureとrecovery) |
| Deployment | Required | localhost ServerとBrowser UIの配置を固定する。 | [§4](#4-実行配置モデル) |
| Observability | Required | DOM、HTTP、Application結果、外部Effectを別に観測する。 | [§11](#11-quality引渡しの要約) |
| Security Boundary | Required | loopback、現在認可範囲、Repository Root、外部送信を分ける。 | [§6](#6-interfaceとinteraction境界) |
| Implementation Structure | Required | Production packageの責務分割とVariationを評価する。 | [Implementation Structure](#implementation-structure) |

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 並行Request、Projection再取得および書込み結果をRequest Identityと期待Revisionで分離する。 | [Componentと責務](#3-componentと責務) |
| Timing | PASS | loading、更新中、timeout、結果不明を区別し、期限超過を失敗または不存在へ畳まない。 | [FailureとRecovery](#8-failureとrecovery) |
| Resource Lifecycle | PASS | listener、request、session、child processのOwnerと終了後条件を固定する。 | [実行・配置モデル](#4-実行配置モデル) |
| External Boundary | PASS | Git、ログイン提供元、Gitホスト、AI提供元、ファイルシステムを別境界として扱う。 | [InterfaceとInteraction境界](#6-interfaceとinteraction境界) |
| State／Consistency | PASS | Projection Identity、期待Revisionおよび再観測によってstaleな画面からの無断更新を防ぐ。 | [Dataと状態](#5-dataと状態) |
| Failure／Recovery | PASS | partial、restricted、conflict、unknownと安全な再入場を分ける。 | [FailureとRecovery](#8-failureとrecovery) |
| Observability | PASS | View State、Application Result、Effect、終了後資源を独立して観測する。 | [Qualityへの引渡し](#qualityへの引渡し) |
| Security／Trust | PASS | localhost既定と既存Authorityを維持し、非開示SourceやSecretを画面へ露出しない。 | [InterfaceとInteraction境界](#6-interfaceとinteraction境界) |

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `workbench.component-boundary` | Component／Responsibility | Browser UI→Workbench Adapter→公開Application Contract | UIが正本やAuthorityを所有せず同じ契約を利用する | Screenが独自状態や書込みを実装する | ST | System/E2E | import、request、result、Owner | 重複正本0、未所有Effect 0 | Project Context、Topic／Meeting、Version Control、アクセス管理、AI設定／依頼、実行状況およびOwner Artifactの各入口を本番Ownerに結び付ける。従来の15画面の実ブラウザー観測は当時の対象版の根拠に限る |
| `workbench.interface-boundary` | Interface／Security | Browser→localhost Server→Consumer Port | loopbackと既存Authority内だけで要求を搬送する | 外部Bind、内部型露出、Grant越境 | IT | Direct Boundary | bind address、request、Grant、response | listener 0、秘密再表示0 | 単体起動と、共有の外部ログイン・管理セッション・認可済み操作を分けて検証する。合成転送ヘッダーによる公開ホストとOriginの受付を確認し、運用先のTLS終端や実アカウント連携の確認とは区別する |
| `workbench.view-state` | State／Consistency | Projection→View Model→DOM | partial、restricted、unknownを区別する | unknownをempty／completeへ畳む | UAT | User Acceptance | state、coverage、source、表示 | staleな成功表示0 | Topic／Meeting未構成、Remote失効、Git観測不能、AI未接続、Runtime absent／unknown、Owner Artifact unknownをProduction DOMで分離済み。人間受入は未完了 |
| `workbench.interaction-sequence` | Sequence／Effect | 操作→要求→受理→Effect→結果→回復 | 各段階を区別し結果不明時に暗黙再送しない | request発行を完了と表示する | IT／ST | Direct Boundary／System E2E | request identity、effect state、result | 重複Effect 0 | リポジトリ操作、Topic／Meeting、アクセス管理、Gitホスト連携、AI選定・依頼を各Ownerへ接続する。保存結果・後続取得・応答不明を分け、通常回帰と実提供元を使う検証は区別する |
| `workbench.resource-flow` | Data Flow／Lifecycle | listener、request、session、child process | shutdown後に所有資源が残らない | Browser closeだけでcleanup完了とする | IT／ST | Direct Boundary／System E2E | handle、OS固有のexactな世代Identity、listener、temporary resource | 所有資源0 | localhost ServerのListener／Connection cleanupに加え、15画面の実Browser Process、専用ProfileおよびWorkbench Listenerの終了後不存在を観測済み。Visual Runnerは終了要求直前にTreeを再取得し、正常終了後5秒の猶予、同一世代Identityの残存子Processだけへの限定Fallback、最終30秒の不存在確認を順に行う。一段のcleanup失敗後も後続段を試行し、終了処理とTree観測の所要時間を記録する。実Browser 27条件は全件成功し、局所ITでは親終了後に残る子ProcessへFallbackを実発行して最終0件を確認した |
| `workbench.failure-recovery` | Failure／Recovery | conflict、partial、unknown、provider failure | 入力と確認済み結果を保ち安全に再入場できる | 自動再実行、無断上書き、事実損失 | ST | System/E2E | retained input、result classification、next action | 未承認Effect 0 | Push結果不明は観測済み。他のOperation／Providerは未確認 |
| `workbench.mode-variation` | Variation／Common Contract | リポジトリ単体／共有 | 可用能力差を示し同じ結果意味を保つ | Modeごとに状態語彙やAuthorityが変わる | IT | Direct Boundary | mode、capability、result schema | 未許可Source読取り0 | 単体の起動対象と、共有で明示した対象の認可を区別する。共有では本人のGitホスト権限を失った場合に結果を公開せず、未許可の対象を単体へ切り替えない |
| `workbench.screen-composition` | UI Composition／Visual | Direction Aの15 Screenと公式ロゴ | 公式ロゴを左上に表示し各Profileで主要Flowを利用できる | 代替Logo、横Overflow、Focus不能、情報階層崩壊 | ST | System/E2E | image load、DOM、zoom、viewport、keyboard | Browser資源0 | [実Browser Visual Gate](../../../99_Roadmap/Changes/CHG-000082/Evidence/260928-1028_phase5-workbench-actual-browser-visual.md)で15画面、Desktop／Tablet／Mobile、100%／200%／400%の27条件を全数観測済み。人間UATは未完了 |

## 現行実装との照合

現行のWorkbenchは `crdd-server` のHTTP入口と `workbench-ui` のブラウザBundleから構成する。`04_UI/Details/Visual/workbench-hero`は設計Evidenceであり、Production Sourceや実装済みCapabilityとして扱わない。単体と共有の成立範囲は[現在の検証結果](../../../99_Roadmap/Changes/CHG-000082/change.md#共有アクセスmcprestの仕上げ検証中)で区別する。下記Reality Auditの旧方式の結果は履歴として参照し、現行の検証根拠に流用しない。

## 1. 目的と結論

Workbenchは、Project Context、Topic、Meeting、Quality、正本Relation、Task実行およびRepository作業へ進む人間向けの薄い利用面である。Workbench専用の業務正本、Authority、Access判定またはGit実装を持たず、既存の公開Application Contractを画面へ適合する。

本番構成は、ループバックで待ち受けるNode HTTP Serverと、Reactで構成するブラウザーUIの組合せとする。単体と共有は同じ画面側の操作契約を利用する。共有の外部公開にはHTTPSの公開OriginとTLS終端が必要で、ループバックHTTPによる共有は同じ端末の利用者とサービスを信頼できる検証に限る。Viteはブラウザー用のビルドだけを所有し、認証、業務正本の読取り、書込みは所有しない。フルスタックフレームワークやデスクトップ包装は成立条件にしない。

左上のブランド表示は[CRDD公式ロゴ](../../../04_UI/assets/brand/crdd-brand-icon-512x512.jpg)を使用する。文字、仮図形、絵文字または独自の類似画像へ置換しない。

## 2. 対応するArchitecture責務

| Architecture ID | Workbenchが利用する責務 | Workbenchが所有しないもの |
|---|---|---|
| ARCH-000005 | Project／Portfolioの状態投影 | Project状態、受入判断の正本 |
| ARCH-000006 | Topic／Meetingの一覧、詳細、候補と引渡し | Topic／Meetingの意味とLifecycle規則 |
| ARCH-000009 | 検証済みRepository境界 | Repository Rootの推測、Git実装 |
| ARCH-000010 | Repository AI設定と技術Model／Tool Capabilityの表示・選択 | Provider能力、Model Registryの正本 |
| ARCH-000012 | Local／Remote入口で同じApplication意味を使う | TransportによるAuthority生成 |
| ARCH-000013 | 現在認可された情報の表示と、共有管理セッションの操作入口 | 認可判定、利用者とロールの正本、Host管理CLIでの初期登録・再紐付けの実行 |
| ARCH-000015 | Task試行の受付・結果表示と作業領域のGit操作 | 現在の外部送信許可、元の試行への結果相関、正本への無断書込み |
| ARCH-000016 | 現在有効な意図と履歴への導線 | Git履歴やCHGの代替正本 |
| ARCH-000017 | 公式ロゴの出所と用途 | 新しいBrand Assetの自己承認 |

## 3. Componentと責務

```text
Browser
└ Workbench Client-side React UI
   ├ React Application Shell
   ├ Screen Router
   ├ View Model Renderer
   └ Interaction Adapter
            │ localhost HTTP／将来Remote HTTP
            │ fixed Document Shell + safe JSON Read Model + Action POST
            ▼
   Workbench Application Adapter
      ├ 文書モデル公開API（Context／Topic／Meeting／Owner読取り）
      ├ Access Management公開契約（同一Processの現在認可・通常鍵操作）
      ├ AI Adapter公開API（技術Catalog）
      ├ Coordinator公開API（Repository AI設定と選定）
      ├ Version Control公開API
      ├ Coordinator公開API（Task／Objective、品質受入、状態照会、単発Task試行）
      └ Official Asset公開API
            │
            ▼
既存の公開Application Contract／Adapter
```

| Component | 所有する責務 | 所有しない責務 |
|---|---|---|
| React Application Shell | Global Navigation、現在Project、表示領域、左上の公式ロゴおよび全画面DOMのClient-side描画 | Project状態、認証判定、Git状態 |
| Vite Build Adapter | Browser Clientの依存解決、最小化および固定配布Asset生成 | Runtime Authority、Server Routing、業務状態、Secret注入 |
| Screen Router | SCRと選択ContextのNavigation | Business Lifecycle、正本Relationの生成 |
| View Model Renderer | 公開結果をVisual Stateへ変換 | 欠測、制限、結果不明の推測補完 |
| Interaction Adapter | 利用者操作を既存Application Requestへ変換 | Authority、Retry許可、Effect成功の生成 |
| Workbench HTTP Server | localhost listener、静的Asset、Application request、shutdown | プロジェクト、Git、アクセス管理の業務規則 |
| Consumer Adapter | 文書モデル・実行モデル・構成モデル、Access Management、Version Control、Coordinatorの公開契約を画面要求へ適合する | 具象内部型や秘密を画面へ漏らすこと。下位からWorkbenchをimportさせる逆依存 |

### 3.1. Packageと公開入口

`crdd-server/src/transport/http.ts` はHTTP受付、`service/` は公開データと専門Ownerへの接続、`workbench-ui/src` はCSR描画と同Origin資格搬送を所有する。Workbench UIの[応答検査](../../../40_Develop/workbench-ui/src/api/response.ts)はServerの型専用ルート からだけ応答型を参照し、各画面の型は公開応答から取り出す。Serverの実行モジュールはブラウザーに混ぜない。型専用ルートはUI向けの応答型だけを公開し、起動・Reader・注入型・Express内部は公開しない。起動入口は `crdd-server/bin/crdd-server.ts`、Bundleの固定配信URLは `/assets/workbench-client.js` とする。

単体・共有の成果物本文は `service/project-context.ts` の共通の読取り・公開投影を利用する。記録詳細の本文・関連情報と用途に応じた表示用の操作可否、接続の公開投影は `session/access.ts` に置く。対象選択・再認可・取消・本文欠測時のHTTP応答は各受付が所有する。

実行の照会はリポジトリ配下でObjectiveの進捗またはTaskの試行を指定する。Objective IDとTask ID・Attempt IDは対象を識別するために使い、照会だけで状態を初期化しない。単体は起動時のリポジトリ、共有はブラウザーセッションと対象リポジトリへの本人の現在の実効読み取り権限によって照合する。

作業領域の管理は登録経路に一本化する。通常作業（Direct）は作業領域の一方式だが、作成・破棄の対象にはしない。変更確認はWorkspace IDを指定し、通常コミットのマージは対象コミットを明示する。旧保存の個別取得・改名・保留・Queue割当は公開しない。

Objectiveの調停開始・継続と個別試行の受付・取消は、リポジトリ直下の `/objectives` と `/tasks` の経路へ接続する。受付済みの試行は、Serverの作業領域ごとの取り出し役が取り出す。同じTaskへ重ねた開始は `task_in_use` で拒否し、実行中や引渡し後に結果が不明な試行は重ねて起動しない。対応するMCPツールと同じ対象解決・認可・実行処理を使い、操作名をJSON本文に重ねない。共有では本人と、必要な場合はGitHub Appの実効書き込み権限を確認する。

判断の要求は `POST /api/repositories/{repositoryId}/decisions` に接続する。回答・適用・閉鎖は同じ配下の `/{decisionId}/answers`、`/{decisionId}/apply`、`/{decisionId}/close` への `POST` に分ける。同一Origin・JSON・操作トークンと、現在の書込み権限を本文の受信より先に確認する。要求本文には判断の種類、ObjectiveまたはTaskの対象、根拠のTaskとAttempt、質問を渡す。URLの識別子を本文に重ねず、世代や改訂は送らない。作成は201で判断の取得先をLocationに返し、回答・適用・閉鎖は200で保存結果を返す。回答だけでは実行を再開しない。

分割保存の判断を読む入口は、リポジトリ直下の `GET /api/repositories/{repositoryId}/decisions` と `GET /api/repositories/{repositoryId}/decisions/{decisionId}` とする。リポジトリの読取り権限者に、利用者を問わず確定済みの判断を返し（D-R7）、一覧は `targetKind` と `targetId` の組と `status` で絞ってから判断ID順でページを区切る。既定は20件、上限50件で、続きは `continuation` を `cursor` に渡す。途中ファイルだけで確定版を隠さず、確定版の読取り異常は観測不能とする。判断の適用・回復は引き続き途中の更新を確認する。保存側では内部の起動世代や適用IDを使うが、照会には公開しない。RESTとMCPは同じ読取りと現在の認可確認を使う。

継続判断の対象はTaskに限り、根拠の試行は同じTaskのものを指定する。Objective配下のTaskでも対象はTaskのままとする。成果受入の対象はObjectiveに限る。

継続判断からの再開は、実行モデルが適用前に確認した判断記録とWorkspaceの保存先を引き継ぐ。判断の回答・適用・閉鎖はリポジトリの書込み権限者が行え、判断を求めた本人に限らない（D-R7）。適用で同じ試行を待機行列へ戻すとき、試行の開始者を適用者（Serverが認可済みの本人から組み立てた開始者の形）へ置き換える。元の保存先が有効な場合だけ取り出し役を起こす。取り出し役は、その先頭に保存された適用者・連携と元の保存先の現在性を確認して起動する。REST・MCPは最終の認可後に元の保存先を照合し、別の保存先を検出した場合は判断の本文や回復参照を返さない。保存済みの適用やQueueは巻き戻さない。

共有の状態照会は、対象への本人の実効読み取り権限を要求する。判断とObjectiveの開始・再開は実効書き込み権限を要求する。CoordinatorにはGitホスト資格やブラウザー資格を渡さず、確認した実行先とCRDDの主体IDだけを使う。

共有認可では、アクセス管理（AM）で現在の本人の紐付けと対象の登録を確認する。管理状態の改訂だけで拒否せず、受付時の登録、実体、Projectおよび対象構成との一致を確認する。失効、対象変更、観測不能を区別する。

Objective実行では、子への過去の実行許可と今回の再照合結果を分ける。再照合で拒否した場合も、以前の許可による処置を未実行とみなさず、子の終了と回復結果を内部で扱う。認可喪失を観測した要求では、終了までに認可が戻っても結果を公開しない。

共有Objectiveの親は、初回の実行許可から子の終了まで、同じアクセス管理ルートを使うサーバー内の保存通知を購読する。通知は保存の成功を表さず、親は保存の排他を抜けてから現在認可を読み直す。明示失効または対象変更を確認した実行だけ、結果を非公開にして既存の親子間通信で取消を要求する。観測不能を失効とは判定せず、既存の処置前／公開前の拒否は維持する。子の終了が未確認なら取消・回復完了にしない。

明示取消は対象のTask IDとAttempt IDで指定する。待機中は対象試行を保存上で取り消し、引渡し済みなら同じ試行を担当するServerの実行へ取消を通知する。古い試行への取消を別の試行に振り替えない。HTTPとMCPは同じ処理を使い、通知の受付は終了や回収の完了を意味しない。現在の認可を確認できない場合は、対象の状態や回復参照を公開しない。

受付が確定するまでは、元の入口資格が有効でなければならない。受付済みの試行は本人のGitHub連携・リポジトリ登録世代と現在の実効権限を、起動直前と実行中に監視する。GitHubでは対象リポジトリ1件の `Metadata: Read` に限定したAppのインストールトークンを使い、本人の対話用トークンを使わない。ログアウトと通常満了は取消を発行しない。明示的なGit連携解除や確定した権限喪失・対象変更は、既存の取消経路に接続する。別プロセスによる管理変更とGitホストの状態は、既存の定期確認と次Task・結果公開前に確認する。15秒は既存の確認間隔で、停止時間の上限ではない。観測不能は失効としないが、次Taskと結果公開は許可しない。

共有Objectiveは、受付の確定後に元の接続が切れても、その応答だけを終了して待機試行を維持する。明示取消・認可喪失・Server終了は既存の実行停止と完了待ちに接続する。共有起動は、ログイン・GitホストとMCP OAuthを必須とする統合入口だけを使う。

Server終了の停止信号は、後続の実行を止めるが、それだけで元の実行の認可を失効させない。発行済みの定期権限照会は、実際の失効または監視終了まで継続し、停止後は新しい照会を発行しない。後処理に使う本人、登録先、捕捉したOriginと権限観測の鮮度は別に確認する。実際の権限失効、対象変更、観測不能・期限切れを許可せず、未確定結果の回復参照も非公開とする。

GitHubの実効権限監視では、同じインストール・リポジトリ・利用者の権限照会に、有効な単一のETagがあれば条件付きGETを送る。認証された照会の304だけで前回の応答本文を使い、前後のリポジトリと利用者の安定IDの照合は引き続き行う。権限が変わった応答は新しい値で判定する。タグが不正なら次回は通常のGETとし、観測不能時に以前の権限判定を成功として返さない。[GitHub REST APIの条件付き要求](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api#use-conditional-requests)のとおり、正しく認証された304の場合だけ一次レート上限を消費しない。

選択中の依頼について監視が失効や対象変更を確定した場合は、監視の終了後も同じブラウザーの選択に拒否だけを残す。監視の古さや拒否を、連続照会からGitホストへ再問い合わせする理由にしない。応答直前に同じ選択と認可を照合し、別依頼として開始した個別照会が、待機中に監視対象へ切り替わった場合も以前の許可で公開しない。通常完了後の結果の取得は、既存の現在認可で扱う。

Gitホストの候補一覧では一要求内だけで、同じホスト・本人資格のページを共有する。複数ページの場合も、同じインストールまたはリポジトリ一覧の同じページを候補ごとに取り直さない。GitHub Appによる監視では、対象リポジトリと利用者の安定IDが同じ進行中照会を共有する。利用者名は照会用の手掛かりとして安定IDごとに最長5分だけ保持し、旧名の不存在または権限応答の利用者ID不一致で破棄する。権限自体は毎回照会し、実際の権限応答でも安定IDを検証して、照合の前後で対象を確認する。

共有画面のGit接続先の正式読取りは通常、最初の本文を読む前と応答直前に行う。記録の列挙後、成果物の本文を一括で開く前、次の記録ページへ進む前は、当該要求の認可・登録・Manifestを再確認する。同じGit設定とディレクトリ実体を確認できた場合だけ、今回の要求で得た接続先を再利用する。差異や観測不能では正式に読み直し、接続先が変わっていれば次の本文を開かず拒否する。無関係な設定変更だけでは拒否しない。成果物一覧では本文を開く前にメタデータ観測を合流させ、一文書ごとの管理状態照会を行わない。開いた各ファイルについて、その読取り前後の実体照合は維持する。

Project詳細・記録詳細・接続画面はServerの開示済みデータをWorkbench UIで描画する。ブランド画像の選択と文書検索欄・Portfolio検索欄の表示はUIが所有し、ビュー応答にロゴURLや検索値の折返しを含めない。HTTPは同一Originの固定ロゴを従来どおり配信する。文書の絞込みは開示済み一覧に対してUIが行い、Portfolioの検索・継続位置の検証はServerに残す。作業Treeと差分は単体・共有とも `service/repository.ts` の同じ観測を使い、観測失敗は部分成功に変換しない。

`GET /api/session` はWorkbenchの起動入口とする。単体は起動リポジトリID・操作用トークン・構成済み操作を200で返す。共有は本人確認済みなら200で操作案内（モードと表示案内）だけを返す。本人の名前・役割・管理権限は `GET /api/access/me` から取得する。未ログインなら401の `login_required` の `details` に操作用トークンとログイン提供元を付ける。本人確認を観測できない場合は案内や本人情報を返さず503とする。この入口ではGitホスト、登録リポジトリの本文、概要や実行状況を取得しない。主画面を一括で返す経路は設けない。プロジェクト（Project）や記録の一覧・詳細は用途別HTTP APIまたはMCPを使用し、認可・取消・対象照合・欠測の扱いを維持する。

リポジトリ文脈の `GET /api/repositories/{repositoryId}/context` は、共有で読取りに成功すると同じ認可結果から `X-CRDD-Workspace-Access: read | write` を添える。本文は既存のリポジトリ文脈で、単体・失敗時・Project横断取得にはこのヘッダーを付けない。表示の案内にだけ使い、後続の書込みを許可する根拠にはしない。

概要の主画面にProject一覧やその検索結果を含めない。Workbenchは `GET /api/projects` からProjectのID・状態・認可済み情報源のIDと状態だけを取得する。選択リポジトリ、検索、状態を継続位置に結合し、別条件の継続位置は正常ページへ補完しない。詳細本文はProject個別リソースで取得する。明示の概要再取得後は、古い一覧を表示せず、新しい認可済みページの到着を待つ。通常の一覧読取りと、単体概要の文書更新後のサーバー内キャッシュ更新は、どちらも利用者向け通知を消費しない。

共有のリポジトリ未選択画面も同じ `GET /api/projects` を利用する。未選択の概要応答は現在の本人確認とログイン案内だけを返し、Gitホストやリポジトリ本文を読まない。未ログイン時は一覧を要求しない。空一覧・観測不能・本人確認の拒否は別の結果とする。本人が失効した場合は、Gitホスト照会中の確定失効も含め、一覧は401を返して再ログインを案内する。Project Contextを確認できた情報源だけを選択可能にし、継続位置の不成立は先頭ページの成功に置き換えない。Gitホスト連携の解除中は古い一覧を隠し、終了後は現在の連携から再取得する。

WorkbenchはAI履歴を `GET /api/repositories/{repositoryId}/ai-history` から取得する。HTTPとMCPは同じAI履歴サービス（`service/activity.ts` の `readAiHistory`）を使い、現在の認可で選んだリポジトリ1件に読取りを限定する。読取り開始前と公開前に対象と認可を照合し、開始後の取消では成功本文を返さない。無効な継続位置は先頭ページに補完せず400とする。Workbenchは応答のリポジトリIDと各段の形式を照合し、選択変更や再取得で古い要求を取り消す。各段の入力・出力・キャッシュ読取り・キャッシュ書込みのトークン、Provider報告の所要時間と費用は、Provider報告の値が記録されていれば表示し、無ければ「未観測」と表示する（未観測を推定値で補わない）。推定値が記録された場合は「（推定）」として、Providerの報告値（「（Provider報告）」）と区別して表示する。

同じ画面に表示する操作の履歴は `GET /api/repositories/{repositoryId}/history` を使う。日時・操作者・操作・結果・対象のIDのみを表示し、AIの各段の使用量とは合算しない。選択の変更時に古い読取りを取り消す。取得不能・記録なし・次のページは、それぞれの履歴で独立して扱う。

作業ツリーのフォルダ一覧と差分本文を概要に含めない。Workbenchは `GET /api/repositories/{repositoryId}/workspaces/direct/tree` にフォルダと継続位置を、同じ作業領域の `/diff` に選んだファイルと `comparison=staging` を渡す。変更一覧と公開先の表示は同じ作業領域の `/status` から取得する。この経路はクエリを受け付けず、変更を観測できない場合は503とする。画面はそれを変更なしに置き換えない。単体は起動時の対象が現在のManifestと一致することと、ローカルGitのメールを確認する。この前提は読取りだけでなく、単体のObjective・Task・試行・判断・作業領域の書込みにも共通である。Manifestがない場合は `repository_manifest_missing`、Gitのメールを読めない場合（Git設定を読めない場合を含む）は `git_principal_unavailable` で403を返す。保存先またはManifestを判断できない場合（壊れたManifest等）は、読取り・書込みとも503の `execution_definition_unavailable` とする。Manifestの `repositoryId` と一致しない別のリポジトリIDを指定した読取りは、他の作業経路と同じく403の `execution_definition_unavailable` とする。MCPは403の二つの理由で `{status:"blocked", reason}` を返し、判断できない場合は作業領域・Git・子の操作で `{status:"unconfirmed", reason:"workspace_unavailable"}`、それ以外の操作で `{status:"unconfirmed"}` を返す。Workbenchは作業領域パネルに理由を表示する。Project Contextで対象を代わりに確認する経路はない。共有は登録先と本人のGitホスト実効読み取り権限を使う。両モードとも公開前に現在の対象を再確認する。登録済みIsolationでもこれらの経路に作業領域IDを指定する。MCPは `crdd.get_workspace_tree` と `crdd.get_workspace_diff` で同じツリー・差分を読む。Workbenchはツリー応答の作業領域IDとフォルダ、ステージ差分応答のリポジトリ・作業領域・ファイル、状態応答のリポジトリ・作業領域を照合し、選択変更や再取得で古い要求を取り消す。

Project詳細画面は `GET /api/projects/{projectId}` で、現在開示できる情報源だけを取得する。リポジトリを選択している場合は `GET /api/repositories/{repositoryId}/context` を使い、画面側で応答の識別子と選択を照合する。共有モードで未ログインの場合だけ、共通の表示APIからログイン画面を取得する。

TopicとMeetingの詳細・編集後の再取得は、対象リポジトリの各詳細RESTリソースを使用する。応答に含める操作可否は、本文と関連を読むときに確認した権限から得る表示用の値であり、書込みを許可する資格ではない。各書込みの受付で、要求元、現在の権限、対象を確認する。保存側が排他内で次の改訂を決める。対象リポジトリの指定がない単体のリンクでは、共通画面の取得で起動リポジトリを解決してから詳細を読む。

変更正本は `GET /api/repositories/{repositoryId}/changes/{changeId}`、Project Contextが参照する成果物は `GET /api/repositories/{repositoryId}/artifacts` に分ける。成果物は `path` を指定しなければ公開対象の一覧、指定すれば同じ一覧に含まれる文書の本文を返す。Workbenchは一覧をこの経路から取得し、概要では計算しない。本文の応答はリポジトリ・範囲・種別・識別子・原文だけを返し、表示と戻り先はWorkbench UIが組み立てる。共有では一覧・本文を読む前と公開直前に現在の認可を照合する。画面の `route` 値で別リソースを選ぶ経路は設けない。

Project一覧は認可されたリポジトリのIDだけを含み、共有のProject Context詳細は指定したリポジトリとProjectの組だけを投影する。単体では起動リポジトリのManifestで対象を確認し、文書モデルの固定読取りを使用する。共有では、すべての登録先で現在の本人とGitホストの実効読み取り権限を照合する。GitHubでは提供元固有の条件としてAppの権限も確認する。HTTPとMCPは同じProject投影を使う。

`GET /api/repositories/{repositoryId}/ai-history` と `GET /api/repositories/{repositoryId}/ai-history/{attemptId}` は、画面の組立てと分離した保存済みのAI履歴の照会である。認可は既存のリポジトリ読取りと同じで、単体は起動リポジトリだけ、共有はブラウザーセッションと、指定先に対する本人の現在のGitホスト実効読み取り権限を要求する。

| 経路 | MCP | 入力 | 結果 |
|---|---|---|---|
| 一覧 `/ai-history` | `crdd.list_ai_history` | `limit`（1〜50、既定20）、`cursor`、`status`、`provider`、`model`、`role`、`from`、`to`。各一回だけ、未知の項目は400 | `{repositoryId, stages, nextCursor}`。段は開始の新しい順。各段の使用量 `inputTokens`・`outputTokens`・`cacheReadTokens`・`cacheWriteTokens`・`providerDurationMs`・`cost` はProvider報告の値だけで、未観測は `null` |
| 詳細 `/ai-history/{attemptId}` | `crdd.get_ai_history` | クエリなし | `{repositoryId, attemptId, taskId, objectiveId, startedAt, endedAt, status, stages}`。段は開始の古い順 |

結果は分類値・ID・数値だけで、自由文の診断を含めない。対象・認可・記録が無ければ404（`ai_history_unavailable`）、条件の不正は400（`invalid_request`）、保存の観測不能は503（`ai_history_unavailable`）とする。MCPは単体で `repositoryId` を省略でき、共有では必須とする。集計の入口は設けない。両者は[CoordinatorのAI履歴読取り](../coordinator/03_Task_Architecture.md#activity-read-contract)を共用し、認可または実体の再照合に失敗したら結果を返さない。旧 `/activity` と `crdd.get_execution_activity` は撤去した。

Topic・Meetingのリソース別HTTPとMCPは同じ記録操作を使う。単体の対象は起動リポジトリ、共有の対象は明示した登録リポジトリである。共有では本人のGitホスト実効権限を読取り・書込み別に確認し、GitHubではAppの権限も確認する。旧Bearerやロール別公開範囲で代替せず、確定前・公開前にManifestと認可済みの対象が変わっていないことを確認する。Workbenchは対象リポジトリと記録をURLで指定し、操作に対応する要求を一度だけ送る。削除は画面で確認して本文なしのDELETEを送り、他の記録から参照されている場合は409を返す。保存の確定・競合による拒否・結果未確認を操作の応答で区別し、画面の再取得は書込みを再送しない。詳細から削除した通知はブラウザー内で遷移先にのみ渡し、画面取得の応答に操作結果を混ぜない。

AI選定の対象確定・現在認可との再照合、技術カタログと設定の取得は `service/configuration.ts` が担当する。設定の読取り・保存はConfig Modelを使う。成果物の選択と本文取得は `service/project-context.ts` が担当する。HTTPはフォーム解析と処置前後の応答区分を維持する。`service/repository.ts` はGit公開先を処置前に再照合し、不一致なら発行しない。書込みは結果の確定までを扱い、概要の再計算や作業ツリーの再観測を行わない。画面は必要な場合に作業ツリーの専用GETを読み直し、その失敗で確定済みの書込み結果を変更しない。

Topic／Meetingの公開名、経路、入出力と診断は `transport/catalog.ts` の操作表を正本とする。HTTPはURLから、MCPは引数から対象IDを取得し、同じ入力組立てから `session/access.ts` の認可済み操作へ接続する。Topicの昇格とMeetingの成果処置の入力確認は各リソースのサービスが担当する。Outcomeの処置では、HTTPのURLで指定したMeetingとOutcomeのIDを本文に重ねて指定しない。一覧画面はTopic、Meetingの順で読み、カーソルの未指定と空文字を区別する。書込みの成否と、次の画面取得の成否は別にする。

本体構成Rootが下位の公開APIへ直接依存する。ここでいうAdapterは要求・結果の局所変換であり、下位へWorkbench専用Portを注入するFrameworkではない。技術カタログはAI Adapter、リポジトリ設定の検査と保存は構成モデル、試行の選定はCoordinator、共有の設定管理の認可はAccess Management、成果物CRUDは文書モデルが所有する。

## 4. 実行・配置モデル

```text
[Local Repository Mode]
React Browser UI ── localhost ── Node Workbench Server ── Repository-local Ports

[共有モード]
React Browser UI ── Workbench API ── Access Managementの現在認可 → 文書モデル等の内部能力（同一Process）

[同一Hostの共有配置]
React Browser UI ── Workbench API ── Access Managementの現在認可 ── 同Host専門Package
独立MCP Server ── 同じ専門Package（Workbenchとの相互依存なし）
                                                         └ 現在認可済みRepositoryだけ

[Build]
React／TypeScript Source ── Vite ── fixed Browser Bundle
                                      └ Node Serverがexact allowlist配信
```

- Local Serverはloopbackだけで待ち受け、任意Interfaceへ公開しない。
- リポジトリ単体利用は共有ログインを要求しない。
- 共有では、現在の本人セッションと登録をアクセス管理で照合し、内容操作に必要な本人の実効権限を対象のGitホストで確認する。同一プロセスの直接呼出しでも認可を省略しない。単体は起動リポジトリに閉じ、共有の権限へ昇格しない。
- UI配布物はViteの派生物であり、UI Sourceとは別の設計正本にしない。`40_Develop/workbench-ui/dist/client` 直下の `index.html`、`workbench.css` および `assets/workbench-client.js` を、Buildなしで起動可能な配布物へ含める。Coordinatorの実行閉包にWorkbench配布物を無条件で加えず、Workbench配布・公開Assetの完全性とCoordinator署名範囲を区別する。Build不能、配布集合外、Asset欠落またはallowlist外要求では固定・起動・配信を拒否する。旧Pathは移行前のEvidenceとしてのみ扱う。
- Node Serverは空のDocument Shell、固定AssetおよびJSON Read Modelだけを配信し、Browser Clientが全画面DOMをClient-side Reactで構築する。JSONはログイン資格、Gitホストのトークン、秘密鍵、Host Pathおよび永続的な権限情報を含めない。同一Originの操作トークンは本人確認や業務上の権限を付与しない。SSR、Hydration、Raw HTML Fragmentおよび既存DOMの再読取りは行わない。
- React要素を生成するPanelと共通表示ComponentはBrowser Clientだけがvalue importする。Node CLI／Serverから到達するRuntime依存GraphはApplication、Read Model生成、Authority、HTTPおよび固定Asset配信だけを含み、React／React DOMまたはBrowser描画Moduleへ到達しない。型参照はRuntime依存として扱わないが、value import／再Export／dynamic importは配布候補固定前に閉集合で検査する。
- Browserを閉じたことだけでServer終了を推定しない。明示shutdownまたはOwner Process終了でlistenerと進行中requestを回収する。
- Next.js／Server Action、Desktop wrapper、OS tray、auto update、installerは`N/A`: 現在の利用者成果に必要な根拠がなく、Node側の既存Authority境界と責務が重複する。

Server内部では `startWorkbench`（起動と終了Handle）、`readWorkbenchServerConfiguration`（非秘密設定）、`readLocalProjectContextDocument`（起動時の単体文脈）、`readAuthorizedOwnerArtifactCatalog`／`readArtifactMarkdown`（認可済みの一覧／選択本文）、`readAiHistory`（対象リポジトリのAI履歴読取り）、`readAiSelectionView`（Repository設定・技術対応投影）を使う。旧Profile投影二APIは撤去する。公開するのは `./cli` と `src/index.ts` のクライアント向け応答型だけであり、`./api`・`./mcp` の互換サブパスは置かない。

配布入口は `template/tools/crdd-server.ts`。同じCLIが通常HTTPとMCPを起動し、[Coordinatorの管理サブコマンド](#coordinator-management-cli)も受け付ける。`--mcp-stdio` はMCPの搬送だけを変更する。引数と出力・終了は[利用手順](../../../19_Workflows/04_MCP_Server.md)に従う。HTTP Bindは127.0.0.1固定。公式ロゴと生成UIは配布Checkoutから読み、採用Repositoryに同じ資産の配置を要求しない。Credentialを引数に取らず、共有の不成立から単体へ切り替えない。

### 4.1. 接続と操作の直接Owner接続

Workbenchは単体・共有とも同Hostの専門Package APIを直接利用する。別Hostの機能を利用する場合、BrowserがそのHostのWorkbenchへ接続する。Workbench backendに別Host接続、MCP Client、loopback、REST fallbackを設けない。旧Endpoint設定・短命接続の整理はフロントAIの移行手順が担当し、Runtime互換Readerは持たない。

| 操作 | 現行の直接接続 | 維持する結果・制約 |
|---|---|---|
| Portfolio取得 | `service/project-context.ts` → AMの現在集合 → Domain本文／集約 | 五場面、検索・状態・継続、Source分離、欠測・不明、全集合再照合 |
| Repository AI設定の取得・保存 | 共有は現在Roleと、対象Gitホストでの本人の実効権限を照合して設定APIへ接続 | 照会は読取り権限、保存は書込み権限と同じ本人の短命管理セッションが必要。設定だけを一回送信し、保存中の競合は保存側で判定する。取得不明は空成功にしない |
| AI履歴 | 選んだリポジトリの認可 → CoordinatorのAI履歴Reader | リポジトリ・継続位置の照合、開始済みReaderの終了待ち、取消後の成功本文なし |
| 操作の履歴 | 選んだリポジトリの認可 → 実行モデルの操作の履歴 | 新しい順・継続位置、同じProcessで先に受け付けた記録の待機、本文・パスなし |
| Topic／Meeting | AM集合 → Domain操作／Relation | 指定Root、CRUD、競合、Outcome全件処置後Close、昇格、現在認可と非開示 |
| Git | AMの選択Root → Version Control | Stage／解除／Commit／確認済み通常Push、現在Target相関、一回処置、結果不明と再送0 |
| 共有の管理操作 | `transport/http.ts` → `session/access.ts` → アクセス管理 | 短命の管理セッションと現在の管理権限が必要。管理書込みはMCPへ公開しない |

共有Workbenchは同一オリジンのCookieでブラウザーセッションを示し、鍵をAuthorizationヘッダーへ移さない。内容と管理の要求はそれぞれ現在の認可を確認し、取消や権限変化で公開できなくなった結果は返さない。古い表示や遅延応答は要求世代とシグナルで退け、切断を保存済み操作の巻戻しと扱わない。

最初の管理者の登録と外部アカウントの再紐付けはHostの管理CLIに限る。CLIは外部ログインで本人を確認し、確認済みの主体をアクセス管理へ渡す。WorkbenchとMCPに旧鍵の発行・提示・交換は公開しない。

起動時の `--shared` による単体／共有の明示選択と、Host設定・TLS終端の検査は公開CLIに接続する。単体は起動リポジトリのID、共有は現在の許可集合から同じID契約で選ぶ。初期化済みであることを理由に自動切替せず、設定不正時は単体へ切り替えない。サーバー起動用のCRDDリポジトリも、共有で登録され本人の対象権限が確認できる場合を除き、対象に加えない。合成環境のCLI接続成功を、実共有Host配置、実アカウントでの管理者設定、実Providerの全E2E、正式QA完成の根拠に使わない。

公開CLIの起動拒否はHost構成・初期化状態・配布素材・Repository Root等の固定分類だけを表示し、それ以外は `crdd_server_startup_unavailable` とする。元の例外本文、パス、資格は表示しない。起動失敗時に単体へ自動切替せず、SIGINT／SIGTERMは所有するServerの終了処理へ接続する。プロセス終了とListenerの不存在は別に観測し、合成Signal試験をOSのSignal搬送保証へ昇格しない。

共有運用ではWorkbenchとMCPに同じHTTPSの公開Originを明示する。一方だけの設定または不一致は起動時に拒否する。内部Listenerと `baseUrl`／`healthUrl` はループバックのまま、利用者向け `publicUrl` は公開Originとする。公開Originの受付は単一のHostと転送ヘッダーを認証前に検査し、配置不一致は421で拒否する。Workbenchの公開入口では、POSTのOrigin欠落、または提示されたOriginの不一致・重複も421とする。MCPのTool入口ではOriginを省略でき、単一の提示値が不一致なら403とする。リバースプロキシは同じHostでクライアントの転送ヘッダーを除去・上書きし、内部Listenerの到達範囲は配置担当者が管理する。CLI・配置検査の成立と、実環境のTLS終端やHost内の非信頼プロセスに対する防御の成立は区別する。

非秘密設定は起動Repositoryの`.crdd/config/workbench-server.json`。閉Schemaは任意の`publicOrigin`文字列だけで、空ObjectまたはFile不存在はlocalhost既定とする。`--shared`明示時だけ読み、portは既存CLI引数が所有する。例は[配布設定](../../../template/.crdd/config/workbench-server.example.json)。資格・Host管理情報を含めず、独自16KiB拒否と固定Bufferは設けず開いたFileの観測sizeまで全量を読む。重複・余剰field、不正UTF-8、Directory／File link、取得時File Identity不一致、Descriptorのsize・mtime不一致、read／close異常は固定拒否にする。単体起動は設定があっても共有へ自動切替しない。ReaderとCLIは接続候補であり、実TLS配置と共有縦断検証を別に閉じる。これは起動時Snapshotの検査で、取得後のPath／Directory不変を保証しない。HTTP受信量・Credential形式・許可Originは変更しない。配置Ownerが設定変更と再起動を管理する。

検証ToolのDocker InventoryはContainer／Network各256件で拒否せず、全件のID・名前・構成Hash・一意性と標準Network条件を照合する。Lifecycle診断Collectorは一通知4KiB・合計16件の量制限とoverflow状態を撤去し、全通知のSchema・Task／Operation相関・重複・元write復元を検査する。不正情報や観測不能を正常へ補完しない。HTTP応答1MiB・子Process出力／IPC・期限の別契約は変更せず、実Docker／AIの追加試験を実施した証拠にはしない。Runtime／OSの限界と致命的OOM等の結果返却非保証は残る。

## 5. Dataと状態

| 状態 | Owner | Workbenchでの保持 | 終了条件 |
|---|---|---|---|
| 選択Project／Screen／Panel | Workbench Session | 一時保持可 | Session終了で破棄 |
| Project／Portfolio Projection | Owner Artifact→文書モデル | 表示用Snapshotだけ | 再取得またはSession終了 |
| Topic／Meeting編集入力 | 利用者＋Interaction Adapter | 送信完了まで保持 | 成功、取消、明示破棄 |
| Git Tree／Diff／Stage状態 | Version Control Adapter | 観測結果とIdentityだけ | 再観測またはSession終了 |
| Runtime Activity投影 | Coordinator内State | 一回の表示用Snapshotだけ | 再観測またはSession終了 |
| 現在のマイルストーン | `GET /api/repositories/{repositoryId}/milestones/current` の `milestone`。補足の `releasePlan` はロードマップの現在指定と `99_Roadmap/03_Releases.md` の対象が一致した場合だけ値を持ち、それ以外は `null`。対象の版は `milestone.milestoneId` で表し、`releasePlan` には持たない | マイルストーンのID、成果、前提、対象外を表示する。補足計画があれば期限、リスク、対象範囲、依存、判断を併記する。現在指定なしと観測不能を区別する | 再取得またはセッション終了。別の計画を保存しない |
| 品質文書 | 成果物一覧と本文の取得経路 | Quality Centerの原文は取得可能。Workbench専用の品質パネルや投影は持たない | 原文はリポジトリ側の品質成果物に保持する |
| Documentation | Roadmap詳細、Project Context Owner Relation | 検証済みPathとtitleだけ | 再観測またはSession終了。内容はOwner Artifactが正本 |
| 共有のブラウザーセッション | Serverのセッション管理 | ブラウザーにはセッションCookie。外部資格を画面JSON、URL、Repository、logへ保存しない | 満了・失効・ログアウト・Server終了で利用終了 |
| 共有のTopic／Meeting対象Repository | 現在認可済みの登録とGitホストの実効権限→文書モデルの投影 | 現在の選択IDだけ。Source本文や認可を画面状態に複製しない | 対象外になった時、明示切替またはセッション終了で破棄 |
| 公式ロゴ | Official Asset Governance | 読取り専用Assetとして配信 | Server終了 |

WorkbenchはCurrent Projectionを独自Databaseへ複製しない。将来Cacheを導入する場合も、Source Identity、Currentness、Coverage、失効条件を持つ派生物として別途設計する。

## 6. InterfaceとInteraction境界

| 入口 | 入力 | 出力 | Authority／Effect |
|---|---|---|---|
| Screen Load | Project、Screen、Cursor、Filter | View Model、Coverage、Continuation、Failure | 読取りAuthorityを追加しない |
| Topic／Meeting操作 | URLで指定した対象、検索条件または操作ごとの書込み入力 | 読取り結果、書込み確定、状態の衝突、結果未確認 | 現在認可で共通の記録操作を呼ぶ。利用者に改訂照合を要求しない |
| Repository観測 | 検証済みRoot、対象Path／Revision | Tree、Diff、Staged、Unstaged、Untracked、Conflict | 読取りのみ |
| Stage／Commit／Push | 選択差分、Commit内容。送信は単体では確認済みRemote／Branch／Commit、共有では指定Commitと認可済みの登録先 | 段階別結果、残る差分、unknown | 明示Authorityを既存Version Control Portへ渡す。Force Push 0 |
| Taskの試行 | 選択したTaskとWorkspace | 今回の試行を識別するIDと観測状態 | 受付・完了・取消を区別し、Commit・マージ・pushは別操作にする |
| 作業領域どうしの取り込み | 取り込み先Workspace ID、取り込み元Workspace ID、取り込み元コミット | merged／already_integrated／blocked／unconfirmed、マージ結果、`staleSubmodules`・`retiredSubmodules` | 両方の実行枠を取り、二親マージを照合する。Stage・Commit・Pushは発行しない |
| Runtime Activity | Project ID、任意Event Cursor | observed／absent／unknown、Objective／Task件数、判断・Recovery・次処置、Project限定Event Page | 読取りのみ。Runtime正本、状態遷移またはRecovery Authorityを生成しない。EventはExecution Intelligence Storeから新しい順・上限付きで投影する |
| 成果物 | 認可対象リポジトリの現在の公開対象一覧に含まれる相対Markdownパス | ロードマップ、Quality Center、参照文書の原文 | 読取りのみ。公開対象外のパス、外部URL、親参照およびリポジトリ越境を拒否する |
| Milestone | `GET /api/repositories/{repositoryId}/milestones`、`/milestones/{milestoneId}`、`/milestones/current` | `01_Roadmap.md` の版別の表を一覧・個別で返す。`current` は同じ節の現在指定を読み、対象が常に現在の版のため `state` を返さない。IDの指定では `state`（`current`・`published_baseline`・`unspecified`）を返す。リリース計画は現在の版で対象IDが一致した場合だけ `releasePlan` に含め（対象の版は除く）、それ以外は `null`。MCPの `crdd.list_milestones` と `crdd.get_milestone`（現在の取得は `milestoneId: "current"`）と読取り権限・結果を共用する | 版未定の項目は一覧に含めない。指定されたIDがない、または現在指定がない場合は404、ロードマップを読めない、現在指定が重複する、または指定が一覧にない場合は503、明示的な権限拒否は403 |
| Repository AI設定管理 | 対象はURL、本文は二役割の既定値と分類・上書きを含む `{config}` のみ | saved／conflict／blocked／unknown、成功時Snapshot | [共有のAI選定の認可](#リポジトリ別ai選定の設定と保存)に従い、本人のGitホスト権限を照合する。保存時は短命管理セッションも必要。Host Catalog・Profile CRUD・MCP設定管理は持たない |

Objective・Taskの一覧は `milestoneId` を省略すると全件を返す。版ラベルならObjectiveの保存値との一致、`none` なら未割当だけをページ分割前に選ぶ。Taskは所属Objectiveの値を参照し、所属なし・所属先が未登録・版が未割当の場合は `none` に該当する。所属先の保存を確認できない場合は未割当とみなさない。`current` は一覧では受け付けず、利用側は `/milestones/current` で得た版ラベルを使う。Objectiveの登録・部分更新で `definition.milestoneId` を設定し、部分更新では省略で維持し、`null` で解除する。Taskの登録・更新・保存・取得結果に版ラベルは持たせない。保存時にロードマップの存在は確認しない。Workbenchは取得した版一覧に載っていない割当だけを警告し、未割当と一覧の観測不能を警告の根拠にしない。Objectiveの版変更時も所属Taskを書き換えない。

マイルストーンのIDは `Phase1`、`Stage1`、`v0.22.0` など、案件ごとに決める。先頭は英数字、以降は英数字・`.`・`_`・`-` とし、128文字以内とする。`current` と `none` は予約値であり、割当IDには使わない。現在進めているものは `01_Roadmap.md` の「版ごとにできるようになること」節に `現在のマイルストーン: Phase1` の形で1件指定する。表の順序やリリース計画の対象からは推測しない。この節を使っていないロードマップは一覧を空とし、現在未設定として扱う。同名の節が複数あれば不整合とする。

### 6.2. 通常管理の入力・結果搬送

共有Workbenchは、現在の利用者の管理操作を[アクセス管理の公開契約](../access-management/01_Architecture.md#public-surface-closure)へ渡す。単体モードは共有の管理操作を提供しない。画面の操作可否は案内に使い、変更前の現在認可・対象と保存時の改訂はアクセス管理が確認する。MCPから管理書込みを受け付けない。

| 操作 | 入力・対象制約 | 表示する結果・保持条件 |
|---|---|---|
| ユーザー登録・招待再発行 | 予定ロール・表示名と招待先、再発行時は既存ユーザー。managerの対象はdeveloper／manager | 招待を本人の外部ログインで引き受ける。招待だけで内容の権限は付与しない |
| 表示名変更 | 既存userId・新表示名。managerの対象はdeveloper／manager。administratorの表示名を変えられるのはadministratorだけ | 名前だけを変更し、ID・ロール・外部ログインの紐付けを保持する |
| 既存Role変更 | 既存userId・前後Role。managerは両方developer／managerのみ | administratorの付与・解除・降格はadministratorのみ |
| リポジトリの登録・解除 | 対象を指定。manager／administrator | 登録だけでは内容を取得できない。解除後は新規利用を拒否し、対象外の登録、リポジトリ本体とデータは保持する。登録解除の応答は実行の取消や資源の終了を確認した結果ではない |

未知対象・必要状態不明・改訂競合は新しい変更を加える前に止める。管理操作の拒否から、本人に許可された内容の読取りも拒否されたとは判断しない。

検証対象は操作別の現在認可、managerによるadministratorの表示名・ロール変更の拒否、期待改訂の競合、登録解除後の非開示、対象外と本体の保持、保存結果と清掃不明の区別とする。管理ロールとGitホストの実効権限は別に確認する。旧方式の操作数・権限分担・公開範囲を現行評価へ流用しない。

<a id="621-非鍵管理の接続候補"></a>

#### 6.2.1. HTTPの管理操作と結果

現行の共有Workbenchは、現在の本人、利用者一覧、登録済みリポジトリ一覧をそれぞれ取得する。通常三Role本人はAM `readCurrentAccess`の直接呼出しで取得し、管理一覧から名前・Roleを推定しない。利用者・登録リポジトリの管理一覧と管理書込みはWorkbenchのHTTPに限り、管理書込みは管理セッションで受け付ける。MCPのアクセス管理は現在の本人照会だけを提供し、WorkbenchからMCPは呼び出さない。AM内部managementOperationsをSurface提供済みの能力へ変換しない。管理read・保存の非秘密結果はAM共通投影を使い、Browserで閉shapeを検査する。新しい管理Store／結果mapper／Role規則を追加しない。

操作別のHTTPリソースを使い、Workbench独自の管理Store・ロール判定・結果契約を作らない。リポジトリ登録は共有Workbenchの明示操作に限り、サーバー上の許可ルート内の対象を指定する。利用者一覧と登録リポジトリ一覧にはMCPの入口を設けない。

画面は利用者一覧と登録リポジトリ一覧を別の改訂付きで保持する。本人名は現在接続している本人の投影を使い、管理一覧をdeveloperへ開示しない。二つの読取りが異なる改訂なら同じスナップショットとは扱わず、保存フォームから一覧の改訂は送らない。保存後は現在値を取り直し、競合・応答喪失で自動再送しない。画面に操作を表示するだけで認可は成立せず、AMが要求ごとに確認する。

管理書込みは登録されたメソッドと対象別URL、短命の管理セッションを使う。Origin・Host・媒体型・本文上限と操作確認値はHTTPの受付で確認する。本文のある管理書込みは、ほかの共有操作と同じ本人ごとの本文受付枠（同時2件）を解析中だけ使う。枠が満杯なら本文を読まず `503 request_body_capacity_unavailable` を返して接続を閉じる。本文のない登録解除は枠を使わない。開始前取消では保存せず、開始後は同期保存を待って応答を処置する。管理保存領域やMCP資格をブラウザーの入力にしない。登録対象のフォルダはサーバー側の所在として案内する。

保存確認済み、拒否、保存結果未確認、保存確認後の清掃未確認を区別する。確認済みの変更を「変更なし」へ丸めず、登録解除からリポジトリ本体の削除や開始済み実行の終了を推定しない。次の要求では現在の認可を判定する。管理結果・改訂に秘密・内部パス・ロック回復参照を含めない。

非鍵管理の公開結果形式は[Access Managementの保存とAPI](../access-management/02_Management_State_and_API.md)が所有する共通投影の閉Unionと固定失敗分類を使う。Workbenchで別の保存結果型や自由文字列理由を定義せず、直接AM利用時も同じ公開投影へ変換する。先行材料処置と新出版準備、既知出版後のLock終了不明を区別し、非公開secondaryを推測しない。

### 6.3. 初回Host設定の案内

最初の管理者は、Serverを動かす端末で `crdd-server --initialize` を明示実行し、外部ログインで確認した本人を登録する。既存管理者がログインできなくなった場合は、同じ端末で対象を指定して `crdd-server --link-admin` を使う。引数・事前設定・確認の手順は[共有Serverの利用手順](../../../19_Workflows/04_MCP_Server.md)を正本とする。

WorkbenchとMCPは管理者の初期登録・再紐付けを実行せず、旧接続鍵の入力や提示も行わない。接続の失敗を未初期化と推定せず、安全な初期化可否はHost管理CLIとアクセス管理の保存操作で判定する。旧鍵方式の経緯は[切替計画](../../../99_Roadmap/Changes/CHG-000082/google-management-session-plan.md)に記録する。

## 7. Visualと公式素材

- Visual Baselineは[Direction A](../../../04_UI/Details/Visual/workbench-hero/visual-baseline.md)を使用する。
- FontはNoto Sans CJKを基準とし、存在しないWeightの合成を無効にする。
- 左上のApplication Brandには`crdd-brand-icon-512x512.jpg`を表示する。
- Assetが取得不能な場合は、壊れた画像のまま成功表示せず、Brand Asset failureを診断可能にする。類似アイコンを自動生成しない。
- 320〜1920 CSS pxと100%／200%／400% Browser Zoomの評価契約をProductionへ継承する。
- 汎用Web ProductとしてDesktop、Tablet、Mobile相当Profileをすべて評価する。全Profile Passを必須にせず、人間が理由付きで許容した不適合を明示する。

## 8. FailureとRecovery

Topic／Meetingの書込みは、HTTPメソッドとURLの対象を固定し、同一Originを要求する。削除は本文なし、その他は閉じたJSONとする。固定ID・操作別参照とDocument Modelの公開解析によるMarkdown検証を配送前に行う。入力不正は400 `invalid_request`、異なるOriginは403、対象が利用できない場合は404とする。作成のURLへ記録IDを含めず、期待改訂は要求しない。`owner`／`none`の参照へID制約を追加しない。

確定した書込みは作成201、その他200、確定した拒否は409で返す。保存先の故障や、保存を開始した後に結果を確認できない場合は503とし、出力から巻戻しや未保存を推定しない。取消済みの要求へ成功本文を返さない。`QA-000005`の`CPR-IT-012`で故障分類、`CPR-IT-010`で正常操作・競合・削除確認を検証する。例外本文・Path・秘密は公開しない。

| Failure | 保持するもの | 禁止 | Recovery |
|---|---|---|---|
| Projection partial／unavailable | 観測済み範囲、Source、Coverage | 完全状態への畳込み | 再投影、Owner Artifactへ移動 |
| HTTP request切断 | Request Identity、Effect発行状態 | 結果不明の暗黙再送 | 状態再確認、安全な再入場 |
| Topic／Meeting conflict | 入力、対象Identity、比較可能な差 | 最新値への無断上書き | 再読込、差分確認、取消 |
| Remote Repository未選択／現在認可範囲外 | Remote接続状態と認可済み集合からの文書モデルの投影 | Local Repositoryの代替表示、ID知識によるAuthority生成、対象存在の推測 | Access Managementの現在認可を再評価し、許可済みPortfolioから明示選択 |
| Git観測不能 | Project Context、最後に確認したRevision | 空TreeやClean扱い | Repository再観測、外部Git Client |
| Push結果不明 | Remote、Branch、Commit、相関情報 | 自動再Push、Force Push | Remote状態の再確認 |
| AI Provider失敗 | 確認済み事実、保存済み分析、依頼種別、入力 | 推論を事実化する、結果が不明な試行を成功として扱う | 同じ試行の再観測、別の明示選択／Repository設定、元Screen |
| Workspaceのマージ先・競合 | 取り込み元のコミットID、対象Workspace、正本の現在ブランチ、操作結果 | 別の変更の取り込み、競合の自動解消、暗黙再試行 | Gitの途中状態と結果を確認し、利用者が明示的に処置する |
| Runtime状態未接続／観測不能 | Project Contextと観測理由 | Objective 0件、完了または直前値への畳込み | State Query Adapter接続、再観測 |
| Owner Artifact欠落／越境／観測不明 | Project ContextとCatalog観測理由 | 部分Catalog公開、任意Path探索 | Catalog全体をunknownとしOwner側を確認する |
| Logo／CSS取得失敗 | Application request状態 | 代替Brandの創作 | Asset経路診断、再取得 |
| React Client Bundle欠落／不一致 | Server起動前のBuild結果 | HTMLだけを完全なReact移行として表示、任意Asset配信 | Vite Buildを再実行し、固定Assetの存在とHTTP契約を再確認 |
| JSON Read Model取得失敗／不正 | 固定Document Shellと取得失敗理由 | 空画面、直前値またはBrowser推測での補完 | 同じRoute条件で再取得し、Server側Owner Artifact／Adapterを診断する |

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | 起動リポジトリに閉じる単体と、認証・Gitホスト認可が必要な共有がある。 | 共通の操作と起動モード別の受付 | 共有に必要な認可を単体経路で代替しない。 | モード追加時は画面と情報開示を再評価する。 | `workbench.mode-variation` |
| Common Contract | Required | 複数入口で同じView StateとInteraction Resultを使う。 | 共通View Model／Result Contract | Surface固有語彙をDomain結果へ逆流させない。 | 契約変更は全Adapterと画面へ波及する。 | `workbench.component-boundary`<br>`workbench.view-state` |
| Creation／Selection | Required | Project、Mode、Connection、作業分類と任意の明示AI選択を扱う。 | Selection Service／Screen Context | 利用不能対象を暗黙選択しない。 | 選択規則変更はNavigationとAuthorityへ波及する。 | `workbench.mode-variation` |
| State-dependent Behavior | Required | loading、partial、unknown、Effect前後で許可操作が異なる。 | View State Machine／Interaction State | unknown時に成功や再実行を既定にしない。 | 状態追加は全Screenと試験へ波及する。 | `workbench.view-state`<br>`workbench.interaction-sequence` |
| Composition／Recursion | Required | 15 Screenと反復PartからProduct固有Patternを発見する。 | React Shell、SCR／PRT Composition、後段CMP昇格 | Heroを先に抽象化せず反復根拠から昇格する。Server FragmentをComponent境界として持たず、Browser ReactがCompositionを所有する。 | React ComponentまたはCMP追加時はScreen Coverageを再評価する。 | `workbench.screen-composition` |
| Lifecycle Ownership | Required | Server、request、session、child processを所有する。 | Runtime Owner／Shutdown Coordinator | 終了後に所有資源を残さない。 | lifecycle変更はIT／STへ波及する。 | `workbench.resource-flow` |
| External Boundary | Required | Git、ログイン提供元、Gitホスト、AI提供元、ファイルシステムを扱う。 | 境界別Port／Adapter | 一境界の成功を他境界へ流用しない。 | 境界追加はAuthorityとE2Eへ波及する。 | `workbench.interface-boundary`<br>`workbench.failure-recovery` |

### HTTP APIとMCP stdioの開発計測

開発計測では、毎回新しい合成リポジトリと実際の単体CLIを使い、最初のObjectiveの作成と、その1件が入った一覧の取得を両方の入口で比較する。[実行手順](../../../19_Workflows/04_MCP_Server.md#http-apiとmcp-stdioの性能計測)はワークフローに置く。

起動と要求の時間は分け、要求は送信から応答本文の解釈までを測る。HTTPの初回値にはTCP接続の確立を含むため、搬送方式だけの差ではない。Git起動回数とOrigin照会の回数は要求ごとの差分を返す。合成領域の準備、計数値の取得、初期保存と照会で得た改訂の照合、終了処理は要求時間に含めない。計測は既存リポジトリの状態・実AI・Docker・外部サービスに触れない。共有HTTPのOAuthやGitホスト認可、MCP Streamable HTTPの待ち時間を示す値ではない。正常終了を確認できない場合は今回の合成領域を保持し、その場所を表示する。

## 10. Reality Audit

### 切替前の実装照合（履歴）

移管前の旧経路と当時の能力の比較は[切替前のWorkbench観測](../../../99_Roadmap/Changes/CHG-000082/change.md#workbench-pre-oauth-history)へ移した。過去の局所結果は、共有ログイン・管理セッション・資源別RESTの検証へ引き継がない。

## 11. Quality引渡しの要約

- localhostだけにbindし、任意Interfaceへ公開しない。
- 公開入口から公式ロゴを含むDirection A Shellを表示できる。
- Node Serverが固定Document Shellと画面向けJSONを同一Originで返し、Vite Bundleから起動したClient-side Reactだけが全画面DOMを生成する。共有の管理書込みは管理セッションと現在の権限を確認する。操作トークンだけでは認証・業務上の権限を付与せず、ログインやGitホスト連携の秘密を操作結果へ含めない。
- 単体と共有で受付と利用可能な操作を区別し、共通操作の結果の意味・状態・失敗分類はそろえる。
- 欠測、非開示、部分成功、結果不明を完全・空・失敗へ畳まない。
- Effectを伴う操作ではAuthority、要求、受理、Effect、結果、終了後状態を分ける。
- 320〜1920 CSS px、100%／200%／400% Zoom、Keyboard順、文字下限、操作対象、ContrastをProduction DOMで評価する。
- 終了後に所有する待受、要求、子プロセス、一時資源が残らないことを確認する。保存する管理状態とは区別する。

旧鍵方式のチェックリストでは、アクセス管理の責務と保存方式の候補を定め、公開MCP・ローカル呼出し・ブラウザーAPIの対応、接続世代・失効・応答喪失・終了の検証義務を整理した。登録解除と鍵操作の限定独立レビューも当時の設計に限る。現行の資源別REST・共有OAuthの検証範囲は[変更記録](../../../99_Roadmap/Changes/CHG-000082/change.md#共有アクセスmcprestの仕上げ検証中)で管理し、旧方式の判断を流用しない。

| 現行対応表 | 担当Source Definition | 担当Detail | 状態 | 戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000013、ARCH-000017 | SCR-000008／PRT-000008／BHV-000012と公式素材の表示・文書参照断面（専用記録機能は要求しない） | Partial | 意味変更はUI-000008／SPEC-000012へ、配置変更はARCH-000013へ戻す |

担当Interaction Relation: `PRT-000008.spec-000012`、`PRT-000019.spec-000024`

公式素材のPRT-000019.spec-000024は表示・導線の担当だけを接続する。由来・権利・許可用途・判断者の記録は既存の素材文書と人間の判断が所有する。専用機能の実装待ちではない。Brand表示から権利確認済みと推定せず、未評価の表示・人間確認はPartialとして保持する。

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
