# REL-020002：会議から今の案件の状況を知る

[台帳](../../01_Information_Architecture.md#rel-020002) › [会議の準備と、合意した後の仕事](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000111/K005](../../../02_UX/Definitions/UX-000111/ux_definition.md#k005)：[UC-000035](../../Analysis/UC-000035/ia_analysis.md#情報設計への反映) ／ [UX-000108/K005](../../../02_UX/Definitions/UX-000108/ux_definition.md#k005)：[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)

- 利用者：会議後に合流した人
- 起点：[IA-020059 会議記録](../IA-020059/ia_definition.md)/K004
- 併せて知りたい情報：[IA-000120 案件の現況](../IA-000120/ia_definition.md)/K001・K002・K003・K005、[IA-020032 プロジェクト](../IA-020032/ia_definition.md)、[IA-000119 プロジェクトの現在地](../IA-000119/ia_definition.md)、[IA-020060 会議で扱った内容](../IA-020060/ia_definition.md)
- 関連付けがないと：過去の参加者に今の状況を尋ねる。
- 期待する改善：会議後に新しく分かったリスクに絞って相談できる。
- 関連付けの条件：会議の案件から現況の基準時点・版を選び、当時の決定と比較する。現況の方が古ければ更新を待つ。
- 状態による違い：会議後に現況の更新があったときに比較。
- 制約：後から分かったリスクを当時の議事録に書き戻さない。
- 反例・確認方法：会議後にリスクが一件増えた案件で、当時の決定と現在の懸念を区別できる。
- 俯瞰図：[MAP-000001](../MAP-000001/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
