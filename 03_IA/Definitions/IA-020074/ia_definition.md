# IA-020074：目標（Objective）

[台帳](../../01_Information_Architecture.md#ia-020074) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020074-k001"></a>K001 | 目標の内容 | [IA-020075](../IA-020075/ia_definition.md) | 1 |
| <a id="ia-020074-k002"></a>K002 | 達成の確認 | [IA-020076](../IA-020076/ia_definition.md) | 0..N |
| <a id="ia-020074-k003"></a>K003 | 案件 | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-020074-k004"></a>K004 | 目標の識別 | 識別子 | 1 |
| <a id="ia-020074-k005"></a>K005 | 依頼者 | テキスト | 1 |
| <a id="ia-020074-k006"></a>K006 | 節目 | 参照（[IA-020077](../IA-020077/ia_definition.md)） | 0..N |

案件内で継続して追う目的を識別し、再計画後も元の目的と判断を戻す条件を保つ。
寄与する仕事は[作業](../IA-020084/ia_definition.md)から求め、全作業の終了を達成とみなさない。
依頼者が範囲を決め、担当と受入側が確認する。

関連する体験：[UC-000041](../../../02_UX/Definitions/UC-000041/uc_definition.md)、[UC-000043](../../../02_UX/Definitions/UC-000043/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000043](../../Analysis/UC-000043/ia_analysis.md#情報設計への反映)、[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
