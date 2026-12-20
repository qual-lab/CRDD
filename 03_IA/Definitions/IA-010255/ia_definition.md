# IA-010255：標準の改定と発行

[台帳](../../01_Information_Architecture.md#ia-010255) › [規則モデル › 標準の保守](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010255-k001"></a>K001 | 意味・規範の強さの変更と表記修正の判別条件 | テキスト | 1..N |
| <a id="ia-010255-k002"></a>K002 | 利用先と関連文書への影響 | [IA-010256](../IA-010256/ia_definition.md) | 1 |
| <a id="ia-010255-k003"></a>K003 | 改定の承認 | [IA-010257](../IA-010257/ia_definition.md) | 1..N |
| <a id="ia-010255-k004"></a>K004 | 発行する版と移行条件 | [IA-010258](../IA-010258/ia_definition.md) | 1 |
| <a id="ia-010255-k005"></a>K005 | 発行後の訂正 | [IA-010259](../IA-010259/ia_definition.md) | 1 |

適用場面：標準を改定し、移行や発行の可否、発行後の訂正を判断するとき

関連するライフサイクル：[LIF-000008：提供先ごとのリリース](../LIF-000008/lif_definition.md)

関連する体験：[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md)、[UC-000069](../../../02_UX/Definitions/UC-000069/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
