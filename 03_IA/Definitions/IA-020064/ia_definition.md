# IA-020064：会議で挙がった検討候補

[台帳](../../01_Information_Architecture.md#ia-020064) › [業務・実行情報モデル › 会議と論点](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020064-k001"></a>K001 | 候補の根拠 | [IA-020065](../IA-020065/ia_definition.md) | 1 |
| <a id="ia-020064-k002"></a>K002 | 振り分け | [IA-020066](../IA-020066/ia_definition.md) | 1 |
| <a id="ia-020064-k003"></a>K003 | 会議記録 | 参照（[IA-020059](../IA-020059/ia_definition.md)） | 1 |
| <a id="ia-020064-k004"></a>K004 | 会議内の候補識別 | 識別子 | 1 |
| <a id="ia-020064-k005"></a>K005 | 提案者 | テキスト | 1 |

会議内で候補を区別し、発言と文脈から所管の人の判断までを結ぶ。
人が採用するまでは決定にも作業にもならない。
整理する側が提示し、人が採否と反映先を選択する。

利用チャネル：限定なし（会議記録の操作とは別）

関連する体験：[UC-000034](../../../02_UX/Definitions/UC-000034/uc_definition.md)、[UC-000035](../../../02_UX/Definitions/UC-000035/uc_definition.md)、[UC-000036](../../../02_UX/Definitions/UC-000036/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UX-000111](../../Analysis/UX-000111/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
