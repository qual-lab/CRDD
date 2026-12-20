# IA-000032：将来検討する候補

[台帳](../../01_Information_Architecture.md#ia-000032) › [成果物モデル › Discovery](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000032-k001"></a>K001 | 元の検討への参照 | [IA-000007](../IA-000007/ia_definition.md) | 1 |
| <a id="ia-000032-k002"></a>K002 | 候補の内容 | テキスト | 1 |
| <a id="ia-000032-k003"></a>K003 | 期待する変化 | テキスト | 1 |
| <a id="ia-000032-k004"></a>K004 | 今は扱わない理由 | テキスト | 1 |
| <a id="ia-000032-k005"></a>K005 | 必要な根拠 | テキスト | 0..N |
| <a id="ia-000032-k006"></a>K006 | 見直す契機 | テキスト | 1..N |
| <a id="ia-000032-k007"></a>K007 | 再検討先 | 参照（[IA-000113](../IA-000113/ia_definition.md)） | 0..1 |

再検討の時期が来ても、要求の採用や着手が決まったわけではない。

関連する体験：[UC-000004](../../../02_UX/Definitions/UC-000004/uc_definition.md)、[UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md)、[UC-000006](../../../02_UX/Definitions/UC-000006/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000006](../../Analysis/UC-000006/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000103](../../Analysis/UX-000103/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
