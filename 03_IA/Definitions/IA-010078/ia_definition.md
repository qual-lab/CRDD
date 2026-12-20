# IA-010078：工程レビュー

[台帳](../../01_Information_Architecture.md#ia-010078) › [規則モデル › レビュー・監査](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010078-k001"></a>K001 | 確認する版と範囲 | [IA-010079](../IA-010079/ia_definition.md) | 1 |
| <a id="ia-010078-k002"></a>K002 | 工程固有の成立条件 | [IA-010080](../IA-010080/ia_definition.md) | 1..N |
| <a id="ia-010078-k003"></a>K003 | 成果物の網羅性 | [IA-010081](../IA-010081/ia_definition.md) | 1 |
| <a id="ia-010078-k004"></a>K004 | 工程間の引き渡し | [IA-010082](../IA-010082/ia_definition.md) | 1 |

適用場面：成果を次工程に渡せるか、承認を求める前に確かめるとき

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
