# IA分析: 課題を理解し解き方を決める

成果物種別: IA分析
分析対象: [UX-000102](../../../02_UX/Definitions/UX-000102/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 困りごとや機能案の背景を調べられる | K001 | 困った人と実際の状況 |
| 解く課題と守る条件が届く | K005 | 解く範囲・対象外と採用した条件 |
| 実装した結果と目指した変化を比べられる | K008 | 基準版と実装版・評価する場面 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 観察の出所と困りごと | [IA-000016](../../Definitions/IA-000016/ia_definition.md) | 当事者が背景を提示 | UC-000004 |
| K002 | 理解の訂正前後 | [IA-000017](../../Definitions/IA-000017/ia_definition.md) | 本人が解釈を修正 | UC-000004 |
| K003 | 根拠と確かめ方 | [IA-000016](../../Definitions/IA-000016/ia_definition.md)<br>[IA-000029](../../Definitions/IA-000029/ia_definition.md) | 企画担当が不足を評価 | UC-000004<br>UC-000005 |
| K004 | 今回の範囲と将来候補 | [IA-000028](../../Definitions/IA-000028/ia_definition.md)<br>[IA-000032](../../Definitions/IA-000032/ia_definition.md) | 企画担当が範囲を選択 | UC-000004<br>UC-000006 |
| K005 | 比較案と必要情報・挙動 | [IA-000041](../../Definitions/IA-000041/ia_definition.md)<br>[IA-000059](../../Definitions/IA-000059/ia_definition.md)<br>[IA-000085](../../Definitions/IA-000085/ia_definition.md) | 設計担当が負担を比較 | UC-000007<br>UC-000008<br>UC-000009 |
| K006 | 見本の版・対象状態・媒体 | [IA-000082](../../Definitions/IA-000082/ia_definition.md) | 設計担当が比較範囲を記録 | UC-000010 |
| K007 | 選択理由と未決の範囲 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-000015](../../Definitions/IA-000015/ia_definition.md) | 判断者が条件を指定 | UC-000011<br>UC-000007 |
| K008 | 照合基準と観測結果 | [IA-000101](../../Definitions/IA-000101/ia_definition.md)<br>[IA-000103](../../Definitions/IA-000103/ia_definition.md)<br>[IA-000082](../../Definitions/IA-000082/ia_definition.md)<br>[IA-000088](../../Definitions/IA-000088/ia_definition.md) | 検証担当が版ごとに評価 | UC-000005<br>UC-000012 |
| K009 | 差の内容と返却先 | [IA-000105](../../Definitions/IA-000105/ia_definition.md)<br>[IA-020016](../../Definitions/IA-020016/ia_definition.md)<br>[IA-000109](../../Definitions/IA-000109/ia_definition.md) | 確認者が差を分類 | UC-000005<br>UC-000012 |
| K010 | 新事実と旧判断 | [IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020011](../../Definitions/IA-020011/ia_definition.md) | 所管が適用可否を見直す | UC-000013 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K002 当事者が訂正した内容と推測を分け、後の記録で不明なら本人への確認に戻る。

企画から設計には対象と望む変化を、設計から検証には選んだ基準の版と適用場面を渡す。見本との差と利用者への効果は独立して返す。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K003→K002 | 不足する観察 | 当事者の訂正 | 仮説を事実とする |
| K003→K004 | 当事者の理解 | 確かめ方の有無 | 仮説を要求化 |
| K006→K005 | 保留した案 | 比較材料 | 未選択を採用 |
| K006→UX-000104/K011 | 見本の前提 | 判断の効力 | 変更前の基準を適用 |
| K006→UX-000122/K001 | 表現と製品の差 | 発信対象の版 | 説明の訂正漏れ |
| K006→K007 | 比較条件 | 選択した版と理由 | 候補を一括採用 |
| K008→K001 | 期待した変化 | 当事者の現状 | 実装成功で解決済み |
| K008→K003 | 未観測の範囲 | 測定条件 | 測れないことを効果なしとする |
| K008→終了 | 期待した変化の証拠 | 別に残る実装差 | 全て適合 |
| K008→K009 | 原因不明の差 | 基準版と対象場面 | 意図した媒体差 |
| K009→K008 | 差と対象場面 | 修正後の版 | 旧結果を流用 |
| K008→K010 | 判断を変え得る新事実 | 判断時の前提 | 実装修正で解消 |
| K010→UX-000104/K011 | 新事実と出所 | 影響する判断 | 受領で反映済み |

---

## 情報設計への反映

利用範囲の判断：K003の成果を確かめる人（CH-000002）は[IA-000016 探索記録](../../Definitions/IA-000016/ia_definition.md#利用範囲)を参照、K007の専門判断者（CH-000003）は[IA-020004 判断事項](../../Definitions/IA-020004/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000003](../CH-000003/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K008 | [IA-000082](../../Definitions/IA-000082/ia_definition.md)<br>[IA-000088](../../Definitions/IA-000088/ia_definition.md) | 利用 | 選択した版と実装版を同じ条件で比べる |
| K009 | [IA-000109](../../Definitions/IA-000109/ia_definition.md) | 利用 | どの判断を見直すべき差かを示す |
| K001 | [IA-000016](../../Definitions/IA-000016/ia_definition.md) | 利用 | 観測した事実と問題の仮説を分ける |
| K002 | [IA-000017](../../Definitions/IA-000017/ia_definition.md) | 利用 | 訂正した人と変更前の理解を追う |
| K003 | [IA-000016](../../Definitions/IA-000016/ia_definition.md)<br>[IA-000029](../../Definitions/IA-000029/ia_definition.md) | 利用 | 解決策を決める前に仮説を反証できるか調べる |
| K004 | [IA-000028](../../Definitions/IA-000028/ia_definition.md)<br>[IA-000032](../../Definitions/IA-000032/ia_definition.md) | 利用 | 将来候補を今回の約束に含めない |
| K005 | [IA-000041](../../Definitions/IA-000041/ia_definition.md)<br>[IA-000085](../../Definitions/IA-000085/ia_definition.md) | 利用 | 利用者の成果と必要な情報・操作を結ぶ |
| K005 | [IA-000059](../../Definitions/IA-000059/ia_definition.md) | 拡張 | 利用者の成果と必要な情報・操作を結ぶ |
| K006 | [IA-000082](../../Definitions/IA-000082/ia_definition.md) | 新設 | 同じ利用条件で比較できる候補だけを選ぶ |
| K007 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-000015](../../Definitions/IA-000015/ia_definition.md) | 利用 | 選ばなかった案と未決事項を分ける |
| K008 | [IA-000101](../../Definitions/IA-000101/ia_definition.md) | 拡張 | 選択した版と実装版を同じ条件で比べる |
| K008 | [IA-000103](../../Definitions/IA-000103/ia_definition.md) | 利用 | 選択した版と実装版を同じ条件で比べる |
| K009 | [IA-000105](../../Definitions/IA-000105/ia_definition.md)<br>[IA-020016](../../Definitions/IA-020016/ia_definition.md) | 利用 | どの判断を見直すべき差かを示す |
| K010 | [IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020011](../../Definitions/IA-020011/ia_definition.md) | 利用 | 新たな観察から以前の判断の前提へ戻る |
| 判断の有効性と反映・探索記録と定義 | [LIF-020001/K001](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k001)<br>[LIF-000001/K001](../../Definitions/LIF-000001/lif_definition.md#lif-000001-k001) | 利用 | 比較の前提が変われば問題認識まで遡る |
| 要求と設計の採否 | [LIF-000001/K002](../../Definitions/LIF-000001/lif_definition.md#lif-000001-k002) | 利用 | 問題を探り終えたことと設計案の採用は別の判断 |
| UX-000102 | [REL-000004](../../Definitions/REL-000004/rel_definition.md) | 利用 | 採用案から元の困りごとを確かめる。利用者が解決を望んだ問題に絞って効果を確かめられる。 |
| UX-000102 | [REL-000005](../../Definitions/REL-000005/rel_definition.md) | 利用 | 実装と比べるべき見本を特定する。再現する場面と採用時の見本を一緒に用意できる。 |

照合する情報マップ：[MAP-000002](../../Definitions/MAP-000002/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)　利用者の変化と見本との差を別々に元の要求・判断へ返せるか。

後続の照合：UIでは「狙った変化と実装差の評価」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

未解決事項：なし

---

## Checklist

- [x] 同じIDのUX定義と各段階が参照するUC定義を確認した
- [x] すべての利用場面と直接開始の前提を確認した
- [x] 全段階の情報型と成果の対応を確認した
- [x] 情報の発生元、更新主体、状態の変化を確認した
- [x] 担当・接点を替えても同じ対象と版を見分けられる
- [x] 分岐・合流・失敗・取消・中断と終了の条件を確認した
- [x] 別の流れへの引き継ぎと復帰先で必要な情報を照合した
- [x] 反映先・処置と関係図で確かめる問いを示した
- [x] 必要な設計への反映と未決事項の解消を確認した
