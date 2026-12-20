# IA-020080：作業の依頼（Request）

[台帳](../../01_Information_Architecture.md#ia-020080) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020080-k001"></a>K001 | 依頼内容 | [IA-020082](../IA-020082/ia_definition.md) | 1 |
| <a id="ia-020080-k002"></a>K002 | 依頼の受付状況 | [IA-020083](../IA-020083/ia_definition.md) | 1 |
| <a id="ia-020080-k003"></a>K003 | 依頼の識別子 | 識別子 | 1 |
| <a id="ia-020080-k004"></a>K004 | 依頼した日時 | 日時 | 1 |
| <a id="ia-020080-k005"></a>K005 | 受付や進捗の問い合わせ | [IA-020081](../IA-020081/ia_definition.md) | 0..N |

依頼者と一回の依頼で識別し、同じ内容を改めて依頼した場合と再照会を分ける。
委任と渡した情報はこの依頼を指す[委任範囲](../IA-020001/ia_definition.md)と[情報の受け渡し](../IA-020028/ia_definition.md)からたどる。
本人が依頼し、受付側が受理の事実を返す。

利用チャネル：チャットAIで相談の続きに許可されたリポジトリの読み書きとコーディング作業の開始・照会・取消、共有画面・共有MCPでは本人に許された操作のみ、ほかの委任は限定なし

関連する体験：[UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000044](../../Analysis/UC-000044/ia_analysis.md#情報設計への反映)、[UC-000048](../../Analysis/UC-000048/ia_analysis.md#情報設計への反映)、[UC-000049](../../Analysis/UC-000049/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
