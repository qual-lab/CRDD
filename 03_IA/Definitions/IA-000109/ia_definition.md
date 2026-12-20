# IA-000109：根拠の有効性

[台帳](../../01_Information_Architecture.md#ia-000109) › [成果物モデル › レビューと品質保証](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000109-k001"></a>K001 | 対象の結果 | 参照（[IA-000105](../IA-000105/ia_definition.md)） | 1 |
| <a id="ia-000109-k002"></a>K002 | 根拠の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |
| <a id="ia-000109-k003"></a>K003 | 評価対象との変更点 | テキスト | 0..N |
| <a id="ia-000109-k004"></a>K004 | 再評価の要否 | 真偽値 | 1 |
| <a id="ia-000109-k005"></a>K005 | 根拠の扱い | [LIF-000004/K003](../LIF-000004/lif_definition.md#lif-000004-k003) | 1 |
| <a id="ia-000109-k006"></a>K006 | 判断理由 | テキスト | 1 |

K004は適用可否が未確認の場合、または失効した根拠を代替できない範囲がある場合に真とする。
代替できた範囲と代替の判定をK006からたどれるようにし、旧根拠の失効や当時の結果を上書きしない。

包含元：[IA-000107 現在の品質状態](../IA-000107/ia_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000012](../../Analysis/UC-000012/ia_analysis.md#情報設計への反映)、[UC-000021](../../Analysis/UC-000021/ia_analysis.md#情報設計への反映)、[UC-000022](../../Analysis/UC-000022/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
