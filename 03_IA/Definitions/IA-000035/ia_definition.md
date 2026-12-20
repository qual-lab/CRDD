# IA-000035：利用場面

[台帳](../../01_Information_Architecture.md#ia-000035) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000035-k001"></a>K001 | 利用の契機 | テキスト | 1 |
| <a id="ia-000035-k002"></a>K002 | 到達したい成果 | テキスト | 1 |
| <a id="ia-000035-k003"></a>K003 | 主な利用者 | 参照（[IA-000034](../IA-000034/ia_definition.md)） | 1..N |
| <a id="ia-000035-k004"></a>K004 | 置かれた状況 | テキスト | 1 |
| <a id="ia-000035-k005"></a>K005 | 開始条件 | テキスト | 0..N |
| <a id="ia-000035-k007"></a>K007 | 必要な判断 | テキスト | 0..N |
| <a id="ia-000035-k008"></a>K008 | 成立しない場合 | テキスト | 0..N |
| <a id="ia-000035-k009"></a>K009 | 回復後の戻り先 | 参照（[IA-000038](../IA-000038/ia_definition.md)） | 0..N |
| <a id="ia-000035-k010"></a>K010 | 用途別の利用手段の必要性 | [IA-000037](../IA-000037/ia_definition.md) | 0..N |

使える手段は、この場面を指定した[利用手段の必要性](../IA-000037/ia_definition.md)からたどる。

関連する体験：[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000007](../../Analysis/UC-000007/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
