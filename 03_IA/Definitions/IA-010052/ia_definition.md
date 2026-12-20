# IA-010052：外部への送信

[台帳](../../01_Information_Architecture.md#ia-010052) › [規則モデル › 情報管理ポリシー](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010052-k001"></a>K001 | 送信の目的・相手・内容 | [IA-010053](../IA-010053/ia_definition.md) | 1..N |
| <a id="ia-010052-k002"></a>K002 | 送信の許可と停止条件 | [IA-010054](../IA-010054/ia_definition.md) | 1 |
| <a id="ia-010052-k003"></a>K003 | 許可の再確認 | [IA-010055](../IA-010055/ia_definition.md) | 1 |

適用場面：外部へ情報を渡す前、または送り先・目的・内容が変わるとき

関連するライフサイクル：[LIF-020002：本人の同意と操作の許可](../LIF-020002/lif_definition.md)

関連する体験：[UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md)、[UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md)、[UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
