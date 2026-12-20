# REL-000002：確認結果から判断の背景を知る

[台帳](../../01_Information_Architecture.md#rel-000002) › [判断と変更の背景](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000104/K007](../../../02_UX/Definitions/UX-000104/ux_definition.md#k007)：[UC-000015](../../Analysis/UC-000015/ia_analysis.md#情報設計への反映) ／ [UX-000106/K003](../../../02_UX/Definitions/UX-000106/ux_definition.md#k003)：[UC-000023](../../Analysis/UC-000023/ia_analysis.md#情報設計への反映)

- 利用者：確認結果を受け取った人
- 起点：[IA-000089 確認結果](../IA-000089/ia_definition.md)/K001・K002
- 併せて知りたい情報：[IA-000131 変更](../IA-000131/ia_definition.md)/K014・K015、[IA-020068 論点の経緯](../IA-020068/ia_definition.md)、[IA-020067 論点](../IA-020067/ia_definition.md)、[IA-020008 判断（Decision）](../IA-020008/ia_definition.md)
- 関連付けがないと：結論に至った経緯を確認者に聞き直す。
- 期待する改善：何を守るための指摘か分かる。
- 関連付けの条件：確認結果を使った変更から、その変更を採った論点を逆引きする。対象版と確認範囲が重なるものだけを示す。
- 状態による違い：失効した判断は経緯として読む。[LIF-020001/K001](../LIF-020001/lif_definition.md#lif-020001-k001)
- 制約：結び付く論点がない場合に名前から推定しない。
- 反例・確認方法：一つの確認を二変更で使っても、別の判断理由を推測せず関係する議論を読める。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
