# IA-000007：成果物への参照

[台帳](../../01_Information_Architecture.md#ia-000007) › [成果物モデル › 成果物と識別](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000007-k001"></a>K001 | 参照する成果物と箇所 | [IA-000008](../IA-000008/ia_definition.md) | 1 |
| <a id="ia-000007-k002"></a>K002 | 参照する版の指定 | [IA-000009](../IA-000009/ia_definition.md) | 1 |
| <a id="ia-000007-k008"></a>K008 | 参照元 | 参照（[IA-000001](../IA-000001/ia_definition.md)） | 1 |
| <a id="ia-000007-k009"></a>K009 | 用途と理由 | テキスト | 1 |
| <a id="ia-000007-k010"></a>K010 | 参照できない範囲 | テキスト | 0..1 |

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000042](../../../02_UX/Definitions/UC-000042/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)

包含元：[IA-000011 案内と参照先](../IA-000011/ia_definition.md)、[IA-000012 工程の成果物一覧](../IA-000012/ia_definition.md)、[IA-000013 成果物の案内](../IA-000013/ia_definition.md)、[IA-000015 他工程への引き渡し条件](../IA-000015/ia_definition.md)、[IA-000032 将来検討する候補](../IA-000032/ia_definition.md)、[IA-000034 利用者像](../IA-000034/ia_definition.md)、[IA-000087 基本設計](../IA-000087/ia_definition.md)、[IA-000092 確認の前提](../IA-000092/ia_definition.md)、[IA-000093 確認結果の判定](../IA-000093/ia_definition.md)、[IA-000094 指摘と再確認](../IA-000094/ia_definition.md)、[IA-000097 検証義務](../IA-000097/ia_definition.md)、[IA-000099 検証項目](../IA-000099/ia_definition.md)、[IA-000103 検証項目の観測](../IA-000103/ia_definition.md)、[IA-000110 検証義務ごとの進み具合](../IA-000110/ia_definition.md)、[IA-000117 目標達成の見通し](../IA-000117/ia_definition.md)、[IA-000120 案件の現況](../IA-000120/ia_definition.md)、[IA-000121 次の判断材料](../IA-000121/ia_definition.md)、[IA-000130 完了条件ごとの達成状況](../IA-000130/ia_definition.md)、[IA-000133 変更対象](../IA-000133/ia_definition.md)、[IA-000134 変更の反映先](../IA-000134/ia_definition.md)、[IA-000136 依存先と利用側への影響](../IA-000136/ia_definition.md)、[IA-000140 発信する主張とその根拠](../IA-000140/ia_definition.md)、[IA-000142 媒体ごとの公開](../IA-000142/ia_definition.md)、[IA-000144 利用条件の案内](../IA-000144/ia_definition.md)

<details>
<summary>直接参照した分析（10件）</summary>

[UC-000002](../../Analysis/UC-000002/ia_analysis.md#情報設計への反映)、[UC-000003](../../Analysis/UC-000003/ia_analysis.md#情報設計への反映)、[UC-000018](../../Analysis/UC-000018/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000110](../../Analysis/UX-000110/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
