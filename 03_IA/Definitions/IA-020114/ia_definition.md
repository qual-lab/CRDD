# IA-020114：AIの選定

[台帳](../../01_Information_Architecture.md#ia-020114) › [業務・実行情報モデル › 実行環境とAI](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020114-k001"></a>K001 | 利用候補 | [IA-020115](../IA-020115/ia_definition.md) | 0..N |
| <a id="ia-020114-k002"></a>K002 | 役への適用 | [IA-020116](../IA-020116/ia_definition.md) | 1 |
| <a id="ia-020114-k003"></a>K003 | 適用先 | テキスト | 1 |
| <a id="ia-020114-k004"></a>K004 | 実行環境 | 参照（[IA-020111](../IA-020111/ia_definition.md)） | 1 |
| <a id="ia-020114-k005"></a>K005 | 役 | テキスト | 1 |
| <a id="ia-020114-k006"></a>K006 | 設定の版 | 識別子 | 1 |

環境・適用先・役・設定の版で選定を区別する。
単体の設定者と共有の管理担当・管理者を分け、共有では登録済みの接続部と許されたモデルに限る。
設定権限を実行や未確認の引数の許可とみなさない。
選定者が判断し、実行する人が適用結果を確認する。

利用チャネル：手段は限定なし、共有設定の管理操作の受付は[未決](../../../02_UX/Definitions/UC-000051/uc_definition.md#未確認事項と戻り条件)

関連する体験：[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)、[UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)、[UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000057](../../Analysis/UC-000057/ia_analysis.md#情報設計への反映)、[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
