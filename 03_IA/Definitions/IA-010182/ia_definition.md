# IA-010182：未完了事項の追跡

[台帳](../../01_Information_Architecture.md#ia-010182) › [規則モデル › プロジェクト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010182-k001"></a>K001 | 登録する対象 | [IA-010183](../IA-010183/ia_definition.md) | 1 |
| <a id="ia-010182-k002"></a>K002 | 採否と対応状況 | [IA-010184](../IA-010184/ia_definition.md) | 1 |
| <a id="ia-010182-k003"></a>K003 | 担当と次の対応 | [IA-010185](../IA-010185/ia_definition.md) | 1 |
| <a id="ia-010182-k004"></a>K004 | 保留事項の再検討の契機 | テキスト | 1..N |
| <a id="ia-010182-k005"></a>K005 | 終了と履歴の保持 | [IA-010186](../IA-010186/ia_definition.md) | 1 |

適用場面：今の仕事に残る事項を登録し、再検討・引き継ぎ・終了を判断するとき

関連するライフサイクル：[LIF-000006：未完了事項](../LIF-000006/lif_definition.md)

関連する体験：[UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)、[UC-000006](../../../02_UX/Definitions/UC-000006/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
