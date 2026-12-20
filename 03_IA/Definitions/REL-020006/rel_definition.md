# REL-020006：宿題を進めている作業の状況を知る

[台帳](../../01_Information_Architecture.md#rel-020006) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)：[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)

- 利用者：宿題の依頼者
- 起点：[IA-020070 宿題](../IA-020070/ia_definition.md)/K008
- 併せて知りたい情報：[IA-020084 作業（Task）](../IA-020084/ia_definition.md)/K002・K003、[IA-020086 作業の進行](../IA-020086/ia_definition.md)、[IA-020072 宿題の進捗](../IA-020072/ia_definition.md)
- 関連付けがないと：担当者に何度も進捗を聞く。
- 期待する改善：作業が止まった理由に応じて支援できる。
- 関連付けの条件：宿題に結んだ作業ごとに現在の担当と停止理由を読む。作業の終了で宿題の報告や受入を代替しない。
- 状態による違い：停止中なら担当と停止理由を先に知る。[LIF-020011/K001](../LIF-020011/lif_definition.md#lif-020011-k001)
- 制約：担当者の一致だけで作業を推定しない。
- 反例・確認方法：二作業の一方が停止したとき、担当に聞かずどこで支援が要るか選べる。
- 俯瞰図：[MAP-000001](../MAP-000001/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
