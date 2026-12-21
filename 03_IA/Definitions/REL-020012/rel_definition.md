# REL-020012：進捗の要約から停止の根拠に戻る

[台帳](../../01_Information_Architecture.md#rel-020012) › [案件・日程と作業の見通し](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000108/K003](../../../02_UX/Definitions/UX-000108/ux_definition.md#k003)：[UC-000030](../../Analysis/UC-000030/ia_analysis.md#情報設計への反映)

- 利用者：運営担当
- 起点：[IA-000119 プロジェクトの現在地](../IA-000119/ia_definition.md)/K001・K002
- 併せて知りたい情報：[IA-000120 案件の現況](../IA-000120/ia_definition.md)/K002・K006、[IA-020044 未完了事項](../IA-020044/ia_definition.md)、[IA-020038 共有分析](../IA-020038/ia_definition.md)
- 関連付けがないと：案件の履歴を探し回る。
- 期待する改善：誰のどの判断があれば仕事が進むか分かる。
- 関連付けの条件：案件と集計時点を合わせ、残件の所管と現在の判断待ちを照らす。
- 状態による違い：停止中の仕事は判断待ちの相手を優先。[LIF-000006/K003](../LIF-000006/lif_definition.md#lif-000006-k003)
- 制約：未取得を残件なしとしない。
- 反例・確認方法：古い集計を開いても元の案件で更新を確認でき、未取得を残件なしと扱わない。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

利用経路別の根拠：[CH-000003](../../Analysis/CH-000003/ia_analysis.md)


---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
