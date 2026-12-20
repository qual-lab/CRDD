# IA-000102：検証結果

[台帳](../../01_Information_Architecture.md#ia-000102) › [成果物モデル › レビューと品質保証](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000102-k001"></a>K001 | 項目ごとの観測 | [IA-000103](../IA-000103/ia_definition.md) | 0..N |
| <a id="ia-000102-k002"></a>K002 | 評価 | [IA-000104](../IA-000104/ia_definition.md) | 1 |
| <a id="ia-000102-k003"></a>K003 | 品質保証ID | QA-ID（参照：[IA-000096/K003](../IA-000096/ia_definition.md#ia-000096-k003)） | 1 |
| <a id="ia-000102-k004"></a>K004 | 対象の定義の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |
| <a id="ia-000102-k005"></a>K005 | 検証の対象とした版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |

検証する対象の版と、検証方法を定めた品質保証の定義の版を区別する。
未実施・停止で観測や判定がなくても、検証対象版を示す。

関連する体験：[UC-000022](../../../02_UX/Definitions/UC-000022/uc_definition.md)、[UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md)、[UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000005](../../Analysis/UC-000005/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
