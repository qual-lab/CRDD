# IA-020009：判断の根拠と適用範囲

[台帳](../../01_Information_Architecture.md#ia-020009) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020009-k001"></a>K001 | 結論 | テキスト | 1 |
| <a id="ia-020009-k002"></a>K002 | 決定者 | テキスト | 1 |
| <a id="ia-020009-k003"></a>K003 | 適用範囲 | テキスト | 1 |
| <a id="ia-020009-k004"></a>K004 | 判断理由 | テキスト | 1 |
| <a id="ia-020009-k005"></a>K005 | 根拠とした版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..N |
| <a id="ia-020009-k006"></a>K006 | 事実 | テキスト | 0..N |
| <a id="ia-020009-k007"></a>K007 | 解釈 | テキスト | 0..N |
| <a id="ia-020009-k008"></a>K008 | 仮説 | テキスト | 0..N |
| <a id="ia-020009-k009"></a>K009 | 反証 | テキスト | 0..N |
| <a id="ia-020009-k010"></a>K010 | 選択肢ごとの判断 | [IA-020010](../IA-020010/ia_definition.md) | 0..N |

選択肢を比較した回答では、提示した案ごとに一件。当時の理由を保ち、回答を改めたときは新しい判断に結び直す。

包含元：[IA-020008 判断（Decision）](../IA-020008/ia_definition.md)

<details>
<summary>直接参照した分析（10件）</summary>

[UC-000003](../../Analysis/UC-000003/ia_analysis.md#情報設計への反映)、[UC-000011](../../Analysis/UC-000011/ia_analysis.md#情報設計への反映)、[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000025](../../Analysis/UC-000025/ia_analysis.md#情報設計への反映)、[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
