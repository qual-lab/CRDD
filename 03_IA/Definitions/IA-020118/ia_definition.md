# IA-020118：AIの構成

[台帳](../../01_Information_Architecture.md#ia-020118) › [業務・実行情報モデル › 実行環境とAI](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020118-k001"></a>K001 | 提供元 | テキスト | 1 |
| <a id="ia-020118-k002"></a>K002 | モデル | テキスト | 1 |
| <a id="ia-020118-k003"></a>K003 | 推論設定 | [IA-020119](../IA-020119/ia_definition.md) | 0..N |

同じモデル名でも提供元と推論設定の組で区別する。
設定名は一つの構成内で重ねない。

包含元：[IA-020088 試行の実施](../IA-020088/ia_definition.md)、[IA-020115 AIの候補](../IA-020115/ia_definition.md)、[IA-020116 AIの適用判断](../IA-020116/ia_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000057](../../Analysis/UC-000057/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
