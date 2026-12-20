# REL-020007：宿題の遅れでどの節目が動くか見積もる

[台帳](../../01_Information_Architecture.md#rel-020007) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)：[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映) ／ [UX-000109/K002](../../../02_UX/Definitions/UX-000109/ux_definition.md#k002)：[UC-000032](../../Analysis/UC-000032/ia_analysis.md#情報設計への反映)

- 利用者：日程を調整する人
- 起点：[IA-020070 宿題](../IA-020070/ia_definition.md)/K001・K008
- 併せて知りたい情報：[IA-020071 宿題の約束](../IA-020071/ia_definition.md)/K004、[IA-020041 期限](../IA-020041/ia_definition.md)、[IA-020084 作業（Task）](../IA-020084/ia_definition.md)、[IA-020077 節目](../IA-020077/ia_definition.md)、[IA-000116 計画の構成](../IA-000116/ia_definition.md)
- 関連付けがないと：計画表から依存先を手で洗い出す。
- 期待する改善：日程を相談すべき節目に絞れる。
- 関連付けの条件：約束の期限と作業の期限を分け、作業を確認対象にした節目を逆引きし計画に戻る。
- 状態による違い：設定は[LIF-020005/K001](../LIF-020005/lif_definition.md#lif-020005-k001)。未確認なら設定を調べ、期限未決なら期日を相談し、期限なしなら遅れの評価から外す。実績は[LIF-020005/K002](../LIF-020005/lif_definition.md#lif-020005-k002)
- 制約：関連作業を特定できないときは日程への影響を断定しない。
- 反例・確認方法：一つの宿題が二つの節目に関わるとき、日程を相談すべき相手と範囲を説明できる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
