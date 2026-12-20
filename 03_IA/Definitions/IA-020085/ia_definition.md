# IA-020085：作業の目的と条件

[台帳](../../01_Information_Architecture.md#ia-020085) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020085-k001"></a>K001 | 目的 | テキスト | 1 |
| <a id="ia-020085-k002"></a>K002 | 期待する成果 | テキスト | 1..N |
| <a id="ia-020085-k003"></a>K003 | 前提作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 0..N |
| <a id="ia-020085-k004"></a>K004 | 範囲が競合する作業 | 参照（[IA-020084](../IA-020084/ia_definition.md)） | 0..N |
| <a id="ia-020085-k005"></a>K005 | 完了条件 | テキスト | 1..N |

包含元：[IA-020084 作業（Task）](../IA-020084/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
