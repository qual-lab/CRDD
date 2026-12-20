# IA-020020：本人の同意

[台帳](../../01_Information_Architecture.md#ia-020020) › [業務・実行情報モデル › 同意・許可・情報の受け渡し](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020020-k001"></a>K001 | 説明した条件 | [IA-020021](../IA-020021/ia_definition.md) | 1 |
| <a id="ia-020020-k002"></a>K002 | 本人の意思 | [IA-020022](../IA-020022/ia_definition.md) | 0..N |
| <a id="ia-020020-k003"></a>K003 | 本人 | テキスト | 1 |
| <a id="ia-020020-k004"></a>K004 | 対象情報 | テキスト | 1 |
| <a id="ia-020020-k005"></a>K005 | 利用目的 | テキスト | 1 |
| <a id="ia-020020-k006"></a>K006 | 同意の状態 | [LIF-020002/K001](../LIF-020002/lif_definition.md#lif-020002-k001) | 1 |

本人・対象情報・利用目的の組で同意を区別する。
同意は他の目的への利用や外部送信の許可を兼ねない。
拒否・撤回後の利用停止と反映状況の関係は[同意と選択の反映](../LIF-020002/lif_definition.md)で区別する。
本人が選び、扱う側が適用範囲を確認する。

関連する体験：[UC-000064](../../../02_UX/Definitions/UC-000064/uc_definition.md)、[UC-000067](../../../02_UX/Definitions/UC-000067/uc_definition.md)、[UC-000066](../../../02_UX/Definitions/UC-000066/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000064](../../Analysis/UC-000064/ia_analysis.md#情報設計への反映)、[UC-000066](../../Analysis/UC-000066/ia_analysis.md#情報設計への反映)、[UX-000120](../../Analysis/UX-000120/ia_analysis.md#情報設計への反映)、[UX-000121](../../Analysis/UX-000121/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
