# IA-000118：計画上の作業項目

[台帳](../../01_Information_Architecture.md#ia-000118) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000118-k001"></a>K001 | 作業内容 | テキスト | 1 |
| <a id="ia-000118-k002"></a>K002 | 先行作業 | 参照（[IA-000118](ia_definition.md)） | 0..N |
| <a id="ia-000118-k003"></a>K003 | 前提となる判断 | 参照（[IA-020004](../IA-020004/ia_definition.md)） | 0..N |
| <a id="ia-000118-k004"></a>K004 | 担当 | テキスト | 0..N |

包含元：[IA-000116 計画の構成](../IA-000116/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000033](../../Analysis/UC-000033/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
