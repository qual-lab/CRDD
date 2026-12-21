# IA分析: 廃止前に引き渡し廃止後に結果を確かめる

成果物種別: IA分析
分析対象: [UC-000082](../../../02_UX/Definitions/UC-000082/uc_definition.md)

正式入力：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。採用済みIAはUIの正式入力とする。UI工程の改定とSPECへの引き渡し判断は別に扱う。

## 成果に必要な情報

| 情報 | 必要な理由 | 欠けた場合の誤認 |
|---|---|---|
| 廃止前に利用終了と引き渡しを確認する | 組織の廃止判断を照合し、受付・招待・指定・交代の終了、履歴と残務の引受先を閉鎖前に確認する。 | 対象が不明なら管理を残す。運用停止はUX-000117/K017〜K018へ。 |
| 廃止後に引き渡された結果を確認する | 先に引き渡した記録を起点に、同じ廃止判断の停止実績、旧入口の利用不能、保全と引き渡しの結果を確認する。 | 閉鎖した画面に依存しない。未確認なら指定済みの確認先に照会し、完了を保留。 |

## 情報の識別と区別

旧環境の接続に依存しない、同じ廃止判断・停止結果・保全先・受領確認を結び付ける。

## 情報の関係・状態・責任

管理者は閉鎖前に引き渡し、組織の引受担当者は受領範囲内で結果を追記する。

停止だけを廃止完了とせず、旧入口の無効・保全・引き渡しを確認。対象や反映不明は保留する。

## 情報設計への反映

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000002](../CH-000002/ia_analysis.md)。

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| 廃止前に利用終了と引き渡しを確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020163](../../Definitions/IA-020163/ia_definition.md)<br>[IA-020164](../../Definitions/IA-020164/ia_definition.md)<br>[IA-020165](../../Definitions/IA-020165/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md)<br>[IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020168](../../Definitions/IA-020168/ia_definition.md)<br>[IA-020169](../../Definitions/IA-020169/ia_definition.md)<br>[IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 利用 | 直接利用：[IA-020170](../../Definitions/IA-020170/ia_definition.md) 作成・更新。内部照合は開示しない。移行記録は移行があった場合のみ。旧入口と承認の無効を確認。 |
| 廃止後に引き渡された結果を確認する | [IA-020170](../../Definitions/IA-020170/ia_definition.md)<br>[IA-020164](../../Definitions/IA-020164/ia_definition.md)<br>[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 利用 | 直接利用：[IA-020170](../../Definitions/IA-020170/ia_definition.md) 参照・更新。内部照合は開示しない。受領範囲だけで確認結果を追記。元の権限を復活させない。 |
| 状態の照合 | [LIF-020018/K004](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k004) | 利用 | 停止だけを廃止完了とせず、旧入口の無効・保全・引き渡しを確認。対象や反映不明は保留する。 |
| 関係の照合 | [REL-020035](../../Definitions/REL-020035/rel_definition.md) | 利用 | 旧環境の接続に依存しない、同じ廃止判断・停止結果・保全先・受領確認を結び付ける。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　同じ対象の管理可否・反映状況と引き渡しを混同しないか。

UIは採用済みIAを参照し、SPECへの引き渡しは別の承認に従う。実際の権限・開示・失敗時の結果は品質分析で検証する。

| 未解決事項 | 処置状況 | 判断者・戻り先 | 影響・再開条件 |
|---|---|---|---|
| 実利用での結果 | 後続の確認待ち | 共有環境の運用責任者／UC-000082 | 成立と例外を同一対象・時点で検証する。 |

## Checklist

- [x] 同じIDのUC定義から成果・成立条件・反例を確認した
- [x] 必要な情報と理由、何を一件とするかを示した
- [x] 同一性・関係・時点・版を区別した
- [x] 状態・判定・適用可否を分け、欠損と不明の影響を確認した
- [x] 責任・判断権限と知る必要のある範囲を分けた
- [x] 優先度・まとまり・見つけ方を確認した
- [x] 必要な情報ごとに反映先・処置・理由を照合した
- [x] 実装を先取りせず後続の義務と検証意図を示した
- OPEN: 実利用と後続への移行は別判断 — 必要な設計への反映と未決事項の解消を確認した
