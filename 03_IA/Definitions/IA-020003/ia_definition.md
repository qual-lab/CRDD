# IA-020003：委任の限界

[台帳](../../01_Information_Architecture.md#ia-020003) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020003-k001"></a>K001 | 人に残す判断 | テキスト | 0..N |
| <a id="ia-020003-k002"></a>K002 | 停止条件 | テキスト | 1..N |
| <a id="ia-020003-k003"></a>K003 | 再委任の限界 | テキスト | 1 |
| <a id="ia-020003-k004"></a>K004 | 判断を戻す相手 | テキスト | 1 |

包含元：[IA-020001 委任範囲](../IA-020001/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000040](../../Analysis/UC-000040/ia_analysis.md#情報設計への反映)、[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
