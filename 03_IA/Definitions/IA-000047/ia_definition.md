# IA-000047：UC定義

[台帳](../../01_Information_Architecture.md#ia-000047) › [成果物モデル › UX](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000047-k001"></a>K001 | 利用者成果ID | UC-ID | 1 |
| <a id="ia-000047-k002"></a>K002 | ユースケース名 | テキスト | 1 |
| <a id="ia-000047-k003"></a>K003 | 定義の状態 | [LIF-000001/K002](../LIF-000001/lif_definition.md#lif-000001-k002) | 1 |
| <a id="ia-000047-k004"></a>K004 | 元の分析の要求ID | REQ-ID（参照：[IA-000041/K001](../IA-000041/ia_definition.md#ia-000041-k001)） | 1..N |
| <a id="ia-000047-k005"></a>K005 | 利用者 | 参照（[IA-000034](../IA-000034/ia_definition.md)） | 1..N |
| <a id="ia-000047-k006"></a>K006 | 利用場面 | 参照（[IA-000035](../IA-000035/ia_definition.md)） | 1..N |
| <a id="ia-000047-k007"></a>K007 | 得る結果 | テキスト | 1 |
| <a id="ia-000047-k008"></a>K008 | 成立に必要な接点 | 参照（[IA-000038](../IA-000038/ia_definition.md)） | 1..N |
| <a id="ia-000047-k009"></a>K009 | その場で完結できる範囲 | テキスト | 1 |
| <a id="ia-000047-k010"></a>K010 | 判断による分岐 | [IA-000048](../IA-000048/ia_definition.md) | 0..N |
| <a id="ia-000047-k011"></a>K011 | 失敗と回復 | [IA-000049](../IA-000049/ia_definition.md) | 0..N |
| <a id="ia-000047-k012"></a>K012 | 本人の選択 | テキスト | 0..N |
| <a id="ia-000047-k013"></a>K013 | サービスが提供する支援 | [IA-000058](../IA-000058/ia_definition.md) | 0..N |
| <a id="ia-000047-k014"></a>K014 | 判断者 | テキスト | 1..N |
| <a id="ia-000047-k015"></a>K015 | 成立を否定する反例 | テキスト | 1..N |
| <a id="ia-000047-k016"></a>K016 | 未確認事項 | [IA-000046](../IA-000046/ia_definition.md) | 0..N |
| <a id="ia-000047-k019"></a>K019 | 成立を確かめる方法 | テキスト | 1..N |
| <a id="ia-000047-k021"></a>K021 | 他工程への引き渡し条件 | [IA-000015](../IA-000015/ia_definition.md) | 1..N |
| <a id="ia-000047-k022"></a>K022 | 達成を判定する条件 | テキスト | 1..N |

元の分析の要求IDは、[要求条件と利用者が得る成果の対応](../IA-000043/ia_definition.md)でこのUC-IDを定義先とした分析から求め、別に決めない。

関連する体験：[UC-000007](../../../02_UX/Definitions/UC-000007/uc_definition.md)、[UC-000018](../../../02_UX/Definitions/UC-000018/uc_definition.md)、[UC-000015](../../../02_UX/Definitions/UC-000015/uc_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000007](../../Analysis/UC-000007/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
