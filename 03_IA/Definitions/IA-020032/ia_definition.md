# IA-020032：プロジェクト

[台帳](../../01_Information_Architecture.md#ia-020032) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020032-k001"></a>K001 | 案件の基本情報 | [IA-020033](../IA-020033/ia_definition.md) | 1 |
| <a id="ia-020032-k002"></a>K002 | 案件に結び付く情報 | [IA-020034](../IA-020034/ia_definition.md) | 1 |
| <a id="ia-020032-k003"></a>K003 | 案件識別 | 識別子 | 1 |

名称・保存場所・リポジトリ数が変わっても同じ案件を追う。
複数のリポジトリを使っても案件は一件と数える。
運営者が管理し、参加者と比較者は許された範囲を参照する。

利用チャネル：記録の直接閲覧・AIへの質問・専用の操作画面、複数案件の比較は限定なし

関連する体験：[UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md)、[UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md)、[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000039](../../../02_UX/Definitions/UC-000039/uc_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000031](../../Analysis/UC-000031/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)、[UX-000112](../../Analysis/UX-000112/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
