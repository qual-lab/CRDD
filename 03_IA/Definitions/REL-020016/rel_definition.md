# REL-020016：節目で確認する作業を見分ける

[台帳](../../01_Information_Architecture.md#rel-020016) › [案件・日程と作業の見通し](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000114/K001](../../../02_UX/Definitions/UX-000114/ux_definition.md#k001)：[UC-000040](../../Analysis/UC-000040/ia_analysis.md#情報設計への反映)、[UC-000043](../../Analysis/UC-000043/ia_analysis.md#情報設計への反映) ／ [UX-000114/K006](../../../02_UX/Definitions/UX-000114/ux_definition.md#k006)：[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)

- 利用者：依頼者
- 起点：[IA-020077 節目](../IA-020077/ia_definition.md)/K006・K007
- 併せて知りたい情報：[IA-020074 目標（Objective）](../IA-020074/ia_definition.md)/K004・K006、[IA-020084 作業（Task）](../IA-020084/ia_definition.md)、[IA-020079 節目の受入](../IA-020079/ia_definition.md)
- 関連付けがないと：作業一覧から節目別に手で拾い出す。
- 期待する改善：次の節目に何が足りないか話せる。
- 関連付けの条件：目標だけでなく節目を指定し、その判定時に対象だった作業と実績を照合する。
- 状態による違い：受入後は判定当時の作業を使う。[LIF-020012/K001](../LIF-020012/lif_definition.md#lif-020012-k001)
- 制約：別の節目への貢献を重ねて数えない。
- 反例・確認方法：同じ目標に節目が二つあり、一方が未着手でも、対象作業と残る条件に戻れる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
