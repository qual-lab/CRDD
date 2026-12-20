# REL-020001：前回から残る宿題を議題に戻す

[台帳](../../01_Information_Architecture.md#rel-020001) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K001](../../../02_UX/Definitions/UX-000111/ux_definition.md#k001)：[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映) ／ [UX-000111/K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007)：[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)

- 利用者：次の会議を準備する人
- 起点：[IA-020059 会議記録](../IA-020059/ia_definition.md)/K008
- 併せて知りたい情報：[IA-020061 会議の終了確認](../IA-020061/ia_definition.md)/K005、[IA-020070 宿題](../IA-020070/ia_definition.md)、[IA-020072 宿題の進捗](../IA-020072/ia_definition.md)
- 関連付けがないと：前回の担当者全員に状況を聞き直す。
- 期待する改善：持ち越した議題から会議を始められる。
- 関連付けの条件：会議が引き継ぐ前回の記録を指定し、締め時点の宿題と現在の進捗を読む。同じ案件で直近というだけでは結ばない。
- 状態による違い：完了した宿題は残りに含めず履歴で読む。[LIF-020009/K003](../LIF-020009/lif_definition.md#lif-020009-k003)
- 制約：明示した引き継ぎ元がなければ直近の会議で補わない。
- 反例・確認方法：途中に別の分科会を挟み、前回から残る一件を担当者に聞かずに挙げられる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
