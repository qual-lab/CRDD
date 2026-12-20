# IA-020067：論点

[台帳](../../01_Information_Architecture.md#ia-020067) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020067-k001"></a>K001 | 検討の経緯 | [IA-020068](../IA-020068/ia_definition.md) | 1 |
| <a id="ia-020067-k002"></a>K002 | 現在の検討状況 | [IA-020069](../IA-020069/ia_definition.md) | 1 |
| <a id="ia-020067-k003"></a>K003 | 訂正と削除 | [IA-020062](../IA-020062/ia_definition.md) | 0..N |
| <a id="ia-020067-k004"></a>K004 | 論点の識別 | 識別子 | 1 |
| <a id="ia-020067-k005"></a>K005 | 管理元 | テキスト | 1 |

会議をまたぐ問いを題名だけで識別しない。
関係する会議は[会議の終了確認](../IA-020061/ia_definition.md)から逆にたどる。
単発の問いや作業を一律に論点にせず、決定・実施・検証を分ける。
論点の担当が更新し、関係者が許された範囲で参照する。

利用チャネル：画面・AI経由（MCP）・プログラム経由（HTTP API）で登録・編集・削除・一覧・取得

関連する体験：[UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md)、[UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md)、[UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)、[UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md)、[UC-000037](../../../02_UX/Definitions/UC-000037/uc_definition.md)、[UC-000038](../../../02_UX/Definitions/UC-000038/uc_definition.md)

<details>
<summary>直接参照した分析（9件）</summary>

[UC-000015](../../Analysis/UC-000015/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)、[UC-000038](../../Analysis/UC-000038/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
