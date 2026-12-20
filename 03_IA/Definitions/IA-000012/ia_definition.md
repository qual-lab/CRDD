# IA-000012：工程の成果物一覧

[台帳](../../01_Information_Architecture.md#ia-000012) › [成果物モデル › 全体の案内と工程の引き渡し](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000012-k001"></a>K001 | 対象工程 | 区分 | 1 |
| <a id="ia-000012-k002"></a>K002 | 成果物一覧の役割 | テキスト | 1 |
| <a id="ia-000012-k003"></a>K003 | 受け取る情報 | [IA-000007](../IA-000007/ia_definition.md) | 0..N |
| <a id="ia-000012-k004"></a>K004 | 分析と定義の対応 | テキスト | 0..N |
| <a id="ia-000012-k005"></a>K005 | 引き渡し先 | 参照（[IA-000014](../IA-000014/ia_definition.md)） | 0..N |
| <a id="ia-000012-k009"></a>K009 | 掲載する成果物 | [IA-000013](../IA-000013/ia_definition.md) | 1..N |

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000014](../../Analysis/UC-000014/ia_analysis.md#情報設計への反映)、[UC-000018](../../Analysis/UC-000018/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
