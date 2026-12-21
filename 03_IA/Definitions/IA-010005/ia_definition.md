# IA-010005：行動原則

[台帳](../../01_Information_Architecture.md#ia-010005) › [規則モデル › 基本原則](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010005-k001"></a>K001 | 委任 | [IA-010006](../IA-010006/ia_definition.md) | 1..N |
| <a id="ia-010005-k002"></a>K002 | 再委任 | [IA-010007](../IA-010007/ia_definition.md) | 1 |
| <a id="ia-010005-k003"></a>K003 | 作業の遂行と停止 | [IA-010008](../IA-010008/ia_definition.md) | 1..N |
| <a id="ia-010005-k004"></a>K004 | 自己点検と報告 | [IA-010009](../IA-010009/ia_definition.md) | 1 |
| <a id="ia-010005-k005"></a>K005 | 中断後の確認 | [IA-010010](../IA-010010/ia_definition.md) | 1 |
| <a id="ia-010005-k006"></a>K006 | 引き継ぎ | [IA-010011](../IA-010011/ia_definition.md) | 1 |
| <a id="ia-010005-k007"></a>K007 | 提案前の調査 | [IA-010012](../IA-010012/ia_definition.md) | 1 |
| <a id="ia-010005-k008"></a>K008 | 代替案の比較と反証 | [IA-010013](../IA-010013/ia_definition.md) | 1 |
| <a id="ia-010005-k009"></a>K009 | 提案を見直す条件 | [IA-010014](../IA-010014/ia_definition.md) | 1 |
| <a id="ia-010005-k010"></a>K010 | 自律性の段階と変更 | [IA-010015](../IA-010015/ia_definition.md) | 1..N |

適用場面：[委任範囲](../IA-020001/ia_definition.md)の中で仕事を進めるとき、または新しい事実で前提が変わったとき

関連するライフサイクル：[LIF-020002：本人の同意と操作の許可](../LIF-020002/lif_definition.md)、[LIF-020006：中断した処置の結果](../LIF-020006/lif_definition.md)

設計の根拠となる体験：[UC-000040](../../../02_UX/Definitions/UC-000040/uc_definition.md)、[UC-000004](../../../02_UX/Definitions/UC-000004/uc_definition.md)、[UC-000042](../../../02_UX/Definitions/UC-000042/uc_definition.md)、[UC-000047](../../../02_UX/Definitions/UC-000047/uc_definition.md)、[UC-000011](../../../02_UX/Definitions/UC-000011/uc_definition.md)、[UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)

## 利用範囲

| CH-ID | UC-ID | 組 | UX-ID・段階 | 操作主体 | 方式 | 対象操作 | 項目 | 用途 | 操作種別 | 利用条件 |
|---|---|---|---|---|---|---|---|---|---|---|
| CH-000003 | UC-000040 | A | UX-000113/K001 | 人 | 指定なし | AIに直接依頼する | 型 | 適用 | 参照 | 行動原則を「AIに直接依頼する」の判断に用いる。適用条件を満たす場合に限る |

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
