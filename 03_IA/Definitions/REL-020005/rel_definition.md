# REL-020005：会議当時の約束と今の宿題を照合する

[台帳](../../01_Information_Architecture.md#rel-020005) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007)：[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映) ／ [UX-000111/K008](../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)：[UC-000037](../../Analysis/UC-000037/ia_analysis.md#情報設計への反映)

- 利用者：引き継ぐ人
- 起点：[IA-020059 会議記録](../IA-020059/ia_definition.md)/K002・K005・K007
- 併せて知りたい情報：[IA-020061 会議の終了確認](../IA-020061/ia_definition.md)/K005、[IA-020070 宿題](../IA-020070/ia_definition.md)、[IA-020071 宿題の約束](../IA-020071/ia_definition.md)、[IA-020072 宿題の進捗](../IA-020072/ia_definition.md)、[IA-020073 進捗報告に対する依頼者の確認](../IA-020073/ia_definition.md)
- 関連付けがないと：過去の議事録と最新の報告を手で照らす。
- 期待する改善：前回の約束から、次に確認すべき宿題が分かる。
- 関連付けの条件：会議の終了記録から宿題を絞り、管理元・宿題の識別子・報告番号で確認を結ぶ。
- 状態による違い：報告前と報告後の確認待ちを分ける。[LIF-020009/K005](../LIF-020009/lif_definition.md#lif-020009-k005)
- 制約：報告の閲覧だけで確認済みにしない。
- 反例・確認方法：同時刻の二件のうち報告Aだけを確認し、Bは未確認のまま元の会議へ戻れる。履歴が読めなければ照合不能とする。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

利用経路別の根拠：[CH-000004](../../Analysis/CH-000004/ia_analysis.md)


---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
