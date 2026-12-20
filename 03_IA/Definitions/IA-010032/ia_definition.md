# IA-010032：判断の継承

[台帳](../../01_Information_Architecture.md#ia-010032) › [規則モデル › コンテキスト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010032-k001"></a>K001 | 規則と個別判断の区別 | [IA-010033](../IA-010033/ia_definition.md) | 1 |
| <a id="ia-010032-k002"></a>K002 | 決定者と判断の根拠 | [IA-010034](../IA-010034/ia_definition.md) | 1 |
| <a id="ia-010032-k003"></a>K003 | 判断を再利用できる範囲 | [IA-010035](../IA-010035/ia_definition.md) | 1 |
| <a id="ia-010032-k004"></a>K004 | 採否を確かめる先 | [IA-010036](../IA-010036/ia_definition.md) | 1..N |

適用場面：過去の[判断（Decision）](../IA-020008/ia_definition.md)を別の時点や仕事で使うとき

関連するライフサイクル：[LIF-020001：判断の有効性と反映](../LIF-020001/lif_definition.md)

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
