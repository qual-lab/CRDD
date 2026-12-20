# IA-000056：体験品質

[台帳](../../01_Information_Architecture.md#ia-000056) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000056-k001"></a>K001 | 対象範囲 | テキスト | 1 |
| <a id="ia-000056-k002"></a>K002 | 品質の観点 | テキスト | 1 |
| <a id="ia-000056-k003"></a>K003 | 守る成果 | テキスト（参照：[IA-000047/K007](../IA-000047/ia_definition.md#ia-000047-k007)） | 1..N |
| <a id="ia-000056-k004"></a>K004 | 成立しない反例 | テキスト（参照：[IA-000047/K015](../IA-000047/ia_definition.md#ia-000047-k015)） | 1..N |
| <a id="ia-000056-k009"></a>K009 | 競合時の優先判断 | [IA-000057](../IA-000057/ia_definition.md) | 0..N |

成果と反例は、対象範囲に含まれるUC-IDごとにその定義を参照する。

関連する体験：[UC-000005](../../../02_UX/Definitions/UC-000005/uc_definition.md)、[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000022](../../../02_UX/Definitions/UC-000022/uc_definition.md)

包含元：[IA-000051 体験マップ](../IA-000051/ia_definition.md)、[IA-000052 利用の流れ](../IA-000052/ia_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
