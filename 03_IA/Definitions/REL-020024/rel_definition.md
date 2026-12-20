# REL-020024：環境の不調時に使える代替手段を探す

[台帳](../../01_Information_Architecture.md#rel-020024) › [委任・共有・中断後の再開](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000117/K006](../../../02_UX/Definitions/UX-000117/ux_definition.md#k006)：[UC-000058](../../Analysis/UC-000058/ia_analysis.md#情報設計への反映) ／ [UX-000117/K008](../../../02_UX/Definitions/UX-000117/ux_definition.md#k008)：[UC-000059](../../Analysis/UC-000059/ia_analysis.md#情報設計への反映)

- 利用者：実行を続けたい担当者
- 起点：[IA-020120 障害の影響](../IA-020120/ia_definition.md)/K001・K002
- 併せて知りたい情報：[IA-020122 仕事別の障害影響](../IA-020122/ia_definition.md)/K003・K005・K007、[IA-020084 作業（Task）](../IA-020084/ia_definition.md)、[IA-020087 試行（Attempt）](../IA-020087/ia_definition.md)、[IA-020114 AIの選定](../IA-020114/ia_definition.md)、[IA-020111 実行環境](../IA-020111/ia_definition.md)、[IA-020113 機能の確認](../IA-020113/ia_definition.md)
- 関連付けがないと：手当たり次第に環境を切り替える。
- 期待する改善：同じ仕事を続けられる代替を選べる。
- 関連付けの条件：影響を受ける作業の試行で使った環境と機能を確かめ、同じ目的で利用できる代替を読む。
- 状態による違い：復旧後も利用できない機能を分ける。[LIF-020015/K001](../LIF-020015/lif_definition.md#lif-020015-k001)
- 制約：代替環境での権限は別に確認する。
- 反例・確認方法：一機能だけ利用不可のとき、環境全体を入れ替えずに続けられる仕事を示せる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
