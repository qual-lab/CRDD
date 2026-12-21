# IA-010021：成果物の構成と記述

[台帳](../../01_Information_Architecture.md#ia-010021) › [規則モデル › コンテキスト管理](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010021-k001"></a>K001 | 用語と出所 | [IA-010022](../IA-010022/ia_definition.md) | 1 |
| <a id="ia-010021-k002"></a>K002 | 判断を置く場所 | [IA-010023](../IA-010023/ia_definition.md) | 1 |
| <a id="ia-010021-k003"></a>K003 | ファイルと章の構成 | [IA-010024](../IA-010024/ia_definition.md) | 1..N |
| <a id="ia-010021-k004"></a>K004 | 記載事項と読みやすさ | [IA-010025](../IA-010025/ia_definition.md) | 1 |
| <a id="ia-010021-k005"></a>K005 | ひな型との整合 | [IA-010026](../IA-010026/ia_definition.md) | 1 |

適用場面：[成果物](../IA-000001/ia_definition.md)を新設・更新するとき、利用側にも同じ内容を書こうとするとき

設計の根拠となる体験：[UC-000008](../../../02_UX/Definitions/UC-000008/uc_definition.md)、[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000002](../../../02_UX/Definitions/UC-000002/uc_definition.md)、[UC-000003](../../../02_UX/Definitions/UC-000003/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

## 利用範囲

| CH-ID | UC-ID | 組 | UX-ID・段階 | 操作主体 | 方式 | 対象操作 | 項目 | 用途 | 操作種別 | 利用条件 |
|---|---|---|---|---|---|---|---|---|---|---|
| CH-000002 | UC-000003 | A | UX-000101/K002 | 人・AI | 指定なし | 見出しと具体例を読む | 型 | 直接利用 | 参照 | 文書内の見出しと原文の位置を保ち、要約から構造の根拠を復元できるようにする。 |

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
