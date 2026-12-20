# IA-000011：案内と参照先

[台帳](../../01_Information_Architecture.md#ia-000011) › [成果物モデル › 全体の案内と工程の引き渡し](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000011-k001"></a>K001 | 読者 | テキスト | 1..N |
| <a id="ia-000011-k002"></a>K002 | 始めたい仕事 | テキスト | 1 |
| <a id="ia-000011-k003"></a>K003 | 前提 | テキスト | 0..N |
| <a id="ia-000011-k004"></a>K004 | 適用範囲 | テキスト | 1 |
| <a id="ia-000011-k005"></a>K005 | 次の行動 | テキスト | 1..N |
| <a id="ia-000011-k006"></a>K006 | 必要な記録 | [IA-000007](../IA-000007/ia_definition.md) | 0..N |
| <a id="ia-000011-k007"></a>K007 | 判断の所在 | テキスト | 0..1 |
| <a id="ia-000011-k008"></a>K008 | 問い合わせ先 | テキスト | 0..1 |

関連する体験：[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md)、[UC-000001](../../../02_UX/Definitions/UC-000001/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000001](../../Analysis/UC-000001/ia_analysis.md#情報設計への反映)、[UC-000002](../../Analysis/UC-000002/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
