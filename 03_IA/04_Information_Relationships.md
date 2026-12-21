# 利用時に必要な情報の関連性（Information Relationships）

承認者: Qual-Lab

> [改訂版の判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：Qual-Labが採用し、UIへ全範囲の移行を承認。今回のSPECへの移行範囲はSPEC検討時に判断する。
> 旧版の履歴：[利用範囲を含む改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、UI・SPECへの通常移行を承認。情報マップはUIのみに渡す。
工程規則: [23_IA.md](../23_IA.md)

経路を変えるときは[比較の根拠](Definitions/REL-020015/rel_definition.md)や[削除の影響先](Definitions/REL-020008/rel_definition.md)を、移動先での権限内で照合する。必要性は閲覧許可を意味しない。

**いま読んでいる情報に何を添えれば、次の判断が楽になるか。** 例えば、宿題から担当者の報告だけでなく、関連する作業の停止理由が分かれば、進捗を聞く代わりに必要な支援を相談できる。

旧版で[42件を設計として採用](../99_Roadmap/Changes/CHG-000083/change.md#ia-ui-spec-approval)した。効果は未評価であり、各例を関連情報がある場合とない場合で比べる。同じ判断ができるか、探し直し・問い合わせ・やり直しが減るかを確かめる。役に立たない場合は関連付けを見直す。

## 共通の制約

利用手段と開示範囲は各段階の条件に従う。権限外の情報は存在や件数も示さない。対象が決まらなければ推測せず、起点の案件・版・段階へ戻る。以下の「制約」は追加条件。UIでの提示やSPECでの取得・拒否は別に設計し、採用後にQAで確認する。

## 会議の準備と、合意した後の仕事
- [REL-020001：前回から残る宿題を議題に戻す](Definitions/REL-020001/rel_definition.md)
- [REL-020002：会議から今の案件の状況を知る](Definitions/REL-020002/rel_definition.md)
- [REL-020003：同じ論点を扱った会議を振り返る](Definitions/REL-020003/rel_definition.md)
- [REL-020004：論点が影響する要求・設計・変更を知る](Definitions/REL-020004/rel_definition.md)
- [REL-020005：会議当時の約束と今の宿題を照合する](Definitions/REL-020005/rel_definition.md)
- [REL-020006：宿題を進めている作業の状況を知る](Definitions/REL-020006/rel_definition.md)
- [REL-020007：宿題の遅れでどの節目が動くか見積もる](Definitions/REL-020007/rel_definition.md)
- [REL-020008：誤登録を消す前に残す仕事を見分ける](Definitions/REL-020008/rel_definition.md)

## 判断と変更の背景
- [REL-020009：以前見送った案をもう一度検討する](Definitions/REL-020009/rel_definition.md)
- [REL-000001：変更時の判断と現在の前提を比べる](Definitions/REL-000001/rel_definition.md)
- [REL-000002：確認結果から判断の背景を知る](Definitions/REL-000002/rel_definition.md)
- [REL-000003：変更から実際に直した箇所を読む](Definitions/REL-000003/rel_definition.md)
- [REL-020010：回答で進められる範囲を確かめる](Definitions/REL-020010/rel_definition.md)
- [REL-020011：待ち時間に進められる仕事を探す](Definitions/REL-020011/rel_definition.md)

## 製品の方針と設計の引き継ぎ
- [REL-010001：案内から現在使える規則に戻る](Definitions/REL-010001/rel_definition.md)
- [REL-000004：採用案から元の困りごとを確かめる](Definitions/REL-000004/rel_definition.md)
- [REL-000005：実装と比べるべき見本を特定する](Definitions/REL-000005/rel_definition.md)
- [REL-000006：構想のうち計画に採った部分を見分ける](Definitions/REL-000006/rel_definition.md)
- [REL-000007：次工程に渡せる版を確かめる](Definitions/REL-000007/rel_definition.md)
- [REL-000008：変更後も使える検証根拠を選ぶ](Definitions/REL-000008/rel_definition.md)

## 案件・日程と作業の見通し
- [REL-020012：進捗の要約から停止の根拠に戻る](Definitions/REL-020012/rel_definition.md)
- [REL-020013：期限の変更前後で遅れを確かめる](Definitions/REL-020013/rel_definition.md)
- [REL-020014：保留した理由から再開の可否を調べる](Definitions/REL-020014/rel_definition.md)
- [REL-020015：比較した案件の数字を確かめる](Definitions/REL-020015/rel_definition.md)
- [REL-020016：節目で確認する作業を見分ける](Definitions/REL-020016/rel_definition.md)
- [REL-020017：完了報告から次に片付ける仕事を選ぶ](Definitions/REL-020017/rel_definition.md)

## 委任・共有・中断後の再開
- [REL-020018：共有先で反映された版を確かめる](Definitions/REL-020018/rel_definition.md)
- [REL-020019：切断前の依頼に戻って受付を調べる](Definitions/REL-020019/rel_definition.md)
- [REL-020020：受け取った結果を今回の条件と照合する](Definitions/REL-020020/rel_definition.md)
- [REL-020021：登録の変更前に現在の許可を確かめる](Definitions/REL-020021/rel_definition.md)
- [REL-020022：以前の管理者として回復したか調べる](Definitions/REL-020022/rel_definition.md)
- [REL-020023：切替に失敗した環境を元に戻す](Definitions/REL-020023/rel_definition.md)
- [REL-020024：環境の不調時に使える代替手段を探す](Definitions/REL-020024/rel_definition.md)
- [REL-020025：清掃後も残る資源を特定する](Definitions/REL-020025/rel_definition.md)
- [REL-020034：今回の稼働から利用を案内できる範囲を確かめる](Definitions/REL-020034/rel_definition.md)
- [REL-020035：停止前の判断と停止後に残る仕事を照合する](Definitions/REL-020035/rel_definition.md)
- [REL-020036：交代後に誰が管理を続けられるか確かめる](Definitions/REL-020036/rel_definition.md)
- [REL-020037：切替後も移行元に残る仕事を探す](Definitions/REL-020037/rel_definition.md)

## 実行の記録と、情報を利用する人の選択
- [REL-020026：実行事実と保存の成否を照合する](Definitions/REL-020026/rel_definition.md)
- [REL-020027：改善案の比較条件を確かめる](Definitions/REL-020027/rel_definition.md)
- [REL-020028：本人が求めた訂正・削除の範囲を確かめる](Definitions/REL-020028/rel_definition.md)
- [REL-020029：撤回した選択の反映を確かめる](Definitions/REL-020029/rel_definition.md)
- [REL-020030：外部に渡った情報と送信許可を比べる](Definitions/REL-020030/rel_definition.md)

## 外部への発信と、その後の学び
- [REL-020031：反応があった当時の主張をたどる](Definitions/REL-020031/rel_definition.md)
- [REL-020032：外からの声を次の探索に生かす](Definitions/REL-020032/rel_definition.md)
- [REL-020033：報告への回答を提出時の内容と照合する](Definitions/REL-020033/rel_definition.md)

---

## Checklist

- [x] 利用目的・負担・反例を個別定義からたどれる
- [x] 候補と実際に確かめた効果を区別した
