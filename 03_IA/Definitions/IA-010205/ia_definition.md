# IA-010205：変更管理

[台帳](../../01_Information_Architecture.md#ia-010205) › [規則モデル › プロジェクト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010205-k001"></a>K001 | 追跡が必要な変更 | [IA-010206](../IA-010206/ia_definition.md) | 1 |
| <a id="ia-010205-k002"></a>K002 | 変更の意図と保持条件 | [IA-010207](../IA-010207/ia_definition.md) | 1 |
| <a id="ia-010205-k003"></a>K003 | 不具合と要求変更の区別 | [IA-010208](../IA-010208/ia_definition.md) | 1 |
| <a id="ia-010205-k004"></a>K004 | 既存の変更への統合と分割 | [IA-010209](../IA-010209/ia_definition.md) | 1 |
| <a id="ia-010205-k005"></a>K005 | 変更の影響と進め方 | [IA-010210](../IA-010210/ia_definition.md) | 1 |
| <a id="ia-010205-k006"></a>K006 | 判断と実施結果の追跡 | [IA-010211](../IA-010211/ia_definition.md) | 1 |
| <a id="ia-010205-k007"></a>K007 | 段階ごとの完了条件 | [IA-010212](../IA-010212/ia_definition.md) | 1 |
| <a id="ia-010205-k008"></a>K008 | 範囲や前提の変化 | [IA-010213](../IA-010213/ia_definition.md) | 1 |
| <a id="ia-010205-k009"></a>K009 | 目的や優先順位の見直し | [IA-010214](../IA-010214/ia_definition.md) | 1 |
| <a id="ia-010205-k010"></a>K010 | 予定と実績の照合 | [IA-010215](../IA-010215/ia_definition.md) | 1 |
| <a id="ia-010205-k011"></a>K011 | 反映先と検証した版 | [IA-010216](../IA-010216/ia_definition.md) | 1 |
| <a id="ia-010205-k012"></a>K012 | 変更の完了 | [IA-010217](../IA-010217/ia_definition.md) | 1 |
| <a id="ia-010205-k013"></a>K013 | 変更の再開と是正 | [IA-010218](../IA-010218/ia_definition.md) | 1 |

適用場面：変更を追跡する必要性を判断するときから、実施結果の確認・終了・再開まで

関連する情報：[変更記録と影響分析](../../02_Information_Model.md#group-166)、[リリース](../IA-020140/ia_definition.md)、[リポジトリと変更の共有](../../02_Information_Model.md#group-170)

関連するライフサイクル：[LIF-000007：変更記録](../LIF-000007/lif_definition.md)

関連する体験：[UC-000004](../../../02_UX/Definitions/UC-000004/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
