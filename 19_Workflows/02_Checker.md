# Checkerを実行して結果を読む

## 3モデル分離の現在境界 — 2026-11-12

旧domain-modelのSourceは[文書モデル](../06_Architecture/Details/document-model/01_Architecture.md)・[実行モデル](../06_Architecture/Details/execution-model/01_Architecture.md)・[構成モデル](../06_Architecture/Details/configuration-model/01_Architecture.md)へ分離する。型を含むモデル間直接依存は0とし、既存Consumerが必要な値を明示投影する。保存Path・Schema・Lock・CAS・既存の失敗／回復契約は変更しない。旧Domain表記は内容に応じてこの3 Ownerへ対応し、共通Packageや互換Facadeを意味しない。移管は限定確認中であり、全体回帰・実AI・Docker・過去保持物の操作を今回の確認へ含めない。

## 現行検査と移行の境界

Checkerは現在のCRDD仕様を検査する。旧形式からの調査・移行は、フロントAIが[保守の移行条件](../19_Maintenance.md#34-essential-correction-and-compatibility-boundary)に従って実施する。旧形式の棚卸し・自動変換・互換受付をCheckerへ恒久保持しない。

フロントAIは旧成果物の意味と新Owner、利用側、停止・復旧条件を確認して移行し、その後に現在仕様のCheckerを実行する。Checker成功を旧成果物の移行完了証明にはしない。過去Evidenceは当時の記録として維持する。

公式リポジトリの試験台帳は改訂10から11へ同時に更新する。改訂10の互換読込みや自動移行はない。標準導入時にこの台帳を配布・必須化していなかった採用先に、一律の移行作業は発生しない。独自に改訂10の台帳を運用している場合だけ、所有者・実行条件・共有パスを改訂11で宣言し直すか、任意の機械照合を外す。

## 試験台帳と回帰計画

次は試験を起動せず、台帳検査または計画だけを表示する。

```powershell
node 40_Develop/checker/bin/checker.ts --test-catalog --root .
node 40_Develop/checker/bin/checker.ts --test-catalog --root . --base main
node 40_Develop/checker/bin/checker.ts --test-catalog --root . --changed 40_Develop/document-model/src/test-catalog/inspect.ts --levels unit,integration,system
```

`--changed`、`--base`、`--all`は互いに排他的である。引数不正64、台帳不整合1、Root・読取り・差分観測不能2、台帳検査／計画成功0を返す。成功0は試験Passではなく、常に試験未起動として扱う。手動UAT、外部AI、Windows固有Process制御、高負荷の必要条件を計画から確認し、実行許可がない操作は実行しない。PT／LTは全条件があっても計画のみである。

フロントAI／人間は計画の段階順に実施し、先行失敗時は後続を止め、実施済みと未実施を既存QAへ記録する。Checkerはこの起動・停止・結果収集を自動化しない。適用先は言語や環境に合う実行手段を使う。

試験台帳の形式は改訂11とする。[ひな型](../template/07_Quality/Registry/test-catalog.json)と[スキーマ](../template/tools/schemas/test-catalog-schema.json)を参照する。所有者のルート、実行環境、実行プロファイル、共有設定は台帳で宣言する。正規化したパスが共有設定または台帳そのものであれば、指定された試験段階の全件を選ぶ。台帳に未使用の実行環境がある場合の警告は、試験未起動や台帳不整合とは区別する。改訂10を互換読込みしない。

試験を追加・変更する所有者は、台帳と専用の実行段階を一緒に更新する。例えば、Windows固有の実プロセス制御を必要とする試験は、実行プロファイルを明示し、公式台帳と実行段階の接続を検証する。Checkerはソース本文から実行条件を推定しない。

CRDD公式Repositoryの開発に限り、各Packageの`npm run check`、`npm run test:run`等を使う。Owner全試験は選択範囲より広いため未許可試験を含めないことを確認する。Coordinator／Docker Isolationの通常とHost Windows入口を分ける。Platform AccessのRust確認は同Packageの`rust:check`、`test:rust:unit`、`test:rust:integration`に移した固定toolchain・明示targetを使う。WorkbenchのSTは`test:system`を通常ITと区別する。Checkerへ移した計画理解UATは人間参加のままで、自動Passにしない。npm成功や手動UATのskipを全体QA成立へ読み替えない。

状態: 現行の操作手順
担当責任者: Qual-Lab
最終更新日: 2026-08-31

## 通常の全体確認

検証済みNode.jsと対象リポジトリを使う。以下は公式CRDDリポジトリの実行例。採用先では、版を固定した完全なCRDDチェックアウトを`00_CRDD/`に置き、適用先のルートから`node 00_CRDD/template/tools/crdd-check.ts --root . --json --summary`を実行する。

新しいチェックアウトでは、実行前に同じチェックアウト内で依存を導入する。採用先のルートから導入する例は次のとおり。公式リポジトリを直接使う場合は `00_CRDD/` を外す。Checkerの通常利用に開発依存は不要で、自作依存は同じチェックアウトへリンクする。

```powershell
foreach ($package in @('lock', 'version-control', 'configuration-model', 'document-model', 'checker')) {
  npm --prefix "00_CRDD/40_Develop/$package" ci --omit=dev --install-links=false
  if ($LASTEXITCODE -ne 0) { throw "$package の依存を導入できませんでした" }
}
```

```powershell
& "C:\Program Files\nodejs\node.exe" "C:\project\CRDD\40_Develop\checker\bin\checker.ts" --root "C:\project\CRDD" --json --summary
```

`--root`を省略すると起動Directoryが対象になる。subdirectoryからの起動をRepository全体確認と誤認しない。通常Checkerは文書を書き換えず、Providerへ送信しない。

## 中間確認と参照調査

### Semanticの確認と明示保存

意味IR・Relation・Coverageの対象は実行側が明示する。`--architecture <subsystem>=<Root相対文書Path>`を一つ以上、`--quality <Root相対文書Path>`を必要なだけ指定する。Checkerは製品名・Architecture文書・QA IDを固定しない。Qualityを省略した場合はQuality入力0件であり、必要な検証関係がある場合のDomain診断を省略しない。対象不足や未指定を全体検査の成功へ読み替えない。

CRDD自身のCoordinatorと調停を、意味カバレッジの対応表を持つ品質定義と照合する例を示す。これは適用先製品の既定対象ではない。

```powershell
$semanticInputs = @('--architecture', 'coordinator=06_Architecture/Details/coordinator/01_Architecture.md', '--architecture', 'orchestrator=06_Architecture/Details/coordinator/04_Task_Detailed_Design.md')
$qualityIds = @('QA-000003', 'QA-000004', 'QA-000005', 'QA-000006')
foreach ($id in $qualityIds) { $semanticInputs += @('--quality', "07_Quality/Definitions/$id/quality_definition.md") }
node 40_Develop/checker/bin/checker.ts --semantic --root . @semanticInputs
```

`npm run semantic --prefix 40_Develop/checker -- <対象指定>`も同じ入口である。従来の対象指定なし呼出しは64となるため、フロントAI／人間が対象を確認して引数を更新する。互換用の製品固定fallbackは設けない。Root省略時だけ起動Directoryを含む最寄りの検証済みRepositoryを使い、通常文書検査の対象選択は変えない。

既定はJSON表示のみ。保存する場合だけ `--write --output <リポジトリ相対のJSONパス>` を指定する。既定の保存先はなく、対象リポジトリ自身の既存サブディレクトリを指定する。別のリポジトリ、意味カバレッジ以外の既存ファイルには書き込まない。保存形式は[Semantic Coverageスキーマ](../template/tools/schemas/semantic-coverage-pilot-schema.json)と[Semantic IRスキーマ](../template/tools/schemas/semantic-ir-pilot-schema.json)に従う。手動検証が未観測の場合は`manual_pending`であり、試験合格を意味しない。観測不能や入力不成立では書き込まない。成功0、検査不成立1、実行不能・保存失敗2、引数不正／Architecture未指定64を返す。

以下は通常文書検査（`--semantic`なし）にだけ適用する。

- 限定文書確認は`node 40_Develop/checker/bin/checker.ts --root . --scope 04_UI`のように指定する。直接の参照先・参照元が一段追加され、全体の構造等も検査されるが、全体確認の代替ではない。Semanticへ`--scope`を渡すと64となる。
- 文書の参照関係を調べる場合は、通常文書検査へ`--json --summary --references 04_UI/01_User_Interface.md`のようにRoot相対の対象を指定する。`--references`だけでは引数不足になる。
- 人間向けテキストは`--json`なし、指摘配列だけ必要なら`--json`単独を使う。範囲・未確認を引き渡す監査入力にはsummaryを使う。

## 結果から次へ

| 結果 | 次の操作 |
|---|---|
| exit 0 | warning、`unchecked`、範囲、発見方式も確認。専門品質や準拠の認定とはしない |
| exit 1 | 指摘の所有文書を修正し、同じ対象で再確認 |
| 引数拒否・exit 2 | 引数を直す。`--help`は現行未対応 |
| JSONが途中／例外／中断 | 完全な結果として採用しない。原因を確認して再実行 |

Gitを使えずFilesystem探索へ移った場合は理由と除外を読む。Root外、symbolic link／junction、Gitlinkまたは除外された対象を、リンク先が存在するだけで確認済みにしない。

通常のChange記録とWork Lifecycle Evidence内部のリンクはCheckerで検査する。本文を変更できない固定履歴の参照は、CRDD Official Current Profileが承認済み移行表を使って機械的に解決する。固定原文Identity、過去Git object、移行表およびRelease主張の真正性は、Checkerではなく対象を固定した独立監査で確認する。固定履歴の扱いを現行正本、案内、ひな型または改変可能なChange／Evidenceのリンク切れへ流用しない。

## 開発試験は別の操作

`40_Develop/checker`の型・命名・契約試験は通常Checkerとは別で、一時fixtureと子Processを使う。一時物はRepository-local `.crdd/tests/checker/<run-id>/`等の実行単位で所有し、子Processへ渡す場合もそのRunだけへ限定して終了後の不存在を確認する。OS全体の環境変数を変更しない。詳細は[設計](../06_Architecture/Details/checker/01_Architecture.md)と[コーディング規約](../06_Architecture/99_Coding_Standards.md)。

通常の全回帰は次の単一入口を使う。

```powershell
npm test --prefix 40_Develop/checker
```

この入口は`format:check`、`typecheck`、`lint`、Repository全体Checker、Checker試験本体の順にFail Fastで実行する。前段が失敗した場合、後段の試験本体は開始しない。`format:check`が失敗した場合だけ、差分を確認して`npm run format --prefix 40_Develop/checker`を明示実行し、同じ全回帰入口を最初から再実行する。原因確認のため`test:run`を直接使う場合は、同じ固定改訂版で静的段階が成功済みであることを前提とし、その結果だけを全回帰完了としない。
