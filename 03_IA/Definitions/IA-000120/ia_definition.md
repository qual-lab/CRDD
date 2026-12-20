# IA-000120：案件の現況

[台帳](../../01_Information_Architecture.md#ia-000120) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000120-k001"></a>K001 | 案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-000120-k002"></a>K002 | 基準時点 | テキスト | 1 |
| <a id="ia-000120-k003"></a>K003 | 状況を確認した版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..N |
| <a id="ia-000120-k004"></a>K004 | 進行中の仕事 | テキスト | 0..N |
| <a id="ia-000120-k005"></a>K005 | 重要なリスク | テキスト | 0..N |
| <a id="ia-000120-k006"></a>K006 | 根拠の所在 | [IA-000007](../IA-000007/ia_definition.md) | 1..N |
| <a id="ia-000120-k007"></a>K007 | 共有する分析 | 参照（[IA-020038](../IA-020038/ia_definition.md)） | 0..N |
| <a id="ia-000120-k008"></a>K008 | 不足している情報 | テキスト | 0..N |

案件と基準時点で識別する。
AIや専用ツールがなくても読める事実を共有分析と区別する。

包含元：[IA-000119 プロジェクトの現在地](../IA-000119/ia_definition.md)

<details>
<summary>直接参照した分析（6件）</summary>

[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000039](../../Analysis/UC-000039/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)、[UX-000112](../../Analysis/UX-000112/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
