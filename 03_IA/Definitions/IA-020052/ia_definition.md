# IA-020052：差分

[台帳](../../01_Information_Architecture.md#ia-020052) › [業務・実行情報モデル › リポジトリと変更の共有](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020052-k001"></a>K001 | 変更内容 | [IA-020053](../IA-020053/ia_definition.md) | 1..N |
| <a id="ia-020052-k002"></a>K002 | 反映の経過 | [IA-020054](../IA-020054/ia_definition.md) | 1..N |
| <a id="ia-020052-k003"></a>K003 | 作業領域 | 参照（[IA-020049](../IA-020049/ia_definition.md)） | 1 |
| <a id="ia-020052-k004"></a>K004 | 比較元 | テキスト | 1 |
| <a id="ia-020052-k005"></a>K005 | 比較先 | テキスト | 1 |
| <a id="ia-020052-k006"></a>K006 | 対象範囲 | テキスト | 1 |
| <a id="ia-020052-k007"></a>K007 | 破棄の確認 | [IA-020055](../IA-020055/ia_definition.md) | 0..N |

作業領域と比較元・比較先・対象範囲で差分を識別する。
同じファイルでもステージ済み・未ステージ・追跡外・競合の部分を分ける。
変更部分ごとに初回の観測を必ず残し、取り込みと破棄の判断はその部分を対象とするK002とK007からたどる。
作業者が範囲を選び、許された確認者が比較する。

利用チャネル：手元の標準ツール・AIやAIのツール（MCP）・エディター・Gitツール・専用の操作画面（操作範囲は手段ごと）

関連する体験：[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000027](../../../02_UX/Definitions/UC-000027/uc_definition.md)、[UC-000029](../../../02_UX/Definitions/UC-000029/uc_definition.md)

<details>
<summary>直接参照した分析（5件）</summary>

[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)、[UX-000106](../../Analysis/UX-000106/ia_analysis.md#情報設計への反映)、[UX-000107](../../Analysis/UX-000107/ia_analysis.md#情報設計への反映)、[UX-000108](../../Analysis/UX-000108/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
