# IA-000062：情報項目の指定

[台帳](../../01_Information_Architecture.md#ia-000062) › [成果物モデル › IA](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000062-k001"></a>K001 | 対象のIA-ID | IA-ID（参照：[IA-000068/K001](../IA-000068/ia_definition.md#ia-000068-k001)） | 1 |
| <a id="ia-000062-k002"></a>K002 | 項目キー | ローカルキー（参照：[IA-000069/K001](../IA-000069/ia_definition.md#ia-000069-k001)） | 0..N |

項目キーは指定したIA-IDの中で解釈する。
キーがなければ情報全体を指す。

包含元：[IA-000061 分析から設計への反映](../IA-000061/ia_definition.md)、[IA-000069 情報型の構成項目](../IA-000069/ia_definition.md)、[IA-000072 情報同士の関係](../IA-000072/ia_definition.md)、[IA-000073 利用時に必要な情報の関連性](../IA-000073/ia_definition.md)、[IA-000075 状態定義](../IA-000075/ia_definition.md)、[IA-000081 接点別の表現](../IA-000081/ia_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
