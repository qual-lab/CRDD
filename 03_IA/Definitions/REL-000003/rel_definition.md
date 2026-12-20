# REL-000003：変更から実際に直した箇所を読む

[台帳](../../01_Information_Architecture.md#rel-000003) › [判断と変更の背景](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000106/K001](../../../02_UX/Definitions/UX-000106/ux_definition.md#k001)：[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映) ／ [UX-000108/K004](../../../02_UX/Definitions/UX-000108/ux_definition.md#k004)：[UC-000027](../../Analysis/UC-000027/ia_analysis.md#情報設計への反映)

- 利用者：引き継いだ開発者
- 起点：[IA-000131 変更](../IA-000131/ia_definition.md)/K010
- 併せて知りたい情報：[IA-000133 変更対象](../IA-000133/ia_definition.md)/K004・K005・K009、[IA-020052 差分](../IA-020052/ia_definition.md)、[IA-020053 変更部分](../IA-020053/ia_definition.md)、[IA-020054 変更部分の反映](../IA-020054/ia_definition.md)
- 関連付けがないと：全履歴から該当変更を探す。
- 期待する改善：意図と実際の変更を並べて説明できる。
- 関連付けの条件：変更対象の基準版と記録された差分の比較元・比較先を照合する。別の作業領域での変更は混ぜない。
- 状態による違い：反映前の差と反映後に残る差を分ける。[LIF-020014/K002](../LIF-020014/lif_definition.md#lif-020014-k002)
- 制約：比較元の違う差分を合算しない。
- 反例・確認方法：同じ箇所を二度変え、今回の変更分だけを説明できる。
- 俯瞰図：[MAP-000001](../MAP-000001/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
