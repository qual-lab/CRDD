# REL-000001：変更時の判断と現在の前提を比べる

[台帳](../../01_Information_Architecture.md#rel-000001) › [判断と変更の背景](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000106/K002](../../../02_UX/Definitions/UX-000106/ux_definition.md#k002)：[UC-000025](../../Analysis/UC-000025/ia_analysis.md#情報設計への反映) ／ [UX-000104/K011](../../../02_UX/Definitions/UX-000104/ux_definition.md#k011)：[UC-000013](../../Analysis/UC-000013/ia_analysis.md#情報設計への反映)

- 利用者：判断を見直す人
- 起点：[IA-020008 判断（Decision）](../IA-020008/ia_definition.md)/K003・K004・K005
- 併せて知りたい情報：[IA-020009 判断の根拠と適用範囲](../IA-020009/ia_definition.md)/K003・K005、[IA-020011 判断の有効性と反映](../IA-020011/ia_definition.md)、[IA-020012 判断の反映先](../IA-020012/ia_definition.md)
- 関連付けがないと：新旧の回答を時系列に並べ直す。
- 期待する改善：変化した前提だけを取り上げて判断を見直せる。
- 関連付けの条件：同じ問いの回答順と適用先を固定し、決定当時に使えた根拠と後から得た事実を分ける。
- 状態による違い：失効後は判断を根拠に続行しない。[LIF-020001/K001](../LIF-020001/lif_definition.md#lif-020001-k001)
- 制約：後から得た根拠を当時の判断に加えない。
- 反例・確認方法：後続の回答を加えても元の変更時に有効だった判断と今の判断を比べられる。
- 俯瞰図：[MAP-000003](../MAP-000003/map_definition.md)、[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
