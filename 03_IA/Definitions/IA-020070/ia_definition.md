# IA-020070：宿題

[台帳](../../01_Information_Architecture.md#ia-020070) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020070-k001"></a>K001 | 引き受けた約束 | [IA-020071](../IA-020071/ia_definition.md) | 1 |
| <a id="ia-020070-k002"></a>K002 | 進捗と結果 | [IA-020072](../IA-020072/ia_definition.md) | 0..N |
| <a id="ia-020070-k003"></a>K003 | 訂正と削除 | [IA-020062](../IA-020062/ia_definition.md) | 0..N |
| <a id="ia-020070-k004"></a>K004 | 宿題の識別 | 識別子 | 1 |
| <a id="ia-020070-k005"></a>K005 | 発生元 | テキスト | 1 |
| <a id="ia-020070-k006"></a>K006 | 管理元 | テキスト | 1 |
| <a id="ia-020070-k007"></a>K007 | 宿題の状態 | [LIF-020009/K003](../LIF-020009/lif_definition.md#lif-020009-k003) | 1 |
| <a id="ia-020070-k008"></a>K008 | 宿題を進める作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 0..N |

同じ案件の作業を明示して結ぶ。複数の宿題に寄与する作業もある。作業の終了、担当者の報告、依頼者の確認は別に扱う。

管理元と宿題の識別子で一件を特定する。元の会議や論点からは、引き受けた約束ごとに同じ宿題をたどる。
後の会議で確認しても同じ宿題であり、会議の終了確認や論点の解決とは別に、担当者が結果を更新する。
訂正・削除は[論点のK003](../IA-020067/ia_definition.md#ia-020067-k003)と同じ条件に従う。
会議時点の約束と、その後の進捗を分ける。担当者が更新した完了の記録、依頼者による個別報告の確認、会議の終了は互いに代用できない。
閲覧できる範囲で当時の約束と最新の報告を照合する。履歴を確認できない場合は報告なしと断定せず、開示できない記録の存在や件数も示さない。

利用チャネル：限定なし（論点の操作とは別）

関連する体験：[UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md)、[UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md)、[UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md)、[UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md)、[UC-000037](../../../02_UX/Definitions/UC-000037/uc_definition.md)

<details>
<summary>直接参照した分析（9件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)、[UC-000038](../../Analysis/UC-000038/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
