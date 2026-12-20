# IA-010192：作業手順の管理

[台帳](../../01_Information_Architecture.md#ia-010192) › [規則モデル › プロジェクト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010192-k001"></a>K001 | 手順の適用範囲と開始条件 | [IA-010193](../IA-010193/ia_definition.md) | 1 |
| <a id="ia-010192-k002"></a>K002 | 実施順序と役割分担 | [IA-010194](../IA-010194/ia_definition.md) | 1 |
| <a id="ia-010192-k003"></a>K003 | 結果の確認と引き渡し | [IA-010195](../IA-010195/ia_definition.md) | 1..N |
| <a id="ia-010192-k004"></a>K004 | 停止と復旧 | [IA-010196](../IA-010196/ia_definition.md) | 1..N |
| <a id="ia-010192-k005"></a>K005 | 手順の更新と廃止 | [IA-010197](../IA-010197/ia_definition.md) | 1 |
| <a id="ia-010192-k006"></a>K006 | 現行の手順と適用履歴 | [IA-010198](../IA-010198/ia_definition.md) | 1 |

適用場面：繰り返す仕事を手順化するとき、進め方が変わり手順を更新・廃止するとき

関連するライフサイクル：[LIF-000010：手順の版](../LIF-000010/lif_definition.md)

関連する体験：[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000024](../../../02_UX/Definitions/UC-000024/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
