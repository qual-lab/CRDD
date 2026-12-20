# REL-020011：待ち時間に進められる仕事を探す

[台帳](../../01_Information_Architecture.md#rel-020011) › [判断と変更の背景](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000114/K003](../../../02_UX/Definitions/UX-000114/ux_definition.md#k003)：[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映) ／ [UX-000113/K002](../../../02_UX/Definitions/UX-000113/ux_definition.md#k002)：[UC-000042](../../Analysis/UC-000042/ia_analysis.md#情報設計への反映)

- 利用者：分担する担当者
- 起点：[IA-020084 作業（Task）](../IA-020084/ia_definition.md)/K001・K002
- 併せて知りたい情報：[IA-020086 作業の進行](../IA-020086/ia_definition.md)/K006・K007・K008・K012、[IA-020085 作業の目的と条件](../IA-020085/ia_definition.md)、[IA-020004 判断事項](../IA-020004/ia_definition.md)、[IA-020007 回答を待つ範囲](../IA-020007/ia_definition.md)
- 関連付けがないと：回答が届くまで分担全体が止まる。
- 期待する改善：待ち時間を他の仕事に使える。
- 関連付けの条件：先行作業と競合範囲をたどり、回答待ちによる停止範囲を除く。別作業の権限を借りない。
- 状態による違い：待機中と停止中で依存の解消を確かめる。[LIF-020011/K002](../LIF-020011/lif_definition.md#lif-020011-k002)
- 制約：独立した仕事でも委任と許可を要する。
- 反例・確認方法：回答待ちの間にも今回の委任内で独立して着手できる一件を選べる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
