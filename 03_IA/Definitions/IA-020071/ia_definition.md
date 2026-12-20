# IA-020071：宿題の約束

[台帳](../../01_Information_Architecture.md#ia-020071) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020071-k001"></a>K001 | 内容 | テキスト | 1 |
| <a id="ia-020071-k002"></a>K002 | 依頼者 | テキスト | 1 |
| <a id="ia-020071-k003"></a>K003 | 担当 | テキスト | 1 |
| <a id="ia-020071-k004"></a>K004 | 期限 | 参照（[IA-020041](../IA-020041/ia_definition.md)） | 0..1 |
| <a id="ia-020071-k005"></a>K005 | 完了条件 | テキスト | 1..N |
| <a id="ia-020071-k006"></a>K006 | 関連論点 | 参照（[IA-020067](../IA-020067/ia_definition.md)） | 0..N |

包含元：[IA-020070 宿題](../IA-020070/ia_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
