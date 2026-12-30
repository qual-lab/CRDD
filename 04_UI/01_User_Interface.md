# ユーザーインターフェース

<a id="environments"></a>
## 操作環境のベース設計（候補）

[選定後の構成判断](Definitions/UI-000021/ui_definition.md#elements) · [利用関係](02_Visual_Design.html#UI-000021~usage) · [移行と採番の記録](../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map) · [共通設計案と適用範囲](Design_System/Products/Workbench/Guidelines/index.html) · [画面とコマンド出力の使用指針](Design_System/Products/Workbench/Guidelines/usage.html) · [別の環境へ実装するときの読み方](../19_Workflows/05_Design_System_Builder.md#部品の構造を問い合わせる)

[正式入力の承認範囲](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)は利用体験113件と情報設計655件。入力版は `2505575ea` の [UX](../02_UX/01_User_Experience.md)・[IA](../03_IA/01_Information_Architecture.md#情報利用索引)。[新体系の設計手順](../99_Roadmap/Changes/CHG-000083/ui-review/25_UI.md)を適用した。上流定義の採用と、以下の操作環境の採用は別の判断。

| 操作環境 | 対応経路 | 目的／場面 | 設計と確認範囲 |
|---|---|---|---|
| [UI-000021 Workbench](Definitions/UI-000021/ui_definition.md) | CH-000004 | 40／92 | [G4：D案（trial.27）を正式採用](02_Visual_Design.html#trials)・[SCR-000021 ソース管理](Definitions/SCR-000021/screen_definition.md)・[SCR-000022 ログイン](Definitions/SCR-000022/screen_definition.md)・[SCR-000023 利用開始](Definitions/SCR-000023/screen_definition.md)・[SCR-000034 プロフィール](Definitions/SCR-000034/screen_definition.md)は内容未承認。G1〜G3・G5はOPEN |
| [UI-000022 単体ツールCLI](Definitions/UI-000022/ui_definition.md) | CH-000005/K001 | 2／3 | G1候補・端末試行前 |
| [UI-000023 導入・運用・保守CLI](Definitions/UI-000023/ui_definition.md) | CH-000005/K002 | 13／21 | G1候補・端末試行前 |

どの操作環境にも共通する設計は、画面を持たない[UI-000024 Standard](Definitions/UI-000024/ui_definition.md)が所有する。
Workbenchはこれを受け継ぐ。

各定義の「操作条件と根拠」から、領域ごとに対象操作と分析を確認できる。目的は環境間で重なる。他の新体系の画面・コマンドは未採番。Workbenchの案選定と、仕様との対応確定・工程移行の承認は別の判断。

### 上流別の分析と適用先

<details>
<summary>CH（8件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [CH-000001 規則](Analysis/CH-000001/ui_analysis.md) | 対象外（理由は分析内） |
| [CH-000002 成果物・記録](Analysis/CH-000002/ui_analysis.md) | 対象外（理由は分析内） |
| [CH-000003 AI対話](Analysis/CH-000003/ui_analysis.md) | 対象外（理由は分析内） |
| [CH-000004 専用操作画面](Analysis/CH-000004/ui_analysis.md) | 021 |
| [CH-000005 コマンド操作](Analysis/CH-000005/ui_analysis.md) | 022・023 |
| [CH-000006 システム連携](Analysis/CH-000006/ui_analysis.md) | 対象外（理由は分析内） |
| [CH-000007 製品フィードバック](Analysis/CH-000007/ui_analysis.md) | 対象外（理由は分析内） |
| [CH-000008 製品情報の公開](Analysis/CH-000008/ui_analysis.md) | 対象外（理由は分析内） |

</details>

<details>
<summary>UC（82件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [UC-000001 小さな着手で今ある前提と次に調べることを知る](Analysis/UC-000001/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000002 今有効な正本を一意に見つけて使う](Analysis/UC-000002/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000003 物語と構造から文書の意味を理解する](Analysis/UC-000003/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000004 困りごとから本当に解く課題を決める](Analysis/UC-000004/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000005 作ったことと問題を解いたことを分けて判断する](Analysis/UC-000005/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000006 長期の構想と採用済みの仕事を区別する](Analysis/UC-000006/ui_analysis.md) | 021 |
| [UC-000007 現状の仕事と比べて選ぶ体験を決める](Analysis/UC-000007/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000008 判断に必要な情報の意味と関係を整理する](Analysis/UC-000008/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000009 使う側が頼れる振る舞いを例と反例から決める](Analysis/UC-000009/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000010 実装前に同じ利用条件で見本を比較して選ぶ](Analysis/UC-000010/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000011 専門的な選択肢を根拠と不確かさ付きで判断する](Analysis/UC-000011/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000012 実装した画面と選んだ見本の違いを確かめる](Analysis/UC-000012/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000013 下流で分かったことを判断の持ち主へ戻す](Analysis/UC-000013/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000014 工程の今の決定と未解決の点を把握する](Analysis/UC-000014/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000015 引き渡された根拠で次工程へ進むか判断する](Analysis/UC-000015/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000016 作り手と異なる視点で結論の妥当性を確かめる](Analysis/UC-000016/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000017 監査・是正・判断を一つの改訂版で閉じる](Analysis/UC-000017/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000018 前の工程の意図と根拠を引き継いで仕事を始める](Analysis/UC-000018/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000019 変更の影響に応じて確認と進め方を選ぶ](Analysis/UC-000019/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000020 意味レビューへ集中できる事前確認](Analysis/UC-000020/ui_analysis.md) | 022 |
| [UC-000021 試験層と現在の保証範囲を理解して選ぶ](Analysis/UC-000021/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000022 今の版の品質と未確認の範囲を判断する](Analysis/UC-000022/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000023 作業・変更・根拠・品質を迷わず辿る](Analysis/UC-000023/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000024 後回しにした仕事を拾い上げて結果まで追う](Analysis/UC-000024/ui_analysis.md) | 021 |
| [UC-000025 過去の推論情報と現在値を区別する](Analysis/UC-000025/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000026 リポジトリ単独で日常作業を続ける](Analysis/UC-000026/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000027 作業の目的を確かめて手元の差分を扱う](Analysis/UC-000027/ui_analysis.md) | 021 |
| [UC-000028 入口を変えても同じ仕事を続ける](Analysis/UC-000028/ui_analysis.md) | 021 |
| [UC-000029 確定した変更を指定した共有先へ送る](Analysis/UC-000029/ui_analysis.md) | 021 |
| [UC-000030 プロジェクトの現在地を根拠と不完全性付きで理解する](Analysis/UC-000030/ui_analysis.md) | 021 |
| [UC-000031 プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ](Analysis/UC-000031/ui_analysis.md) | 021 |
| [UC-000032 版や作業の期限を置くか決める](Analysis/UC-000032/ui_analysis.md) | 021 |
| [UC-000033 残作業と期限から日程を見直すか判断する](Analysis/UC-000033/ui_analysis.md) | 021 |
| [UC-000034 会議の決定候補を整理し、採否と行き先を決める](Analysis/UC-000034/ui_analysis.md) | 021 |
| [UC-000035 会議記録と論点を登録し履歴を保って更新する](Analysis/UC-000035/ui_analysis.md) | 021 |
| [UC-000036 会議当時の決定と現在の宿題を照合する](Analysis/UC-000036/ui_analysis.md) | 021 |
| [UC-000037 宿題を引き受けて進み具合を報告する](Analysis/UC-000037/ui_analysis.md) | 021 |
| [UC-000038 誤登録の影響を確認して削除する](Analysis/UC-000038/ui_analysis.md) | 021 |
| [UC-000039 複数プロジェクトを根拠付きで比較する](Analysis/UC-000039/ui_analysis.md) | 021 |
| [UC-000040 委任範囲と権限を理解して任せる](Analysis/UC-000040/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000041 人が決めた範囲でAIに探索・実行を任せる](Analysis/UC-000041/ui_analysis.md) | 021 |
| [UC-000042 本当に人が決める事項をまとめて判断する](Analysis/UC-000042/ui_analysis.md) | 021 |
| [UC-000043 目的と受入条件で節目を委ねる](Analysis/UC-000043/ui_analysis.md) | 021 |
| [UC-000044 必要な情報を渡し結果を同じ仕事へ戻す](Analysis/UC-000044/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000045 複数のAIに分担を任せ一つの作業として完了を判断する](Analysis/UC-000045/ui_analysis.md) | 021 |
| [UC-000046 委任中の状態と判断要否を理解する](Analysis/UC-000046/ui_analysis.md) | 021 |
| [UC-000047 AIの「完了」の報告をそのまま判断に使う](Analysis/UC-000047/ui_analysis.md) | 021 |
| [UC-000048 失敗後の再試行・回復を選ぶ](Analysis/UC-000048/ui_analysis.md) | 021・023 |
| [UC-000049 切断後も同じ依頼へ戻る](Analysis/UC-000049/ui_analysis.md) | 021 |
| [UC-000050 許可されたリポジトリだけを共有Serverで利用する](Analysis/UC-000050/ui_analysis.md) | 021 |
| [UC-000051 共有環境に最初の管理者を設定する](Analysis/UC-000051/ui_analysis.md) | 023 |
| [UC-000052 共有環境の利用者や役割、登録先を管理する](Analysis/UC-000052/ui_analysis.md) | 021 |
| [UC-000053 既存の管理者が共有環境の管理を再開する](Analysis/UC-000053/ui_analysis.md) | 023 |
| [UC-000054 招待された本人が共有環境の利用を始める](Analysis/UC-000054/ui_analysis.md) | 021 |
| [UC-000055 仕事に必要な標準ツールを迷わず選ぶ](Analysis/UC-000055/ui_analysis.md) | 022 |
| [UC-000056 候補の版を評価し、有効にするか決める](Analysis/UC-000056/ui_analysis.md) | 023 |
| [UC-000057 AIモデル構成を安全に更新・選択する](Analysis/UC-000057/ui_analysis.md) | 021・023 |
| [UC-000058 更新に失敗した環境を以前の版に戻す](Analysis/UC-000058/ui_analysis.md) | 023 |
| [UC-000059 故障した境界と影響範囲を理解する](Analysis/UC-000059/ui_analysis.md) | 021・023 |
| [UC-000060 残存資源を安全に回復・清掃する](Analysis/UC-000060/ui_analysis.md) | 023 |
| [UC-000061 実行時データを安全に保持・清掃する](Analysis/UC-000061/ui_analysis.md) | 023 |
| [UC-000062 実行事実を安全に記録して結果を確かめる](Analysis/UC-000062/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000063 実行事実を根拠付きで振り返る](Analysis/UC-000063/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000064 今のデータの使われ方とAIの動きを確認する](Analysis/UC-000064/ui_analysis.md) | 021 |
| [UC-000065 自分の情報の訂正や削除を依頼する](Analysis/UC-000065/ui_analysis.md) | 021 |
| [UC-000066 データやAIの利用許可を変更・撤回する](Analysis/UC-000066/ui_analysis.md) | 021 |
| [UC-000067 外部に送る情報を許可した範囲にとどめる](Analysis/UC-000067/ui_analysis.md) | 021 |
| [UC-000068 外部から得た情報を確かめ、採否を決める](Analysis/UC-000068/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000069 発信する主張を根拠と照らして原稿にまとめる](Analysis/UC-000069/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000070 公開の可否を判断し、実際の掲載内容を確認する](Analysis/UC-000070/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000071 外部の反応を結果と推測に分けて調べ直す](Analysis/UC-000071/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000072 問題や提案を報告し、元の報告への回答を確かめる](Analysis/UC-000072/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000073 外からの報告を受け取り、対応と理由を返す](Analysis/UC-000073/ui_analysis.md) | 対象外（理由は分析内） |
| [UC-000074 設定済みの共有環境を起動し、利用開始を判断する](Analysis/UC-000074/ui_analysis.md) | 023 |
| [UC-000075 共有環境で今使えるサービスと仕事を確かめる](Analysis/UC-000075/ui_analysis.md) | 021・023 |
| [UC-000076 仕事への影響を判断し、共有環境を安全に停止する](Analysis/UC-000076/ui_analysis.md) | 021・023 |
| [UC-000077 管理を継続できる人に引き継ぐ](Analysis/UC-000077/ui_analysis.md) | 021 |
| [UC-000078 緊急失効の反映を確かめる](Analysis/UC-000078/ui_analysis.md) | 021 |
| [UC-000079 管理不能後に別人への管理責任を再確立する](Analysis/UC-000079/ui_analysis.md) | 021 |
| [UC-000080 一人の利用を終え、残務を引き継ぐ](Analysis/UC-000080/ui_analysis.md) | 021 |
| [UC-000081 移行先で利用を再開できる範囲を決める](Analysis/UC-000081/ui_analysis.md) | 021・023 |
| [UC-000082 共有環境を廃止し、残る責任の引き渡しを確かめる](Analysis/UC-000082/ui_analysis.md) | 021 |

</details>

<details>
<summary>UX（23件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [UX-000101 必要な規則や根拠を読んで使う](Analysis/UX-000101/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000102 課題を理解し解き方を決める](Analysis/UX-000102/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000103 長期の構想と採用済みの範囲を見直す](Analysis/UX-000103/ui_analysis.md) | 021 |
| [UX-000104 確認して次の工程へ渡す](Analysis/UX-000104/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000105 標準を変更・検証・公開する](Analysis/UX-000105/ui_analysis.md) | 022 |
| [UX-000106 過去の判断と変更の根拠をたどる](Analysis/UX-000106/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000107 リポジトリで日常作業を進める](Analysis/UX-000107/ui_analysis.md) | 021 |
| [UX-000108 プロジェクトの現在地を判断する](Analysis/UX-000108/ui_analysis.md) | 021 |
| [UX-000109 期限を決めて日程の危うさを判断する](Analysis/UX-000109/ui_analysis.md) | 021 |
| [UX-000110 後回しにした仕事を拾い結果まで追う](Analysis/UX-000110/ui_analysis.md) | 021 |
| [UX-000111 会議を閉じ論点と宿題を引き継ぐ](Analysis/UX-000111/ui_analysis.md) | 021 |
| [UX-000112 複数プロジェクトを比較する](Analysis/UX-000112/ui_analysis.md) | 021 |
| [UX-000113 人が必要な判断を行う](Analysis/UX-000113/ui_analysis.md) | 021 |
| [UX-000114 対話と構築を往復する](Analysis/UX-000114/ui_analysis.md) | 021 |
| [UX-000115 リモートで情報と結果へ戻る](Analysis/UX-000115/ui_analysis.md) | 021 |
| [UX-000116 共有環境を利用できる状態に保つ](Analysis/UX-000116/ui_analysis.md) | 021・023 |
| [UX-000117 実行基盤を導入・更新・回復する](Analysis/UX-000117/ui_analysis.md) | 021・022・023 |
| [UX-000118 実行の事実を記録して結果を確かめる](Analysis/UX-000118/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000119 実行結果を比べて運用を見直す](Analysis/UX-000119/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000120 データとAIの使われ方を確かめて許可を見直す](Analysis/UX-000120/ui_analysis.md) | 021 |
| [UX-000121 外部情報を送受信する](Analysis/UX-000121/ui_analysis.md) | 021 |
| [UX-000122 外に伝えて反応を次の検討に戻す](Analysis/UX-000122/ui_analysis.md) | 対象外（理由は分析内） |
| [UX-000123 外から報告し対応の結果を受け取る](Analysis/UX-000123/ui_analysis.md) | 対象外（理由は分析内） |

</details>

<details>
<summary>IA（577件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [IA-000001 成果物](Analysis/IA-000001/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000002 成果物の版](Analysis/IA-000002/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000003 実装と設定を再現するための情報](Analysis/IA-000003/ui_analysis.md) | 022 |
| [IA-000004 安定コンテキストID](Analysis/IA-000004/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000005 工程固有の識別子](Analysis/IA-000005/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000006 ローカルキー（ローカルID）](Analysis/IA-000006/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000007 成果物への参照](Analysis/IA-000007/ui_analysis.md) | 021・022 |
| [IA-000008 参照する成果物と箇所](Analysis/IA-000008/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000009 どの改訂版を参照するか](Analysis/IA-000009/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000010 用語](Analysis/IA-000010/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000011 案内と参照先](Analysis/IA-000011/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000012 工程の成果物一覧](Analysis/IA-000012/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000013 成果物の案内](Analysis/IA-000013/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000014 次の工程への引き渡し記録](Analysis/IA-000014/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000015 他工程への引き渡し条件](Analysis/IA-000015/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000016 探索記録](Analysis/IA-000016/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000017 問題認識の確認](Analysis/IA-000017/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000018 解決方針の候補](Analysis/IA-000018/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000019 ドメイン理解](Analysis/IA-000019/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000020 現在の活動](Analysis/IA-000020/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000021 業務理解の根拠](Analysis/IA-000021/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000022 立場と業務ロールの対応](Analysis/IA-000022/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000023 業務上の受け渡し](Analysis/IA-000023/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000024 立場・職種](Analysis/IA-000024/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000025 業務ロール](Analysis/IA-000025/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000026 業務概念](Analysis/IA-000026/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000027 業務概念の結び付き](Analysis/IA-000027/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000028 要求](Analysis/IA-000028/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000029 要求条件](Analysis/IA-000029/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000030 探索台帳](Analysis/IA-000030/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000031 要求台帳](Analysis/IA-000031/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000032 将来検討する候補](Analysis/IA-000032/ui_analysis.md) | 021 |
| [IA-000033 目指す利用体験](Analysis/IA-000033/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000034 利用者像](Analysis/IA-000034/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000035 利用場面](Analysis/IA-000035/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000036 利用チャネル](Analysis/IA-000036/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000037 利用手段の必要性](Analysis/IA-000037/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000038 接点](Analysis/IA-000038/ui_analysis.md) | 021 |
| [IA-000039 接点での行為](Analysis/IA-000039/ui_analysis.md) | 021 |
| [IA-000040 接点間の引き継ぎと結果確認](Analysis/IA-000040/ui_analysis.md) | 021 |
| [IA-000041 UX分析](Analysis/IA-000041/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000042 体験候補](Analysis/IA-000042/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000043 要求条件と利用者が得る成果の対応](Analysis/IA-000043/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000044 場面ごとの分析](Analysis/IA-000044/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000045 要求で後の工程に委ねた問いの検討](Analysis/IA-000045/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000046 未解決事項](Analysis/IA-000046/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000047 UC定義](Analysis/IA-000047/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000048 体験の分岐](Analysis/IA-000048/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000049 失敗からの回復](Analysis/IA-000049/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000050 UC・UX・CHの台帳](Analysis/IA-000050/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000051 体験マップ](Analysis/IA-000051/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000052 利用の流れ](Analysis/IA-000052/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000053 利用場面と開始段階の対応](Analysis/IA-000053/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000054 利用の流れを構成する一段階](Analysis/IA-000054/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000055 段階からの分岐と接続](Analysis/IA-000055/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000056 体験品質](Analysis/IA-000056/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000057 品質の優先判断](Analysis/IA-000057/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000058 提供する支援](Analysis/IA-000058/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000059 UC別IA分析](Analysis/IA-000059/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000060 成果に必要な情報](Analysis/IA-000060/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000061 分析から設計への反映](Analysis/IA-000061/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000062 情報項目の指定](Analysis/IA-000062/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000063 UX別IA分析](Analysis/IA-000063/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000064 各段階で使う情報](Analysis/IA-000064/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000065 利用場面ごとに開始時に確かめる情報](Analysis/IA-000065/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000066 段階間の引き継ぎ](Analysis/IA-000066/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000067 分岐・復帰時の情報](Analysis/IA-000067/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000068 情報型の定義](Analysis/IA-000068/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000069 情報型の構成項目](Analysis/IA-000069/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000070 状態の指定](Analysis/IA-000070/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000071 情報型の制約](Analysis/IA-000071/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000072 情報同士の関係](Analysis/IA-000072/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000073 利用時に必要な情報の関連性](Analysis/IA-000073/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000074 情報マップ](Analysis/IA-000074/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000075 状態定義](Analysis/IA-000075/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000076 状態の意味](Analysis/IA-000076/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000077 状態の遷移](Analysis/IA-000077/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000078 IA台帳](Analysis/IA-000078/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000079 個別定義の台帳項目](Analysis/IA-000079/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000080 操作と表現の定義](Analysis/IA-000080/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000081 接点別の表現](Analysis/IA-000081/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000082 見本の比較](Analysis/IA-000082/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000083 操作と結果の伝達](Analysis/IA-000083/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000084 操作と振る舞いの対応](Analysis/IA-000084/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000085 振る舞いの定義](Analysis/IA-000085/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000086 個別の振る舞い](Analysis/IA-000086/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000087 基本設計](Analysis/IA-000087/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000088 検証した実装と設定](Analysis/IA-000088/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000089 確認結果](Analysis/IA-000089/ui_analysis.md) | 021・022 |
| [IA-000090 是正方針の調整](Analysis/IA-000090/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000091 観点別の評価](Analysis/IA-000091/ui_analysis.md) | 021・022 |
| [IA-000092 確認の前提](Analysis/IA-000092/ui_analysis.md) | 022 |
| [IA-000093 確認結果の判定](Analysis/IA-000093/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000094 指摘と再確認](Analysis/IA-000094/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000095 準拠表明](Analysis/IA-000095/ui_analysis.md) | 022・023 |
| [IA-000096 品質保証の定義](Analysis/IA-000096/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000097 検証義務](Analysis/IA-000097/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000098 検証の設計](Analysis/IA-000098/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000099 検証項目](Analysis/IA-000099/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000100 義務別の評価計画](Analysis/IA-000100/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000101 検証手順](Analysis/IA-000101/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000102 検証結果](Analysis/IA-000102/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000103 検証項目の観測](Analysis/IA-000103/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000104 検証の評価](Analysis/IA-000104/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000105 検証項目の判定](Analysis/IA-000105/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000106 検証義務の評価](Analysis/IA-000106/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000107 現在の品質状態](Analysis/IA-000107/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000108 品質の評価](Analysis/IA-000108/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000109 根拠の有効性](Analysis/IA-000109/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000110 検証義務ごとの進み具合](Analysis/IA-000110/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000111 品質指標の算出根拠](Analysis/IA-000111/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000112 検証で確認した範囲](Analysis/IA-000112/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000113 ロードマップ](Analysis/IA-000113/ui_analysis.md) | 021 |
| [IA-000114 ロードマップ上の目標](Analysis/IA-000114/ui_analysis.md) | 021 |
| [IA-000115 計画](Analysis/IA-000115/ui_analysis.md) | 021 |
| [IA-000116 計画の構成](Analysis/IA-000116/ui_analysis.md) | 021 |
| [IA-000117 目標達成の見通し](Analysis/IA-000117/ui_analysis.md) | 021 |
| [IA-000118 計画上の作業項目](Analysis/IA-000118/ui_analysis.md) | 021 |
| [IA-000119 プロジェクトの現在地](Analysis/IA-000119/ui_analysis.md) | 021 |
| [IA-000120 案件の現況](Analysis/IA-000120/ui_analysis.md) | 021 |
| [IA-000121 次の判断材料](Analysis/IA-000121/ui_analysis.md) | 021 |
| [IA-000122 案件間の比較](Analysis/IA-000122/ui_analysis.md) | 021 |
| [IA-000123 比較対象の案件](Analysis/IA-000123/ui_analysis.md) | 021 |
| [IA-000124 作業手順](Analysis/IA-000124/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000125 手順の一段階](Analysis/IA-000125/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000126 再利用する手法](Analysis/IA-000126/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000127 完了報告](Analysis/IA-000127/ui_analysis.md) | 021 |
| [IA-000128 依頼した範囲と実際の結果の照合](Analysis/IA-000128/ui_analysis.md) | 021 |
| [IA-000129 完了時に残った課題](Analysis/IA-000129/ui_analysis.md) | 021 |
| [IA-000130 完了条件ごとの達成状況](Analysis/IA-000130/ui_analysis.md) | 021・023 |
| [IA-000131 変更](Analysis/IA-000131/ui_analysis.md) | 021 |
| [IA-000132 変更経路の選択と実績](Analysis/IA-000132/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000133 変更対象](Analysis/IA-000133/ui_analysis.md) | 021 |
| [IA-000134 変更の反映先](Analysis/IA-000134/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000135 影響分析](Analysis/IA-000135/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000136 依存先と利用側への影響](Analysis/IA-000136/ui_analysis.md) | 021 |
| [IA-000137 変更対象ごとの調査](Analysis/IA-000137/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000138 発信内容](Analysis/IA-000138/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000139 発信前の探索判断](Analysis/IA-000139/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000140 発信する主張とその根拠](Analysis/IA-000140/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000141 行動を促す場合の案内](Analysis/IA-000141/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000142 媒体ごとの公開](Analysis/IA-000142/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000143 媒体ごとの主張と掲載内容の対応](Analysis/IA-000143/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000144 利用条件の案内](Analysis/IA-000144/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000145 CH別IA分析](Analysis/IA-000145/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000146 利用経路ごとに比較する仕事](Analysis/IA-000146/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000147 経路で共通にする情報と相違点](Analysis/IA-000147/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-000148 経路の切替時に照合する情報](Analysis/IA-000148/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010001 基本理念](Analysis/IA-010001/ui_analysis.md) | 021 |
| [IA-010002 人間とAIの関係](Analysis/IA-010002/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010003 決定権限](Analysis/IA-010003/ui_analysis.md) | 021・023 |
| [IA-010004 信頼と検証](Analysis/IA-010004/ui_analysis.md) | 021 |
| [IA-010005 行動原則](Analysis/IA-010005/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010006 委任の基準](Analysis/IA-010006/ui_analysis.md) | 021 |
| [IA-010007 再委任の基準](Analysis/IA-010007/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010008 作業継続の基準](Analysis/IA-010008/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010009 自己点検と報告の基準](Analysis/IA-010009/ui_analysis.md) | 021 |
| [IA-010010 中断後の確認基準](Analysis/IA-010010/ui_analysis.md) | 021・023 |
| [IA-010011 引き継ぎの基準](Analysis/IA-010011/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010012 提案前の調査範囲](Analysis/IA-010012/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010013 代替案の比較基準](Analysis/IA-010013/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010014 提案の再検討基準](Analysis/IA-010014/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010015 自律性の変更基準](Analysis/IA-010015/ui_analysis.md) | 021 |
| [IA-010016 規則の運用原則](Analysis/IA-010016/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010017 規範の効力](Analysis/IA-010017/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010018 例外を認める基準](Analysis/IA-010018/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010019 適用の判定基準](Analysis/IA-010019/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010020 規則の併用と競合](Analysis/IA-010020/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010021 成果物の構成と記述](Analysis/IA-010021/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010022 用語と出所の記載基準](Analysis/IA-010022/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010023 判断の管理場所](Analysis/IA-010023/ui_analysis.md) | 021 |
| [IA-010024 成果物の構成基準](Analysis/IA-010024/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010025 記述の評価基準](Analysis/IA-010025/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010026 ひな型の整合基準](Analysis/IA-010026/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010027 成果物の識別と履歴](Analysis/IA-010027/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010028 識別体系の基準](Analysis/IA-010028/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010029 識別体系の変更基準](Analysis/IA-010029/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010030 採否の管理基準](Analysis/IA-010030/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010031 改定中の参照基準](Analysis/IA-010031/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010032 判断の継承](Analysis/IA-010032/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010033 規則と個別判断の区別](Analysis/IA-010033/ui_analysis.md) | 021 |
| [IA-010034 判断の記録基準](Analysis/IA-010034/ui_analysis.md) | 021 |
| [IA-010035 判断の再利用条件](Analysis/IA-010035/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010036 判断の参照先](Analysis/IA-010036/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010037 依存関係の管理](Analysis/IA-010037/ui_analysis.md) | 023 |
| [IA-010038 個別に管理する依存関係の選び方](Analysis/IA-010038/ui_analysis.md) | 023 |
| [IA-010039 依存先の版の選択](Analysis/IA-010039/ui_analysis.md) | 023 |
| [IA-010040 依存先の更新基準](Analysis/IA-010040/ui_analysis.md) | 023 |
| [IA-010041 適用状況の追跡基準](Analysis/IA-010041/ui_analysis.md) | 023 |
| [IA-010042 情報の取得と利用](Analysis/IA-010042/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010043 取得範囲の選定基準](Analysis/IA-010043/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010044 情報源の評価基準](Analysis/IA-010044/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010045 同意の要否](Analysis/IA-010045/ui_analysis.md) | 021 |
| [IA-010046 本人の選択の保障](Analysis/IA-010046/ui_analysis.md) | 021 |
| [IA-010047 情報の保護](Analysis/IA-010047/ui_analysis.md) | 021 |
| [IA-010048 保護区分ごとの条件](Analysis/IA-010048/ui_analysis.md) | 021 |
| [IA-010049 アクセスの判定基準](Analysis/IA-010049/ui_analysis.md) | 021・023 |
| [IA-010050 保持と削除の基準](Analysis/IA-010050/ui_analysis.md) | 021・023 |
| [IA-010051 事故への対応基準](Analysis/IA-010051/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010052 外部への送信](Analysis/IA-010052/ui_analysis.md) | 021 |
| [IA-010053 送信範囲の選定基準](Analysis/IA-010053/ui_analysis.md) | 021 |
| [IA-010054 送信許可の判定](Analysis/IA-010054/ui_analysis.md) | 021 |
| [IA-010055 送信許可の再確認](Analysis/IA-010055/ui_analysis.md) | 021 |
| [IA-010056 エージェント（Agent）による分担](Analysis/IA-010056/ui_analysis.md) | 021 |
| [IA-010057 分担に必要な能力](Analysis/IA-010057/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010058 担当の選定基準](Analysis/IA-010058/ui_analysis.md) | 021・023 |
| [IA-010059 分担の設計基準](Analysis/IA-010059/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010060 並行作業の調整基準](Analysis/IA-010060/ui_analysis.md) | 021 |
| [IA-010061 成果の統合基準](Analysis/IA-010061/ui_analysis.md) | 021 |
| [IA-010062 費用と利用枠の比較](Analysis/IA-010062/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010063 支出の許可基準](Analysis/IA-010063/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010064 スキル（Skill）の再利用](Analysis/IA-010064/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010065 専門知識の再利用基準](Analysis/IA-010065/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010066 手法の適用範囲](Analysis/IA-010066/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010067 手法の入出力](Analysis/IA-010067/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010068 手法の中断と再開](Analysis/IA-010068/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010069 手法の選択基準](Analysis/IA-010069/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010070 手法の評価基準](Analysis/IA-010070/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010071 レビュー・監査の共通原則](Analysis/IA-010071/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010072 レビューや監査の選び方](Analysis/IA-010072/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010073 自己点検の基準](Analysis/IA-010073/ui_analysis.md) | 022 |
| [IA-010074 確認者の適格性](Analysis/IA-010074/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010075 作業中の独立確認](Analysis/IA-010075/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010076 対象と版の固定基準](Analysis/IA-010076/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010077 監査の例外と停止](Analysis/IA-010077/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010078 工程レビュー](Analysis/IA-010078/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010079 工程レビューの対象](Analysis/IA-010079/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010080 工程ごとの目的を満たしたかの確認](Analysis/IA-010080/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010081 網羅性の評価](Analysis/IA-010081/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010082 引き渡しの照合](Analysis/IA-010082/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010083 文書監査](Analysis/IA-010083/ui_analysis.md) | 022 |
| [IA-010084 構造の監査基準](Analysis/IA-010084/ui_analysis.md) | 022 |
| [IA-010085 用語の監査基準](Analysis/IA-010085/ui_analysis.md) | 022 |
| [IA-010086 参照先と変更の反映を調べる基準](Analysis/IA-010086/ui_analysis.md) | 022 |
| [IA-010087 責務の監査基準](Analysis/IA-010087/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010088 確認できなかった範囲の扱い](Analysis/IA-010088/ui_analysis.md) | 022 |
| [IA-010089 準拠監査](Analysis/IA-010089/ui_analysis.md) | 022 |
| [IA-010090 準拠の必須条件](Analysis/IA-010090/ui_analysis.md) | 022 |
| [IA-010091 準拠の評価基準](Analysis/IA-010091/ui_analysis.md) | 022 |
| [IA-010092 準拠表明の基準](Analysis/IA-010092/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010093 不足・影響監査](Analysis/IA-010093/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010094 不足の探索基準](Analysis/IA-010094/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010095 影響の調査基準](Analysis/IA-010095/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010096 変更が利用先に伝わったかの確認基準](Analysis/IA-010096/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010097 影響先ごとの対応の確認](Analysis/IA-010097/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010098 指摘管理](Analysis/IA-010098/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010099 指摘の分析基準](Analysis/IA-010099/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010100 是正方針の統合](Analysis/IA-010100/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010101 是正後の再確認](Analysis/IA-010101/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010102 工程共通の開始条件と成果の定義](Analysis/IA-010102/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010103 工程の入力基準](Analysis/IA-010103/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010104 分析と選択の記録基準](Analysis/IA-010104/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010105 工程別の成果物要件](Analysis/IA-010105/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010106 工程別の評価基準](Analysis/IA-010106/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010107 工程成果の採否](Analysis/IA-010107/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010108 工程共通の移行判断](Analysis/IA-010108/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010109 工程間の引き継ぎ基準](Analysis/IA-010109/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010110 通常の移行基準](Analysis/IA-010110/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010111 移行の決定基準](Analysis/IA-010111/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010112 部分移行の基準](Analysis/IA-010112/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010113 移行時の例外](Analysis/IA-010113/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010114 課題探索・要求形成（Discovery）](Analysis/IA-010114/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010115 課題の絞り込み](Analysis/IA-010115/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010116 調査の適用限界](Analysis/IA-010116/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010117 要求範囲の決定基準](Analysis/IA-010117/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010118 要求の分割基準](Analysis/IA-010118/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010119 利用体験（UX）](Analysis/IA-010119/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010120 利用者像と場面の抽出基準](Analysis/IA-010120/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010121 体験の選択基準](Analysis/IA-010121/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010122 利用の流れの確認範囲](Analysis/IA-010122/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010123 利用者とサービスの分担基準](Analysis/IA-010123/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010124 体験品質の判断基準](Analysis/IA-010124/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010125 体験条件の引き渡し基準](Analysis/IA-010125/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010126 情報設計（IA）](Analysis/IA-010126/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010127 情報の構造化基準](Analysis/IA-010127/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010128 情報の可視性の判断基準](Analysis/IA-010128/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010129 設定の継承基準](Analysis/IA-010129/ui_analysis.md) | 021・023 |
| [IA-010130 情報の探索基準](Analysis/IA-010130/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010131 情報設計の引き渡し基準](Analysis/IA-010131/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010132 操作と表現（UI）](Analysis/IA-010132/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010133 表示の判別基準](Analysis/IA-010133/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010134 操作の設計基準](Analysis/IA-010134/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010135 見本との比較基準](Analysis/IA-010135/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010136 視覚表現の選択基準](Analysis/IA-010136/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010137 表現の共通化基準](Analysis/IA-010137/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010138 振る舞い仕様（SPEC）](Analysis/IA-010138/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010139 操作の受付基準](Analysis/IA-010139/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010140 状態変化の記述基準](Analysis/IA-010140/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010141 回復仕様の決定基準](Analysis/IA-010141/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010142 設定の適用基準](Analysis/IA-010142/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010143 受入条件の策定基準](Analysis/IA-010143/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010144 UIとSPECの対応](Analysis/IA-010144/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010145 並行分析の前提](Analysis/IA-010145/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010146 操作と振る舞いの照合基準](Analysis/IA-010146/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010147 直接操作のない振る舞いの照合基準](Analysis/IA-010147/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010148 操作と振る舞いが合わない場合の対応基準](Analysis/IA-010148/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010149 アーキテクチャ](Analysis/IA-010149/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010150 構成の選定基準](Analysis/IA-010150/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010151 状態管理と依存の基準](Analysis/IA-010151/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010152 境界間の保証基準](Analysis/IA-010152/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010153 障害時の設計基準](Analysis/IA-010153/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010154 移行時の保証基準](Analysis/IA-010154/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010155 実装規約の策定基準](Analysis/IA-010155/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010156 実装](Analysis/IA-010156/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010157 開発者試験の範囲](Analysis/IA-010157/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010158 実行の再現基準](Analysis/IA-010158/ui_analysis.md) | 021 |
| [IA-010159 実装規約の適用基準](Analysis/IA-010159/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010160 移行試験の基準](Analysis/IA-010160/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010161 検証](Analysis/IA-010161/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010162 検証実施の前提](Analysis/IA-010162/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010163 検証結果の判定基準](Analysis/IA-010163/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010164 再検証の選定基準](Analysis/IA-010164/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010165 検証後の提言基準](Analysis/IA-010165/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010166 品質保証の戦略と分析](Analysis/IA-010166/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010167 検証の重点化基準](Analysis/IA-010167/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010168 検証義務の設定基準](Analysis/IA-010168/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010169 検証条件の変更基準](Analysis/IA-010169/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010170 品質保証の検証設計](Analysis/IA-010170/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010171 検証手段の設計基準](Analysis/IA-010171/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010172 検証判定の設計基準](Analysis/IA-010172/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010173 専門再確認の適用基準](Analysis/IA-010173/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010174 検証設計の確定基準](Analysis/IA-010174/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010175 品質保証の結果と現在の品質状態](Analysis/IA-010175/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010176 検証記録の対応基準](Analysis/IA-010176/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010177 品質状態の集計基準](Analysis/IA-010177/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010178 検証根拠の有効性基準](Analysis/IA-010178/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010179 ロードマップ管理](Analysis/IA-010179/ui_analysis.md) | 021 |
| [IA-010180 ロードマップの構成基準](Analysis/IA-010180/ui_analysis.md) | 021 |
| [IA-010181 優先順位の設定基準](Analysis/IA-010181/ui_analysis.md) | 021 |
| [IA-010182 未完了事項の追跡](Analysis/IA-010182/ui_analysis.md) | 021 |
| [IA-010183 未完了事項の登録基準](Analysis/IA-010183/ui_analysis.md) | 021 |
| [IA-010184 採否と進行の区別](Analysis/IA-010184/ui_analysis.md) | 021 |
| [IA-010185 対応の引き継ぎ基準](Analysis/IA-010185/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010186 未完了事項の終了基準](Analysis/IA-010186/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010187 計画管理](Analysis/IA-010187/ui_analysis.md) | 021 |
| [IA-010188 計画範囲の選定基準](Analysis/IA-010188/ui_analysis.md) | 021 |
| [IA-010189 節目の設定基準](Analysis/IA-010189/ui_analysis.md) | 021 |
| [IA-010190 期限設定の基準](Analysis/IA-010190/ui_analysis.md) | 021 |
| [IA-010191 提供を約束したとみなす条件](Analysis/IA-010191/ui_analysis.md) | 021 |
| [IA-010192 作業手順の管理](Analysis/IA-010192/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010193 手順化の基準](Analysis/IA-010193/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010194 手順の組み立て基準](Analysis/IA-010194/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010195 手順の結果別の処置](Analysis/IA-010195/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010196 手順を止める条件と再開方法](Analysis/IA-010196/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010197 手順の改廃基準](Analysis/IA-010197/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010198 手順の版の識別基準](Analysis/IA-010198/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010199 進捗とリスクの管理](Analysis/IA-010199/ui_analysis.md) | 021 |
| [IA-010200 進捗指標の算出基準](Analysis/IA-010200/ui_analysis.md) | 021 |
| [IA-010201 作業の停滞を見分ける基準](Analysis/IA-010201/ui_analysis.md) | 021 |
| [IA-010202 日程見通しの評価基準](Analysis/IA-010202/ui_analysis.md) | 021 |
| [IA-010203 計画の見直し基準](Analysis/IA-010203/ui_analysis.md) | 021 |
| [IA-010204 進捗指標の利用限界](Analysis/IA-010204/ui_analysis.md) | 021 |
| [IA-010205 変更管理](Analysis/IA-010205/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010206 変更の追跡基準](Analysis/IA-010206/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010207 変更目的の特定基準](Analysis/IA-010207/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010208 不具合の識別基準](Analysis/IA-010208/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010209 変更単位の選定基準](Analysis/IA-010209/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010210 変更経路の選定基準](Analysis/IA-010210/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010211 変更経緯の追跡基準](Analysis/IA-010211/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010212 変更の各段階を終える基準](Analysis/IA-010212/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010213 変更範囲の再評価基準](Analysis/IA-010213/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010214 変更目的の再検討基準](Analysis/IA-010214/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010215 変更実績の照合基準](Analysis/IA-010215/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010216 反映完了の確認基準](Analysis/IA-010216/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010217 変更終了の判定基準](Analysis/IA-010217/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010218 変更の再開基準](Analysis/IA-010218/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010219 リリース管理](Analysis/IA-010219/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010220 提供対象の識別基準](Analysis/IA-010220/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010221 提供準備の判定基準](Analysis/IA-010221/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010222 提供の決定基準](Analysis/IA-010222/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010223 提供後の確認基準](Analysis/IA-010223/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010224 提供停止の判定基準](Analysis/IA-010224/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010225 発信の目的と内容](Analysis/IA-010225/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010226 発信目的の分析基準](Analysis/IA-010226/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010227 市場・採用探索の適用基準](Analysis/IA-010227/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010228 主張の裏付け基準](Analysis/IA-010228/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010229 発信表現の選定基準](Analysis/IA-010229/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010230 公開と訂正](Analysis/IA-010230/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010231 公開範囲の確認基準](Analysis/IA-010231/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010232 発信に応じて提供できる範囲の確認基準](Analysis/IA-010232/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010233 公開の決定基準](Analysis/IA-010233/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010234 公開内容の訂正基準](Analysis/IA-010234/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010235 発信の効果測定と次の検討への活用](Analysis/IA-010235/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010236 測定の設計基準](Analysis/IA-010236/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010237 反応の評価基準](Analysis/IA-010237/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010238 発信で分かったことを次の検討に渡す基準](Analysis/IA-010238/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010239 標準の導入](Analysis/IA-010239/ui_analysis.md) | 022 |
| [IA-010240 導入範囲の設定基準](Analysis/IA-010240/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010241 初期構築の評価基準](Analysis/IA-010241/ui_analysis.md) | 022 |
| [IA-010242 導入時の役割設定](Analysis/IA-010242/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010243 標準と補足の識別基準](Analysis/IA-010243/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010244 導入開始の判定基準](Analysis/IA-010244/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010245 適用中の標準の管理と切替](Analysis/IA-010245/ui_analysis.md) | 023 |
| [IA-010246 適用版の識別基準](Analysis/IA-010246/ui_analysis.md) | 023 |
| [IA-010247 移行範囲の選定基準](Analysis/IA-010247/ui_analysis.md) | 023 |
| [IA-010248 切替手順の成立基準](Analysis/IA-010248/ui_analysis.md) | 023 |
| [IA-010249 移行の独立確認基準](Analysis/IA-010249/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010250 適用版の切替判断](Analysis/IA-010250/ui_analysis.md) | 023 |
| [IA-010251 標準化の判断](Analysis/IA-010251/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010252 標準化の適否](Analysis/IA-010252/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010253 標準化候補の審査基準](Analysis/IA-010253/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010254 外部報告の受付基準](Analysis/IA-010254/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010255 標準の改定と発行](Analysis/IA-010255/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010256 標準改定の影響確認基準](Analysis/IA-010256/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010257 標準の改定に必要な承認の選び方](Analysis/IA-010257/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010258 標準発行の判断基準](Analysis/IA-010258/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-010259 発行後の訂正基準](Analysis/IA-010259/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020001 委任範囲](Analysis/IA-020001/ui_analysis.md) | 021 |
| [IA-020002 仕事ごとの委任](Analysis/IA-020002/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020003 委任の限界](Analysis/IA-020003/ui_analysis.md) | 021 |
| [IA-020004 判断事項](Analysis/IA-020004/ui_analysis.md) | 021 |
| [IA-020005 判断の前提](Analysis/IA-020005/ui_analysis.md) | 021 |
| [IA-020006 判断の選択肢](Analysis/IA-020006/ui_analysis.md) | 021 |
| [IA-020007 回答を待つ範囲](Analysis/IA-020007/ui_analysis.md) | 021 |
| [IA-020008 判断（Decision）](Analysis/IA-020008/ui_analysis.md) | 021・023 |
| [IA-020009 判断の根拠と適用範囲](Analysis/IA-020009/ui_analysis.md) | 021 |
| [IA-020010 選択肢ごとの判断](Analysis/IA-020010/ui_analysis.md) | 021 |
| [IA-020011 判断の有効性と反映](Analysis/IA-020011/ui_analysis.md) | 021 |
| [IA-020012 判断の反映先](Analysis/IA-020012/ui_analysis.md) | 021 |
| [IA-020013 分担](Analysis/IA-020013/ui_analysis.md) | 021 |
| [IA-020014 担当の割り当て](Analysis/IA-020014/ui_analysis.md) | 021 |
| [IA-020015 分担した成果の受け渡し](Analysis/IA-020015/ui_analysis.md) | 021 |
| [IA-020016 指摘](Analysis/IA-020016/ui_analysis.md) | 021・022 |
| [IA-020017 指摘の根拠](Analysis/IA-020017/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020018 箇所ごとの是正](Analysis/IA-020018/ui_analysis.md) | 021 |
| [IA-020019 指摘の影響箇所](Analysis/IA-020019/ui_analysis.md) | 022 |
| [IA-020020 本人の同意](Analysis/IA-020020/ui_analysis.md) | 021 |
| [IA-020021 同意を求める条件](Analysis/IA-020021/ui_analysis.md) | 021 |
| [IA-020022 意思表示](Analysis/IA-020022/ui_analysis.md) | 021 |
| [IA-020023 本人からの訂正・削除依頼](Analysis/IA-020023/ui_analysis.md) | 021 |
| [IA-020024 訂正・削除を求めた箇所](Analysis/IA-020024/ui_analysis.md) | 021 |
| [IA-020025 操作の許可](Analysis/IA-020025/ui_analysis.md) | 021・023 |
| [IA-020026 操作を認める範囲](Analysis/IA-020026/ui_analysis.md) | 021 |
| [IA-020027 操作の許可根拠](Analysis/IA-020027/ui_analysis.md) | 021 |
| [IA-020028 情報の受け渡し](Analysis/IA-020028/ui_analysis.md) | 021 |
| [IA-020029 送受信の判断](Analysis/IA-020029/ui_analysis.md) | 021 |
| [IA-020030 受け渡した範囲](Analysis/IA-020030/ui_analysis.md) | 021 |
| [IA-020031 取得した情報の評価](Analysis/IA-020031/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020032 プロジェクト](Analysis/IA-020032/ui_analysis.md) | 021 |
| [IA-020033 案件の基本情報](Analysis/IA-020033/ui_analysis.md) | 021 |
| [IA-020034 案件の参照先](Analysis/IA-020034/ui_analysis.md) | 021 |
| [IA-020035 情報源](Analysis/IA-020035/ui_analysis.md) | 021 |
| [IA-020036 記録の出所](Analysis/IA-020036/ui_analysis.md) | 021 |
| [IA-020037 参照の限界](Analysis/IA-020037/ui_analysis.md) | 021 |
| [IA-020038 共有分析](Analysis/IA-020038/ui_analysis.md) | 021 |
| [IA-020039 共有する解釈](Analysis/IA-020039/ui_analysis.md) | 021 |
| [IA-020040 解釈の訂正と移管](Analysis/IA-020040/ui_analysis.md) | 021 |
| [IA-020041 期限](Analysis/IA-020041/ui_analysis.md) | 021 |
| [IA-020042 期限の設定履歴](Analysis/IA-020042/ui_analysis.md) | 021 |
| [IA-020043 日程の評価](Analysis/IA-020043/ui_analysis.md) | 021 |
| [IA-020044 未完了事項](Analysis/IA-020044/ui_analysis.md) | 021 |
| [IA-020045 未完了事項の由来](Analysis/IA-020045/ui_analysis.md) | 021 |
| [IA-020046 未完了事項への対応](Analysis/IA-020046/ui_analysis.md) | 021 |
| [IA-020047 リポジトリ](Analysis/IA-020047/ui_analysis.md) | 021 |
| [IA-020048 履歴の比較](Analysis/IA-020048/ui_analysis.md) | 021 |
| [IA-020049 作業領域](Analysis/IA-020049/ui_analysis.md) | 021 |
| [IA-020050 作業の基点](Analysis/IA-020050/ui_analysis.md) | 021 |
| [IA-020051 切り替え前の仕事と再開に必要な情報](Analysis/IA-020051/ui_analysis.md) | 021 |
| [IA-020052 差分](Analysis/IA-020052/ui_analysis.md) | 021 |
| [IA-020053 変更部分](Analysis/IA-020053/ui_analysis.md) | 021 |
| [IA-020054 変更部分の反映](Analysis/IA-020054/ui_analysis.md) | 021 |
| [IA-020055 差分の破棄判断](Analysis/IA-020055/ui_analysis.md) | 021 |
| [IA-020056 共有先への送信](Analysis/IA-020056/ui_analysis.md) | 021 |
| [IA-020057 送信する履歴](Analysis/IA-020057/ui_analysis.md) | 021 |
| [IA-020058 送信結果の照合](Analysis/IA-020058/ui_analysis.md) | 021 |
| [IA-020059 会議記録](Analysis/IA-020059/ui_analysis.md) | 021 |
| [IA-020060 会議で扱った内容](Analysis/IA-020060/ui_analysis.md) | 021 |
| [IA-020061 会議の終了確認](Analysis/IA-020061/ui_analysis.md) | 021 |
| [IA-020062 記録の訂正と削除](Analysis/IA-020062/ui_analysis.md) | 021 |
| [IA-020063 議題ごとの記録](Analysis/IA-020063/ui_analysis.md) | 021 |
| [IA-020064 会議で挙がった検討候補](Analysis/IA-020064/ui_analysis.md) | 021 |
| [IA-020065 候補の出所](Analysis/IA-020065/ui_analysis.md) | 021 |
| [IA-020066 候補の振り分け](Analysis/IA-020066/ui_analysis.md) | 021 |
| [IA-020067 論点](Analysis/IA-020067/ui_analysis.md) | 021 |
| [IA-020068 論点の経緯](Analysis/IA-020068/ui_analysis.md) | 021 |
| [IA-020069 論点の検討状況](Analysis/IA-020069/ui_analysis.md) | 021 |
| [IA-020070 宿題](Analysis/IA-020070/ui_analysis.md) | 021 |
| [IA-020071 宿題の約束](Analysis/IA-020071/ui_analysis.md) | 021 |
| [IA-020072 宿題の進捗](Analysis/IA-020072/ui_analysis.md) | 021 |
| [IA-020073 進捗報告に対する依頼者の確認](Analysis/IA-020073/ui_analysis.md) | 021 |
| [IA-020074 目標（Objective）](Analysis/IA-020074/ui_analysis.md) | 021 |
| [IA-020075 達成したいこと](Analysis/IA-020075/ui_analysis.md) | 021 |
| [IA-020076 目標の達成評価](Analysis/IA-020076/ui_analysis.md) | 021 |
| [IA-020077 節目](Analysis/IA-020077/ui_analysis.md) | 021 |
| [IA-020078 到達点の条件](Analysis/IA-020078/ui_analysis.md) | 021 |
| [IA-020079 節目の受入](Analysis/IA-020079/ui_analysis.md) | 021 |
| [IA-020080 作業の依頼（Request）](Analysis/IA-020080/ui_analysis.md) | 021・023 |
| [IA-020081 依頼の照会](Analysis/IA-020081/ui_analysis.md) | 021 |
| [IA-020082 依頼の内容](Analysis/IA-020082/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020083 依頼の受付](Analysis/IA-020083/ui_analysis.md) | 021・023 |
| [IA-020084 作業（Task）](Analysis/IA-020084/ui_analysis.md) | 021・022・023 |
| [IA-020085 作業の目的と条件](Analysis/IA-020085/ui_analysis.md) | 021 |
| [IA-020086 作業の進行](Analysis/IA-020086/ui_analysis.md) | 021 |
| [IA-020087 試行（Attempt）](Analysis/IA-020087/ui_analysis.md) | 021・022・023 |
| [IA-020088 試行の実施](Analysis/IA-020088/ui_analysis.md) | 021・023 |
| [IA-020089 試行の経過](Analysis/IA-020089/ui_analysis.md) | 021 |
| [IA-020090 取消しの依頼](Analysis/IA-020090/ui_analysis.md) | 021 |
| [IA-020091 取り消したい範囲](Analysis/IA-020091/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020092 取消しの結果の確認](Analysis/IA-020092/ui_analysis.md) | 021 |
| [IA-020093 仕事全体の実行結果（Result）](Analysis/IA-020093/ui_analysis.md) | 021 |
| [IA-020094 操作ごとの実行状況と影響](Analysis/IA-020094/ui_analysis.md) | 021・023 |
| [IA-020095 必要な結果がそろったかの確認](Analysis/IA-020095/ui_analysis.md) | 021・023 |
| [IA-020096 受け取る結果の照合条件](Analysis/IA-020096/ui_analysis.md) | 021 |
| [IA-020097 依頼者側に届いた作業結果](Analysis/IA-020097/ui_analysis.md) | 021 |
| [IA-020098 実行状況の観測記録](Analysis/IA-020098/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020099 観測に基づく改善案](Analysis/IA-020099/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020100 指標ごとの観測](Analysis/IA-020100/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020101 観測の出所](Analysis/IA-020101/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020102 実行記録の保存操作](Analysis/IA-020102/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020103 記録の由来](Analysis/IA-020103/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020104 実行記録の保存結果](Analysis/IA-020104/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020105 作業で生じた残存物](Analysis/IA-020105/ui_analysis.md) | 023 |
| [IA-020106 残存物の発生元と管理者](Analysis/IA-020106/ui_analysis.md) | 023 |
| [IA-020107 残存物の保管条件](Analysis/IA-020107/ui_analysis.md) | 023 |
| [IA-020108 回復](Analysis/IA-020108/ui_analysis.md) | 021・023 |
| [IA-020109 回復対象](Analysis/IA-020109/ui_analysis.md) | 023 |
| [IA-020110 回復の経過](Analysis/IA-020110/ui_analysis.md) | 021・023 |
| [IA-020111 実行環境](Analysis/IA-020111/ui_analysis.md) | 021・022・023 |
| [IA-020112 実行環境の構成](Analysis/IA-020112/ui_analysis.md) | 021・022・023 |
| [IA-020113 機能の確認](Analysis/IA-020113/ui_analysis.md) | 021・022・023 |
| [IA-020114 AIの選定](Analysis/IA-020114/ui_analysis.md) | 021・022・023 |
| [IA-020115 AIの候補](Analysis/IA-020115/ui_analysis.md) | 021・023 |
| [IA-020116 AIの適用判断](Analysis/IA-020116/ui_analysis.md) | 021・022・023 |
| [IA-020117 設定項目の指定](Analysis/IA-020117/ui_analysis.md) | 021・023 |
| [IA-020118 AIの構成](Analysis/IA-020118/ui_analysis.md) | 021・023 |
| [IA-020119 推論設定](Analysis/IA-020119/ui_analysis.md) | 021・023 |
| [IA-020120 障害の影響](Analysis/IA-020120/ui_analysis.md) | 021・022・023 |
| [IA-020121 障害の発生点](Analysis/IA-020121/ui_analysis.md) | 021・023 |
| [IA-020122 仕事別の障害影響](Analysis/IA-020122/ui_analysis.md) | 021・022・023 |
| [IA-020123 利用者](Analysis/IA-020123/ui_analysis.md) | 021 |
| [IA-020124 本人の登録](Analysis/IA-020124/ui_analysis.md) | 021・023 |
| [IA-020125 共有環境の役割](Analysis/IA-020125/ui_analysis.md) | 021・023 |
| [IA-020126 外部の本人確認先](Analysis/IA-020126/ui_analysis.md) | 021・023 |
| [IA-020127 管理操作の確認](Analysis/IA-020127/ui_analysis.md) | 021・023 |
| [IA-020128 共有対象](Analysis/IA-020128/ui_analysis.md) | 021 |
| [IA-020129 共有先への登録](Analysis/IA-020129/ui_analysis.md) | 021 |
| [IA-020130 本人ごとの利用範囲](Analysis/IA-020130/ui_analysis.md) | 021・023 |
| [IA-020131 招待](Analysis/IA-020131/ui_analysis.md) | 021 |
| [IA-020132 招待の宛先](Analysis/IA-020132/ui_analysis.md) | 021 |
| [IA-020133 招待の効力](Analysis/IA-020133/ui_analysis.md) | 021 |
| [IA-020134 共有環境の管理状態](Analysis/IA-020134/ui_analysis.md) | 021・023 |
| [IA-020135 初期設定の確認](Analysis/IA-020135/ui_analysis.md) | 023 |
| [IA-020136 管理者と本人確認先の再設定](Analysis/IA-020136/ui_analysis.md) | 021・023 |
| [IA-020137 利用資格](Analysis/IA-020137/ui_analysis.md) | 021・023 |
| [IA-020138 接点での本人確認](Analysis/IA-020138/ui_analysis.md) | 021 |
| [IA-020139 資格の有効範囲](Analysis/IA-020139/ui_analysis.md) | 021・023 |
| [IA-020140 リリース](Analysis/IA-020140/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020141 提供する範囲](Analysis/IA-020141/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020142 提供結果](Analysis/IA-020142/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020143 依存先](Analysis/IA-020143/ui_analysis.md) | 023 |
| [IA-020144 依存関係](Analysis/IA-020144/ui_analysis.md) | 023 |
| [IA-020145 適用版の切替](Analysis/IA-020145/ui_analysis.md) | 023 |
| [IA-020146 標準の適用](Analysis/IA-020146/ui_analysis.md) | 022・023 |
| [IA-020147 標準の利用条件](Analysis/IA-020147/ui_analysis.md) | 022 |
| [IA-020148 適用先での差異](Analysis/IA-020148/ui_analysis.md) | 023 |
| [IA-020149 標準の改定](Analysis/IA-020149/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020150 標準改定の根拠](Analysis/IA-020150/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020151 標準改定の影響](Analysis/IA-020151/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020152 外部の反応](Analysis/IA-020152/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020153 公開後に確認した反応](Analysis/IA-020153/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020154 反応の解釈](Analysis/IA-020154/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020155 外部からの報告](Analysis/IA-020155/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020156 報告の内容](Analysis/IA-020156/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020157 報告への応答](Analysis/IA-020157/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020158 報告を受けて決めた対応](Analysis/IA-020158/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020159 報告に追加した材料](Analysis/IA-020159/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020160 共有サーバーの稼働確認](Analysis/IA-020160/ui_analysis.md) | 023 |
| [IA-020161 サービスと仕事の利用可否](Analysis/IA-020161/ui_analysis.md) | 021・023 |
| [IA-020162 接続できないときの利用案内](Analysis/IA-020162/ui_analysis.md) | 対象外（理由は分析内） |
| [IA-020163 受付済みの実行予定](Analysis/IA-020163/ui_analysis.md) | 021・023 |
| [IA-020164 共有環境の停止判断と結果](Analysis/IA-020164/ui_analysis.md) | 021・023 |
| [IA-020165 停止による仕事への影響](Analysis/IA-020165/ui_analysis.md) | 021・023 |
| [IA-020166 再確立の事前指定](Analysis/IA-020166/ui_analysis.md) | 021 |
| [IA-020167 管理責任の変更](Analysis/IA-020167/ui_analysis.md) | 021 |
| [IA-020168 利用終了](Analysis/IA-020168/ui_analysis.md) | 021 |
| [IA-020169 共有環境の移行](Analysis/IA-020169/ui_analysis.md) | 021・023 |
| [IA-020170 共有環境の廃止](Analysis/IA-020170/ui_analysis.md) | 021 |

</details>

<details>
<summary>LIF（28件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [LIF-000001 探索記録と定義](Analysis/LIF-000001/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-000002 次工程の正式入力](Analysis/LIF-000002/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-000003 レビュー・監査の指摘](Analysis/LIF-000003/ui_analysis.md) | 021・022 |
| [LIF-000004 現在の品質](Analysis/LIF-000004/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-000005 準拠表明の可否](Analysis/LIF-000005/ui_analysis.md) | 022・023 |
| [LIF-000006 未完了事項](Analysis/LIF-000006/ui_analysis.md) | 021 |
| [LIF-000007 変更記録](Analysis/LIF-000007/ui_analysis.md) | 021 |
| [LIF-000008 提供先ごとのリリース](Analysis/LIF-000008/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-000009 媒体ごとの公開と、反応に対応する掲載版の特定](Analysis/LIF-000009/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-000010 手順の版](Analysis/LIF-000010/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-020001 判断の有効性と反映](Analysis/LIF-020001/ui_analysis.md) | 021 |
| [LIF-020002 本人の同意と操作の許可](Analysis/LIF-020002/ui_analysis.md) | 021・023 |
| [LIF-020003 設定項目の指定と反映](Analysis/LIF-020003/ui_analysis.md) | 021・022・023 |
| [LIF-020004 記録の保持](Analysis/LIF-020004/ui_analysis.md) | 023 |
| [LIF-020005 期限](Analysis/LIF-020005/ui_analysis.md) | 021 |
| [LIF-020006 中断した操作の結果と回復](Analysis/LIF-020006/ui_analysis.md) | 021・023 |
| [LIF-020007 外部からの報告と回答の到達](Analysis/LIF-020007/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-020008 利用先ごとの標準・依存先の版](Analysis/LIF-020008/ui_analysis.md) | 023 |
| [LIF-020009 会議と宿題](Analysis/LIF-020009/ui_analysis.md) | 021 |
| [LIF-020010 依頼の受付と結果の受領](Analysis/LIF-020010/ui_analysis.md) | 021・023 |
| [LIF-020011 作業・試行の進行と取消し](Analysis/LIF-020011/ui_analysis.md) | 021 |
| [LIF-020012 節目の達成](Analysis/LIF-020012/ui_analysis.md) | 021 |
| [LIF-020013 実行記録の保存状況](Analysis/LIF-020013/ui_analysis.md) | 対象外（理由は分析内） |
| [LIF-020014 手元の変更と共有先への反映](Analysis/LIF-020014/ui_analysis.md) | 021 |
| [LIF-020015 環境ごとの利用可否](Analysis/LIF-020015/ui_analysis.md) | 021・022・023 |
| [LIF-020016 共有利用の開始と終了](Analysis/LIF-020016/ui_analysis.md) | 021・023 |
| [LIF-020017 共有環境の稼働・利用可否と停止結果](Analysis/LIF-020017/ui_analysis.md) | 021・023 |
| [LIF-020018 共有環境の管理継続と引き渡し](Analysis/LIF-020018/ui_analysis.md) | 021 |

</details>

<details>
<summary>REL（46件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [REL-000001 変更時の判断と現在の前提を比べる](Analysis/REL-000001/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-000002 確認結果から判断の背景を知る](Analysis/REL-000002/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-000003 変更から実際に直した箇所を読む](Analysis/REL-000003/ui_analysis.md) | 021 |
| [REL-000004 採用案から元の困りごとを確かめる](Analysis/REL-000004/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-000005 実装と比べるべき見本を特定する](Analysis/REL-000005/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-000006 構想のうち計画に採った部分を見分ける](Analysis/REL-000006/ui_analysis.md) | 021 |
| [REL-000007 次工程に渡せる版を確かめる](Analysis/REL-000007/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-000008 変更後も使える検証根拠を選ぶ](Analysis/REL-000008/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-010001 案内から現在使える規則に戻る](Analysis/REL-010001/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020001 前回から残る宿題を議題に戻す](Analysis/REL-020001/ui_analysis.md) | 021 |
| [REL-020002 会議から今の案件の状況を知る](Analysis/REL-020002/ui_analysis.md) | 021 |
| [REL-020003 同じ論点を扱った会議を振り返る](Analysis/REL-020003/ui_analysis.md) | 021 |
| [REL-020004 論点が影響する要求・設計・変更を知る](Analysis/REL-020004/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020005 会議当時の約束と今の宿題を照合する](Analysis/REL-020005/ui_analysis.md) | 021 |
| [REL-020006 宿題を進めている作業の状況を知る](Analysis/REL-020006/ui_analysis.md) | 021 |
| [REL-020007 宿題の遅れでどの節目が動くか見積もる](Analysis/REL-020007/ui_analysis.md) | 021 |
| [REL-020008 誤登録を消す前に残す仕事を見分ける](Analysis/REL-020008/ui_analysis.md) | 021 |
| [REL-020009 以前見送った案をもう一度検討する](Analysis/REL-020009/ui_analysis.md) | 021 |
| [REL-020010 回答で進められる範囲を確かめる](Analysis/REL-020010/ui_analysis.md) | 021 |
| [REL-020011 待ち時間に進められる仕事を探す](Analysis/REL-020011/ui_analysis.md) | 021 |
| [REL-020012 進捗の要約から停止の根拠に戻る](Analysis/REL-020012/ui_analysis.md) | 021 |
| [REL-020013 期限の変更前後で遅れを確かめる](Analysis/REL-020013/ui_analysis.md) | 021 |
| [REL-020014 保留した理由から再開の可否を調べる](Analysis/REL-020014/ui_analysis.md) | 021 |
| [REL-020015 比較した案件の数字を確かめる](Analysis/REL-020015/ui_analysis.md) | 021 |
| [REL-020016 節目で確認する作業を見分ける](Analysis/REL-020016/ui_analysis.md) | 021 |
| [REL-020017 完了報告から次に片付ける仕事を選ぶ](Analysis/REL-020017/ui_analysis.md) | 021 |
| [REL-020018 共有先で反映された版を確かめる](Analysis/REL-020018/ui_analysis.md) | 021 |
| [REL-020019 切断前の依頼に戻って受付を調べる](Analysis/REL-020019/ui_analysis.md) | 021 |
| [REL-020020 受け取った結果を今回の条件と照合する](Analysis/REL-020020/ui_analysis.md) | 021 |
| [REL-020021 登録の変更前に現在の許可を確かめる](Analysis/REL-020021/ui_analysis.md) | 021 |
| [REL-020022 以前の管理者として回復したか調べる](Analysis/REL-020022/ui_analysis.md) | 023 |
| [REL-020023 切替に失敗した環境を元に戻す](Analysis/REL-020023/ui_analysis.md) | 023 |
| [REL-020024 環境の不調時に使える代替手段を探す](Analysis/REL-020024/ui_analysis.md) | 021・023 |
| [REL-020025 清掃後も残る資源を特定する](Analysis/REL-020025/ui_analysis.md) | 023 |
| [REL-020026 実行事実と保存の成否を照合する](Analysis/REL-020026/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020027 改善案の比較条件を確かめる](Analysis/REL-020027/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020028 本人が求めた訂正・削除の範囲を確かめる](Analysis/REL-020028/ui_analysis.md) | 021 |
| [REL-020029 撤回した選択の反映を確かめる](Analysis/REL-020029/ui_analysis.md) | 021 |
| [REL-020030 外部に渡った情報と送信許可を比べる](Analysis/REL-020030/ui_analysis.md) | 021 |
| [REL-020031 反応があった当時の主張をたどる](Analysis/REL-020031/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020032 外からの声を次の探索に生かす](Analysis/REL-020032/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020033 報告への回答を提出時の内容と照合する](Analysis/REL-020033/ui_analysis.md) | 対象外（理由は分析内） |
| [REL-020034 今回の稼働から利用を案内できる範囲を確かめる](Analysis/REL-020034/ui_analysis.md) | 023 |
| [REL-020035 停止前の判断と停止後に残る仕事を照合する](Analysis/REL-020035/ui_analysis.md) | 023 |
| [REL-020036 交代後に誰が管理を続けられるか確かめる](Analysis/REL-020036/ui_analysis.md) | 021 |
| [REL-020037 切替後も移行元に残る仕事を探す](Analysis/REL-020037/ui_analysis.md) | 021 |

</details>

<details>
<summary>MAP（4件）</summary>

| 分析 | 操作環境（下3桁）・処置 |
|---|---|
| [MAP-000001 CRDD全体の情報体系](Analysis/MAP-000001/ui_analysis.md) | 021・022・023 |
| [MAP-000002 成果物モデル全体](Analysis/MAP-000002/ui_analysis.md) | 021・022・023 |
| [MAP-000003 規則モデル全体](Analysis/MAP-000003/ui_analysis.md) | 021・022・023 |
| [MAP-000004 業務・実行情報モデル全体](Analysis/MAP-000004/ui_analysis.md) | 021・022・023 |

</details>

## 旧契約の参照範囲

以下は切替前の17契約とその検証・SPEC対応を追うための記録。[旧52分析](History/)は当時の入力を扱う。旧定義・構成設計から従来の分析パスに来た場合は冒頭の「切替前の分析」を参照。同番号の現行IAへ意味を移さない。

> [再編前のIA番号と対応](../99_Roadmap/Changes/CHG-000083/ia-cutover.md)。以降の件数・状態・引き渡しは旧版に限る。

最終更新日: 2026-12-22

状態: 更新候補（2026-10-12の鍵提示方式をUI／SPEC Detailまで伝播・限定再レビュー済み（鍵提示方式伝播差分、全重大度0）。旧限定Pass／Hashは履歴。Architecture／Quality／Source・実画面・全体Readyは未成立）
担当責任者: Qual-Lab
対象版: v0.22.0候補（公開基準版: v0.21.0）
工程規則: [UI](../25_UI.md)、[UIと振る舞い仕様の対応レビュー](../24_UI_Behavior_Specification.md)

## 1. UI工程で解くこと

UI工程は、利用者成果を表すUC定義と、利用者が見分ける情報を表すIA定義を組み合わせ、認識・操作・表示状態・Feedbackとして使えるUI契約へ変換する。

```text
UC定義 ── 利用者が何を達成したいか ─→ UX観点のUI分析 ─┐
                                                       ├─→ UI定義
IA定義 ── 何を見分け、どう辿るか ────→ IA観点のUI分析 ─┘

REQ
 └─ UXを介した上流トレースとして辿る
    UIの直接入力にはしない
```

旧版の個別分析は[History](History/)に、現在有効なUI契約は[Definitions](Definitions/)に置く。`History/UC-*`は全UXを利用者観点で、`History/IA-*`は全IAを情報設計観点で独立して分析する。双方の分析は相手の正本を直接読んで不足を補完せず、UI定義で初めて対応付ける。これにより、利用者成果と情報構造のどちらか一方を暗黙の考慮へ退避しない。画面全体を横断した構造は、[表示面と領域](02_Surface_and_Region_Model.md)、[操作と表示状態](03_Interaction_and_State_Model.md)、[視覚表現とアクセシビリティ](04_Visual_and_Accessibility_Direction.md)、[UIとSPECの引き渡し](05_UI_SPEC_Handoff.md)へ投影する。現行実装との照合は[現行Interface参照](06_Current_Interface_Reference.md)に残す。

共有Serverでは、外部ログイン、Gitホスト連携、リポジトリへの内容アクセス、管理の可否を表示上も分ける。登録解除は対象の登録だけを取り除き、リポジトリ本体の削除や開始済み処理の取消完了を意味しない。結果不明では完了と表示せず、現在状態の確認へ案内する。初回設定と管理者復旧の導線は[Workbenchの現行画面設計](Details/02_Workbench_Screen_Architecture.md#13-現行ui-000008契約の追補投影)を参照する。

## 2. 入力と網羅状況

| 入力 | 件数 | 現在の処置 |
|---|---:|---|
| UC定義 | 32 | 固定範囲の各成果を`History/UC-*/ui_analysis.md`で個別分析する |
| IA定義 | 20 | 全件を`History/IA-*/ui_analysis.md`で情報設計観点から個別分析する |
| UI分析（UX観点） | 32 | 引き渡されたUXを一件ずつ分析し、利用者成果、認識、操作、Feedback、体験差を導く |
| UI分析（IA観点） | 20 | 全IAを一件ずつ分析し、情報、状態、関係、可視性、優先順位、導線を導く |
| UI定義 | 17 | 独立して変更・検証するUI契約へ統合する |

## 3. UI定義台帳

| UI | 利用者が使うInterface契約 | 主な入力UC | 主な入力IA |
|---|---|---|---|
| [UI-000001](Definitions/UI-000001/ui_definition.md) | 事前検査と意味レビューへの案内 | `UC-000020` | `IA-000001` |
| [UI-000002](Definitions/UI-000002/ui_definition.md) | 委任・実行状態・判断 | `UC-000040`、`UC-000046` | `IA-000002`、`IA-000003` |
| [UI-000003](Definitions/UI-000003/ui_definition.md) | 失敗後の再試行・回復・清掃 | `UC-000048`、`UC-000060` | `IA-000003`、`IA-000012` |
| [UI-000004](Definitions/UI-000004/ui_definition.md) | Project・節目・Portfolioの状況把握 | `UC-000043`、`UC-000030`、`UC-000039`、`UC-000027` | `IA-000002`、`IA-000006`、`IA-000023` |
| [UI-000005](Definitions/UI-000005/ui_definition.md) | 実行事実と故障境界の診断 | `UC-000063`、`UC-000059` | `IA-000004`、`IA-000020` |
| [UI-000006](Definitions/UI-000006/ui_definition.md) | Repository内作業と対象選択 | `UC-000026`、`UC-000031`、`UC-000027` | `IA-000006`、`IA-000007` |
| [UI-000007](Definitions/UI-000007/ui_definition.md) | 入口をまたぐ共通依頼・結果 | `UC-000028` | `IA-000008`、`IA-000023` |
| [UI-000008](Definitions/UI-000008/ui_definition.md) | 外部ログイン、利用者・ロール・登録の管理、管理者復旧 | `UC-000050`、`UC-000051` | `IA-000009` |
| [UI-000009](Definitions/UI-000009/ui_definition.md) | Meeting・Topic・候補の処置 | `UC-000034`、`UC-000035` | `IA-000010` |
| [UI-000010](Definitions/UI-000010/ui_definition.md) | Tool・AIモデル構成の選択 | `UC-000055`、`UC-000057` | `IA-000011`、`IA-000013` |
| [UI-000011](Definitions/UI-000011/ui_definition.md) | 実行時データの保持・清掃 | `UC-000061`、`UC-000060` | `IA-000012`、`IA-000003` |
| [UI-000012](Definitions/UI-000012/ui_definition.md) | Agent間の情報引継ぎと再接続 | `UC-000044`、`UC-000049` | `IA-000014`、`IA-000003` |
| [UI-000015](Definitions/UI-000015/ui_definition.md) | 監査・変更・試験・品質の追跡 | `UC-000017`、`UC-000021`、`UC-000023` | `IA-000016` |
| [UI-000016](Definitions/UI-000016/ui_definition.md) | 外部送信の許可・持帰り・採否 | `UC-000067`、`UC-000068` | `IA-000014`、`IA-000017` |
| [UI-000017](Definitions/UI-000017/ui_definition.md) | 過去情報と現在有効な意図の選択 | `UC-000025` | `IA-000021` |
| [UI-000018](Definitions/UI-000018/ui_definition.md) | 文書の物語・構造・図のNavigation | `UC-000003`、`UC-000018` | `IA-000018` |
| [UI-000020](Definitions/UI-000020/ui_definition.md) | 実行記録の依頼と結果確認 | `UC-000062` | `IA-000022` |

## 4. 全体構成



```text
Repository / CLI / MCP / Workbench
                │
                ▼
       [現在の対象と利用範囲]
                │
       ┌────────┼─────────┐
       ▼        ▼         ▼
   Project    実行・判断   保守・品質
       │        │         │
       └────────┼─────────┘
                ▼
      状態・不足・根拠・次の行動
                │
                ▼
       正本／回復／候補処置へ進む
```

入口が変わっても成功・停止・判断要否の意味を変えない。Workbenchだけに正本、業務ロジック、Authority判断または独自状態Storeを作らない。

## 5. 基本図の処置

| 基本図 | 処置 | 現行図 | 未確認範囲 |
|---|---|---|---|
| 論理画面／領域構成図 | 作成 | [表示面と領域](02_Surface_and_Region_Model.md) | 実装前の視覚評価 |
| 画面／操作Flow | 作成 | [操作と表示状態](03_Interaction_and_State_Model.md) | Prototypeでの到達性 |
| 表示状態／Variant図 | 作成 | [操作と表示状態](03_Interaction_and_State_Model.md#3-表示状態の共通variant) | 実端末・GUI差 |
| 主要Component関係図 | 作成 | [表示面と領域](02_Surface_and_Region_Model.md#3-表示責任のブロック) | 実装Componentとの対応 |
| UI／SPEC対応図 | 作成 | [UIとSPECの引き渡し](05_UI_SPEC_Handoff.md) | v0.21固定時の31組と、v0.22で追加した1組を区別してレビュー済み |

## 6. 現在状態と次工程

更新前の権限分担版の履歴: 最新の権限分担のDefinition・現行1組対応・横断投影は限定伝播・限定独立レビュー済み・残指摘0。SCR-000008／BHV-000012・Area・Workbench候補は最新分担へ未追従。前判断の限定Passと下記の全数記録は履歴であり、新判断の完成根拠にしない。

更新前固定版の履歴: 以下の全数移行・完了記録は、今回のUI-000008／SPEC-000012更新前の固定版に限る。前判断の直接伝播8文書は限定独立レビュー済みだが、SCR-000008とDetail対応は限定確認済み、更新前固定版のDefinition対応と横断投影は限定独立レビュー済みであり、更新版のReadyを示さない。

v0.21.0のUI Definition 20件は当時の契約でCanonical化され、4 Area Design Guide、20 SCR、20 PRTおよび31 Interaction Relationへ移行した。v0.22ではProject Context操作を追加し、更新前固定版では20 SCR、20 PRTおよび32 Interaction Relationである。Detailの所有正本は[UI Detail](Details/01_UI_Detail.md)を正本とする。

```text
v0.21 UI Definition: Canonical
        ↓
v0.21 UI Detail移行: Complete
        ↓
v0.22固有変更はDiscoveryから別途追加
```

更新前固定版の履歴: 32件のUX定義と22件のIA定義を別々の正式入力として全数分析し、20件のUI定義へ統合した。REQはUXを介して追跡するが、UIの直接入力にはしない。以前の独立レビュー後に記録作成側のGapを検出したため、前回改番後のUX-000040（現UX-000043）とIA-000022からUI-000020を追加した。更新前固定版では全54分析と20定義の成果物別Checklistを完了し、UI契約をUI／SPEC対応レビューへ渡せる状態とした。前判断のDetail限定対応は確認済み。更新前固定版のDefinition対応と横断投影は限定独立レビュー済みである。一方、[表示面ごとの視覚評価](04_Visual_and_Accessibility_Direction.md#5-表示面ごとの現在状態)と人間による工程Exit判断は未完了であり、Architectureへの通常Handoffを許可する完全な`UI Ready`ではない。

今回の切替直前のUX-000043の移行先はUC-000062（採用済み、下流への適用は未評価）。上の採番履歴や承認は当時の版に限る。

## 補足分析

なし。

## Checklist

チェック済み項目は今回更新前の固定版の確認記録である。今回の未完了事項は末尾のOPENで区別する。

- [x] 全UC DefinitionとIA DefinitionをUI分析へ一件ずつ対応付けた
- [x] 全UI分析をUI Definitionへ処置した
- [x] UI台帳とAnalysis・Definitionsの関係が一致する
- [x] 新UI Detail契約に対する全20 UI DefinitionをSCR／PRT／Interactionへ移行した
- [x] v0.21移行結果とv0.22固有Detailを区別した
- [x] 横断成果物を個別UI定義の第二の正本にしていない
- [x] 基本図を全件処置した
- [x] Human Input、Open・Gapおよび戻り条件を明示した
- [x] UI契約Ready、UI／SPEC対応レビュー入力Ready、UI工程Exitを区別した
- [x] v0.21の非視覚Surfaceを含むVisual／Accessibility契約を全20 SCRで評価した
- OPEN: v0.22 Product固有GUIのPrototype／実画面評価と人間による工程Exit判断。v0.21移行のArchitecture／Quality伝播は完了している
- [x] ArchitectureまたはSourceから意味を逆輸入していない
- 履歴: 今回更新前の固定版では、登録解除・鍵の受け渡し未確認に関するDefinition・1組対応・横断投影の限定独立再レビューが残指摘0だった。今回変更分の根拠へ流用しない。
- OPEN: 外部ログイン・現在認可に追従した定義の、実画面評価・工程Exitは未完了。切替前の鍵提示方式の限定再レビューは履歴とする。

## 初回Host設定の現行伝播

[UI-000008](Definitions/UI-000008/ui_definition.md#初回host設定の認識操作結果)の初回設定と既存管理者の再紐付けは、通常の共有ログインや管理画面と分けて信頼端末へ案内する。[SCR-000008の現行画面](Details/Areas/configuration-trust/SCR-000008/screen.md#v022の現行画面)を参照する。画面設計の照合から実接続や工程Exitを推定しない。
