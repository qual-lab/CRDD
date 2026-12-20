# IA-000131：変更

[台帳](../../01_Information_Architecture.md#ia-000131) › [成果物モデル › 変更記録と影響分析](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000131-k001"></a>K001 | 変更ID | CHG-ID | 1 |
| <a id="ia-000131-k002"></a>K002 | 変更名 | テキスト | 1 |
| <a id="ia-000131-k003"></a>K003 | 追跡状態 | [LIF-000007/K001](../LIF-000007/lif_definition.md#lif-000007-k001) | 1 |
| <a id="ia-000131-k004"></a>K004 | 契機と情報源 | テキスト | 1..N |
| <a id="ia-000131-k005"></a>K005 | 変更前の状況 | テキスト | 1 |
| <a id="ia-000131-k006"></a>K006 | 期待する結果 | テキスト | 1 |
| <a id="ia-000131-k007"></a>K007 | 維持する条件 | テキスト | 0..N |
| <a id="ia-000131-k008"></a>K008 | 対象外 | テキスト | 0..N |
| <a id="ia-000131-k009"></a>K009 | 変更分類 | 区分 | 1 |
| <a id="ia-000131-k010"></a>K010 | 変更対象 | [IA-000133](../IA-000133/ia_definition.md) | 1..N |
| <a id="ia-000131-k011"></a>K011 | 影響分析 | [IA-000135](../IA-000135/ia_definition.md) | 0..N |
| <a id="ia-000131-k012"></a>K012 | 採否と判断の根拠 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..N |
| <a id="ia-000131-k013"></a>K013 | 反映した版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..N |
| <a id="ia-000131-k014"></a>K014 | 確認した版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 0..N |
| <a id="ia-000131-k015"></a>K015 | 確認結果 | 参照（[IA-000089](../IA-000089/ia_definition.md)） | 0..N |
| <a id="ia-000131-k016"></a>K016 | 残件の追跡先 | 参照（[IA-020044](../IA-020044/ia_definition.md)） | 0..N |
| <a id="ia-000131-k017"></a>K017 | 対象のリリース | 参照（[IA-020140](../IA-020140/ia_definition.md)） | 0..N |
| <a id="ia-000131-k018"></a>K018 | 提供しない場合の理由 | テキスト | 0..1 |
| <a id="ia-000131-k019"></a>K019 | 検証結果 | 参照（[IA-000102](../IA-000102/ia_definition.md)） | 0..N |
| <a id="ia-000131-k020"></a>K020 | 変更経路と実績 | [IA-000132](../IA-000132/ia_definition.md) | 1..N |

確認した版は、各確認結果の[確認対象](../IA-000092/ia_definition.md)で固定した版、または各検証結果の[検証対象版](../IA-000102/ia_definition.md)から特定する。
反映しただけの版を確認済みに含めない。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)

<details>
<summary>直接参照した分析（11件）</summary>

[UC-000002](../../Analysis/UC-000002/ia_analysis.md#情報設計への反映)、[UC-000015](../../Analysis/UC-000015/ia_analysis.md#情報設計への反映)、[UC-000019](../../Analysis/UC-000019/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
