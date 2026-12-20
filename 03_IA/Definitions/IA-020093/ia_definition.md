# IA-020093：仕事全体の実行結果（Result）

[台帳](../../01_Information_Architecture.md#ia-020093) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020093-k001"></a>K001 | 操作ごとの実行状況と影響 | [IA-020094](../IA-020094/ia_definition.md) | 0..N |
| <a id="ia-020093-k002"></a>K002 | 必要な結果がそろったかの確認 | [IA-020095](../IA-020095/ia_definition.md) | 0..1 |
| <a id="ia-020093-k003"></a>K003 | 元の依頼 | 参照（[IA-020080](../IA-020080/ia_definition.md)） | 0..1 |
| <a id="ia-020093-k004"></a>K004 | 依頼を介さない作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 0..1 |
| <a id="ia-020093-k005"></a>K005 | 本人からの訂正・削除依頼 | 参照（[IA-020023](../IA-020023/ia_definition.md)） | 0..1 |

起点は作業の依頼、依頼を介さない作業、本人からの訂正・削除依頼のいずれか一つ。同じ起点の操作を一つにまとめ、別の依頼に結果を移さない。
作業の依頼には結果一式の受領を必ず示す。本人からの訂正・削除依頼では、該当箇所からK001の各操作をたどり、受付と実際の変更を分ける。
どの操作か分からない場合と、操作を実行しなかった場合を区別する。
実行側が根拠を示し、依頼者が許された範囲で受領する。

利用チャネル：チャットAIからの依頼は元の会話で結果確認、ほかの接点では許された範囲のみ

関連する体験：[UC-000060](../../../02_UX/Definitions/UC-000060/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000040](../../Analysis/UC-000040/ia_analysis.md#情報設計への反映)、[UC-000065](../../Analysis/UC-000065/ia_analysis.md#情報設計への反映)、[UX-000120](../../Analysis/UX-000120/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
