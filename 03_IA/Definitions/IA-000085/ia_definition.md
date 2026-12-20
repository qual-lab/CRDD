# IA-000085：振る舞いの定義

[台帳](../../01_Information_Architecture.md#ia-000085) › [成果物モデル › 操作・振る舞い・基本設計](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000085-k001"></a>K001 | 仕様ID | SPEC-ID | 1 |
| <a id="ia-000085-k002"></a>K002 | 定義名 | テキスト | 1 |
| <a id="ia-000085-k003"></a>K003 | 定義の状態 | [LIF-000001/K002](../LIF-000001/lif_definition.md#lif-000001-k002) | 1 |
| <a id="ia-000085-k004"></a>K004 | 対象のUC-ID | UC-ID（参照：[IA-000047/K001](../IA-000047/ia_definition.md#ia-000047-k001)） | 1..N |
| <a id="ia-000085-k005"></a>K005 | 対象のIA-ID | IA-ID（参照：[IA-000068/K001](../IA-000068/ia_definition.md#ia-000068-k001)） | 1..N |
| <a id="ia-000085-k020"></a>K020 | 振る舞い | [IA-000086](../IA-000086/ia_definition.md) | 1..N |
| <a id="ia-000085-k021"></a>K021 | 他工程への引き渡し条件 | [IA-000015](../IA-000015/ia_definition.md) | 0..N |
| <a id="ia-000085-k022"></a>K022 | 根拠となる利用段階 | 参照（[IA-000054](../IA-000054/ia_definition.md)） | 0..N |
| <a id="ia-000085-k023"></a>K023 | 成立を確認する関連性 | 参照（[IA-000073](../IA-000073/ia_definition.md)） | 0..N |

関連性ごとに対象のUX-IDと段階を特定する。マップの線だけを仕様や合格根拠としない。

UIとの対応は[操作と振る舞いの対応](../IA-000084/ia_definition.md)から逆にたどる。
画面を介さない処置にUIを要求しない。

関連する体験：[UC-000009](../../../02_UX/Definitions/UC-000009/uc_definition.md)、[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
