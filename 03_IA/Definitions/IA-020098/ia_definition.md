# IA-020098：実行状況の観測記録

[台帳](../../01_Information_Architecture.md#ia-020098) › [業務・実行情報モデル › 実行の観測と回復](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020098-k001"></a>K001 | 実測と推定 | [IA-020100](../IA-020100/ia_definition.md) | 1..N |
| <a id="ia-020098-k002"></a>K002 | 観測の出所 | [IA-020101](../IA-020101/ia_definition.md) | 1 |
| <a id="ia-020098-k003"></a>K003 | 試行 | 参照（[IA-020087](../IA-020087/ia_definition.md)） | 1 |
| <a id="ia-020098-k004"></a>K004 | 観点 | テキスト | 1 |
| <a id="ia-020098-k005"></a>K005 | 観測時点 | 日時 | 1 |
| <a id="ia-020098-k006"></a>K006 | この観測を起点にした改善案 | [IA-020099](../IA-020099/ia_definition.md) | 0..N |

同じ試行でも観測元・時点・観点ごとに区別する。
役・実行者・実際のモデルと設定は試行から、記録者は[実行記録の保存操作](../IA-020102/ia_definition.md)からたどる。
記録側の集計、対話AIの改善案、人の採否を分け、生の出力・秘密・不要な個人情報を一律に集めない。
観測元と記録者を分け、利用者には公開可能な根拠のみ提示する。

利用チャネル：実行を記録するアプリやツール、改善案の検討は対話するAI

関連する体験：[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)、[UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md)、[UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md)、[UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000063](../../Analysis/UC-000063/ia_analysis.md#情報設計への反映)、[UX-000118](../../Analysis/UX-000118/ia_analysis.md#情報設計への反映)、[UX-000119](../../Analysis/UX-000119/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
