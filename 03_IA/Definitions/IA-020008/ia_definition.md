# IA-020008：判断（Decision）

[台帳](../../01_Information_Architecture.md#ia-020008) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020008-k001"></a>K001 | 決定内容 | [IA-020009](../IA-020009/ia_definition.md) | 1 |
| <a id="ia-020008-k002"></a>K002 | 判断の継承と反映 | [IA-020011](../IA-020011/ia_definition.md) | 1 |
| <a id="ia-020008-k003"></a>K003 | 判断事項 | 参照（[IA-020004](../IA-020004/ia_definition.md)） | 1 |
| <a id="ia-020008-k004"></a>K004 | 回答の順序 | 数値 | 1 |
| <a id="ia-020008-k005"></a>K005 | 判断時点 | 日時 | 1 |

同じ問いの中で回答の順序を一意にし、訂正前の判断と当時の根拠も残す。
採用と利用先での反映を分け、新しい対話に渡した範囲・版から今の意図と過去の判断をたどる。
根拠の不足や競合は判断者に戻す。
判断者が決め、影響する担当に必要な範囲で共有する。

利用チャネル：判断記録の直接閲覧・AIへの引き継ぎ

関連する体験：[UC-000042](../../../02_UX/Definitions/UC-000042/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)

<details>
<summary>直接参照した分析（26件）</summary>

[UC-000006](../../Analysis/UC-000006/ia_analysis.md#情報設計への反映)、[UC-000010](../../Analysis/UC-000010/ia_analysis.md#情報設計への反映)、[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000015](../../Analysis/UC-000015/ia_analysis.md#情報設計への反映)、[UC-000016](../../Analysis/UC-000016/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000056](../../Analysis/UC-000056/ia_analysis.md#情報設計への反映)、[UC-000068](../../Analysis/UC-000068/ia_analysis.md#情報設計への反映)、[UC-000070](../../Analysis/UC-000070/ia_analysis.md#情報設計への反映)、[UC-000071](../../Analysis/UC-000071/ia_analysis.md#情報設計への反映)、[UC-000073](../../Analysis/UC-000073/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000103](../../Analysis/UX-000103/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000105](../../Analysis/UX-000105/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000110](../../Analysis/UX-000110/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000119](../../Analysis/UX-000119/ia_analysis.md#情報設計への反映)、[UX-000121](../../Analysis/UX-000121/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)、[UX-000123](../../Analysis/UX-000123/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
