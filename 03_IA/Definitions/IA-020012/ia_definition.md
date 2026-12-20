# IA-020012：判断の反映先

[台帳](../../01_Information_Architecture.md#ia-020012) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020012-k001"></a>K001 | 利用先 | テキスト | 1 |
| <a id="ia-020012-k002"></a>K002 | 渡した版 | 識別子 | 0..1 |
| <a id="ia-020012-k003"></a>K003 | 渡した範囲 | テキスト | 1 |
| <a id="ia-020012-k004"></a>K004 | 適用結果 | [LIF-020001/K002](../LIF-020001/lif_definition.md#lif-020001-k002) | 1 |
| <a id="ia-020012-k005"></a>K005 | 実際に反映した内容 | テキスト | 0..N |
| <a id="ia-020012-k006"></a>K006 | 未確認の範囲 | テキスト | 0..N |
| <a id="ia-020012-k007"></a>K007 | 確認の根拠 | テキスト | 0..N |

包含元：[IA-020011 判断の有効性と反映](../IA-020011/ia_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000025](../../Analysis/UC-000025/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000068](../../Analysis/UC-000068/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000110](../../Analysis/UX-000110/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
