# IA-020051：切り替え前の仕事と再開に必要な情報

[台帳](../../01_Information_Architecture.md#ia-020051) › [業務・実行情報モデル › リポジトリと変更の共有](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020051-k001"></a>K001 | 切替前の仕事 | テキスト | 1 |
| <a id="ia-020051-k002"></a>K002 | 残した差分 | 参照（[IA-020052](../IA-020052/ia_definition.md)） | 0..N |
| <a id="ia-020051-k003"></a>K003 | 再確認が必要な範囲 | テキスト | 0..N |
| <a id="ia-020051-k004"></a>K004 | 元の基点 | 参照（[IA-020050](../IA-020050/ia_definition.md)） | 1 |

復帰時は切替前の基点と同じ作業の差分を確認する。

包含元：[IA-020049 作業領域](../IA-020049/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)、[UX-000107](../../Analysis/UX-000107/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
