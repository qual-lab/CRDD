# REL-000008：変更後も使える検証根拠を選ぶ

[台帳](../../01_Information_Architecture.md#rel-000008) › [製品の方針と設計の引き継ぎ](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000105/K006](../../../02_UX/Definitions/UX-000105/ux_definition.md#k006)：[UC-000022](../../Analysis/UC-000022/ia_analysis.md#情報設計への反映) ／ [UX-000106/K003](../../../02_UX/Definitions/UX-000106/ux_definition.md#k003)：[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)、[UC-000025](../../Analysis/UC-000025/ia_analysis.md#情報設計への反映)

- 利用者：品質評価者
- 起点：[IA-000131 変更](../IA-000131/ia_definition.md)/K011・K014・K019
- 併せて知りたい情報：[IA-000135 影響分析](../IA-000135/ia_definition.md)/K001・K002、[IA-000102 検証結果](../IA-000102/ia_definition.md)、[IA-000109 根拠の有効性](../IA-000109/ia_definition.md)、[IA-000108 品質の評価](../IA-000108/ia_definition.md)
- 関連付けがないと：試験記録を一件ずつ開き直す。
- 期待する改善：再検証が必要な条件に時間を使える。
- 関連付けの条件：変更先の版、義務の出所、検証対象版をそろえる。適用範囲外の結果は当時の証拠として残す。
- 状態による違い：版の変更後は使えない証拠を分ける。[LIF-000004/K003](../LIF-000004/lif_definition.md#lif-000004-k003)
- 制約：対象範囲を超えて結果を使わない。
- 反例・確認方法：同じ試験名で対象版を変え、変更箇所に戻ると再確認が必要な範囲だけが分かる。
- 俯瞰図：[MAP-000002](../MAP-000002/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
