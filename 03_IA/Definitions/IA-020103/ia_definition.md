# IA-020103：記録の由来

[台帳](../../01_Information_Architecture.md#ia-020103) › [業務・実行情報モデル › 実行の観測と回復](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020103-k001"></a>K001 | 対象の観測 | 参照（[IA-020098](../IA-020098/ia_definition.md)） | 1 |
| <a id="ia-020103-k002"></a>K002 | 記録の作成者 | テキスト | 1 |
| <a id="ia-020103-k003"></a>K003 | 記録先 | テキスト | 1 |
| <a id="ia-020103-k004"></a>K004 | 記録の許可 | 参照（[IA-020025](../IA-020025/ia_definition.md)） | 0..1 |

包含元：[IA-020102 実行記録の保存操作](../IA-020102/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000062](../../Analysis/UC-000062/ia_analysis.md#情報設計への反映)、[UX-000118](../../Analysis/UX-000118/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
