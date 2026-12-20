# IA-020041：期限

[台帳](../../01_Information_Architecture.md#ia-020041) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020041-k001"></a>K001 | 期限の設定 | [IA-020042](../IA-020042/ia_definition.md) | 1..N |
| <a id="ia-020041-k002"></a>K002 | 日程の評価 | [IA-020043](../IA-020043/ia_definition.md) | 0..N |
| <a id="ia-020041-k003"></a>K003 | 期限の対象 | テキスト | 1 |
| <a id="ia-020041-k004"></a>K004 | 期限の意味 | テキスト | 1 |
| <a id="ia-020041-k005"></a>K005 | 期限を決める対象の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..1 |
| <a id="ia-020041-k006"></a>K006 | ロードマップの項目 | 参照（[IA-000114](../IA-000114/ia_definition.md)） | 0..1 |
| <a id="ia-020041-k007"></a>K007 | 計画項目 | 参照（[IA-000118](../IA-000118/ia_definition.md)） | 0..1 |

版とロードマップの項目の期限はそれぞれ任意で、片方から他方を推定しない。
対象の種類に応じてその版または項目だけを指定し、同じ日付でも別の期限とする。
設定を古い順にたどり、期限なし・期限未決・設定要否未決・未確認を区別する。
対象の責任者が判断し、関係者が確認する。

関連する体験：[UC-000006](../../../02_UX/Definitions/UC-000006/uc_definition.md)、[UC-000032](../../../02_UX/Definitions/UC-000032/uc_definition.md)、[UC-000033](../../../02_UX/Definitions/UC-000033/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
