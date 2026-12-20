# IA-010047：情報の保護

[台帳](../../01_Information_Architecture.md#ia-010047) › [規則モデル › 情報管理ポリシー](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010047-k001"></a>K001 | 機密性と保護方法 | [IA-010048](../IA-010048/ia_definition.md) | 1..N |
| <a id="ia-010047-k002"></a>K002 | 閲覧・変更の権限 | [IA-010049](../IA-010049/ia_definition.md) | 1..N |
| <a id="ia-010047-k003"></a>K003 | 保持と削除 | [IA-010050](../IA-010050/ia_definition.md) | 1..N |
| <a id="ia-010047-k004"></a>K004 | 情報保護上の事故への対応 | [IA-010051](../IA-010051/ia_definition.md) | 1 |

適用場面：情報を閲覧・加工・保持・削除するときや、意図しない開示が疑われるとき

関連するライフサイクル：[LIF-020002：本人の同意と操作の許可](../LIF-020002/lif_definition.md)、[LIF-020004：記録の保持](../LIF-020004/lif_definition.md)

関連する体験：[UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md)、[UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md)、[UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md)、[UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md)、[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000065](../../../02_UX/Definitions/UC-000065/uc_definition.md)、[UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
