# IA-020013：分担

[台帳](../../01_Information_Architecture.md#ia-020013) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020013-k001"></a>K001 | 役割の割り当て | [IA-020014](../IA-020014/ia_definition.md) | 1 |
| <a id="ia-020013-k002"></a>K002 | 成果の受け渡し | [IA-020015](../IA-020015/ia_definition.md) | 1 |
| <a id="ia-020013-k003"></a>K003 | 作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 1 |
| <a id="ia-020013-k004"></a>K004 | 作業の段階 | テキスト | 1 |
| <a id="ia-020013-k005"></a>K005 | 役 | テキスト | 1 |
| <a id="ia-020013-k006"></a>K006 | 取りまとめ役 | テキスト | 1 |

作業・段階・役と割り当ての履歴で分担を区別する。
交代前の割り当てを残し、利用可否・操作の許可・実際の実行者を区別する。
実行者はその分担を引き受けた[試行](../IA-020087/ia_definition.md)からたどる。
取りまとめ役が割り当て、各担当に必要部分だけを共有する。

利用チャネル：分担の手段は限定なし

関連する体験：[UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md)、[UC-000016](../../../02_UX/Definitions/UC-000016/uc_definition.md)、[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
