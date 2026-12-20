# IA-020036：記録の出所

[台帳](../../01_Information_Architecture.md#ia-020036) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020036-k001"></a>K001 | 管理元 | テキスト | 1 |
| <a id="ia-020036-k002"></a>K002 | 記録を取得した時点の版 | 識別子 | 0..1 |
| <a id="ia-020036-k003"></a>K003 | 取得時点 | 日時 | 0..1 |

包含元：[IA-020024 訂正・削除を求めた箇所](../IA-020024/ia_definition.md)、[IA-020035 情報源](../IA-020035/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000064](../../Analysis/UC-000064/ia_analysis.md#情報設計への反映)、[UC-000065](../../Analysis/UC-000065/ia_analysis.md#情報設計への反映)、[UX-000120](../../Analysis/UX-000120/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
