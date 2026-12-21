# IA分析: 過去の判断と変更の根拠をたどる

成果物種別: IA分析
分析対象: [UX-000106](../../../02_UX/Definitions/UX-000106/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 特定の変更や以前の仕事を調べたい | K001 | 仕事・変更対象・当時の版 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 変更箇所と版 | [IA-020052](../../Definitions/IA-020052/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md)<br>[IA-020054](../../Definitions/IA-020054/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md) | 読者が対象を選定 | UC-000023 |
| K002 | 判断の根拠と開示範囲 | [IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md) | 依頼者が渡す内容を限定 | UC-000025 |
| K003 | 判断の効力と検証時点 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md)<br>[IA-020011](../../Definitions/IA-020011/ia_definition.md)<br>[IA-000109](../../Definitions/IA-000109/ia_definition.md) | 確認者が有効性を照合 | UC-000023<br>UC-000025 |
| K004 | 再考する問い | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020010](../../Definitions/IA-020010/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md)<br>[IA-020004](../../Definitions/IA-020004/ia_definition.md) | 読者が不足を返す | UC-000013 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K002 変更の根拠は当時の版に戻して読む。記録を特定できないときは現行の判断を代用しない。

K003で再考が必要ならK004を経て判断の根拠を返す。AIには今回の仕事に関係する範囲だけを渡し、読み手が当時の判断と現在の効力を別々に確かめる。

[ドメイン理解：手順・判断・根拠](../../../01_Discovery/02_Domain_Understanding.md#rules-and-reasoning)と照合し、当時の判断の根拠を残し、現在も適用できるかを別に確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K001→K002 | 対象の仕事 | AIに渡せる意図と根拠 | 無関係な履歴も送る |
| K001→K003 | 自分で選んだ版 | 判断の旧版と現行版 | 今も有効 |
| K003→終了 | 過去の前提 | 使える範囲 | 全体へ拡張 |
| K003→UX-000104/K011 | 判断の由来 | 見直す権限 | 現在も有効とする |
| K003→K004 | 由来が不明な判断 | 新事実と元の前提 | 推測で補完 |

---

## 情報設計への反映

利用範囲の判断：K004で判断時点と今の前提の差を記録から判断元へ返す。K001の人・AI（CH-000002）は[IA-000131 変更](../../Definitions/IA-000131/ia_definition.md#利用範囲)を参照、K003の人・AI（CH-000002）は[IA-020009 判断の根拠と適用範囲](../../Definitions/IA-020009/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000002](../CH-000002/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-000131](../../Definitions/IA-000131/ia_definition.md) | 拡張 | 変更箇所から判断時の版へ戻る |
| K001 | [IA-000133](../../Definitions/IA-000133/ia_definition.md) | 利用 | 変更箇所から判断時の版へ戻る |
| K002 | [IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020030](../../Definitions/IA-020030/ia_definition.md) | 利用 | 根拠のうち閲覧できる範囲を示す |
| K003 | [IA-020011](../../Definitions/IA-020011/ia_definition.md)<br>[IA-000109](../../Definitions/IA-000109/ia_definition.md) | 利用 | 当時の検証が今も使えるか確かめる |
| K004 | [IA-020004](../../Definitions/IA-020004/ia_definition.md) | 利用 | 疑問を元の判断者に戻す |
| 判断の有効性と反映・現在の品質 | [LIF-020001/K001](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k001)<br>[LIF-000004/K001](../../Definitions/LIF-000004/lif_definition.md#lif-000004-k001)<br>[LIF-000004/K003](../../Definitions/LIF-000004/lif_definition.md#lif-000004-k003) | 利用 | 当時の判断と現在品質では有効性を別々に確かめる |
| K003 | [IA-020067](../../Definitions/IA-020067/ia_definition.md)<br>[IA-020068](../../Definitions/IA-020068/ia_definition.md)<br>[IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-000131](../../Definitions/IA-000131/ia_definition.md)<br>[IA-000133](../../Definitions/IA-000133/ia_definition.md) | 利用 | 変更を決める前に相談すべき設計担当や影響先が分かる。 |
| K004 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020009](../../Definitions/IA-020009/ia_definition.md)<br>[IA-020010](../../Definitions/IA-020010/ia_definition.md)<br>[IA-020006](../../Definitions/IA-020006/ia_definition.md) | 利用 | 前提の変化で有力になった案から再検討できる。 |
| K001 | [IA-020052](../../Definitions/IA-020052/ia_definition.md)<br>[IA-020053](../../Definitions/IA-020053/ia_definition.md)<br>[IA-020054](../../Definitions/IA-020054/ia_definition.md) | 利用 | 意図と実際の変更を並べて説明できる。 |
| K003 | [IA-000089](../../Definitions/IA-000089/ia_definition.md)<br>[IA-020008](../../Definitions/IA-020008/ia_definition.md) | 利用 | 何を守るための指摘か分かる。 |
| UX-000106 | [REL-000008](../../Definitions/REL-000008/rel_definition.md) | 利用 | 変更後も使える検証根拠を選ぶ。再検証が必要な条件に時間を使える。 |
| UX-000106 | [REL-000001](../../Definitions/REL-000001/rel_definition.md) | 利用 | 変更時の判断と現在の前提を比べる。変化した前提だけを取り上げて判断を見直せる。 |
| UX-000106 | [REL-020004](../../Definitions/REL-020004/rel_definition.md) | 利用 | 論点が影響する要求・設計・変更を知る。変更を決める前に相談すべき設計担当や影響先が分かる。 |
| UX-000106 | [REL-020009](../../Definitions/REL-020009/rel_definition.md) | 利用 | 以前見送った案をもう一度検討する。前提の変化で有力になった案から再検討できる。 |
| UX-000106 | [REL-000003](../../Definitions/REL-000003/rel_definition.md) | 利用 | 変更から実際に直した箇所を読む。意図と実際の変更を並べて説明できる。 |
| UX-000106 | [REL-000002](../../Definitions/REL-000002/rel_definition.md) | 利用 | 確認結果から判断の背景を知る。何を守るための指摘か分かる。 |

照合する情報マップ：[MAP-000001](../../Definitions/MAP-000001/map_definition.md)、[MAP-000002](../../Definitions/MAP-000002/map_definition.md)、[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　当時の根拠と、現在も利用できる範囲に差があるか。

後続の照合：UIでは「判断当時と現在の効力」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
