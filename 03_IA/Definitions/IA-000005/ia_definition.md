# IA-000005：工程固有の識別子

[台帳](../../01_Information_Architecture.md#ia-000005) › [成果物モデル › 成果物と識別](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000005-k001"></a>K001 | 所有する工程 | 区分 | 1 |
| <a id="ia-000005-k002"></a>K002 | 識別子の種類 | 区分 | 1 |
| <a id="ia-000005-k003"></a>K003 | 工程内の番号 | 数値 | 1 |
| <a id="ia-000005-k004"></a>K004 | 対象の種類 | 区分 | 1 |
| <a id="ia-000005-k005"></a>K005 | 対応する定義 | 参照（[IA-000001](../IA-000001/ia_definition.md)） | 1 |

UX工程のCH、IA工程のLIF・REL・MAP、SCR・PRT・CMP、BHVなどは所有する工程と種類を添えて番号を読む。工程外から参照しても共通の安定IDにはならない。

関連する体験：[UC-000008](../../../02_UX/Definitions/UC-000008/uc_definition.md)、[UC-000023](../../../02_UX/Definitions/UC-000023/uc_definition.md)

利用経路別の根拠：[CH-000001](../../Analysis/CH-000001/ia_analysis.md)


---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
