# IA-000029：要求条件

[台帳](../../01_Information_Architecture.md#ia-000029) › [成果物モデル › Discovery](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000029-k001"></a>K001 | 条件キー | ローカルキー | 1 |
| <a id="ia-000029-k002"></a>K002 | 条件の種類 | 区分 | 1 |
| <a id="ia-000029-k003"></a>K003 | 条件内容 | テキスト | 1 |

条件キーは親の要求ID内で一意とする。
成立条件・反証・制約の別にかかわらず、同じ要求内でキーを重ねない。

包含元：[IA-000028 要求](../IA-000028/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000005](../../Analysis/UC-000005/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
