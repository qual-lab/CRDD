# REL-020008：誤登録を消す前に残す仕事を見分ける

[台帳](../../01_Information_Architecture.md#rel-020008) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K010](../../../02_UX/Definitions/UX-000111/ux_definition.md#k010)：[UC-000028](../../Analysis/UC-000028/ia_analysis.md#情報設計への反映)、[UC-000038](../../Analysis/UC-000038/ia_analysis.md#情報設計への反映)

- 利用者：記録の管理者
- 起点：[IA-020062 記録の訂正と削除](../IA-020062/ia_definition.md)/K002・K005・K007
- 併せて知りたい情報：[IA-020059 会議記録](../IA-020059/ia_definition.md)/K003・K005、[IA-020067 論点](../IA-020067/ia_definition.md)、[IA-020070 宿題](../IA-020070/ia_definition.md)、[IA-020025 操作の許可](../IA-020025/ia_definition.md)
- 関連付けがないと：関係者全員に参照の有無を問い合わせる。
- 期待する改善：影響する記録だけを先に相談できる。
- 関連付けの条件：削除する記録の版と参照元を照合し、別の所管の論点・宿題に削除の許可を広げない。
- 状態による違い：削除前は許可、削除後は変更範囲を見る。[LIF-020002/K002](../LIF-020002/lif_definition.md#lif-020002-k002) ／ [LIF-020006/K001](../LIF-020006/lif_definition.md#lif-020006-k001)
- 制約：会議の削除許可を共有する宿題へ広げない。入口を変えても削除の明示確認は当該対象・版に限る。応答断の後、同じ対象の変更結果を確認できない間は再削除しない。
- 反例・確認方法：二つの会議で同じ宿題を扱い、一方を訂正しても他方の約束を失わず影響確認に戻れる。
- 俯瞰図：[MAP-000003](../MAP-000003/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

利用経路別の根拠：[CH-000006](../../Analysis/CH-000006/ia_analysis.md)


---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
