# IA-000001：成果物

[台帳](../../01_Information_Architecture.md#ia-000001) › [成果物モデル › 成果物と識別](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000001-k001"></a>K001 | 安定ID | 安定コンテキストID（参照：[IA-000004/K003](../IA-000004/ia_definition.md#ia-000004-k003)・[IA-000004/K001](../IA-000004/ia_definition.md#ia-000004-k001)・[IA-000004/K002](../IA-000004/ia_definition.md#ia-000004-k002)） | 0..1 |
| <a id="ia-000001-k002"></a>K002 | 対象 | テキスト | 1 |
| <a id="ia-000001-k003"></a>K003 | 成果物の役割 | テキスト | 1 |
| <a id="ia-000001-k004"></a>K004 | 成果物の種類 | 区分 | 1 |
| <a id="ia-000001-k005"></a>K005 | 題名 | テキスト | 1 |
| <a id="ia-000001-k006"></a>K006 | 目的 | テキスト | 1 |
| <a id="ia-000001-k007"></a>K007 | 対象範囲 | テキスト | 1 |
| <a id="ia-000001-k008"></a>K008 | 責任者 | テキスト | 1..N |
| <a id="ia-000001-k009"></a>K009 | 管理元 | テキスト | 1 |
| <a id="ia-000001-k010"></a>K010 | 現在の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |

安定IDがなければ対象と役割の組で識別する。
掲載先が増えても同じ成果物である。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000003](../../Analysis/UC-000003/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
