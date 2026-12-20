# IA-020061：会議の終了確認

[台帳](../../01_Information_Architecture.md#ia-020061) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020061-k001"></a>K001 | 締めの状態 | [LIF-020009/K002](../LIF-020009/lif_definition.md#lif-020009-k002) | 1 |
| <a id="ia-020061-k002"></a>K002 | 締めた人 | テキスト | 0..1 |
| <a id="ia-020061-k003"></a>K003 | 締めた時点 | 日時 | 0..1 |
| <a id="ia-020061-k004"></a>K004 | 関連論点 | 参照（[IA-020067](../IA-020067/ia_definition.md)） | 0..N |
| <a id="ia-020061-k005"></a>K005 | 引き受けた宿題 | 参照（[IA-020070](../IA-020070/ia_definition.md)） | 0..N |

この会議から出た[候補](../IA-020064/ia_definition.md)のうち扱いが決まっていないものを先に示す。
扱いが決まっていない候補が残れば締められないが、宿題の完了は締めの条件ではない。

根拠となる段階：[UX-000111/K003](../../../02_UX/Definitions/UX-000111/ux_definition.md#k003)（扱いが決まっていない候補）

包含元：[IA-020059 会議記録](../IA-020059/ia_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
