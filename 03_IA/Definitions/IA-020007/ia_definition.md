# IA-020007：回答を待つ範囲

[台帳](../../01_Information_Architecture.md#ia-020007) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020007-k001"></a>K001 | 判断者 | テキスト | 1 |
| <a id="ia-020007-k002"></a>K002 | 必要な判断 | テキスト | 1 |
| <a id="ia-020007-k003"></a>K003 | 追加入力 | テキスト | 0..N |
| <a id="ia-020007-k004"></a>K004 | 停止する範囲 | テキスト | 0..N |
| <a id="ia-020007-k005"></a>K005 | 続けられる範囲 | テキスト | 0..N |
| <a id="ia-020007-k006"></a>K006 | 再開条件 | テキスト | 0..N |
| <a id="ia-020007-k007"></a>K007 | 回答状況 | [LIF-020011/K002](../LIF-020011/lif_definition.md#lif-020011-k002) | 1 |

包含元：[IA-020004 判断事項](../IA-020004/ia_definition.md)

<details>
<summary>直接参照した分析（9件）</summary>

[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000046](../../Analysis/UC-000046/ia_analysis.md#情報設計への反映)、[UC-000069](../../Analysis/UC-000069/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
