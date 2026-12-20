# IA-000133：変更対象

[台帳](../../01_Information_Architecture.md#ia-000133) › [成果物モデル › 変更記録と影響分析](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000133-k001"></a>K001 | 変更ID | CHG-ID（参照：[IA-000131/K001](../IA-000131/ia_definition.md#ia-000131-k001)） | 1 |
| <a id="ia-000133-k002"></a>K002 | 対象の成果物 | 参照（[IA-000001](../IA-000001/ia_definition.md)） | 1 |
| <a id="ia-000133-k003"></a>K003 | 対象箇所・観点 | [IA-000007](../IA-000007/ia_definition.md) | 1 |
| <a id="ia-000133-k004"></a>K004 | 基準版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..1 |
| <a id="ia-000133-k005"></a>K005 | 変更前後の差 | テキスト | 1 |
| <a id="ia-000133-k006"></a>K006 | 維持条件 | テキスト（参照：[IA-000131/K007](../IA-000131/ia_definition.md#ia-000131-k007)） | 0..N |
| <a id="ia-000133-k007"></a>K007 | 反映先 | [IA-000134](../IA-000134/ia_definition.md) | 0..N |
| <a id="ia-000133-k008"></a>K008 | 対応する判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..N |
| <a id="ia-000133-k009"></a>K009 | 実際に反映した差分 | 参照（[IA-020052](../IA-020052/ia_definition.md)） | 0..N |

差分を扱う場合は、変更対象の箇所と基準版・反映版に合う比較範囲だけを対応付ける。

変更IDは親の変更と一致し、維持条件はこの対象に関わるものに限る。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)

包含元：[IA-000131 変更](../IA-000131/ia_definition.md)

<details>
<summary>直接参照した分析（6件）</summary>

[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
