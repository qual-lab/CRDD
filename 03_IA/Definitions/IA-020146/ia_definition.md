# IA-020146：標準の適用

[台帳](../../01_Information_Architecture.md#ia-020146) › [業務・実行情報モデル › 提供と標準の利用](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020146-k001"></a>K001 | 適用の前提 | [IA-020147](../IA-020147/ia_definition.md) | 1 |
| <a id="ia-020146-k002"></a>K002 | 採用先での差異 | [IA-020148](../IA-020148/ia_definition.md) | 0..N |
| <a id="ia-020146-k003"></a>K003 | 採用先 | テキスト | 1 |
| <a id="ia-020146-k004"></a>K004 | 適用対象 | テキスト | 1 |

採用先と適用対象の組で識別する。
利用する版と[適用状態](../LIF-020008/lif_definition.md#lif-020008-k001)はその採用先に対応する[依存先](../IA-020143/ia_definition.md)の切替から読み、独自に更新しない。
導入担当が記録し、採用先の判断者が切替を決定する。

利用チャネル：案内・変更記録の直接閲覧、AIを介した参照

関連する体験：[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000001](../../../02_UX/Definitions/UC-000001/uc_definition.md)、[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000001](../../Analysis/UC-000001/ia_analysis.md#情報設計への反映)、[UC-000002](../../Analysis/UC-000002/ia_analysis.md#情報設計への反映)、[UC-000055](../../Analysis/UC-000055/ia_analysis.md#情報設計への反映)、[UC-000056](../../Analysis/UC-000056/ia_analysis.md#情報設計への反映)、[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
