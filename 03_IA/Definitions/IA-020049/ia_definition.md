# IA-020049：作業領域

[台帳](../../01_Information_Architecture.md#ia-020049) › [業務・実行情報モデル › リポジトリと変更の共有](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020049-k001"></a>K001 | 作業の基点 | [IA-020050](../IA-020050/ia_definition.md) | 1 |
| <a id="ia-020049-k002"></a>K002 | 復帰時の確認 | [IA-020051](../IA-020051/ia_definition.md) | 0..N |
| <a id="ia-020049-k003"></a>K003 | リポジトリ | 参照（[IA-020047](../IA-020047/ia_definition.md)） | 1 |
| <a id="ia-020049-k004"></a>K004 | 作業者 | テキスト | 1 |
| <a id="ia-020049-k005"></a>K005 | 作業の文脈 | テキスト | 1 |

リポジトリ・検証した基点・作業の文脈で区別する。
処置前と結果を戻す時に同じ対象か確かめ、名前やブランチ名だけで同一としない。
コミットがなくても仕事を識別し、開始できる。
作業者が選び、許された担当が確認する。

利用チャネル：手元の標準ツール・AIやAIのツール（MCP）・エディター・Gitツール・専用の操作画面（操作範囲は手段ごと）

関連する体験：[UC-000061](../../../02_UX/Definitions/UC-000061/uc_definition.md)、[UC-000031](../../../02_UX/Definitions/UC-000031/uc_definition.md)、[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md)、[UC-000029](../../../02_UX/Definitions/UC-000029/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000026](../../Analysis/UC-000026/ia_analysis.md#情報設計への反映)、[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)、[UC-000031](../../Analysis/UC-000031/ia_analysis.md#情報設計への反映)、[UX-000107](../../Analysis/UX-000107/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
