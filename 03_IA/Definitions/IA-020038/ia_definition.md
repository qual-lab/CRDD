# IA-020038：共有分析

[台帳](../../01_Information_Architecture.md#ia-020038) › [業務・実行情報モデル › 案件と進行](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020038-k001"></a>K001 | 解釈の根拠 | [IA-020039](../IA-020039/ia_definition.md) | 1 |
| <a id="ia-020038-k002"></a>K002 | 訂正と引き継ぎ | [IA-020040](../IA-020040/ia_definition.md) | 1 |
| <a id="ia-020038-k003"></a>K003 | 案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-020038-k004"></a>K004 | 問い | テキスト | 1 |
| <a id="ia-020038-k005"></a>K005 | 対象範囲 | テキスト | 1 |
| <a id="ia-020038-k006"></a>K006 | 基準時点 | 日時 | 1 |

案件・問い・対象範囲・基準時点をそろえて解釈を比較する。
利用手段やAIが替わっても、一時的な推測で共有した解釈を置き換えない。
案件の担当が根拠を示し、関係者は許された範囲で照合・訂正する。

利用チャネル：記録の直接閲覧・AIへの質問・専用の操作画面

関連する体験：[UC-000030](../../../02_UX/Definitions/UC-000030/uc_definition.md)、[UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)、[UC-000039](../../Analysis/UC-000039/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)、[UX-000112](../../Analysis/UX-000112/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
