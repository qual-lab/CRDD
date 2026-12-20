# IA-020120：障害の影響

[台帳](../../01_Information_Architecture.md#ia-020120) › [業務・実行情報モデル › 実行環境とAI](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020120-k001"></a>K001 | 障害の発生点 | [IA-020121](../IA-020121/ia_definition.md) | 1 |
| <a id="ia-020120-k002"></a>K002 | 仕事別の影響 | [IA-020122](../IA-020122/ia_definition.md) | 0..N |
| <a id="ia-020120-k003"></a>K003 | 診断担当 | テキスト | 1 |

環境・機能・障害の範囲で識別する。
認証・起動・取消・結果取得・回復のどこまで進んだかを示し、影響あり・なし・不明を仕事ごとに分ける。
不明な仕事を続行可能に含めない。
運用者が診断し、利用者には自分の仕事への影響を提示する。

利用チャネル：実行環境の管理・診断手段、利用者は元の依頼の確認手段

関連する体験：[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000057](../../../02_UX/Definitions/UC-000057/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映)、[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)、[UX-000117](../../Analysis/UX-000117/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
