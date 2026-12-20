# IA-000127：完了報告

[台帳](../../01_Information_Architecture.md#ia-000127) › [成果物モデル › 計画・手順・報告](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000127-k001"></a>K001 | 依頼した範囲と結果の照合 | [IA-000128](../IA-000128/ia_definition.md) | 1 |
| <a id="ia-000127-k002"></a>K002 | 完了時に残った課題 | [IA-000129](../IA-000129/ia_definition.md) | 0..N |
| <a id="ia-000127-k003"></a>K003 | 報告を受けた人の判断 | 参照（[IA-020008](../IA-020008/ia_definition.md)） | 0..N |

取りまとめ役が報告し、依頼者が完了を判断する。
AIからの依頼では依頼元のAIへ、チャットAIからの依頼では元の会話へ結果を返す。
ほかの報告手段は限定しない。

関連する体験：[UC-000047](../../../02_UX/Definitions/UC-000047/uc_definition.md)、[UC-000045](../../../02_UX/Definitions/UC-000045/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)

<details>
<summary>直接参照した分析（4件）</summary>

[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000047](../../Analysis/UC-000047/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
