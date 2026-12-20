# IA-000138：発信内容

[台帳](../../01_Information_Architecture.md#ia-000138) › [成果物モデル › 発信と利用条件](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000138-k001"></a>K001 | 発信する主張とその根拠 | [IA-000140](../IA-000140/ia_definition.md) | 1..N |
| <a id="ia-000138-k002"></a>K002 | 情報を届ける相手 | テキスト | 1..N |
| <a id="ia-000138-k004"></a>K004 | 発信に使う原稿の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |
| <a id="ia-000138-k005"></a>K005 | 発信の目的 | テキスト | 1 |
| <a id="ia-000138-k009"></a>K009 | 注意点 | テキスト | 0..N |
| <a id="ia-000138-k021"></a>K021 | 行動を促す場合の案内 | [IA-000141](../IA-000141/ia_definition.md) | 0..1 |
| <a id="ia-000138-k022"></a>K022 | 媒体ごとの公開記録 | [IA-000142](../IA-000142/ia_definition.md) | 0..N |
| <a id="ia-000138-k023"></a>K023 | 追加調査が必要かの判断 | [IA-000139](../IA-000139/ia_definition.md) | 0..N |

製品と説明の照合だけで終わる場合はK023を求めない。発信を検討する場合はK023を必ず持ち、目的や受け手などの前提が異なれば判断を分ける。K002とK005は現在の発信相手と目的で、以前の探索判断を上書きしない。

関連する体験：[UC-000069](../../../02_UX/Definitions/UC-000069/uc_definition.md)、[UC-000071](../../../02_UX/Definitions/UC-000071/uc_definition.md)、[UC-000070](../../../02_UX/Definitions/UC-000070/uc_definition.md)

根拠となる段階：[UX-000122/K004](../../../02_UX/Definitions/UX-000122/ux_definition.md#k004)（対象や届け方の新設・変更と目的）

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000069](../../Analysis/UC-000069/ia_analysis.md#情報設計への反映)、[UC-000070](../../Analysis/UC-000070/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
