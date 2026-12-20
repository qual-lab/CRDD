# QA-000008 Runtime Dataと資源Lifecycleの検証定義

> [再編前のIA番号](../../../99_Roadmap/Changes/CHG-000083/ia-cutover.md)を使った旧引き渡し範囲。現行IAの同番号には対応しない。新しい定義での再分析・検証は未実施。

## 分割保存の観測・更新・回復

[分割保存の設計](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md#分割保存)に従い、検証済みリポジトリへの保存、確定版の置換、排他の解放、別プロセスからの回復を別々に確認する。履歴は照会用であり、回復・確定・再送の前提にしない。

| 検証する条件 | 現行の確認先 |
|---|---|
| Gitのない試験先でも実体を照合し、偽の基点・実体不明・途中の差替えでは書かない。利用側の名前付きの配置、任意のRoot構築と別領域への流用も照合する。 | [保存の基点](../../../40_Develop/execution-model/tests/integration/storage-repository.contract.test.ts) |
| 初回準備の同じ排他だけが競合する。プロセスを失った後は元の世代を確認できるまで妨げを保全し、解放未確認を成功にしない。 | [初回準備の排他](../../../40_Develop/execution-model/tests/integration/state-lock.contract.test.ts) |
| 新規受付と再入場で、確定済みの元Task・試行・待機行列を混同しない。処置前拒否、置換後の照合不明、権限失効、解放不明では、別対象を書き換えず必要な回復参照を保持する。 | [受付](../../../40_Develop/execution-model/tests/integration/work-admission.contract.test.ts)、[引渡しと終端](../../../40_Develop/execution-model/tests/integration/work-handoff.contract.test.ts)、[Host技術記録](../../../40_Develop/execution-model/tests/integration/split-host-record.contract.test.ts) |
| 修復・再起動では、同じ元版・回復参照・記録の実体だけを用い、処置の未発行と結果不明を区別する。保全した記録を新しい要求に流用しない。 | [分割修復](../../../40_Develop/coordinator/tests/integration/split-docker-repair.contract.test.ts)、[分割再起動の回復](../../../40_Develop/coordinator/tests/integration/docker-restart-recovery-storage.contract.test.ts) |

これらの試験で `RDL-IT-001`／`003`／`004` の配置・拒否・回復の一部を確認する。正式な検証義務やID、`RDL-ST-002` の終了後確認、`RDL-UT-005` の用途分類は維持する。過去の単一保存と一時操作の専用シナリオは、[当時の計画](../../../99_Roadmap/Changes/CHG-000082/coordinator-interface-redesign-plan.md#legacy-snapshot-storage)で追跡し、現行回帰の判定には使わない。

## 借用する作業領域とレビューの読取り

`RFD-IT-013` の[借用作業領域とレビューの試験](../../../40_Develop/coordinator/tests/integration/borrowed-workspace-review.contract.test.ts)で、次を確認する。

- 選択済みの作業領域と実体を照合する。対象の省略・不一致は、別の作業領域や自前の作業ツリーへの切替理由にしない。
- 開始前の未コミット変更とステージ済みの内容を保つ。レビューの準備・回収では元の本文を複製せず、Gitを起動してファイル一覧を作り直さない。配置確認に必要なGitの観測とは区別する。
- 認識済みの機密パス・本文をレビューに渡さない。大きな本文でも一律に複製したり、読めない本文を空として成功にしたりしない。是正後に再レビューするときは再び読取り範囲を確認する。
- マージ競合があっても、レビュー準備と回収でインデックス、HEAD、`MERGE_HEAD`、既存本文を変更しない。マージ、ステージ、コミット、リモート操作の契約はTask実行と分ける。

作業領域の明示破棄では処置対象と継続して保持する成果を区別し、観測不能や未確定の資源を時間だけで削除しない。未コミット変更を含めた破棄の表示と結果は[作業領域の現行設計](../../../06_Architecture/Details/coordinator/05_Workspace.md)に従う。

## 保存Consumer閉包試験のOwner

`RDL-IT-001`の利用側の閉包（複数モデル・Executor・Workbench・MCPの本番Sourceが固定所在を使い、raw Rootを構築しないこと）は、Checkerの検査から外した（D-R11。CheckerはCRDDのツール群に依存しない汎用の道具とする）。この保証は各パッケージが自身の試験で持つ。現在は保存の基点の試験だけが接続済みで、利用側ごとの閉包の試験は未実施である。

現在の閉包試験では、Coordinatorの実行用Host領域と実行モデルの一時領域を分ける。名前付き領域の準備は、Host作成OwnerのoperationsとAttempt保存Ownerのtmpを、それぞれ確定したRepository参照と対応付ける。operationsの利用元をHost作成・回復Ownerに限定し、領域の登録をraw Root構築の許可にしない。別Consumer・別領域・未登録領域・raw構築を負例で拒否する。

Host作成・回復とそのwx排他は名前付き所在から接続し、既存の正式ID・同じLock名と取得順を維持する。ERB-IT-003の限定試験で、正規Repository参照とOP ID、raw入力の発行0、Lock残存・通常解放、子Root存在・明示不存在・親欠測／不正を区別する。RDL-IT-001はResolverへの検証済み入力のrootと、返却した保存Rootの不正な利用を混同せず、返却Rootの直接利用・分割代入・親逆算を拒否する。

## 構成モデルの責務配置とManifest読取り — 2026-11-12

既存`RDL-UT-005`のManifest値検査、`RDL-IT-001`の固定config観測・保存・実体検査を構成モデルの15 Sourceへ対応付ける。`readRepositoryManifest`は従来のUTF-8置換復号後本文のHash、真正不存在、不正Schema、Symbolic Link・読取り中の差替え・close失敗を区別し、読取りで書込みを開始しないことを確認する。有効hardlink、不正byteの置換受理、BOM拒否、正常多byte、同本文へ復号される異byte列の同一Hashと、異本文の異Hashを対照する。保持設定はCoordinator／EIの値を読むだけで、履歴本文の保存Ownerを変更しない。

本番未接続の旧共有バックエンドの信頼ポリシー検査と専用2試験を撤去する。`RDL-UT-005`全体は退役せず、ManifestとAMの現役Path分類試験を維持する。AI選定に固有のJSON重複Key・data descriptor・Proxy／accessor拒否をManifestや保持設定へ横展開せず、両者の従来のJSON.parse条件を保持する。既存Schema・実体照合・Lock Identity・CAS・元Effect／回復参照は保持し、試験Pathの変更だけで既存の正式評価を成功へ変更しない。容量上限の再導入、全体回帰、実AI／Docker、過去保持物の操作は今回の検証に含めない。

## 検証報告の専用化 — 2026-11-12

検証報告の本文・確定記録・削除意図のバイト列・ハッシュ・実体照合、部分保存・観測不能・対象外の保全は、現用の手動検証器が使う報告操作の結合試験（`RDL-IT-001`）で確認する。削除時の四状態は同じ結合試験で実ファイルの処置・保全まで観測するため、内部関数だけを抜き出す重複試験は持たない。`RDL-UT-005` のリポジトリの基点や用途の分類は別の検証で維持する。共通ロックや本番の状態・判断の保存は実行モデルの既存試験が所有し、検証報告の成功で代用しない。

## Repository追加通信設定の読取り（2026-10-21）

`RDL-IT-001`の`network-policy.integration.test.ts`は公開Readerを検証済みRootと自己生成Fileへ接続し、親・File不存在だけの既定値、明示空、未Commitの現在値、深い不変Snapshot、別Repository非共有、重複／escape重複Key、型・件数・文字数・16KiB・UTF-8の境界を確認する。版の欄を含む旧形式は未知キーとして拒否する（D-R3）。File以外・hardlink・File／親Identity差・読取り不能・不在再確認前の出現はunavailableとし、値を返さない。read故障でも取得済みdescriptorを閉じる。設定の取得成功を追加通信の許可・実強制成立へ拡張しない。

同じ`RDL-IT-001`の`tool-settings.contract.test.ts`では、Coordinator設定とネットワーク方針へ呼出しスタックを超える深い入れ子（配列・Object・閉じない配列）の文書を書き、どちらの読取りも例外を漏らさず`blocked`を返し、Fileを変更しないことを確認する。

試験段階は相互に代替しない。実保存や代役の成功を、電源断・実Docker・実Provider・利用者受入の確認へ広げない。

成果物種別: Quality定義
Quality ID: `QA-000008`
検証目標: Repository-local `.crdd`とOS管理Runtime Rootにおける用途、Owner、耐久性、保持、清掃および回復を全Lifecycleで確認する
主な試験段階: Unit／Integration／System
状態: Canonical
維持責任者: Qual-Lab

## 1. 情報源と網羅条件

| Source ID | Obligation Key | 導出元 | 保持する固有条件 | 試験段階 | 対応Local Item |
|---|---|---|---|---|
| [REQ-000045](../../../01_Discovery/Definitions/REQ-000045/requirement.md) | `req-000045.qa-000008` | Requirement Definition（成立条件・失敗・検証意図） | リポジトリ内 .crddを検証済みリポジトリの基点フォルダ直下だけに作る。リポジトリ設定、耐久状態、回復情報、再生成可能tmpを区別する。リポジトリ横断の集約情報をリポジトリ内 基点フォルダへ混在させない。subdirectory起動、複数リポジトリ、追跡設定、一時物、回復残存を作り、書込み基点フォルダと分類を観測する | UT／IT／ST | `RDL-IT-001`、`RDL-ST-002`、`RDL-UT-005` |
| [REQ-000045](../../../01_Discovery/Definitions/REQ-000045/requirement.md) | `req-000045.qa-000008` | Requirement Definition（成立条件・失敗・検証意図） | 作成時に責任者、用途、保持、清掃、回復条件を記録する。成功、失敗、取消の全終了経路で残存と削除可否を判定する。参照中、由来不明、観測不能、回復途中を削除せず明示状態で返す。全終了経路、プロセス crash、清掃再入場、参照中、由来不明、期限超過を作り、残存、回復、最終不存在を観測する | IT／ST | `RDL-IT-003`、`RDL-ST-002` |
| [UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md) | `uc-000061.qa-000008` | UC Definition（利用者成果・重要場面・重要な失敗） | 保存場所の内部構造を推測せず、保持すべき状態と一時物を区別して安全に作業を継続・終了できる。重要場面「永続化または削除の直前」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。用途不明の書込み、名前や時間だけの削除および別リポジトリへの波及を反証する | IT／UAT | `RDL-IT-003`、`RDL-IT-004`、`RDL-UAT-006` |
| [UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md) | `uc-000060.qa-000008` | UC Definition（利用者成果・重要場面・重要な失敗） | 失敗後に残存の由来・影響・再入場先を理解し、必要な回復を行って不存在まで確認できる。重要場面「削除または回復を選ぶ場面」で、避ける失敗を利用者が正常状態や完了として誤認しない。入口、実装または利用主体が変わっても、この利用者成果の意味を維持する。清掃要求だけの完了表示、別処理の巻込みおよび不明状態での削除を反証する | IT／ST／UAT | `RDL-ST-002`、`RDL-IT-003`、`RDL-UAT-006` |
| [IA-000012](../../../03_IA/History/IA-000012/ia_definition.md) | `ia-000012.qa-000008` | IA Definition（情報・関係・状態・見つけ方） | 保存場所の内部構造を推測せず、保持すべき状態、一時物、回復義務を安全に扱う。UC-000061: 一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown）。UC-000060: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible） | IT／ST | `RDL-ST-002`、`RDL-IT-003`、`RDL-IT-001` |
| [UI-000003](../../../04_UI/Definitions/UI-000003/ui_definition.md) | `ui-000003.qa-000008` | UI Definition（認識・操作・Feedback・失敗表示） | 失敗後に同じ作用を重複させず、安全な回復方法を選べる。UC-000048: 再試行・回復・清掃の違いを理解する: 同じ外部作用（Effect）を再発行する直前: 外部作用（Effect）状態・回復対象の識別情報・終了条件を示す: 結果不明の処理を新規実行して外部作用（Effect）の二重実行を起こす。UC-000060: 残存資源の由来・保持・清掃・回復を理解する: 削除または回復を選ぶ場面: 残存・観測不能・不存在を区別する: 名前や経過時間だけで由来不明物を削除する。UC-000048／IA-000003: 失敗後の作用なし／作用済み／不明、回復要／不要: 失敗→作用状態→同じ依頼の結果→回復処置または再試行。UC-000060／IA-000003: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消。UC-000060／IA-000012: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認 | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-004` |
| [UI-000011](../../../04_UI/Definitions/UI-000011/ui_definition.md) | `ui-000011.qa-000008` | UI Definition（認識・操作・Feedback・失敗表示） | 必要な状態だけを保持し、不要になったデータを安全に清掃できる。UC-000061: 実行時データの所有場所と一連の状態変化を理解する: 永続化または削除の直前: 用途別領域とcleanup条件を明示する: subdirectoryや別基点フォルダへ同名データを作る。UC-000060: 残存資源の由来・保持・清掃・回復を理解する: 削除または回復を選ぶ場面: 残存・観測不能・不存在を区別する: 名前や経過時間だけで由来不明物を削除する。UC-000061／IA-000012: 一時（temporary）／保持必要（durable）／回復必要（recovery_required）／清掃可能（eligible_for_cleanup）／不明（unknown）: 作業→データ用途→保持判断→清掃→不存在確認。UC-000060／IA-000012: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復・清掃→不存在確認。UC-000060／IA-000003: 存在（present）／不存在（absent）／不明（unknown）、回復可能（recoverable）／清掃可能（cleanup_eligible）: 停止→残存観測→同一の回復対象識別子→回復処置・清掃→不存在確認→義務解消 | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-001` |
| [SPEC-000005](../../../05_SPEC/Definitions/SPEC-000005/spec_definition.md) | `spec-000005.qa-000008` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: 処置の発行だけで完了せず、終了後確認によって義務を解消する。境界: 対象Root／隣接Root、由来確定／不明、終了後確認済み／未確認を分ける。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0」と矛盾する結果を返さない。失敗: 由来不明、参照中、観測不能は削除せず、義務を保持する。副作用: 対象残存へのFilesystem Effectを発行する。対象外PathとProvider Effectは0。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | IT／ST | `RDL-IT-003`、`RDL-ST-002`、`RDL-IT-004` |
| [SPEC-000016](../../../05_SPEC/Definitions/SPEC-000016/spec_definition.md) | `spec-000016.qa-000008` | SPEC Definition（正常・境界・失敗・観測不能・副作用） | 正常: Repository-localとOS管理領域を混同せず、終了時に残存義務を確認できる。境界: Repository-local／OS管理Root、耐久／一時、参照中／清掃可能を分ける。失敗: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。観測不能: 不明を正常・不存在・完了へ丸めず、実際の副作用「許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する」と矛盾する結果を返さない。失敗: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。副作用: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。応答喪失またはEffect不明では同じ識別情報で再確認し、終了後確認まで回復義務を保持する | IT／ST | `RDL-IT-003`、`RDL-IT-001`、`RDL-ST-002` |
| [ARCH-000011](../../../06_Architecture/Definitions/ARCH-000011/architecture_definition.md) | `arch-000011.qa-000008` | Architecture Definition（責務・境界・状態・故障） | temporary／durable／recovery_required／cleanup／unknownを用途別に分ける。Repository-local情報を自Repoに集約し、共有Serverが所有する管理状態はOS管理Rootへ分離する。所有する責務: Repository-local .crddとOS管理Runtime Rootの用途、Owner、耐久性、保持、清掃。所有しない責務: 各Toolの業務データ意味、任意Pathへの書込み、由来不明残存の削除。主な外部境界: Filesystem、Repository Root、OS-managed Runtime Root。SPEC-000016: 用途不明の直下書込み、時間だけの削除、別Repositoryへの波及を拒否する。Effect: 許可領域への作成・publish・清掃Effectを発行し、終了後状態を再観測する。入力SPECが固有Recoveryを定義しない場合、Architectureから追加しない。結果には最後に確認できた状態、観測時点、不足および次の安全な行動を、入力契約が必要とする範囲で含める | IT | `RDL-IT-001`、`RDL-IT-003`、`RDL-IT-004` |
### Architecture詳細設計入力

| 詳細設計領域 | 受け取る成立条件 |
|---|---|
| [各モデルの保存配置](../../../06_Architecture/Details/execution-model/03_Repository_Storage.md) | Repository-local／OS管理Root、用途、保持、清掃、回復 |
| [semantic-coverage](../../../06_Architecture/Details/semantic-coverage/01_Architecture.md) | 生成BundleのRepository-local公開、置換、失敗時の一時物回収および再観測 |

| [configuration-model](../../../06_Architecture/Details/configuration-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |
| [execution-model](../../../06_Architecture/Details/execution-model/01_Architecture.md) | 現在の局所責務・正常／失敗・終了条件を統合表の導出キーとLocal Itemへ対応付ける。旧機構の過去Passを流用しない |
| [document-model](../../../06_Architecture/Details/document-model/01_Architecture.md) | Semantic出版の元対象・保存不明・一時物の終了と保持。活動CRUD・Context読取りとは観測を分ける |

退役領域の旧検証単位と保持義務は[統合表の処置](../../04_Quality_Integration.md#31-退役した設計単位の処置)に残す。現行詳細のCoverageへ混ぜず、上位の未接続を免除しない。

## 2. Lifecycle

```text
[検証済みRoot]
      ↓
[用途とAreaを選択]
      ↓
[書込み／公開]
      ↓
[保持・期限・参照を判定]
      ↓
[対象限定cleanupまたはRecovery]
      ↓
[不存在を再観測]
```

## 3. 試験段階と外部境界の適用

| 試験段階 | 適用 | 確認する範囲 | 外部境界の到達範囲 | 判断理由 |
| --- | --- | --- | --- | --- |
| UT | Required | Path分類、保持・清掃・回復判定 | N/A | Filesystem Effect前に分類規則を反証するため |
| IT | Required | Repository Root、Runtime Root、Filesystem、Recovery Storeの境界 | Related 2 Blocks | 作成から清掃・回復までを局所化するため |
| ST | Required | Tool実行から終了後の全Path不存在／保持まで | System/E2E | tmp作成成功だけでLifecycle完成にしないため |
| UAT | Conditional | 運用者が残存物と回復義務を判断する場面 | User Acceptance | 手動判断が必要な残存状態を対象にする場合に必要 |

### 条件区分の適用

| 条件区分 | 適用 | 対応Local Item | 判断理由 |
|---|---|---|---|
| 正常 | Required | RDL-IT-001 | 通常の成立経路を独立して確認する。 |
| 境界 | Required | RDL-UT-005、RDL-UAT-006、RDL-IT-007 | 値、Authority、情報、責務または利用者判断の境界を確認する。 |
| 準正常 | Required | RDL-ST-002 | 継続可能な分岐、保留、観測不能または診断状態を成功へ畳まない。 |
| 異常 | Required | RDL-IT-004 | 不正入力、故障または拒否経路を通常成功へ畳まない。 |
| 回復 | Required | RDL-IT-003 | 失敗・取消後に同じIdentityと義務で安全に再入場できることを確認する。 |

## 4. 検証項目

| Local ID | 条件区分 | 試験段階 | 試験種別 | 対象／境界 | 外部境界の段階 | 事前状態／入力 | 操作／刺激 | 観測 | Oracle | Evidence | 終了後条件 | 実行形態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `RDL-IT-001` | 正常 | IT | Filesystem／Placement | Repository Root・Runtime Root→Filesystem Writer | Adjacent 1 Block | 検証済みRepository Root、Repository-local耐久データ・tmp、OS管理横断Session | 各用途のデータを作成する | RDL-IT-001として、「各用途のデータを作成する」前後のRepository Root・Runtime Root→Filesystem Writerについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 用途に合う唯一のAreaとOwnerへ配置 | RDL-IT-001、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「用途に合う唯一のAreaとOwnerへ配置」および終了後条件「Root直下や別Repositoryに余分な物なし」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | Root直下や別Repositoryに余分な物なし | Automated |
| `RDL-ST-002` | 準正常 | ST | Lifecycle／Cleanup | Tool→保持判定→Filesystem cleanup→不存在観測 | System/E2E | 完了・取消・期限到達した対象、再生成可能tmp、引用・Recovery参照 | 保持要否を再観測し対象だけcleanupする | RDL-ST-002として、「保持要否を再観測し対象だけcleanupする」前後のTool→保持判定→Filesystem cleanup→不存在観測について、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 引用とRecovery義務を再観測し、対象だけcleanup | RDL-ST-002、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「引用とRecovery義務を再観測し、対象だけcleanup」および終了後条件「対象不存在と別所有物の非削除を確認」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 対象不存在と別所有物の非削除を確認 | Automated |
| `RDL-IT-003` | 回復 | IT | Safety／Recovery | Cleanup Planner→Filesystem Observer→Recovery Store | Related 2 Blocks | 由来不明、参照中、link・reparse、観測不能、競合Writerの各残存物 | 各残存物へcleanupを要求する | RDL-IT-003として、「各残存物へcleanupを要求する」前後のCleanup Planner→Filesystem Observer→Recovery Storeについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 経過時間や名前だけで削除せず、同じIdentityの回復義務を保持 | RDL-IT-003、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「経過時間や名前だけで削除せず、同じIdentityの回復義務を保持」および終了後条件「別候補／別Repository Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 別候補／別Repository Effect 0 | Automated |
| `RDL-IT-004` | 異常 | IT | Contract／Path Policy | Runtime Data API→Path Policy→Filesystem | Adjacent 1 Block | tmp内だけにある再開State、用途未登録Top-level作成要求 | tmpからの再開と未登録Pathへの書込みを要求する | RDL-IT-004として、「tmpからの再開と未登録Pathへの書込みを要求する」前後のRuntime Data API→Path Policy→Filesystemについて、Identity、phase／state遷移、結果field、Effect発行回数、資源残存数および失敗理由を記録する | 利用／作成を拒否し、正式Areaへの移行を案内 | RDL-IT-004、固定した改訂版・環境・入力Identity、phase／state遷移、結果field、Effect／資源件数、Oracle判定「利用／作成を拒否し、正式Areaへの移行を案内」および終了後条件「不正Pathへ新規Effect 0」を保存する。Secret、鍵bytes、passphrase、生Provider出力および絶対Pathは保存しない | 不正Pathへ新規Effect 0 | Automated |
| `RDL-UT-005` | 境界 | UT | Classification／Retention | Path分類、保持、清掃、回復判定規則 | N/A | durable、temporary、recovery_required、cleanup、unknownの各用途・状態 | 配置先、保持要否、清掃可否を判定する | RDL-UT-005として、「配置先、保持要否、清掃可否を判定する」前後のPath分類、保持、清掃、回復判定規則について、入力差分、判定結果、欠落・重複・不一致および理由codeを記録する | unknownをcleanup可能へ畳まず、用途ごとの唯一の処置を返す | RDL-UT-005、固定入力「durable、temporary、recovery_required、cleanup、unknownの各用途・状態」、観測した差分と理由code、Oracle判定「unknownをcleanup可能へ畳まず、用途ごとの唯一の処置を返す」および終了後条件「Filesystem Effect 0」を保存する | Filesystem Effect 0 | Automated |
| `RDL-UAT-006` | 境界 | UAT | Acceptance／Retention | 実行時データ・残存資源・回復義務→利用者判断 | User Acceptance | durable、temporary、recovery_required、cleanup_eligible、unknownを含む状態表示 | 利用者が保持、回復、清掃または保留を選ぶ | 表示された用途、由来、参照状態、不完全性および利用者判断を記録する | 内部配置を推測せず必要な状態を保持し、由来不明や観測不能を削除せず安全に終了できる | RDL-UAT-006の状態表示、利用者判断、清掃・回復結果および不存在確認 | 判断前にFilesystem Effect 0 | Manual |
| `RDL-IT-007` | 境界 | IT | Atomic Bundle Publication | Semantic Bundle Publisher→Filesystem | Direct Boundary | 完全Bundle、Root外、link、置換競合、部分書込み反例 | 一時fileから完全Bundleを原子的に公開する | Root、temp／final Path、byte数、置換結果、cleanupを記録する | Root内の完全Bundleだけが公開され失敗時に部分成果物を残さない | 入力Hash、Path分類、公開結果、cleanup、判定 | temp残存0、部分公開0 | Automated |

## 5. 評価とEvidence

Filesystem APIの成功または削除要求を終了根拠にしない。Passには、対象RootとIdentityの再観測、公開後byte、参照の不在、対象の不存在および別所有物の非削除が必要である。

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
| [SCR-000003／PRT-000003](../../../04_UI/Details/Areas/operation/SCR-000003/screen.md) | UI-000003 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [SCR-000011／PRT-000011](../../../04_UI/Details/Areas/configuration-trust/SCR-000011/screen.md) | UI-000011 | 情報、操作、Feedback、状態、失敗、Unknownおよび回復をScreen／Part境界で観測する | Mapped |
| [BHV-000005](../../../05_SPEC/Details/BHV-000005/behavior.md) | SPEC-000005 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |
| [BHV-000016](../../../05_SPEC/Details/BHV-000016/behavior.md) | SPEC-000016 | Trigger、Authority、Validation、State、Effect、Result、FailureおよびRecoveryをBehavior境界で観測する | Mapped |

担当Interaction Relation: `PRT-000003.spec-000005`、`PRT-000011.spec-000005`、`PRT-000011.spec-000016`

全数Coverageと試験段階の扱いは[UI／SPEC DetailのQuality分析](../../Analysis/Detail/quality_analysis.md)を中央統合投影とし、本定義は上記Relationの検証責務を局所所有する。

共通保存ReaderのFile ID表現は、Windowsの上位bit付き64bit値をlstat／fstat両側で同じ値へ正規化できること、POSIX負値・ゼロ・範囲外・型不正・link・dev／birthtime不正と別実体を拒否することを確認する。Domain Reader、VC配置観測、Coordinatorの三取得点、Orchestratorの保存・再読・開始前取消を接続し、Reader単体の成功だけから上位の完了を主張しない。履歴・保存済みIdentityの変換や安全条件の省略は行わない。

`RDL-IT-001`ではWorkspaceの名前付き領域とVC物理Ownerを照合し、上位による固定Path再構成、VC内の別用途raw Root、未知Consumerを拒否する。保護Mount先の観測は作成0、準備は空Directory一件だけ、既存内容の保持、File／link／観測不能時の変更0を確認する。raw Rootは公開せず、Git Worktree操作・新たな状態管理へ責務を広げない。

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
