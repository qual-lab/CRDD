# IA-020084：作業（Task）

[台帳](../../01_Information_Architecture.md#ia-020084) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020084-k001"></a>K001 | 作業範囲 | [IA-020085](../IA-020085/ia_definition.md) | 1 |
| <a id="ia-020084-k002"></a>K002 | 進行の確認 | [IA-020086](../IA-020086/ia_definition.md) | 1..N |
| <a id="ia-020084-k003"></a>K003 | 作業の識別 | 識別子 | 1 |
| <a id="ia-020084-k004"></a>K004 | 案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-020084-k005"></a>K005 | 寄与する目標 | 参照（[IA-020074](../IA-020074/ia_definition.md)） | 0..N |
| <a id="ia-020084-k006"></a>K006 | 対応する計画項目 | 参照（[IA-000118](../IA-000118/ia_definition.md)） | 0..N |
| <a id="ia-020084-k007"></a>K007 | 期限 | 参照（[IA-020041](../IA-020041/ia_definition.md)） | 0..1 |
| <a id="ia-020084-k008"></a>K008 | 残件 | 参照（[IA-020044](../IA-020044/ia_definition.md)） | 0..N |
| <a id="ia-020084-k009"></a>K009 | 作業手順 | 参照（[IA-000124](../IA-000124/ia_definition.md)） | 0..1 |
| <a id="ia-020084-k010"></a>K010 | 作業領域 | 参照（[IA-020049](../IA-020049/ia_definition.md)） | 0..N |

案件内では改名や再試行でも同じ作業を追う。
対応する依頼は[受付](../IA-020083/ia_definition.md)、実行した各回は[試行](../IA-020087/ia_definition.md)からたどる。
先行結果への依存と変更範囲の競合を分け、影響のない作業まで停止扱いにしない。
依頼者と担当が内容を共有し、許された人が進行を確認する。

利用チャネル：チャットAIでコーディング作業の開始・照会・取消、共有画面・共有MCPでは本人に許された操作のみ、ほかの委任は限定なし

関連する体験：[UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md)、[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)、[UC-000062](../../../02_UX/Definitions/UC-000062/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

<details>
<summary>直接参照した分析（12件）</summary>

[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)、[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)、[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000043](../../Analysis/UC-000043/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)、[UX-000109](../../Analysis/UX-000109/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)、[UX-000113](../../Analysis/UX-000113/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
