# IA-020047：リポジトリ

[台帳](../../01_Information_Architecture.md#ia-020047) › [業務・実行情報モデル › リポジトリと変更の共有](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020047-k001"></a>K001 | 所属案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 0..N |
| <a id="ia-020047-k002"></a>K002 | 履歴の比較 | [IA-020048](../IA-020048/ia_definition.md) | 0..N |
| <a id="ia-020047-k003"></a>K003 | リポジトリ識別 | 識別子 | 1 |
| <a id="ia-020047-k004"></a>K004 | 管理元 | テキスト | 1 |
| <a id="ia-020047-k005"></a>K005 | 管理者 | テキスト | 1 |
| <a id="ia-020047-k006"></a>K006 | 利用範囲 | テキスト | 0..N |
| <a id="ia-020047-k007"></a>K007 | 設定した共有先 | テキスト | 0..N |

同名でも管理元と履歴の異なるリポジトリは区別する。
作業場所は[作業領域](../IA-020049/ia_definition.md)で扱う。
管理者が関連を定め、本人は許された対象のみ確認する。

利用チャネル：手元の標準ツール、許可した対象の読み書きはチャットAI、共有利用は共有画面・共有MCP

関連する体験：[UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md)、[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000026](../../Analysis/UC-000026/ia_analysis.md#情報設計への反映)、[UC-000031](../../Analysis/UC-000031/ia_analysis.md#情報設計への反映)、[UX-000107](../../Analysis/UX-000107/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
