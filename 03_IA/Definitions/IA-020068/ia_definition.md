# IA-020068：論点の経緯

[台帳](../../01_Information_Architecture.md#ia-020068) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020068-k001"></a>K001 | 問い | テキスト | 1 |
| <a id="ia-020068-k002"></a>K002 | 調査の根拠 | テキスト | 0..N |
| <a id="ia-020068-k003"></a>K003 | 過去の判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..N |
| <a id="ia-020068-k004"></a>K004 | 採用した変更ID | CHG-ID（参照：[IA-000131/K001](../IA-000131/ia_definition.md#ia-000131-k001)） | 0..N |
| <a id="ia-020068-k005"></a>K005 | 議論の対象にした要求・設計の箇所 | 参照（[IA-000007](../IA-000007/ia_definition.md)） | 0..N |

議論した時点の版・箇所と理由を指定する。変更を採る前から参照でき、採用した変更の反映先とは区別する。

包含元：[IA-020067 論点](../IA-020067/ia_definition.md)

<details>
<summary>直接参照した分析（7件）</summary>

[UC-000015](../../Analysis/UC-000015/ia_analysis.md#情報設計への反映)、[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映)、[UX-000104](../../Analysis/UX-000104/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
