# IA-020035：情報源

[台帳](../../01_Information_Architecture.md#ia-020035) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020035-k001"></a>K001 | 記録の出所 | [IA-020036](../IA-020036/ia_definition.md) | 1 |
| <a id="ia-020035-k002"></a>K002 | 利用上の制約 | [IA-020037](../IA-020037/ia_definition.md) | 1 |
| <a id="ia-020035-k003"></a>K003 | 情報の役割 | テキスト | 1 |
| <a id="ia-020035-k004"></a>K004 | 記録の所在 | テキスト | 1 |
| <a id="ia-020035-k005"></a>K005 | 対象工程 | テキスト | 0..1 |

案件・工程・情報の役割・所在で候補を区別し、管理元と版をたどる。
一つに定まらない場合は開示できる候補と不足を示し、人が特定するまで操作しない。
管理者が示し、利用者は参照できる範囲で特定する。

利用チャネル：記録の直接閲覧・AIを介した参照

関連する体験：[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md)、[UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000008](../../Analysis/UC-000008/ia_analysis.md#情報設計への反映)、[UC-000031](../../Analysis/UC-000031/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000112](../../Analysis/UX-000112/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
