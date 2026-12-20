# IA-000030：探索台帳

[台帳](../../01_Information_Architecture.md#ia-000030) › [成果物モデル › Discovery](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000030-k005"></a>K005 | 対象プロジェクト | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-000030-k007"></a>K007 | 掲載する探索ID | EXP-ID（参照：[IA-000016/K001](../IA-000016/ia_definition.md#ia-000016-k001)） | 0..N |

掲載する探索IDは重複させない。
探索名と状態は探索記録から読む。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
