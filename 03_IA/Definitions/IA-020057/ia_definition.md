# IA-020057：送信する履歴

[台帳](../../01_Information_Architecture.md#ia-020057) › [業務・実行情報モデル › リポジトリと変更の共有](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020057-k001"></a>K001 | 作業領域 | 参照（[IA-020049](../IA-020049/ia_definition.md)） | 1 |
| <a id="ia-020057-k002"></a>K002 | 送り先 | テキスト | 1 |
| <a id="ia-020057-k003"></a>K003 | ブランチ | テキスト | 1 |
| <a id="ia-020057-k004"></a>K004 | 対象コミット | 識別子 | 1..N |
| <a id="ia-020057-k005"></a>K005 | 送信判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 1 |

包含元：[IA-020056 共有先への送信](../IA-020056/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000029](../../Analysis/UC-000029/ia_analysis.md#情報設計への反映)、[UX-000107](../../Analysis/UX-000107/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
