# IA-020111：実行環境

[台帳](../../01_Information_Architecture.md#ia-020111) › [業務・実行情報モデル › 実行環境とAI](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020111-k001"></a>K001 | 構成 | [IA-020112](../IA-020112/ia_definition.md) | 1 |
| <a id="ia-020111-k002"></a>K002 | 機能ごとの利用可否 | [IA-020113](../IA-020113/ia_definition.md) | 0..N |
| <a id="ia-020111-k003"></a>K003 | 環境の識別 | 識別子 | 1 |
| <a id="ia-020111-k004"></a>K004 | 構成の版 | 識別子 | 1 |
| <a id="ia-020111-k005"></a>K005 | 運用者 | テキスト | 1 |

同じ環境でも構成の版を区別する。
対応する標準の版は適合の対象であり、現在の適用版とは区別する。
公式用・開発用と対応する標準の版を照合し、改変・欠落・版違い・不明の場合に別版で代えない。
運用者が管理し、利用者に可否と影響を提示する。

利用チャネル：取り込んだ版の標準ツール・実行環境の管理や診断の手段

関連する体験：[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000055](../../../02_UX/Definitions/UC-000055/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000055](../../Analysis/UC-000055/ia_analysis.md#情報設計への反映)、[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)、[UX-000101](../../Analysis/UX-000101/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
