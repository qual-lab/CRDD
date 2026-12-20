# IA-020123：利用者

[台帳](../../01_Information_Architecture.md#ia-020123) › [業務・実行情報モデル › 利用者・権限管理](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020123-k001"></a>K001 | 本人の登録 | [IA-020124](../IA-020124/ia_definition.md) | 1 |
| <a id="ia-020123-k002"></a>K002 | 利用資格 | 参照（[IA-020137](../IA-020137/ia_definition.md)） | 0..N |
| <a id="ia-020123-k003"></a>K003 | 共有環境での役割 | [IA-020125](../IA-020125/ia_definition.md) | 0..N |
| <a id="ia-020123-k004"></a>K004 | 利用者識別 | 識別子 | 1 |

表示名やメールが同じでも同一人物とみなさない。
招待の相手・受諾した本人・外部の本人確認先との対応・ログインを分ける。
利用資格はこの本人を指す[本人確認](../IA-020138/ia_definition.md)から求める。
本人・管理担当・管理者がそれぞれ許された情報だけを確認する。

利用チャネル：共有画面・共有MCP（本人の利用）、管理操作の受付は[未決](../../../02_UX/Definitions/UC-000051/uc_definition.md#未確認事項と戻り条件)

関連する体験：[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md)、[UC-000053](../../../02_UX/Definitions/UC-000053/uc_definition.md)、[UC-000054](../../../02_UX/Definitions/UC-000054/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000052](../../Analysis/UC-000052/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
