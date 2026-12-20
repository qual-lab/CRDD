# IA-010037：依存関係の管理

[台帳](../../01_Information_Architecture.md#ia-010037) › [規則モデル › コンテキスト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010037-k001"></a>K001 | 明示する依存の範囲 | [IA-010038](../IA-010038/ia_definition.md) | 1 |
| <a id="ia-010037-k002"></a>K002 | 適用する版と優先関係 | [IA-010039](../IA-010039/ia_definition.md) | 1 |
| <a id="ia-010037-k003"></a>K003 | 更新と切戻し | [IA-010040](../IA-010040/ia_definition.md) | 1 |
| <a id="ia-010037-k004"></a>K004 | 利用先ごとの適用状況 | [IA-010041](../IA-010041/ia_definition.md) | 1 |

適用場面：[依存先](../IA-020143/ia_definition.md)の変更や手元の上書きが、利用側の保証を変え得るとき

関連するライフサイクル：[LIF-020008：利用先ごとの標準・依存先の版](../LIF-020008/lif_definition.md)

関連する体験：[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
