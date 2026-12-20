# IA-020044：未完了事項

[台帳](../../01_Information_Architecture.md#ia-020044) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020044-k001"></a>K001 | 課題の由来 | [IA-020045](../IA-020045/ia_definition.md) | 1 |
| <a id="ia-020044-k002"></a>K002 | 再検討と対応 | [IA-020046](../IA-020046/ia_definition.md) | 1..N |
| <a id="ia-020044-k003"></a>K003 | 残した課題 | テキスト | 1 |
| <a id="ia-020044-k004"></a>K004 | 登録状況 | [LIF-000006/K001](../LIF-000006/lif_definition.md#lif-000006-k001) | 1 |

発生元と残した課題で一件と数える。
処置の履歴から現在の採否と対応を別々にたどり、見送りや再検討で課題を増やさない。
担当が記録し、判断者と引き継ぐ人が確認する。

関連する体験：[UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)

<details>
<summary>直接参照した分析（10件）</summary>

[UC-000014](../../Analysis/UC-000014/ia_analysis.md#情報設計への反映)、[UC-000024](../../Analysis/UC-000024/ia_analysis.md#情報設計への反映)、[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000047](../../Analysis/UC-000047/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000110](../../Analysis/UX-000110/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
