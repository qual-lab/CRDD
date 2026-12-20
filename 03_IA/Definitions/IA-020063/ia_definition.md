# IA-020063：議題ごとの記録

[台帳](../../01_Information_Architecture.md#ia-020063) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020063-k001"></a>K001 | 議題 | テキスト | 1 |
| <a id="ia-020063-k002"></a>K002 | 発言 | テキスト | 0..N |
| <a id="ia-020063-k003"></a>K003 | 観察 | テキスト | 0..N |
| <a id="ia-020063-k004"></a>K004 | 仮説 | テキスト | 0..N |
| <a id="ia-020063-k005"></a>K005 | 当時の決定 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..N |

包含元：[IA-020060 会議で扱った内容](../IA-020060/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
