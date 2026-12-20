# REL-020019：切断前の依頼に戻って受付を調べる

[台帳](../../01_Information_Architecture.md#rel-020019) › [委任・共有・中断後の再開](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000115/K008](../../../02_UX/Definitions/UX-000115/ux_definition.md#k008)：[UC-000049](../../Analysis/UC-000049/ia_analysis.md#情報設計への反映)、[UC-000050](../../Analysis/UC-000050/ia_analysis.md#情報設計への反映) ／ [UX-000114/K005](../../../02_UX/Definitions/UX-000114/ux_definition.md#k005)：[UC-000044](../../Analysis/UC-000044/ia_analysis.md#情報設計への反映)、[UC-000046](../../Analysis/UC-000046/ia_analysis.md#情報設計への反映)

- 利用者：再接続した本人
- 起点：[IA-020080 作業の依頼（Request）](../IA-020080/ia_definition.md)/K002・K003・K005
- 併せて知りたい情報：[IA-020083 依頼の受付](../IA-020083/ia_definition.md)/K003・K004、[IA-020081 依頼の照会](../IA-020081/ia_definition.md)、[IA-020130 本人ごとの利用範囲](../IA-020130/ia_definition.md)
- 関連付けがないと：受付番号を別の場所で探し直す。
- 期待する改善：切断前の会話を起点に仕事を続けられる。
- 関連付けの条件：照会時の本人と権限を確かめ、受付番号がなくても同じ依頼の手掛かりだけで照合する。
- 状態による違い：受付不明の間は再送より照会を優先。[LIF-020010/K001](../LIF-020010/lif_definition.md#lif-020010-k001)
- 制約：受付の特定前に依頼し直さない。
- 反例・確認方法：同文の依頼が二件あれば候補を推測で確定せず、元の依頼へ戻って受付を確かめられる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
