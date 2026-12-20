# IA-020025：操作の許可

[台帳](../../01_Information_Architecture.md#ia-020025) › [業務・実行情報モデル › 同意・許可・情報の受け渡し](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020025-k001"></a>K001 | 許可の境界 | [IA-020026](../IA-020026/ia_definition.md) | 1 |
| <a id="ia-020025-k002"></a>K002 | 判断材料 | [IA-020027](../IA-020027/ia_definition.md) | 1 |
| <a id="ia-020025-k003"></a>K003 | 許可を与える人 | テキスト | 0..1 |
| <a id="ia-020025-k004"></a>K004 | 有効性 | [LIF-020002/K002](../LIF-020002/lif_definition.md#lif-020002-k002) | 1 |

主体・対象・操作・目的ごとに、許可を与えた人と有効範囲を確かめる。
閲覧と変更を分け、有効な許可には許可者と根拠が必要になる。
許可を与える側が決め、実行側と本人は必要な範囲を確認する。

利用チャネル：限定なし、共有利用の範囲の確認は共有画面・共有MCP

関連する体験：[UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md)、[UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md)、[UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md)、[UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md)

<details>
<summary>直接参照した分析（14件）</summary>

[UC-000009](../../Analysis/UC-000009/ia_analysis.md#情報設計への反映)、[UC-000029](../../Analysis/UC-000029/ia_analysis.md#情報設計への反映)、[UC-000038](../../Analysis/UC-000038/ia_analysis.md#情報設計への反映)、[UC-000040](../../Analysis/UC-000040/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000065](../../Analysis/UC-000065/ia_analysis.md#情報設計への反映)、[UC-000066](../../Analysis/UC-000066/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)、[UX-000120](../../Analysis/UX-000120/ia_analysis.md#情報設計への反映)、[UX-000121](../../Analysis/UX-000121/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
