# CRDDの体験マップ

> [13件の改訂範囲と判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：2026-12-21、Qual-Labが対象の改訂を採用し、IAへの移行を承認。

> [UX改訂版 8acc49e64957](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)：Qual-Labが利用区分を含めて採用し、IAへの移行を承認。
> 共有環境の通常運用を含む[UX改訂版](01_User_Experience.md)を採用し、IAへの移行を承認。

> [経路を補った改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、IAへの通常移行を承認。

> [利用経路の改定版 1f0b9ef5093e](../99_Roadmap/Changes/CHG-000083/change.md#channel-ux-ia)：Qual-Labが採用し、IAへの移行を承認。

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
  ├─ 管理継続・失効・再確立・利用終了 → 経路ごとの反映と残る責任を確認
  ├─ 移行 → UX-000117で稼働を確認し、同じ仕事を再開できる範囲を判断
  ├─ 廃止 → UX-000117で停止し、UX-000116で引き渡した記録から結果を確認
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

共有環境の日常運用（UX-000117）
  ├─ 設定済みの環境を起動する → 使える範囲を確認する
  ├─ 状態だけ確かめる → ここで終了、または調査を依頼する
  └─ 停止の影響を調べる → 延期、または停止後の結果と残る処置を確かめる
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
| [共有環境の利用者](02_Personas.md#persona-shared-user) | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md)<br>[UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md)<br>[UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md)<br>[UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md)<br>[UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) |
| [成果物の読者・引継ぎ担当](02_Personas.md#persona-handoff) | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md)<br>[UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) |
| [設計担当](02_Personas.md#persona-design) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md)<br>[UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) |
| [プロダクト企画担当](02_Personas.md#persona-product-planning) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000103：長期の構想と採用済みの範囲を見直す](Definitions/UX-000103/ux_definition.md) |
| [検証担当](02_Personas.md#persona-verification) | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md)<br>[UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) |
| [品質判断担当](02_Personas.md#persona-evidence-decision) | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md)<br>[UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md)<br>[UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) |
| [AIへの作業依頼者](02_Personas.md#persona-delegation) | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md)<br>[UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md)<br>[UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md)<br>[UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) |
| [プロジェクト運営担当](02_Personas.md#persona-project) | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md)<br>[UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md)<br>[UX-000110：後回しにした仕事を拾い結果まで追う](Definitions/UX-000110/ux_definition.md)<br>[UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md)<br>[UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) |
| [複数案件の確認担当](02_Personas.md#persona-portfolio) | [UX-000112：複数プロジェクトを比較する](Definitions/UX-000112/ux_definition.md) |
| [実行環境の運用担当](02_Personas.md#persona-runtime) | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md)<br>[UX-000119：実行結果を比べて運用を見直す](Definitions/UX-000119/ux_definition.md)<br>[UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) |
| [共有環境の管理担当](02_Personas.md#persona-shared-management) | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md)<br>[UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) |
| [発信・反応分析の担当](02_Personas.md#persona-publication) | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) |
| [実行記録を組み込む担当](02_Personas.md#persona-execution-recording) | [UX-000118：実行の事実を記録して結果を確かめる](Definitions/UX-000118/ux_definition.md) |
| [外部の報告者](02_Personas.md#persona-external-reporter) | [UX-000123：外から報告し対応の結果を受け取る](Definitions/UX-000123/ux_definition.md) |

---

## 利用チャネルの全体像

[区分の索引](01_User_Experience.md#利用区分の索引)から同じ経路の条件を確認できる。区分キーと右の段階キーは別。方式指定なしの行は個々の方式の提供義務ではない。

「UX提供案」は要求で手段を限定しなかった操作についてUXで選んだ経路を表す。宿題の依頼者による閲覧・確認の記入（組C・D）と基準版で補った段階も採用し、IAへの移行を承認した。見送り・要検討は含めず、利用者に全経路の併用を求めない。

| 利用チャネル | 主な用途 | 該当Journey | 根拠となるUC定義 |
|---|---|---|---|
| [CH-000001 規則](Definitions/CH-000001/channel_definition.md) | K001 現行の規則を特定する | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000002：今有効な正本を一意に見つけて使う](Definitions/UC-000002/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 現行の規則を特定する | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000002：今有効な正本を一意に見つけて使う](Definitions/UC-000002/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 見出しと具体例を読む | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000003：物語と構造から文書の意味を理解する](Definitions/UC-000003/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K003 規則を開くかAIに手掛かりを尋ねる | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000001：小さな着手で今ある前提と次に調べることを知る](Definitions/UC-000001/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001 工程の現在地を読む・尋ねる | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000014：工程の今の決定と未解決の点を把握する](Definitions/UC-000014/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K004・K007 移行の根拠を照合する | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000015：引き渡された根拠で次工程へ進むか判断する](Definitions/UC-000015/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K011 根拠を上流へ差し戻す | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000013：下流で分かったことを判断の持ち主へ戻す](Definitions/UC-000013/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K004 根拠を上流へ差し戻す | [UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) | [UC-000013：下流で分かったことを判断の持ち主へ戻す](Definitions/UC-000013/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 規則を改定対象として見直す | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000019：変更の影響に応じて確認と進め方を選ぶ](Definitions/UC-000019/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K006・K008 検証結果を読み直す | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000022：今の版の品質と未確認の範囲を判断する](Definitions/UC-000022/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K003 作業記録から変更理由をたどる | [UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) | [UC-000023：作業・変更・根拠・品質を迷わず辿る](Definitions/UC-000023/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002・K003 以前の推論を次の仕事へ渡す | [UX-000106：過去の判断と変更の根拠をたどる](Definitions/UX-000106/ux_definition.md) | [UC-000025：過去の推論情報と現在値を区別する](Definitions/UC-000025/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K005 共有環境なしで対象を開く | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000026：リポジトリ単独で日常作業を続ける](Definitions/UC-000026/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K002・K003・K005 案件の現況を把握する | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000030：プロジェクトの現在地を根拠と不完全性付きで理解する](Definitions/UC-000030/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K003・K008・K009 UX提供案：当初の問題と実績を読み比べ、未解消の点を残す | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000005：作ったことと問題を解いたことを分けて判断する](Definitions/UC-000005/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K004 UX提供案：構想と採用済みの範囲を記録で照合する | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000006：長期の構想と採用済みの仕事を区別する](Definitions/UC-000006/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002・K003 UX提供案：構想と採用済みの範囲を記録で照合する | [UX-000103：長期の構想と採用済みの範囲を見直す](Definitions/UX-000103/ux_definition.md) | [UC-000006：長期の構想と採用済みの仕事を区別する](Definitions/UC-000006/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K007 UX提供案：比較条件と選んだ体験の理由を引き渡す | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000007：現状の仕事と比べて選ぶ体験を決める](Definitions/UC-000007/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005 UX提供案：定義と関係図で情報の意味を突き合わせる | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000008：判断に必要な情報の意味と関係を整理する](Definitions/UC-000008/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005 UX提供案：成功・失敗・取消の例を仕様と照らす | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000009：使う側が頼れる振る舞いを例と反例から決める](Definitions/UC-000009/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K006 UX提供案：見本と比較条件を読み、設計意図との差を記す | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000010：実装前に同じ利用条件で見本を比較して選ぶ](Definitions/UC-000010/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 UX提供案：見本と比較条件を読み、設計意図との差を記す | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) | [UC-000010：実装前に同じ利用条件で見本を比較して選ぶ](Definitions/UC-000010/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K007 UX提供案：選んだ案と出典・残る疑問を記録する | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000011：専門的な選択肢を根拠と不確かさ付きで判断する](Definitions/UC-000011/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K008・K009 UX提供案：見本と実装の版を照合し、差を担当者に返す | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000012：実装した画面と選んだ見本の違いを確かめる](Definitions/UC-000012/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005・K010 UX提供案：作成者とは独立に対象版を読み、指摘を返す | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000016：作り手と異なる視点で結論の妥当性を確かめる](Definitions/UC-000016/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K006・K010 UX提供案：同じ版の全結果と是正後の確認を照合する | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000017：監査・是正・判断を一つの改訂版で閉じる](Definitions/UC-000017/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005・K007 UX提供案：同じ版の全結果と是正後の確認を照合する | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000017：監査・是正・判断を一つの改訂版で閉じる](Definitions/UC-000017/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K008・K009 UX提供案：正式な成果物から引き渡し範囲を確認する | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000018：前の工程の意図と根拠を引き継いで仕事を始める](Definitions/UC-000018/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K003 UX提供案：検査結果と確認できなかった範囲を読む | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000020：意味レビューへ集中できる事前確認](Definitions/UC-000020/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K004・K005 UX提供案：試験の根拠を読み、追加で確かめる範囲を選ぶ | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000021：試験層と現在の保証範囲を理解して選ぶ](Definitions/UC-000021/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K009 UX提供案：保留理由を記し、元の記録に結果を反映する | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000024：後回しにした仕事を拾い上げて結果まで追う](Definitions/UC-000024/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002・K004 UX提供案：保留理由を記し、元の記録に結果を反映する | [UX-000110：後回しにした仕事を拾い結果まで追う](Definitions/UX-000110/ux_definition.md) | [UC-000024：後回しにした仕事を拾い上げて結果まで追う](Definitions/UC-000024/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 UX提供案：期限を置くかどうかの決定と根拠を記す | [UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md) | [UC-000032：版や作業の期限を置くか決める](Definitions/UC-000032/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K004・K006 UX提供案：会議当時の根拠と決定の反映先を照合する | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000034：会議の決定候補を整理し、採否と行き先を決める](Definitions/UC-000034/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K008 UX提供案：元の約束に結び付けて進捗を記す | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000037：宿題を引き受けて進み具合を報告する](Definitions/UC-000037/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K004 UX提供案：元の根拠を確認し、比較時点と結果を資料に残す | [UX-000112：複数プロジェクトを比較する](Definitions/UX-000112/ux_definition.md) | [UC-000039：複数プロジェクトを根拠付きで比較する](Definitions/UC-000039/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K007 UX提供案：完了報告と検証根拠を読み返す | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000047：AIの「完了」の報告をそのまま判断に使う](Definitions/UC-000047/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K002 UX提供案：固定版の案内で使えるツールと起動方法を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000055：仕事に必要な標準ツールを迷わず選ぶ](Definitions/UC-000055/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K001・K003・K004 UX提供案：候補の変更点と利用条件を読み、有効化の判断を記す | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000056：候補の版を評価し、有効にするか決める](Definitions/UC-000056/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005 UX提供案：更新前の版と復旧条件を読み返す | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000058：更新に失敗した環境を以前の版に戻す](Definitions/UC-000058/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K011・K014 UX提供案：残った資源と回復結果を記録で照合する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000060：残存資源を安全に回復・清掃する](Definitions/UC-000060/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K012 UX提供案：保持の根拠と清掃対象を読み分ける | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000061：実行時データを安全に保持・清掃する](Definitions/UC-000061/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K002 UX提供案：利用条件の原文と説明時の範囲を読み直す | [UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) | [UC-000064：今のデータの使われ方とAIの動きを確認する](Definitions/UC-000064/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K003 UX提供案：本人に開示できる依頼の控えと受付範囲を読む | [UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) | [UC-000065：自分の情報の訂正や削除を依頼する](Definitions/UC-000065/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K005・K006 UX提供案：出所と利用条件を読み、採否の理由を記す | [UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) | [UC-000068：外部から得た情報を確かめ、採否を決める](Definitions/UC-000068/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K016 UX提供案：画面を開けないときに利用案内で次の確認先を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000002 成果物・記録](Definitions/CH-000002/channel_definition.md) | K016 UX提供案：廃止後に引き渡された結果を確認する | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000082：共有環境を廃止し、残る責任の引き渡しを確かめる](Definitions/UC-000082/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K003 規則を開くかAIに手掛かりを尋ねる | [UX-000101：必要な規則や根拠を読んで使う](Definitions/UX-000101/ux_definition.md) | [UC-000001：小さな着手で今ある前提と次に調べることを知る](Definitions/UC-000001/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001 工程の現在地を読む・尋ねる | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000014：工程の今の決定と未解決の点を把握する](Definitions/UC-000014/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K004・K007 移行の根拠を照合する | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000015：引き渡された根拠で次工程へ進むか判断する](Definitions/UC-000015/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002・K003・K004 画面外で同じ記録と公開済み機能を使う | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000027：作業の目的を確かめて手元の差分を扱う](Definitions/UC-000027/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K006 画面外で同じ記録と公開済み機能を使う | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000029：確定した変更を指定した共有先へ送る](Definitions/UC-000029/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001・K002・K003・K005 案件の現況を把握する | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000030：プロジェクトの現在地を根拠と不完全性付きで理解する](Definitions/UC-000030/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001 AIに直接依頼する | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000040：委任範囲と権限を理解して任せる](Definitions/UC-000040/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002・K005・K007・K010 会話から作業を開始・照会・取消する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000044：必要な情報を渡し結果を同じ仕事へ戻す](Definitions/UC-000044/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K011 切断した依頼を照会する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K004 会話から作業を開始・照会・取消する | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000044：必要な情報を渡し結果を同じ仕事へ戻す](Definitions/UC-000044/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K007・K008 切断した依頼を照会する | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K004 実行記録をAIと比較検討する | [UX-000119：実行結果を比べて運用を見直す](Definitions/UX-000119/ux_definition.md) | [UC-000063：実行事実を根拠付きで振り返る](Definitions/UC-000063/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002 AIの理解を本人が訂正し、再提示を受ける（AI利用時） | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000004：困りごとから本当に解く課題を決める](Definitions/UC-000004/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K005 UX提供案：現状と候補で誰の手間が変わるか相談する | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000007：現状の仕事と比べて選ぶ体験を決める](Definitions/UC-000007/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K007 UX提供案：対案の得失と不確かさを問い直す | [UX-000102：課題を理解し解き方を決める](Definitions/UX-000102/ux_definition.md) | [UC-000011：専門的な選択肢を根拠と不確かさ付きで判断する](Definitions/UC-000011/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K008 UX提供案：承認範囲と自分に残る判断を根拠付きで尋ねる | [UX-000104：確認して次の工程へ渡す](Definitions/UX-000104/ux_definition.md) | [UC-000018：前の工程の意図と根拠を引き継いで仕事を始める](Definitions/UC-000018/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002・K007 UX提供案：会話で依頼先と結果の戻り先を照合する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000031：プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ](Definitions/UC-000031/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K003 UX提供案：日程が遅れる理由と対案を尋ねる | [UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md) | [UC-000033：残作業と期限から日程を見直すか判断する](Definitions/UC-000033/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002・K003 UX提供案：案件間の違いや遅れの理由を根拠付きで尋ねる | [UX-000112：複数プロジェクトを比較する](Definitions/UX-000112/ux_definition.md) | [UC-000039：複数プロジェクトを根拠付きで比較する](Definitions/UC-000039/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001・K003 UX提供案：任せる範囲と人に戻す条件を相談する | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000041：人が決めた範囲でAIに探索・実行を任せる](Definitions/UC-000041/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K002・K003 UX提供案：人に残る判断の理由と代替案を尋ねる | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000042：本当に人が決める事項をまとめて判断する](Definitions/UC-000042/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K008 UX提供案：人に残る判断の理由と代替案を尋ねる | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000042：本当に人が決める事項をまとめて判断する](Definitions/UC-000042/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001 UX提供案：目標と節目の受入条件を相談して委ねる | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000043：目的と受入条件で節目を委ねる](Definitions/UC-000043/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K003・K009 UX提供案：分担の条件を伝え、代替できる役を相談する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000045：複数のAIに分担を任せ一つの作業として完了を判断する](Definitions/UC-000045/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K005・K010 UX提供案：元の会話で進行状況と取消後の状態を確かめる | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000046：委任中の状態と判断要否を理解する](Definitions/UC-000046/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K011 UX提供案：元の会話で進行状況と取消後の状態を確かめる | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000046：委任中の状態と判断要否を理解する](Definitions/UC-000046/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K007 UX提供案：完了した範囲と未確認の点を問い直す | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000047：AIの「完了」の報告をそのまま判断に使う](Definitions/UC-000047/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K011 UX提供案：切断前の依頼に戻り、前回の結果を尋ねる | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000048：失敗後の再試行・回復を選ぶ](Definitions/UC-000048/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K009 UX提供案：切断前の依頼に戻り、前回の結果を尋ねる | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000048：失敗後の再試行・回復を選ぶ](Definitions/UC-000048/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K001・K003 UX提供案：送信が必要な理由と送ってよい範囲を相談する | [UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) | [UC-000067：外部に送る情報を許可した範囲にとどめる](Definitions/UC-000067/uc_definition.md) |
| [CH-000003 AI対話](Definitions/CH-000003/channel_definition.md) | K005 UX提供案：外部情報の裏付けと未確認の点を問い直す | [UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) | [UC-000068：外部から得た情報を確かめ、採否を決める](Definitions/UC-000068/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002・K003・K004 ブランチと差分を確認する〔画面〕 | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000027：作業の目的を確かめて手元の差分を扱う](Definitions/UC-000027/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K006 確定した変更を送信する〔画面〕 | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000029：確定した変更を指定した共有先へ送る](Definitions/UC-000029/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002・K003・K005 案件の現況を把握する〔画面〕 | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000030：プロジェクトの現在地を根拠と不完全性付きで理解する](Definitions/UC-000030/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K004 ブランチと差分を確認する〔画面〕 | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000027：作業の目的を確かめて手元の差分を扱う](Definitions/UC-000027/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K005・K009・K010・K011 会議記録・論点の登録、編集、削除、一覧、取得〔必須：画面〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000028：入口を変えても同じ仕事を続ける](Definitions/UC-000028/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K005・K009 会議記録・論点の登録、編集、一覧、取得〔必須：画面〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000035：会議記録と論点を登録し履歴を保って更新する](Definitions/UC-000035/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K007 会議記録の一覧、取得〔必須：画面〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000036：会議当時の決定と現在の宿題を照合する](Definitions/UC-000036/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K010 会議記録・論点の削除〔必須：画面〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000038：誤登録の影響を確認して削除する](Definitions/UC-000038/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002・K003 許可対象を確認して利用する〔画面〕 | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000050：許可されたリポジトリだけを共有Serverで利用する](Definitions/UC-000050/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K007・K008 切断した依頼を照会する〔画面〕 | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K004 権限に応じて一覧を読み、利用者・役割・登録先を変更する〔画面〕 | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000052：共有環境の利用者や役割、登録先を管理する](Definitions/UC-000052/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K007 共有画面で招待と本人を照合する〔外部ログイン〕 | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000054：招待された本人が共有環境の利用を始める](Definitions/UC-000054/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002 UX提供案：見直し時期を迎えた構想と判断状況を探す | [UX-000103：長期の構想と採用済みの範囲を見直す](Definitions/UX-000103/ux_definition.md) | [UC-000006：長期の構想と採用済みの仕事を区別する](Definitions/UC-000006/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002・K003 UX提供案：未完了の仕事をまとめて探し、次の扱いを選ぶ | [UX-000110：後回しにした仕事を拾い結果まで追う](Definitions/UX-000110/ux_definition.md) | [UC-000024：後回しにした仕事を拾い上げて結果まで追う](Definitions/UC-000024/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K006 UX提供案：案件に属する作業先と基点を選ぶ | [UX-000108：プロジェクトの現在地を判断する](Definitions/UX-000108/ux_definition.md) | [UC-000031：プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ](Definitions/UC-000031/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002 UX提供案：案件に属する作業先と基点を選ぶ | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000031：プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ](Definitions/UC-000031/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002 UX提供案：版と作業を区別して期限を設定・変更する | [UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md) | [UC-000032：版や作業の期限を置くか決める](Definitions/UC-000032/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002・K003 UX提供案：残作業と期限を比べて見直す範囲を選ぶ | [UX-000109：期限を決めて日程の危うさを判断する](Definitions/UX-000109/ux_definition.md) | [UC-000033：残作業と期限から日程を見直すか判断する](Definitions/UC-000033/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002・K003・K011 UX提供案：決定候補の採否と行き先を選び、反映を確認する | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000034：会議の決定候補を整理し、採否と行き先を決める](Definitions/UC-000034/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008・K011 UX提供案：引き受けた宿題を選び、報告と確認状況を確かめる | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000037：宿題を引き受けて進み具合を報告する](Definitions/UC-000037/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008 UX提供案：報告と結び付いた作業の進み具合と停止理由を見る | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000037：宿題を引き受けて進み具合を報告する](Definitions/UC-000037/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008 UX提供案：対象の報告を指定し、確認した内容を記録する | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000037：宿題を引き受けて進み具合を報告する](Definitions/UC-000037/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002・K003 UX提供案：複数案件を一覧で比べ、根拠を調べる先を選ぶ | [UX-000112：複数プロジェクトを比較する](Definitions/UX-000112/ux_definition.md) | [UC-000039：複数プロジェクトを根拠付きで比較する](Definitions/UC-000039/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002・K005 UX提供案：実行可能な範囲を照合し、続行の可否を確認する | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000041：人が決めた範囲でAIに探索・実行を任せる](Definitions/UC-000041/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K003・K004 UX提供案：重大な影響を確認し、判断事項ごとに回答する | [UX-000113：人が必要な判断を行う](Definitions/UX-000113/ux_definition.md) | [UC-000042：本当に人が決める事項をまとめて判断する](Definitions/UC-000042/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008 UX提供案：重大な影響を確認し、判断事項ごとに回答する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000042：本当に人が決める事項をまとめて判断する](Definitions/UC-000042/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K007 UX提供案：節目ごとに依頼範囲と実績を比較する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000043：目的と受入条件で節目を委ねる](Definitions/UC-000043/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K004・K006・K007・K009 UX提供案：役別の進行と独立確認の結果を比べて全体の完了を判断する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000045：複数のAIに分担を任せ一つの作業として完了を判断する](Definitions/UC-000045/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K005・K008 UX提供案：依頼を一覧し、停止理由と判断の要否を確認する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000046：委任中の状態と判断要否を理解する](Definitions/UC-000046/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K011 UX提供案：依頼を一覧し、停止理由と判断の要否を確認する | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000046：委任中の状態と判断要否を理解する](Definitions/UC-000046/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K007 UX提供案：受入条件ごとに完了報告と実績を照合する | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000047：AIの「完了」の報告をそのまま判断に使う](Definitions/UC-000047/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K009 UX提供案：残る作用を確認し、再試行か回復かを選ぶ | [UX-000114：対話と構築を往復する](Definitions/UX-000114/ux_definition.md) | [UC-000048：失敗後の再試行・回復を選ぶ](Definitions/UC-000048/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K009・K014 UX提供案：残る作用を確認し、再試行か回復かを選ぶ | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000048：失敗後の再試行・回復を選ぶ](Definitions/UC-000048/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K003・K004・K006 UX提供案：共有環境で役別のAIを選び、有効な構成を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000057：AIモデル構成を安全に更新・選択する](Definitions/UC-000057/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008 UX提供案：画面が使えるときに停止の影響を受ける仕事を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000059：故障した境界と影響範囲を理解する](Definitions/UC-000059/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K001・K002 UX提供案：自分のデータとAIの利用範囲を確認する | [UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) | [UC-000064：今のデータの使われ方とAIの動きを確認する](Definitions/UC-000064/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K002 UX提供案：自分のデータとAIの利用範囲を確認する | [UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) | [UC-000064：今のデータの使われ方とAIの動きを確認する](Definitions/UC-000064/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K003 UX提供案：自分の情報の訂正・削除を依頼する | [UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) | [UC-000065：自分の情報の訂正や削除を依頼する](Definitions/UC-000065/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K004・K005 UX提供案：利用許可を変更・撤回し、未反映の範囲を確かめる | [UX-000120：データとAIの使われ方を確かめて許可を見直す](Definitions/UX-000120/ux_definition.md) | [UC-000066：データやAIの利用許可を変更・撤回する](Definitions/UC-000066/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K003・K004・K007 UX提供案：送信先と情報を確認し、許可と結果を照合する | [UX-000121：外部情報を送受信する](Definitions/UX-000121/ux_definition.md) | [UC-000067：外部に送る情報を許可した範囲にとどめる](Definitions/UC-000067/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K016 UX提供案：管理範囲で使えるサービスと自分の仕事の可否を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K016 UX提供案：自分が使えるサービスと仕事の実行可否を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K016 UX提供案：利用者として自分の仕事の実行可否を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K017 UX提供案：管理を許された範囲の停止影響を確かめる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000076：仕事への影響を判断し、共有環境を安全に停止する](Definitions/UC-000076/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K017 UX提供案：自分の仕事への停止影響を確かめる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000076：仕事への影響を判断し、共有環境を安全に停止する](Definitions/UC-000076/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K004 UX提供案：任意の承認者指定を記録・変更・解除する | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000052：共有環境の利用者や役割、登録先を管理する](Definitions/UC-000052/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K008 UX提供案：管理を継続できる人に引き継ぐ | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000077：管理を継続できる人に引き継ぐ](Definitions/UC-000077/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K009 UX提供案：緊急失効の反映を確かめる | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000078：緊急失効の反映を確かめる](Definitions/UC-000078/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K010 UX提供案：管理不能時に再確立を申請する | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000079：管理不能後に別人への管理責任を再確立する](Definitions/UC-000079/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K011 UX提供案：別人への再確立の可否を決める | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000079：管理不能後に別人への管理責任を再確立する](Definitions/UC-000079/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K012 UX提供案：承認後の本人確認と管理可否を確かめる | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000079：管理不能後に別人への管理責任を再確立する](Definitions/UC-000079/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K013 UX提供案：一人の利用を終え、残務を引き継ぐ | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000080：一人の利用を終え、残務を引き継ぐ](Definitions/UC-000080/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K014 UX提供案：移行先で利用を再開できる範囲を決める | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000081：移行先で利用を再開できる範囲を決める](Definitions/UC-000081/uc_definition.md) |
| [CH-000004 専用操作画面](Definitions/CH-000004/channel_definition.md) | K015 UX提供案：廃止前に利用終了と引き渡しを確認する | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000082：共有環境を廃止し、残る責任の引き渡しを確かめる](Definitions/UC-000082/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K003 最初の管理者を設定する〔ホスト端末〕 | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000051：共有環境に最初の管理者を設定する](Definitions/UC-000051/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K005 管理を再開する〔ホスト端末〕 | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000053：既存の管理者が共有環境の管理を再開する](Definitions/UC-000053/uc_definition.md) |
| [CH-000005/K001 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k001) | K003 UX提供案：対象を指定して事前検査を実行する | [UX-000105：標準を変更・検証・公開する](Definitions/UX-000105/ux_definition.md) | [UC-000020：意味レビューへ集中できる事前確認](Definitions/UC-000020/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K009・K010 UX提供案：許可された回復後に同じ仕事の再開可否を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000048：失敗後の再試行・回復を選ぶ](Definitions/UC-000048/uc_definition.md) |
| [CH-000005/K001 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k001) | K002・K006 UX提供案：同じ版に含まれる代表ツールを起動して結果を確かめる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000055：仕事に必要な標準ツールを迷わず選ぶ](Definitions/UC-000055/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K003・K006 UX提供案：候補を試し、現在有効な版と区別する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000056：候補の版を評価し、有効にするか決める](Definitions/UC-000056/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K003・K006 UX提供案：単体で手元の構成候補と実際の選択を照合する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000057：AIモデル構成を安全に更新・選択する](Definitions/UC-000057/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K005・K006 UX提供案：以前の構成に戻し、復旧結果を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000058：更新に失敗した環境を以前の版に戻す](Definitions/UC-000058/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K007・K008 UX提供案：通常の入口を使わずに故障箇所を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000059：故障した境界と影響範囲を理解する](Definitions/UC-000059/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K009・K013・K014 UX提供案：対象を再確認して回復・清掃し、残存を確かめる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000060：残存資源を安全に回復・清掃する](Definitions/UC-000060/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K013 UX提供案：使用状況を確認し、許可されたデータだけ手動で清掃する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000061：実行時データを安全に保持・清掃する](Definitions/UC-000061/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K015 UX提供案：設定済みの共有環境を起動して利用開始を判断する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000074：設定済みの共有環境を起動し、利用開始を判断する](Definitions/UC-000074/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K016 UX提供案：担当サーバーの稼働と必要なサービスの応答を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K017 UX提供案：仕事と受付への影響から停止するか決める | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000076：仕事への影響を判断し、共有環境を安全に停止する](Definitions/UC-000076/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K018 UX提供案：停止を実施して結果と残る処置を確認する | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000076：仕事への影響を判断し、共有環境を安全に停止する](Definitions/UC-000076/uc_definition.md) |
| [CH-000005/K002 コマンド操作](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | K014 UX提供案：切替前後の稼働と未完了件数を確認する | [UX-000116：共有環境を利用できる状態に保つ](Definitions/UX-000116/ux_definition.md) | [UC-000081：移行先で利用を再開できる範囲を決める](Definitions/UC-000081/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K002・K003・K004 画面外で同じ記録と公開済み機能を使う〔MCP〕。既存連携元の差分照会・ステージ・解除・取り込み〔HTTP API・維持案〕 | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000027：作業の目的を確かめて手元の差分を扱う](Definitions/UC-000027/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K006 画面外で同じ記録と公開済み機能を使う〔MCP〕。既存連携元のコミット・設定済み送信先への通常送信〔HTTP API・維持案〕 | [UX-000107：リポジトリで日常作業を進める](Definitions/UX-000107/ux_definition.md) | [UC-000029：確定した変更を指定した共有先へ送る](Definitions/UC-000029/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K001・K005・K009・K010・K011 会議記録・論点の登録、編集、削除、一覧、取得〔必須：MCP・HTTP API〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000028：入口を変えても同じ仕事を続ける](Definitions/UC-000028/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K001・K005・K009 会議記録・論点の登録、編集、一覧、取得〔必須：MCP・HTTP API〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000035：会議記録と論点を登録し履歴を保って更新する](Definitions/UC-000035/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K007 会議記録の一覧、取得〔必須：MCP・HTTP API〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000036：会議当時の決定と現在の宿題を照合する](Definitions/UC-000036/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002)<br>[CH-000006/K001 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | K010 会議記録・論点の削除〔必須：MCP・HTTP API〕 | [UX-000111：会議を閉じ論点と宿題を引き継ぐ](Definitions/UX-000111/ux_definition.md) | [UC-000038：誤登録の影響を確認して削除する](Definitions/UC-000038/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002) | K001・K002・K003 許可対象を確認して利用する〔MCP〕 | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000050：許可されたリポジトリだけを共有Serverで利用する](Definitions/UC-000050/uc_definition.md) |
| [CH-000006/K002 システム連携](Definitions/CH-000006/channel_definition.md#ch-000006-k002) | K007・K008 切断した依頼を照会する〔MCP〕 | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| [CH-000006 システム連携](Definitions/CH-000006/channel_definition.md) | K001・K002・K003 別の実行環境やアプリからも実行の事実を記録し照会する〔方式指定なし〕 | [UX-000118：実行の事実を記録して結果を確かめる](Definitions/UX-000118/ux_definition.md) | [UC-000062：実行事実を安全に記録して結果を確かめる](Definitions/UC-000062/uc_definition.md) |
| [CH-000006 システム連携](Definitions/CH-000006/channel_definition.md) | K016 UX提供案：許可された呼び出し元が依頼された操作の可否を調べる | [UX-000117：実行基盤を導入・更新・回復する](Definitions/UX-000117/ux_definition.md) | [UC-000075：共有環境で今使えるサービスと仕事を確かめる](Definitions/UC-000075/uc_definition.md) |
| [CH-000006 システム連携](Definitions/CH-000006/channel_definition.md) | K008 UX提供案：切断した依頼の受付と結果を再照会する | [UX-000115：リモートで情報と結果へ戻る](Definitions/UX-000115/ux_definition.md) | [UC-000049：切断後も同じ依頼へ戻る](Definitions/UC-000049/uc_definition.md) |
| [CH-000007 製品フィードバック](Definitions/CH-000007/channel_definition.md) | K001・K003・K005 不具合や提案を届けて回答を読む | [UX-000123：外から報告し対応の結果を受け取る](Definitions/UX-000123/ux_definition.md) | [UC-000072：問題や提案を報告し、元の報告への回答を確かめる](Definitions/UC-000072/uc_definition.md) |
| [CH-000007 製品フィードバック](Definitions/CH-000007/channel_definition.md) | K002・K003・K004 利用結果や提案を受け付けて回答する | [UX-000123：外から報告し対応の結果を受け取る](Definitions/UX-000123/ux_definition.md) | [UC-000073：外からの報告を受け取り、対応と理由を返す](Definitions/UC-000073/uc_definition.md) |
| [CH-000008 製品情報の公開](Definitions/CH-000008/channel_definition.md) | K003・K005 媒体向けの主張を準備する | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) | [UC-000069：発信する主張を根拠と照らして原稿にまとめる](Definitions/UC-000069/uc_definition.md) |
| [CH-000008 製品情報の公開](Definitions/CH-000008/channel_definition.md) | K006・K007 承認した内容を掲載・訂正する | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) | [UC-000070：公開の可否を判断し、実際の掲載内容を確認する](Definitions/UC-000070/uc_definition.md) |
| [CH-000008 製品情報の公開](Definitions/CH-000008/channel_definition.md) | K008・K009・K010 反応が指す掲載版を調べる | [UX-000122：外に伝えて反応を次の検討に戻す](Definitions/UX-000122/ux_definition.md) | [UC-000071：外部の反応を結果と推測に分けて調べ直す](Definitions/UC-000071/uc_definition.md) |

**要求による指定とUX提供案**

- [UX-000102/K001](Definitions/UX-000102/ux_definition.md#k001) の聞き取りと [UX-000116/K007](Definitions/UX-000116/ux_definition.md#k007) の招待の配送は手段を固定しない。AIによる再提示や共有画面での本人確認とは別の操作。
- [旧版の39件の提供方針案](../99_Roadmap/Changes/CHG-000083/channel-review/ux-provision.md)は要求上は限定なし。共有環境の起動・利用可否確認・停止の3件と、UC-000049・052・077〜082の8件を加え、計50件のUCにUX提供案がある。前後の操作が別のUCで保証される場合はその条件を守る。すべての経路で全操作ができるという意味ではない。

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
