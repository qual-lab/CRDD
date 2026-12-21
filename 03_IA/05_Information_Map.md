# 情報マップ（Information Map）

> [改訂版の判断記録](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)：Qual-Labが採用し、UIへ全範囲の移行を承認。今回のSPECへの移行範囲はSPEC検討時に判断する。

承認者: Qual-Lab

> 旧版の履歴：[利用範囲を含む改訂版 6bc8a8375ca8](../99_Roadmap/Changes/CHG-000083/change.md#usage-review)：Qual-Labが採用し、UI・SPECへの通常移行を承認。情報マップはUIのみに渡す。
工程規則: [23_IA.md](../23_IA.md)

[成果物の流れ](Definitions/MAP-000002/map_definition.md)と[業務での利用](Definitions/MAP-000004/map_definition.md)を重ねて確認する。入口の数だけ記録や図を作らない。

**一つの仕事を複数の立場から見たとき、どこで同じ情報を使い、どこでつながりが途切れるか。** まず全体を見て、詳しく確認したい範囲に移る。旧版で[4件とも採用し、UIへの通常移行を承認](../99_Roadmap/Changes/CHG-000083/change.md#ia-ui-spec-approval)した。画面構成や操作の決定はUIで行う。
- [MAP-000001 CRDD全体の情報体系](Definitions/MAP-000001/map_definition.md)：判断の出所、設計の引き継ぎ、実行からの学びを横断する
- [MAP-000002 成果物モデル全体](Definitions/MAP-000002/map_definition.md)：探索から実装の根拠と、各工程の検証義務が合流する場所
- [MAP-000003 規則モデル全体](Definitions/MAP-000003/map_definition.md)：工程に共通する判断と、確認結果が次の活動を変える場所
- [MAP-000004 業務・実行情報モデル全体](Definitions/MAP-000004/map_definition.md)：会議での約束から作業・試行・受領・改善へ。背景と次の判断を行き来する
  - 共有環境ではサーバーの稼働、サービスの利用可否、本人の仕事の実行可否を分け、停止時に残る仕事と資源を追う。

## 読み方

会議記録は呼び出し方が違っても同じ対象に戻る。検査結果と環境の稼働確認は代替できない。区分別の適用範囲は[情報利用索引](01_Information_Architecture.md#情報利用索引)で確認し、図の線から他の方式への提供を推定しない。

| 図の表現 | 何を示すか |
|---|---|
| 枠 | 同じ意味や役割を持つ情報のまとまり。枠自体は所有関係を表さない |
| 細い実線 → | [02の構造](02_Information_Model.md)。包含は全体から部分、参照は参照する側から参照先へ。途中の構成項目は省くことがある |
| 太い実線 ⇒ | 渡す情報や判断材料を、出所から利用先へ。両矢印は相互に照合する。工程の順番や権限移譲ではない |
| 矢印のない線と淡い橙の丸枠 | [03の状態](03_Information_Lifecycle.md)。関係の理解や判断が変わる状態だけを情報に添える |
| 橙の点線 ⇢ | [04の利用目的](04_Information_Relationships.md)。いま見ている情報から併せて知りたい情報へ。参照の追加や閲覧の許可を意味しない |

同じ二点でも構造と利用目的は別の線で読む。図は拡大し、各図下の折り畳みから定義や分析に戻れる。

## 個別定義
- [MAP-000001：CRDD全体の情報体系](Definitions/MAP-000001/map_definition.md)
- [MAP-000002：成果物モデル全体](Definitions/MAP-000002/map_definition.md)
- [MAP-000003：規則モデル全体](Definitions/MAP-000003/map_definition.md)
- [MAP-000004：業務・実行情報モデル全体](Definitions/MAP-000004/map_definition.md)

---

## Checklist

- [x] 構造・状態・情報の伝播・利用目的を区別した
- [x] 分析と図から根拠の定義をたどれる
