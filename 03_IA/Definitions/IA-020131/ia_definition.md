# IA-020131：招待

[台帳](../../01_Information_Architecture.md#ia-020131) › [業務・実行情報モデル › 利用者・権限管理](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020131-k001"></a>K001 | 招待の宛先 | [IA-020132](../IA-020132/ia_definition.md) | 1 |
| <a id="ia-020131-k002"></a>K002 | 招待の効力 | [IA-020133](../IA-020133/ia_definition.md) | 1 |
| <a id="ia-020131-k003"></a>K003 | 招待の識別 | 識別子 | 1 |
| <a id="ia-020131-k004"></a>K004 | 招待者 | テキスト | 1 |
| <a id="ia-020131-k005"></a>K005 | 招待時点 | 日時 | 1 |
| <a id="ia-020131-k006"></a>K006 | 再発行元 | 参照（[IA-020131](ia_definition.md)） | 0..1 |

共有先と一回の招待で識別する。
招待先と受諾した本人を照合し、招待だけで利用資格を与えない。
期限切れ・別人・権限不足・確認不能の場合は招待を本人の登録に結び付けない。
再発行できるのは、同じ共有先への招待で、まだ本人の登録に結び付いていないものに限る。
管理担当・管理者が[管理権限](../IA-020123/ia_definition.md)に応じて招待し、招待された本人は自分に必要な範囲を確認する。

利用チャネル：[未決](../../../02_UX/Definitions/UC-000051/uc_definition.md#未確認事項と戻り条件)（管理操作の受付・初回設定・回復の方法）

関連する体験：[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)、[UC-000051](../../../02_UX/Definitions/UC-000051/uc_definition.md)、[UC-000052](../../../02_UX/Definitions/UC-000052/uc_definition.md)、[UC-000054](../../../02_UX/Definitions/UC-000054/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000054](../../Analysis/UC-000054/ia_analysis.md#情報設計への反映)、[UX-000116](../../Analysis/UX-000116/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
