# IA-000129：完了時に残った課題

[台帳](../../01_Information_Architecture.md#ia-000129) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000129-k001"></a>K001 | 続行を妨げる残件 | 参照（[IA-020044](../IA-020044/ia_definition.md)） | 0..1 |
| <a id="ia-000129-k002"></a>K002 | 残る影響 | テキスト | 1 |
| <a id="ia-000129-k003"></a>K003 | 次の行動 | テキスト | 1 |
| <a id="ia-000129-k004"></a>K004 | 本人の判断が必要な点 | 参照（[IA-020004](../IA-020004/ia_definition.md)） | 0..N |

包含元：[IA-000127 完了報告](../IA-000127/ia_definition.md)

<details>
<summary>直接参照した分析（3件）</summary>

[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000047](../../Analysis/UC-000047/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
