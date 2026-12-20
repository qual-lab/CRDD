# CRDDの体験マップ

承認者: Qual-Lab
工程規則: [22_UX.md](../22_UX.md)

誰がどの仕事を担い、その結果を次の仕事にどう生かすか、共通して守る品質とともに示す。

---

## 製品全体の体験構造

### 仕事を始める・設計する

```text
UX-000101 必要な規則や根拠を読んで使う
  └─ 実行ツールが必要
      ↓
      UX-000117 実行基盤を導入・更新・回復する
      ↓
      使える版を確かめて元の仕事に戻る

UX-000103 長期の構想と採用済みの範囲を見直す
  └─ 課題や方針を見直す
      ↓
      UX-000102 課題を理解し解き方を決める
        └─ 設計中や実装後に判断の前提が変わる
            ↓
            UX-000104 確認して次の工程へ渡す
```

### 成果物を引き継ぐ・標準を保つ

```text
UX-000106 過去の判断と変更の根拠をたどる
  └─ 判断の見直しが必要
      ↓
      UX-000104 確認して次の工程へ渡す
      ↓
      反映結果と、次の担当が引き継げる範囲を確かめる

UX-000105 標準を変更・検証・公開する
  └─ 後で扱える仕事が残る
      ↓
      UX-000110 後回しにした仕事を拾い結果まで追う
      ↓
      元の変更に結果を返す
```

### プロジェクトを運営する

```text
UX-000112 複数プロジェクトを比較する
  ↓ 選んだ案件
UX-000108 プロジェクトの現在地を判断する
  ├─ 作業の差分を確認したい
  │   ↓
  │   UX-000107 リポジトリで日常作業を進める
  │
  ├─ 期限に間に合うか知りたい
  │   ↓
  │   UX-000109 期限を決めて日程の危うさを判断する
  │
  └─ 会議の宿題を確かめたい
      ↓
      UX-000111 会議を閉じ論点と宿題を引き継ぐ
      ↓
      進み具合を案件の判断に戻す
```

### 仕事を委ねる・共有する

```text
UX-000114 対話と構築を往復する
  ├─ 人の判断が必要になる
  │   ↓
  │   UX-000113 人が必要な判断を行う
  │   ↓
  │   決定を同じ依頼に返す
  │
  └─ 共有環境で応答が途切れる
      ↓
      UX-000115 リモートで情報と結果へ戻る
      ↓
      同じ依頼で進み具合と確認結果を確かめる

UX-000116 共有環境を利用できる状態に保つ
  ↓ 本人が使える範囲
UX-000115 リモートで情報と結果へ戻る
```

### 実行を支える

```text
UX-000118 実行の事実を記録して結果を確かめる
  ↓ 同じ条件で比べられる記録
UX-000119 実行結果を比べて運用を見直す
  └─ 構成を見直す
      ↓
      UX-000117 実行基盤を導入・更新・回復する
      ↓
      使える構成と再開できる仕事を確かめる
```

### 情報を外部とやり取りする

```text
UX-000121 外部情報を送受信する
  └─ 利用許可の見直しが必要
      ↓
      UX-000120 データとAIの使われ方を確かめて許可を見直す
      ↓
      同じ送り先・情報で送信の可否を確かめ直す

UX-000123 外から報告し対応の結果を受け取る
  └─ 公開後の反応としても扱える
      ↓ 許された範囲
      UX-000122 外に伝えて反応を次の検討に戻す
        └─ 課題を調べ直す
            ↓
            UX-000102 課題を理解し解き方を決める
```

---

## 利用者像ごとの主な体験

| 利用者像 | 目的別の流れ |
|---|---|
| [CRDDの初回利用者](02_Personas.md#persona-first-use) | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md)<br>[UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md)<br>[UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) |
| [ローカル開発者](02_Personas.md#persona-local-work) | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md)<br>[UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md)<br>[UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) |
| [共有環境の利用者](02_Personas.md#persona-shared-user) | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md)<br>[UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md)<br>[UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md)<br>[UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) |
| [成果物の読者・引継ぎ担当](02_Personas.md#persona-handoff) | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md)<br>[UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) |
| [設計担当](02_Personas.md#persona-design) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md)<br>[UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) |
| [プロダクト企画担当](02_Personas.md#persona-product-planning) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000103：長期の構想と採用済みの範囲を見直す](Definitions/UX-000103/ux_definition.md) |
| [検証担当](02_Personas.md#persona-verification) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) |
| [品質判断担当](02_Personas.md#persona-evidence-decision) | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md)<br>[UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) |
| [AIへの作業依頼者](02_Personas.md#persona-delegation) | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md)<br>[UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md)<br>[UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md)<br>[UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) |
| [プロジェクト運営担当](02_Personas.md#persona-project) | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md)<br>[UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md)<br>[UX-000110：後回しにした仕事を拾い結果まで追う](Definitions/UX-000110/ux_definition.md)<br>[UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) |
| [複数案件の確認担当](02_Personas.md#persona-portfolio) | [UX-000112：複数プロジェクトを比較する](Definitions/UX-000112/ux_definition.md) |
| [実行環境の運用担当](02_Personas.md#persona-runtime) | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md)<br>[UX-000119：実行結果を比べて運用を見直す](Definitions/UX-000119/ux_definition.md) |
| [共有環境の管理担当](02_Personas.md#persona-shared-management) | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) |
| [発信・反応分析の担当](02_Personas.md#persona-publication) | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) |
| [実行記録を組み込む担当](02_Personas.md#persona-execution-recording) | [UX-000118：実行の事実を記録して結果を確かめる](Definitions/UX-000118/ux_definition.md) |
| [外部の報告者](02_Personas.md#persona-external-reporter) | [UX-000123：外から報告し対応の結果を受け取る](Definitions/UX-000123/ux_definition.md) |

---

## 利用チャネルの全体像

| 利用チャネル | 主な用途 | 該当Journey | 根拠となるUC定義 |
|---|---|---|---|
| 規則文書・成果物の直接閲覧／AIを介した参照 | 自分の仕事に適用する規則と手順を確かめる | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000001：小さな着手で今ある前提と次に調べることを知る](Definitions/UC-000001/uc_definition.md)<br>[UC-000002：今有効な正本を一意に見つけて使う](Definitions/UC-000002/uc_definition.md) |
| 工程概要・個別成果物の直接閲覧／AIを介した確認 | 工程の決定と根拠を照合し、前提が変われば新しい根拠を元の判断に返す | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000014：工程の今の決定と未解決の点を把握する](Definitions/UC-000014/uc_definition.md)<br>[UC-000015：引き渡された根拠で次工程へ進むか判断する](Definitions/UC-000015/uc_definition.md)<br>[UC-000013：下流で分かったことを判断の持ち主へ戻す](Definitions/UC-000013/uc_definition.md) |
| リポジトリの文書・記録を直接読む | 外部ツールなしで対象版の品質判断をたどる | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000022：今の版の品質と未確認の範囲を判断する](Definitions/UC-000022/uc_definition.md) |
| 判断・変更記録の直接閲覧／AIへの引き継ぎ | 以前の判断と今も有効な判断を照合する | [UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) | [UC-000023：作業・変更・根拠・品質を迷わず辿る](Definitions/UC-000023/uc_definition.md)<br>[UC-000025：過去の推論情報と現在値を区別する](Definitions/UC-000025/uc_definition.md) |
| 記録を直接読む／AIに尋ねる | 同じ案件の状況を根拠と照らし、後から読み返す | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000030：プロジェクトの現在地を根拠と不完全性付きで理解する](Definitions/UC-000030/uc_definition.md) |
| 手元から使える標準ツール・AI | 共有環境が使えなくても作業を続ける | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000026：リポジトリ単独で日常作業を続ける](Definitions/UC-000026/uc_definition.md) |
| 専用の操作画面／AIやAIのツール（MCP）・エディター・Gitツール | 案件の状況から変更箇所へ進む。画面を使わなくても同じ作業に戻れる | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md)<br>[UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000027：作業の目的を確かめて手元の差分を扱う](Definitions/UC-000027/uc_definition.md)<br>[UC-000028：入口を変えても同じ仕事を続ける](Definitions/UC-000028/uc_definition.md) |
| 画面／AIのツール（MCP）／他のアプリ・スクリプト（HTTP API） | 会議記録・論点を登録・編集・削除・一覧・取得する | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000028：入口を変えても同じ仕事を続ける](Definitions/UC-000028/uc_definition.md)<br>[UC-000035：会議記録と論点を登録し履歴を保って更新する](Definitions/UC-000035/uc_definition.md)<br>[UC-000036：会議当時の決定と現在の宿題を照合する](Definitions/UC-000036/uc_definition.md)<br>[UC-000038：誤登録の影響を確認して削除する](Definitions/UC-000038/uc_definition.md) |
| 普段使うAI | 複数のAIを編成せずに直接仕事を頼む | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000040：委任範囲と権限を理解して任せる](Definitions/UC-000040/uc_definition.md) |
| チャットAI | 相談から作業を開始し、照会や取消を行う。途切れても元の依頼を確かめる | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md)<br>[UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000044：必要な情報を渡し結果を同じ仕事へ戻す](Definitions/UC-000044/uc_definition.md)<br>[UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| 共有の操作画面／AIのツール（共有MCP） | 今許されている対象と操作を確かめ、切断後も同じ依頼を照会する | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000050：許可されたリポジトリだけを共有Serverで利用する](Definitions/UC-000050/uc_definition.md)<br>[UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| 取り込んだ版の標準ツール／実行環境の管理・診断手段 | 対応するツールを選び、停止時に影響と再開の可否を確かめ、残った資源を片付ける | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000055：仕事に必要な標準ツールを迷わず選ぶ](Definitions/UC-000055/uc_definition.md)<br>[UC-000059：故障した境界と影響範囲を理解する](Definitions/UC-000059/uc_definition.md)<br>[UC-000061：実行時データを安全に保持・清掃する](Definitions/UC-000061/uc_definition.md)<br>[UC-000060：残存資源を安全に回復・清掃する](Definitions/UC-000060/uc_definition.md) |
| 実行を記録するアプリやツール | 結果が不明なときも元の実行の記録を照合する | [UX-000118：実行の事実を記録して結果を確かめる](Definitions/UX-000118/ux_definition.md) | [UC-000062：実行事実を安全に記録して結果を確かめる](Definitions/UC-000062/uc_definition.md) |
| 対話するAI | 同じ実行記録を比較し、改善案を検討する | [UX-000119：実行結果を比べて運用を見直す](Definitions/UX-000119/ux_definition.md) | [UC-000063：実行事実を根拠付きで振り返る](Definitions/UC-000063/uc_definition.md) |
| 外部からの報告窓口 | 報告を送り、対応と理由を受け取る | [UX-000123：外から報告し対応の結果を受け取る](Definitions/UX-000123/ux_definition.md) | [UC-000072：問題や提案を報告し、元の報告への回答を確かめる](Definitions/UC-000072/uc_definition.md)<br>[UC-000073：外からの報告を受け取り、対応と理由を返す](Definitions/UC-000073/uc_definition.md) |

「限定なし」でも、個別の流れに示した確認や判断は必要になる。
どの手段でも全操作ができるという意味ではない。

---

## 共通して守る体験品質

| 品質 | 利用者にとっての目安 | 反例 |
|---|---|---|
| 分かりやすさ | 能力・予備知識・端末が違っても必要な根拠と次の行動にたどり着け、その違いだけで判断や成果に不必要な差が生じない | 色や専門用語だけで失敗を知らせる |
| 作業の負担 | 探し直しや転記が減り、次の担当も同じ説明を一から聞かずに済む | 候補の確認が直接編集より重い |
| 判断の根拠 | 元の記録の版や時点に戻れ、事実、推測、提案、人の決定を見分けられる | 公式の表示だけで発行元も信頼できると思い込む |
| 情報の不足 | 古さ、欠測、制限、食い違いに気づき、今ある材料で判断できるか分かる | 測っていない値をゼロと読む |
| 対象の確かさ | 名前が似ていても、選んだ対象と実際の反映先を取り違えない | 別の仕事の結果を引き継ぐ |
| 自分で決められる範囲 | 任せた範囲が分かり、自分の判断で保留・拒否・訂正を選べる | 接続しただけで送信を許したことになる |
| 同意と回復 | 委任や自動処理の範囲を見直せ、停止や回復の選択で不利益や焦りをあおられない | 警告で一つの選択だけを強いる |
| 判断のしやすさ | 色や一度の通知、本人の記憶だけに頼らず、判断待ちの理由と選べる行動を確かめ直せる | 通知を逃すと仕事を再開できない |
| 進み具合 | ログを読み比べずに進行中・判断待ち・状況不明を見分け、何を待ち、誰が照会や停止をできるか分かる | 止まった作業が進んで見える |
| 比較の目的 | 仕事の条件の違いを基に改善を考えられる | 時間や費用の差で個人を監視・評価する |
| 中断からの復帰 | 同じ仕事に戻り、実際に反映されたこと、反映されなかったこと、まだ分からないことを踏まえて次の行動を選べる | 応答がないだけで未実行とみなし、同じ依頼を作り直す |
| 仕事の継続 | 一部が使えなくても、影響を受けない仕事は続けられる | 共有環境の停止で手元の作業まで止まる |
| 表現の一貫性 | [共通のデザイン方針](../17_Communication.md#5-design-direction)を基に、製品内と外向けの表現で、相手に合わせた違いと意図しない食い違いを見分けられる | 画面で重要な注意を目立たせる方針に変えたのに、案内資料では軽い補足に見える |
| 操作の一貫性 | 同じ入力・状態・権限なら、手段を替えても許可の条件、拒否・取消・一部成功の意味、反映先が変わらない | 手段ごとに別の記録が確定する、どの手段でも内部の通知を解読しないと結果が分からない、結果と無関係な管理通知まで届く |
| 更新後の継続 | 内部の作りだけが変わっても、使えていた機能と公開済みの結果を同じ意味で使える | 同じ結果が更新後だけ別の意味で扱われる |

---

## 体験品質が両立しない場合の優先判断

| 迷う場面 | 何を優先するか |
|---|---|
| 要点を短く伝えたい | 何をどこまで確かめたか、制限や結論を変え得る不足・古さ・食い違いを要約に残し、詳しい根拠へ戻れるようにする |
| 複数の記録を一つの案件として見渡したい | 情報源と確認できた範囲を区別し、見せられない対象は存在や件数も明かさない |
| 確認の手間を減らしたい | 許可済みの範囲では同じ判断を求め直さず、範囲を越えるときや新たなリスクを引き受けるときは、先に人の判断を求める |
| 急いで次の仕事に進みたい | 受付だけで完了とせず、結果が分からないときは、やり直す前に元の依頼で何が反映されたかを確かめる |
| 使える環境を増やしたい | 版名だけで決めず、選んだ版と実行環境が合わない場合も、合うか確かめられない場合も始めない |
| 操作方法をそろえたい | 必須の操作はどの指定手段からも行え、提供側の都合だけで手段を絞らない。通常管理では本人の明示確認と現在の管理権限を優先し、初回設定や回復の条件と混同しない |

---

## Checklist

- [x] 利用者像と採用要求の両方から、目的や結果が異なる仕事を拾った
- [x] 利用者像から流れに進め、採用したUC定義と各段階の対応を双方向で確かめた
- [x] 全体図から、流れのつながりと受け渡す結果が分かる
- [x] 利用チャネルの使い分けを、該当する流れとUC定義に照らした
- [x] 手段が変わっても必要な操作と判断が失われないことを確かめた
- [x] 共通の品質をUC定義の成立条件と検証意図から導き、反例を示した
- [x] 品質が両立しないときの優先判断を具体的な場面で確かめた
- [x] 個別の手順や台帳を写さず、未確認の条件を承認済みとしていない
