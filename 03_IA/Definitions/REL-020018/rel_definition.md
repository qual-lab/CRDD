# REL-020018：共有先で反映された版を確かめる

[台帳](../../01_Information_Architecture.md#rel-020018) › [委任・共有・中断後の再開](../../04_Information_Relationships.md) ／ [共通の制約](../../04_Information_Relationships.md#共通の制約)

[UX-000107/K006](../../../02_UX/Definitions/UX-000107/ux_definition.md#k006)：[UC-000026](../../Analysis/UC-000026/ia_analysis.md#情報設計への反映)、[UC-000028](../../Analysis/UC-000028/ia_analysis.md#情報設計への反映)、[UC-000029](../../Analysis/UC-000029/ia_analysis.md#情報設計への反映)

- 利用者：開発者
- 起点：[IA-020056 共有先への送信](../IA-020056/ia_definition.md)/K002・K003
- 併せて知りたい情報：[IA-020057 送信する履歴](../IA-020057/ia_definition.md)/K002・K004、[IA-020058 送信結果の照合](../IA-020058/ia_definition.md)、[IA-020052 差分](../IA-020052/ia_definition.md)
- 関連付けがないと：共有先の担当者に到着を問い合わせる。
- 期待する改善：同じ送信から、待つか残りを送るか判断できる。
- 関連付けの条件：送信ごとに宛先・履歴・相手側で確認した版を合わせ、手元だけの変更は分ける。
- 状態による違い：応答不明の間は同じ送信に戻る。[LIF-020014/K001](../LIF-020014/lif_definition.md#lif-020014-k001)
- 制約：到達が分かるまで重複送信しない。
- 反例・確認方法：応答が消えても同じ送信に戻り、確認できるまで二重送信せずに済む。
- 俯瞰図：[MAP-000004](../MAP-000004/map_definition.md)

---

## Checklist

- [x] 判断に必要な情報と探し直す負担を示した
- [x] 関連付けの条件・制約と改善を確かめる反例を示した
