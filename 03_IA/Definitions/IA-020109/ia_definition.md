# IA-020109：回復対象

[台帳](../../01_Information_Architecture.md#ia-020109) › [業務・実行情報モデル › 実行の観測と回復](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020109-k001"></a>K001 | 回復が必要になった元の操作 | 参照（[IA-020094](../IA-020094/ia_definition.md)） | 1 |
| <a id="ia-020109-k002"></a>K002 | 対象 | テキスト | 1 |
| <a id="ia-020109-k003"></a>K003 | 不明点 | テキスト | 0..N |
| <a id="ia-020109-k004"></a>K004 | 残存物 | 参照（[IA-020105](../IA-020105/ia_definition.md)） | 0..N |
| <a id="ia-020109-k005"></a>K005 | 回復条件 | テキスト | 1..N |

包含元：[IA-020108 回復](../IA-020108/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000060](../../Analysis/UC-000060/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
