# Checkerの設計

<a id="checker-git-lifecycle"></a>

## CheckerのGit利用と検査への接続

Checkerは対象範囲と診断、VCはGitの読取り、文書モデルは文書やリリースの意味判断を所有する。Git観測の成立条件は[VCの共通ライフサイクル](../version-control/01_Architecture.md#vc-usage-lifecycle)を参照する。

```text
検査要求 → RootとLink境界を確認
  ├─ 対象発見    → 宣言・ファイル一覧・IndexのGitlink → 対象と基準版
  ├─ 公式Stable  → Tagと現在HEAD → リリース照合
  ├─ 試験選定    → --base 指定時だけ変更集合 → 試験対象を選ぶ
  └─ Semantic等  → Rootの確認 → 文書モデルの読取り・明示されたFile出力
           ↓
検査結果・診断・観測できなかった項目を返す
```

- 通常ファイル一覧とIndexの結果を別々に扱う。Indexだけの欠測で取得済みファイルを捨てず、Gitlink・宣言・基準版HEADを相互に代用しない。
- 過去記録のリンクは現在Pathで検査する。Git履歴の探索・本文取得は行わない。
- 同じ探索時点のRoot確認は共通化候補。現在ファイルの観測は別要求へ持ち越さない。Semanticの出力はGit Commit・Tag・公開ではない。
- `--base` の試験選定はVCが返す変更集合を使う。基準からHEAD、Index、作業ツリーの差分は別々の観測であり、フィルター設定の再取得を見直す場合も、変更集合の判定と外部フィルターの非起動条件は維持する。

## 現行の責務と公開境界

旧参照の構文と意味は[文書化](../../../03_Documentation.md#編集可能な過去記録の旧参照)を正本とする。文書モデルが履歴配置・Related・外部URLを照合した出現モデルに対し、Checkerは不適用をhistorical-reference-not-allowedとして通常検査へ戻す。適用時もEncoding・Root・Link境界を確認するが、現在の存在／anchorだけを省略し、uncheckedへ表示する。Scope拡張と現在参照Mapには使わず、検査済み件数にも加算しない。新しい除外台帳、Git履歴探索、公開APIは追加しない。

Checkerは検査対象の選択、Repositoryの実観測、文書モデルの完成操作の編成、診断表示と終了値を所有する。文書の構文・内容・工程関係の意味Ruleは文書モデル、Git／Filesystem／認証／保存の技術Ruleはそれぞれの専門Ownerが正本である。以下の残存候補があるため、現時点で全Ruleの一正本化が完了したとは扱わない。

CheckerはPackage Root（`src/index.ts`）を持たない。他Packageの本番利用者がなく、Root公開は試験だけが使っていたため撤去した。操作の実体はrunChecker（`cli/document.ts`）、runSemanticCoverage（`cli/semantic.ts`）、runTestCatalog（`cli/test-catalog.ts`）、共有型は`cli/types.ts`・`report/types.ts`が所有し、試験は各実体を直接importする。Process接続はbin/checker.ts、配布入口はtemplate/tools/crdd-check.ts、内部の三操作選択はcli/command.tsが所有する。通常文書診断、Rule付き診断、Semantic／Realityの診断は既存の異なるshapeを保持する。

| Logical Block | 現行Source | 入力・出力とConsumer | 残すEffect／境界 |
|---|---|---|---|
| 対象選択 | repository/scope.ts、discover.ts | CLI指定、探索結果、参照から検査対象を決定しdocumentへ返す | Root・Link・Gitlink境界、Scope拡張、除外と未検査の明示 |
| Repository観測 | repository/observe.ts、references.ts、各工程File | File／Directory／Gitと文書モデルを取得し、完成Parse・比較へ渡す | 列挙・lstat・読取り・観測不能と不存在の区別 |
| 実行調停 | repository/document.ts、各工程File | 正常・欠測・先行Issueに応じた呼出し順、短絡、集計を所有 | 別readの観測と正常時の診断順を維持。意味Ruleは再実装しない |
| 中立Issueの表示変換 | report/document.ts、convert.ts、quality.ts、semantic.ts、reality.ts | 文書モデルのIssueと必要な表示文脈から既存Findingを生成 | severity・code・message・Path・不足field／未知kindの拒否 |
| 収集と出力 | report/collect.ts、output.ts、types.ts | 追加順の診断と既存レポートをCLIへ接続 | JSON shape、表示、件数。合格やAuthorityを独自生成しない |
| CLI受付 | cli/document.ts、semantic.ts、test-catalog.ts、command.ts、types.ts | argv・cwd・出力先から対象操作を呼び終了値を返す | 引数拒否、Root検証、結果配送。Semantic明示writeだけ既存文書モデル保存へ接続 |
| 回帰計画 | test-catalog/selection.ts、plan.ts | 文書モデルのreadTestCatalog結果と変更Pathから試験・静的Owner・段階を選ぶ | 計画は未実行。高負荷の明示条件と不明変更の保守的選択を維持 |

既存repositoryの工程別Fileは観測順が異なるため維持し、reportは診断語彙の異なる専用変換を維持する。関数別の基準版目録と当時の利用側の分類は[CHG-000082のChecker棚卸し](../../../99_Roadmap/Changes/CHG-000082/domain-model-three-package-plan.md#checker-responsibility-inventory)を参照する。目録は現在の宣言数や全分岐の網羅証明ではない。

文書構造・意味・Reality・Catalogの正本は文書モデル、Manifest等の設定は構成モデルを、それぞれ利用側として別々に使う。両モデルを結ぶFacadeや、モデル間の直接型参照は置かない。

Checkerは成果物・ID・参照・台帳・関係の構造整合を所有する。Sourceの言語、識別子、型、コメント、overload、固定tagや階層数の一律検査は所有しない。言語別の構文・型・書式は各Packageの標準ツール、責務・命名・説明・安全条件は独立AIレビューへ接続する。新しい言語Adapter・Review Engineは追加しない。

Checker自身はCLI受付、配布入口、依存方向、台帳照合と実行プロファイルの接続を試験する。既存のTSツール間の公開Module接続は、宣言済み組合せの結合試験として維持し、全言語・全Packageへ適用するChecker能力とはしない。SuiteとToolのQA ID・段階・Owner・実在Path・verifiesは台帳から確認するが、各Case／HelperのSourceを解析して対応を証明しない。

## 残存Ruleと重複の処置

| 対象 | 現在の判断 | 処置 |
|---|---|---|
| 基本図Issueの表示組立て | 意味判定済みIssueのkind／必要値・code・文言をrepositoryで扱っていた | report/document.tsの専用変換へ移管。六対象の選択・接続結果欠測・読取り・Parse・配送位置はrepositoryに維持 |
| 品質表の二ループ | 各ループでfreshなreadを行うため、別観測でもある | 維持。無条件Cacheやread統合を入れない。取得時点・例外・区分別診断順を変える場合は別の設計判断が必要 |
| 文書Header・Identity・Related・参照の反復受付 | Parseが似ていても対象範囲や読取り位置が異なる | 同一観測とはみなさず維持。Root／Scope・参照解決・旧Header窓を一般Parserへ混ぜない |
| reportのstringDetail類 | 型検査は似ているが、例外理由・必要値・診断shapeが異なる | 診断境界ごとに維持。汎用Mapperや新しいHelper Fileを追加しない |
| UX／Discoveryの三被覆比較 | 期待集合と実観測の関係判断を各モデルOwnerへ移管した | UX二比較はinspectUxConsistency、DiscoveryはinspectDiscoveryCoverage。列挙・read・ID追加・配送位置は維持 |
| Qualityの参照捕捉・集合／単位／件数 | 定義閉包・被覆・宣言件数はQuality、Architecture検証単位との被覆はSemanticへ移管した | 先頭Coverage節の定義ID、先頭Detail節の参照targetも完成Parseが捕捉する。CheckerはPath解決・実在観測・取得順の集合化を維持 |
| Work Lifecycleの本文条件・Release案内 | 共通責任者宣言はUI／Architectureの明示template Parse、適用条件はCommunication／SPEC Sequenceの完成Parseへ移管した | 共通Artifactは宣言構文と局所比較だけを提供し、工程の固定文言は各Ownerが所有する。Evidence案内のexact出現はReleaseが比較する |
| Release／成果物名・配置の意味判定 | 版・Tag・標準Roadmap表題はRelease、安定ID／Evidence名はArtifact、Change固有の配置はChangeへ移管した | Git・Filesystemの観測、Root・Link境界、適用Scope・短絡・読取り断面はCheckerに維持 |
| Architectureの関係集合編成 | 既存文書モデル比較を分析・定義・登録表・詳細Map／本文のモデル入力へ接続した | Checkerの意味集合組立てを撤去。実在領域・実在定義・Readyと取得順は維持 |

棚卸しで挙げたArchitecture、UX／Discovery、Quality、作業Lifecycle、Release、Artifact命名・配置の候補を各Ownerへ接続した。これをRepository全体の未知Rule不存在や全体回帰成功の根拠にはしない。今回承認されたQuality欠測継続とは条件変更の範囲を分け、現行の診断code・文言・適用Scope、対象の安全な観測、終了値と検証義務を維持する。

Change配置の認識可能PathとEvidence対象の選択はCheckerに残す。定義HeaderとIDは元の40行断面で取得し、Evidenceでは二回readの別モデルをChangeへ渡す。認識不能時とEvidence時のcontinueを維持する。次版Candidateの探索は既存someの短絡で行い、安定版Tagの比較へ適用条件を渡す。全Markdownを先に解析するCacheやモデル列に変えず、途中の読取り失敗と診断位置を維持する。

認識不能はChecker自身の対象選択結果であり、文書モデルへ渡してIssueへ変換し直さない。changeTraceRootForの失敗箇所で旧change-trace-placement診断を直接追加してcontinueする。Mode別の認識Path一覧・重要度・文言・Pathは不変。文書モデルのinspectChangePlacementはfilename／evidence／aggregateだけを受け、Repository ModeやCheckerの検査Path一覧を知らない。

Qualityの閉包と定義被覆は別の完成比較として元位置で実行する。既知リンクを先にlstatする不存在診断と、その後の物理列挙との集合比較は別観測のままである。Coverage欠測時は既知リンクの不足だけを確定し、全期待集合が必要な余分・件数差の判断を保留する。検証単位は同じArchitecture本文の観測から、Local Item件数は先勝ちOwner Mapから渡し、行数・Parse成功数へ置換しない。Center／Realityの件数Parseも同じ位置で行い、nullを0へ補完しない。

UX分析の期待集合は同じ観測で得たDiscovery採用REQを明示搬送し、UC台帳IDや解析成功数で代用しない。Discovery台帳モデルは従来の再read位置で保持し、台帳の全要求行（採用と棄却）と実在定義の完成比較へ渡す。UC定義の期待集合は同じUC台帳モデルを使う。部分Parse結果を理由に観測済みIDを除外せず、空集合・余分・同数差し替えの旧条件を各Ownerが保持する。

Architectureの二比較は既存のinspectArchitectureConsistencyを維持し、Checkerは同じ位置で取得したモデル列を渡す。詳細Map欠測はnull、本文File欠測でもactualDetailAreasへ追加する既存観測はそのままとする。二回readとchecklistSource、部分モデル、元の比較・診断位置は変えない。定義・詳細モデルを比較位置まで保持する分、一時メモリの保持範囲は増え得るが、永続Cache・新しいStore・再取得は追加しない。

## 試験台帳モデルと回帰計画の境界

文書モデルは試験台帳の構造、実在試験との照合、登録された所有者・パス・段階・実行プロファイル・利用側関係の妥当性を所有する。Checkerの `src/test-catalog/selection.ts` は変更パスから回帰対象と静的検査の所有者を選定し、高負荷試験の明示条件を検査する。`src/test-catalog/plan.ts` は段階順、人間の入力とWindows専用条件の表示、明示された変更パスの検査を所有する。

Windows専用段階には、対応する実行プロファイルを宣言した結合・システム試験のうち、人間の入力を要しないものを載せる。通常の試験段階への所属は維持し、人間の入力を要する試験や計画のみの高負荷試験は自動実行の段階へ繰り上げない。

CLIは両Ownerを直接利用し、文書モデルの公開入口を経由してCheckerの処理を呼び戻さない。通常回帰へのPT／LT混入拒否、未分類変更の保守的な選択、試験段階と独立した静的Owner選択を維持する。計画結果は `testExecution: "not_started"`／`effectIssued: false` であり、試験起動・許可・合格を示さない。台帳構造の試験は文書モデル、選定・条件・段階計画の試験はCheckerが所有する。

所有者ルートと共有パスは台帳から受け取る。通常の文書検査は公式／採用の区別なく、台帳があれば所有者ルートの `symbol.json` と実在する対象を照合する。台帳の明示不存在は適用外、読取り不能やパス不正は診断とする。公式モードでだけ、開発領域の宣言なしディレクトリを警告する。

`coverage` を宣言した範囲は、通常の探索で取得済みのGitインデックスの追跡パスを再利用して照合する。未追跡のファイルと、作業ツリーで不在を確認したファイルは分母に入れない。観測不能を不在や0件とは扱わず、一般的なファイル探索へ切り替えない。記述・運用の正本は[品質保証](../../../16_Quality_Assurance.md#実装試験を機械照合するための宣言)とする。

Catalogの完成受付は文書モデルのreadTestCatalogを一回呼び、構造診断とその回のobservedFilesを使う。計画のためだけの再走査はしない。JSON読取り／解析の例外、早期の構造不正による走査省略、実体照合で見つけた不整合を区別する。

`src/cli/test-catalog.ts`の`runTestCatalog(CheckerRunRequest)`を既存binの`--test-catalog`から利用する。引数は`--root`、`--changed`反復、`--base`、`--all`、`--levels`と既存の高負荷条件入力である。変更指定なしは台帳検査だけ、変更指定ありは回帰計画を返す。既定Rootは既存Version Controlでcwdから検証し、Git差分も同Packageの公開APIへ委譲する。

<a id="consumer-binding-dependency-check"></a>
台帳検査は、文書モデルの台帳受付に加えて、consumerBindingsとPackageの本番依存の集合一致を照合する。本番依存は、各Ownerの`package.json`の`dependencies`に宣言したCRDD Packageと、`devDependencies`のうち本番Source（`src`・`bin`）が静的にimportするCRDD Package（バンドルされるWorkbench UI等）とする。試験Sourceだけが使う依存は含めない。照合は依存先→利用側の組単位で行い、不一致は`consumer_binding_missing:<依存先>-><利用側>`（依存はあるが台帳にない）、`consumer_binding_without_dependency:<依存先>-><利用側>`（台帳にあるが本番依存がない）、`package.json`を読めない場合は`consumer_binding_dependency_unobservable:<Owner>`として台帳を`invalid`（終了1）にする。回帰選定の取りこぼしを防ぐための検査であり、依存の正しさや試験の合格は示さない。

<a id="test-name-prefix-closure"></a>
行頭の試験登録に付く三接頭辞（`Windows Only:`・`Host Process:`・`Docker explicit:`）と各パッケージの実行入口（`test:run`・`test:host`・`test:windows`・`test:docker-host`・`test:coverage`・`test:all`）の対応は、Checkerでは照合しない。全回帰入口の実行順序、試験接頭辞と実行入口の照合、カバレッジ入口の対象を全パッケージについて確かめていたCheckerの試験は、CRDDのツール群の約束事を確かめる検査としてD-R11で撤去した。これらの保証は各パッケージの試験と、CRDD公式リポジトリの回帰の手順（[AGENTS.md](../../../AGENTS.md)の「レビュー・監査・完了」）で持つ。

台帳のモデル、読取り、構造検査は文書モデルの公開APIを利用する。変更集合からの選定と段階計画はCheckerが所有する。Checkerは試験コマンドを生成せず、試験Processや実行Callbackも持たない。公開結果は試験ID・Path・Owner・段階・順序・必要な条件と `testExecution: "not_started"` を含む。計画成功は試験合格ではない。高負荷条件が揃っても実上限を強制しないため計画のみである。

試験の実行と結果収集は実行者が対象プロジェクトの手段で行う。CRDD公式リポジトリのnpm設定は開発環境固有であり、Checkerの依存や適用先への要求にしない。[試験の選定・計画と実施の境界](../verification-runner/01_Architecture.md#責務と配置)を参照する。

成果物種別: Architecture詳細設計
詳細設計領域: checker
状態: Canonical

## 基本設計との関係

| Architecture定義 | この領域が具体化する責務 | Relation状態 |
|---|---|---|
| [ARCH-000001](../../Definitions/ARCH-000001/architecture_definition.md) | Generic Checker CoreとCRDD現行Profileを分け、構造・ID・Path・Relationの決定論的検査を具体化する。 | Covered |
| [ARCH-000002](../../Definitions/ARCH-000002/architecture_definition.md) | 契約移行で宣言集合と自動導出集合を比較する機械検査だけを担当する。変更の意味判断は所有しない。 | Partial |

Relation状態は、この領域が担当する責務断面に対する状態である。複数領域で同じARCH-IDを実現する場合、各領域の断面を合成して基本設計全体を閉じる。

## 詳細成果物の適用判断

| 詳細成果物 | 判定 | 理由 | 正本節／成果物 |
|---|---|---|---|
| Component Model | Required | Core、Profile、CLI、package入口の責務を分ける。 | [§2](#2-実装正本と配布入口) |
| Interface Model | Required | 入力Root、Finding、終了codeと利用側の意味を固定する。 | [§6](#6-結果の意味と利用側) |
| Data Flow | Required | 探索、読取り、検査、集約、結果の流れを示す。 | [§3](#3-検査の順序) |
| State Model | Required | 未開始、検査中、完了、実行不能と資源解放を区別する。 | [§5](#5-資源と終了) |
| Sequence | Required | 構造確認後に意味別Profileを適用する順序が再現性に影響する。 | [§3](#3-検査の順序) |
| Failure／Recovery | Required | FindingとChecker実行不能を分ける。 | [§6](#6-結果の意味と利用側) |
| Deployment | Required | 実装正本と薄い配布入口の接続を保つ。 | [§2](#2-実装正本と配布入口) |
| Observability | Required | 検査範囲、未検査範囲、所要時間、Findingを返す。 | [§6](#6-結果の意味と利用側) |
| Security Boundary | Required | 検証済みRootだけを読み、link越境を確認済みにしない。 | [§4](#4-読取り境界) |
| Implementation Structure | Required | 設計責務を具象差、選択、状態依存、構成、資源Ownerおよび外部境界へ分解する。 | [§Implementation Structure](#implementation-structure) |

`N/A`は未検討を意味しない。対象外にできるArchitecture上の理由を記載する。

## Engineering Concern評価

| Concern | Result | Rationale | Evidence／Related ID |
|---|---|---|---|
| Concurrency | PASS | RunごとにRoot、結果、一時領域を分離し、共有可変状態を持たない。 | [§5](#5-資源と終了) |
| Timing | PASS | 通常検査の所要時間は観測値とし、合格上限にしない。開発試験の期限と終了確認は各試験が所有する。 | [§5](#5-資源と終了) |
| Resource Lifecycle | PASS | 読取りhandle、子Process、一時領域をRun所有として終了時に回収する。 | [§5](#5-資源と終了) |
| External Boundary | PASS | Filesystem、Version Control Port、package入口の失敗を適合へ丸めない。 | [§4](#4-読取り境界) |
| Failure／Recovery | PASS | Findingと実行不能を区別し、未検査範囲をPassへ含めない。 | [§6](#6-結果の意味と利用側) |
| State／Consistency | PASS | 未開始、検査中、完了、実行不能と資源解放を区別する。 | [§5](#5-資源と終了) |
| Observability | PASS | 検査範囲、未検査範囲、所要時間、Findingを返す。 | [§6](#6-結果の意味と利用側) |
| Security／Trust | PASS | 検証済みRootだけを読み、link越境を確認済みにしない。 | [§4](#4-読取り境界) |

結果語彙は次の意味に限定する。

- `PASS`: 詳細設計上の処置と根拠節が揃った状態。実装済み・試験済みを意味しない。
- `N/A`: Architecture上、そのConcern自体が存在しない状態。未検討や後工程送りを意味しない。
- `OPEN`: 未解決の設計事項が残る状態。
- `FAIL`: 必須設計と矛盾する、または必要な設計が未充足の状態。

## Qualityへの引渡し

| 導出キー | 設計項目種別 | 対象 | 正常条件 | 反証する失敗 | 主な試験段階 | 外部境界の段階 | 観測 | 終了後条件 | 未確認 |
|---|---|---|---|---|---|---|---|---|---|
| `checker.generic-core` | Component | 可視Markdown／Path／ID | 同一入力で同一Finding | 非表示構造、link越境、重複ID | UT | N/A | Finding codeとpath | handle・一時物0 | 意味妥当性は独立レビュー |
| `checker.distribution-entry` | Interface | package入口とRepository入口 | 同じCore／Profileを実行 | 旧実装、内部Path直参照 | IT | Direct Boundary | 実行source identity | 同じ終了code | なし |
| `checker.declared-derived-closure` | Flow／Consistency | Consumer／派生物／公開・Release経路の構造 | 両集合が完全一致 | 欠落、未知、重複、正規節外、旧Path／API残存 | IT | Related 2 Blocks | Finding code、Path、集合差分 | 構造差分0 | 意味妥当性と移行採用は独立レビュー |
| `checker.test-runner-lifecycle` | Sequence／Lifecycle Ownership | Node標準の試験実行（`node --test`）、`Host Process:` の試験が起動するCheckerのbinとGitの子Process、fixture | 独自の試験実行器は持たない。子Processを起動する試験は `Host Process:` として `test:host` で実行し、各試験が起動した子Processの終了を待ってからfixtureを清掃する | 子Processの終了を待たずに合否を判定する、fixtureの残存を見落とす | IT | Direct Boundary | 終了状態、signal、残存Process、fixture分類 | 全子Process終了、残存物を未確認として報告 | 所要時間そのものは品質合否に使わない |

導出キーは本領域内でQualityが同じ設計項目を反復参照するための局所参照であり、CRDD全体の安定コンテキストIDではない。

## 現行実装との照合

現行Sourceと既存試験は本詳細設計の正式入力ではない。本設計候補を固定した後、成立済み能力を失わないよう`Covered`、`Partial`、`Missing`、`Legacy`または`Implementation Detail`へ分類する。

担当責任者: Qual-Lab
最終更新日: 2026-12-14

## 1. 何を解く部品か

Checkerは、CRDD文書の構造、版、識別子、リンク、アンカー、宣言した契約の整合を決定論的に調べる。文書を編集するツールではなく、AIの専門判断やCRDD準拠を認定するツールでもない。検査結果を読んだ人またはAIが、責務を持つ文書を修正する。

利用契約は[振る舞い仕様](../../../05_SPEC/07_Current_Behavior_Reference.md#checker-contract)、操作は[Checkerの手順](../../../19_Workflows/02_Checker.md)、全体の品質状態は[品質の現在状態](../../../07_Quality/01_Quality_Center.md)を参照する。

## 2. 実装正本と配布入口

Checkerの実装は`40_Develop/checker/src`が所有する。`cli/command.ts`は単一受付として既存三操作へ接続し、工程別検査本体を所有しない。`template/tools/crdd-check.ts`は公式Repository CLIを起動し、両入口とも検査本体を複製しない。

| 部品 | 責務 | この分離の理由 |
|---|---|---|
| [配布入口](../../../template/tools/crdd-check.ts) | 安定CLI名から同じ基準版Root内の公式Repository CLIへ相対接続する | 採用Repository向け入口を維持しつつ、検査意味を`template`に二重管理しない |
| [Checker実装正本](../../../40_Develop/checker) | Checker固有Finding、Repository観測、CLIおよび結果報告を所有する | Rule追加のたびにlauncherを変更せず、共通能力をChecker専有にしない |
| [公式Repository CLI](../../../40_Develop/checker/bin/checker.ts) | Checker内部の受付から三つの操作へ接続する | 実装工程から発見できる入口を持ち、コピーを作らない |
| [private package](../../../40_Develop/checker/package.json) | Checker実装の型・Lint・試験の開発環境 | 開発依存を採用先の必須導入物へ広げない |
| [package scripts](../../../40_Develop/checker/package.json)の`test:run`・`test:host` | Nodeの試験runnerで試験を実行する。子Processを起動する試験は`Host Process:`接頭辞で`test:host`へ分ける | 通常Checkerの検査と、fixtureを作る開発試験を分ける |

`template/tools`は配布契約として残すが、Checker実装本体を所有しない。起動入口だけを単独コピーした実行形態は対象外とし、公式clone／submodule内の`40_Develop`実装を相対importで解決できなければProcess開始時に停止する。CheckerはRepositoryを読む補助Toolであり、Provider Effect、Runtime Authorityまたは共有Effectを発行しない。このため通常のRepository Root、regular file、link非介在、公開入口およびConsumer Closureを検証境界とする。

Folderは責務、Fileは実際の操作・役割を表す（[Coding Standards](../../99_Coding_Standards.md)）。

受付は`cli/command.ts`へ集約し、`cli/types.ts`は維持する。exactな接続は`bin/checker.ts`→`src/cli/command.ts`の内部操作`runCheckerCommand`→既存三操作の実体である。binはargv・cwd・stdioと終了codeだけを接続する。受付は実際のモード選択・flag除去を所有し、再exportだけの転送ではない。他Packageからこの内部Fileへのdeep importを許可しない。

共有要求・終了型は`cli/types.ts`が所有する。操作固有の引数解釈は各実処理が引き続き所有し、万能parserへ統合しない。Semanticと台帳／計画の受付は`cli/semantic.ts`／`cli/test-catalog.ts`が所有し、単一受付は同じ実体へ接続する。

通常レポートは`report/output.ts`で整形後に`writeOutput`へ搬送し、エラー通知は従来どおり`writeError`へ渡す。binではstdout／stderrとなる。Checkerはレポート用`storage/`・履歴・ローテーションを持たない。`--semantic --write`だけは表示用レポートではなく意味Coverage生成物を既存文書モデル保存APIへ渡す。Semantic／台帳の固有出力を通常文書の新レポートへ無理に統合しない。

```text
checker/
├ bin/checker.ts                 argv・cwd・標準入出力と単一受付を接続
└ src/
   ├ cli/
   │  ├ command.ts               既存三モードの単一受付・振分け
   │  ├ types.ts                 既存要求・終了結果の共有型
   │  ├ document.ts              文書検査の引数・Root初回確認・表示・終了値
   │  ├ semantic.ts              意味Coverageの引数・取得編成・明示保存接続
   │  └ test-catalog.ts          台帳検査／回帰計画の引数・差分入力・表示接続
   ├ repository/
   │  ├ document.ts              文書検査全体の観測順・工程接続・報告集計
   │  ├ project-context.ts       ProjectionとManifestの実在・Identity接続
   │  ├ work-lifecycle.ts        CHG／Releaseの実在・本文・案内接続
   │  ├ discovery-ux.ts          Discovery・UXの列挙・正式入力・本文接続
   │  ├ ia.ts                    IAの列挙・本文・関係接続
   │  ├ ui.ts                    UI／Detailの列挙・本文・関係接続
   │  ├ spec.ts                  SPEC／対応根拠の列挙・取得・Hash・関係接続
   │  ├ architecture.ts          Architectureの列挙・本文・横断モデル・Detail接続
   │  ├ quality.ts               Qualityの構成・状態・分析・定義・閉包接続
   │  ├ observe.ts               初期Root形態・実在File・Link等の観測
   │  ├ discover.ts              Git一覧・基準版・取得不能時のFile探索
   │  ├ scope.ts                 指定範囲・一段関係・未検査集合の選択
   │  ├ references.ts            参照先・Anchor・参照map
   │  ├ semantic.ts              意味入力の観測・文書モデル Compile・結果接続
   │  ├ reality.ts               Manifest・Catalog・Test Source観測と結果接続
   │  └ types.ts                 観測済み入力・探索結果・参照の型
   └ report/
      ├ types.ts                 既存診断・報告の型（異なる公開shapeは維持）
      ├ convert.ts               中立Issueから既存code・文言への明示変換
      ├ document.ts              共通文書・Identity・版の診断変換
      ├ quality.ts               Quality状態・定義・分析・関係の診断変換
      ├ semantic.ts              Semantic固有Issueの三field診断への変換
      ├ reality.ts               Reality固有Issueの三field診断への変換
      ├ collect.ts               診断収集・既存順序・重複処置
      └ output.ts                JSON・Summary・人間向け表示
```

空Folder・空Fileは作らない。CLI用途ごとの小さな解析・変換は各入口Fileへ同居し、独立した変更理由と実共有があるものだけをrepository／reportへ分離する。独立再利用のないexecution中継、万能Parser、共通Result Framework、Capability内barrelは追加しない。convertが異なる診断体系を隠す巨大Fileになる場合は実際の変換契約に応じて分け、ファイル数をこのTreeへ合わせるための統合はしない。

検査意味の試験は文書モデル、CLI・観測・表示・終了値の試験はCheckerが所有する。IT以降は内部File名へ機械的に合わせず、維持する公開操作・利用場面を名前と検証義務へ対応付ける。

### CLIを構成する内部契約

以下の操作と型はChecker内部で使用する。パッケージRootからは公開せず、利用者はCLIを使う。一般的な成果物モデル検査の公開APIは文書モデルが所有する。

| 内部名 | 役割 | 実体の配置 |
|---|---|---|
| `runChecker(request): CheckerResult` | 文書検査の起動と結果出力 | cli/document.ts |
| `runSemanticCoverage(request): CheckerResult` | 明示対象の意味Coverage確認・明示保存 | cli/semantic.ts |
| `runTestCatalog(request): CheckerResult` | 台帳検査または回帰計画。試験は起動しない | cli/test-catalog.ts |
| `CheckerRunRequest` | arguments、cwd、writeOutput、writeError | cli/types.ts |
| `CheckerResult` | exitCode | cli/types.ts |
| `CheckerFinding` | 既存の公開診断型 | report/types.ts |

レポート本文は既存の出力先へ渡す。`CheckerResult`が型付きレポート全体を返すとは説明しない。通常文書診断の四fieldと、rule必須・evidence任意の`CheckerFinding`は現在別shapeである。配置整理を理由に全診断へrule等を追加せず、JSON・文言・順序・終了値を維持する。新しいAPI体系や汎用実行層は設けない。

### binの操作一覧

binはPackage名と同じ`bin/checker.ts`一つを維持する。以下は現在の公開操作であり、新しいsubcommand体系へ変更しない。

| 操作 | 引数 | Effect |
|---|---|---|
| 文書検査 | `--root <path>`、`--json`、`--summary`、`--scope <path>`反復、`--references <path>` | 読取りと表示 |
| 意味Coverage確認 | `--semantic`、`--root <path>`、反復可能な`--architecture <subsystem>=<relative-path>`／`--quality <relative-path>` | 明示対象の読取りとJSON表示 |
| 意味Coverage保存 | 上記へ`--write` | 既存Snapshotの明示保存。保存Ownerは文書モデル |
| 台帳検査 | `--test-catalog`、`--root <path>` | 読取りと表示 |
| 回帰計画 | 上記へ`--changed <path>`反復、`--base <revision>`、`--all`のいずれか。`--levels <list>`でLevel選択 | Git等の読取りと計画表示。試験起動なし |

計画の高負荷条件入力は既存の`--resource-intensive-authorized`、`--purpose`、`--environment`、`--max-duration-minutes`、`--max-invocations`、`--max-credits`、`--cleanup`、`--stop-condition`を維持する。入力充足を実行許可や実上限の強制へ昇格しない。`--semantic`と`--test-catalog`は併用しない。現行binでも両指定は後段引数拒否64となり、優先実行が成立するわけではない。`--help`は未対応であり、新設済みと扱わない。実際の操作手順は[Checker手順](../../../19_Workflows/02_Checker.md)が所有する。

### Semanticの入口

Architecture対象は反復可能な`--architecture <subsystem>=<Root相対文書Path>`、Quality対象は反復可能な`--quality <Root相対文書Path>`から得る。製品名・文書Path・QA IDの既定集合をSourceに持たず、Architecture未指定は64で停止する。Quality省略は入力0件として既存文書モデルの必須Relation検査を維持する。Root検証・観測不能時の診断・明示保存の保証と既存Snapshot形式は不変。操作は[操作手順](../../../19_Workflows/02_Checker.md#semanticの確認と明示保存)に従い、固定対象への互換fallbackは持たない。

Checkerは`src/repository/semantic.ts`と`src/report/semantic.ts`で既存Repository観測と文書モデルのSemantic計算を編成し、Issueを既存の診断コードへ変換する。`src/cli/semantic.ts`の`runSemanticCoverage`と既存binの`--semantic`を公開入口とする。意味解析・Relation・Coverage・保存本体を複製せず文書モデルの公開APIへ接続する。既定の`runChecker`と文書検査の振る舞いは変えない。詳細は[Semantic責務移管](../semantic-coverage/01_Architecture.md#2026-10-19の責務移管)に従う。Checkerは意味計算・保存本体を所有せず、移行専用コードも持たない。

## 3. 検査の順序

### 内部ブロック

Checkerは一つの配布入口から開始し、検査基盤は`40_Develop/checker/src`の責務別Directoryが所有する。Findingと検査の編成はChecker、成果物解析・Schema・関係Graphの意味は文書モデルが所有する。Rule RegistryやPipelineは持たない。工程別検査本体をlauncherへ置かず、callback登録だけで責務分離済みと扱わない。

```text
配布入口 [template/tools/crdd-check.ts]
       │ 安定CLI名・引数受付・Runtime Root解決のみ
       ├─────────────────┐
       │                                 │
公式Repository CLI                   採用Repository入口
[40_Develop/checker/bin/checker.ts]       [<CRDD基準版Directory>/template/tools/crdd-check.ts]
       │                                 │
       └─────────────────┘
                         │ Checker公開API
                         ▼
Checker
  cli/command.ts                 単一受付・三操作の選択
  cli/document.ts                文書の引数・Root初回確認・表示・終了値
       ↓
  repository/document.ts         探索・Scope・参照・工程順と集計
       ├ 工程別八File            実在・列挙・読取り・文書モデル接続
       ├ repository/reality.ts   実装・試験Traceの観測
       └ 文書モデル公開API     本文解析・Schema・関係・品質条件
                    ↓ 中立Issue
  report/                        既存診断変換・JSON・人間向け表示

開発試験入口 package.jsonのtest:run（子Processなし）・test:host（`Host Process:`）
  → node --test ./tests/**/*.test.ts（通常Checkerとは別の子Process・fixture lifecycle）
```

| 内部ブロック | Source群・関数群 | 役割 |
|---|---|---|
| 開発用接続部 | `40_Develop/checker/bin/checker.ts` | 内部の`src/cli/command.ts`へ接続し、launcherへ検査実装を複製しない |
| 発見・参照・範囲 | `40_Develop/checker/src/`のRepository発見、`anchorsFor*`、`resolveLocalTarget`と範囲選択部 | 確認する文書集合と参照先を構成する |
| Artifact変換 | 文書モデル `artifact/parse-markdown.ts`、`artifact/types.ts` | 取得済みMarkdown表現を意味Modelへ変換する |
| 構造・関係検査 | 文書モデル `artifact/validate-schema.ts`、`artifact/graph.ts`と工程別意味検査 | 単一成果物の構造と成果物間Relationを検査する |
| 用途別検査 | 工程別検査と`repository/reality.ts` | 十工程を既存順で直接実行し、その後にRealityを観測する。Registryを介在させない |
| 成果物の完成受付と横断比較 | 文書モデル `artifact/parse-markdown.ts`、`semantic/relations.ts` | Source順にparseArtifactを適用し、明示SchemaのIssueとモデル間Graph比較を分離する。表示はCheckerが行う |
| 診断 | `report/types.ts`、`report/convert.ts`、`report/document.ts`、`report/quality.ts`等 | 異なる既存shapeを維持して表示へ変換する。一律のrule・evidenceを追加しない |
| 公開操作 | `cli/document.ts`、`cli/semantic.ts`、`cli/test-catalog.ts` | 既存三操作の引数・表示・終了値を所有する |
| 文書観測の編成 | `repository/document.ts`と工程別八File | 工程を元の順に直接呼び、Realityはその後に実行する。旧Profile・互換中継・Rule Registryは持たない |
| 報告 | `repository/document.ts`の集計と`report/output.ts` | 観測済みの指摘・未確認・件数を既存stdout形式へ返す。CLIが終了値を確定する |
| 開発検証 | `40_Develop/checker/tests/` | 試験発見と契約検証。通常実行の構成部ではない |

専門的な意味監査、外部URLへの照会、自動文書修正は接続していない。次の順序説明と境界表が、その制約を具体化する。

```text
1. Repository Discovery
        ↓
2. Markdown Parse
        ↓
3. Artifact Model Build
        ↓
4. Schema Validation
        ↓
5. Relation Resolution
        ↓
6. Cross-artifact Validation
        ↓
7. Special Rules
        ↓
8. Finding Report
```

検査の既存順序は維持するが、汎用Stage・Rule ID登録APIは提供しない。用途別検査を直接呼び、観測・短絡・失敗の順序を変更しない。Markdown Parser libraryやJSON Schema validatorの採用は実装選択であり、この責務境界を満たす限り特定libraryを設計契約にしない。

実装上の順序は`40_Develop/checker`の実装正本で照合できる。引数処理、`discoverProjectFiles`、参照解決、範囲選択、報告構築を辿ると、どの集合を実際に確認したか再構成できる。単なるファイル件数では確認範囲を表さない。

### 工程別の観測とモデル接続

`cli/document.ts`は引数・Root初回確認・表示・終了値を所有し、`repository/document.ts`は探索・Scope・参照・文書状態・工程観測の順序と報告集計を所有する。工程観測はproject-context、work-lifecycle、discovery-ux、ia、ui、spec、architecture、qualityの八Fileへ分ける。工程間をつなぐ共通Reader、Snapshot、Registryは作らず、取得済み値を文書モデルへ渡す。既存参照解決関数だけをDiscovery／UXへ明示搬送し、Readerを再構築しない。診断は元の追記配列に配送し、途中の例外でも先行診断を破棄しない。

Qualityの有限状態・工程分析・統合・Detail引渡し・関係閉包と書式条件は文書モデルへ接続する。CenterとRealityは個別にParseし、同じCenterモデルとRealityのParse結果をQualityのinspectQualityConsistency（quality_reality_state）へ渡す。関連flagをCheckerで再構成しない。文書モデルのIssueは専用の二変換で従来診断へ接続する。Coverage節欠落時も統合本文をreadした後で欠落エラーを追加し、Quality全体からreturnしない。定義本文・重複所有・Detail・件数・Local Itemの独立検査を続行する。読取り前の先読みSnapshotは作らず、正常入力での同Fileの再read、Ready条件付きread、実Path集合とIDの観測は元位置に保持する。

Coverageが不完全な場合、取得済み参照の不存在は確認するが、参照列にない実定義を孤立した定義とは判定しない。全節が揃った場合だけ空の定義リンク集合と全体件数・孤立側の差を検査する。文書モデルへは部分モデルをそのまま渡し、分析結果のhasCoverageSectionsを成功・全被覆成立と解釈しない。既知Coverageに正本外IDがある等の確定した不一致は文書モデルが引き続き返す。欠測エラーが残るため、この継続を検査成功へ昇格しない。読取り例外は従来どおり伝播する。

Quality定義の取得済みモデル列、統合モデル、工程分析の完成結果を同工程比較へ渡す。定義関係・条件・段階・義務Mapの集約はQuality Ownerへ閉じ、SemanticのLocal Item段階照合にも同じ定義モデル列を渡す。局所Issueと所有者重複は従来の読取り直後の位置で配送し、先勝ち所有者Mapと実体観測はCheckerに維持する。後段の件数宣言用再readは統合しない。

UI・SPECのChecklistは文書別の完成Parseへ接続する。局所診断はParse、UI内・SPEC内の被覆と閉包はinspectUiConsistency／inspectSpecConsistency、両工程間の対応はinspectDocumentRelationsへ渡す。元のread・lstat・不存在skip・短絡・診断順を維持し、参照用UI読取りの局所IssueをSPECへ追加配送しない。Definition根拠はFingerprint後に各ペアを再readして直ちに評価する。Architectureも完成Parseへ統合し、初回本文と二回目Checklist原文を別々に取得・搬送する。

UI Detailへは取得済み台帳モデル、SPEC内の照合へは取得済み台帳・分析・定義モデルを渡す。比較用の関係文字列、台帳の期待ID集合、件数表のラベル対応はDocument Modelが導出し、Checkerへ複製しない。Directory／Fileの実在IDと件数は引き続きCheckerの観測責務である。SPEC分析件数は観点別の観測済み集合の合計とし、部分モデルの有無から実在数を推測しない。モデルは既存の評価位置まで保持するだけで、再read・一括Snapshot・永続Cacheを導入しない。

UXでは入口の二つの台帳、利用者像、体験マップ（`03_Journey_Map.md`）、要求別分析、個別のUX定義を文書モデルへ渡す。`Definitions/UX-xxxxxx/ux_definition.md` と配布ひな型を読み、実文書はディレクトリ名を期待IDとして渡す。UX定義の状態をIAへの正式入力となるUC IDの集合には混ぜない。段階の関係と網羅の判定は[文書モデル](../document-model/01_Architecture.md#document-conceptual-models)が担う。Directory IDを分析の期待Identityへ渡す関係、partialの保持、Map欠測時のnull、読取り失敗時の例外伝播を維持する。正式入力の参照解決と六観測事実はFilesystem境界を含むためChecker側に残す。

IAには台帳と個別定義で採用が一致するUC-ID集合とUX定義の集合を分けて渡す。
両系統の `Analysis/<対象ID>/ia_analysis.md` と配布ひな型を観測し、文書モデルで個別構造と二系統の網羅を別々に照合する。
分析が参照する情報モデル・ライフサイクル・関係図は同じ検査対象から取得し、実文書の検査に渡す。未採番の案を既存定義として扱わない。
採用集合との比較は全件整備時の不足を示すもので、対象版の移行承認や試行範囲の完了を判定しない。
旧形式は当時の個別定義との対応を検査し、現行の網羅には含めない。

DiscoveryはparseDiscoveryIndex／parseDiscoveryAnalysis／parseDiscoveryDefinitionの完成Parseへ接続する。Root一種・Template三種の既存read位置を維持し、ひな型にはmode: templateを明示する。台帳とひな型の局所Issueもreport/convert.tsが旧code・文言へ変換する。Root確認前のearly return・Template不存在時skip・列挙と読取り位置・診断順を維持する。Discoveryは基本図観測の対象外であり、台帳モデルはdiagramContractを持たない。後段の採用REQ取得は別readのresult.adoptedRequirementIdsだけを使い、Checklist Issueを二重配送しない。部分Checklist受付・期待列の外部組立てを撤去し、UXの観測経路は変更しない。

UXのChecklistは文書別のParseへ接続する。部分Checklist受付は使用せず、Checkerで期待配列を組み立てない。台帳と定義の引き渡しは各完成モデルから取得し、要求別分析に引き渡し表を要求しない。定義と配布ひな型は同じParserで四問・第四問の子節・引き渡しを検査し、状態の表記とChecklistの評価方式を区別する。ひな型の引き渡しを検査するためだけの再解析は行わない。

IAは台帳・Object関係・情報構造とNavigation・状態可視性・分析・定義の六Parseへ接続する。Template六種・実文書四種のread位置と明示方式を維持し、checklistContract.failureを既存診断へ接続する。台帳ID解析や横断投影の後続readを統合せず、それらの追加Checklist Issueを配送しない。

Qualityの九文書は文書別の完成Parseへ接続し、Checklistの期待配列や種類のPath推定をCheckerで組み立てない。Root・ひな型・工程分析・定義と、後続の状態・書式・担当確認の別readを維持する。ひな型内容はtemplateContract、相関読取りはassignment／trace等の必要な断面だけを使い、その位置で無関係な局所Issueを追加配送しない。Ready判定の初回Artifact集合と後のChecklist再readは統合しない。

Quality Definitionは従来のphysicalDefinitionPaths順に一回ずつ生本文をreadし、Directoryから解決したQA-IDと診断位置を`parseQualityDefinition`へ渡す。部分関係・出現列・後勝ちMapを既存の集約先へ追加し、本文Issueを表示する。その後に完成したQualityDefinitionModelと現在のOwner Mapを`inspectQualityLocalItemOwnership`へ渡し、先勝ちの所有と重複Issueを後続へ接続する。新しいFile読取り・先読み・保存・管理基盤は追加しない。`report/quality.ts`の専用変換が二十kindを従来のcode・文言へ接続し、動的文言の必要情報と未知kindを検査する。

Architecture分析／定義／領域は、初回本文と二回目Checklist原文を元位置で別々に取得し、完成Parseへ明示的に渡す。Checklist理由は文書モデルが同じ捕捉から計算し、Ready・登録・閉包の比較はArchitectureのinspectArchitectureConsistencyへ接続する。Templateのlstat・read・不存在skipは維持し、完成した定義／領域ParseのtemplateContractに対応する既存診断だけを同じ位置へ配送する。parseArchitectureIndexが返す固定文書順に横断文書をlstat・readし、登録節が空なら後続文書を観測しない。可視本文とFence保持の構造本文は文書モデルが同じ取得から導く。

詳細Mapの取得後に`parseArchitectureDetailMap`へ接続する。Detail DirectoryはFile有無より前に実領域集合へ追加し、File欠落は診断後に継続する。一回目の原文と二回目のChecklist理由を`parseArchitectureDetail`へ渡し、部分モデルを従来の取得位置で保持する。領域列挙後の三閉包条件は`inspectArchitectureConsistency`のarchitecture_detail_coverageへ接続し、Map・本文モデル、実観測の領域／定義集合、Ready状態と診断位置を渡す。

分析・定義・登録・Component・詳細領域の被覆と閉包はinspectArchitectureConsistencyへ渡す。入口の一回の原文から横断登録と定義台帳をモデル化し、局所重複診断も旧被覆位置に配送する。Componentは先の読取り値を流用せず元位置で再readし、完成した横断モデルの参照出現を比較する。担当確認用の後段readも統合しない。専用変換は旧code・文言・診断順を維持し、本文意味をCheckerへ戻さない。

定義対応Evidenceは`artifact/spec-correspondence.ts`の四APIへ接続する。対応本文read後の改訂表解析、全Definition Directory名sort・Fileのlstat・生本文の直接read・相対Path付きNUL区切りSHA-256、続く対応行別UI→SPECのreadという順を維持する。Fingerprint用の生本文と可視根拠検査用本文の二度取りを統合しない。正規行だけの対象解決後に行検査を呼び、実際に訪問した理由を出現順に集約する。最後の閉包・根拠・改訂の中立Issueを`report/convert.ts`で旧診断三分類へ変換する。表・根拠文の解釈をCheckerへ再実装せず、Fingerprint用のFilesystem観測とhash計算だけを維持する。

DetailのUI対応・Screen関係・SPEC表被覆・対応表状態を文書モデルの`artifact/spec-details.ts`へ直接接続する。Checkerは従来の列挙、`lstat`、read、欠落診断を維持し、`report/convert.ts`で中立Issueを旧診断へ変換する。期待Relation集合の編成は既存位置に置き、Screenの純粋な集合照合だけは対応表検査内で行う。対応表が欠落している場合の読取りや解析を新たに実行しない。

下流では中央ARCH→中央QA→combined ARCH→combined QA→ARCH定義再read→領域→QA定義再read→UI Directory件数の観測順を維持する。定義／領域は各read直後、中央表はQA定義列挙後の従来位置で文書モデルの用途別モデルへ変換する。Directory名をOwner／領域名とし、本文IDで上書きしない。最終UI件数観測後に`inspectSpecDetailDownstream`へ渡し、純粋なOwner集合編成と閉包判定だけを同観測後へ移す。不存在時の追加lstat、combined本文の別read、UI Directory数（定義File存在数ではない）を維持する。下流被覆の中立Issueは旧診断へ変換する。

SPEC分析・登録表・定義の取得済み本文は文書モデルの三APIへ渡し、関係出現列／集合を従来の位置で集約し、既存report/convertのSPEC用変換で旧診断へ配送する。分析網羅性、定義網羅性、UI定義件数取得後の件数／三者閉包、UI本文read後の対応関係閉包も、元位置で文書モデルへ直接接続する。不正本文からも関係を保持し、観点別ID追加と後続Detail／下流Traceの列挙・読取りを先取りしない。

UX正式入力は同じ分析readからparseUxAnalysisで捕捉したHeader・候補・禁止宣言を使う。Checkerが従来どおりDiscovery定義read・Path解決・境界確認を行い、六観測と解析モデルをUXのinspectUxConsistencyのux_formal_inputへ渡す。定義参照が一件のときだけ同一Pathを比較し、観測失敗を安全なfalseへ畳まない。正式入力診断は本文診断より先に表示する。最終UX／Journey閉包は元位置でux_relationsへ渡す。UX定義の読取りから正式入力の状態を補完しない。

利用場面の開始段階、図の段階番号、分岐先のリンク表記の不備は個別定義に `ux-journey-definition-invalid` として返す。別の定義に移る段階の不存在や、チャネル表の行内対応・主な経路を指定した流れの掲載漏れは、体験マップに `ux-journey-relation-closure-mismatch` として返す。段階や用途の意味の適合は機械検査の対象としない。

Discovery要求定義は列挙・実在ID追加・読取り後にparseDiscoveryDefinitionへ渡し、探索分析は元の読取り位置でparseDiscoveryAnalysisへ渡す。各Parseのresultは原文・内容・出典、issuesはraw構造→Checklistの従来順であり、report/convert.tsが成果物別の旧診断へ変換する。採用要求IDは元位置で入口を再readしてparseDiscoveryIndexの内容から取得する。台帳の要求（採用と棄却）と要求定義の網羅性確認は従来位置に残す。

UX分析の局所診断はparseUxAnalysisが返す。台帳のPath出現数との比較はinspectUxConsistencyのux_analysis_registrationへ渡す。同じ完成モデルの関係を集約し、本文不正でも情報を保持する。本体四章で扱う条件番号を同一REQと照合し、可視の定義先とUX定義の段階を比較する。場面数・案数・図表、分析内の引き渡し表は要求しない。共通ドメイン理解と配布ひな型の実在はChecker、構造はDocument Modelが確認する。IA定義も単体Parseの後にinspectIaConsistencyのia_definitionで実分析Mapと照合し、最終ia_relationsでは成立した対応列だけを比較する。

UC定義の本文構造・引渡し・ChecklistはparseUxDefinitionで内容と局所診断へ分離し、三種類の中立Issueをreport/convert.tsが既存codeと四問の案内へ変換する。Directory列挙、ID集合追加、本文読取り、最後の網羅性確認は従来位置に残す。

変更記録の本文構造・ひな型固有条件・指定案内区画の集合照合は文書モデルの`artifact/change.ts`が所有する。CheckerはRoot、CHG列挙・整列・読取り、他工程TemplateとRelease Evidenceの観測を所有し、中立Issueを`report/convert.ts`で既存の四field診断へ変換する。見出し不正時の短絡や番号80以降の適用条件は変更しない。旧形式の移行処理や一般的な工程検査Frameworkは追加しない。

探索は`repository/discover.ts`、指定範囲と一段参照拡張は`repository/scope.ts`、現在参照先の解決と参照mapは`repository/references.ts`が所有する。初期Root・基準版観測の値を明示入力とし、観測の先読み・新しい永続状態・一般I/O抽象を追加しない。検査後の参照mapは元の位置で作る。

Project Context本文の固定構造は完成Parseの局所Issue、Manifest Identity比較はSemanticのproject_context_identityへ接続する。表示用内容捕捉とは受理条件が異なるため、Checkerは従来の固定構造Issueだけを同じ位置で配送し、内容捕捉側の追加Issueで条件を強めない。Root検証・Manifest Path解決・通常File／Link確認・JSON解析・失敗診断と読取り順はCheckerに残す。品質状態は文書モデル検査と既存診断変換、Realityはrepository/reality.tsの観測へ直接接続する。

Semanticの残存接続は`repository/semantic.ts`が既存の観測順・文書モデル Compile・Graph結果接続を所有し、`report/semantic.ts`が既存Issueの診断変換だけを所有する。三fieldの`SemanticCoverageDiagnostic`は`report/types.ts`へ置き、文書／Rule診断と無理に統合しない。前提診断がある場合はGraphを作らず、その入力診断列を同じ参照で返す。未知kindや不足Detailは従来どおり拒否する。

Realityも同じ境界にそろえる。`report/reality.ts`は既存の三field診断への変換、`repository/reality.ts`はManifest・Catalog・Test Source観測と文書モデル結果の接続を所有する。Catalogの一回観測はrepository、本文のJSON解析と限定登録Mapの構築は文書モデルの`parseRealityTestCatalog`へ渡す。Manifestがない場合のCatalog読取り省略、前提診断時のGraph省略と同一診断列、観測不能・JSON不正・本文不正の既存区別を維持する。

正本文書群は元の列挙・Link拒否・readからparseCanonicalDocumentへ接続する。Parse局所Issueは直ちに配送せず、inspectReleaseDocumentsが旧順へ統合してから表示する。版件数も同じモデル列から返し、Checkerで手製tuple／状態DTOを作り直さない。Stable候補とofficial／scopeを照合した後にだけ既存Git観測と二つのStable関係評価へ進む。全Markdownの16行観測とsomeの短絡、再read、Tag未確認の扱いは維持する。

CHANGELOGは従来の二つのread位置でparseChangelogへ対象版を明示して渡す。通常観測は局所Issue、Stable観測はモデルをstable_changelogへ渡した閉包Issueだけを表示する。CandidateのReleased Baselineによる対象版選択、official／adopter条件、File不在時の空本文、診断順を維持する。

READMEの通常版比較とStable版比較は、それぞれ元のread位置でparseReadmeへ渡す。通常比較は採用Header版、Stable比較はReleaseのinspectReleaseConsistency（stable_readme）から既存表示へ接続する。File不在時の空本文・official／adopterの適用条件・別読取り・診断順は変更しない。

Changeの観測はwork-lifecycle.tsが元の列挙・read・Template後続検査・案内read順を所有する。Canonical／TemplateはparseChangeDocument、案内はparseChangeIndexへ渡し、文書単体のIssueとChangeのinspectChangeNavigationを元の一か所で既存表示へ変換する。Header観測はdocument.tsが先頭40行を同じ完成Parseへ渡し、IDと標準見出しだけを使う。二回readと短絡の評価順を変えず、Header観測の局所Issueを新たに表示しない。

checkPhaseDiagramDispositionContractsはofficial適用を判定し、UX・IA・UI・SPEC・Architecture・Qualityの六Pathを同順で探索・fallback・存在確認・readする。Discoveryのひな型は対象外である。各Pathの対応する工程Root内容受付へ原文を渡し、diagramContract.issuesだけを既存code・文言で表示する。台帳の追加IssueやChecklist失敗をここへ配送しない。工程側が期待図名と固有条件、Artifact内部が表構文を所有する。旧RootのPath Catalog・横断ひな型Parserは使用しない。対象外Pathを自動で工程へ分類せず、従来の不存在skipを維持する。

IdentityはparseArtifact(...).result.identityからraw出現と一般宣言を取得し、同じ取得のUC台帳モデルにある専用表宣言を後で集約する。00_CRDDのadopter除外を変えず、手動改訂の表示は元の定義観測位置だけで行う。別のDiscoveryリンク観測では同じ取得位置の本文をparseDiscoveryReferencesへ渡し、リンク所有Issueだけを表示する。重複所有もSemanticへ宣言Mapを渡し、既存の位置・順序を維持する。

QualityとArchitectureの固定五文書比較は、同じ観測位置でQualityIntegrationをSemanticのquality_architecture_modelsへ渡す。CheckerはNodeのPath基点と相対診断位置を搬送し、追加I/O・新しいSnapshot・固定五文書の二重定義を持たない。新しい文書モデル Issueは既存の品質診断へ変換し、旧code・文言・表示順を維持する。

六Profileの内容・列・図名・処置語彙は[文書モデルの設計](../document-model/01_Architecture.md#document-conceptual-models)へ集約し、Checkerには同じ表を複製しない。generic／adopterへの適用拡大、図の品質保証、新しいRegistryは追加しない。

Discovery・UX・IA・UI・SPEC・Architecture・QualityのChecklist条件は、それぞれ文書別の完成Parse内部で評価し、捕捉済みのモデル値と局所Issueを返す。共通Artifactのchecklist値と工程固有のChecklist結果を区別し、Checkerから内部のinspectEvaluatedChecklist／inspectTemplateChecklistをRoot経由で直接呼ばない。48種類の期待項目配列と本文検査は各工程Ownerが所有し、適用対象の選択・観測と既存code・文言はCheckerが維持する。既存の失敗理由・取得断面・判定順を変更せず、互換aliasや新しい登録基盤を設けない。責務と完成Parseの境界は[文書モデルの設計](../document-model/01_Architecture.md#document-conceptual-models)を正本とし、

repository/quality.tsはQualityのinspectQualityConsistency（quality_design_states）とreport/quality.tsの表示変換へ接続する。対象集合とReady分岐、Findingのseverity・code・文言・入力順はCheckerが維持する。状態正規化とCanonical判定は[文書モデルの設計](../document-model/01_Architecture.md#architecture-quality-parse)が所有する。

report/convert.tsで中立Issueを明示変換し、未知kindは例外として拒否する。新しいRegistryや変換専用Fileは追加しない。

行・コードFence構造は、parseArtifactおよび文書別のparseReadme／parseChangelog等の完成Parse内部で捕捉・評価する。CheckerのDiscovery要求IDリンク、README版表示、CHANGELOGは同じ既存取得位置で対応する完成モデルと局所Issueを利用する。ArtifactModelにfences fieldを公開しているとは扱わない。BOM・改行・行位置・Fence内外・未閉鎖と内容行の既存条件は内部処理と出典へ保持し、適用・宣言の意味・診断順を変えない。旧parseMarkdownStructureと二型の互換定義、Rootの独立したparseMarkdownFencesは使用しない。境界は[文書モデルの設計](../document-model/01_Architecture.md#document-conceptual-models)へ接続する。

見出し・明示Anchor・重複接尾辞とFence除外はArtifact内部が所有し、CheckerはparseArtifact(...).result.anchorsを使う。内部のparseMarkdownAnchors／omitMarkdownFencedCodeをRootから直接呼ばない。repository/document.tsとrepository/references.tsは検証対象ファイルの読取り、リンク先の存在照合とFinding表示を引き続き所有する。文書モデルへChecker code・message・CLI引数・読取りcallbackを渡さない。公開CLI、診断順序、Scope、References、終了Codeは変更しない。

可視本文二方式・表行／区切り行・先頭Header抽出はArtifactと各工程の内部処理が所有する。Checkerは文書別の完成Parseのモデル値・局所Issueを使い、Related順序はparseArtifactのIssue、品質表は二つの元read位置でparseQualityTablesへ本文を渡し、モデルの区分別件数・Issueだけを従来どおり配送する。旧artifact/markdown.tsの抽出HelperをRootから直接呼ばない。Version／Statusなどの宣言の意味は各Owner、表示と元の取得位置はCheckerが維持し、RootやRepositoryの観測を本文解析へ移さない。

共通リンク参照の抽出はparseArtifact(...).result.linksのtargetと出現分類、取得済みraw参照のtarget／anchor分解は独立受付parseMarkdownLinkReferenceへ接続する。内部のparseMarkdownLinksをRootから直接呼ばない。Checkerは返却値を既存resolveLocalTargetへ接続し、外部URL分類・Root境界・Link観測・固定Git履歴・Finding変換を維持する。参照文字列の解析成功から、参照の存在や安全性を推定しない。

UXの参照候補は完成分析モデルのformalInputTargetsから取得する。referenceRootは裸のRepository起点候補の組立て用文字列であり、Root検証や権限を意味しない。Markdown→HTML→裸Path→Entity順と重複flag合成を維持し、Checkerは既存のPath解決・Discovery Definition／Analysis識別・正式入力比較へ接続する。内部の候補構文処理をRootへ独立公開しない。

新しいRule登録基盤は追加しない。具体的な本文APIと既存Parserとの差は[文書モデルの設計](../document-model/01_Architecture.md#document-conceptual-models)、共通リンクの意味は[文書モデルの公開境界](../document-model/01_Architecture.md#public-api)に従う。

### 全体確認と限定確認

`--root`省略時のRootは起動Directoryであり、最寄りGit Rootの自動解決ではない。公式の作業手順ではRootを明示する。

`--scope`では、指定したMarkdown集合に直接の参照先・参照元を一段追加する。依存関係を無限に辿る検査ではない。一方、版・構造・安定ID等の全体検査は残る。このため限定確認は「指定ファイルだけ検査」でも「Repository全体確認」でもない。

| 集合 | 意味 | 報告での区別 |
|---|---|---|
| 発見集合 | Git追跡済み＋非無視の未追跡、またはFilesystem探索で得たもの | 発見方式と失敗理由を保持 |
| 要求した範囲 | 利用者が`--scope`で指定した対象 | `requested_scope` |
| 展開した範囲 | 直接の参照関係を追加した確認対象 | `expanded_scope`と全対象件数（省略なし） |
| 全体検査 | 限定時にも行う構造等の確認 | `global_checks` |
| 除外・未確認 | Git無視、Gitlink境界、確認できない範囲等 | 除外情報と`unchecked`。指摘0へ吸収しない |

限定確認の`expanded_scope`は直接参照を含めた検査対象の全Pathを切り詰めずに返し、`expanded_scope_file_count`は同じ全対象数を保持する。full検査では`.`という範囲表現を使う。

## 4. 読取り境界

外部URLへ通信して存在確認しない。ローカルリンクではRoot外への解決、symbolic link／junction等を確認済みにしない。Gitlinkは独立した境界として扱う。Gitが使えない場合のFilesystem探索は、Gitと同一の確認を保証する代替ではなく、失敗理由・除外・未確認付きの経路である。

Checkerは、現在の正本・案内・ひな型・Change・Work Lifecycle Evidenceのリンクを現在Pathに対して検査する。過去記録で現在は到達しない参照は、[旧参照の注記](../../../03_Documentation.md#編集可能な過去記録の旧参照)で明示する。旧移行表（CHG-000070）による固定履歴参照の解決と内容Hash照合は撤去した（v0.22、利用者判断A4）。過去のGit object・当時の移行の真正性は検査しない。

| 層 | 対象 | 含めないもの |
|---|---|---|
| Generic Checker Core | Root、発見集合、Path境界、Link、Anchor、ID、宣言された汎用構造 | CRDD公式Repositoryの固有Version、CHG、実装package、過去移行 |
| CRDD Official Current Profile | 現在の公式正本・template・版・状態・現行Directory契約、Change／Evidenceのリンク | 過去Releaseの意味評価、過去のCommit／Blobの真正性、個別CHGの監査、ツール群（40_Develop各Package）のSource・資産の相互照合 |

`repository/observe.ts`は既存の`lstatIfPresent`、`pathContainsSymbolicLink(root, target)`、`isWithin(parent, child)`を所有する。Repository観測はRootを明示して呼び、Rootの選択・実体拒否・適用範囲・診断を維持する。

`lstatIfPresent`はENOENTだけnullとし、その他の観測失敗は伝播する。Link検出はRoot自身を含まず、配下構成要素を順に読み、Root同一・字句上Root外・途中不存在でfalseを返す。このfalseを安全性や不存在の一般証明には用いない。`isWithin`はScope・Gitlink・採用基準版・履歴領域にも使う既存の字句判定であり、先頭`..`の名前も拒否する条件を維持する。実体固定・Hardlink検出・競合防止・新しい認可は追加しない。

## 5. 資源と終了

| 資源・操作 | 所有と終了 | 保証しないこと |
|---|---|---|
| 文書・参照索引 | Checker Processのメモリ | 索引化しただけで意味品質が成立すること |
| Filesystem読取り | 同期読取り。読取失敗は処理ごとの拒否または例外へ | あらゆる例外で完全なsummaryが返ること |
| Git子Process | 本体の同期呼出し。各呼出しの設定に従う | 全体deadline、全Git呼出し共通timeout、独自のprocess tree回収契約 |
| stdout／stderr | 結果と引数エラーを出力 | 途中中断時に完全なJSONが残ること |
| 試験fixture | private試験だけが一時Rootを作り、通常終了時に清掃する | 通常Checkerの読取り契約との同一視、強制終了後の清掃保証 |

通常Checker本体は文書の生成・修正・削除を行わない。開発試験は別の資源所有者であり、`os.tmpdir()`の解決先を承認済みのRepository-local `.crdd-tmp/tests/checker`へ指定して実行する。通常のCheckerに、存在しないAuthority、候補Store、永続Recoveryを追加しない。

### ブロック状態遷移

| 現在状態 | 契機／事前条件 | 処理と観測 | 次状態 | 終了後条件 |
|---|---|---|---|---|
| 未受付 | 正規化済みRootと引数 | Root、mode、範囲を検証 | 発見中／拒否 | 拒否時は子Process・書込み0 |
| 発見中 | Gitまたは理由付きfallbackを開始 | 文書、参照、未確認境界を列挙 | 索引済み／失敗 | Git子Process終了、読取りだけ |
| 索引済み | 対象集合確定 | 構造・参照・契約を照合 | 集計中 | Repository byte不変 |
| 集計中 | 全検査終了 | 指摘・warning・未確認を分けて構成 | 報告済み | stdoutとexitが同じ結果を表す |

開発試験の実行は上の状態遷移に含めない。各試験が起動した子Processの終了や試験領域の回収を確認し、通常Checkerが読取り専用であることを根拠に成功へ補正しない。

通常検査は現在の正本、参照、ID、構造および禁止された旧Pathを対象とする。過去の大規模移行を全source byteから再演する確認はCheckerの責務にせず、当該移行の独立監査で行う。Checkerの品質試験では、Repository境界、現行Path、ID、参照等の一般化した機械的不変条件だけを小さなfixtureで反証する。

## 6. 結果の意味と利用側

正常に報告を構築した場合、errorがあればexit 1、なければexit 0。warningや未確認があっても0になり得る。引数拒否はstderrとexit 2であり、未捕捉例外・外部からの終了とは分ける。`--help`は現行の引数ではない。

通常テキストは人間向け、`--json`単独は指摘配列、`--json --summary`は範囲・発見方式・未確認・指摘を含む報告である。`--references <file-or-directory>`の対象Pathは必須。相対PathはRoot基準で解決し、絶対PathもRoot内の場合だけ受理する。参照関係表示はsummaryと併用する。CIや監査はexit 0だけで判断せず、必要範囲と未確認も読む。

Artifact Issueの変換は`report/convert.ts`、局所診断の収集は`report/collect.ts`、診断型は`report/types.ts`が所有する。公開`CheckerFinding`と内部`DocumentFinding`は別shapeのまま保持する。収集は単純な追加順・重複・元Objectを保持し、並替えや新しい重複除去を追加しない。

通常文書の表示は`report/output.ts`の`writeDocumentReport(report, options, writeOutput)`が所有する。内部の`DocumentReport`と`DocumentReferenceMap`は既存field・null・観測順を保持する表示用型で、Rootへ公開しない。repository/document.tsがレポートを元のkey順に構築して時刻・件数を集計し、cli/document.tsが終了値を確定する。表示側はObjectを再構築せず、JSON単独は診断配列、JSON＋Summaryは全レポート、人間表示は元の文字列・改行・callback粒度で渡す。参照mapの別表示は人間Summary時だけ。callbackの失敗は同じ例外を伝播し後続発行を止める。cli/document.tsは元requestのメソッド呼出しも維持する。保存先・Filesystem・時計・新しい合否判定を表示側へ持たせない。

Checkerは本番Producerが返す結果から、用途別の診断・拒否・既存終了値へ接続する。文書モデルの汎用四状態を一律にChecker公開結果へ残さず、汎用変換や状態管理は追加しない。

文書モデルのparseArtifactと後段の関係比較ではSchema invalidのIssueとGraph partialの非null結果を保持する。一方、現Quality本番呼出しはschemasを指定せず、品質状態の診断だけを公開する。文書公開入口の実入力不備・Realityの実Source欠測・Semantic入力欠測は診断と終了1、Semantic Root不正は終了2として検証する。文書モデル構造として妥当な未知kindはSurfaceの各本番変換が拒否する。公開三操作・JSON・文言・出力順・終了値は不変とし、詳細な検証条件はQA-000001のRCM-IT-011／RCM-UT-016が所有する。

## 7. 設計から試験への接続

| 確認する不確実性 | 正常・準正常・異常の代表 | 接続先 |
|---|---|---|
| Root・入力の意味 | 明示Root、省略、未知引数、値欠落 | [Checker契約試験](../../../40_Develop/checker/tests/integration/crdd-check.contract.test.ts) |
| 範囲の取り違え | 全体、限定、一段展開、全体検査の残存 | 同契約試験のscope／references項目 |
| 発見と読取り | Git、fallback、読取失敗、link／Gitlink | 同契約試験の発見・境界・fault injection項目 |
| 表示と終了 | テキスト、JSON配列、summary、0／1／2 | 同契約試験の出力・引数項目 |
| 試験そのものの脱落 | 試験台帳・symbol.json・品質定義の関係（接頭辞と実行入口の対応はD-R11でCheckerの検査から外し、各パッケージが持つ） | [成果物関係](../../../40_Develop/checker/tests/integration/tools-naming.contract.test.ts) |

この表は試験への接続であり、全件の最新実行結果ではない。結果は品質記録へ分離する。意味監査、初見利用者の理解、中断時の実子Process観測は、Checkerの指摘件数から証明しない。

CheckerはCRDDのツール群（40_Develop各Package）に依存しない汎用の道具であり、ツール群のSource・資産・利用側の約束事（保存領域の所有者、VC APIの利用側集合、モデル間の依存方向、JSON解析の写し、隔離Imageの入力Hash等）を製品検査にも試験にも持たない（v0.22、D-R11）。それらは各Packageの試験が所有する。tests/integration/version-control-consumers.integration.test.tsはChecker自身が公開VC入口を使い、配布入口が同じbinへ接続することだけを確かめる（RCM-IT-004）。文書・試験台帳・symbol.json・40_Develop構造の検査はCRDD手法そのものの検査として残す。

通常のRepository試験は、その試験が作成したRootを独立Git Repositoryとして初期化し、Gitが返すRootの実体一致を確認する。共通のDirectory fixtureを一律初期化せず、非Git応答・Git未導入・Filesystem探索は明示した試験条件として分離する。親Repositoryのignoreを製品側で無視する処理は追加しない。

試験専用の故障注入器は、現行Git起動形式のRootとsubcommandを照合して対象操作だけを置換し、未対象要求は元のcommand・引数・optionsへそのまま委譲する。HEAD本文の観測失敗は、配置検証を維持したままRevision Readerの読取りで再現する。子Process終了時の試験専用markerを試験Helperが検査・除去し、注入されていない故障を成功扱いしない。markerは製品の診断・公開APIではない。WindowsのRoot大文字小文字は旧Git応答の模擬ではなく、実Rootを正式CLIへ渡して確認する。

Semantic Coverageの試験では、検証Toolとその参照Suiteの非空・一意・代表対象の包含と、全対象の製品実装／Meaning充足への非混入を確認する。台帳への追加だけで無関係に失敗する固定件数をOracleにしない。既存のSuite ID・QA義務・段階は維持する。実submodule試験の依存Sourceは、元fixture RepositoryのCommit前へ含め、clone側の追跡済みFileを確認する。固定Commit外への後付けSourceで起動を補わない。

## 8. Reality Traceability基盤

Reality Traceabilityは、Canonical設計と現行Source／TestのRelationを機械可読にする。設計一致の意味判断やGap分類をCheckerへ移さない。

```text
Architecture Definition          Quality Definition
        ARCH-ID                       QA-ID
           │                            │
           └──────────┬─────────────────┘
                      ▼
        40_Develop/<subsystem>/symbol.json
                      │
          ┌───────────┴───────────┐
          ▼                       ▼
 Implementation Symbol        Test Symbol
          ▲                       │
          └────── verifies ───────┘
                      │
                      ▼
             Global Symbol Graph
                      │
          ┌───────────┼───────────┐
          ▼           ▼           ▼
       Checker       MCP       Workbench
```

| 所有対象 | 責務 | 所有しないこと |
|---|---|---|
| 共通Schema | Manifest、Symbol種別、Path、ARCH／QA／Local Test／`verifies`の構造 | ArchitectureやQualityの本文 |
| Subsystem-local `symbol.json` | 意味のある最小Owner単位とCanonical IDのRelation | 設計一致・検証合格の主張 |
| Symbol Discovery | `40_Develop`直下のSubsystemを列挙し、通常fileとRoot内Pathだけを受理。不正ManifestはGraphへ混入させない | Directory名の固定allowlist |
| Repository File Observer | Test Catalog、Quality Definition、Symbol Sourceの各Path要素と実体Pathを検査し、link／junction、Root外、観測不能を拒否 | 内容の意味評価 |
| Global Symbol Graph | ARCH→実装、QA→試験、試験→実装と各逆方向のIndex。構造Findingが1件でもあればGraphを発行しない | Reality Gapの意味分類 |
| Quality Local Item解決 | Test SymbolのLocal Test IDが、同じSymbolに結合したQA定義の検証項目に実在することを確認 | Test実装済み・Passの主張 |
| Test Catalog Adapter | Test SymbolのPathとOwnerがTest Catalogへexactに一度だけ登録されていることを確認 | Test CatalogをGraph Coreへ直接読ませること、試験結果の意味評価 |
| Source Header | 開発者・AIレビュー向けのNavigation Hint。Checkerの一律走査対象にはしない | Relationの正本、HeaderからCanonical Relationの逆生成、コード規約の合否判定 |

新Subsystemは`40_Develop/<subsystem>/symbol.json`を追加して参加する。Checker CoreへSubsystem名を追加しない。Implementation SymbolはARCH Relationだけを、Test SymbolはQA、Local Test、`verifies` Relationだけを所有し、設計と検証の責務を一つのSymbolへ混在させない。Symbol Pathは途中要素を含めてlink／junctionではない通常fileであり、実体PathもSubsystem内に留まる場合だけ受理する。Test SymbolはTest Catalog Adapterが返す登録集合へexact Pathと同一Ownerで接続する。`symbol.json`が存在しPathとIDが解決できることはRelationの構造成立だけを意味し、`Covered`、実装済み、試験済みまたは合格済みを意味しない。

本番実装を呼ばない合成環境の実証は、Test Symbolへ`verificationTarget: "environment"`を明示する。この場合もQA・Local Test・実Pathの関係を必須とし、`verifies`は空集合だけを許す。通常試験の`verifies`非空条件は維持し、環境実証を実装Symbol又は実装の意味Coverageへ加算しない。未知値、実装Symbolへの付与、架空の実装関係との併記は拒否する。

検証Tool自身の構築・判定・終了制御を検査するSuiteは、環境実証へ分類しない。検証Toolと用途限定判定fixtureを`kind: "verification-tool"`としてQA・Local Test・実Pathへ接続し、Suiteは非空の`verifies`で実際の対象Toolへ結合する。ToolのPathはPackage内の`scripts/`、`tests/fixtures/`、`tests/support/`または`tests/system/manual/`の通常fileだけを許す。言語や拡張子で参加条件を分けない。ARCH・意味実装・環境指定とTool自身の検証辺を禁止し、`verifies`は明示空配列とする。既存のPath実体観測、QA／Local解決、通常試験の参照条件を維持する。Tool宛て辺は実装検証Indexへ登録せず、Semantic CoverageもToolを実装や意味の検証証拠へ加算しない。ここで確認するのは検証手段の局所契約であり、本番Capabilityや実Native／OS動作の合格ではない。

試験台帳の構造は文書モデル、台帳・シンボルの照合、変更からの選定と段階計画はCheckerが担当する。試験の実行と結果の記録は別の操作であり、Checkerは行わない。[責務の接続](../verification-runner/01_Architecture.md#責務と配置)を参照する。

## Implementation Structure

| 観点 | 適用 | 判定理由 | 成立させる構造 | 局所責務・不変条件 | 失敗・変更時の影響 | Qualityへの導出キー |
|---|---|---|---|---|---|---|
| Variation | Required | この観点を成立させる構造と責務が存在するため。 | Qualityへの引渡しで責務差を別の設計項目として固定する。 | 具象差を一つの分岐へ畳まず、各導出キーの正常条件と反証条件を保つ。 | 新しい具象を追加した場合、対応する導出キーと利用側の再確認が必要になる。 | `checker.generic-core`<br>`checker.distribution-entry`<br>`checker.declared-derived-closure`<br>`checker.test-runner-lifecycle` |
| Common Contract | Required | この観点を成立させる構造と責務が存在するため。 | Rule、Profile、Repository観測および結果報告を、決定論的FindingとEffect 0の共通契約へ揃える。 | RuleはRepositoryを変更せず、対象、code、severityおよび理由を同じ結果境界へ返す。 | Rule追加が独自走査・独自結果・暗黙除外を持ち、検査母集団が分岐する。 | `checker.generic-core`<br>`checker.distribution-entry`<br>`checker.declared-derived-closure` |
| Creation／Selection | N/A | 本領域は独立した具象生成・選択責務を持たず、上位から固定入力を受ける。 | 本領域は独立した具象生成・選択責務を持たず、上位から固定入力を受ける。 | 生成・選択判断を本領域へ追加しない。 | 将来生成・選択責務を追加する場合に再評価する。 | N/A |
| State-dependent Behavior | Required | この観点を成立させる構造と責務が存在するため。 | 入力・処理中・完了・失敗・観測不能を区別して振る舞いを決める。 | 状態を空値や成功へ畳まず、同じIdentityで終了条件まで追跡する。 | 状態追加・統合はRecoveryと観測契約へ波及する。 | `checker.generic-core` |
| Composition／Recursion | Required | この観点を成立させる構造と責務が存在するため。 | 複数の局所責務を公開結果へ合成し、部分成立と全体成立を分ける。 | 各局所結果を保持し、必要な全要素が揃うまで上位完成を表示しない。 | 構成要素の追加時は完成条件と全Consumerを再確認する。 | `checker.generic-core`<br>`checker.distribution-entry`<br>`checker.declared-derived-closure`<br>`checker.test-runner-lifecycle` |
| Lifecycle Ownership | Required | この観点を成立させる構造と責務が存在するため。 | Process、Handle、一時物、秘密または公開SnapshotのOwnerと終了条件を固定する。 | 成功・失敗・取消の全経路で資源回収または同一Identityの回復義務を残す。 | Owner変更は取消、Recovery、終了後条件へ波及する。 | `checker.test-runner-lifecycle` |
| External Boundary | Required | この観点を成立させる構造と責務が存在するため。 | 外部境界ごとに要求、受理、Effect、結果搬送および終了後状態を分ける。 | 境界の成功を要求発行だけから推定せず、段階に応じた観測を必須にする。 | 境界変更は直接境界からSystem／E2Eまでの検証範囲へ波及する。 | `checker.test-runner-lifecycle` |

同じ責務へ二つ目の具象実装を追加する場合は、共通契約へ昇格するかを評価する。昇格しない場合は、同じ責務ではない、または局所分岐の方が単純で影響が小さい理由を記録する。特定のDesign Pattern名は必須にしない。

## 上流UI／SPEC Detailとの関係

通常本文は固定配置の`Areas/<領域>/area.md`、`Components/CMP-<6桁>/component.md`、`Visual/visual_baseline.md`、`05_SPEC/Details/BHV-<6桁>/behavior.md`を存在時だけ読む。完成Parseの既存局所Checklist診断を種類別code・失敗理由・相対位置へ変換する。直接の領域Directoryだけを列挙し、非対象配置やLinkを探索せず、不在を作成義務へ変換しない。既存の工程比較後へ追加し、短Cell例外後の先読みを行わない。ScreenはSPECの既存読取り位置で局所Issueを配送し、同じ部分モデルを関係比較へ渡す。

| Detail Source | UI／SPEC Definition | この領域が担当するSCR／PRT／Interaction／BHV | Relation状態 | 未解決Gap／戻し先 |
|---|---|---|---|---|
| [UI／SPEC Detail Architecture Traceability](../../08_UI_SPEC_Detail_Traceability.md) | ARCH-000001、ARCH-000002のSource Definition | 同Traceability表で上記ARCH-IDへ接続された全Detail ID | Covered | Detailの意味変更はUI／SPECへ、配置責務の変更は該当ARCH定義へ戻す |

担当Interaction Relation: `PRT-000001.spec-000001`、`PRT-000014.spec-000019`、`PRT-000018.spec-000023`

本領域は上記Relationの配置責務を局所所有する。Detailを新しい要求として解釈せず、対応ARCH-IDが所有する配置・境界・状態・観測の制約として実現する。

## 現行詳細と退役資料の観測

既存の詳細設計Mapの§2を現行領域、§5を非現行資料の正本とする。文書モデルの同じMapモデルをArchitecture・Quality・UI／SPEC後続対応の三Consumerが利用する。正しい表構造・区分・一意な登録が揃った非現行資料だけを完全詳細契約と現在の検証単位から外す。本文のRetired表示だけ、未知領域、Map欠測・不正・重複・現行との衝突では除外しない。

実Directory集合は現行と非現行を合わせた登録集合へ照合し、非現行でもDirectory・01文書の欠測と通常リンクの不正を検出する。独立した読取り位置は統合せず、非現行の過去Relationを現在のCoverageへ足さない。廃止した実装の上位ARCH義務は、現在Ownerの局所設計または未接続・Partial／OPENとして保持する。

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
