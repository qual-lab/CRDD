# CRDDの利用体験

承認者: Qual-Lab
工程規則: [22_UX.md](../22_UX.md)

```text
要求定義（REQ-*）
    ↓ 解く範囲と、どの案でも守る条件を受け取る
利用者像 ⇄ 要求別UX分析 ← Discoveryのドメイン理解を参照
                ↓ 提供する体験と成立条件を定める
             UX定義（UX-*） ⇄ 体験マップ（利用の流れ・提供責務・体験品質）
                ├─→ IA                     承認された体験条件を正式に渡す
                ├─→ Quality Analysis / UX  UX工程に伴走する検証義務分析
                └─→ UI / SPEC              IA完了後、UX定義とIA定義を使う
```

<a id="workbench-mcp-role-journeys"></a>

---

## 成果物一覧

現状の照合に使う参照: [ドメイン理解（Discovery）](../01_Discovery/02_Domain_Understanding.md)

| 成果物 | 説明 |
|---|---|
| [利用者像](02_Personas.md) | 誰が、どの利用場面で使うか |
| [利用体験の全体像](03_Experience_Map.md) | 利用者の仕事と判断の流れ、提供側が担うこと、期待する体験品質と優先順位 |
| [UX台帳](#ux台帳) | 各要求の分析とUX定義の対応 |

---

## 目指す利用体験

文書やログをつなぎ直さなくても、仕事の現在地と判断の根拠が分かり、次に何をするかを自分で選べる。
日常の仕事は手元のリポジトリで続け、必要なときだけプロジェクト全体を見渡せる。

<a id="22-要求を利用者成果へまとめた結果"></a>

---

## UX台帳

| UX ID | タイトル | 状態 | 要求ID |
| --- | --- | --- | --- |
| [UX-000001](Definitions/UX-000001/ux_definition.md) | 委任範囲と権限を理解して任せる | 採用 | [REQ-000002]<br>[REQ-000045]<br>[REQ-000048] |
| [UX-000002](Definitions/UX-000002/ux_definition.md) | 困りごとから本当に解く課題を決める | 採用 | [REQ-000004](Analysis/REQ-000004/ux_analysis.md) |
| [UX-000003](Definitions/UX-000003/ux_definition.md) | 作ったことと問題を解いたことを分けて判断する | 採用 | [REQ-000005](Analysis/REQ-000005/ux_analysis.md) |
| [UX-000004](Definitions/UX-000004/ux_definition.md) | 現状の仕事と比べて選ぶ体験を決める | 採用 | [REQ-000006]<br>[REQ-000038] |
| [UX-000005](Definitions/UX-000005/ux_definition.md) | 判断に必要な情報の意味と関係を整理する | 採用 | [REQ-000007]<br>[REQ-000038] |
| [UX-000006](Definitions/UX-000006/ux_definition.md) | 使う側が頼れる振る舞いを例と反例から決める | 採用 | [REQ-000008](Analysis/REQ-000008/ux_analysis.md) |
| [UX-000007](Definitions/UX-000007/ux_definition.md) | 前の工程の意図と根拠を引き継いで仕事を始める | 採用 | [REQ-000009](Analysis/REQ-000009/ux_analysis.md) |
| [UX-000008](Definitions/UX-000008/ux_definition.md) | 引き渡された根拠で次工程へ進むか判断する | 採用 | [REQ-000010](Analysis/REQ-000010/ux_analysis.md) |
| [UX-000009](Definitions/UX-000009/ux_definition.md) | 作業・変更・根拠・品質を迷わず辿る | 採用 | [REQ-000011]<br>[REQ-000021] |
| [UX-000010](Definitions/UX-000010/ux_definition.md) | 作り手と異なる視点で結論の妥当性を確かめる | 採用 | [REQ-000012]<br>[REQ-000031] |
| [UX-000011](Definitions/UX-000011/ux_definition.md) | 変更の影響に応じて確認と進め方を選ぶ | 採用 | [REQ-000015]<br>[REQ-000034] |
| [UX-000012](Definitions/UX-000012/ux_definition.md) | 候補の版を評価して有効にし失敗時に戻す | 採用 | [REQ-000016](Analysis/REQ-000016/ux_analysis.md) |
| [UX-000013](Definitions/UX-000013/ux_definition.md) | 今有効な正本を一意に見つけて使う | 採用 | [REQ-000014]<br>[REQ-000018]<br>[REQ-000020] |
| [UX-000014](Definitions/UX-000014/ux_definition.md) | データとAIの使われ方を知り同意や設定を選ぶ | 採用 | [REQ-000019](Analysis/REQ-000019/ux_analysis.md) |
| [UX-000015](Definitions/UX-000015/ux_definition.md) | 本当に人が決める事項をまとめて判断する | 採用 | [REQ-000003](Analysis/REQ-000003/ux_analysis.md) |
| [UX-000016](Definitions/UX-000016/ux_definition.md) | AIの「完了」の報告をそのまま判断に使う | 採用 | [REQ-000022](Analysis/REQ-000022/ux_analysis.md) |
| [UX-000017](Definitions/UX-000017/ux_definition.md) | 後回しにした仕事を拾い上げて結果まで追う | 採用 | [REQ-000023](Analysis/REQ-000023/ux_analysis.md) |
| [UX-000018](Definitions/UX-000018/ux_definition.md) | 下流で分かったことを判断の持ち主へ戻す | 採用 | [REQ-000024](Analysis/REQ-000024/ux_analysis.md) |
| [UX-000019](Definitions/UX-000019/ux_definition.md) | 外からの報告を安全に受け取り処置を選ぶ | 採用 | [REQ-000025](Analysis/REQ-000025/ux_analysis.md) |
| [UX-000020](Definitions/UX-000020/ux_definition.md) | 物語と構造から文書の意味を理解する | 採用 | [REQ-000013]<br>[REQ-000026]<br>[REQ-000047] |
| [UX-000021](Definitions/UX-000021/ux_definition.md) | 見た目の候補を利用場面と媒体で比較する | 採用 | [REQ-000017]<br>[REQ-000038] |
| [UX-000022](Definitions/UX-000022/ux_definition.md) | 小さな着手で今ある前提と次に調べることを知る | 採用 | [REQ-000027](Analysis/REQ-000027/ux_analysis.md) |
| [UX-000023](Definitions/UX-000023/ux_definition.md) | 監査・是正・判断を一つの改訂版で閉じる | 採用 | [REQ-000028](Analysis/REQ-000028/ux_analysis.md) |
| [UX-000024](Definitions/UX-000024/ux_definition.md) | 工程の今の決定と未解決の点を把握する | 採用 | [REQ-000030](Analysis/REQ-000030/ux_analysis.md) |
| [UX-000025](Definitions/UX-000025/ux_definition.md) | 今の版の品質と未確認の範囲を判断する | 採用 | [REQ-000032](Analysis/REQ-000032/ux_analysis.md) |
| [UX-000026](Definitions/UX-000026/ux_definition.md) | 意味レビューへ集中できる事前確認 | 採用 | [REQ-000035](Analysis/REQ-000035/ux_analysis.md) |
| [UX-000027](Definitions/UX-000027/ux_definition.md) | 裏付けと条件を保ったまま外部へ伝える | 採用 | [REQ-000036]<br>[REQ-000038] |
| [UX-000028](Definitions/UX-000028/ux_definition.md) | 外部の反応を結果と推測に分けて調べ直す | 採用 | [REQ-000037](Analysis/REQ-000037/ux_analysis.md) |
| [UX-000029](Definitions/UX-000029/ux_definition.md) | 専門的な選択肢を根拠と不確かさ付きで判断する | 採用 | [REQ-000039](Analysis/REQ-000039/ux_analysis.md) |
| [UX-000030](Definitions/UX-000030/ux_definition.md) | 外部に送る情報を許可した範囲にとどめる | 採用 | [REQ-000040] |
| [UX-000031](Definitions/UX-000031/ux_definition.md) | 外部から得た情報を確かめ、採否を決める | 採用 | [REQ-000041](Analysis/REQ-000041/ux_analysis.md) |
| [UX-000032](Definitions/UX-000032/ux_definition.md) | 複数のAIに分担を任せ一つの作業として完了を判断する | 採用 | [REQ-000044] |
| [UX-000033](Definitions/UX-000033/ux_definition.md) | 残存資源を安全に回復・清掃する | 採用 | [REQ-000045] |
| [UX-000034](Definitions/UX-000034/ux_definition.md) | 長期の構想と採用済みの仕事を区別する | 採用 | [REQ-000043](Analysis/REQ-000043/ux_analysis.md) |
| [UX-000035](Definitions/UX-000035/ux_definition.md) | 人が決めた範囲でAIに探索・実行を任せる | 採用 | [REQ-000042](Analysis/REQ-000042/ux_analysis.md) |
| [UX-000036](Definitions/UX-000036/ux_definition.md) | 失敗後の再試行・回復を選ぶ | 採用 | [REQ-000045]<br>[REQ-000049] |
| [UX-000037](Definitions/UX-000037/ux_definition.md) | 目的と受入条件で節目を委ねる | 採用 | [REQ-000048] |
| [UX-000038](Definitions/UX-000038/ux_definition.md) | 過去の推論情報と現在値を区別する | 採用 | [REQ-000001](Analysis/REQ-000001/ux_analysis.md) |
| [UX-000039](Definitions/UX-000039/ux_definition.md) | 委任中の状態と判断要否を理解する | 採用 | [REQ-000045]<br>[REQ-000048] |
| [UX-000040](Definitions/UX-000040/ux_definition.md) | 切断後も同じ依頼へ戻る | 採用 | [REQ-000049] |
| [UX-000041](Definitions/UX-000041/ux_definition.md) | 試験層と現在の保証範囲を理解して選ぶ | 採用 | [REQ-000046](Analysis/REQ-000046/ux_analysis.md) |
| [UX-000042](Definitions/UX-000042/ux_definition.md) | 実行事実を根拠付きで振り返る | 採用 | [REQ-000050] |
| [UX-000043](Definitions/UX-000043/ux_definition.md) | 実行事実を安全に記録して結果を確かめる | 採用 | [REQ-000050] |
| [UX-000044](Definitions/UX-000044/ux_definition.md) | プロジェクトの現在地を根拠と不完全性付きで理解する | 採用 | [REQ-000029]<br>[REQ-000055]<br>[REQ-000056] |
| [UX-000045](Definitions/UX-000045/ux_definition.md) | 実行時データを安全に保持・清掃する | 採用 | [REQ-000045] |
| [UX-000046](Definitions/UX-000046/ux_definition.md) | プロジェクト・リポジトリ・基点フォルダを区別して対象を選ぶ | 採用 | [REQ-000049]<br>[REQ-000056] |
| [UX-000047](Definitions/UX-000047/ux_definition.md) | リポジトリ単独で日常作業を続ける | 採用 | [REQ-000051]<br>[REQ-000055] |
| [UX-000048](Definitions/UX-000048/ux_definition.md) | Meeting内容を候補化し採否を判断する | 採用 | [REQ-000053] |
| [UX-000049](Definitions/UX-000049/ux_definition.md) | 論点と会議記録を安全に維持する | 採用 | [REQ-000053] |
| [UX-000050](Definitions/UX-000050/ux_definition.md) | 複数プロジェクトを根拠付きで比較する | 採用 | [REQ-000054](Analysis/REQ-000054/ux_analysis.md) |
| [UX-000051](Definitions/UX-000051/ux_definition.md) | AIモデル構成を安全に更新・選択する | 採用 | [REQ-000044] |
| [UX-000052](Definitions/UX-000052/ux_definition.md) | 必要な情報を渡し結果を同じ仕事へ戻す | 採用 | [REQ-000040]<br>[REQ-000049] |
| [UX-000053](Definitions/UX-000053/ux_definition.md) | 仕事に必要な標準ツールを迷わず選ぶ | 採用 | [REQ-000033](Analysis/REQ-000033/ux_analysis.md) |
| [UX-000054](Definitions/UX-000054/ux_definition.md) | 入口を変えても同じ仕事を続ける | 採用 | [REQ-000029]<br>[REQ-000052]<br>[REQ-000055] |
| [UX-000055](Definitions/UX-000055/ux_definition.md) | 故障した境界と影響範囲を理解する | 採用 | [REQ-000044]<br>[REQ-000045] |
| [UX-000056](Definitions/UX-000056/ux_definition.md) | Projectの意味と作業差分を一つの流れで扱う | 採用 | [REQ-000055] |
| [UX-000057](Definitions/UX-000057/ux_definition.md) | 期限を置くか決め、日程を見直す必要を判断する | 採用 | [REQ-000058](Analysis/REQ-000058/ux_analysis.md) |
| [UX-000058](Definitions/UX-000058/ux_definition.md) | 許可されたリポジトリだけを共有Serverで利用する | 採用 | [REQ-000057] |
| [UX-000059](Definitions/UX-000059/ux_definition.md) | 軽量なユーザー管理でRemote Accessを維持・回復する | 採用 | [REQ-000057] |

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

## Checklist

- [x] 誰の何をなぜ良くする製品かを冒頭から短時間で理解できる
- [x] 全REQに個別分析とUX処置があり全UX定義へ到達できる
- [x] UX成果と入力REQの関係および網羅状況を説明できる
- [x] 個別分析と横断合成の詳細を複製せず関係と現在状態を示した
- [x] 想定利用者、利用の流れ、提供責務および品質期待の横断成果物へ到達できる
- [x] 未確認事項、戻り先および工程移行判断を区別した
- [x] IAへの正式な引き渡しを明示した
- [x] Quality Analysis / UXへの伴走入力を明示した
- [x] UIとSPECが後続で保持するUX ContractをIAへの工程移行と区別した
- [x] 基本図を作成、既存参照、非該当または作成不能として理由付きで処置した
- [x] 横断成果物が個別Definitionの第二の正本になっていない
- [x] 補足へ台帳、網羅状況または必須の引き渡しを退避していない
