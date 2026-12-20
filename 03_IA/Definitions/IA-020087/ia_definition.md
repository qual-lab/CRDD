# IA-020087：試行（Attempt）

[台帳](../../01_Information_Architecture.md#ia-020087) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020087-k001"></a>K001 | 試行の実行条件と実績 | [IA-020088](../IA-020088/ia_definition.md) | 1 |
| <a id="ia-020087-k002"></a>K002 | 試行中の経過 | [IA-020089](../IA-020089/ia_definition.md) | 0..N |
| <a id="ia-020087-k003"></a>K003 | 作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 1 |
| <a id="ia-020087-k004"></a>K004 | 元の作業依頼 | 参照（[IA-020080](../IA-020080/ia_definition.md)） | 0..1 |
| <a id="ia-020087-k005"></a>K005 | 前の試行 | 参照（[IA-020087](ia_definition.md)） | 0..1 |
| <a id="ia-020087-k006"></a>K006 | 再試行の理由 | テキスト | 0..1 |

どの作業の何回目の実行かで、一つの試行を識別する。
一回の実行開始で試行が生じる。受付・分担・引き渡しや再試行の決定だけでは生じない。開始後の失敗も一回に数える。
同じ試行を再開したり、再接続して状況を確かめたりしても、実行回数は増えない。開始したか分からないとき、記録がないだけで未実行とは判断しない。
依頼があればその受付に結び付く作業に限る。
実行側が記録し、依頼者に必要な結果、運用側に許された診断を提示する。

利用チャネル：作業の照会は依頼元のチャットAI、試行ごとの内訳の確認手段は限定なし

関連する体験：[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000063](../../../02_UX/Definitions/UC-000063/uc_definition.md)、[UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md)、[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
