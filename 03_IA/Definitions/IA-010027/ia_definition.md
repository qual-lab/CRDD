# IA-010027：成果物の識別と履歴

[台帳](../../01_Information_Architecture.md#ia-010027) › [規則モデル › コンテキスト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010027-k001"></a>K001 | 対象の同一性 | [IA-010028](../IA-010028/ia_definition.md) | 1..N |
| <a id="ia-010027-k002"></a>K002 | 分割・統合・廃止と体系再編 | [IA-010029](../IA-010029/ia_definition.md) | 1..N |
| <a id="ia-010027-k003"></a>K003 | 採否の対象と状態 | [IA-010030](../IA-010030/ia_definition.md) | 1..N |
| <a id="ia-010027-k004"></a>K004 | 改定案と承認済みの内容 | [IA-010031](../IA-010031/ia_definition.md) | 1 |
| <a id="ia-010027-k005"></a>K005 | 採否と進捗を分ける基準 | テキスト | 1..N |

適用場面：番号の発行、改題、分割・統合、廃止や参照先の切り替えを行うとき

参照規則：[発行と採番](../../../03_Documentation.md#83-発行と採番)、[訂正、置換、履歴](../../../03_Documentation.md#85-訂正置換履歴)

関連するライフサイクル：[LIF-000001：探索記録と定義](../LIF-000001/lif_definition.md)

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
