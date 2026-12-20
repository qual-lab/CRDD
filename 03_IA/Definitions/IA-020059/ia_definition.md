# IA-020059：会議記録

[台帳](../../01_Information_Architecture.md#ia-020059) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020059-k001"></a>K001 | 会議当時の記録 | [IA-020060](../IA-020060/ia_definition.md) | 1 |
| <a id="ia-020059-k002"></a>K002 | 会議の終了確認 | [IA-020061](../IA-020061/ia_definition.md) | 1 |
| <a id="ia-020059-k003"></a>K003 | 訂正と削除 | [IA-020062](../IA-020062/ia_definition.md) | 0..N |
| <a id="ia-020059-k004"></a>K004 | 案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-020059-k005"></a>K005 | 会議の識別 | 識別子 | 1 |
| <a id="ia-020059-k006"></a>K006 | 記録者 | テキスト | 1 |
| <a id="ia-020059-k007"></a>K007 | 管理元 | テキスト | 1 |
| <a id="ia-020059-k008"></a>K008 | 今回に引き継いだ前回の会議 | 参照（[IA-020059](ia_definition.md)） | 0..N |

引き継ぎ元は同じ案件で今回より前の会議を明示して指定する。日付の近さや会議名から推定しない。複数の会議を引き継ぐときも元の会議ごとに宿題をたどる。

案件と一回の会議で識別する。
発言・観察・仮説は決定とは別に残し、後日の進展で当時の内容を変えない。
訂正・削除は[論点のK003](../IA-020067/ia_definition.md#ia-020067-k003)と同じ条件に従う。
記録者が残し、判断者が締め、許された人が参照する。

利用チャネル：画面・AI経由（MCP）・プログラム経由（HTTP API）で登録・編集・削除・一覧・取得

関連する体験：[UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md)、[UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md)、[UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)、[UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md)、[UC-000037](../../../02_UX/Definitions/UC-000037/uc_definition.md)、[UC-000038](../../../02_UX/Definitions/UC-000038/uc_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UC-000038](../../Analysis/UC-000038/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
