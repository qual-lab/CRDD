# CRDDの利用体験

> [13件の改訂範囲と判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：2026-12-21、Qual-Labが対象の改訂を採用し、IAへの移行を承認。

> [UX改訂版 8acc49e64957](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)：Qual-Labが利用区分を含めて採用し、IAへの移行を承認。
> UC-000074〜076とUX-000117/K015〜K018を含む。以下の過去の承認は各確認版の範囲に限る。

> [経路を補った改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、IAへの通常移行を承認。

> [利用経路の改定版 1f0b9ef5093e](../99_Roadmap/Changes/CHG-000083/change.md#channel-ux-ia)：Qual-Labが採用し、IAへの移行を承認。

承認者: Qual-Lab
工程規則: [22_UX.md](../22_UX.md)

ユースケース（UC）は一つの目的を達成するやり取りと成果、利用体験（UX）は開始から目的に至る一連の仕事を指す。UC台帳から要求と個別の達成条件を、UX台帳から段階・分岐・引き継ぎをたどれる。

旧版との関係は[移行記録](../99_Roadmap/Changes/CHG-000083/ux-cutover.md)を参照。

```text
要求定義（REQ-*）
    ↓ 解く範囲と、どの案でも守る条件を受け取る
利用者像 ⇄ 要求別UX分析 ← Discoveryのドメイン理解を参照
                ↓ 提供する体験と成立条件を定める
             UC定義（UC-*） ⇄ UX定義（UX-*） ⇄ 体験マップ
                ├─→ IA                     承認された体験条件と利用の流れを渡す
                ├─→ Quality Analysis / UX  UX工程に伴走する検証義務分析
                └─→ UI / SPEC              IA完了後、UC定義とIA定義を入力とし、UX定義で流れを参照する
```

<a id="workbench-mcp-role-journeys"></a>

---

## 成果物一覧

現状の照合に使う参照: [ドメイン理解（Discovery）](../01_Discovery/02_Domain_Understanding.md)

| 成果物 | 説明 |
|---|---|
| [利用者像](02_Personas.md) | 誰が、どの利用場面で使うか |
| [利用体験の全体像](03_Journey_Map.md) | 仕事のつながり、利用者像との対応、[利用チャネルの全体像](03_Journey_Map.md#利用チャネルの全体像)、共通の体験品質と優先判断 |
| [UC台帳](#uc台帳) | 各要求の分析とUC定義の対応 |
| [UX台帳](#ux台帳) | 仕事ごとの利用の流れと、各段階で得る成果 |
| [CH台帳](#ch台帳) | 共通の利用経路と提供責任、採否 |

---

## 目指す利用体験

文書やログをつなぎ直さなくても、仕事の現在地と判断の根拠が分かり、次に何をするかを自分で選べる。
日常の仕事は手元のリポジトリで続け、必要なときだけプロジェクト全体を見渡せる。

<a id="22-要求を利用者成果へまとめた結果"></a>

---

## UC台帳

| UC ID | タイトル | 状態 | 要求ID |
| --- | --- | --- | --- |
| [UC-000001](Definitions/UC-000001/uc_definition.md) | 小さな着手で今ある前提と次に調べることを知る | 採用 | [REQ-000027](Analysis/REQ-000027/ux_analysis.md) |
| [UC-000002](Definitions/UC-000002/uc_definition.md) | 今有効な正本を一意に見つけて使う | 採用 | [REQ-000014]<br>[REQ-000018]<br>[REQ-000020] |
| [UC-000003](Definitions/UC-000003/uc_definition.md) | 物語と構造から文書の意味を理解する | 採用 | [REQ-000013]<br>[REQ-000026]<br>[REQ-000047] |
| [UC-000004](Definitions/UC-000004/uc_definition.md) | 困りごとから本当に解く課題を決める | 採用 | [REQ-000004](Analysis/REQ-000004/ux_analysis.md) |
| [UC-000005](Definitions/UC-000005/uc_definition.md) | 作ったことと問題を解いたことを分けて判断する | 採用 | [REQ-000005](Analysis/REQ-000005/ux_analysis.md) |
| [UC-000006](Definitions/UC-000006/uc_definition.md) | 長期の構想と採用済みの仕事を区別する | 採用 | [REQ-000043](Analysis/REQ-000043/ux_analysis.md) |
| [UC-000007](Definitions/UC-000007/uc_definition.md) | 現状の仕事と比べて選ぶ体験を決める | 採用 | [REQ-000006]<br>[REQ-000038] |
| [UC-000008](Definitions/UC-000008/uc_definition.md) | 判断に必要な情報の意味と関係を整理する | 採用 | [REQ-000007]<br>[REQ-000038] |
| [UC-000009](Definitions/UC-000009/uc_definition.md) | 使う側が頼れる振る舞いを例と反例から決める | 採用 | [REQ-000008](Analysis/REQ-000008/ux_analysis.md) |
| [UC-000010](Definitions/UC-000010/uc_definition.md) | 実装前に同じ利用条件で見本を比較して選ぶ | 採用 | [REQ-000017]<br>[REQ-000038] |
| [UC-000011](Definitions/UC-000011/uc_definition.md) | 専門的な選択肢を根拠と不確かさ付きで判断する | 採用 | [REQ-000039](Analysis/REQ-000039/ux_analysis.md) |
| [UC-000012](Definitions/UC-000012/uc_definition.md) | 実装した画面と選んだ見本の違いを確かめる | 採用 | [REQ-000017] |
| [UC-000013](Definitions/UC-000013/uc_definition.md) | 下流で分かったことを判断の持ち主へ戻す | 採用 | [REQ-000024](Analysis/REQ-000024/ux_analysis.md) |
| [UC-000014](Definitions/UC-000014/uc_definition.md) | 工程の今の決定と未解決の点を把握する | 採用 | [REQ-000030](Analysis/REQ-000030/ux_analysis.md) |
| [UC-000015](Definitions/UC-000015/uc_definition.md) | 引き渡された根拠で次工程へ進むか判断する | 採用 | [REQ-000010](Analysis/REQ-000010/ux_analysis.md) |
| [UC-000016](Definitions/UC-000016/uc_definition.md) | 作り手と異なる視点で結論の妥当性を確かめる | 採用 | [REQ-000012]<br>[REQ-000031] |
| [UC-000017](Definitions/UC-000017/uc_definition.md) | 監査・是正・判断を一つの改訂版で閉じる | 採用 | [REQ-000028](Analysis/REQ-000028/ux_analysis.md) |
| [UC-000018](Definitions/UC-000018/uc_definition.md) | 前の工程の意図と根拠を引き継いで仕事を始める | 採用 | [REQ-000009](Analysis/REQ-000009/ux_analysis.md) |
| [UC-000019](Definitions/UC-000019/uc_definition.md) | 変更の影響に応じて確認と進め方を選ぶ | 採用 | [REQ-000015]<br>[REQ-000034] |
| [UC-000020](Definitions/UC-000020/uc_definition.md) | 意味レビューへ集中できる事前確認 | 採用 | [REQ-000035](Analysis/REQ-000035/ux_analysis.md) |
| [UC-000021](Definitions/UC-000021/uc_definition.md) | 試験層と現在の保証範囲を理解して選ぶ | 採用 | [REQ-000046](Analysis/REQ-000046/ux_analysis.md) |
| [UC-000022](Definitions/UC-000022/uc_definition.md) | 今の版の品質と未確認の範囲を判断する | 採用 | [REQ-000032](Analysis/REQ-000032/ux_analysis.md) |
| [UC-000023](Definitions/UC-000023/uc_definition.md) | 作業・変更・根拠・品質を迷わず辿る | 採用 | [REQ-000011]<br>[REQ-000021] |
| [UC-000024](Definitions/UC-000024/uc_definition.md) | 後回しにした仕事を拾い上げて結果まで追う | 採用 | [REQ-000023](Analysis/REQ-000023/ux_analysis.md) |
| [UC-000025](Definitions/UC-000025/uc_definition.md) | 過去の推論情報と現在値を区別する | 採用 | [REQ-000001](Analysis/REQ-000001/ux_analysis.md) |
| [UC-000026](Definitions/UC-000026/uc_definition.md) | リポジトリ単独で日常作業を続ける | 採用 | [REQ-000051]<br>[REQ-000055] |
| [UC-000027](Definitions/UC-000027/uc_definition.md) | 作業の目的を確かめて手元の差分を扱う | 採用 | [REQ-000055] |
| [UC-000028](Definitions/UC-000028/uc_definition.md) | 入口を変えても同じ仕事を続ける | 採用 | [REQ-000029]<br>[REQ-000052]<br>[REQ-000055] |
| [UC-000029](Definitions/UC-000029/uc_definition.md) | 確定した変更を指定した共有先へ送る | 採用 | [REQ-000055] |
| [UC-000030](Definitions/UC-000030/uc_definition.md) | プロジェクトの現在地を根拠と不完全性付きで理解する | 採用 | [REQ-000029]<br>[REQ-000055]<br>[REQ-000056] |
| [UC-000031](Definitions/UC-000031/uc_definition.md) | プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ | 採用 | [REQ-000049]<br>[REQ-000056] |
| [UC-000032](Definitions/UC-000032/uc_definition.md) | 版や作業の期限を置くか決める | 採用 | [REQ-000058] |
| [UC-000033](Definitions/UC-000033/uc_definition.md) | 残作業と期限から日程を見直すか判断する | 採用 | [REQ-000058] |
| [UC-000034](Definitions/UC-000034/uc_definition.md) | 会議の決定候補を整理し、採否と行き先を決める | 採用 | [REQ-000053] |
| [UC-000035](Definitions/UC-000035/uc_definition.md) | 会議記録と論点を登録し履歴を保って更新する | 採用 | [REQ-000053] |
| [UC-000036](Definitions/UC-000036/uc_definition.md) | 会議当時の決定と現在の宿題を照合する | 採用 | [REQ-000053] |
| [UC-000037](Definitions/UC-000037/uc_definition.md) | 宿題を引き受けて進み具合を報告する | 採用 | [REQ-000053] |
| [UC-000038](Definitions/UC-000038/uc_definition.md) | 誤登録の影響を確認して削除する | 採用 | [REQ-000053] |
| [UC-000039](Definitions/UC-000039/uc_definition.md) | 複数プロジェクトを根拠付きで比較する | 採用 | [REQ-000054](Analysis/REQ-000054/ux_analysis.md) |
| [UC-000040](Definitions/UC-000040/uc_definition.md) | 委任範囲と権限を理解して任せる | 採用 | [REQ-000002]<br>[REQ-000045]<br>[REQ-000048] |
| [UC-000041](Definitions/UC-000041/uc_definition.md) | 人が決めた範囲でAIに探索・実行を任せる | 採用 | [REQ-000042](Analysis/REQ-000042/ux_analysis.md) |
| [UC-000042](Definitions/UC-000042/uc_definition.md) | 本当に人が決める事項をまとめて判断する | 採用 | [REQ-000003](Analysis/REQ-000003/ux_analysis.md) |
| [UC-000043](Definitions/UC-000043/uc_definition.md) | 目的と受入条件で節目を委ねる | 採用 | [REQ-000048] |
| [UC-000044](Definitions/UC-000044/uc_definition.md) | 必要な情報を渡し結果を同じ仕事へ戻す | 採用 | [REQ-000040]<br>[REQ-000049] |
| [UC-000045](Definitions/UC-000045/uc_definition.md) | 複数のAIに分担を任せ一つの作業として完了を判断する | 採用 | [REQ-000044] |
| [UC-000046](Definitions/UC-000046/uc_definition.md) | 委任中の状態と判断要否を理解する | 採用 | [REQ-000045]<br>[REQ-000048] |
| [UC-000047](Definitions/UC-000047/uc_definition.md) | AIの「完了」の報告をそのまま判断に使う | 採用 | [REQ-000022](Analysis/REQ-000022/ux_analysis.md) |
| [UC-000048](Definitions/UC-000048/uc_definition.md) | 失敗後の再試行・回復を選ぶ | 採用 | [REQ-000045]<br>[REQ-000049] |
| [UC-000049](Definitions/UC-000049/uc_definition.md) | 切断後も同じ依頼へ戻る | 採用 | [REQ-000049]<br>[REQ-000045] |
| [UC-000050](Definitions/UC-000050/uc_definition.md) | 許可されたリポジトリだけを共有Serverで利用する | 採用 | [REQ-000057] |
| [UC-000051](Definitions/UC-000051/uc_definition.md) | 共有環境に最初の管理者を設定する | 採用 | [REQ-000057] |
| [UC-000052](Definitions/UC-000052/uc_definition.md) | 共有環境の利用者や役割、登録先を管理する | 採用 | [REQ-000057]<br>[REQ-000062] |
| [UC-000053](Definitions/UC-000053/uc_definition.md) | 既存の管理者が共有環境の管理を再開する | 採用 | [REQ-000057] |
| [UC-000054](Definitions/UC-000054/uc_definition.md) | 招待された本人が共有環境の利用を始める | 採用 | [REQ-000057] |
| [UC-000055](Definitions/UC-000055/uc_definition.md) | 仕事に必要な標準ツールを迷わず選ぶ | 採用 | [REQ-000033](Analysis/REQ-000033/ux_analysis.md) |
| [UC-000056](Definitions/UC-000056/uc_definition.md) | 候補の版を評価し、有効にするか決める | 採用 | [REQ-000016] |
| [UC-000057](Definitions/UC-000057/uc_definition.md) | AIモデル構成を安全に更新・選択する | 採用 | [REQ-000044] |
| [UC-000058](Definitions/UC-000058/uc_definition.md) | 更新に失敗した環境を以前の版に戻す | 採用 | [REQ-000016] |
| [UC-000059](Definitions/UC-000059/uc_definition.md) | 故障した境界と影響範囲を理解する | 採用 | [REQ-000044]<br>[REQ-000045] |
| [UC-000060](Definitions/UC-000060/uc_definition.md) | 残存資源を安全に回復・清掃する | 採用 | [REQ-000045] |
| [UC-000061](Definitions/UC-000061/uc_definition.md) | 実行時データを安全に保持・清掃する | 採用 | [REQ-000045] |
| [UC-000062](Definitions/UC-000062/uc_definition.md) | 実行事実を安全に記録して結果を確かめる | 採用 | [REQ-000050] |
| [UC-000063](Definitions/UC-000063/uc_definition.md) | 実行事実を根拠付きで振り返る | 採用 | [REQ-000050] |
| [UC-000064](Definitions/UC-000064/uc_definition.md) | 今のデータの使われ方とAIの動きを確認する | 採用 | [REQ-000019] |
| [UC-000065](Definitions/UC-000065/uc_definition.md) | 自分の情報の訂正や削除を依頼する | 採用 | [REQ-000019] |
| [UC-000066](Definitions/UC-000066/uc_definition.md) | データやAIの利用許可を変更・撤回する | 採用 | [REQ-000019] |
| [UC-000067](Definitions/UC-000067/uc_definition.md) | 外部に送る情報を許可した範囲にとどめる | 採用 | [REQ-000040] |
| [UC-000068](Definitions/UC-000068/uc_definition.md) | 外部から得た情報を確かめ、採否を決める | 採用 | [REQ-000041](Analysis/REQ-000041/ux_analysis.md) |
| [UC-000069](Definitions/UC-000069/uc_definition.md) | 発信する主張を根拠と照らして原稿にまとめる | 採用 | [REQ-000036]<br>[REQ-000038] |
| [UC-000070](Definitions/UC-000070/uc_definition.md) | 公開の可否を判断し、実際の掲載内容を確認する | 採用 | [REQ-000036] |
| [UC-000071](Definitions/UC-000071/uc_definition.md) | 外部の反応を結果と推測に分けて調べ直す | 採用 | [REQ-000037](Analysis/REQ-000037/ux_analysis.md) |
| [UC-000072](Definitions/UC-000072/uc_definition.md) | 問題や提案を報告し、元の報告への回答を確かめる | 採用 | [REQ-000025] |
| [UC-000073](Definitions/UC-000073/uc_definition.md) | 外からの報告を受け取り、対応と理由を返す | 採用 | [REQ-000025] |
| [UC-000074](Definitions/UC-000074/uc_definition.md) | 設定済みの共有環境を起動し、利用開始を判断する | 採用 | [REQ-000059] |
| [UC-000075](Definitions/UC-000075/uc_definition.md) | 共有環境で今使えるサービスと仕事を確かめる | 採用 | [REQ-000060] |
| [UC-000076](Definitions/UC-000076/uc_definition.md) | 仕事への影響を判断し、共有環境を安全に停止する | 採用 | [REQ-000061] |
| [UC-000077](Definitions/UC-000077/uc_definition.md) | 管理を継続できる人に引き継ぐ | 採用 | [REQ-000062] |
| [UC-000078](Definitions/UC-000078/uc_definition.md) | 緊急失効の反映を確かめる | 採用 | [REQ-000062] |
| [UC-000079](Definitions/UC-000079/uc_definition.md) | 管理不能後に別人への管理責任を再確立する | 採用 | [REQ-000062]<br>[REQ-000057] |
| [UC-000080](Definitions/UC-000080/uc_definition.md) | 一人の利用を終え、残務を引き継ぐ | 採用 | [REQ-000063]<br>[REQ-000057] |
| [UC-000081](Definitions/UC-000081/uc_definition.md) | 移行先で利用を再開できる範囲を決める | 採用 | [REQ-000064] |
| [UC-000082](Definitions/UC-000082/uc_definition.md) | 共有環境を廃止し、残る責任の引き渡しを確かめる | 採用 | [REQ-000065] |

[REQ-000016]: Analysis/REQ-000016/ux_analysis.md
[REQ-000019]: Analysis/REQ-000019/ux_analysis.md
[REQ-000025]: Analysis/REQ-000025/ux_analysis.md
[REQ-000058]: Analysis/REQ-000058/ux_analysis.md
[REQ-000059]: Analysis/REQ-000059/ux_analysis.md
[REQ-000060]: Analysis/REQ-000060/ux_analysis.md
[REQ-000061]: Analysis/REQ-000061/ux_analysis.md
[REQ-000062]: Analysis/REQ-000062/ux_analysis.md
[REQ-000063]: Analysis/REQ-000063/ux_analysis.md
[REQ-000064]: Analysis/REQ-000064/ux_analysis.md
[REQ-000065]: Analysis/REQ-000065/ux_analysis.md
[REQ-000002]: Analysis/REQ-000002/ux_analysis.md
[REQ-000006]: Analysis/REQ-000006/ux_analysis.md
[REQ-000007]: Analysis/REQ-000007/ux_analysis.md
[REQ-000011]: Analysis/REQ-000011/ux_analysis.md
[REQ-000012]: Analysis/REQ-000012/ux_analysis.md
[REQ-000013]: Analysis/REQ-000013/ux_analysis.md
[REQ-000014]: Analysis/REQ-000014/ux_analysis.md
[REQ-000015]: Analysis/REQ-000015/ux_analysis.md
[REQ-000017]: Analysis/REQ-000017/ux_analysis.md
[REQ-000018]: Analysis/REQ-000018/ux_analysis.md
[REQ-000020]: Analysis/REQ-000020/ux_analysis.md
[REQ-000021]: Analysis/REQ-000021/ux_analysis.md
[REQ-000026]: Analysis/REQ-000026/ux_analysis.md
[REQ-000029]: Analysis/REQ-000029/ux_analysis.md
[REQ-000031]: Analysis/REQ-000031/ux_analysis.md
[REQ-000034]: Analysis/REQ-000034/ux_analysis.md
[REQ-000036]: Analysis/REQ-000036/ux_analysis.md
[REQ-000038]: Analysis/REQ-000038/ux_analysis.md
[REQ-000040]: Analysis/REQ-000040/ux_analysis.md
[REQ-000044]: Analysis/REQ-000044/ux_analysis.md
[REQ-000045]: Analysis/REQ-000045/ux_analysis.md
[REQ-000047]: Analysis/REQ-000047/ux_analysis.md
[REQ-000048]: Analysis/REQ-000048/ux_analysis.md
[REQ-000049]: Analysis/REQ-000049/ux_analysis.md
[REQ-000050]: Analysis/REQ-000050/ux_analysis.md
[REQ-000051]: Analysis/REQ-000051/ux_analysis.md
[REQ-000052]: Analysis/REQ-000052/ux_analysis.md
[REQ-000053]: Analysis/REQ-000053/ux_analysis.md
[REQ-000055]: Analysis/REQ-000055/ux_analysis.md
[REQ-000056]: Analysis/REQ-000056/ux_analysis.md
[REQ-000057]: Analysis/REQ-000057/ux_analysis.md

---

## UX台帳

| UX ID | タイトル | 状態 |
|---|---|---|
| [UX-000101](Definitions/UX-000101/ux_definition.md) | 必要な規則や根拠を読んで使う | 採用 |
| [UX-000102](Definitions/UX-000102/ux_definition.md) | 課題を理解し解き方を決める | 採用 |
| [UX-000103](Definitions/UX-000103/ux_definition.md) | 長期の構想と採用済みの範囲を見直す | 採用 |
| [UX-000104](Definitions/UX-000104/ux_definition.md) | 確認して次の工程へ渡す | 採用 |
| [UX-000105](Definitions/UX-000105/ux_definition.md) | 標準を変更・検証・公開する | 採用 |
| [UX-000106](Definitions/UX-000106/ux_definition.md) | 過去の判断と変更の根拠をたどる | 採用 |
| [UX-000107](Definitions/UX-000107/ux_definition.md) | リポジトリで日常作業を進める | 採用 |
| [UX-000108](Definitions/UX-000108/ux_definition.md) | プロジェクトの現在地を判断する | 採用 |
| [UX-000109](Definitions/UX-000109/ux_definition.md) | 期限を決めて日程の危うさを判断する | 採用 |
| [UX-000110](Definitions/UX-000110/ux_definition.md) | 後回しにした仕事を拾い結果まで追う | 採用 |
| [UX-000111](Definitions/UX-000111/ux_definition.md) | 会議を閉じ論点と宿題を引き継ぐ | 採用 |
| [UX-000112](Definitions/UX-000112/ux_definition.md) | 複数プロジェクトを比較する | 採用 |
| [UX-000113](Definitions/UX-000113/ux_definition.md) | 人が必要な判断を行う | 採用 |
| [UX-000114](Definitions/UX-000114/ux_definition.md) | 対話と構築を往復する | 採用 |
| [UX-000115](Definitions/UX-000115/ux_definition.md) | リモートで情報と結果へ戻る | 採用 |
| [UX-000116](Definitions/UX-000116/ux_definition.md) | 共有環境を利用できる状態に保つ | 採用 |
| [UX-000117](Definitions/UX-000117/ux_definition.md) | 実行基盤を導入・更新・回復する | 採用 |
| [UX-000118](Definitions/UX-000118/ux_definition.md) | 実行の事実を記録して結果を確かめる | 採用 |
| [UX-000119](Definitions/UX-000119/ux_definition.md) | 実行結果を比べて運用を見直す | 採用 |
| [UX-000120](Definitions/UX-000120/ux_definition.md) | データとAIの使われ方を確かめて許可を見直す | 採用 |
| [UX-000121](Definitions/UX-000121/ux_definition.md) | 外部情報を送受信する | 採用 |
| [UX-000122](Definitions/UX-000122/ux_definition.md) | 外に伝えて反応を次の検討に戻す | 採用 |
| [UX-000123](Definitions/UX-000123/ux_definition.md) | 外から報告し対応の結果を受け取る | 採用 |

---

## 利用区分の索引

区分のある経路のみ掲載。提供区分（責任の分類）とは別で、経路単独は全区分指定ではない。

| 経路・区分 | 利用区分 |
|---|---|
| [CH-000005/K001](Definitions/CH-000005/channel_definition.md#ch-000005-k001) | 単体ツール操作 |
| [CH-000005/K002](Definitions/CH-000005/channel_definition.md#ch-000005-k002) | 導入・運用・保守操作 |
| [CH-000006/K001](Definitions/CH-000006/channel_definition.md#ch-000006-k001) | HTTP API |
| [CH-000006/K002](Definitions/CH-000006/channel_definition.md#ch-000006-k002) | MCP |

## CH台帳

「UX提供案」は要求指定とは別にUXで選んだ提供条件。今回の承認範囲に含む。方式を指定していない操作に方式を追加しない。

提供区分はチャネルの責任を見渡すための分類で、成果物の分類ではない。各定義の「提供責任の範囲」に分担を示す。

- 開発標準の提供：規則、成果物・記録
- ソフトウェアの利用：AI対話、専用操作画面、コマンド操作、システム連携
- プロダクトの提供・運営：製品フィードバック、製品情報の公開。受付と回答、掲載と訂正は外部媒体と人の運営でも成立する。

| CH ID | 名称 | 概要 | 状態 | 定義 |
|---|---|---|---|---|
| CH-000001 | 規則 | 作業に合う手順と制約を指示として適用する | 採用 | [定義](Definitions/CH-000001/channel_definition.md) |
| CH-000002 | 成果物・記録 | 成果物や記録を直接読み書きして引き継ぐ | 採用 | [定義](Definitions/CH-000002/channel_definition.md) |
| CH-000003 | AI対話 | 会話で相談し、作業を依頼し、結果を確かめる | 採用 | [定義](Definitions/CH-000003/channel_definition.md) |
| CH-000004 | 専用操作画面 | 製品の画面で対象と現在の状態を見分けて操作する | 採用 | [定義](Definitions/CH-000004/channel_definition.md) |
| CH-000005 | コマンド操作 | 操作と引数を指定し、実行結果を確かめる | 採用 | [定義](Definitions/CH-000005/channel_definition.md) |
| CH-000006 | システム連携 | 製品の機能を呼び出して結果を受け取る | 採用 | [定義](Definitions/CH-000006/channel_definition.md) |
| CH-000007 | 製品フィードバック | 要望、改善提案、不具合、利用結果を受け付け、受領・追加確認・対応と理由を返す | 採用 | [定義](Definitions/CH-000007/channel_definition.md) |
| CH-000008 | 製品情報の公開 | 製品情報、利用条件、変更内容を届け、掲載を確かめて訂正する | 採用 | [定義](Definitions/CH-000008/channel_definition.md) |

IA移行承認: CH-000001 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

IA移行承認: CH-000002 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

IA移行承認: CH-000003 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)

IA移行承認: CH-000004 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

IA移行承認: CH-000005 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

IA移行承認: CH-000006 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

IA移行承認: CH-000007 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)

IA移行承認: CH-000008 [8acc49e64957・対象操作と除外範囲](../99_Roadmap/Changes/CHG-000083/channel-review/discovery-review.md#operations-ux)、[2026-12-21・対象操作の改訂](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)

---

## Checklist

- [x] 誰の何をなぜ良くする製品かを冒頭から短時間で理解できる
- [x] 全REQに個別分析とUX処置があり全UC定義へ到達できる
- [x] UC成果と入力REQの関係および網羅状況を説明できる
- [x] 個別分析と横断合成の詳細を複製せず関係と現在状態を示した
- [x] 全UX定義の登録・状態を照合し、利用者像から仕事の流れと提供責務、共通の体験品質へ進める
- [x] 未確認事項、戻り先および工程移行判断を区別した
- [x] IAへの正式な引き渡しを明示した
- [x] Quality Analysis / UXへの伴走入力を明示した
- [x] UIとSPECが後続で保持するUX ContractをIAへの工程移行と区別した
- [x] 基本図を作成、既存参照、非該当または作成不能として理由付きで処置した
- [x] 横断成果物が個別Definitionの第二の正本になっていない
- [x] 補足へ台帳、網羅状況または必須の引き渡しを退避していない
