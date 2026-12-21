# IA-000051：体験マップ

[台帳](../../01_Information_Architecture.md#ia-000051) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000051-k001"></a>K001 | 対象製品 | テキスト（参照：[IA-000033/K001](../IA-000033/ia_definition.md#ia-000033-k001)） | 1 |
| <a id="ia-000051-k002"></a>K002 | 一連の仕事 | テキスト | 1..N |
| <a id="ia-000051-k003"></a>K003 | 主要な流れ | テキスト | 1 |
| <a id="ia-000051-k004"></a>K004 | チャネルごとの用途 | 参照（[IA-000036](../IA-000036/ia_definition.md)） | 0..N |
| <a id="ia-000051-k005"></a>K005 | 共通する体験品質 | [IA-000056](../IA-000056/ia_definition.md) | 0..N |
| <a id="ia-000051-k006"></a>K006 | 全体を構成する利用の流れ | UX-ID（参照：[IA-000052/K007](../IA-000052/ia_definition.md#ia-000052-k007)） | 1..N |

主要な流れでは、各UX-IDのつながりを示す。引き継ぎ先は各段階からたどる。
利用者像ごとの入口は、個別定義で主な利用者を確かめ、[利用場面と開始段階の対応](../IA-000053/ia_definition.md)からたどる。

K004の経路からK006の各段階と利用条件をたどり、UC・操作・主体・指定方式を逆引きする。要求由来とUXで選んだ経路を分ける。

関連する体験：[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)、[UC-000049](../../../02_UX/Definitions/UC-000049/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)

利用経路別の根拠：[CH-000008](../../Analysis/CH-000008/ia_analysis.md)


---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
