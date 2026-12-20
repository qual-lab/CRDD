# IA-010089：準拠監査

[台帳](../../01_Information_Architecture.md#ia-010089) › [規則モデル › レビュー・監査](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010089-k001"></a>K001 | 準拠基準 | [IA-010090](../IA-010090/ia_definition.md) | 1..N |
| <a id="ia-010089-k002"></a>K002 | 準拠評価 | [IA-010091](../IA-010091/ia_definition.md) | 1 |
| <a id="ia-010089-k003"></a>K003 | 準拠表明 | [IA-010092](../IA-010092/ia_definition.md) | 1 |

適用場面：準拠基準に影響が及ぶときや、[準拠表明](../IA-000095/ia_definition.md)の根拠を評価するとき

関連するライフサイクル：[LIF-000005：準拠表明の可否](../LIF-000005/lif_definition.md)

関連する体験：[UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md)、[UC-000069](../../../02_UX/Definitions/UC-000069/uc_definition.md)、[UC-000070](../../../02_UX/Definitions/UC-000070/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
