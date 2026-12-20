# REL-020029：撤回した選択の反映を確かめる

[台帳](../../01_Information_Architecture.md#rel-020029) › [実行の記録と、情報を利用する人の選択](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000120/K005](../../../02_UX/Definitions/UX-000120/ux_definition.md#k005)：[UC-000066](../../Analysis/UC-000066/ia_analysis.md#情報設計への反映) ／ [UX-000121/K002](../../../02_UX/Definitions/UX-000121/ux_definition.md#k002)：[UC-000064](../../Analysis/UC-000064/ia_analysis.md#情報設計への反映)

- 利用者：情報の利用を選ぶ本人
- 起点：[IA-020020 本人の同意](../IA-020020/ia_definition.md)/K002・K006
- 併せて知りたい情報：[IA-020021 同意を求める条件](../IA-020021/ia_definition.md)/K002・K006、[IA-020022 意思表示](../IA-020022/ia_definition.md)、[IA-020025 操作の許可](../IA-020025/ia_definition.md)
- 関連付けがないと：利用先を一つずつ探して確認する。
- 期待する改善：まだ対応が必要な相手が分かる。
- 関連付けの条件：目的・相手・対象別に意思表示の時点と実際の利用を比べる。反映待ちでも撤回した利用は止める。
- 状態による違い：撤回後は反映待ちでも対象の利用を止める。[LIF-020002/K003](../LIF-020002/lif_definition.md#lif-020002-k003)
- 制約：反映を待って利用を続けない。
- 反例・確認方法：二つの利用先の一方だけが反映済みなら、もう一方の未反映と未確認を区別し選択に戻れる。
- 俯瞰図：[MAP-000003](../MAP-000003/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
