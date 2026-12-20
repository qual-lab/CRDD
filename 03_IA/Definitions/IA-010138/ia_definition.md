# IA-010138：振る舞い仕様（SPEC）

[台帳](../../01_Information_Architecture.md#ia-010138) › [規則モデル › 開発プロセス](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010138-k001"></a>K001 | 操作の受付条件 | [IA-010139](../IA-010139/ia_definition.md) | 1 |
| <a id="ia-010138-k002"></a>K002 | 状態変化と残る影響 | [IA-010140](../IA-010140/ia_definition.md) | 1 |
| <a id="ia-010138-k003"></a>K003 | 利用側で成功・失敗・結果不明を判別する条件 | テキスト | 1..N |
| <a id="ia-010138-k004"></a>K004 | 再試行と回復 | [IA-010141](../IA-010141/ia_definition.md) | 1 |
| <a id="ia-010138-k005"></a>K005 | 設定による振る舞い | [IA-010142](../IA-010142/ia_definition.md) | 1 |
| <a id="ia-010138-k006"></a>K006 | 受入条件 | [IA-010143](../IA-010143/ia_definition.md) | 1 |

適用場面：体験と情報の条件を、外部から確かめられる振る舞いにするとき

関連するライフサイクル：[LIF-020003：設定項目の指定と反映](../LIF-020003/lif_definition.md)、[LIF-020006：中断した処置の結果](../LIF-020006/lif_definition.md)

関連する体験：[UC-000009](../../../02_UX/Definitions/UC-000009/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000059](../../../02_UX/Definitions/UC-000059/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
