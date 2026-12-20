# IA-020128：共有対象

[台帳](../../01_Information_Architecture.md#ia-020128) › [業務・実行情報モデル › 利用者・権限管理](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020128-k001"></a>K001 | 登録範囲 | [IA-020129](../IA-020129/ia_definition.md) | 1 |
| <a id="ia-020128-k002"></a>K002 | 実効範囲 | [IA-020130](../IA-020130/ia_definition.md) | 0..N |

同じリポジトリでも共有先ごとに登録を区別する。
登録や管理ロールは内容への操作許可ではなく、解除後も本体・他の登録・データは残る。
管理担当・管理者が[管理権限](../IA-020123/ia_definition.md)の範囲で登録・解除し、本人には許された対象だけを提示する。

利用チャネル：共有画面・共有MCP（本人の利用）、管理操作の受付は[未決](../../../02_UX/Definitions/UC-000051/uc_definition.md#未確認事項と戻り条件)

関連する体験：[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000026](../../Analysis/UC-000026/ia_analysis.md#情報設計への反映)、[UC-000050](../../Analysis/UC-000050/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
