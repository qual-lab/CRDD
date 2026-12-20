# IA-020135：初期設定の確認

[台帳](../../01_Information_Architecture.md#ia-020135) › [業務・実行情報モデル › 利用者・権限管理](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020135-k001"></a>K001 | 初期設定の状態 | [LIF-020016/K001](../LIF-020016/lif_definition.md#lif-020016-k001) | 1 |
| <a id="ia-020135-k002"></a>K002 | 確認の根拠 | テキスト | 0..N |
| <a id="ia-020135-k003"></a>K003 | 既存の管理者 | 参照（[IA-020123](../IA-020123/ia_definition.md)） | 0..N |
| <a id="ia-020135-k004"></a>K004 | 運用者の判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..1 |
| <a id="ia-020135-k005"></a>K005 | 初期設定で行った操作 | 参照（[IA-020094](../IA-020094/ia_definition.md)） | 0..1 |

包含元：[IA-020134 共有環境の管理状態](../IA-020134/ia_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000051](../../Analysis/UC-000051/ia_analysis.md#情報設計への反映)、[UX-000116](../../Analysis/UX-000116/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
