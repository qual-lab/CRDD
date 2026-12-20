# IA-020004：判断事項

[台帳](../../01_Information_Architecture.md#ia-020004) › [業務・実行情報モデル › 委任・判断・分担](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020004-k001"></a>K001 | 判断の前提 | [IA-020005](../IA-020005/ia_definition.md) | 1 |
| <a id="ia-020004-k002"></a>K002 | 選択肢 | [IA-020006](../IA-020006/ia_definition.md) | 0..N |
| <a id="ia-020004-k003"></a>K003 | 回答待ちの範囲 | [IA-020007](../IA-020007/ia_definition.md) | 1 |
| <a id="ia-020004-k004"></a>K004 | 判断対象 | テキスト | 1 |
| <a id="ia-020004-k005"></a>K005 | 問い | テキスト | 1 |
| <a id="ia-020004-k006"></a>K006 | 提案者 | テキスト | 1 |
| <a id="ia-020004-k007"></a>K007 | 元の仕事 | テキスト | 0..N |

一つの判断対象でも別々に回答・保留できる問いは分ける。
既回答は[判断](../IA-020008/ia_definition.md)から、依存する選択肢は相手の問いと案の組からたどる。
通知を見逃しても、元の仕事から判断者と再開条件が分かる。
提案者が整理し、決定権を持つ人に提示する。

利用チャネル：普段使うAIからの問い返し、人が判断する手段は限定なし

関連する体験：[UC-000042](../../../02_UX/Definitions/UC-000042/uc_definition.md)、[UC-000011](../../../02_UX/Definitions/UC-000011/uc_definition.md)、[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)

根拠となる段階：[UX-000113/K003](../../../02_UX/Definitions/UX-000113/ux_definition.md#k003)（問いと選択肢）

<details>
<summary>直接参照した分析（16件）</summary>

[UC-000011](../../Analysis/UC-000011/ia_analysis.md#情報設計への反映)、[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)、[UC-000040](../../Analysis/UC-000040/ia_analysis.md#情報設計への反映)、[UC-000041](../../Analysis/UC-000041/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000046](../../Analysis/UC-000046/ia_analysis.md#情報設計への反映)、[UC-000047](../../Analysis/UC-000047/ia_analysis.md#情報設計への反映)、[UC-000069](../../Analysis/UC-000069/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000122](../../Analysis/UX-000122/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
