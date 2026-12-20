# IA-010170：品質保証の検証設計

[台帳](../../01_Information_Architecture.md#ia-010170) › [規則モデル › 開発プロセス](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010170-k001"></a>K001 | 検証方法の選択 | [IA-010171](../IA-010171/ia_definition.md) | 1 |
| <a id="ia-010170-k002"></a>K002 | 判定基準と限界 | [IA-010172](../IA-010172/ia_definition.md) | 1 |
| <a id="ia-010170-k003"></a>K003 | 単独確認と組み合わせ確認の対象を分ける基準 | テキスト | 1..N |
| <a id="ia-010170-k004"></a>K004 | 専門的な再確認 | [IA-010173](../IA-010173/ia_definition.md) | 1 |
| <a id="ia-010170-k005"></a>K005 | 検証設計の確定時期 | [IA-010174](../IA-010174/ia_definition.md) | 1 |

適用場面：保証する条件ごとに、何をどう確かめて判定するかを決めるとき

関連する体験：[UC-000005](../../../02_UX/Definitions/UC-000005/uc_definition.md)、[UC-000016](../../../02_UX/Definitions/UC-000016/uc_definition.md)、[UC-000022](../../../02_UX/Definitions/UC-000022/uc_definition.md)、[UC-000021](../../../02_UX/Definitions/UC-000021/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
