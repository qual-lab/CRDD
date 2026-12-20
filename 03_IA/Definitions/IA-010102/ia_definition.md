# IA-010102：工程共通の開始条件と成果の定義

[台帳](../../01_Information_Architecture.md#ia-010102) › [規則モデル › 開発プロセス](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010102-k001"></a>K001 | 開始に必要な入力 | [IA-010103](../IA-010103/ia_definition.md) | 1..N |
| <a id="ia-010102-k002"></a>K002 | 分析と選択の根拠 | [IA-010104](../IA-010104/ia_definition.md) | 1 |
| <a id="ia-010102-k003"></a>K003 | 成果物と書式 | [IA-010105](../IA-010105/ia_definition.md) | 1..N |
| <a id="ia-010102-k004"></a>K004 | レビューの対象と基準 | [IA-010106](../IA-010106/ia_definition.md) | 1..N |
| <a id="ia-010102-k005"></a>K005 | 成果の採否 | [IA-010107](../IA-010107/ia_definition.md) | 1 |

適用場面：工程を始めるとき、分析から定義を作るとき、成果の採否を判断するとき

関連するライフサイクル：[LIF-000001：探索記録と定義](../LIF-000001/lif_definition.md)

関連する体験：[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
