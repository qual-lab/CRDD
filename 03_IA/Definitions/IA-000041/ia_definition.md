# IA-000041：UX分析

[台帳](../../01_Information_Architecture.md#ia-000041) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000041-k001"></a>K001 | 分析対象の要求ID | REQ-ID（参照：[IA-000028/K001](../IA-000028/ia_definition.md#ia-000028-k001)） | 1 |
| <a id="ia-000041-k003"></a>K003 | 場面ごとの分析 | [IA-000044](../IA-000044/ia_definition.md) | 1..N |
| <a id="ia-000041-k012"></a>K012 | 要求から受けた問いの扱い | [IA-000045](../IA-000045/ia_definition.md) | 0..N |
| <a id="ia-000041-k015"></a>K015 | 未解決事項 | [IA-000046](../IA-000046/ia_definition.md) | 0..N |
| <a id="ia-000041-k017"></a>K017 | 体験候補 | [IA-000042](../IA-000042/ia_definition.md) | 0..N |
| <a id="ia-000041-k018"></a>K018 | 要求条件と利用者が得る成果の対応 | [IA-000043](../IA-000043/ia_definition.md) | 1..N |

分析対象の要求IDごとに一つの分析を持つ。
分析対象の各条件キーを少なくとも一つの処置に結ぶ。
体験を選ぶ場合は候補を示す。
成果候補がなくても、運用者への影響・失敗時の体験・品質を検討したうえで非該当の理由を残す。

関連する体験：[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
