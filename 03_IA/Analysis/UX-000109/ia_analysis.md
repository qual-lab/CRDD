# IA分析: 期限を決めて日程の危うさを判断する

成果物種別: IA分析
分析対象: [UX-000109](../../../02_UX/Definitions/UX-000109/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 期限を置くか、日程を見直す必要がある | K001 | 期限の対象となる版または作業項目 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 版と作業の範囲 | [IA-000115](../../Definitions/IA-000115/ia_definition.md)<br>[IA-000118](../../Definitions/IA-000118/ia_definition.md) | 計画担当が変更対象を選ぶ | UC-000032 |
| K002 | 期限と決定履歴 | [IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-000116](../../Definitions/IA-000116/ia_definition.md)<br>[IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020042](../../Definitions/IA-020042/ia_definition.md)<br>[IA-020043](../../Definitions/IA-020043/ia_definition.md) | 決定者が改定を記録 | UC-000032<br>UC-000033 |
| K003 | 見通しと依存 | [IA-020043](../../Definitions/IA-020043/ia_definition.md)<br>[IA-000117](../../Definitions/IA-000117/ia_definition.md) | 担当が根拠を更新 | UC-000033 |

---

## 情報の引き継ぎと連続性

接点を替えるときの確認：K002 変更前の期日と実績を記録から確かめる。K003の試算と不一致なら元の計画の版を確認する。

版全体と項目別の決定履歴を別々に引き渡し、見通しの更新では期限を変えない。

[ドメイン理解：計画・作業](../../../01_Discovery/02_Domain_Understanding.md#planning-and-work)と照合し、目標の達成、個々の作業の完了、期限の見通しは独立して確かめる。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K002→UX-000108/K002 | 対象の計画版 | 残作業と判断待ち | 不足を遅れなし |
| K002→K003 | 決定した期限 | 依存と残作業 | 実現可能と断定 |
| K002→終了 | 期限を置かない判断 | 対象と効力 | 判断材料の欠落 |

---

## 情報設計への反映

利用範囲の判断：宿題の担当者から作業と期限を受け、日程の判断者がK002・K003で節目への影響を試算する。K002の計画担当者（CH-000002）は[IA-000115 計画](../../Definitions/IA-000115/ia_definition.md#利用範囲)を参照、K003の日程の判断者（CH-000004）は[IA-020042 期限の設定履歴](../../Definitions/IA-020042/ia_definition.md#利用範囲)を参照する。段階のすべての情報を各経路の操作対象にはしない。

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)、[CH-000003](../CH-000003/ia_analysis.md)

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K002 | [IA-020043](../../Definitions/IA-020043/ia_definition.md) | 利用 | 期日を変更しても変更前の期限と実績を残す |
| K001 | [IA-000115](../../Definitions/IA-000115/ia_definition.md)<br>[IA-000118](../../Definitions/IA-000118/ia_definition.md) | 利用 | 見積りに使った範囲を特定する |
| K002 | [IA-020041](../../Definitions/IA-020041/ia_definition.md)<br>[IA-020042](../../Definitions/IA-020042/ia_definition.md) | 利用 | 期日を変更しても変更前の期限と実績を残す |
| K003 | [IA-020043](../../Definitions/IA-020043/ia_definition.md)<br>[IA-000117](../../Definitions/IA-000117/ia_definition.md) | 利用 | 予定の遅れと前提作業の未完了を分ける |
| 期限 | [LIF-020005/K001](../../Definitions/LIF-020005/lif_definition.md#lif-020005-k001)<br>[LIF-020005/K002](../../Definitions/LIF-020005/lif_definition.md#lif-020005-k002) | 利用 | 決めた期限と予測した日を分ける |
| K002 | [IA-020070](../../Definitions/IA-020070/ia_definition.md)<br>[IA-020071](../../Definitions/IA-020071/ia_definition.md)<br>[IA-020084](../../Definitions/IA-020084/ia_definition.md)<br>[IA-020077](../../Definitions/IA-020077/ia_definition.md)<br>[IA-000116](../../Definitions/IA-000116/ia_definition.md) | 利用 | 日程を相談すべき節目に絞れる。 |
| UX-000109 | [REL-020013](../../Definitions/REL-020013/rel_definition.md) | 利用 | 期限の変更前後で遅れを確かめる。当初からの遅れとこれからの調整を分けて説明できる。 |
| UX-000109 | [REL-020007](../../Definitions/REL-020007/rel_definition.md) | 利用 | 宿題の遅れでどの節目が動くか見積もる。日程を相談すべき節目に絞れる。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　遅れの判断から同じ対象の期限と残作業の根拠をたどれるか。

後続の照合：UIでは「決定期限と予測日」の見分け方、SPECではその区別が変わる条件、品質分析では上表の誤認が起きる例を扱う。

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
