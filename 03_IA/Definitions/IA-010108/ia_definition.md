# IA-010108：工程共通の移行判断

[台帳](../../01_Information_Architecture.md#ia-010108) › [規則モデル › 開発プロセス](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010108-k001"></a>K001 | 引き継ぐ条件と問い | [IA-010109](../IA-010109/ia_definition.md) | 1..N |
| <a id="ia-010108-k002"></a>K002 | 通常の移行条件 | [IA-010110](../IA-010110/ia_definition.md) | 1 |
| <a id="ia-010108-k003"></a>K003 | 移行の判断と範囲 | [IA-010111](../IA-010111/ia_definition.md) | 1 |
| <a id="ia-010108-k004"></a>K004 | 一部の引き渡し | [IA-010112](../IA-010112/ia_definition.md) | 1 |
| <a id="ia-010108-k005"></a>K005 | 例外の区別 | [IA-010113](../IA-010113/ia_definition.md) | 1..N |
| <a id="ia-010108-k006"></a>K006 | 不足・矛盾を判断元に戻す基準 | テキスト | 1..N |

適用場面：成果の一部または全部を次工程の正式な入力にするとき、または不足を上流に戻すとき

関連するライフサイクル：[LIF-000002：次工程の正式入力](../LIF-000002/lif_definition.md)、[LIF-020001：判断の有効性と反映](../LIF-020001/lif_definition.md)

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)、[UC-000013](../../../02_UX/Definitions/UC-000013/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
