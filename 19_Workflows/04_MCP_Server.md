# CRDD ServerとMCPの利用手順

状態: Candidate（v0.22.0の二Surface構成。全体検証は未完了）
担当責任者: Qual-Lab
最終更新日: 2026-12-15

## 目的と責務

本書は、CRDD配布物からWorkbench・HTTP API・MCPを起動し、共有利用の初期設定、利用者登録、ログインおよび復旧を行う手順を所有する。通信・認可・終了の契約は[MCP Transportアーキテクチャ](../06_Architecture/Details/mcp-server/01_Architecture.md)を参照する。

MCPはCoordinatorのsubcommandではない。Coordinatorの利用者向けProcess入口は[管理CLI](01_Coordinator_Runtime.md)だけであり、Taskの作成・実行はWorkbench・HTTP API・MCPから同じServerへ接続する。Executor・Docker隔離などの下位パッケージには独立した利用者向けProcess入口がないため、MCPと同じ形のWorkflowを機械的に追加しない。

## 公開入口

| 利用目的 | 公開入口 | 境界 |
|---|---|---|
| 単体Workbench・HTTP API | `node 00_CRDD/template/tools/crdd-server.ts [--port <port>] [--docs]` | HTTP APIとWorkbenchを `127.0.0.1` で提供。HTTPの `/mcp` は公開しない |
| 共有HTTP | `node 00_CRDD/template/tools/crdd-server.ts --shared [--port <port>]` | 同じ待受構成で現在の利用者と対象Repositoryの権限を要求ごとに確認 |
| 最初の管理者を設定 | `node 00_CRDD/template/tools/crdd-server.ts --initialize --provider google --port <固定ポート>` | Hostの対話端末で初期設定する。通常の共有Serverは別途起動する |
| 既存管理者の紐付け・復旧 | `node 00_CRDD/template/tools/crdd-server.ts --link-admin <管理者UUID> --provider google --port <固定ポート>` | 管理者を追加せず、指定した管理者を紐付ける |
| 単体stdio | `node 00_CRDD/template/tools/crdd-server.ts --mcp-stdio [--port <port>] [--docs]` | HTTP APIとWorkbenchを提供したまま、MCPだけstdioへ切替。HTTPの `/mcp` では処理しない |
| 利用方法 | `node 00_CRDD/template/tools/crdd-server.ts --help` | 待受を開始しない |

採用Repositoryでは、公式Release tagへ固定した完全な`00_CRDD` cloneまたはsubmoduleと、Serverの依存・Workbench UIの生成済み配布物を同じ版で用意する。公式Repository内の開発確認では `template/tools/crdd-server.ts` を使用する。ポートの省略または `0` で自動割当てする。stdio時は標準出力をMCP専用とし、起動URLと診断は標準エラーへ出す。stdin EOFまたは終了シグナルでMCPとHTTPの所有資源を閉じる。

自作パッケージの依存は同じチェックアウトへのローカルリンクであり、外部レジストリの同名パッケージへ置換しない。新しいチェックアウトでの初回導入では、`40_Develop/` 配下でパッケージの各 `package-lock.json` を使い、依存先と利用側の両方で `npm ci --install-links=false` を実行する。Serverだけの導入では推移依存先のリンクは揃わない。

パッケージから起動する場合も `@qual-lab/crdd-server/cli` が指す既存binを使う。ルートはTypeScriptの応答型専用で、ServerのHTTP・MCPを利用する場合は起動後の通信入口へ接続する。旧パッケージサブパス `./api`・`./mcp` の撤去は、HTTPの `/api/...` やMCPの `/mcp` を廃止するものではない。

配布入口は同じ版の画面配布物（`40_Develop/workbench-ui/dist/client`）とロゴの所在を、環境変数 `CRDD_WORKBENCH_CLIENT_DIRECTORY` と `CRDD_WORKBENCH_LOGO_FILE` で既存binへ渡す。binを直接起動する場合はこの2項目を絶対Pathで指定する。欠けている、または絶対Pathでない場合、Serverは待受を開始せず終了値2で停止する。

Serverの準備には `lock`、`ai-adapter`、`version-control`、`configuration-model`、`document-model`、`execution-model`、`execution-intelligence`、`docker-isolation`、`executor`、`access-management`、`coordinator`、`crdd-server` を含める。Workbenchのビルド・試験を行う場合は `visual-preview` と `workbench-ui` も対象にする。固定チェックアウトを指す `template/tools/crdd-server.ts` の起動先は変えない。

単体は信頼できる個人PC向けで、同じPC上の別ユーザーを分離する保証はない。単体では `--mcp-stdio`、共有ではOAuthで認証するHTTPをMCPの入口とする。どちらもObjective実行・判断送信・実行状態照会は通常のToolとして利用できる。単体は起動Repository、共有は指定した `repositoryId` と開発権限に結び付ける。起動や一覧取得だけで実行Ownerを開始しない。旧MCP単独コマンド・旧フラグの互換入口は設けない。

単体でObjective・Task・試行・判断・作業領域を操作するには、読取り・書込み（ステージ・解除・コミット・pushを含む）とも、起動Repositoryに次の二つが必要である。DirectとIsolationで同じであり、読取りだけの場合も省けない。CRDDを使う前に利用者が整える。

| 前提 | ない場合の理由 | HTTP | MCP |
|---|---|---|---|
| Manifest（`.crdd/config/repository-manifest.json`） | `repository_manifest_missing` | 403 | `{status:"blocked", reason}` |
| ローカルGitのメール（`user.email`）。Git設定を読めない場合を含む | `git_principal_unavailable` | 403 | `{status:"blocked", reason}` |
| 保存先またはManifestを判断できない（壊れたManifest等） | `execution_definition_unavailable` | 503 | 作業領域・Git・子の操作は `{status:"unconfirmed", reason:"workspace_unavailable"}`、それ以外は `{status:"unconfirmed"}` |

Workbenchは403の二つの理由を作業領域パネルに表示する。503は前提の欠落ではなく判断できない状態であり、403の理由とは区別する。

単体stdio・共有HTTPのどちらも、公式SDKが対応する `server/discover` 方式を使う。v0.22で採用しているSDKのこの方式での対応版は `2026-07-28`。版の判定はSDKに委ね、旧方式の `initialize` は受け付けない。クライアントにサーバー名が表示されるだけでは接続成立ではないため、ツール一覧まで取得できることを確認する。固定版SDKと実クライアントの確認範囲は[接続確認の記録](../99_Roadmap/Changes/CHG-000082/Evidence/261127_mcp-client-connection.md)を参照する。

接続応答の `instructions` には、作業を選び、試行を開始して結果を照会する流れと、レビューで停止した場合の継続判断、Git操作の順序、作業領域どうしの取り込みと上流の取得・プル、子（サブモジュール）の確認・取得・展開・追加・版の切替え・外す、子の版を切り替えた後の手順、送信の流れを含める。共有でアクセス管理が構成されている場合だけ、現在の本人・権限・Gitホスト連携を確認する `crdd.get_current_access` も案内する（単体にはないため案内しない）。この案内が接続先の画面や会話に表示されるかはクライアントによる。案内だけでは権限や実行が発生しないため、実際に使える操作はツール一覧と各操作の結果を確認する。

Codexでこの版が試験機能になっている場合、利用者の `~/.codex/config.toml` の `[features]` に `mcp_2026_07_28 = true` を指定してCodexを再起動する。単体stdioでは、さらに対象サーバーの `[mcp_servers.<名前>.env]` に `CODEX_MCP_PROTOCOL_VERSION = "2026-07-28"` を指定する。この環境変数はCodexがstdioのプロトコルを選ぶ目印であり、共有HTTPの資格やCRDD Serverの起動設定ではない。

<a id="shared-server-startup"></a>

## 共有モードの初期設定と起動

MCPとWorkbenchは独立した公開契約であり、一つの待受でも資格・認可を相互代用しない。明示 `--shared` は既存Hostのアクセス管理を使い、設定ファイルの存在で自動切替しない。最初の管理者はHost端末で設定する。利用者一覧、登録リポジトリ一覧、管理書込みはWorkbenchを使用する。共有MCPは接続している本人を確認する `crdd.get_current_access` だけをアクセス管理の操作として提供する。単体stdioでは提供しない。

1. **初回だけ**、Serverを運用するOSユーザーの対話端末で[Googleで初回設定・復旧](#google-host-setup)に従い、最初の管理者を設定する。既存管理者の紐付けを直す場合は `--link-admin` を使う。初期設定が途中、または現在の管理者にGoogleの紐付けが一件もない場合、共有Serverは起動しない。
2. [共有OAuthの起動設定](#shared-oauth-startup)を揃え、起動リポジトリで、初回設定と同じOSユーザー・同じOS標準の保存領域を使い、`node 00_CRDD/template/tools/crdd-server.ts --shared --port <port>` を実行する。公式Repository内の確認ではコマンドの `00_CRDD/` を省く。初期設定済みのHostを再起動するときは、この手順から始める。

共有Serverの状態はOSユーザーの領域に固定する。Windowsは `%LOCALAPPDATA%/qual-lab/crdd-server`、Linuxは `${XDG_STATE_HOME:-$HOME/.local/state}/qual-lab/crdd-server` を使う。保存先の識別子を指定する必要はない。同じ保存領域では、ポートを替えても二重起動できない。本番と検証を分ける場合は、それぞれ専用のOSユーザーとそのユーザー領域を使う。旧保存領域は読み込まず、自動移行もしない。旧領域しかない場合は、新しい領域で初回設定から行う。

WindowsでGit操作を行うには、Git for WindowsをホストのProgram Filesの標準位置へインストールする。作業ツリーやPATHに置いたGit、ポータブル版へは代替しない。この条件は単体でも共有でも同じ。
3. 初回管理者は起動URLをブラウザーで開き、「Googleでログイン」から紐付けたアカウントでログインする。初期設定の状態が不明なら、表示された状態を確認し、保存物を消す・上書きする・初期化し直す操作は行わない。

Gitホストへの参照や登録世代が欠けたリポジトリ登録、または版欄を含む旧形式が残っていれば、共有Serverは起動しない。欠けた登録を読み飛ばしたり自動補完したりしない。管理者の紐付け直しでは修復できないため、保存物を保全して運用担当者に確認する。単体モードはこの登録を使わない。

共有時は公開Originの両設定を同じHTTPS Originにするか、両方とも省略する。違う値や一方だけの指定では起動しない。省略時のループバックHTTPでは、ブラウザーのCookieを同じ端末の別ポートから隔離できないため、端末の利用者とローカルサービスを信頼できる検証だけに使う。共有運用ではHTTPSの公開Originとリバースプロキシを使う。`--shared` は `--docs`・`--mcp-stdio` と併用できない。どのモードでもServer自身をLANやインターネットへ直接公開しない。

<a id="shared-oauth-startup"></a>

### 共有OAuthとGitホストの起動設定

同じアクセス管理の保存領域では、ポート番号を変えても共有Serverを二重起動できない。`shared_server_lock_occupied` なら先に起動した共有Serverを正常終了させる。異常終了後などにロックが残った場合は自動回収しない。稼働中のServerや終了処理が残っていないことを運用担当者が確認するまで、再起動や手動削除を進めない。

共有の公開入口では、リバースプロキシで `/oauth/authorize`、`/oauth/token`、Provider別のログイン・招待開始（v0.22では `POST /api/session/login/google` と `POST /api/session/login/google/invitation`）、MCP同意画面からのログイン開始（`POST /api/session/mcp/:interactionId`）の要求頻度を制限する。たとえば nginx の `limit_req` を使い、通常のログインやトークン更新を妨げない上限を利用状況に合わせる。接続元で制限する場合は、クライアントが自由に指定できる転送ヘッダーを接続元の根拠にしない。CRDD Server自体にはIP別のレート制限がないため、プロキシで制限しなければ、大量の未認証要求でログインや接続許可のやり直しが起き得る。

監視には `GET /health` を使う。ヘルス応答はServerの疎通だけを示し、MCP接続・実行・Repositoryの正常性を保証しない。上記のログイン・OAuth用のレート制限対象は変更しない。

MCPの認可途中の保存枠は全体で256件です。本人を確認した後は、同じ本人・MCPクライアントの同意待ちは最後に保存した1件に置き換わります。古い同意画面が無効になったら、最新の画面を使うか接続を最初からやり直してください。置き換えで既存のセッションや確定済みの同意を消すことはありません。本人確認前に枠が満杯なら新規受付は503になります。5分の期限は放置された記録の整理に使います。別々のクライアントの確認画面を、本人ごとの件数で制限しません。

GitHub Appは、組織が所有する非公開AppをServerごとに一つ登録する。本番用と試験用は分け、対象リポジトリに限ってインストールする。Callback URLには、利用するServerの公開Originと `/api/session/git/github/callback` を組み合わせたURLを登録する。Webhookは無効でよく、その受信のためにServerを外部公開する必要はない。[GitHub Appの登録手順](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)を参照する。

開始済み実行の権限監視用にServerが取得するインストールトークンは、対象リポジトリの `Metadata: Read` に限定する。これは本人の権限を照会するための最小権限で、コンテンツの操作権限ではない。対話的な内容操作には別に本人の実効権限と、GitHub App側の対応する `Contents` 権限（読み取り、または読み書き）が必要になる。[GitHubのリポジトリ権限照会API](https://docs.github.com/en/rest/collaborators/collaborators#get-repository-permissions-for-a-user)を参照する。

共有起動で有効にするログイン提供元は、起動環境の `CRDD_LOGIN_PROVIDERS` にJSON配列で指定する。v0.22は `["google"]` のみ対応する。未指定・空・重複・未対応は拒否する。Googleの `CRDD_GOOGLE_CLIENT_ID` と `CRDD_GOOGLE_CLIENT_SECRET`、登録クライアント一覧の `CRDD_MCP_OAUTH_CLIENTS`（`[{"id":"desktop","redirects":["http://127.0.0.1:18443/callback"]}]` 形式）、署名用RSA秘密鍵PEMの `CRDD_MCP_OAUTH_SIGNING_KEY` が必要。提供元の一覧と必要な設定はすべてHostの起動環境へ渡す。不足している場合は起動しない。Googleの戻り先には共有Originの `/api/session/login/google/callback` を登録する。公開Originを指定しないときは固定の `--port` が必要。例のクライアントIDと戻り先は実値に置き換える。Serverを再起動したら、MCPクライアントは接続許可をやり直す。

端末上のMCPクライアントがHTTPの戻り先を使う場合、`CRDD_MCP_OAUTH_CLIENTS` に `127.0.0.1` または `localhost` の実際の戻り先を登録する。たとえばClaude Codeが `http://localhost:18446/callback` を使うなら、ポートとパスを含むそのURLを登録する。両ホスト名は同一視しない。この許可はクライアントの戻り先だけに適用し、CRDD Serverの待受・公開Origin・Googleの戻り先設定は変わらない。

ログアウト時にブラウザーのセッションが切れている場合は、本人を確認できないためMCPの利用許可やGitホスト連携を解除しない。Workbenchで再ログインしてから、改めてログアウトする。

明示ログアウトやGitホスト連携解除で、CRDD内の連携を無効にできてもGitホスト側のトークン失効を確認できない場合がある。Workbenchにその旨が表示された場合、CRDD内の連携は既に解除されている。外部でも直ちに無効にする必要があれば、Gitホストのアカウント設定で該当アプリの認可を取り消す。ブラウザーを閉じるだけではログアウトにはならない。

共有起動には、上記のログイン・OAuth設定に加え、`CRDD_GIT_HOSTS` にホストごとの設定をJSON配列で渡す。v0.22で指定できるのは `github.com`／`github` の組だけ。資格は配列に値ではなく環境変数名を記載する。

運用者は `CRDD_SHARED_REPOSITORY_ROOTS` に、共有してよい作業ツリーを置く既存ディレクトリの絶対パスをJSON配列で設定する（例: `["C:/CRDD/shared-repositories"]`）。Windowsではドライブ名を含む絶対パスかUNCパスを指定する。共有するリポジトリはこのディレクトリの配下に置く。未設定または不正な場合は共有Serverを起動せず、`shared_repository_roots_invalid` を表示する。既存登録でも、パスの実体が許可外なら内容は利用できない。登録やファイルは自動で移動・削除しない。単体モードではこの設定を使わない。

共有Workbenchのブラウザーセッション上限は、`CRDD_SHARED_SESSION_LIMIT`（全体、既定128）と `CRDD_SHARED_SESSION_LIMIT_PER_ACCOUNT`（本人ごと、既定4）で設定する。いずれも1〜10,000の整数で、本人ごとの値は全体を超えないようにする。不正な設定では共有Serverは `shared_session_limits_invalid` で停止する。全体が満杯の場合、新しい枠が必要なログインは開始時または認証の戻りで503と `Retry-After` を返す。有効なセッションから同じ本人が再ログインし、その本人の枠を置き換えられる場合は続行できる。他の利用者は追い出さない。認証の戻りで断られた場合は、案内に従ってWorkbenchに戻り、しばらくして再試行する。セッションは発行から30分で失効し、操作を続けても延長されない。ログイン途中とMCP同意前の記録上限は、この設定では変わらない。

```json
[
  {
    "host": "github.com",
    "provider": "github",
    "providerData": {
      "clientIdEnv": "CRDD_GITHUB_CLIENT_ID",
      "clientSecretEnv": "CRDD_GITHUB_CLIENT_SECRET",
      "privateKeyEnv": "CRDD_GITHUB_APP_PRIVATE_KEY"
    }
  }
]
```

GitHub Appには共有Originの `/api/session/git/github/callback` を登録する。GitHub固有の環境変数名は `providerData` に置く。共有Objectiveを実行する場合は、指定した環境変数に同じGitHub AppのRSA秘密鍵をPEMで渡す。実行監視を使わない構成では `privateKeyEnv` を省略できる。その構成では、単発Taskの試行開始・Objectiveの開始と継続・試行を再開する判断の適用を `attempt_dispatch_unavailable` で拒否する。待機行列には追加しない。試行の取消や停止、定義と結果の照会、Git操作には実行監視の秘密鍵を要求しない。任意指定の `apiBase` はGitHubでは既定の `https://api.github.com` のみ受理する。資格用の環境変数名は `CRDD_GITHUB_` または `CRDD_GIT_HOST_` で始まる大文字に限る。未設定・空一覧・重複・未対応ホストを受け付けず、旧形式への読み替えは行わない。変更は再起動で反映する。Gitホスト一覧を `.crdd/config` や起動オプションへ重複設定せず、秘密をRepository設定・CLI引数・ログへ書かない。

公開HTTPS Originを指定する場合は、同じ値を起動リポジトリの`.crdd/config/mcp-server.json`と`.crdd/config/workbench-server.json`の両方へ設定する。ポートはCLI引数で指定する。[MCP設定例](../template/.crdd/config/mcp-server.example.json)と[Workbench設定例](../template/.crdd/config/workbench-server.example.json)は同じ例示用Originを使用し、実設定として自動採用しない。利用者、外部ログインとの紐付け、登録済みリポジトリはアクセス管理の状態が正本であり、手編集する設定を別に作らない。保存境界と移行は[Access Management設計](../06_Architecture/Details/access-management/02_Management_State_and_API.md)を参照する。

共有運用には専用のHTTPSホスト名を使う。`127.0.0.1` のHTTPではCookieを同じホストの別ポートから隔離できないため、共有モードであっても開発・検証用途に限る。同居する利用者とローカルサービスを信頼できる端末だけで使う。

外部TLS終端はクライアント由来の転送ヘッダーを除去し、`x-forwarded-proto=https`と期待する`x-forwarded-host`を設定して公開Hostを保持する。内部の待受への直接到達は運用側で禁止する。WorkbenchとMCPは同じ公開Originを使い、MCPのプロトコル要求は `/mcp` に送る。HTTPのServerは標準入力の終了で停止しない。BearerやTLS秘密鍵をリポジトリ設定・起動引数・ログへ保存しない。旧設定の移行・清掃はフロントAIがOwner停止・明示対応・読戻しを確認して実施し、Serverに旧形式の代替処理を追加しない。

<a id="shared-access-storage-cutover"></a>

### 旧形式の共有アクセス管理からの切替

共有アクセス管理の状態本体と途中版から、保存形式の版欄を撤去した。旧形式の調整・読取り・削除は新版のServerや初回設定コマンドでは行わない。

1. 対象OSユーザーの共有Serverと管理コマンドを止める。処置対象はリポジトリ内の `.crdd` ではなく、[共有ServerのOSユーザー保存領域](#shared-server-startup)にあるアクセス管理の状態。回復やロックが残っている場合は、当時の版で同じ保存と取得先を照合して処置する。名前だけから停止や回復済みとは判断しない。
2. 対象を確認して管理者の許可を得たうえで、`access-management.json` と、存在を確認した `access-management.pending.json`・`access-management.replace.json` を一組として退避する。他の設定や資格、対象を確認できないファイルは移さない。
3. 同じOSユーザーで[初回設定](#google-host-setup)を行い、必要な管理者・利用者、アカウント紐付け、リポジトリを登録し直す。旧版の紐付けや登録の識別子は引き継がず、それに結び付く旧試行の認可は復活しない。

<a id="google-host-setup"></a>

### Googleで初回設定・復旧

1. Host操作に使うGoogleクライアントに `http://127.0.0.1:<固定ポート>/api/session/host-admin/callback` を登録する。Hostの対話端末に `CRDD_GOOGLE_CLIENT_ID` と `CRDD_GOOGLE_CLIENT_SECRET` を設定する。この操作にはMCPのクライアント一覧・署名鍵は不要。
2. `crdd-server` を、新規Hostでは `--initialize`、初期設定済みHostでは対象の管理者UUIDを指定して `--link-admin` で実行する。どちらも `--provider google` と登録した固定ポートを指定し、`--shared`・`--mcp-stdio`・`--docs` とは併用しない。端末のURLを同じPCのブラウザーで開く。
3. Googleで本人確認したあと、Host端末に表示された確認済みアカウントが意図したものか確かめ、ブラウザーに出た8桁の確認コードを入力する。初回設定では最初の管理者の表示名も入力する。既存管理者の再紐付けが確定すると、以前の紐付けによる接続は無効になる。
4. 設定完了後、通常の共有Serverは[共有OAuthとGitホストの起動設定](#shared-oauth-startup)を用意して別途起動する。Workbenchで「Googleでログイン」を選び、確認したGoogleアカウントで入る。

共有ServerのHTTP APIでは、ブラウザーでGoogleにログインした後のセッションを使う。同じ待受の `/mcp` には、そのMCP向けに発行されたOAuthトークンを渡す。

## 共有利用者の登録とログイン

1. Googleでログインした `manager` または `administrator` が「管理セッションを開始」を押し、Workbenchで**表示名・ロール・初回ログイン用メール**を入力して登録する。利用者ID（UUID）はCRDDが発行する。管理者ロールの付与は `administrator` に限り、利用者の自己登録は行わない。管理セッションは最長5分で、ログアウトすると終了する。
2. 発行された招待リンクを、登録したメールの本人へ安全な方法で渡す。リンクは24時間以内に一度だけ使える。利用者はリンクを開き、「招待を使ってGoogleでログイン」を押して、そのメールのGoogleアカウントで本人確認する。紐付け後は「Googleでログイン」だけを使う。共有MCPに接続するときは、利用するクライアントへの同意を別に行う。
3. 招待の発行結果が不明、リンクを紛失した、または期限が切れた場合は、「既存利用者の招待を再発行」で同じ利用者を選ぶ。再発行すると古い招待は無効になり、Googleと紐付け済みの利用者には上書き発行しない。使い終えたら、Workbenchの「Googleログインを終了」を押す。

表示名・管理ロールの変更、リポジトリの登録・登録解除はWorkbenchの「管理セッションを開始」から操作する。administratorの表示名変更と既存利用者の招待再発行はadministratorだけが行う。リポジトリの内容に対する権限は、CRDDの管理ロールではなくGitホストでの本人の実効権限で決まる。登録解除はCRDDからの利用を止め、リポジトリ本体は削除しない。保存結果が不明なら再送せず現在の一覧を取り直す。

通常の書き込みは保存時の状態に基づく。Gitホスト照会中に管理状態が変わった場合など、内部の照合が一致しなければ409を返す。その操作は保存されていない。内容を確認したうえで必要なら利用者が操作し直す。権限不足・対象不成立や保存結果不明は、改訂競合とは区別する。

GitHub連携を有効にした場合、Googleでログイン後にWorkbenchの「GitHubを連携」から、組織が発行済みのアカウントを選ぶ。CRDDはGitホスト側のアカウントを作らない。連携後は許可されたProjectの一覧からリポジトリを選ぶ。本人のGitホスト権限が読取りだけの場合、作業領域は照会できるが変更できない。画面の「このセッションのGitHub連携を解除」はCRDD内の切断で、GitHub上のアプリ許可全体を取り消さない。MCPからGitHub連携の対象を読む場合は、連携した同じブラウザーでMCP接続を許可する。同じGitHubアカウントで連携し直す場合は、既に許可したMCP接続を使い続けられる。別アカウントへ切り替えても既存のMCP接続はそのアカウントには移らない。新しいアカウントで使うにはMCP接続を許可し直す。明示的に連携解除した参照は、同じアカウントをつなぎ直しても復活しない。

共有モードでリポジトリを登録するには、管理担当者本人がGoogleでログインしてGitHubを連携し、「管理セッションを開始」から「共有リポジトリを登録」を使う。起動元ではなく、登録対象のServer上の絶対パスと、対象の設定にあるリポジトリIDを入力する。対象のローカルGit設定に単一のHTTPS `origin` が必要で、本人とGitHub Appの両方に登録先を読める権限がなければ登録しない。登録時にGitHubを照会するが、クローンや内容のアップロードは行わない。

Project一覧は `GET /api/projects` または `crdd.list_projects`、Project Contextの詳細は `GET /api/repositories/{repositoryId}/context` または `crdd.get_project_context` から取得する。一覧の `sources` の `repositoryId` から、現在許可されている詳細の対象を選ぶ。単体の対象は起動リポジトリだけで、Manifestに対象を照合してから本文を読む。共有の詳細ツールには `repositoryId` と `projectId` の両方を渡す。同一Projectでも、詳細には指定リポジトリの情報だけを返す。共有モードでは対象への本人の読み取り権限と、GitHub固有の追加条件であるAppの権限を確認する。

Topic・Meetingの一覧と詳細には、同じRepository配下の `GET …/topics`、`GET …/topics/{topicId}`、`GET …/meetings`、`GET …/meetings/{meetingId}`、または対応する `crdd.list_topics`、`crdd.get_topic`、`crdd.list_meetings`、`crdd.get_meeting` を使う。共有MCPでは `repositoryId`、詳細には記録の `id` を指定する。単体MCPは起動リポジトリを使う。詳細に `relationScope: "repository"` がある場合、関連情報はそのリポジトリ内に限られ、同じProjectの別リポジトリを探索していない。

AI履歴は、リポジトリ一件分のAI実行の各段（編集・レビュー・是正の各周）を取得する。

| 用途 | REST | MCP | 入力 |
|---|---|---|---|
| 一覧（新しい順） | `GET /api/repositories/{repositoryId}/ai-history` | `crdd.list_ai_history` | `limit`（1〜50、既定20）、`cursor`（前頁の `nextCursor`）、`status`、`provider`、`model`、`role`（`executor`・`reviewer`）、`from`・`to`（開始時刻の範囲） |
| 一試行の詳細 | `GET /api/repositories/{repositoryId}/ai-history/{attemptId}` | `crdd.get_ai_history` | `attemptId` |

共有MCPでは `repositoryId` が必須。単体MCPでは省略でき、指定する場合は起動リポジトリに限る。続きがあるかどうかは `nextCursor` が `null` かどうかで判る。各段は役割・Provider・Model・推論量・経過時間・状態・失敗の分類と、Providerが結果出力で報告した入力・出力・キャッシュ読取り・キャッシュ書込みのトークン数（`inputTokens`・`outputTokens`・`cacheReadTokens`・`cacheWriteTokens`）、Provider側の所要時間（`providerDurationMs`）、費用（`cost`）を返す。報告されない項目は `null` で、推定値や0で補わない。Codexは費用と所要時間を報告しないため常に `null`。集計の入口はない。現在のObjective・試行の状態はそれぞれの照会で取得する。旧 `/activity` と `crdd.get_execution_activity` は撤去した。

操作の履歴は、リポジトリ一件で確定した操作（定義・試行・調停・判断・作業領域・Git・子の操作）の記録を新しい順に取得する。

| 用途 | REST | MCP | 入力 |
|---|---|---|---|
| 一覧（新しい順） | `GET /api/repositories/{repositoryId}/history` | `crdd.list_history` | `limit`（1〜50）、`cursor`（前頁の `continuation`） |

共有MCPでは `repositoryId` が必須で、単体MCPでは省略できる。各行は時刻・操作した主体ID・操作・結果（`completed`・`rejected`・`conflicted`・`unconfirmed`・`failed`・`cancelled`）・対象のIDだけで、本文・パスは含めない。`conflicted` は取り込みの競合を取り込み先の作業ツリーに残したことを示す。リポジトリの読取り権限者には、他の利用者の操作の行も返す。保持日数は `coordinator.json` の `historyRetentionDays`。

ファイルツリーは `GET /api/repositories/{repositoryId}/workspaces/{workspaceId}/tree` または `crdd.get_workspace_tree` で取得する。対象には `direct` または登録済みのIsolationのIDを指定する。`directory` を省略するとルート直下を取得し、ページ送りには応答の `nextCursor` を `cursor` として渡す。

ファイル本文は同じ作業領域の `GET …/files?path=<リポジトリ相対パス>` または `crdd.get_workspace_file` で読む。ツリーに載る追跡済みファイルと、無視されていない未追跡ファイルが対象。取得に独自の容量上限は設けないが、OS・実行環境の限界は残る。`encoding` が `utf-8` なら `content` はテキスト、`base64` ならバイト列を符号化した値である。`.git`・`.crdd` 配下、リンク先、機密と認識した本文は返さない。

除外された未追跡ファイルの名前を確認するには、ツリーに HTTP の `ignored=true` または MCP の `ignored: true` を指定する。除外ファイルの本文は対象外のままである。

作業領域直下の `.gitignore` の利用者区画は `GET …/ignore` で一覧し、`POST …/ignore` と本文 `{"pattern":"…"}` で追加する。削除は本文なしの `DELETE …/ignore?path=…` とし、`path` に削除するパターンをURLエンコードして指定する。対応するMCPは `crdd.list_workspace_ignores`、`crdd.add_workspace_ignore`、`crdd.remove_workspace_ignore`（追加と削除はどちらも `pattern`）を使う。`GET …/ignore/check?path=…` または `crdd.check_workspace_ignore` はGitが選んだ規則と親フォルダーによる除外の有無を返す。設定ファイルに独自の容量上限は設けない。区画の印がないファイルには自動で変更を加えない。

子（サブモジュール）は、`GET …/workspaces/{workspaceId}/submodules` または `crdd.list_workspace_submodules` で一覧する。子ごとに相対パス、gitlink、子のHEAD（ない場合はnull）、状態（`expanded`・`different`・`unexpanded`・`fetch_required`）を返す。一覧の全体には、未コミットの子の追加・削除（`uncommitted`）も返す。DirectとIsolationで同じ状態と結果を返す。未展開・取得待ちの子、または未コミットの子の追加・削除があるとTaskは始まらない。子の規則と対処は[Coordinatorの実行手順](01_Coordinator_Runtime.md)を参照する。

| 操作 | REST（`…/workspaces/{workspaceId}` 配下） | MCP | 外部通信 |
|---|---|---|---|
| 記録された版へ展開（手元のコピーから） | `POST /submodules/expand` `{"path":"…"}` | `crdd.expand_workspace_submodule` | なし |
| 記録された版をリモートから取得 | `POST /submodules/fetch` `{"path":"…"}` | `crdd.fetch_workspace_submodule` | あり |
| 追加 | `POST /submodules` `{"path":"…","url":"…","revision":"…","name":"…"}`（`name` は省略可） | `crdd.add_workspace_submodule` | あり |
| 版の切替え | `PATCH /submodules?path=…`、本文 `{"revision":"…"}` | `crdd.update_workspace_submodule`（`path` と `revision`） | 版が手元になければあり |
| 外す（子の作業ツリーと手元のコピーを消す） | `DELETE /submodules?path=…`（本文なし） | `crdd.delete_workspace_submodule`（`path`） | なし |

どの操作もステージ・コミットしない。版は完全なコミットIDかリモートのブランチ名で指定し、ブランチ名は確定したコミットIDを応答の `head` で返す。未コミットの変更がある子は外さない。外すと、子の作業ツリー（子の中の無視されたファイルを含む）とその作業領域の手元のコピーが消え、子の手元のコピーにだけある送っていないコミットも失われる。親のIndexは変わらないので、gitlinkの削除はステージで確定する。途中で止まっても同じ要求で続きから行える。既存の子（中断で残ったものを含む）と名前・パスが同じか包含する子は追加できず、409 `workspace_submodule_conflict` で衝突した子を返す。子を追加・外す・版の切替えをした後は、親で子のパスをステージしてコミットする（ステージは子の中身を読まず、子のHEADをgitlinkとして登録する）。親側に手直しが必要なら、同じ作業領域で通常の単発Taskを作って実行する。子のURLは、共有では連携済みホストのHTTPS URLと、originを基準に同じホストへ解決される相対URLだけ、単体ではhttps・ssh・相対URLだけを受け付ける。

ステージでは、選択範囲の本文に既知の機密情報があれば、固定の理由と対象ファイルを返して全件を未ステージのままにする。これは標準除外への補助であり、未知の形式の検出や、CRDD外でステージされた内容の再検査は行わない。

共有では両方の通信入口で、登録されたリポジトリに対する本人の現在の実効権限（読み取り／書き込み）をGitホストで確認する。GitHub Appの権限確認はGitHub固有の条件である。ローカルのHTTPS接続先も認可済みの外部リポジトリと一致させ、CRDDの管理ロールを内容の権限として扱わない。

共有の書き込みには、登録済みの対象に対する本人のGitホストでの実効的な書き込み権限が必要。GitHubの場合はAppの書き込み許可も確認する。HTTPでは一覧URLへの `POST` で作成、詳細URLへの `PATCH` で更新、本文なしの `DELETE` で削除する。昇格は Topic詳細URLの `/promote` に `POST`、Outcome処置は Meeting詳細URLの `/outcomes/{outcomeId}/treat` に `POST` を送る。HTTPの書き込みは同一Originから受け付け、`DELETE` 以外はJSONを送る。MCPは対応する `create`・`update`・`delete`・`promote_topic`・`treat_meeting_outcome` の各ツールを使う。削除のMCP入力は対象の指定だけで、他の記録から参照されている対象は削除できない。更新・昇格・Outcome処置で利用者が改訂を送る必要はない。

保存先は指定されたリポジトリの作業ツリー。削除時の参照確認もそのリポジトリ内に限り、Gitのコミットやpushは行わない。結果を確認できない場合は、権限を回復して現在の記録を取り直し、未保存と決めつけて再送しない。Gitホスト連携を必須とする登録先について、本人資格でのGitリモート操作はまだ接続していない。

作業領域（Workspace）には、現在の作業ツリーを使う通常作業（Direct）と、専用ブランチとWorktreeを使う独立作業（Isolation）がある。分割保存では、登録済みの作業領域から開始時に実行先を選ぶ。独立作業領域の作成・削除・差分と、作業領域どうしの取り込みは、下記の `workspaces` と対応するMCPツールを使う。共有時は本人の実効権限を確認し、GitHubの場合はAppにも対応する権限が必要。結果が不明な場合は同じ要求を自動再送しない。

DirectまたはIsolationの変更を選んでステージするには、作業領域の `/staging` に `{ "path": "…" }` をPOSTするか、`crdd.stage_workspace_files` にリポジトリ・作業領域ID・相対パスを渡す。解除は本文なしの `DELETE …/staging?path=…` または `crdd.unstage_workspace_files` を使う。どちらも選んだ作業領域のインデックスだけを変える。

現在のマイルストーンは、`99_Roadmap/01_Roadmap.md` の「版ごとにできるようになること」節で `現在のマイルストーン: Phase1` のように一覧にあるIDを1件指定する。そのTaskを一覧にするには、`crdd.get_milestone` に `milestoneId: "current"` を渡し、返されたIDを `crdd.list_tasks` の `milestoneId` に渡す。RESTでは `GET …/milestones/current` と `GET …/tasks?milestoneId=Phase1` などを使う。Taskの割当を変える場合は所属Objectiveを更新する。版を問わず取得するなら `milestoneId` を省略し、未割当だけなら `none` を指定する。

作業領域ごとに待ち行列が一つあり、登録・差分・マージ・破棄に `queueId` は指定しない。作業領域の取得は `crdd.get_workspace`、表示名の更新は `crdd.update_workspace` を使う。待ち行列の付け替えは行わない。

実行定義は、リポジトリ直下のObjective・Taskを個別に扱う。一覧・作成・照会は、下記の分割保存の経路と対応するMCPツールを使う。保存先の準備は初回の書き込みで行い、定義を作成しただけではAI実行を開始しない。結果が不明なときは対象を照会し、自動再送しない。

目的・指示・受入条件などの部分更新は、該当するObjectiveまたはTaskへの `PATCH` や、`crdd.update_objective`／`crdd.update_task` の `definition` に、変えたい項目だけを指定する。使われている定義は更新できないため、調停や試行の状態を先に確認する。

Gitホストを有効にしない構成では、Googleが設定済みでも共有サーバーは起動しない。[共有OAuthの起動設定](#shared-oauth-startup)に従って対応ホストを有効にし、リポジトリを登録する担当者本人がアカウントを連携する。

Workbenchは `GET /api/session` と選択リポジトリの `/context`・各専用リソースから主画面を構成する。Project・Topic・Meetingなどの一覧だけが必要な場合は、各リソースのHTTP APIまたは対応するMCPツールを利用する。取り込む変更は通常のステージとコミットで確定し、取り込み先の作業領域の `POST …/workspaces/{workspaceId}/merge` に本文 `{"sourceWorkspaceId":"…","sourceCommit":"…"}` を送るか、`crdd.merge_workspace` に `workspaceId`（取り込み先）・`sourceWorkspaceId`（取り込み元）・`sourceCommit` を渡して取り込む。DirectとIsolationのどちらも取り込み先・取り込み元にできる。競合は取り込み先の作業ツリーに残る。未コミットの変更とぶつかる場合は何も変えずに409 `commit_merge_worktree_changes` で止まるので、変更をコミットするか退避してから取り込み直す。旧候補の保存形式や専用操作は提供しない。

上流の変更は、`POST …/fetch`（本文 `{}`）または `crdd.fetch_workspace` で、作業領域のブランチと同名の上流ブランチだけを取得する。作業ツリーは変えない。取り込むには `POST …/pull`（本文 `{"revisionIdentity":"<見ていたHEAD>"}`）または `crdd.pull_workspace` を使う。取得したコミットを取り込みと同じ通常のマージで取り込み、結果も同じ形で返す。上流がなければ409 `retrieval_upstream_not_configured`、見ていたHEADが変わっていれば409 `commit_merge_target_changed` で止まる。プルで版が変わった子は、マージ前に記録どおりの版だった子だけを、同じ資格で取得してから新しい版へそろえ、できなかった子を `staleSubmodules` で返す。取り込み・プルで子の宣言が消えた場合は、その子の作業ツリーに残ったディレクトリと手元のコピーを同じ操作の中で消し、処置を `retiredSubmodules`（子ごとの `name`・`path`・`result`）で返す。未コミットの変更がある子などは消さずに `kept_*` の結果で返す。競合で止まった場合は消さず、競合を解決した後のコミット（`crdd.commit_workspace` 等）で同じように整理する。CRDDの外でコミットした場合は整理されない。取得の期限は1回ごとに120秒で、その間はServerの応答が止まる。どちらも外部と通信するため、失敗しても自動で再送しない。共有では、取得・プルにもGitホストでの本人の書込み権限が必要で、読取り権限だけでは使えない。

コミットは、単体・共有ともに対象リポジトリ配下の `POST /workspaces/{workspaceId}/commits` または `crdd.commit_workspace` を使う。DirectにもIsolationにも対応し、選んだ作業領域のステージ済み変更だけをコミットする。コミットで子の宣言が消えた場合は、取り込みと同じ条件で子の残りと手元のコピーを整理し、`retiredSubmodules` で返す。削除直前に認可を確認できなければ子を残し、結果を公開できる場合は `kept_unauthorized` で示す。コミット自体は巻き戻さない。

共有でGitHub連携と書込み権限が有効でも本人のコミット名義を確認できない場合は、`git_commit_identity_unavailable` を返す。コミットは実行されず、ステージ済みの変更はそのまま残る。

共有の個別操作が `git_host_link_required` を返したら、Workbenchの接続画面で「GitHubを連携」を選ぶ。この理由はセッションの連携状態だけを示し、指定リポジトリの登録や権限を示さない。未連携でもリポジトリ横断の一覧APIは従来どおり空の結果を返す。一覧画面の連携案内は、表示する結果とは独立して、本人のセッション状態から判断する。

MCPでは同意時のGitホスト連携を使う。未連携のまま同意した場合や、連携解除・期限切れの後に連携し直した場合は、MCPクライアントでも接続と同意をやり直す。

共有では、`POST /workspaces/{workspaceId}/push` または `crdd.push_workspace` にコミットID（`revisionIdentity`）を指定すると、その呼出しで登録済みのHTTPS `origin` へ通常のpushを一度行う。本人が連携したGitHub資格と、本人およびGitHub Appの書込み権限が必要。DirectでもIsolationでも、上流ブランチ名がローカルブランチ名と同じ場合だけ送信する。Isolationでは専用ブランチと同名の上流を設定する。送信結果が不明な場合は自動で送り直さない。

単体では、Workbenchの `POST /workspaces/{workspaceId}/push` でも、MCPの `crdd.push_workspace` でも送信できる。どちらも上流ブランチ名がローカルブランチ名と同じ場合に限る。MCPでは、リポジトリ・作業領域・コミット（`revisionIdentity`）を指定した1回の呼出しで、作業領域の上流（同名の上流ブランチ）へ送信する。送信先を確認する手順はないため、送信を依頼されたときだけ使う。見ていたコミットが変わっていれば `publication_revision_changed`、上流がない・ブランチ名が違う場合は `publication_target_unavailable` で送信しない。Workbenchの単体送信は従来どおり送信先を確認してから送る。

単体の送信・取得・子の取得は、ローカルのGit設定（SSH鍵・資格ヘルパー等）を使い、入力を求めずに失敗する。パスフレーズの入力や初回のホスト確認を待たず、ホストの自動承認もしない。

| 返る理由 | 対処 |
|---|---|
| `remote_host_unverified`（422） | 手元の端末で一度 `ssh -T <ホスト>` などで接続し、ホスト鍵を確認して `known_hosts` に登録してから操作し直す |
| `remote_authentication_failed`（422） | パスフレーズ付きの鍵を `ssh-agent` に登録する（`ssh-add`）か、鍵の登録先を確かめてから操作し直す |

`core.sshCommand` を設定している場合は、`ssh`・`plink` の指定なら入力を求めない指定が足される。それ以外のコマンドを指定している場合は、そのコマンド自身が入力を求めない設定にしておく。

Objectiveの進行状況は `crdd.get_objective_progress`、個別の試行は `crdd.get_work_attempt` または `crdd.get_latest_work_attempt` で取得する。HTTPでは、リポジトリ配下の `/objectives/{objectiveId}/progress`、`/tasks/{taskId}/attempts/{attemptId}`、`/tasks/{taskId}/attempts/latest` を使う。照会では実行を開始しない。

Objectiveは `crdd.start_objective` で開始し、一時停止した調停は `crdd.resume_objective` で継続する。受付済みの試行はServerの取り出し役が起動するため、同じ試行を開始し直す操作はない。受付結果が不明なら、現在の進捗または試行を確認し、自動再送しない。

Objectiveの削除には所属Taskとその試行も含まれる。応答が不明なら自動再送せず、`crdd.list_objectives` またはWorkbenchの実行目標一覧を読み直す。削除中の行を確認したら、同じ `crdd.delete_objective` に元の `repositoryId` と `objectiveId` を指定して残りを削除できる。同じ表示名で作り直しても新しいUUIDになるため、完了済みの削除要求が新しいObjectiveを指すことはない。

判断は `crdd.request_decision`（要求）、`crdd.answer_decision`（回答）、`crdd.apply_decision`（適用）、`crdd.close_decision`（閉鎖）を使う。本人の判断は `crdd.list_decisions` と `crdd.get_decision` で照会できる。HTTPでは `/api/repositories/{repositoryId}/decisions` またはその判断ID配下の `/answers`、`/apply`、`/close` に、同一OriginのJSONと `X-CRDD-Action-Token` を添えて `POST` する。要求は対象と根拠の試行を指定し、元の起動世代や改訂は指定しない。回答しただけでは実行を再開しない。

共有モードでも、実行状態の照会と判断操作を使える。WorkbenchではGoogleでログインしてGitHubを連携し、MCPでは連携済みのブラウザーから接続を許可する。照会には登録済みの対象に対する本人の読み取り権限、判断の変更には書き込み権限が必要。GitHubの場合はAppの権限も確認する。利用できるセッションまたはMCPのOAuthトークンがなければ拒否する。判断後に応答を確認できないときは保存されていないと決めつけず、認可を回復して現在状態を確認する。Task作成の応答がなければ自動再送せず、`crdd.list_tasks` で登録を確認する。登録済みなら元のTaskを使い、未登録と確認できた場合だけ作り直す。一覧は複数ページに分かれることがあり、表示名も重複し得る。

継続判断は停止した試行のTask、成果受入はObjectiveだけを対象にする。Objective配下でも継続判断にはTaskを指定し、根拠のTask IDも同じIDにする。v0.22開発中の旧形式でObjectiveに付けた継続判断は、新形式へ自動変換しない。該当ファイルが照会を妨げる場合はServerを停止し、対象リポジトリの `.crdd/works/decisions/` で該当する確定済みの判断だけを運用者が確認し、必要なら退避してから再起動する。適用中・観測不明のものは消さず、対象Task／Attemptの状態と回復要否を確認する。

## ログインと連携の復旧

| 状況 | 実行する手順 |
|---|---|
| 管理者のGoogleアカウントを変更した／使えなくなった | Hostの `--link-admin` に `--provider google` を指定し、既存管理者に再紐付けする。 |
| 初回ログイン用の招待を紛失した／期限が切れた | Workbenchで同じ利用者の招待を再発行する。利用者を再登録しない。 |
| GitHub連携の期限が切れた／解除した | Workbenchから再連携する。 |

## 実行前と終了後

| 時点 | 確認 |
|---|---|
| 実行前 | Node、配布Identity、Repository Binding、認証情報および対象portの成立 |
| 実行中 | request identity、認証、Origin、容量、切断、取消および閉じた結果 |
| 終了時 | listener、socket、受信途中Request、実行中Applicationおよび取消処理のjoin |
| 観測不能 | 成功や不存在へ補正せず、MCP結果またはRuntimeのRecovery契約に従う |

直接端末の終了、stdio EOFまたはHTTP切断だけをTask終了と扱わない。Server再接続は新しいTransport lifecycleであり、前の接続が持つAuthorityや未確定結果を暗黙継承しない。

Windowsの定期監視で中断を検知しても、試行の終了や資源の回収を確定したことにはならない。共有Serverは、管理者による登録時のリポジトリ実体とOriginが一致する場合だけ定期監視する。その照合値を持たない既存登録は引き続き利用でき、中断は認可済みの照会時に観測する。

共有Objectiveの実行中に、対象リポジトリの開発権限が失われたと確認できた場合は、その実行に取消を要求する。同じサーバーでの変更は保存通知を受けて確認し、別プロセスのHost操作は15秒間隔の確認で拾う。確認が遅れる場合があり、15秒以内の停止を保証するものではない。影響のない別のリポジトリの実行は止めない。終了や後片付けが不明なら、現在の実行状態と回復案内を確認し、自動で同じ要求を再送しない。

作業領域の編集はTaskの試行から依頼する。相談の会話を続ける場合はMCPクライアントを使う。Workbenchは相談の入力や対話履歴を保持しない。
共有の実行はQueueへの受付確定までは通信の取消を受ける。受付確定後はServerが引き継ぐため、ブラウザーやMCPクライアントの切断だけでは止まらない。再接続時は新規開始せず、同じObjectiveまたはTaskの試行を確認する。

共有でObjectiveを開始・再開するには、登録済みの対象に対する本人の実効的な書き込み権限が必要。GitHubの場合はAppの書き込み権限も確認する。Serverは実行中にも資格と対象を見直し、失効や接続先の変更を確認したら同じ実行に取消を要求する。一時的な観測不能だけでは実行中のTaskを即時取消ししないが、次のTaskを始める前や結果を返す前に確認できなければ許可しない。

HTTPの開始・再開で `202` が返るのは、今回の試行または調停を受け付けた場合である。`Location` が示す現在値を確認する。後続処理や回復の完了は、この応答では保証しない。

個別試行の取消はTask IDとAttempt IDを指定し、HTTPの `/tasks/{taskId}/attempts/{attemptId}/cancel` または `crdd.cancel_work_attempt` を呼ぶ。Objectiveの一時停止とは別操作であり、MCPの要求取消通知は通信中の要求を対象とする。

## 開発確認

MCPの型、Lint、Formatおよび試験は`40_Develop/crdd-server`の`package.json`が所有する入口から実行する。CoordinatorのTask／Objectiveまでの総合確認、実Provider、正式署名またはRelease判断を、パッケージ単体試験の成功から推定しない。実行対象と必要な試験は[検証設計](../07_Quality/03_Verification_Design.md)と[試験カタログ](../07_Quality/Registry/test-catalog.json)から選ぶ。

### 開発用HTTP API参照

`crdd-server` の開発依存と `workbench-ui` の依存を導入し、公式Repositoryで `npm --prefix 40_Develop/crdd-server start -- --docs --port <port>` を実行する。起動が案内したlocalhost URLの `/docs` でSwagger UI、`/openapi.json` でOpenAPIを取得する。共有モード・AI有効化とは併用しない。Swagger UIからの操作送信、外部バリデーターへの送信、資格の保存は無効にしている。MCP Toolは次のInspectorで確認し、OpenAPIにJSON-RPCを重ねて定義しない。

OpenAPIからクライアントを生成している場合、操作IDの統一後は再生成でメソッド名が変わることがある。HTTPのURLを直接使う呼び出しやMCPのツール名に変更はない。

分割保存のTaskを実行するには `POST /api/repositories/{repositoryId}/tasks/{taskId}/attempts` に `{"workspaceId":"direct"}` または独立作業のWorkspace IDを送る。202と `Location` は待機行列への登録を示し、実行完了ではない。状態は `Location` のGETで確認する。受付応答を受け取れなかった場合は、開始を自動再送せず `GET …/attempts/latest` で同じTaskの最後の試行を確認する。この照会は、どの要求でその試行が作られたかまでは証明しない。`accepted` はTask側の保存状態で、実行開始を保証しない。

受付済みの待機試行は、Serverの作業領域ごとの取り出し役が起動する。Serverの再起動後も起動時と定期の見回りで取り出すため、同じTaskの `POST …/attempts` を呼び直す必要はない。共有では、受付時に記録した本人・GitHub連携・対象について、アクセス管理とGitHub Appで現在の書込み権限を確認する。ログアウト、MCPのトークンの取消、対話資格の期限切れは新しい要求を止めるが、受付済みの試行はそれだけでは失効しない。元のGitHub連携またはリポジトリ登録を明示解除すると旧試行の権限は失効し、再連携・再登録しても自動で読み替えない。ログアウトやServer再起動でセッションに元の連携への参照がない場合は、同じGitHubアカウントに再連携してから明示解除する。同じTaskに未完了の試行がある間の開始は409の `task_in_use` となる。止まった試行を開始し直すには、取り消してから新しい試行を開始する。開始者の権限が失効していれば、その試行は起動前に `start_authorization_lapsed` で終わる。権限を判定できない間は、その試行を据え置いて後続へ進まない。引渡しの後、起動を確定する前に開始者または作業領域・権限を再確認できなかった場合は `start_authorization_unobservable` で終わる。この場合は呼出元へ結果を返さず、同じ作業領域の次の試行は次のきっかけか見回り（前の巡回の終了から1分後）で取り出す。Objectiveの後続を作る段階で失効していれば、後続を作らずにObjectiveを一時停止にし、進捗の `pauseReason` に `start_authorization_lapsed` を返す。本人が `crdd.resume_objective` で継続すれば続きから進み、続けない場合は明示終了で作業領域を解放する。

試行やObjective進捗の照会で `executionObservation: "interrupted"` が返った場合、元の実行プロセスの消失を確認できたが、試行の終了や資源の回収は未確認である。再送・再起動で解消しようとせず、回復の確認に進む。

`executionObservation: "unconfirmed"` で `recoveryId` が返れば、元の起動と照合済みの回復記録への参照である。権限を持つ管理担当者にこの参照を伝え、[停止下の明示回復](01_Coordinator_Runtime.md#wx-lock-stopped-recovery)を確認する。参照が返らない場合、試行IDや別の記録から回復IDを推測しない。

分割保存のTaskは、リポジトリ直下の `GET …/tasks` または `crdd.list_tasks` でIDと所属Objectiveを確認できる。複数ページの場合は `continuation` を次の `cursor` に渡す。一覧の掲載はTaskの実行許可や試行の状態を表さない。

取消には `POST …/cancel` に空のJSON `{}` を送る。待機中または停止済みの単発試行を保存上取り消せた場合は200、元の実行だけに取消を通知した場合は202。202は停止・回収の確定を意味しない。状態を照会して判断する。

MCPの対応Toolは `crdd.start_work_attempt`、`crdd.get_work_attempt`、`crdd.get_latest_work_attempt`、`crdd.cancel_work_attempt`。いずれも `repositoryId` と `taskId` を指定し、開始には `workspaceId`、個別照会・取消には `attemptId` を加える。HTTPと同じTask・試行を扱い、待機行列への登録後の通信切断はTaskの取消にならない。

新規開始に指定する登録済みWorkspaceは、`GET /api/repositories/{repositoryId}/workspaces` または `crdd.list_workspaces` で確認できます。結果が複数ページの場合は `continuation` の値を次の `cursor` として渡します。Workbenchでは実行目標または単発Taskの開始欄でこの一覧から選びます。再開時は選び直しません。一覧の掲載は実行可能性を保証せず、開始時にServerが状態を確認します。

この分割保存に独立作業領域を作るには、同じREST経路へ `workspaceId`（小文字のUUID）、表示名 `name`、`baseBranch`、`baseCommit` をJSONで送信します。未コミット変更を引き継がないことを確認した場合だけ `acceptUncommittedChangesExcluded: true` を追加します。破棄は `DELETE …/workspaces/{workspaceId}` に本文なしで要求します。未コミット変更も消えます。開始待ち・実行中・調停中は破棄できません。処置が不明な場合は同じ要求を自動再送せず、一覧と回復案内を確認してください。

MCPでは同じ作成入力に `repositoryId` を加えて `crdd.create_workspace` を呼びます。破棄は `crdd.delete_workspace` に `repositoryId` と `workspaceId` だけを渡します。Directは破棄できません。旧管理ToolのQueue IDは使いません。

作業領域名は `GET …/workspaces/{workspaceId}` または `crdd.get_workspace` で確認します。改名は同じ経路へ `{ "name": "新しい名前" }` をPATCHするか、`crdd.update_workspace` を使います。改名でGitや待機行列は変わりません。

破棄が中断した場合は、Workbenchの「破棄を再試行」か、同じリポジトリと作業領域を指定した `crdd.delete_workspace` で残りを片付けられます。再試行は利用者が明示的に行います。別の作業ツリーが使用しているブランチ、作業領域の対象外のファイル、残存ロックは削除しません。

登録結果が不明な場合は、まず登録一覧を確認します。待機行列の公開前に止まった作業領域は一覧に出ません。残りを捨てる場合は、登録に使ったリポジトリIDと作業領域IDを確認して、同じ対象のRESTのDELETEまたは `crdd.delete_workspace` を明示的に実行します。専用資源を照合できなければ、Serverは削除せずに残します。

Workbenchでは「作業領域」を使います。作成時は基点を確認し、削除時は対象と未コミット変更が消えることを確認します。結果が不明な場合、画面は一覧を読み直し、操作を自動再送しません。削除の結果が不明な場合は、同じ対象の削除を手動で再試行できます。

作業領域の変更は、`GET /api/repositories/{repositoryId}/workspaces/{workspaceId}/changes` または `crdd.list_workspace_changes` で確認できます。ファイル差分は同じ作業領域の `/diff` または `crdd.get_workspace_diff` に `path` と比較方法を指定します。`staging` はステージ済みと未ステージを分けて返し、`working` は現在のコミットから見た未コミット変更の正味を返します。どちらもDirect・Isolationで利用でき、未追跡ファイルの本文は返しません。`committed` はIsolationのコミット済み差分で、正本にだけ追加した変更は混ざりません。Workbenchでは「作業領域」で差分を確認し、表示中のコミットを別の作業領域（DirectとIsolationのどちらも）へ取り込めます。HTTPでは取り込み先の `/merge` に `{"sourceWorkspaceId":"…","sourceCommit":"…"}` をPOSTし、MCPでは `crdd.merge_workspace` に `workspaceId`（取り込み先）・`sourceWorkspaceId`・`sourceCommit` を指定します。

競合はマージ先の作業ツリーに残ります。手作業、またはObjectiveに属さない通常の単発Taskで解消してください。単発Taskの起動時に専用モードは不要です。解消したファイルを通常どおりステージし、コミットするとマージが完了します。試行だけではコミットされません。

まず `crdd.create_objective` または `POST /api/repositories/{repositoryId}/objectives` でObjectiveを作る。所属・依存はここでは指定しない。どちらの作成にも表示名 `title` が必要で、IDはサーバーが採番する。続いて `crdd.create_task` または同じリポジトリの `POST …/tasks` で、作成応答のUUIDを `objectiveId` に指定する。依存がある場合は、先に登録したTaskのIDを `requires` に並べる。Objective照会の `taskIds`・`dependencies` は、Serverが現在の所属・依存を返す欄である。

分割保存のObjectiveを開始するには、`POST /api/repositories/{repositoryId}/objectives/{objectiveId}/start` に `workspaceId` だけを送る。MCPの `crdd.start_objective` には `repositoryId`、`objectiveId`、`workspaceId` を指定する。Serverが先頭Taskを選び、受付結果はそのTaskとAttemptを返す。RESTの202と `Location` は先頭試行の登録を示し、Objective全体の起動・進捗・完了は保証しない。応答不明時は自動再送せず進捗を確認する。`waiting` の間に同じWorkspaceへ開始を明示的に要求し直すと、元の先頭TaskとAttemptの受付を続ける。別Workspace・実行中・一時停止中の調停は、開始の再要求では変更しない。Objective由来の試行を単発の再開で起動することはできない。

全体の進捗は `GET /api/repositories/{repositoryId}/objectives/{objectiveId}/progress` または `crdd.get_objective_progress`（`repositoryId` と `objectiveId`）で確認する。調停の状態と所属TaskのID・表示名・今回の試行が分かる。過去の調停・単発実行は含めない。調停の終了は、成果の達成を意味しない。

Workbenchでは現在の実行状況から実行目標を選び、書込みが許可されていれば開始・一時停止・継続と、表示した試行への取消要求・再試行を操作できる。開始時のDirectまたはIsolationのIDは明示して選ぶ。画面の「受け付けました」「取消を要求しました」は開始・停止の確定ではない。操作結果が確認できない場合は、同じ操作を繰り返す前に画面で読み直した進捗を確認する。

書込み権限があれば、`POST /api/repositories/{repositoryId}/objectives/{objectiveId}/pause`（本文は `{}`）または `crdd.pause_objective`（`repositoryId` と `objectiveId`）で、新しいTaskの引渡しを一時停止できる。引渡し済みの試行はそのまま続く。

Objective配下で現在実行中の試行は、元の実行主体がTask IDとAttempt IDを指定して個別に取り消せる。202はその試行への取消通知であり、停止の確定はTaskの状態で確認する。取消が確定した場合は後続を起動せず、Objectiveが持つWorkspaceの利用権も自動では解放しない。解放は明示終了として別に行う。

Objectiveの調停は `POST /api/repositories/{repositoryId}/objectives/{objectiveId}/resume`（本文は `{}`）または `crdd.resume_objective`（`repositoryId`、`objectiveId`）で継続する。WorkspaceやTask、試行IDは指定し直さない。一時停止からは保存済みの調停を継続する。現在の調停の末尾が失敗・取消・中断で終端確定していれば、同じTaskとWorkspaceで新しい試行を登録する。回収未確認の中断観測だけでは継続できない。

202と `Location` は受付とObjectiveの進捗照会先を示し、Taskの起動・結果は保証しない。503または応答不明なら、進捗とTaskの最新試行を確認し、要求を自動再送しない。単発Taskの終端後のやり直しは、通常の試行開始で新しい試行を作る。

作業領域を別の仕事に使えるようにするには、今回の試行がすべて終端済みになってから「調停を終了」を選ぶ。RESTでは `/end` に空のJSONオブジェクトを送り、MCPでは `crdd.end_objective` に `repositoryId` と `objectiveId` を指定する。待機・実行・回復待ちの試行がある場合は終了できない。失敗・取消・未着手はそのまま残り、終了を成果の達成とみなさない。

### HTTP APIとMCP stdioの性能計測

`40_Develop/crdd-server` で `npm run benchmark -- 3` を実行する。反復回数は1〜10、既定は3。Workbenchの配布物がない場合は先に `40_Develop/workbench-ui` で `npm run build` を実行する。計測は配布入口（`template/tools/crdd-server.ts`）から起動し、配布物とロゴの所在は計測側で決めない。`CRDD_WORKBENCH_CLIENT_DIRECTORY`・`CRDD_WORKBENCH_LOGO_FILE` を指定した場合はその所在を、未指定なら配布入口の既定を使う。出力には、最初のObjectiveの作成と、その1件が入った一覧の取得について、時間（最小／中央値／最大）とGit起動回数が含まれる。単体CLIと合成リポジトリだけを使用し、共有OAuthや外部Gitホストの待ち時間は含まない。[計測境界](../06_Architecture/Details/workbench-server/01_Architecture.md#http-apiとmcp-stdioの開発計測)も参照する。

### 公式MCP Inspector

[公式Inspector](https://github.com/modelcontextprotocol/inspector) の固定版 `2.16.0` を開発用に使う。Windowsの今回の確認では Node.js `24.22.3` を使用した。製品のNode.js下限や依存へInspectorを加えない。確認には専用の作業領域を使い、`MCP_INSPECTOR_SECRET_STORE=memory`、`MCP_STORAGE_DIR`・`MCP_CATALOG_PATH`・npm cacheをその領域へ限定する。既存のInspector設定や実資格は読ませない。

公式Repository Rootを起点に、Inspector CLIで既存stdio入口のTool一覧だけを確認する。外部配信から導入する場合は固定版と依存を確認し、インストール時スクリプトを無効にする。

```text
npm exec --ignore-scripts --yes --package @modelcontextprotocol/inspector@2.16.0 -- mcp-inspector --cli --protocol-era modern --method tools/list --strict --format json -- node template/tools/crdd-server.ts --mcp-stdio
```
