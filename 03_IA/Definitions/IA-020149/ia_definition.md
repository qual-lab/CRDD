# IA-020149：標準の改定

[台帳](../../01_Information_Architecture.md#ia-020149) › [業務・実行情報モデル › 提供と標準の利用](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020149-k001"></a>K001 | 改定の必要性 | [IA-020150](../IA-020150/ia_definition.md) | 1 |
| <a id="ia-020149-k002"></a>K002 | 適用先への影響 | [IA-020151](../IA-020151/ia_definition.md) | 0..N |
| <a id="ia-020149-k003"></a>K003 | 標準の変更ID | CHG-ID（参照：[IA-000131/K001](../IA-000131/ia_definition.md#ia-000131-k001)） | 1 |
| <a id="ia-020149-k004"></a>K004 | 改定の対象となる標準の版 | 識別子 | 1 |
| <a id="ia-020149-k005"></a>K005 | 発行したリリース | 参照（[IA-020140](../IA-020140/ia_definition.md)） | 0..N |

発生元の案件での是正と標準の改定を分ける。
標準として発行した版と各利用先での[適用](../IA-020146/ia_definition.md)を区別する。
保守担当が記録し、採用の決定者と利用側が確認する。

利用チャネル：案内・変更記録の直接閲覧、AIを介した参照

関連する体験：[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
