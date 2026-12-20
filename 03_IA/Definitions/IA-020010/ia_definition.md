# IA-020010：選択肢ごとの判断

[台帳](../../01_Information_Architecture.md#ia-020010) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020010-k001"></a>K001 | 対象の案 | 参照（[IA-020006](../IA-020006/ia_definition.md)） | 1 |
| <a id="ia-020010-k002"></a>K002 | 採用・見送り・保留の別 | 区分 | 1 |
| <a id="ia-020010-k003"></a>K003 | この案についての理由 | テキスト | 1 |

回答した判断事項の中で案の識別子を照合する。提示していない案は見送りに含めない。

包含元：[IA-020009 判断の根拠と適用範囲](../IA-020009/ia_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
