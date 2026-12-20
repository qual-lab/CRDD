# REL-020003：同じ論点を扱った会議を振り返る

[台帳](../../01_Information_Architecture.md#rel-020003) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K004](../../../02_UX/Definitions/UX-000111/ux_definition.md#k004)：[UC-000034](../../Analysis/UC-000034/ia_analysis.md#情報設計への反映)、[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映) ／ [UX-000111/K007](../../../02_UX/Definitions/UX-000111/ux_definition.md#k007)：[UC-000036](../../Analysis/UC-000036/ia_analysis.md#情報設計への反映)

- 利用者：議論を引き継ぐ人
- 起点：[IA-020067 論点](../IA-020067/ia_definition.md)/K004・K005
- 併せて知りたい情報：[IA-020061 会議の終了確認](../IA-020061/ia_definition.md)/K004、[IA-020059 会議記録](../IA-020059/ia_definition.md)、[IA-020063 議題ごとの記録](../IA-020063/ia_definition.md)
- 関連付けがないと：同じ論点を最初から議論し直す。
- 期待する改善：合意済みの点を飛ばし未決の部分に集中できる。
- 関連付けの条件：論点の管理元と識別子で会議を絞る。[IA-020063 議題ごとの記録](../IA-020063/ia_definition.md)/K005 の決定が、その論点の[IA-020068 論点の経緯](../IA-020068/ia_definition.md)/K003 または[IA-020069 論点の検討状況](../IA-020069/ia_definition.md)/K004 と同じ判断を指す場合だけ、開催順に議題と結論を読む。一致しなければ対応を保留し、候補を決定とみなさない。
- 状態による違い：再開時は直前の結論と未決の理由を読む。[LIF-020009/K004](../LIF-020009/lif_definition.md#lif-020009-k004)
- 制約：別の論点の非公開の発言を引用しない。
- 反例・確認方法：同じ会議に同名の論点が二つあり、片方だけ結論が変わったとき、変更のあった議題と決定だけを挙げられる。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
