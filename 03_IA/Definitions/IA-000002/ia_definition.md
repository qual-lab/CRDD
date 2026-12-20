# IA-000002：成果物の版

[台帳](../../01_Information_Architecture.md#ia-000002) › [成果物モデル › 成果物と識別](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000002-k001"></a>K001 | 対象の成果物 | 参照（[IA-000001](../IA-000001/ia_definition.md)） | 1 |
| <a id="ia-000002-k002"></a>K002 | 改訂版の識別子 | 識別子 | 1 |
| <a id="ia-000002-k003"></a>K003 | 改訂前の版 | 参照（[IA-000002](ia_definition.md)） | 0..N |
| <a id="ia-000002-k004"></a>K004 | 差分 | テキスト | 0..1 |
| <a id="ia-000002-k005"></a>K005 | 改訂理由 | テキスト | 1 |
| <a id="ia-000002-k006"></a>K006 | 適用対象 | テキスト | 1..N |
| <a id="ia-000002-k007"></a>K007 | 適用期間 | テキスト | 0..1 |
| <a id="ia-000002-k008"></a>K008 | 確認の根拠にした成果物の版 | 参照（[IA-000002](ia_definition.md)） | 0..N |
| <a id="ia-000002-k010"></a>K010 | 実行条件 | [IA-000003](../IA-000003/ia_definition.md) | 0..1 |

改訂版は一つの成果物の中で一意とする。
後続版は元の版から逆にたどれる。

関連する体験：[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000069](../../Analysis/UC-000069/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
