# REL-020020：受け取った結果を今回の条件と照合する

[台帳](../../01_Information_Architecture.md#rel-020020) › [委任・共有・中断後の再開](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000114/K007](../../../02_UX/Definitions/UX-000114/ux_definition.md#k007)：[UC-000031](../../Analysis/UC-000031/ia_analysis.md#情報設計への反映)、[UC-000043](../../Analysis/UC-000043/ia_analysis.md#情報設計への反映)、[UC-000044](../../Analysis/UC-000044/ia_analysis.md#情報設計への反映)、[UC-000045](../../Analysis/UC-000045/ia_analysis.md#情報設計への反映)、[UC-000047](../../Analysis/UC-000047/ia_analysis.md#情報設計への反映) ／ [UX-000115/K009](../../../02_UX/Definitions/UX-000115/ux_definition.md#k009)：[UC-000048](../../Analysis/UC-000048/ia_analysis.md#情報設計への反映)、[UC-000049](../../Analysis/UC-000049/ia_analysis.md#情報設計への反映)

- 利用者：依頼者
- 起点：[IA-020097 依頼者側に届いた作業結果](../IA-020097/ia_definition.md)/K001・K006・K007
- 併せて知りたい情報：[IA-020094 操作ごとの実行状況と影響](../IA-020094/ia_definition.md)/K003・K013、[IA-020087 試行（Attempt）](../IA-020087/ia_definition.md)、[IA-020096 受け取る結果の照合条件](../IA-020096/ia_definition.md)、[IA-000130 完了条件ごとの達成状況](../IA-000130/ia_definition.md)
- 関連付けがないと：実行側に成果一式を送り直してもらう。
- 期待する改善：不足した分だけを依頼し直せる。
- 関連付けの条件：元の依頼・作業・試行を固定し、必要な範囲や版を実際に受け取ったものと比較する。
- 状態による違い：一部受領なら不足分を特定。[LIF-020010/K002](../LIF-020010/lif_definition.md#lif-020010-k002)
- 制約：別の試行の結果で不足分を補わない。
- 反例・確認方法：再試行後に前の版が届いても今回の受領に数えず、今回の依頼に未受領の範囲を残せる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
