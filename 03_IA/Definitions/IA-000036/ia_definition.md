# IA-000036：利用チャネル

[台帳](../../01_Information_Architecture.md#ia-000036) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000036-k001"></a>K001 | 利用者から見た経路 | テキスト | 1 |
| <a id="ia-000036-k002"></a>K002 | 場面別の必要性 | 参照（[IA-000037](../IA-000037/ia_definition.md)） | 0..N |

経路は端末や連携方式と区別する。
K002はこの経路を指定した[利用手段の必要性](../IA-000037/ia_definition.md)の逆引き。限定なし・未決を架空の経路として登録しない。

関連する体験：[UC-000026](../../../02_UX/Definitions/UC-000026/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000028](../../../02_UX/Definitions/UC-000028/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
