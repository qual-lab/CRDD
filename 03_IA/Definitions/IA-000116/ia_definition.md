# IA-000116：計画の構成

[台帳](../../01_Information_Architecture.md#ia-000116) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000116-k001"></a>K001 | 計画対象 | テキスト | 1 |
| <a id="ia-000116-k002"></a>K002 | 計画期間 | テキスト | 1 |
| <a id="ia-000116-k003"></a>K003 | 計画の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |
| <a id="ia-000116-k004"></a>K004 | 元の構想 | 参照（[IA-000113](../IA-000113/ia_definition.md)） | 0..1 |
| <a id="ia-000116-k005"></a>K005 | 採用済みの範囲 | テキスト | 0..N |
| <a id="ia-000116-k006"></a>K006 | 候補と見直し条件 | テキスト | 0..N |
| <a id="ia-000116-k007"></a>K007 | 節目 | 参照（[IA-020077](../IA-020077/ia_definition.md)） | 0..N |
| <a id="ia-000116-k008"></a>K008 | 作業項目 | [IA-000118](../IA-000118/ia_definition.md) | 0..N |

包含元：[IA-000115 計画](../IA-000115/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
