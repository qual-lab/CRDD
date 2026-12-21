# IA分析: データとAIの使われ方を確かめて許可を見直す

成果物種別: IA分析
分析対象: [UX-000120](../../../02_UX/Definitions/UX-000120/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 情報の使われ方を知るか、許可を見直したい | K001 | 本人または代理人・対象と用途 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 現在の利用と限界 | [IA-020021](../../Definitions/IA-020021/ia_definition.md) | 説明側が対象を特定 | UC-000064 |
| K002 | 説明時点と意思 | [IA-020020](../../Definitions/IA-020020/ia_definition.md)<br>[IA-020022](../../Definitions/IA-020022/ia_definition.md) | 本人が選択 | UC-000064 |
| K003 | 訂正・削除の依頼先と処置 | [IA-020023](../../Definitions/IA-020023/ia_definition.md)<br>[IA-020024](../../Definitions/IA-020024/ia_definition.md)<br>[IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020081](../../Definitions/IA-020081/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020093](../../Definitions/IA-020093/ia_definition.md)<br>[IA-020021](../../Definitions/IA-020021/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020036](../../Definitions/IA-020036/ia_definition.md) | 本人が依頼し、受領の証拠がある場合だけ所管の受領を確認 | UC-000065 |
| K004 | 許可する目的と対象 | [IA-020026](../../Definitions/IA-020026/ia_definition.md) | 権限者が範囲を照合 | UC-000066 |
| K005 | 反映済み・未反映・未確認の範囲 | [IA-020022](../../Definitions/IA-020022/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md) | 所管が結果を返す | UC-000066 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K003 本人の依頼と箇所ごとの反映を照合する。撤回後の確認待ちを再許可と解釈しない。

説明時と変更時の対象が一致する範囲で意思を適用し、送信側には反映済み・未反映・未確認の範囲を分けて返す。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→終了 | 説明の対象 | 意思表示の有無 | 同意成立 |
| K002→K003 | 訂正対象と依頼先 | 誰に見えるか | 許可の撤回で削除 |
| K002→K004 | 許可の対象と用途 | 現在の効力 | 別の目的も変更 |
| K003→終了 | 依頼した範囲 | 反映先の結果 | 削除済み |
| K004→K002 | 照合できない範囲 | 元の説明と現在の許可 | 異なる範囲を更新 |
| K004→K005 | 一致した対象 | 許可した変更内容 | 全ての許可を変更 |
| K005→UX-000121/K003 | 反映した範囲 | 現在有効な送信許可 | 新規送信まで許可 |
| K005→K005 | 同じ意思表示 | 反映済みの範囲 | 再度変更を依頼 |

---

## 情報設計への反映

利用範囲の判断：K002の本人（CH-000002）は[IA-020021 同意を求める条件](../../Definitions/IA-020021/ia_definition.md#利用範囲)を参照、K005の本人（CH-000004）は[IA-020020 本人の同意](../../Definitions/IA-020020/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K003 | [IA-020036](../../Definitions/IA-020036/ia_definition.md) | 利用 | 本人が指定した情報の出所をたどる |
| K003 | [IA-020021](../../Definitions/IA-020021/ia_definition.md) | 利用 | 本人への案内から依頼先を確認する。受付の証拠とは区別する |
| K001 | [IA-020021](../../Definitions/IA-020021/ia_definition.md) | 拡張 | 説明と現在の利用実態を比べる |
| K002 | [IA-020020](../../Definitions/IA-020020/ia_definition.md) | 利用 | どの説明に対する本人の意思かを特定する |
| K002 | [IA-020022](../../Definitions/IA-020022/ia_definition.md) | 拡張 | どの説明に対する本人の意思かを特定する |
| K003 | [IA-020021](../../Definitions/IA-020021/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md) | 利用 | 依頼先と、実際に行われた操作の結果を別々に調べる |
| K004 | [IA-020026](../../Definitions/IA-020026/ia_definition.md) | 利用 | ある用途の同意を他に広げない |
| K005 | [IA-020022](../../Definitions/IA-020022/ia_definition.md) | 拡張 | 未反映と確認できない範囲を本人に返す |
| K005 | [IA-020025](../../Definitions/IA-020025/ia_definition.md) | 利用 | 未反映と確認できない範囲を本人に返す |
| 本人の同意と操作の許可 | [LIF-020002/K001](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k001)<br>[LIF-020002/K002](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k002) | 利用 | 意思表示と許可の実際の効力を分ける |
| 本人の選択の反映 | [LIF-020002/K003](../../Definitions/LIF-020002/lif_definition.md#lif-020002-k003) | 利用 | 撤回の意思表示と各利用先で実際に止まった範囲を分ける |
| 訂正・削除の結果 | [LIF-020006/K001](../../Definitions/LIF-020006/lif_definition.md#lif-020006-k001) | 利用 | 依頼の受領を実施の証明にしない |
| K003 | [IA-020023](../../Definitions/IA-020023/ia_definition.md)<br>[IA-020024](../../Definitions/IA-020024/ia_definition.md)<br>[IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020081](../../Definitions/IA-020081/ia_definition.md)<br>[IA-020025](../../Definitions/IA-020025/ia_definition.md)<br>[IA-020093](../../Definitions/IA-020093/ia_definition.md) | 利用 | 本人の依頼ごとに受付と、対象箇所ごとの反映を追う |
| K003 | [LIF-020010/K001](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k001) | 利用 | 本人の依頼ごとに受付と、対象箇所ごとの反映を追う |
| K003 | [LIF-020010/K003](../../Definitions/LIF-020010/lif_definition.md#lif-020010-k003) | 利用 | 本人の依頼ごとに受付と、対象箇所ごとの反映を追う |
| UX-000120 | [REL-020028](../../Definitions/REL-020028/rel_definition.md) | 利用 | 本人が求めた訂正・削除の範囲を確かめる。未反映の箇所を示して追加の相談ができる。 |
| UX-000120 | [REL-020029](../../Definitions/REL-020029/rel_definition.md) | 利用 | 撤回した選択の反映を確かめる。まだ対応が必要な相手が分かる。 |

照合する情報マップ：[MAP-000003](../../Definitions/MAP-000003/map_definition.md)、[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　許可を変えた意思から各利用先の実際の反映まで追えるか。

後続の照合：UIでは「意思表示と反映済みの範囲」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
