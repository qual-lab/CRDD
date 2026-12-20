# IA-010149：アーキテクチャ

[台帳](../../01_Information_Architecture.md#ia-010149) › [規則モデル › 開発プロセス](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010149-k001"></a>K001 | 構造と責務の分担 | [IA-010150](../IA-010150/ia_definition.md) | 1 |
| <a id="ia-010149-k002"></a>K002 | 状態の管理と依存の向き | [IA-010151](../IA-010151/ia_definition.md) | 1 |
| <a id="ia-010149-k003"></a>K003 | 境界をまたぐ処理の保証 | [IA-010152](../IA-010152/ia_definition.md) | 1..N |
| <a id="ia-010149-k004"></a>K004 | 失敗時の保証と復旧 | [IA-010153](../IA-010153/ia_definition.md) | 1 |
| <a id="ia-010149-k005"></a>K005 | 移行・置換時の保証 | [IA-010154](../IA-010154/ia_definition.md) | 1 |
| <a id="ia-010149-k006"></a>K006 | 実現上の制約で見直す判断と決定元の特定基準 | テキスト | 1..N |
| <a id="ia-010149-k007"></a>K007 | 実装規約の策定 | [IA-010155](../IA-010155/ia_definition.md) | 1 |

適用場面：操作と振る舞いの約束を、実現する側の責務や境界に分けるとき

関連する体験：[UC-000009](../../../02_UX/Definitions/UC-000009/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
