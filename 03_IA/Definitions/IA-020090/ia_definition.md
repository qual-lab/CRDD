# IA-020090：取消しの依頼

[台帳](../../01_Information_Architecture.md#ia-020090) › [業務・実行情報モデル › 目標と作業](../../02_Information_Model.md#業務・実行情報モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-020090-k001"></a>K001 | 取消の対象 | [IA-020091](../IA-020091/ia_definition.md) | 1 |
| <a id="ia-020090-k002"></a>K002 | 取消後の確認 | [IA-020092](../IA-020092/ia_definition.md) | 1..N |
| <a id="ia-020090-k003"></a>K003 | 取消しの依頼の識別子 | 識別子 | 1 |
| <a id="ia-020090-k004"></a>K004 | 求めた人 | テキスト | 1 |
| <a id="ia-020090-k005"></a>K005 | 要求時点 | 日時 | 1 |

接続の終了は取消しの依頼ではない。
元の依頼がある場合だけその依頼を必須とする。
作業と対象の回を一致させ、着手前は試行を指定しない。
停止を確認しても、それまでに生じた変更が元に戻ったとは限らない。
許された人が求め、処理側が確認結果を返す。

利用チャネル：チャットAIからの作業取消、共有画面・共有MCPでは本人に許された操作のみ

関連する体験：[UC-000048](../../../02_UX/Definitions/UC-000048/uc_definition.md)、[UC-000046](../../../02_UX/Definitions/UC-000046/uc_definition.md)、[UC-000044](../../../02_UX/Definitions/UC-000044/uc_definition.md)、[UC-000050](../../../02_UX/Definitions/UC-000050/uc_definition.md)

<details>
<summary>直接参照した分析（2件）</summary>

[UX-000114](../../Analysis/UX-000114/ia_analysis.md#情報設計への反映)、[UX-000115](../../Analysis/UX-000115/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
