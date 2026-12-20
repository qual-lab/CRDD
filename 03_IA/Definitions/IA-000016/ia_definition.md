# IA-000016：探索記録

[台帳](../../01_Information_Architecture.md#ia-000016) › [成果物モデル › Discovery](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000016-k001"></a>K001 | 探索ID | EXP-ID | 1 |
| <a id="ia-000016-k002"></a>K002 | 探索名 | テキスト | 1 |
| <a id="ia-000016-k003"></a>K003 | 探索状態 | [LIF-000001/K001](../LIF-000001/lif_definition.md#lif-000001-k001) | 1 |
| <a id="ia-000016-k004"></a>K004 | 主な情報源・根拠 | 参照（[IA-020035](../IA-020035/ia_definition.md)） | 1..N |
| <a id="ia-000016-k005"></a>K005 | 当事者 | テキスト | 1..N |
| <a id="ia-000016-k006"></a>K006 | 場面 | テキスト | 1..N |
| <a id="ia-000016-k007"></a>K007 | 困りごと | テキスト | 1 |
| <a id="ia-000016-k008"></a>K008 | 既存の回避策と限界 | テキスト | 0..N |
| <a id="ia-000016-k009"></a>K009 | 解くべき問題 | テキスト | 1 |
| <a id="ia-000016-k010"></a>K010 | 原因の仮説 | テキスト | 0..N |
| <a id="ia-000016-k011"></a>K011 | 反例 | テキスト | 0..N |
| <a id="ia-000016-k012"></a>K012 | 確かめた事実 | テキスト | 0..N |
| <a id="ia-000016-k013"></a>K013 | 残る不確かさ | テキスト | 0..N |
| <a id="ia-000016-k025"></a>K025 | 理解の確認 | [IA-000017](../IA-000017/ia_definition.md) | 0..N |
| <a id="ia-000016-k026"></a>K026 | 検討した方針 | [IA-000018](../IA-000018/ia_definition.md) | 0..N |

人に問題認識を確かめる必要がある場合は、回答を得られなくても確認状況を残す。

関連する体験：[UC-000004](../../../02_UX/Definitions/UC-000004/uc_definition.md)、[UC-000005](../../../02_UX/Definitions/UC-000005/uc_definition.md)、[UC-000001](../../../02_UX/Definitions/UC-000001/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000001](../../Analysis/UC-000001/ia_analysis.md#情報設計への反映)、[UC-000004](../../Analysis/UC-000004/ia_analysis.md#情報設計への反映)、[UC-000071](../../Analysis/UC-000071/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
