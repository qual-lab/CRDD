# IA分析: 後回しにした仕事を拾い結果まで追う

成果物種別: IA分析
分析対象: [UX-000110](../../../02_UX/Definitions/UX-000110/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 保留事項を見直す時期か条件が来る | K001 | 保留した項目と再検討の契機 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 再検討条件と由来 | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md) | 担当が変化を確認 | UC-000024 |
| K002 | 元の記録と担当 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md) | 担当が根拠を照合 | UC-000024 |
| K003 | 採否と保留理由 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 判断者が次の扱いを指定 | UC-000024 |
| K004 | 反映先と結果 | [IA-020012](../../Definitions/IA-020012/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 担当が所管へ結果を記録 | UC-000024 |

---

## 情報の引き継ぎと連続性

検討を別の担当に移しても、元の登録先と完了条件を結果に結び直す。

[ドメイン理解：計画・作業](../../../01_Discovery/02_Domain_Understanding.md#planning-and-work)と照合し、目標の達成、個々の作業の完了、期限の見通しは独立して確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→停止 | 由来の手掛かり | 所管と元の判断 | 期限だけで採用 |
| K003→終了 | 保留理由 | 見直し条件 | 終了で棄却 |
| K003→UX-000105/K001 | 元の項目と意図 | 変更の結果と版 | 依頼で解決済み |
| K003→K004 | 採用した範囲 | 実際の処置先 | 採用で完了 |

---

## 情報設計への反映

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001 | [IA-020044](../../Definitions/IA-020044/ia_definition.md)<br>[IA-020045](../../Definitions/IA-020045/ia_definition.md) | 利用 | 保留にした時点の条件と今の状況を照合する |
| K002 | [IA-000007](../../Definitions/IA-000007/ia_definition.md)<br>[IA-020044](../../Definitions/IA-020044/ia_definition.md) | 利用 | 持ち主が替わっても元の課題に戻る |
| K003 | [IA-020008](../../Definitions/IA-020008/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 利用 | 未判断と見送りを区別する |
| K004 | [IA-020012](../../Definitions/IA-020012/ia_definition.md)<br>[IA-020046](../../Definitions/IA-020046/ia_definition.md) | 利用 | 採用しただけで反映済みとしない |
| 未完了事項 | [LIF-000006/K002](../../Definitions/LIF-000006/lif_definition.md#lif-000006-k002)<br>[LIF-000006/K003](../../Definitions/LIF-000006/lif_definition.md#lif-000006-k003) | 利用 | 採用と対応完了は別に確認する |
| 登録と利用先の反映 | [LIF-000006/K001](../../Definitions/LIF-000006/lif_definition.md#lif-000006-k001)<br>[LIF-020001/K002](../../Definitions/LIF-020001/lif_definition.md#lif-020001-k002) | 利用 | 一覧への登録だけで採用した内容の反映を確定しない |
| UX-000110 | [REL-020014](../../Definitions/REL-020014/rel_definition.md) | 利用 | 保留した理由から再開の可否を調べる。いま再開できる仕事をその場で拾える。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　保留した理由から次の判断と実際の反映先に戻れるか。

後続の照合：UIでは「元の保留理由と実際の反映」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
