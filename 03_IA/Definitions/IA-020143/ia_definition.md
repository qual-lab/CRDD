# IA-020143：依存先

[台帳](../../01_Information_Architecture.md#ia-020143) › [業務・実行情報モデル › 提供と標準の利用](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020143-k001"></a>K001 | 依存の対象 | [IA-020144](../IA-020144/ia_definition.md) | 1 |
| <a id="ia-020143-k002"></a>K002 | 版の切替 | [IA-020145](../IA-020145/ia_definition.md) | 0..N |

利用元と依存の役割で識別する。
同じ提供物でも利用元ごとに候補・適用版と復旧先を区別する。
利用側が適用範囲を管理し、影響先に提示する。

利用チャネル：直接閲覧・AIを介した参照

関連する体験：[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000056](../../Analysis/UC-000056/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
