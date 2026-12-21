# IA-000059：UC別IA分析

[台帳](../../01_Information_Architecture.md#ia-000059) › [成果物モデル › IA](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000059-k001"></a>K001 | 分析対象のUC-ID | UC-ID（参照：[IA-000047/K001](../IA-000047/ia_definition.md#ia-000047-k001)） | 1 |
| <a id="ia-000059-k015"></a>K015 | 残る問い | [IA-000046](../IA-000046/ia_definition.md) | 0..N |
| <a id="ia-000059-k016"></a>K016 | 必要な情報 | [IA-000060](../IA-000060/ia_definition.md) | 1..N |
| <a id="ia-000059-k017"></a>K017 | 情報設計への反映 | [IA-000061](../IA-000061/ia_definition.md) | 1..N |
| <a id="ia-000059-k018"></a>K018 | 照合したCH別IA分析 | 参照（[IA-000145](../IA-000145/ia_definition.md)） | 0..N |

経路によって識別・開示・引き継ぎが違うときは、対象操作や段階を示して比較元に戻れるようにする。

K016の各情報名からK017の情報型へ、反映行から元の情報名へ戻れる。同じ情報でも利用先や処置が違えば分ける。

正式入力は、K001で指定したUC定義のうち移行を承認した範囲に限る。
各段階での利用は[UX別IA分析](../IA-000063/ia_definition.md)からたどり、ここでは同じ情報を段階別に複製しない。

関連する体験：[UC-000008](../../../02_UX/Definitions/UC-000008/uc_definition.md)、[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UC-000008](../../Analysis/UC-000008/ia_analysis.md#情報設計への反映)、[UX-000102](../../Analysis/UX-000102/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
