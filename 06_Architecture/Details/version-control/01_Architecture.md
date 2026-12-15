# Version Control境界

<a id="vc-usage-lifecycle"></a>

## Git操作の共通ライフサイクル

バージョン管理（Version Control、以下VC）は、Repositoryを観測し、指定されたGit操作を実行し、技術結果を返す。呼出し側は対象・目的・操作許可・業務状態を所有する。Gitの観測結果は操作許可ではない。

```text
対象と期待値を受け取る → 所属・実体・必要な改訂を確認
  ├─ 読取り → 対象の観測 → 必要な現在性の照合 → 技術結果
  └─ 変更   → 直前照合 → 明示操作 → 読戻し → 技術結果
                              └─ 部分成立／不明 → 成立済み段階を返す
```

全操作で作業ツリーの状態やHEADを読むわけではない。FilesystemやGit Objectの直接読取りはGit子Processを起動しない。以下のコマンド列では共通の起動オプションを省く。

### 対象・改訂・内容の読取り

```text
所在地・保存先の実体
  管理領域をFilesystemで確認 → 所属と作業ルートの実体を返す
    必要な場合だけ HEAD／Ref／Object を別に読む

Worktreeの対象確認
  worktree list → for-each-ref → Directoryの実体・所属を照合
    直接Refが得られないときだけ symbolic-ref で間接Refと区別

変更集合と現在内容
  diff（基準とHEADの共通祖先→HEAD）→ diff（HEAD→Index）→ diff（Index→作業Tree）
    → ls-files（未追跡）→ 変更集合
  Treeの一覧      → ls-files（追跡済み・無視対象外の未追跡）
  現在Fileの読取り → 対象確認 → 必要な ls-tree／diff → 前後の一致確認

固定内容とRepositoryの列挙
  固定CommitとPath → 管理領域からCommit／Tree／Blobを直接読取り
  ファイルとIndexの列挙
    rev-parse --show-toplevel → ls-files（通常一覧）→ ls-files --stage
  サブモジュール宣言 → 対象の .gitmodules を config --file で読取り
```

- Worktreeの対象だけを読む通常経路は2起動。変更の有無は未観測として返し、未観測と変更なしを区別する。
- `readRepositoryLocation` は目的に応じて配置実体や同じ配置時点のHEADを返す。Refの読取りだけではCommit／Treeの実在を保証しない。実在の確認が明示された場合も同じ配置を使い、前後の一致が必要な操作では呼出し側が各時点の配置を照合する。
- Gitを起動しない改訂読取りは、確認済みの管理領域にあるHEAD・Refの通常ファイルだけを開く。シンボリックリンクやジャンクションはたどらない。個別Refの正規の不存在を確認した場合だけ `packed-refs` に切り替える。配置の確認自体は改訂の取得成功を必要としない。
- Worktreeの直接ブランチを読むときも、不正なリンクや親の差し替えを個別Refの不存在と扱わない。この場合はGitのRef解決へ切り替えず停止する。
- 変更集合の三層は別の事実であり、各diff前に外部フィルターの有効設定を確認する。Rootの実体、現在HEAD、固定Commitの内容も相互に代用しない。
- `readRepositoryEntries` は通常の一覧とは別に、同じ `ls-files --stage` の観測からファイルの追跡パスを返す。未追跡ファイルとGitlinkはこの集合に含めず、観測不能はnullで返して0件と区別する。Gitのパス表記と大小文字を保ち、追加のGit起動は行わない。
- `readOriginHttpsRemote` は、必要な場合だけ単一のHTTPS接続先を取得した前後の同一設定を観測する。次の照合は設定の実体・内容の一致だけを返し、Gitを起動せず設定の本文や識別値を公開しない。差異・観測不能は以前の結果をそのまま使えないことを示し、接続先や認可が変わったとは断定しない。
- 除外設定は明示要求に限り、`info/exclude` をFilesystemで原子的に更新・読戻しする。Git利用者設定の読取りは `config` の観測であり、認証ではない。

#### Git利用者設定

Git利用者設定は`readGitUser(repository)`（結果型`GitUserResult`）で読む。検証済みRepositoryで有効な`user.name`／`user.email`だけを取得し、未設定は`completed`のnull、Root拒否は`blocked`、Git失敗・不正出力は`unknown`として区別する。Gitの既存設定優先順位と末尾の有効値を使用し、名前・メールの自動補完・小文字化・ハッシュ化をしない。メールの本人確認やPrincipal生成はVCの責務ではない。

Git実行は既存`executeGit`を再利用し、shell非使用・非対話・親`GIT_*`の分離・30秒期限を維持する。Windowsではホスト管理のProgram Filesに入ったGit for Windowsを初回ロード時に絶対パスで解決し、作業ツリーやPATHから実行ファイルを探さない。標準配置がない場合は起動失敗として扱う。作業ディレクトリとGit管理Directoryは従来の対象を使い、Linkedの`.git` FileをDirectoryとして渡さない。既存のRepository-local include・未対応extension等の拒否は緩めず、その範囲でsystem/global/local設定とglobal側includeを読む。Author環境値・Commit履歴・OSユーザーへfallbackしない。設定元Path・生stderr・他のGit設定は返さない。

VCはCLI入口（bin）を持たない。Gitユーザー設定は呼出し側がLibraryの`readGitUser`で読む。

利用者設定を要求主体へ結び付けるかどうかは呼出し側が判断する。VCは認証や主体を決めず、呼出し側に依存しない。設定値は個人情報のため、利用側は許可された要求・記録・表示に限定する。

### 作成・変更・回収

```text
Worktree作成
  必要に応じて config → status → for-each-ref（基準を観測）
    → worktree list → check-ref-format → check-ignore → show-ref --exists
    → worktree add -b → 新しい一覧で登録・Branch・実体を確認

Merge
  対象・HEAD・設定・祖先関係を確認
    → git merge --no-ff を一回だけ発行
    → HEAD・親・マージ識別子を確認、競合時はGitの未解決状態を保持

Worktree・Refの除去
  登録・直接Ref・期待OID・実体・変更状態を確認
    → Worktreeを除去 → Worktreeの不存在を確認
    → 期待OID付き update-ref --no-deref -d → Refの不存在を確認
```

### Index・通常Commit・送信

```text
Stage   → ls-files -s（gitlink）→ config → 必要時 ls-files・check-attr → add
          → 子があれば update-index --cacheinfo 160000 → ls-files -s で確認
Unstage → reset --quiet HEAD -- 対象Path
Commit  → commit → rev-parse HEAD（成功後）
Push    → 検証済みの送信先・期待OIDを受け取る → rev-parse HEAD
          → push --porcelain → ls-remote で送信先Refを確認
Fetch   → 同名の上流・取得先・資格を確認 → 明示refspecの fetch → 追跡参照を読戻し
Pull    → 見ていたHEADを照合 → Fetch → 取り込むコミットを確定 → Mergeと同じ処理
```

これらは独立した完成操作。通常Commitが自動でStageすることはない。送信先の観測は明示の読取りであり、送信許可にはならない。Force Push、自動再送、`git pull`の起動は行わない。Fetch・Pullの契約は[上流・子の取得とプル](#workspace-retrieval)に従う。

### 共通化する境界

同じ要求・同じ観測時点のRoot実体、登録一覧、直接Ref、ファイル一覧・フィルター設定の取得は共通化できる。ファイル一覧の重複取得、同一の差分観測中のフィルター再照会、固定Commit検査と書込み準備の不要な結合は候補であり、現在性・失敗分類・外部フィルター非起動の保証を見直し前に照合する。

ローカル除外登録の入力は、Repository Root相対のパス（先頭`/`は不正として拒否）である。除外Fileへは先頭に`/`を付けたRoot固定の行（例: `/.crdd/`）を書き、登録済みかもこの行で照合する。Root直下だけに効き、下位の同名Directory（例: `template/.crdd/`）は除外しない。先頭`/`のない既存行は利用者の設定として書き換えず、その有無にかかわらずRoot固定の行が無ければ追記する。

ローカル除外登録では受付時に安定読取りした除外本文を、同じ登録処理の元版として使う。登録済みなら元版と領域の同一性を照合し、本文の再読取りや書込みは行わない。追記時の一時ファイル・直前CAS・置換後読戻しと、欠測時の観測境界は維持する。

ローカル除外登録の結果は書込みの発行・確認・清掃の状態を返す。形式名や改訂番号は返さず、結果不明の場合の回復参照は登録対象（入力のRoot相対パス）に結び付ける。

変更前と読戻し、回復の再入場、別権限や別時点の再確認、ファイルの読取り前後は統合しない。要求をまたぐキャッシュや、目的を問わずあらゆる情報を集める検査は作らない。

`getRepository(candidate, "placement")`は、受付時の一つの観測から操作用Capabilityと正規Directory・Linked区分を返す。既定の戻り値は変更しない。返した配置はその後のGit操作の生存確認を代替しない。通常Repository自身へMergeする準備では、初回の登録一覧と同じRootの配置を再利用する。Linkedや別の共通管理領域では従来どおり所有元と対象を観測する。

通常Repositoryの主WorktreeへのMergeでは、準備で確定したGit管理領域を、一つの要求内のGit呼出し・MERGE_HEAD読取りで再利用する。再利用時はRootと管理領域の実体、HEAD制御ファイル・設定・除外の観測値、`commondir`と欠測していた除外設定の明示不存在を照合する。処置を発行する前と結果を確定する前に、現在の直接ブランチとそのHEADを観測する。Linkedを正本として扱わず、未完了のマージは自動で継続しない。

## 実行断面の固定に使う既存Commit契約

作業ツリーのIndexに対するステージと通常コミットは別操作とする。固定したコミットの内容は `readCommitFile` で読み、モードと実Blob OIDを返す。旧候補専用の選択コミット生成と固定Treeの出力は行わない。

## Repository配置観測の重複探索統合

`location.ts`のPackage内部観測は、私有WeakMapで検証済みCapabilityの元参照を照合し、exact Rootの絶対Directory・実Pathと現在のGit配置を一回の探索で返す。弱参照表は参照を手放した呼び出し側のRootを保持し続けない。Package Rootの公開APIには追加せず、観測結果をcache・Authority・永続状態にしない。観測中の差替え・不正・不明はnullとし、次の呼出しでは改めて観測する。

作業ディレクトリからの受付は、上方探索で確認した最寄りRootから同じ呼出し内でCapabilityを発行し、Git配置を取り直さない。通常のHEAD照会と固定スナップショットの最初の改訂観測は、同じ観測で得た配置からHEAD／Refを安定読取りする。明示的な改訂指定は入力値の取得後に配置を再確認し、固定スナップショットではTree観測後に改訂と配置を新しく観測して元との差を拒否する。

固定スナップショットの観測結果は、確定したCommitとTreeを取得元のリポジトリ実体に結び付ける。形式名や改訂番号は含めず、観測結果を実行許可として使わない。論理リポジトリと作業領域の実体のハッシュは引き続き別々に求める。ハッシュの区切りから版を外したため、同じ実体でも旧版とは値が異なる。新旧の値は混ぜて照合しない。

最寄りRootの場所だけが必要な利用側には、一回の探索で得た実体の正規Pathを返す。固定Commitの一ファイル読取りは最初の配置から共通管理領域を得て、読取り後の形式確認は維持する。Fileの内容を取得できれば `read`、固定CommitのTreeでPathの不在を確認できた場合だけ `missing` とする。入力不正、Git Objectの欠落・破損、Path上の型の不一致、配置・形式の観測不能は `unavailable` とし、不在に含めない。別々のAPI呼出しやI/O phaseを跨いで古い観測結果を使い回さない。書込み前後・atomic replace／readback後・Lock／cleanupで必要なfresh確認は各Ownerが従来どおり呼ぶ。保存用のIdentityをCommit観測・AI実行許可へ昇格しない。

一回のディレクトリ解決で指定パスと正規パスが完全一致する場合は、解決後の実体確認を一回で行う。異なる場合は正規パスと指定パスをそれぞれ観測し、解決前の実体と一致しなければ拒否する。

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000002](../../Definitions/ARCH-000002/architecture_definition.md) | 契約移行時に旧／新Consumerを検索できるSnapshotと差分Portを提供する。 | Partial |
| [ARCH-000009](../../Definitions/ARCH-000009/architecture_definition.md) | 起点Pathから正確なRepository Root／worktree種別を検証し、選択差分のStage／Commit／確認済み通常Pushを目的別Portで扱う。 | Covered |
| [ARCH-000014](../../Definitions/ARCH-000014/architecture_definition.md) | Runtime Artifactの完全性評価へ単一Snapshotとrevisionを提供する。Trust判断は所有しない。 | Partial |
| [ARCH-000016](../../Definitions/ARCH-000016/architecture_definition.md) | 履歴、Working Tree、観測時点を分け、Git commitを現在状態の必須条件にしない。 | Partial |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | Root、Snapshot、History、Diff、Integrityを目的別Portへ分ける。 | [§3](#3-目的別port) |
| Interface Model | Required | Git固有表現をCore契約へ漏らさない。 | [§3](#3-目的別port) |
| Data Flow | Required | 起点Pathから検証済みRootと単一Snapshotを発行する流れを示す。 | [§4](#4-capabilityと再確認) |
| State Model | Required | 未検証、検証済み、変化検出、観測不能を分ける。 | [§4](#4-capabilityと再確認) |
| Sequence | Required | Repositoryの実体と認可を確認してから、用途別の公開入口を使う。 | [§6](#6-利用側の接続順序) |
| Failure／Recovery | Required | Root不明、競合、途中変更時にCapabilityを発行しない。 | [§7](#7-検証) |
| Deployment | Required | Repository、worktree、submoduleと本番Consumerの配置差を扱う。 | [§5](#5-consumer移行の必要条件) |
| Observability | Required | Root kind、revision、dirty state、観測時点、失敗理由を返す。 | [§7](#7-検証) |
| Security Boundary | Required | 読めるPathを自動的に許可済みRepositoryへ昇格しない。 | [§2](#2-責務境界) |
| Implementation Structure | Required | 設計責務を具象差、選択、状態依存、構成、資源Ownerおよび外部境界へ分解する。 | [§Implementation Structure](#implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | 一回の判断を一つのSnapshotへ結び、途中変化を混在させない。 | [正本節](#4-capabilityと再確認) |
| Timing | PASS | 観測時点とRevisionを結果へ付け、古い観測を再利用しない。 | [正本節](#4-capabilityと再確認) |
| Resource Lifecycle | PASS | subprocess、snapshot、一時出力をOperation所有にする。 | [正本節](#7-検証) |
| External Boundary | PASS | GitをAdapterとして扱い、commit済みをCoreの成立条件にしない。 | [正本節](#3-目的別port) |
| Failure／Recovery | PASS | Root不明、worktree、submodule、fake `.git`、観測不能を区別する。 | [正本節](#7-検証) |
| State／Consistency | PASS | 未検証、検証済み、変化検出、観測不能を分ける。 | [§4](#4-capabilityと再確認) |
| Observability | PASS | Root kind、revision、dirty state、観測時点、失敗理由を返す。 | [§7](#7-検証) |
| Security／Trust | PASS | 読めるPathを自動的に許可済みRepositoryへ昇格しない。 | [§2](#2-責務境界) |

結果語彙は次の意味に限定する。

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `version-control.root-capability` | Interface／Security Boundary | 起点Path | exact Repository Root | fake .git、nested、submodule、link | IT | Direct Boundary | root kindとreason | process／handle 0 | Windows/Linux実境界 |
| `version-control.snapshot-port` | Interface／Consistency | working tree／revision | 単一snapshotの結果 | 観測間変更、commit前情報欠落 | IT | Direct Boundary | snapshot identityとobserved_at | 一時出力0 | 代替VCS Adapter未実装 |
| `version-control.change-publication` | Interface／External Effect | 選択差分、Stage領域、Local Commit、確認済みUpstream | 選択差分だけをCommitし、確認したRemote・Branch・Commitを通常Pushして終了後状態を返す | 誤対象、Conflict、Commit失敗、Push拒否、認証失敗、通信断、結果不明の成功化、自動再送 | IT／ST | System/E2E | Tree、差分集合、各Effect発行・確認、Remote結果、終了後状態 | 結果不明時の暗黙再送0、Force Push 0、Process／handle 0 | 部分Stageと大規模Repositoryの操作負担は利用側の評価で確認 |
| `version-control.contract-migration-closure` | Flow／Consistency | 旧／新Owner、Producer、全Consumer、派生物、公開入口、署名・Release | 単一Snapshot上で移行集合が完全一致 | Consumer取り残し、別Snapshot混入、Canonical Path／Identity／State再解釈 | IT／ST | Related 2 Blocks | snapshot identity、集合差分、旧参照 | 全Consumer移行前の旧処理削除0 | 意味妥当性と移行採用は独立レビュー |

導出キーは本領域内でQualityが同じ設計項目を反復参照するための局所参照であり、CRDD全体の安定コンテキストIDではない。

## 現行実装との照合

現行Sourceと既存試験は本詳細設計の正式入力ではない。本設計候補を固定した後、成立済み能力を失わないよう`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類する。

担当責任者: Qual-Lab
最終更新日: 2026-12-15
要求: [`REQ-000036`](../../../01_Discovery/Definitions/REQ-000036/requirement.md)
変更: [`CHG-000071`](../../../99_Roadmap/Changes/CHG-000071/change.md)

## 1. なぜ独立させるのか

Repository Rootの確定、変更集合の観測、固定Snapshotの読取り、CommitやRefの操作はGitの技術責務である。呼出し側にGit CLIや内部構造を解釈させず、改訂を必要としない操作をCommit SHAへ結合しない。

保存する内容と時点は呼出し側の責務であり、Repositoryと改訂の観測方法はVCの責務である。このため `version-control` は特定の用途に従属しない独立パッケージとする。

```text
呼出し側：対象・期待値・操作許可を決める
  → VCの公開操作：技術上の前提を確認し、操作・観測する
    → Git CLI／Git管理領域
  ← 技術結果：成立・不成立・部分成立・観測不能
```

## 2. 責務境界

`layout.ts`がRepository配置・実体Identityの観測と共通再検証を、`ignore.ts`が除外設定の内容生成・Lock・書込み・原子的確定・readback・清掃結果を所有する。公開の`registerRepositoryLocalIgnore`は固定実装へ直接接続し、利用側のAdapter選択・注入を要求しない。利用側も完成結果の確定後だけRuntime領域を作成する。内部の段階別故障試験と、実更新後の読戻し故障を通じた利用側との結合試験を分ける。Lock名、更新順序、結果値、観測不能と不存在の区別は維持する。

| Owner | 所有すること | 所有しないこと |
|---|---|---|
| 利用側Component | 必要な意味、許可する操作、失敗時の処置 | Gitコマンド、`.git`配置、Object形式の再解釈 |
| Version Control | Repository・Worktree・変更内容の完成操作、Git CLI／Object読取り、技術結果の分類 | 業務Object Identity、採否・Release判断、Runtime Data保存 |
| Runtime Data | 検証済みRepository Rootに結合した`.crdd` PathとLifecycle | Repository RootまたはRevisionの独自観測 |
| Release準備 | 固定Snapshotが必要な理由とRelease Gate | 通常作業へClean TreeまたはCommitを要求すること |

<a id="coordinator-repository-environment"></a>

CoordinatorはVersion Controlをimportしない。Serverが既存の`crdd-server/src/service/repository.ts`で、Version Controlの完成操作（Root検証、配置、改訂・Snapshot、固定CommitのFile、配置観測、作業領域の作業ツリーと配置判定）を束ねたリポジトリ環境（`RepositoryEnvironment`）を組み立て、Coordinatorへ渡す。この環境はCoordinatorが受け取る形を固定したものであり、Version Controlの差替え層や新しい公開契約ではない。各操作は呼出しごとにVersion Controlで観測し、結果を保持しない。`.crdd/`と`.crdd-tmp/`の`registerRepositoryLocalIgnore`は、書込みを伴う環境をServerが用意するときに2行を渡して一度だけ呼び、Coordinatorは呼ばない。Version Controlは登録するパスの用途を持たず、パスをRoot固定の行（`/.crdd/`・`/.crdd-tmp/`）に変換し、足りない行を一つの排他・置換・読戻しでまとめて登録する。形の正本は[Coordinatorのリポジトリ環境](../coordinator/01_Architecture.md#repository-environment)とする。

Gitに管理されていない作業領域の一般ファイル読取りや、実行のための開始時状態の観測は呼出し側の責務である。VCの固定Commit読取りに置き換えず、VCは指定されたGit上の対象と既存の実体照合だけを扱う。

### 容量と件数

VCはGit管理File（制御File・設定・除外設定・packed-refs）、内部Path・Tree Cursor・Merge本文・Git表示名、入れ子Repositoryの走査、固定選択のFile数・Path長、Commit本文、Stage対象の単一File、現在のWorktree File、作業差分・Commit間差分、Git ObjectのPack・Index・Object・Tree・Deltaに、独自の容量・件数・深度の上限を設けない。差分を容量で切り詰めず、切詰めを示す結果fieldも持たない。固定ファイルの読取り`readCommitFile`は`{commit, path}`で全内容を読み、作業領域へ書き込まない。

容量とは別に、正しい文字コード、Link拒否、実体と読取り前後の一致、サイズの安全整数、完全読取りとHandle解放、Pathの文法と境界（非空・Traversal・管理領域・制御文字）、CursorのRoot・Directory相関、本文の非空・NUL／DEL・制御文字、入れ子Gitの拒否、Root／Ref／OID／mode／一意性、Filterの拒否、Object ID・Hash・宣言サイズ・Pack／Index checksum・offset・Delta命令範囲・Tree mode・Windows名衝突の検査を行う。OFS Deltaは正の距離で過去offsetだけを参照し、REFの循環とTreeの現在分岐の祖先循環を直接拒否する。同一subtreeを別Pathから使う正常構造は拒否しない。Refの1,024文字、MERGE_HEADの形式検査、明示ページ選択、Git子Processの出力量とTimeout、呼出し側の受信量は別の契約である。

上限がないことは任意の容量・深度の取得成功を保証しない。RuntimeやOSのBuffer・文字列・メモリ・再帰Stackの限界は残り、大量展開で応答遅延・メモリ不足・Process終了が起こり得る。致命的なメモリ不足やOS終了時の結果返却は保証しない。

### Source構造と技術責務

VCはRepository・Worktree・共通Git技術を所有する。作業領域の名前・配置・保持Ref・業務記録は呼出し側が決め、VCは明示された技術要求を処理する。

```text
src/                 Folderを持たない平坦な構成。File名がGit上の操作・対象を表す
├ index.ts         公開入口（Root公開API）
├ execute.ts       固定Git Processの構成、用途別の期限と終了結果
├ read.ts          Gitの読取り。読取りCommandの既存制約、Branch名・コミットID・コミット対象Pathの文法検査、
│                  入れ子のリポジトリ・子の一覧、.gitmodules・gitlinkの読取り（作業ツリー・Index・HEADの違い、コミットの照合）
├ objects.ts       Object読取り・解析
├ layout.ts        Git管理配置・実体の検査
├ location.ts      検証済みRepositoryの取得・freshなRoot再確認
├ revision.ts      現在／指定Revision・形式・技術Identity
├ reference.ts     Worktree作成の基準とする直接Branch Refの観測（Refの作成・削除は公開しない）
├ files.ts         現在Tree／File・固定Commit File
├ ignore.ts        Gitの除外設定（.git/info/excludeの安全な更新、作業ツリーの管理された.gitignore）
├ user.ts          Git利用者設定の読取り、コミット名義の値検査
├ worktree.ts      作業ツリーの取得・Git実行の土台（実行先の解決、マージ途中状態の観測）
├ checkout.ts      作業ツリーへの展開と片付け（作業ツリーの作成・削除、子の手元のコピーの展開・管理領域）
├ placement.ts     作業領域の配置の判定、子の一覧・手動の展開
├ stage.ts         Working Tree／Indexの変更集合・Stage／Unstage（子のgitlinkを含む）
├ diff.ts          現在Fileと固定Commit間の差分
├ commit.ts        通常Commitと確定HEADの読戻し
├ merge.ts         現在Worktreeへの取り込み（Merge）・親／Tree
├ remote.ts        Remote観測と、取得・送信が共有する送り先・資格・通信条件
├ fetch.ts         上流・子の取得、子の取得先URLの解決
├ pull.ts          上流を取得して取り込む（プル）。取得はfetch.ts、取り込みはmerge.tsへ委ねる
├ push.ts          送信（明示Push）
├ submodule.ts     子の追加・版の切替え・外す・取得、宣言から外れた子の整理
└ types.ts         Repository・Worktree操作の要求・結果
```

Sourceは責務別Folderを置かず一階層とする。Folderで区別していた`git/`・`repository/`・`worktree/`は、同じRepositoryへの技術操作として互いに参照し合うため、File名だけで操作対象を表す。依存はFile単位で循環させない。読取り（`read.ts`）・実行先の解決（`worktree.ts`）を下位に置き、子の宣言の読取りは`read.ts`、手元のコピーの展開と作業ツリーの作成・削除は`checkout.ts`、子の変更操作は`submodule.ts`が所有する。

旧 `workspace/`・`publication/`・用途別Adapter／Factoryは撤去する。単に別Sourceの旧経路を呼ぶFacadeにはしない。Main／Linkedの内容操作は同じ実装を使い、MergeのHEAD／Index／MERGE_HEADは入力Worktree固有とする。汎用Git CLI・新しいLock・Store・互換Readerは追加しない。

`version-control.contract-migration-closure`の確認義務とQA-000001の`RCM-ST-012`はOPENを維持する。Root観測・固定Snapshot・実際の利用側を使って確認し、公開・リリース・回復を含む実環境全体の成立は別途観測する。

Git配置の実体識別では、WindowsのNode BigInt statが返す`-2^63 ≤ ino < 0`を、同じ64bit列の符号なし値へ正規化する。`layout.ts`のPath・descriptor両観測を同じ表現で比較し、別ID・ゼロ・型不正・範囲外・POSIX負値・link・型・dev・birthtime・途中変更の拒否を維持する。既存の正値、Git配置契約、公開結果や保存済みIdentityは変更しない。

明示されたWorktree／Branchの作成・除去、通常コミット、固定差分と通常マージ、共有Git整合をVCが扱う。作業領域の寿命・採否・操作許可は呼出し側が所有する。Tree／差分の読取りは、変更操作の成立を意味しない。

固定コミット間の共通祖先は、同じオブジェクト形式の二つのIDに対するGitの読取りで取得する。共通祖先がない場合、複数の場合、または観測できない場合は比較基準を推測しない。作業領域の保存済み基点を作る処理ではない。

登録済み作業領域の未コミット差分は、固定したHEADまたは観測したIndexに一致するパスに限って本文を開く。未追跡だけのファイルは差分対象にしない。観測中に協調しない外部操作がIndexを変更しないことまでは保証しない。

### 通常コミットと二親マージ

取り込み先、取り込むコミット、操作の許可は呼出し側が決める。コミットは通常のIndexを使用する。マージは標準Gitを1回発行し、競合は作業ツリーに残す。事前シミュレーションや候補専用Refは作らない。マージ成功はGitの親と件名を再確認する。記録済みRefの厳密な回収は別操作とし、使用中・期待OID不一致・観測不能なら削除を発行しない。

取り込み先と取り込み元は、DirectとIsolationのどちらでもよい（同じ作業領域どうしは `commit_merge_input_invalid`）。違いは配置とブランチの規則だけとする。

| 項目 | 契約 |
|---|---|
| 取り込み先 | Directは主作業ツリーの直接ブランチ（`readPrimaryMergeTarget`）、Isolationは専用ブランチ `crdd/workspace/<id>` の登録済みlinked worktreeで、HEADとブランチ先端の一致を確かめる。`MERGE_HEAD` は取り込み先自身のGit管理領域で観測する |
| 取り込み元 | 指定したコミットが、Directでは直接ブランチの先端、IsolationではWorktreeのHEADと専用ブランチの先端に一致すること。違えば `commit_merge_source_changed` |
| 名義 | マージコミットの作成者とコミッターに、呼出し側が渡した名義（名前とメール）を使う。検査規則は通常コミットと共通 |
| 固定の設定 | `merge.verifySignatures=false`、`submodule.recurse=false`、`--no-edit`・`--no-gpg-sign`・`--no-autostash` |
| 始める前の拒否 | `LC_ALL=C` でGitの「would be overwritten by merge」（未コミットの変更・未追跡のファイル）の既知の文言を確認でき、かつHEAD・`MERGE_HEAD`・Indexの内容（`ls-files -s`）が変わっていない場合だけ `commit_merge_worktree_changes` とする。それ以外の失敗は `commit_merge_outcome_unknown` |

### Git Worktree管理の実装契約

配置と実体を扱う `location.ts`・`layout.ts` の上に、固定対象を解決する `worktree.ts` を置く。作業ツリーの照会、作成前の変更確認、マージ途中状態（`MERGE_HEAD`と未解決Index）の観測は対象解決側が担い、ファイル読取り、参照、ステージ、コミット、マージ、送信、作業ツリー管理が同じ解決処理を使う。共通のGit実行接続は対象・期限・失敗の分類を維持する。作成・削除とサブモジュールの処置は `checkout.ts` が選び、読取り経路から作成・削除を発行しない。パッケージの公開名と結果は変えない。

この段階は固定Base Commitから独立作業Treeを作り、明示終了時に不要なWorktreeと専用Branchを削除する技術処理に限定する。新しい利用者入口、採否判断、Task保存、Merge、互換Readerは追加しない。実装・検証・公開Symbolへの接続が完了するまでは公開Capability完成と扱わない。

| 操作・境界 | 契約 |
|---|---|
| 入力の結合 | 検証済みRepositoryと上位指定の相対Path／Branchを受け、作成はfull Base Commit、削除は期待HEADを必須とする。業務識別子と既存Path／Branchの選択は呼出し側が所有する。Mainは観測・内容操作対象であり、削除対象にしない |
| 所属Repository | 標準GitのWorktree一覧のmainを候補にし、既存Root検証・layoutの共通管理領域との一致を確認する。linkedからの呼出しでも所属Root直下へ置く。bare、別Repository、移動・重複・観測不能を推測で補わない |
| 配置 | 上位が所属Root内の相対PathとBranchを明示する。配置選択は呼出し側が所有する。Path逸脱、祖先link、既存Worktree・登録・Branchの衝突は上書きしない。既存の親Directoryは許容するがVCでは除去しない。ignore設定を暗黙更新せず、既存除外の成立を前提確認する |
| 作成 | full Commit IDをCommit実体へ照合後、標準Gitで専用BranchとWorktreeを作る。共有Treeのdirtyはコピーせず、Gitの再帰取得も行わない。ローカル展開を明示した隔離作業場所だけは、同じ固定版のサブモジュールを既存のローカル資源から展開する。新しい一覧で指定Path・Branch・HEADの登録と実体を照合する。作成直後の変更有無は観測せず`dirty: null`を返す |
| 観測 | 登録と実体の有無、HEAD、Branch、locked／prunableを観測する。staged・unstaged・未追跡・ignoredを含む変更・残存の有無をdirtyとして検知し、未取得nullと区別する。観測失敗を不存在・cleanへ畳まない |
| 終了要求 | 呼出し側が採用・取込済み又は不採用・破棄を確定し、対象と非使用を確認して要求する。採用時は取込先の成果と採用記録を確認し、未取込残差・未追跡・ignored成果の破棄範囲も明示する。採用という結果だけで未取込内容まで消さない |
| 削除前確認 | Repository、Worktree実体・登録、専用Branchと期待HEADを再照合する。継続利用・期限付き明示保留・実行中・Gitのlocked状態・対象不一致・観測不能では停止する。dirty・未追跡・ignored成果は、確定した破棄範囲に含まれるなら削除拒否理由にしない |
| 削除順序 | Worktreeを標準Gitで除去→実体と登録の不存在確認→専用Branchを期待HEAD付きで削除→Ref不存在確認。未mergeの不採用Branchも明示破棄できる。変更を伴うWorktreeに必要な標準Gitのforce指定は、この確定済み対象だけに限定する。lock突破や未知の入れ子Repositoryの再帰削除へ拡張しない |
| 削除後 | 不要なWorktree・登録・専用Branchを残さない。必要な判断資料は責務Ownerが保全し、不要なWorkspace Directoryも確認後回収する。Commit Objectの即時消去・安全消去は保証せず、Git標準の参照と回収に任せる。他Branch・共有Tree・他Workspaceを変更しない |
| 外部処理 | 親Git環境・global／system設定、hook、fsmonitor、lazy fetchを抑止する。checkoutのsmudge／processと状態確認のclean／processを事前評価し、設定があれば未対応として拒否する。前段diff helperの成立をcheckoutへ流用しない |
| 途中失敗 | 要求未発行、発行後の非0、timeout、部分登録、読戻し不能を分ける。Worktree除去とBranch削除を別に観測し、一方だけの成立を全体成功にしない。同じ対象と成立済み段階へ再入場できる情報を返し、別ID再試行・自動Rollback・reset・prune・対象不明の強制清掃はしない |
| 競合 | 標準GitのRef／Worktree保護を使う。Hostによる非協調変更を完全に原子化する保証は作らず、独自Lock・Registry・常駐監視を追加しない |

技術APIは`createWorktree`、`getWorktree`、`removeWorktree`とする。削除の`discardChanges`は省略時false、明示trueだけで変更・未追跡・ignoredの破棄を許容する。明示trueでは未コミット変更の有無を判定に使わないため、削除前の dirty 確認を行わない。Gitの登録、実体と期待HEAD、入れ子リポジトリ、処置後の不存在の確認は維持する。上位は処置期間を通じ既存の利用調停で非使用を維持する。VC単独でTask実行中・採否・保留を判定したとは表示しない。WorktreeとBranchの不存在を独立観測し、Branchだけ残る部分状態も同ID・期待HEADで再入場する。親DirectoryはVCでは削除せず実観測を返す。呼出し側が専用親の再利用禁止と明示回収・保存を所有し、観測不能はnullで保持する。submoduleの参照先が不存在又は空で、Worktreeのsubmodule管理領域がなければ、参照だけを理由に廃棄を拒否しない。内容・管理情報・入れ子Gitがある場合又は観測不能では止める。参照だけを理由にforceを加えず、任意再帰削除をしない。

実行先と画面の対象だけを確認するときは、`getWorktree` の `target` 観測を使う。通常時は `worktree list` 一回と直接Branchの `for-each-ref` 一回で登録・HEAD・Refを観測し、同じ確認中に使い回す。フォルダの実体と所属はFilesystemで確認する。直接Refが得られなければ未解決の間接Refを不存在と区別する。変更状態は読まず `dirty: null` とし、広い観測を使う作成・廃棄・再入場やファイル読取り前後の再確認は置き換えない。

サブモジュールの内部観測は、検証済みリポジトリの固定コミットから、Gitlinkと同じ版のルート `.gitmodules` を読み、正確なパス、宣言名、子コミットの識別子を一対一で対応付ける。作業ツリーの宣言、現在のHEADやIndex、設定の参照先は使わない。明示されていない・重複する・別名に解釈され得る対象や観測不能を、リンクなしの正常結果にしない。URLの記述は未解決のままとし、取得先の照合や資格の決定をこの読取りに含めない。

登録済み隔離作業場所（Isolation Workspace）の明示的なローカル展開は、Direct側の検証済み `.git/modules/<宣言名>` だけから固定子コミットを取得する。子の通常の作業ツリーと管理先は隔離作業場所専用とし、Directの子、設定、Indexは変更しない。破棄時は保全した固定宣言、子のGitfile、管理先と `core.worktree`、固定子HEADを照合し、隔離作業場所の専用管理先で標準の `git submodule deinit` を行う。対象の移動後に中断しても、同じ対象を照合できる場合に限り再入場できる。所有物または回収後の状態が確定できない場合は成功にしない。ローカル展開は通信しない。リモートからの取得は下記の子の操作が所有する。サブモジュール内の閲覧、提供元へのファイル供給はこのローカル展開の保証に含まない。作成時にDirectの手元のコピーへ固定子コミットがない子があれば、作成を止めずに子を未展開のまま残し、利用者の手動の展開に委ねる。展開は1階層だけとし、子の中の入れ子の子（孫）は展開しない。

<a id="workspace-submodule-rules"></a>

作業領域の子は `observeWorkspaceSubmodules` で観測する。固定コミットのgitlinkごとに、子の実ディレクトリ、子の `.git`、その作業領域が所有する管理領域（Directは `.git/modules/<宣言名>`、Isolationは専用の管理領域）、子のHEADを照合し、gitlinkどおり・版違い・未展開に分ける。子の `.git` があってもHEADがない子は、DirectでもIsolationでも未展開とする。別の管理領域を指す `.git`、Isolationのディレクトリ形式の `.git`、安全でない宣言名、Link、`.git` のない非空ディレクトリ、観測不能は不正として止める。ディレクトリ形式の `.git` はDirectで人が置いた従来形式の子に限り観測として受ける。HEADのないディレクトリ形式の子は手動の展開の対象外である（下記）。

子の規則はDirectとIsolationで同じである。違いは置き場所だけとする。Task開始の直前に子を展開・変更しない。

| 子の状態 | Task開始の直前 | 一覧の状態値 |
|---|---|---|
| gitlinkどおり | 始める。読取り専用で渡す | `expanded` |
| 版違い | 始める。人が選んだ版として戻さず、読取り専用で渡す | `different` |
| 未展開（`.git` があってもHEADのない子を含む） | 止める（`workspace_submodule_unexpanded`）。利用者が手動で展開した後に開始し直す | `unexpanded` |
| 未展開で、記録された版（固定子コミット）が手元にない | 止める（`workspace_submodule_fetch_required`）。子のリポジトリの権限がある人が子を取得（`fetchWorkspaceSubmodule`）し、手動で展開した後に開始し直す | `fetch_required` |

子の未コミット変更は開始を妨げない。子は実行役から読取り専用である。配置の確認 `assessWorkspacePlacement` は、使える配置か止めた理由（子の理由か `workspace_unavailable`）を一度の観測で返す。受付・引渡し・起動直前で同じ理由を使う。

子の追加・削除が未コミットの作業領域では、どの子の判定よりも先に `workspace_submodule_uncommitted` で止める。追加しただけの子にはAIの書込みを防ぐ覆いが効かないためである。判定は次のとおりで、名前とパスで比べる。起動直前の再確認では作業ツリーの `.gitmodules` も照合し直す。

| 比べるもの | HEADだけにある | 作業ツリー（またはIndex）だけにある |
|---|---|---|
| 作業ツリーの `.gitmodules` とHEADの `.gitmodules` の宣言 | 未コミットの削除 | 未コミットの追加 |
| IndexとHEADのgitlinkのパス | 未コミットの削除 | 未コミットの追加 |

両方にない・両方で同じなら一致とする。HEADに `.gitmodules` がない場合も宣言は空として比べる。HEADとIndexにgitlinkがなく、作業ツリーにも `.gitmodules` がなければ、子のないリポジトリとして宣言を読まずに一致とする。gitlinkの行はGitの出力をバイト列のまま切り出して読む。受付と起動直前の再確認（`canStillLaunch` を含む）は同じ観測でIndexのgitlinkを照合する。

子の一覧は `listWorkspaceSubmodules` が返す。子ごとに相対パス、gitlink、子のHEAD（ない場合はnull）、上表の状態値を返す。行の状態の集合は変えず、一覧の全体に未コミットの子の追加・削除（`uncommitted`、上の判定）を加える。読取りとGitの参照解決だけを行い、展開・取得・書換えはしない。

手動の展開は `expandWorkspaceSubmoduleAt` で、指定した子1件だけを記録された版へそろえる。

| 条件 | 結果 |
|---|---|
| 既にgitlinkどおり | 何もせず展開済みとする |
| 記録された版が手元にない | 書き込まない（`missing`） |
| 版違いの子、またはHEADのない子に未コミットの変更・未追跡のファイルがあると確かめた | 触らずに返す（`changed`） |
| 子の変更の有無を確かめられない（版違い・HEADなしとも。DirectとIsolationで同じ） | 確認できないとして書き込まない（`unconfirmed`）。人が子を直す |
| Directで子の `.git` がディレクトリ形式（従来形式。版違い・HEADなしとも） | 確認できないとして書き込まない（`unconfirmed`）。変更がなくても `changed` にしない。人が子を直す |
| 親HEADにない子 | 書き込まない（`not_found`） |
| それ以外の未展開・版違い | 手元のコピーからgitlinkの版へそろえる |

- 展開は通信せず、`protocol.allow=never` で手元のコピーだけを使う。子ごとの更新方式の設定は使わず、checkoutだけを行う。
- Directは、作業ツリーの `.gitmodules` がHEADと同じこと（Windowsの改行の自動変換によるCRLFとLFの差だけは同じとみなす）と、IndexのgitlinkがHEADと同じことを確かめてから `submodule update --init --no-fetch --checkout` を行う。`submodule update` はIndexの版と作業ツリーの宣言を使うため、違えば書き込まない。
- Directで子の `.git` がファイルで、観測で所有を確かめた管理領域（`.git/modules/<宣言名>`）を指し、HEADがない場合は、その管理領域で子の中をgitlinkの版へ `checkout --detach` する。切り替えられず、その管理領域で未コミットの変更・未追跡のファイルがあると確かめた場合だけ `changed` とし、確かめられなければ `unconfirmed` とする。
- `changed` は子の変更を確かめた場合だけ返す。子の変更の有無を確かめられない場合と、Directで子の `.git` がディレクトリ形式（人が置いた従来形式）の子は、版違い・HEADなしとも確認できないとして止める（`unconfirmed`）。DirectとIsolationで同じ規則とする。従来形式の子は手動の展開の対象外であり、HEADがなければ一覧では `unexpanded` のまま、Taskは `workspace_submodule_unexpanded` で始まらない。人が子を直す。
- 手動の展開は変更あり・なし・確かめられないの三つを分ける。
- Isolationは、Directの `.git/modules` から固定子コミットを取得して展開する。
- 取得元の設定に `include`・`extensions`・`uploadpack`・promisor、または `filter.<名前>.smudge`／`process` があれば、外部コマンドを起動し得るため取得元として使わない。
- 親でステージ・コミットはしない。gitlinkを変えず、指定していない子を動かさない。
- 展開後に観測し直し、その子がgitlinkどおりになったことを確認できた場合だけ成功とする。終了値だけで成功としない。
- 呼出し側は同じ作業領域のGit書込みと排他する。途中で止まっても同じ呼出しで続きから行う。

Isolationの展開（作成時のローカル展開を含む）は、書込みの前に展開先が無いか、空か、所有する管理領域を指す `.git` を持つかを確かめる。所有する管理用リポジトリの記録は「この管理領域が所有する子の集合」であり、解除するまで残す。更新は既存の記録と今回の宣言の和集合とし、子の `.git` を書く前に記録する。管理用のIndexは和集合の宣言とgitlinkから作り直し、既に同じ版がある管理領域では取得しない。`.git` を書く前に止まった子の管理領域は消さずに使う。既にある子の管理領域の `core.worktree` が未設定でも展開先でもなければ、所有物と確かめられないとして止める。ただし、宣言で子のパスが変わった場合に限り、記録の旧パスに所有する子の `.git` が残っておらず、管理領域の `core.worktree` が未設定か存在しないパスを指すときは、記録のパスを新しいパスへ移して展開する。作成時に手元のコピーに固定子コミットがない子は、その子だけ未展開のまま残す。

Isolationの破棄は、途中で止まった展開からも続行する。親の宣言と記録の完全一致は求めず、記録にある子ごとに、子の `.git` ファイルと管理領域が互いを指すことを確かめて解除する。子の版は問わず、所有する管理領域を指す子だけを退避して片付けるため、版違いの子も、gitlinkを変えてコミットした後の子も破棄できる。記録にあって展開しなかった子・展開先もない子、外した子で管理領域だけが残った子も受ける。記録の子のパスにある `.git` のない非空ディレクトリは、利用者の内容（外した後に置いたもの等）として触らずに残す。解除の直前に管理用のIndexと宣言を記録済みの版へ戻すため、再展開の途中でIndexが空・一部だけになっていても破棄できる。所有する管理用リポジトリに版を記録する前に止まった場合は、子の `.git` がまだ無いことを確かめて片付ける。子の `.git` を書いた後、checkoutの前に止まった子は、`.git` が所有する管理領域を指し、作業ツリーに `.git` しか無いことを確かめてから `.git` だけを外す。

マージ（`mergeWorkspaceCommit`、プルの取り込みも同じ処理）は `submodule.recurse=false` で行い、子の作業ツリーを動かさない。マージ後、マージ前後の固定コミットでgitlinkが変わった子のうち、マージ前にgitlinkどおりだった取り込み先の子だけを、手元のコピーから同じ排他の中で新しい版へ追従させる。取り込み先はDirectでもIsolationでもよい。Isolationでは子の取得元をDirectの `.git/modules/<宣言名>` とし、専用の管理領域の記録を和集合で更新する。追従自体は通信しない（`protocol.allow=never`・`--no-fetch`）。プルだけは、手元に新しい版がない追従対象の子を、呼出し側の資格でDirectの手元のコピーへ取得してから追従させる（取得できなかった子は未更新として返す）。マージ前の子を観測できなかった場合はどの子も動かさない。新しい版が手元に無い子、取得元に外部コマンドを起動し得る設定がある子、子の `.git` がディレクトリ形式の子（その設定を検査していない）は追従しない。作業ツリーの `.gitmodules` がマージ後のHEADと違う場合と、追従の書込み直前に認可を確認できない場合は、どの子も追従しない。追従の成否は終了値ではなく、追従後の子の版がgitlinkと一致したことの観測で決める。一致を確認できなかった子は `merged` の `staleSubmodules` に相対Pathで返し、マージ自体は戻さない。追従より先に、マージで宣言から外れた子を下記の整理で処置する。マージ前に無かった子と、マージ前に未展開だった子は利用者の手動の展開に委ねて返さない。マージ前後の固定コミットの宣言を読めない場合は、マージ前に観測した全子を返す。

<a id="workspace-submodule-retire"></a>

宣言から外れた子の整理：取り込み・プル（競合なく完了した場合）と通常コミット（`commitChanges`）は、成功の後に、操作前のHEADで宣言され操作後のHEADで宣言されない子について、その作業領域の作業ツリーに残った子のディレクトリと手元のコピーを消す。整理はプル後の子の取得・追従より先に行う。操作前から残っていたもの、利用者がCRDDの外で作ったもの、他の作業領域の手元のコピーには触らない。

| 対象 | 消す条件 |
|---|---|
| 作業ツリーに残った子のディレクトリ | 操作後のHEADとIndexがそのパスとその配下を追跡しておらず、ディレクトリで、`.git` がファイルで消す手元のコピーを指し、子に未コミットの変更がないこと |
| 手元のコピー（Directは `.git/modules/<宣言名>`、Isolationは専用の管理領域と所有記録） | 操作後のHEADと作業ツリーの宣言にその名前がなく、上の削除が成立したか参照元がなく、配下に別の子の管理領域（入れ子の宣言名 `a/b` 等）がないこと |

結果は取り込み・プル・コミットの成功のまま、該当する子があれば `retiredSubmodules: [{name, path, result}]` を加える（なければ省略）。`result` は次のいずれかとする。

| `result` | 意味 |
|---|---|
| `removed` | 残りと手元のコピーを消した（元からなかったものを含む） |
| `kept_uncommitted` | 子に未コミットの変更があるため残した |
| `kept_in_use` | パスが追跡中、別の所有物、または別の子の管理領域を含むため残した |
| `kept_unobservable` | 観測できない、または消す直前に作業領域が現在でなくなったため残した |
| `kept_unauthorized` | 消す直前に呼出し側の認可が切れたため残した（取り消せない削除の直前に確かめる） |
| `removal_unconfirmed` | 消し始めた後に結果を確かめられない |

競合で止まった取り込み・プルでは整理しない。競合の解決後にCRDDのコミット操作でコミットしたとき、同じ条件で整理する。CRDDの外（利用者の手元のGit）でコミットした場合は整理されない。呼出し側は、Directの手元のコピーを消し得る操作（Directが取り込み先のマージ・プル、Directのコミット）で、Directの実行枠に続けて登録の排他も取る。

<a id="workspace-submodule-changes"></a>

#### 子の追加・外す・版の切替え・取得

子の操作はDirectとIsolationで同じ手順とし、違いは子の管理領域の置き場所（Directは `.git/modules/<宣言名>`、Isolationは専用の管理領域）だけとする。どの操作もステージ・コミットせず、親のIndexとHEADを変えない。`git submodule add`・`git rm` は使わない（Isolationで使うと `<worktree gitdir>/modules` ができ、破棄が止まるため）。子のリモート取得は常にDirectの手元のコピーへ書き、Isolationはそこから取り込む。手元のコピーは作業領域ごとに独立して扱い、外す・整理では他の作業領域の参照を確認しない。Directで子を外すとDirectの手元のコピーも消えるため、同じ子を宣言したままのIsolationは、既に取り込んだ自分の管理領域では動き続けるが、新たな展開・取得ではリモートから取得し直す（通信と資格が要る）。呼出し側は作業領域とDirectの手元のコピーの書込みを排他する。

| 操作 | 公開名 | 契約 |
|---|---|---|
| 追加 | `addWorkspaceSubmodule` | 相対パス・URL・版（完全なコミットIDかリモートのブランチ名）・宣言名（省略時はパス）を受ける。作業ツリー・HEADの宣言とIndexの子に対し、名前・パスの同一（大文字小文字を区別しない）と包含（`a` と `a/b`）は `workspace_submodule_conflict` とし、衝突した既存の子を `details: {name, path}` で返す。所有記録・手元のコピーの名前とは包含だけを衝突とし（`path` は記録にない手元のコピーだけならnull）、同名の手元のコピーは中断した追加の続きとして使う。空でない配置先も `workspace_submodule_conflict`。版をDirectの手元のコピーへ取得し、子を展開してから、作業ツリーの `.gitmodules` へ `path`・`url` だけを書く。`.gitmodules` がリンク・hardlink（リンク数が1でない）・作業ツリー外、または書込みの前後で親ディレクトリが入れ替わった場合は読めない宣言として `workspace_submodule_declaration_unsupported`。ただし書込みを始めた後に分かった場合は `workspace_submodule_outcome_unknown`。同じ宣言の再呼出しは続きから行う |
| 版の切替え | `updateWorkspaceSubmodule` | 版が手元になければDirectの手元のコピーへ取得し、子の中で `checkout --detach` する。ブランチ名は確定したコミットIDを結果の `head` に返す。宣言にない・未展開の子は `workspace_submodule_not_found` |
| 外す（現役の子） | `removeWorkspaceSubmodule` | 子に未コミットの変更がないことを確かめ（下記の三値）、子の作業ツリー（子の中の無視されたファイルも消える）→手元のコピー→宣言（`.gitmodules` の節、Directでは `.git/config` の子の登録）→Isolationの所有記録の順に消す。手元のコピーの配下に別の子の管理領域（入れ子の宣言名）があれば消さず `workspace_submodule_outcome_unknown`。宣言の書換えを最後に置くため、途中で止まっても同じ呼出しで続きから行え、子や手元のコピーが既にない場合も成功として続ける。親のIndexは変えない（gitlinkの削除は利用者のステージで確定する）。Directでも `submodule deinit` は使わない（Indexにgitlinkがない子を拒否するため） |
| 取得 | `fetchWorkspaceSubmodule` | 子のgitlink（Indexにあればその版、なければHEADの版）をDirectの手元のコピーへ取得する。展開はしない。既に手元にある版は通信しない |

追加・版の切替え・外すは、子に未コミットの変更・未追跡のファイルがあると確かめた場合は `workspace_submodule_changed`、確かめられない場合と従来形式（`.git` がディレクトリ）の子は `workspace_submodule_unconfirmed` で止める（手動の展開と同じ三値）。入力の形式不正は `workspace_submodule_invalid_input`、書込み直前の認可を確認できない場合は `workspace_submodule_not_authorized` とする。書込みを始めた後に結果を確かめられない場合は `workspace_submodule_outcome_unknown`。成否は終了値ではなく、操作後の子のHEAD・宣言・実体の観測で決める。

手元のコピーを片付ける専用の操作と候補一覧は設けない（2026-12-11の判断H1で撤去）。宣言から外れた子の手元のコピーは、外す操作と[宣言から外れた子の整理](#workspace-submodule-retire)で消える。そのため、子の手元のコピーにだけある送っていないコミットは、確認なしに失われ得る（残存リスク。子は保証の対象外とする判断H2）。

ステージ（`stagePaths`）では、作業ツリーの `.gitmodules` で宣言済みかつ所有する管理領域を指す `.git` ファイルを持つ子と、Indexでmodeが160000のパスについて、子の中身を読まず機密検査を省く。宣言済みの子は観測した子のHEADを `update-index --add --cacheinfo 160000,<HEAD>,<path>` で登録し、宣言から外れて作業ツリーにない子はIndexから外す。登録後に `ls-files -s` でmodeと版を確かめる。宣言のない埋め込みリポジトリ、所有を確かめられない子は `prepare_rejected` でIndexを変えない。中身のない（未展開の）宣言済みの子は既存のgitlinkを変えない。作業ツリーの `.gitmodules` を読めない場合は、選択が子（Indexのgitlink）か `.gitmodules` 自体を含むときだけ止め、子を含まない選択のステージは止めない。`.gitmodules` 自体を含む他のファイルの検査は維持する。

<a id="workspace-retrieval"></a>

#### 上流・子の取得とプル

| 操作 | 公開名 | 契約 |
|---|---|---|
| 上流の取得 | `fetchWorkspaceUpstream` | 作業領域のブランチと同名の上流ブランチ（pushと同じ条件）だけを、明示refspec `+refs/heads/<b>:refs/remotes/<remote>/<b>` で取得し、読み戻した先端を `fetched{branch, revision}` で返す。上流がなければ `retrieval_upstream_not_configured`。`--no-tags`・`--no-recurse-submodules`・`--no-write-fetch-head`・`--no-auto-maintenance`、`transfer.fsckObjects`・`fetch.fsckObjects`・`gc.auto=0` を固定し、作業ツリー・HEADは変えない。`git pull` は使わない |
| プル | `pullWorkspaceUpstream` | 利用者が見ていたHEAD（`revisionIdentity`）を照合し（違えば `commit_merge_target_changed`）、同じ排他の中で上流を取得してから、取り込むコミットを一度だけ確定し、作業領域どうしの取り込みと同じマージ処理（判定・子の追従・名義）で取り込む。結果は取り込みと同じ形（`WorkspacePullResult`） |
| 子の取得元 | `fetchWorkspaceSubmodule` 等の内部 | Directの `.git/modules/<宣言名>` がなければ作成し（空のtemplate・SHA-1・分離した設定）、必要なコミットだけを取得して `refs/crdd/fetched/<oid>` を残す（取得した版をGitの不要オブジェクトの回収から守るため。手元のコピーと一緒に消える）。取得する版が既に手元にあれば通信路を開かない。ブランチ名は `ls-remote` でコミットIDを確定してから取得する。作成時の起動で書かれる `core.worktree` は残さない。取得後に `rev-parse <oid>^{commit}` で観測する。子の手元のコピーの設定は許可した項目（`core.*` の基本項目と `core.worktree`、`remote.origin.url`・`remote.origin.fetch`、`branch.*.remote`・`merge`）だけとし、取得の前後に照合する |

取得の資格（`GitRetrievalCredential`）は呼出し側が要求ごとに渡す。

| 資格 | 取得先と通信方式 |
|---|---|
| 共有（`kind:"shared"`） | 登録済みoriginのHTTPS URLと一致する上流、および連携済みホストの厳密なHTTPS URL（ポート・利用者情報・クエリ・断片なし、所有者と名前の2段）の子だけ。本人のトークンを取得の直前にURLごとに読み、そのURL限定で起動の環境変数だけに渡し、使用後も同じ資格であることを照合する。`GIT_ALLOW_PROTOCOL=https`。トークンで失敗しても匿名の取得へ切り替えない |
| 単体（`kind:"local"`） | リポジトリのGit設定（SSH鍵・資格ヘルパー等）を使う。`GIT_ALLOW_PROTOCOL=https:ssh`・`GIT_PROTOCOL_FROM_USER=0` |

子のURLは作業ツリーの `.gitmodules` の宣言を使い（コミット済みに限らない）、追加時だけでなく取得のたびに検査する。file・ローカルパス・`ext::`・http・利用者情報付きのURLは拒否し、共有ではsshも拒否する（`retrieval_url_unsupported`）。相対URLは `./`・`../` で始まるものだけを、親のoriginを基準にCRDDが絶対URLへ解決してからGitに渡す。`../` の数は基準のパスの深さ以内とし、共有では `../<repo>`・`../../<owner>/<repo>` だけを受ける。バックスラッシュ、`%2e`・`%2f`・`%5c`、制御文字・空白、先頭の `-`、sshの利用者名の先頭の `-` は拒否する。

外部と通信する取得と送信（既存の単体pushを含む）は、入力を求めずに失敗させる。`GIT_TERMINAL_PROMPT=0`、中身のないプログラム（`NUL`）を指す `GIT_ASKPASS`、`SSH_ASKPASS_REQUIRE=never`、`GCM_INTERACTIVE=never`、`credential.interactive=false`、標準入力を空にする。単体のsshは、その時点で有効な `core.sshCommand` を壊さない形で入力待ちを抑止する。未設定なら `ssh -o BatchMode=yes`、`ssh`・`plink` の指定にはそれぞれ `-o BatchMode=yes`・`-batch` をプログラム名の直後（利用者の指定より先で、優先される位置）に挿入し、それ以外の指定とシェルの区切り・注釈を含む指定はそのまま使う。Windowsでは利用者の想定と別の `ssh` が選ばれ得る（残存リスク）。ホストの自動承認（`accept-new`）はしない。失敗は `LC_ALL=C` のsshの既知の文言だけで、ホスト未確認（`remote_host_unverified`）と認証失敗（`remote_authentication_failed`）に分け、その他は `retrieval_rejected`（単体pushでは既存の `publication_rejected`）とする。起動の失敗・期限切れ・取得後の資格や配置の変化は `retrieval_outcome_unknown` とする。Gitの期限は1回の取得ごとに120秒、他の操作は30秒のままとする。

試行を受け付けるServerと実行を引き渡すCoordinatorは、`assessWorkspacePlacement` で同じ配置条件を確認する。CoordinatorはVersion Controlを直接呼ばず、Serverが組み立てたリポジトリ環境の `assessWorkspace` を通して同じ判定を同じ時点で使う。Directは正本の作業ツリー、HEAD、マージ中でないことを確認する。Isolationは専用Worktreeの登録・実体・ブランチとHEADの一致、Gitのロック・削除候補になっていないことを確認する。短期保存ロック内で使う再照合はディレクトリの実体だけを読み、Gitの照合はロックの外で行う。

正常例はdirty共有Treeから固定Baseのclean Worktreeを作り、採用・取込済み又は不採用・破棄の確定後に不要なWorktreeと専用Branchを削除する場合。非発火例はTaskの終了・取消だけで継続Workspaceを削除しない場合。境界例はignored開発fileを含む明示破棄、未mergeの不採用Branch、処置直前のHEAD変更。判定情報不足例は要求後のtimeoutや一覧取得失敗で、同対象の部分成立／不明として停止する。

反証は実Gitの通常Root／linked起動、shared dirty非継承、二作業Tree、Path・登録・Branch衝突、採用成果保全・未取込残差の処置、dirty／未追跡／ignoredを含む明示破棄、未mergeの不採用Branch削除、保留／実行中／lock／HEAD不一致の拒否、外部処理の発火対照と非発火、Worktreeだけ削除後のBranch削除失敗・同対象再入場、他Workspace保全を用いる。発行中断・timeoutはProcess代役と実Gitの部分登録観測を組み合わせる。これはQA-000007・RFD-IT-029の部分接続であり、Merge・上位の再入場・全WorkspaceのPassではない。

成果物種別: Architecture詳細設計
詳細設計領域: version-control
状態: Canonical

### Workspace切替前の共通読取り

Tree／Diffの完成操作は、Package内部の共通Git読取りを利用する。親Git環境とglobal／system設定からの対象差替えを防ぎ、Git管理情報と作業Treeを指定Rootへ固定する。外部Diff・textconv・fsmonitor・pager・lazy fetchとoptional lockによる任意更新を抑止し、literal Pathを扱う。共通のGitプロセス起動は出力に独自の容量上限を設けず、用途ごとの入力形式・期限・利用側の失敗分類は維持する。OSや実行環境のメモリ限界までなくなることは保証しない。公開Adapterや注入Runnerは設けず、Gitの実行詳細は内部で所有する。通常作業全体へCommitを要求せず、操作ごとの成立範囲を結果で示す。

diff前には同じRoot・固定環境で標準Gitの設定名だけを観測し、clean／process filterがある場合は観測を拒否する。変換処理の独自実装・設定の強制上書き・属性や改行変換全体の削除は行わない。Git LFS等のfilter利用Repositoryの差分は現経路では未対応となり、空差分や成功へ補完しない。設定なしは正規のexit1・stdout空・起動errorなしだけで確認する。二要求の合計待機枠は従来の30秒以内に収める。設定観測とdiffの間に非協調のHost操作者が設定を変更する場合の原子性は保証せず、新しいLockや監視を追加しない。

通常Stageも同じ設定名観測を共有するが、Stage本体と同じRepository・global・systemの有効設定範囲を使う。設定がある場合だけ、Gitのliteral Path選択による候補File列挙と`check-attr`で今回の対象への適用を照合する。外部clean／processが適用される場合、観測失敗、Signal終了、総30秒期限の消費時は`add`を発行せず、`blocked / prepare_external_filter_unavailable / effectIssued:false / revisionIdentity:null`を返す。属性応答は全Path・属性名・件数を照合し、予約表示値と同名driverの曖昧さも許可へ補完しない。標準LFS設定があるだけで未適用のFileまで拒否しない。UnstageとStage発行後の不明分類は変更しない。Filter Command値は返さず、属性・認証・Author設定を強制上書きしない。設定・属性観測とEffect間の非協調な変更の原子性は保証せず、新しいLockや監視は追加しない。

## 3. 目的別Port

以下は完成操作の責務分類であり、実行時Port／Adapterを別々に構築する契約ではない。利用側はRootから必要な完成操作だけを参照し、固定Git実装は内部共通処理へ直接接続する。本書の移行表に残るPort／Git Adapterという呼称は、操作境界／内部Git実装を指す。交換用の抽象層やFactoryの存続を要求しない。

| Port | 入力 | 結果 | 固定Revision必須 | 代表利用側 |
|---|---|---|---|---|
| Repository Location | 起点Directory | 検証済みの最寄り／exact Repository RootとRepository形態 | いいえ | ローカル保存・対象探索 |
| Local Change Set Observation | 検証済みRoot、必要な比較基準 | Revision差、準備済み差分、作業中差分、未登録Pathと観測状態 | いいえ | 差分表示・対象選択 |
| Repository Worktree View | 検証済みRoot、Directory、Cursor、選択File | Directory直下Entry、変更区分、Query拘束Continuation、取得済みPrepared／Working Patch全体 | いいえ | 対象内容の表示・明示発行 |
| Change Publication | 検証済みRoot、選択差分、Commit内容、確認済みRemote・Branch・送信Commit、人間Authority | Stage／Unstage、Commit、通常Pushの各結果と終了後状態 | いいえ | 対象内容の表示・明示発行 |
| Fixed Snapshot Read | 検証済みRoot、明示Revision、対象Path | Revision／Snapshot Identity付きの固定内容または観測不能 | はい | 固定履歴、候補生成 |
| Fixed Revision Identity | 検証済みRoot、固定候補 | Revision／Snapshot／Object FormatのIdentity | はい | Release準備 |
| Repository-local Ignore Registration | 検証済みRoot、固定のignore entry（Root相対パス。Root固定の行として登録） | `registered`／`blocked`、原子的・冪等な登録結果、適用前後の内容Identity、Effect発行・確認・cleanup状態 | いいえ | Runtime用Repository-local除外の登録 |

通常の読取り・編集・表示は、Local Change Set Observationが変更ありを返しても成立する。Git Adapterが取得したCommit SHAはRevision Identityの実装値として出所へ付加できるが、業務ObjectのIdentity、通常保存の前提または正しさの代替にしない。

変更観測の結果は、四区分のパス、全区分を合わせたパス、観測済みであることを示す項目を返す。形式名や改訂番号は付けない。いずれかの区分を確認できない場合は、部分結果や空の変更一覧を返さない。

Version ControlはGit技術PackageとしてCommit・Index・Refを明示する。業務側はその技術値を業務Identityや採否の代替にしない。既存の保存値・観測値で使う意味の対応は次のとおり。

| Canonicalな意味 | Git Adapter内の観測例 |
|---|---|
| Revision Identity | commit object ID |
| Snapshot Identity | tree object ID |
| Revision差 | 比較基準Revisionから現在Revisionまでの差 |
| 準備済み差分 | indexと現在Revisionの差 |
| 作業中差分 | working treeとindexの差 |
| 未登録Path | untracked path |
| Repository-local Ignore | common Git directoryの`info/exclude` |

Release IdentityおよびRelease GateはVersion Controlの出力ではない。Release準備がFixed Revision Identityを入力に合成する。

固定内容の読取りは、検証済みRepositoryと`{commit, path}`からFile全体を取得する。旧64KiB既定・明示64MiBまでの`maximumBytes`は廃止する。Root・Revision・Path・mode・Object Hashと安定読取りの確認は維持し、不正入力・観測不能は内容なしの停止結果とする。Runtime由来の限界と検証範囲は「Git Objectの独自容量・展開深度制限撤去」に従い、変更結果は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)へ記録する。

### 3.1 現行公開Symbol

Gitの技術操作は公開入口からVCへ委譲する。呼出し側が業務上の保存値を管理し、Commit・Mergeを必要な順で使う。Ref単独の作成・削除は公開しない。通信形式や画面への表示はVCが所有しない。

| Owner・用途 | 公開Symbol |
|---|---|
| Repository対象 | `Repository`、`RepositoryResult`、`getRepository`、`getRepositoryFromWorkingDirectory`、`resolveVerifiedRepositoryRoot`、`resolveVerifiedRepositoryRootFromWorkingDirectory`、`readRepositoryLocation` |
| 改訂・技術Identity | `readRepositorySnapshot`、`readRepositoryRevision`、`FixedRevisionIdentity`、`RepositoryRevisionObservation` |
| Git利用者設定 | `readGitUser`、`GitUserResult`、`isCommitIdentity`（コミット名義の値検査）。設定の読取りであり、本人認証やPrincipalの決定は行わない |
| Worktree | `getWorktree`、`createWorktree`、`removeWorktree`、`workspaceWorktreeTarget`、`assessWorkspacePlacement`、`listWorkspaceSubmodules`、`expandWorkspaceSubmoduleAt`、`WorkspacePlacement`、`WorkspacePlacementRefusal`、`WorkspaceSubmoduleBlock`、`WorkspaceSubmoduleState`、`UncommittedSubmodule`、`WorktreeTarget`、`WorktreeResult`、`WorktreeCreateRequest`、`WorktreeRemoveRequest` |
| 子の追加・外す・切替え・取得、宣言から外れた子の整理結果 | `addWorkspaceSubmodule`、`updateWorkspaceSubmodule`、`removeWorkspaceSubmodule`、`fetchWorkspaceSubmodule`、`SubmoduleChangeBlockReason`、`SubmoduleChangeResult`、`SubmoduleConflictDetails`、`RetiredSubmodule`、`RetiredSubmoduleResult` |
| 現在内容・Index | `readTree`、`readFile`、`readWorktreeFileContents`、`readWorkspaceStagingDiff`、`readWorkingChanges`、`readWorktreeCreationSource`、`stagePaths`、`unstagePaths`、`WorkingChanges`、`TreePage`、`WorkspaceStagingDiff`、`PathsRequest`、`FileReadRequest`、`WorkingFile` |
| 固定Commit・差分 | `readCommitFile`、`readCommitDiff`、`readCommitMergeBase`、`CommitFileReadRequest`、`CommitFileReadResult`、`CommitFile`、`CommitDiffRequest`、`CommitDiff` |
| Commit・Merge | `commitChanges`、`readPrimaryMergeTarget`、`mergeWorkspaceCommit`、`ChangesResult`、`CommitSelection`、`ChangesCommitRequest`、`WorkspaceMergeRequest`、`WorkspaceMergeResult` |
| Remote | `readRemoteTarget`、`readOriginHttpsRemote`、`pushRepositoryRevision`、`pushAuthorizedWorkspaceRevision`、`RemoteTarget`、`RepositoryPushRequest` |
| 取得・プル | `fetchWorkspaceUpstream`、`pullWorkspaceUpstream`、`GitRetrievalCredential`、`RetrievalBlockReason`、`RetrievalFailure`、`SubmoduleRetrievalResult`、`WorkspaceFetchResult`、`WorkspacePullResult` |
| 宣言と除外 | `readRepositorySubmodules`、`readRepositoryEntries`、`registerRepositoryLocalIgnore`、`accessWorkspaceIgnore`、`WorkspaceIgnoreRequest`、`WorkspaceIgnoreResult` |

公開操作の入力構築・結果保持に必要な既存Request／Result型は、そのOwner定義をRootから公開する。型の複製や関数型からの迂回導出は行わない。内部Git ContextとTreeの構成要素単独の型は公開しない。

RootのDirectory再確認2関数は、実行モデル等がGit以外のRepository-local保存を行う直前の原本確認に必要な実利用があるため維持する。静的なLocation説明辞書は撤去し、診断では取得結果と発行済みTokenの契約値だけを表示する。借用Treeの所属は既存の保存用実体Identityで確認し、HEAD不要の条件を維持する。Layout検査のRoot公開は撤去し、技術解析と既存反証は内部に保持する。未使用の契約定数のRoot再公開とLayoutの静的Adapter説明関数は撤去する。Host Pathを返す内部利用の値は利用者向け結果へ載せない。

Directが取り込み先または取り込み元のとき、`readPrimaryMergeTarget` で主作業ツリーの直接ブランチとコミットを観測する。新規の選択固定は現行のWorkspace操作では提供しない。

通常のファイルBackendの直接Refは、検証済みのHEAD・管理領域と結合して有界に読み取る。loose Refが存在しない場合はGitに解決を委ね、読取り不能・間接Refを不存在として扱わない。通常マージでは処置直前と結果確定でブランチ・HEADを照合し、Fast-forwardでなければGitの親を照合する。読取り間の非協調な差替えと元への復帰まで原子的に防ぐものではない。外部filterとmerge driverは許可しない。

作業領域では `workspaceWorktreeTarget` がIsolationのIDからWorktreeの相対パスとブランチを決める。`mergeWorkspaceCommit` は、取り込み元の先端が指定コミットに一致すること、取り込み先の配置・HEAD・ブランチ、発行直前の認可を確認して、通常のGitマージを一度だけ発行する（[取り込み先と取り込み元の規則](#通常コミットと二親マージ)）。競合は `MERGE_HEAD` と未解決のIndexで判定し、そのままGitに残す。件名・マージメッセージの目印を使わず、途中マージを自動で再開・中止しない。取込先が変わらず、指定したコミットが既にその祖先なら `already_integrated` とする。分岐した固定コミットの差分では `readCommitMergeBase` が唯一の共通祖先を返し、祖先を一意に観測できない場合は比較を成立させない。

`assessWorkspacePlacement` は、Directでは正本とマージ状態、Isolationでは専用作業ツリーとブランチ・HEADを照合し、使える場合は実行先の配置（`ready`）、使えない場合は理由（`blocked`）を返す。展開済みの子の一覧（相対パス、`.git` の種別、gitlinkとの一致）も返す。子の展開は行わず、展開の要否や展開操作も返さない。観測後も同じ実行先と子の状態を使えるか再確認できるが、実行・保存・権限の判断は呼出し側が担う。

`mergeWorkspaceCommit`・`pullWorkspaceUpstream` がマージを確定し、gitlinkが変わった場合は、マージ前にgitlinkどおりだった取り込み先の子だけを、手元のコピーから新しい版へ追従させる。マージ前に別の版だった子、手元に新しい版がない子、取得元に外部コマンドを起動し得る設定がある子、観測できない子は動かさず、`staleSubmodules` に相対パスを返す。追従の成否はマージ結果を変えない。新しく追加された子と未展開の子は、利用者の手動の展開（`expandWorkspaceSubmoduleAt`）に委ねる。取り込み先はDirectでもIsolationでもよい。追従の前に、マージで宣言から外れた子を[整理](#workspace-submodule-retire)し、該当があれば `retiredSubmodules` で返す。

Workspaceマージと固定コミットの差分では、主作業ツリーの同じローカル設定が、外部ドライバーを含まない単純な構文だと確認できる場合だけ、追加の `git config` 起動を省く。判断できない設定はGitで検査する。差分の前後確認は維持し、設定の再確認に失敗したときは観測失敗とする。

固定コミット間の指定パスとパッチを両方求める場合は、1回のGit差分のNUL区切りraw recordからパスを読み、後続のパッチをそのまま返す。全体差分の従来の独立した容量上限、原本のWorktree登録・HEADを前後で確認する要件は維持する。作業ツリーやIndexの内容を固定コミット差分に混ぜない。

`readWorktreeCreationSource`は受付時の未コミット変更を確認し、`clean`・`process`・`smudge`の設定を同じGit照会で観測する。完全一致した直接Branchの参照種別・OID・Object種別を一つのGit応答で確認する。`commit`と確認できたOIDは同じRepositoryの作成要求に引き渡せる。作成側は同じ観測とOIDならCommit種別を再照会せず、観測を渡さない任意OIDの入口は従来の検査を行う。対象Repository・Commitと、受付の照会前後および作成準備でGit設定Fileの実体・内容が一致する場合だけ、checkout用filterを再照会しない。変更・欠測又は確認済み基準がない場合は、従来どおり作成準備で照会する。除外設定は作成先を確認した準備段階で、同名Refの確認より前に照合する。サブモジュールの存在では作成を拒否せず、`worktree add`の再帰を無効にする。作成前は同じWorktree一覧を所有元・現在Treeの解決と登録衝突確認に共用し、対象Pathの実在と同名Refの不存在は別に確認する。同名Refは`git show-ref --exists`の明示不存在のときだけ作成に進む。間接Refも存在として停止し、このコマンドが未対応または観測できないGitでは作成しない。`worktree add -b`は既存Branchを上書きしない。作成後は新しい一覧と実体を照合し、BranchとHEADは同じ登録行から読む。別のRef読取りや作業Treeの全変更走査は行わない。

### 3.2 用途を限定した公開入口

<a id="write-api-arguments"></a>

書込み系の公開操作は、第1引数を検証済みの`Repository`にそろえる（文字列のRootは受けない）。子の追加・版の切替え・外す・取得（`addWorkspaceSubmodule`・`updateWorkspaceSubmodule`・`removeWorkspaceSubmodule`・`fetchWorkspaceSubmodule`）と手動の展開（`expandWorkspaceSubmoduleAt`）も同じとし、Rootを確かめられない場合は書き込まずに`workspace_unavailable`（展開は`unavailable`）を返す。書込み系の公開操作はすべて、呼出し側の現在の認可を受け取る引数を持つ。

- `mergeWorkspaceCommit`、`fetchWorkspaceUpstream`、`pullWorkspaceUpstream`、子の4操作、`expandWorkspaceSubmoduleAt`、`accessWorkspaceIgnore`：必須の`authorize`（関数）。確かめる時点は各Effectの発行直前。
- `commitChanges`、`unstagePaths`、`pushRepositoryRevision`、`pushAuthorizedWorkspaceRevision`、`registerRepositoryLocalIgnore`：必須の`authorize`（関数）。確かめる時点はコミット・Index変更・送信・除外Fileの書込みの発行直前。`commitChanges`はコミット後の子の削除直前にも確かめる。
- `stagePaths`：必須の`inspect`（`authorize`と機密検査）。確かめる時点はIndexの変更の直前。
- `createWorktree`、`removeWorktree`：要求の必須の`isCurrent`（作成・削除の要求は現在性の確認を必ず受け取る）。確かめる時点はWorktree・Branchの作成・削除の直前。

発行前に認可が切れた場合はEffectなしで止める（`repository_action_not_authorized`等）。コミット・マージ・プルの成功後に宣言から外れた子を消す直前で認可が切れた場合は、その子を消さず`kept_unauthorized`で返し、操作自体の結果は変えない。

VCの成功・失敗理由は技術操作に対応させ、確認済みの拒否、処置後の観測不能、回収未確認を分ける。処置を自動再送しない。

固定内容は単件読取りとスナップショット観測に限る。

resolveVerifiedRepositoryRootは、実行モデル等のRepository-local保存や所在照合のために維持する。Root取得はGit操作を利用側へ移す入口ではない。内容・Index・Commit・Reference・Merge・Remote操作はVCの完成操作で完結する。本番srcのRoot利用を点検した範囲では、RootからGit操作を自作する確定事例はない。検証Scriptの実GitによるRoot対照と自己生成fixtureの準備・観測は、本番のGit操作再実装とは区別する。

`readFile(repository,{path,baseCommit?,worktree?})`は現在の作業Fileを読む。比較基準の省略または明示undefinedでは同じ呼出しの開始時HEADを使い、結果のbaseCommitへ返す。明示Baseは従来どおり比較に使う。Repositoryの実Object形式に一致する完全長OIDのみ受け付け、HEADなし、不正Path、link、観測中のHEAD／内容変更は拒否する。ファイル固有の失敗名はrepository_file系とする。呼出し側が比較元を固定したい場合はBaseを明示する。

親Directoryごと削除されたFileも、比較Commitに通常Blobがある場合は削除として読む。Link・非Directory・別Repositoryは不存在として扱わない。読取り後の祖先変更・観測不能は`repository_file_content_changed`で拒否し、実体確認の例外をCommit操作の理由名として漏らさない。

`readFile`は単件の内容・固定Baseとの差分だけを返す。準備では最初の登録一覧を所有元と対象の解決に共用し、外部フィルターを拒否する。差分を読む前と後に別々のWorktree一覧を取得し、対象の登録・利用可能状態・HEADと直接BranchのOID・Commit種別を照合する。Branchを指さないHEADは、そのOIDがCommitであることを直接確認する。作業ツリー全体の変更状態は取得しない。Path・リンク・内容の前後照合と一要求の期限は維持する。

前後それぞれの直接Branch観測では、直前に検証した親のGit管理領域をその一つのGit要求に使う。その応答後に子の現在の正規配置を観測し、受付時と同じRoot・Git管理領域・共通管理領域・配置種別であることと、親と子の共通管理領域の同一実体を照合する。前後で配置を使い回さず、必要な補助Ref照会・ファイル差分のGit起動はそれぞれ現在の配置を使う。

登録Worktreeを指定する場合は同じ`readFile`へ親のCapability、子の相対Path・Branch・期待HEADを渡す。親の配下にある登録済みLinked Worktreeだけを対象とし、子と固有管理領域の双方向の登録、所属・配置と期待HEADを照合する。読取り中に登録・実体が変われば結果を返さない。対象指定なしの場合は従来どおりCapability自身を読む。

`readCommitDiff(repository,{baseCommit,commitId,path?})`は固定Commit同士だけを比較する。Path省略時は全体、指定時はそのFileに限定し、同じ二つのCommitからGitのNUL区切り出力で取得した`changedPaths`とPatchを返す。全体比較の結果`path`はnullであり、現在のWorktreeや通常Indexを変更集合へ混ぜない。

内容・Index操作の対象は渡された検証済みRepositoryである。Main固定ではなく、LinkedのRootを取得すれば同じ操作を利用できる。実Git対照試験では異なるHEAD・Index・作業内容を設定し、読取りとStage／Unstage／Commitの対象一致、反対側のHEAD・Index・作業File不変を両方向で確認する。共有Object Databaseや対象Branchの更新はこの不変条件に含めない。

`stagePaths`・`unstagePaths`・`commitChanges`は、起点Repositoryと`workspaceId`から専用Worktreeを指定できる。専用パス・Branch・Git管理領域の所属を共通の処理で確認し、そのWorktree固有のIndexを操作する。コミットではステージ済みの内容だけを取り込み、同じGit管理先から確定したコミットIDを読む。これらの操作は期待HEADを要求せず、外部の作業領域操作との排他は呼出し側が所有する。

今回SHA-256の操作対応は追加しない。既存Root入口のSHA-1限定を維持し、SHA-256 RepositoryはCapability発行前の拒否対照として確認する。内部のObject形式観測が可能なことを、公開操作全体のSHA-256対応と解釈しない。

`getRepository()` は既存の読取り専用形式観測でSHA-256を確認できた場合に限り、`capability: null` のまま `repository_object_format_unsupported` と形式を返す。これは操作用Root検証の成立を意味しない。不整合・観測不能は `repository_root_invalid` を維持する。

`readWorkingChanges`は4観測が全て成功した後、既存の文字順・重複排除で`changedPaths`を一度だけ集約する。独立した集約関数は公開せず、表示用の変更集合は既存fieldだけを明示投影する。

Workspace作成受付ではWorkspace作成の警告に必要な変更の有無だけを読み取り、通常Indexを更新しない。Git失敗や警告は変更なしにしない。`readRemoteTarget`の`localBranch`はローカルHEADのブランチ名で、公開先の`branch`とは区別する。

HTTPS送信先の観測は、ローカル設定に直接定義された単一の `origin` だけを対象とする。公開候補の観測は、確認済み改訂・ブランチが現在値と一致し、別の `pushurl` がない場合だけ送信先を返す。どちらも資格の有無・外部サービスの許可・送信の成立を証明せず、書き込みや通信は行わない。

`pushRepositoryRevision` と `pushAuthorizedWorkspaceRevision` は、DirectでもIsolationでも、上流ブランチ名がローカルブランチ名と同じ場合だけ送信する。違う場合は送信しない。`RepositoryPushRequest` の `workspaceId` は必須であり、Directは `direct` を指定する。`humanConfirmed: true` は「人間、または人間が送信を委ねた呼出し元からの送信要求」を意味する。VCは呼出し元が人間かどうかを検証せず、送信先・改訂・ブランチの照合だけを行う。

コミット名義を明示して作成する場合、著者とコミッターの双方にその要求の名義を使い、リポジトリのGit設定は変更しない。`isCommitIdentity` は名義（名前とメール）の検査規則を公開し、Serverが共有・単体の両方でコミット・マージの名義を受け付ける前に使う。コミットの成功後は[宣言から外れた子の整理](#workspace-submodule-retire)を行い、結果に `retiredSubmodules` を加え得る。

`readRepositorySnapshot`は検証済みRepositoryを受け、前後のRepository・改訂一致と中央のCommit／Tree対応を一つの実装で照合し、形式名・改訂番号を含まない `FixedRevisionIdentity` を返す。旧3入口と候補形式への中間変換は撤去する。保存値やHashの既存候補形式が必要な利用側は、その正本形式へ明示投影する。観測不能・差替えは既存のnull契約へ閉じる。業務上の実行能力や実行許可は所有しない。改訂版とTreeが必要な呼出し側はこの公開操作を利用する。

`registerRepositoryLocalIgnore`は受付でCapabilityと現在のGit配置を一度だけ観測し、単一パスまたは複数パスの全件検査後にその結果を除外設定のWriterへ渡す。変更があれば置換直前にも現在の認可を確かめる。Writerの入口、排他取得後、置換前後に必要な照合と、除外設定の読戻しは維持する。

標準公開入口は`src/index.ts`に統合する。以下は別Fileの入口ではなく、Root公開API内の用途別Symbol集合である。利用側は必要なNamed Symbolだけをimportする。Rootの静的依存閉包には他用途のModuleも含まれ得るため、用途別importだけから狭い物理閉包や外部Effect不存在を推定しない。Module読込みと操作実行を区別し、Git内部実装への直接依存は禁止する。

#### Repository Observation

公開入口: 40_Develop/version-control/src/index.ts（Repository観測の公開Symbol）

| Capability | 公開Symbol |
|---|---|
| Repository Observation | `readRepositorySubmodules`、`readRepositoryEntries`、`getRepository`、`readRepositoryRevision`、`readCommitFile` |

#### Repository Identity

公開入口: 40_Develop/version-control/src/index.ts（Repository Identityの公開Symbol）

| Capability | 公開Symbol |
|---|---|
| Repository Location | `Repository`、`resolveVerifiedRepositoryRoot`、`resolveVerifiedRepositoryRootFromWorkingDirectory`、`getRepository`、`getRepositoryFromWorkingDirectory`、`readRepositoryLocation` |

## 4. Capabilityと再確認

Repository Capabilityは、構造が同じ値を利用側が作るだけでは成立しない。AdapterがRepository境界、実体Path、link／reparse、worktree形態および必要なVersion Control応答を確認した場合だけ発行する。

| 時点 | 必須確認 |
|---|---|
| Capability発行 | 起点、exact Root、Repository形態、観測方法、失敗理由 |
| 読取り・書込み直前 | RootとRepository境界が同じであること、必要なRevisionの存在 |
| 外部Effect直前 | 対象Snapshot、許可Path、利用側Authority、観測時点 |
| 結果公開前 | 実際に使ったRoot／Revision／変更集合と観測不能範囲 |

Repository-local Ignoreは、`info/exclude`のPathを公開せず、適用前後の内容Hashを返す。rename前の失敗は`effectConfirmation: not_issued`、rename後にreadbackを完了できない失敗は`effectConfirmation: unknown`として区別する。Lock残存のcleanupを確認できない場合も再試行可能とは表示しない。

dirty、untrackedまたはdetachedであることだけを不正としない。必要な保証を満たせない状態と、利用側が明示的に許可していない状態だけを拒否する。

## 5. Consumer移行の必要条件

試験FixtureがRepositoryを作るためのGit呼出しはAdapter利用を要求しない。次表は本番Sourceまたは配布ToolがVersion Control境界へ移行する際の置換契約と完了条件を定義する。現在の実装・移行状態は対象改訂版付きReality Auditで判定する。

| Consumer群 | 置換対象の直接依存 | 移行先Port | 移行順 | 完了条件 |
|---|---|---|---|---|
| Runtime Data | Repository RootをGit CLIから直接取得する処理 | Repository Location | 1 | Root能力をPortから取得し、旧Root Ownerと直接Git依存が0 |
| Repository実体・保存先の保護 | Repository Root／Layout／Operationの直接解釈 | Repository Location、Repository-local Ignore Registration | 1 | Root／Layout解釈をPortへ一本化し、Runtime Data領域作成時のignore登録を新Portへ接続 |
| 現在Treeと固定履歴の読取り | Root、index、HEAD、historical objectの直接観測 | Root公開APIのRepository Observation集合。Repository Identityが必要な責務は同Rootの対応集合を使う | 2 | 開発・採用の両経路が検証済みCRDD基準版のRoot公開APIを利用し、旧中継入口とGit内部実装への直接依存が0 |
| Regression Selection | 変更集合の直接導出 | Local Change Set Observation | 2 | 変更集合の意味をPortへ一本化し、実Git境界の反証を持つ |
| 固定Snapshot | Git内部構造の判定 | 固定スナップショットと固定ファイルの読取り | 3 | Object ReaderをAdapter内部へ隔離する |
| Policy／Provisioning | Policy／Provisioningによる固定Snapshotの直接解釈 | Fixed Snapshot Read | 3 | 保護対象の依存閉包をexact Port／Adapter importで固定 |
| Release準備 | Release準備によるRevision・Snapshotの直接解釈 | Fixed Revision Identity、Fixed Snapshot Read。Release Identityは利用側で合成する | 4 | 固定SnapshotとRelease Identityを反証できる |
| Doctor／公開診断 | Repository Git Layoutの直接説明 | Repository Locationの公開Projection | 4 | Git内部構造ではなく、Portが許可した公開Projectionだけを返す |

間接利用側も、Root／固定Snapshot等を取得する責務を明確にし、Git内部への直接依存を増やさない。

## 6. 利用側の接続順序

利用側はリポジトリの位置と実体を確定し、要求の操作に必要な認可を確認してから、目的別の公開入口を使う。作業ツリーの変更観測、固定コミットの読取り、リリース準備には別の入口を使い、互いの結果を代用しない。Gitの直接操作はこのパッケージに置く。外部のGitホストの認可や通信は利用側の責務に残る。

## 7. 検証

| 観点 | 必須反証 |
|---|---|
| Repository Location | 通常Repository、linked worktree、submodule worktree、fake `.git`、link／reparse、Root途中の不正境界 |
| Local Change Set | 変更なし、Revision差、準備済み差分、作業中差分、未登録Path、rename、削除、観測不能 |
| Fixed Snapshot | loose／packed object、不明Revision、Path逸脱、内容改変、Object形式差 |
| Repository-local Ignore | 通常／冪等、write・fsync・close・rename・readback失敗、二つの実Processによる競合と再入場、通常／linked worktree、適用前後Identity |
| Fixed Revision／Release利用側 | 通常作業は未Commitで成立し、Releaseだけが固定Snapshot不足を拒否する。Release Identityは利用側が合成する |
| Consumer Closure | 本番Sourceの直接Git CLI／内部構造依存、旧API import、未登録Consumerを拒否する |
| 公開契約 | Repository・Worktree・Commit等の技術実体は公開名に使う。GitのProcess生結果・内部Context・不要なAdapter／Factoryは公開しない |

実Gitとの結合試験は、呼出し、結果取得、取消／失敗、後始末までのLifecycleを対象にする。Mockだけから実Git境界の成立を推定しない。

コピーの内容検査は同期の判断関数であり、`true`を拒否、`false`を許可として扱う。通知・ACKへ読み替えない。非Boolean値も拒否し、実Promiseが返った場合はRejectを捕捉するが待機しない。内容拒否など明示的な書込み前経路以外では、段階情報のない下位失敗を発行可能性・Effect不明として保持し、空一覧から未発行を推定しない。同じ出力実体のCleanup確認も、その過去不明を消さない。結果の`outputPathReported: false`は絶対Pathを搬送しないことを示す。旧Snapshotの個別型と`workspacePathReported`を新公開正本として残さず、永続化DTOや既存OperationのRecovery Schemaは変更しない。耐久Recordへ結合していない新しい回復IDは作らない。

Repository-local Ignoreの`blocked`結果はRuntime Data入口まで判別可能な結果として伝播する。rename後の観測不能、cleanup未確認および再試行禁止を`null`へ畳まず、`.crdd`領域は作成せずにexact Recovery参照を返す。

Consumer ClosureはAPI名の利用有無だけで完了しない。Canonicalな停止結果を受け取る全Consumerは、原因、Effect発行・不明状態、cleanup、再試行可否およびRecovery参照を、Ownerの構造化結果または同じfieldを保持する構造化Errorとして最終運用境界まで運ぶ。単純な`null`、汎用Errorまたは別原因へ畳む実装を拒否する。

Version Control Ownerの全試験はTest Catalogへ登録し、Version Control変更時と`--all`時の両方で静的確認・結合試験へ選択する。新しいOwner試験を追加してもCatalogまたは実行Owner集合へ伝播しなければ、回帰契約不成立として拒否する。

WindowsのGitで作るPackと、Windowsのパス・File IDの実体照合を使うケースは、通常試験から分けて `40_Develop/version-control` の `npm run test:windows` で実行する。Windows以外では未実施とする。

VCの境界試験は自身の公開集合・完成契約・Git配置と除外の責務を確認する。リポジトリ横断の依存・利用方法・配布入口の確認は利用側が所有する。試験だけのためのRoot公開や、利用側Sourceの走査をVCに追加しない。

Git ObjectとGit管理Fileの容量に関する正常読取り・不正参照・Hashの対照は既存のRFD-IT-008／012で確認する。

## 8. 依存の境界

利用側はVCの公開入口を使い、用途別のGit実装を複製しない。起動時にどの基準版から実装を読み込むか、どう配布するか、対象をいつ観測するかは各利用側の契約とする。

## 9. 基準版Capabilityの移行

基準版はReleased Baseline `v0.20.1`とする。v0.20.1が引き継ぐv0.19.0／v0.20.0の成立Evidenceを使い、固定本文は変更しない。

| 基準Capability | 基準Evidence | 現Owner／API | 新Owner／Port | 保持する保証 | focused確認 | 実境界確認 | 旧実装削除Gate |
|---|---|---|---|---|---|---|---|
| Repository Root | [旧Repository実装の確認記録](../../../99_Roadmap/Changes/CHG-000015/Evidence/260901_coordinator-completion-review.md)、[Runtime Data完了](../../../99_Roadmap/Changes/CHG-000066/change.md) | Runtime Data Root Capability、旧Root Resolver | Repository Location | exact nearest Root、通常／linked／submodule、fake境界・link拒否、利用時再確認 | Owner契約試験＋既存Root試験 | 実Gitで3形態と拒否境界 | 全Root Consumer移行＋旧import 0 |
| Repository Layout／Local Ignore | [旧Repository実装の確認記録](../../../99_Roadmap/Changes/CHG-000015/Evidence/260901_coordinator-completion-review.md) | 旧Git Layout／Repository Operation | Repository Location、Repository-local Ignore Registration | Git Directory／common directoryの実体、並行更新、原子性、冪等性、linked worktree共有影響、readback | 既存Layout／Operation試験の同一反証 | 通常／linked worktreeの実Git更新 | 全利用側移行＋旧書込み入口 0 |
| Fixed Object／Object Format | [packed object結合14/14](../../../99_Roadmap/Changes/CHG-000015/Evidence/260901_coordinator-completion-review.md) | 旧Git Object Reader | Fixed Snapshot Read、Fixed Revision Identity | loose／packed、OFS／REF delta、checksum、object ID、mode、許可Path、SHA-1／SHA-256判定 | 既存14件と破損反証を新Portへ接続 | 固定Gitでpacked-only Fixture | 旧Object Reader Consumer 0＋同等反証Pass |

旧Candidate生成・統合と署名Runtime・Manifest署名の経路は退役済みであり、本表の対象ではない（経緯は[CHG-000082](../../../99_Roadmap/Changes/CHG-000082/change.md)）。移行表の全行が新境界で成立するまで、旧実装を不要または置換済みと扱わない。一方、成立後は恒久互換層として残さず、利用側を新Portへ統一して削除する。

## 10. 対象外と未決事項

- Git実装を前提とした完成操作を公開する。将来のVCS差替えのためだけのAdapter・Factory・Portは設けず、GitのProcess生結果や内部Contextは公開しない。
- Git操作全般を提供する汎用Libraryや、任意Command実行入口は作らない。
- Git履歴が不要なRuntime DataをVersion Control Componentへ移さない。
- Remote Repository Hosting、認証情報管理、Force Push、RebaseおよびServer側Git管理は対象外とする。Branch／Worktree作成・MergeはWorkspace再編の明示要求に限定して設計対象へ戻すが、一般Git管理機能へ拡張しない。通常Pushは確認済みUpstreamへの限定Effectとして扱う。同名の上流の取得・プルは[上流・子の取得とプル](#workspace-retrieval)の限定Effectとして扱う。
- Object Format差、submoduleおよびlinked worktreeで維持する契約は、それぞれの実Gitの検証で確認する。

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | この観点を成立させる構造と責務が存在するため。 | Qualityへの引渡しで責務差を別の設計項目として固定する。 | 具象差を一つの分岐へ畳まず、各導出キーの正常条件と反証条件を保つ。 | 新しい具象を追加した場合、対応する導出キーと利用側の再確認が必要になる。 | `version-control.root-capability`<br>`version-control.snapshot-port`<br>`version-control.change-publication`<br>`version-control.contract-migration-closure` |
| Common Contract | Required | この観点を成立させる構造と責務が存在するため。 | Repository Root、Snapshot、差分観測と変更公開を、Gitの技術実体に対応する完成操作へ揃える。 | 利用側は通常作業全体へCommitを要求せず、変更公開時だけ選択差分と確認済み送信対象を渡す。 | Gitの生Command結果や内部Contextが利用側へ漏れ、対象照合やdirty状態の扱いが破綻する。 | `version-control.root-capability`<br>`version-control.snapshot-port`<br>`version-control.change-publication`<br>`version-control.contract-migration-closure` |
| Creation／Selection | Required | この観点を成立させる構造と責務が存在するため。 | Authority、入力または配置条件を満たした後にだけ具象・処理経路を選ぶ。 | 選択前の検証と選択後のIdentityを分け、未確認時はEffect 0とする。 | 選択条件の変更はTrust、Authorityまたは利用側契約へ波及する。 | `version-control.root-capability` |
| State-dependent Behavior | Required | この観点を成立させる構造と責務が存在するため。 | 入力・処理中・完了・失敗・観測不能を区別して振る舞いを決める。 | 状態を空値や成功へ畳まず、同じIdentityで終了条件まで追跡する。 | 状態追加・統合はRecoveryと観測契約へ波及する。 | `version-control.root-capability` |
| Composition／Recursion | Required | この観点を成立させる構造と責務が存在するため。 | 複数の局所責務を公開結果へ合成し、部分成立と全体成立を分ける。 | 各局所結果を保持し、必要な全要素が揃うまで上位完成を表示しない。 | 構成要素の追加時は完成条件と全Consumerを再確認する。 | `version-control.root-capability`<br>`version-control.snapshot-port`<br>`version-control.contract-migration-closure` |
| Lifecycle Ownership | Required | この観点を成立させる構造と責務が存在するため。 | Process、Handle、一時物、秘密または公開SnapshotのOwnerと終了条件を固定する。 | 成功・失敗・取消の全経路で資源回収または同一Identityの回復義務を残す。 | Owner変更は取消、Recovery、終了後条件へ波及する。 | `version-control.contract-migration-closure` |
| External Boundary | Required | この観点を成立させる構造と責務が存在するため。 | 外部境界ごとに要求、受理、Effect、結果搬送および終了後状態を分ける。 | 境界の成功を要求発行だけから推定せず、段階に応じた観測を必須にする。 | 境界変更は直接境界からSystem／E2Eまでの検証範囲へ波及する。 | `version-control.contract-migration-closure` |

同じ責務へ二つ目の具象実装を追加する場合は、共通契約へ昇格するかを評価する。昇格しない場合は、同じ責務ではない、または局所分岐の方が単純で影響が小さい理由を記録する。特定のDesign Pattern名は必須にしない。

## 上流UI／SPEC Detailとの関係

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000002、ARCH-000009、ARCH-000014、ARCH-000016のSource Definition | 同Traceability表で上記ARCH-IDへ接続された全Detail ID | Covered | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |

担当Interaction Relation: `PRT-000006.spec-000010`、`PRT-000006.spec-000031`、`PRT-000013.spec-000018`、`PRT-000014.spec-000019`、`PRT-000017.spec-000022`

本領域は上記Relationの配置責務を局所所有する。Detailを新しい要求として解釈せず、対応ARCH-IDが所有する配置・境界・状態・観測の制約として実現する。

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
