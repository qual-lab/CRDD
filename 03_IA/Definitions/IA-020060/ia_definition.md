# IA-020060：会議で扱った内容

[台帳](../../01_Information_Architecture.md#ia-020060) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020060-k001"></a>K001 | 開催時点 | 日時 | 1 |
| <a id="ia-020060-k002"></a>K002 | 参加者 | テキスト | 0..N |
| <a id="ia-020060-k003"></a>K003 | 議題ごとの記録 | [IA-020063](../IA-020063/ia_definition.md) | 0..N |

包含元：[IA-020059 会議記録](../IA-020059/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
