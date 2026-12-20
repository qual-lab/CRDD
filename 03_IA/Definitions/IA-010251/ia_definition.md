# IA-010251：標準化の判断

[台帳](../../01_Information_Architecture.md#ia-010251) › [規則モデル › 標準の保守](../../02_Information_Model.md#規則モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-010251-k001"></a>K001 | 利用先で起きた事実と原因仮説の識別基準 | テキスト | 1..N |
| <a id="ia-010251-k002"></a>K002 | 個別対応と標準化の区別 | [IA-010252](../IA-010252/ia_definition.md) | 1 |
| <a id="ia-010251-k003"></a>K003 | 候補の取扱い | [IA-010253](../IA-010253/ia_definition.md) | 1 |
| <a id="ia-010251-k004"></a>K004 | 外部からの報告・提案の受付と返答 | [IA-010254](../IA-010254/ia_definition.md) | 1..N |

適用場面：個別の是正から他の利用先にも共通する問題が見つかったとき

関連する体験：[UC-000019](../../../02_UX/Definitions/UC-000019/uc_definition.md)、[UC-000073](../../../02_UX/Definitions/UC-000073/uc_definition.md)、[UC-000011](../../../02_UX/Definitions/UC-000011/uc_definition.md)、[UC-000068](../../../02_UX/Definitions/UC-000068/uc_definition.md)、[UC-000072](../../../02_UX/Definitions/UC-000072/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
