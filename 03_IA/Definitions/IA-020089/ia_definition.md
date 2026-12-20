# IA-020089：試行の経過

[台帳](../../01_Information_Architecture.md#ia-020089) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020089-k001"></a>K001 | 確認時点 | 日時 | 1 |
| <a id="ia-020089-k002"></a>K002 | 到達点 | テキスト | 1 |
| <a id="ia-020089-k003"></a>K003 | 中断理由 | テキスト | 0..1 |
| <a id="ia-020089-k004"></a>K004 | 操作ごとの結果 | 参照（[IA-020094](../IA-020094/ia_definition.md)） | 0..N |
| <a id="ia-020089-k005"></a>K005 | 実行状況の観測記録 | 参照（[IA-020098](../IA-020098/ia_definition.md)） | 0..N |
| <a id="ia-020089-k006"></a>K006 | 試行の状態 | [LIF-020011/K004](../LIF-020011/lif_definition.md#lif-020011-k004) | 1 |

中断時は理由を、終了時は同じ回の終了時点を示す。再照会は新しい回としない。
同じ試行を指す[操作](../IA-020094/ia_definition.md)と[観測](../IA-020098/ia_definition.md)から確認時点までの経過を求める。

包含元：[IA-020087 試行（Attempt）](../IA-020087/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000046](../../Analysis/UC-000046/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
