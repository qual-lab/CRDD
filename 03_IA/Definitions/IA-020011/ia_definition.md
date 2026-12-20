# IA-020011：判断の有効性と反映

[台帳](../../01_Information_Architecture.md#ia-020011) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020011-k001"></a>K001 | 今も判断を使えるか | [LIF-020001/K001](../LIF-020001/lif_definition.md#lif-020001-k001) | 1 |
| <a id="ia-020011-k002"></a>K002 | 置き換えた判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..1 |
| <a id="ia-020011-k003"></a>K003 | 判断を変更した理由 | テキスト | 0..1 |
| <a id="ia-020011-k004"></a>K004 | 利用先への反映 | [IA-020012](../IA-020012/ia_definition.md) | 0..N |

以前の判断を置き換えた場合は、対象の判断と理由を対にする。

包含元：[IA-020008 判断（Decision）](../IA-020008/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000025](../../Analysis/UC-000025/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
