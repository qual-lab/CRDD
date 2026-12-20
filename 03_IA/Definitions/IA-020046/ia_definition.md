# IA-020046：未完了事項への対応

[台帳](../../01_Information_Architecture.md#ia-020046) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020046-k001"></a>K001 | 担当 | テキスト | 1 |
| <a id="ia-020046-k002"></a>K002 | 確認時点 | 日時 | 1 |
| <a id="ia-020046-k003"></a>K003 | 採否の状態 | [LIF-000006/K002](../LIF-000006/lif_definition.md#lif-000006-k002) | 0..1 |
| <a id="ia-020046-k004"></a>K004 | 採否の判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..1 |
| <a id="ia-020046-k005"></a>K005 | 対応状況 | [LIF-000006/K003](../LIF-000006/lif_definition.md#lif-000006-k003) | 0..1 |
| <a id="ia-020046-k006"></a>K006 | 実際の対応結果 | テキスト | 0..1 |
| <a id="ia-020046-k007"></a>K007 | 採否が確定している実行根拠 | 参照（[IA-000007](../IA-000007/ia_definition.md)） | 0..N |

他で実行根拠が確定していればK007を示し、K003・K004を持たない。それ以外はK003が必要。

根拠となる段階：[UX-000110/K004](../../../02_UX/Definitions/UX-000110/ux_definition.md#k004)（反映先と結果）

包含元：[IA-020044 未完了事項](../IA-020044/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000024](../../Analysis/UC-000024/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)、[UX-000110](../../Analysis/UX-000110/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
