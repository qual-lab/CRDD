# IA-000031：要求台帳

[台帳](../../01_Information_Architecture.md#ia-000031) › [成果物モデル › Discovery](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000031-k007"></a>K007 | 対象プロジェクト | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-000031-k009"></a>K009 | 掲載する要求ID | REQ-ID（参照：[IA-000028/K001](../IA-000028/ia_definition.md#ia-000028-k001)） | 0..N |

掲載する要求IDは重複させない。
要求から要求名・状態・主な起点の探索IDを読み、必ず掲載する。
他の探索IDも載せる場合は、同じ要求に統合した探索記録に限る。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
