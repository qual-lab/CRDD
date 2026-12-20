# IA-000124：作業手順

[台帳](../../01_Information_Architecture.md#ia-000124) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000124-k001"></a>K001 | 用途 | テキスト | 1 |
| <a id="ia-000124-k002"></a>K002 | 手順の版 | 参照（[IA-000002](../IA-000002/ia_definition.md)） | 1 |
| <a id="ia-000124-k003"></a>K003 | 版の状態 | [LIF-000010/K001](../LIF-000010/lif_definition.md#lif-000010-k001) | 1 |
| <a id="ia-000124-k004"></a>K004 | 目的 | テキスト | 1 |
| <a id="ia-000124-k005"></a>K005 | 適用先 | テキスト | 1 |
| <a id="ia-000124-k006"></a>K006 | 開始条件 | テキスト | 1..N |
| <a id="ia-000124-k007"></a>K007 | 停止条件 | テキスト | 1..N |
| <a id="ia-000124-k012"></a>K012 | 手順の各段階 | [IA-000125](../IA-000125/ia_definition.md) | 1..N |

版の状態は、その手順で行う個々の作業の進行とは異なる。

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000056](../../../02_UX/Definitions/UC-000056/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000058](../../../02_UX/Definitions/UC-000058/uc_definition.md)

根拠となる段階：[UX-000101/K002](../../../02_UX/Definitions/UX-000101/ux_definition.md#k002)（規則の版と有効な手順）

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000001](../../Analysis/UC-000001/ia_analysis.md#情報設計への反映)、[UC-000002](../../Analysis/UC-000002/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
