# IA-020137：利用資格

[台帳](../../01_Information_Architecture.md#ia-020137) › [業務・実行情報モデル › 利用者・権限管理](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020137-k001"></a>K001 | 本人確認 | [IA-020138](../IA-020138/ia_definition.md) | 1 |
| <a id="ia-020137-k002"></a>K002 | 資格の効力 | [IA-020139](../IA-020139/ia_definition.md) | 1 |

本人・利用先・利用手段・有効期間で区別する。
同じ本人の別手段の資格やクライアントへのログインで代用しない。
本人の明示ログアウトは全接点の新規利用を止めるが、開始済みの仕事の継続・取消・結果公開は接続や資格の寿命だけでは決めない。
本人確認側が確認し、本人に自分の利用可否を提示する。

利用チャネル：共有画面・共有MCPでの外部ログイン、本人によるログアウトは全接点の新規利用に適用

関連する体験：[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000053](../../../02_UX/Definitions/UC-000053/uc_definition.md)、[UC-000054](../../../02_UX/Definitions/UC-000054/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000050](../../Analysis/UC-000050/ia_analysis.md#情報設計への反映)、[UC-000053](../../Analysis/UC-000053/ia_analysis.md#情報設計への反映)、[UC-000054](../../Analysis/UC-000054/ia_analysis.md#情報設計への反映)、[UX-000116](../../Analysis/UX-000116/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
