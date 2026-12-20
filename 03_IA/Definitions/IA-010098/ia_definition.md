# IA-010098：指摘管理

[台帳](../../01_Information_Architecture.md#ia-010098) › [規則モデル › レビュー・監査](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010098-k001"></a>K001 | 指摘と原因分析 | [IA-010099](../IA-010099/ia_definition.md) | 1 |
| <a id="ia-010098-k002"></a>K002 | 是正方針の統合 | [IA-010100](../IA-010100/ia_definition.md) | 1 |
| <a id="ia-010098-k003"></a>K003 | 原因に応じた是正先の選定基準 | テキスト | 1..N |
| <a id="ia-010098-k004"></a>K004 | 再確認 | [IA-010101](../IA-010101/ia_definition.md) | 1 |

適用場面：[指摘](../IA-020016/ia_definition.md)を受け取ってから、修正した版と影響先で解消を確認するまで

関連するライフサイクル：[LIF-000003：レビュー・監査の指摘](../LIF-000003/lif_definition.md)

関連する体験：[UC-000016](../../../02_UX/Definitions/UC-000016/uc_definition.md)、[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
