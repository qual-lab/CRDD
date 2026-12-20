# IA-020028：情報の受け渡し

[台帳](../../01_Information_Architecture.md#ia-020028) › [業務・実行情報モデル › 同意・許可・情報の受け渡し](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020028-k001"></a>K001 | 受け渡し経路 | [IA-020029](../IA-020029/ia_definition.md) | 1 |
| <a id="ia-020028-k002"></a>K002 | 情報ごとの受け渡し | [IA-020030](../IA-020030/ia_definition.md) | 1..N |
| <a id="ia-020028-k003"></a>K003 | 元の仕事 | テキスト | 1 |
| <a id="ia-020028-k004"></a>K004 | 受け渡しの識別 | 識別子 | 1 |
| <a id="ia-020028-k005"></a>K005 | 元の作業依頼 | 参照（[IA-020080](../IA-020080/ia_definition.md)） | 0..1 |
| <a id="ia-020028-k006"></a>K006 | 情報の管理者 | テキスト | 1 |

同じ内容・相手でも送受信の一回ごとに区別する。
作業の依頼があればそこからたどり、開示の許可・実際の取得・採否・利用先での反映を区別する。
情報の管理者が範囲を決め、受け手には必要部分だけを提示する。

利用チャネル：外部送受信は限定なし、チャットAIからの依頼は元の会話で確認

関連する体験：[UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md)、[UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md)、[UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md)、[UC-000025](../../../02_UX/Definitions/UC-000025/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000044](../../Analysis/UC-000044/ia_analysis.md#情報設計への反映)、[UC-000064](../../Analysis/UC-000064/ia_analysis.md#情報設計への反映)、[UC-000067](../../Analysis/UC-000067/ia_analysis.md#情報設計への反映)、[UC-000068](../../Analysis/UC-000068/ia_analysis.md#情報設計への反映)、[UX-000121](../../Analysis/UX-000121/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
