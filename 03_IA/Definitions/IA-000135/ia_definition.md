# IA-000135：影響分析

[台帳](../../01_Information_Architecture.md#ia-000135) › [成果物モデル › 変更記録と影響分析](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000135-k001"></a>K001 | 変更ID | CHG-ID（参照：[IA-000131/K001](../IA-000131/ia_definition.md#ia-000131-k001)） | 1 |
| <a id="ia-000135-k002"></a>K002 | 分析範囲 | [IA-000137](../IA-000137/ia_definition.md) | 1..N |
| <a id="ia-000135-k011"></a>K011 | 確認方法 | テキスト | 1..N |
| <a id="ia-000135-k012"></a>K012 | 移行の要否と条件 | テキスト | 1 |
| <a id="ia-000135-k013"></a>K013 | 復旧方法 | テキスト | 0..1 |
| <a id="ia-000135-k014"></a>K014 | 判断事項 | 参照（[IA-020004](../IA-020004/ia_definition.md)） | 0..N |

変更IDは親から受け取り、その変更の対象ごとに調査範囲を示す。

関連する体験：[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)

包含元：[IA-000131 変更](../IA-000131/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000019](../../Analysis/UC-000019/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
