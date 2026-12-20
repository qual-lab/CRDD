# IA-020016：指摘

[台帳](../../01_Information_Architecture.md#ia-020016) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020016-k001"></a>K001 | 指摘した問題 | [IA-020017](../IA-020017/ia_definition.md) | 1 |
| <a id="ia-020016-k002"></a>K002 | 是正と再確認 | [IA-020018](../IA-020018/ia_definition.md) | 0..N |
| <a id="ia-020016-k003"></a>K003 | 指摘元の確認 | 参照（[IA-000089](../IA-000089/ia_definition.md)） | 1 |
| <a id="ia-020016-k004"></a>K004 | 指摘元での識別 | 識別子 | 1 |
| <a id="ia-020016-k005"></a>K005 | 解消状況 | [LIF-000003/K001](../LIF-000003/lif_definition.md#lif-000003-k001) | 1 |

確認結果の中で問題を一件ずつ識別し、同じ問題による影響箇所は一つの指摘にまとめる。
是正しただけでは解消にならない。
確認者が示し、是正担当が対処し、確認者が解消を判定する。

利用チャネル：記録の直接閲覧・AIを介した確認、品質判断の根拠は外部ツールなしで閲覧可能

関連する体験：[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)、[UC-000016](../../../02_UX/Definitions/UC-000016/uc_definition.md)、[UC-000017](../../../02_UX/Definitions/UC-000017/uc_definition.md)、[UC-000020](../../../02_UX/Definitions/UC-000020/uc_definition.md)、[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000016](../../Analysis/UC-000016/ia_analysis.md#情報設計への反映)、[UC-000017](../../Analysis/UC-000017/ia_analysis.md#情報設計への反映)、[UC-000020](../../Analysis/UC-000020/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
