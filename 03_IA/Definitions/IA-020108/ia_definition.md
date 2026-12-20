# IA-020108：回復

[台帳](../../01_Information_Architecture.md#ia-020108) › [業務・実行情報モデル › 実行の観測と回復](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020108-k001"></a>K001 | 回復の起点 | [IA-020109](../IA-020109/ia_definition.md) | 1 |
| <a id="ia-020108-k002"></a>K002 | 回復の到達点 | [IA-020110](../IA-020110/ia_definition.md) | 1..N |
| <a id="ia-020108-k003"></a>K003 | 回復担当 | テキスト | 1 |

元の操作と回復する対象を固定し、成功・失敗・取消のいずれでも残る義務と再開先を示す。
除去は受理だけで完了とせず、不存在を確認した範囲を根拠にする。
回復担当が記録し、本人には次に選べる行動を提示する。

利用チャネル：管理・診断手段、元の依頼の確認は利用中の手段

関連する体験：[UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

<details>
<summary>直接参照した分析（6件）</summary>

[UC-000048](../../Analysis/UC-000048/ia_analysis.md#情報設計への反映)、[UC-000049](../../Analysis/UC-000049/ia_analysis.md#情報設計への反映)、[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
