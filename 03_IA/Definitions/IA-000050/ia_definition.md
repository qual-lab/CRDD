# IA-000050：UC・UX・CHの台帳

[台帳](../../01_Information_Architecture.md#ia-000050) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000050-k007"></a>K007 | 対象プロジェクト | 参照（[IA-020032](../IA-020032/ia_definition.md)） | 1 |
| <a id="ia-000050-k009"></a>K009 | 掲載するUC-ID | UC-ID（参照：[IA-000047/K001](../IA-000047/ia_definition.md#ia-000047-k001)） | 0..N |
| <a id="ia-000050-k010"></a>K010 | 掲載するUX-ID | UX-ID（参照：[IA-000052/K007](../IA-000052/ia_definition.md#ia-000052-k007)） | 0..N |
| <a id="ia-000050-k011"></a>K011 | 掲載するCH-ID | CH-ID（参照：[IA-000036/K003](../IA-000036/ia_definition.md#ia-000036-k003)） | 0..N |

K011は製品内で重複させない。定義の採否と、IAへ移行した版・範囲を別に確認する。

対象プロジェクト内で、UC台帳（K009）とUX台帳（K010）それぞれに同じIDを重ねない。名称と採否は各定義から、元の要求はUC定義から読む。UXで使うUCは段階からたどる。
要求IDからは該当するUX分析に戻る。
利用の流れはUX台帳に登録し、UX-IDごとに名称と状態を個別定義から読む。

関連する体験：[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)、[UC-000014](../../../02_UX/Definitions/UC-000014/uc_definition.md)

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
