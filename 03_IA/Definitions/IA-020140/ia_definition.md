# IA-020140：リリース

[台帳](../../01_Information_Architecture.md#ia-020140) › [業務・実行情報モデル › 提供と標準の利用](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020140-k001"></a>K001 | 提供対象 | [IA-020141](../IA-020141/ia_definition.md) | 1 |
| <a id="ia-020140-k002"></a>K002 | 提供の経過 | [IA-020142](../IA-020142/ia_definition.md) | 0..N |
| <a id="ia-020140-k003"></a>K003 | 提供責任者 | テキスト | 1 |

提供物の版と提供先の組で一件とする。
提供の判断と実際の反映・復旧は別に確かめる。
提供責任者が判断し、受け手には提供範囲を提示する。

利用チャネル：版の記録の直接閲覧、提供手段は限定なし

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000006](../../../02_UX/Definitions/UC-000006/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
