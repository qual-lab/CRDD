# IA-000083：操作と結果の伝達

[台帳](../../01_Information_Architecture.md#ia-000083) › [成果物モデル › 操作・振る舞い・基本設計](../../02_Information_Model.md#成果物モデル)

| K-ID | 情報名 | 情報型 | 多重度 |
|---|---|---|---|
| <a id="ia-000083-k001"></a>K001 | 操作 | テキスト | 1 |
| <a id="ia-000083-k002"></a>K002 | 結果の伝わり方 | テキスト | 1 |
| <a id="ia-000083-k003"></a>K003 | 誤りからの復帰 | テキスト | 0..N |
| <a id="ia-000083-k004"></a>K004 | 論理画面ID | SCR-ID（参照：[IA-000005/K003](../IA-000005/ia_definition.md#ia-000005-k003)） | 0..N |
| <a id="ia-000083-k005"></a>K005 | 部分ID | PRT-ID（参照：[IA-000005/K003](../IA-000005/ia_definition.md#ia-000005-k003)） | 0..N |
| <a id="ia-000083-k006"></a>K006 | 共通部品ID | CMP-ID（参照：[IA-000005/K003](../IA-000005/ia_definition.md#ia-000005-k003)） | 0..N |

包含元：[IA-000081 接点別の表現](../IA-000081/ia_definition.md)

<details>
<summary>直接参照した分析（1件）</summary>

[UC-000026](../../Analysis/UC-000026/ia_analysis.md#情報設計への反映)

</details>

---

## Checklist

- [x] 項目の情報型と多重度を示した
- [x] 識別・参照・制約を単独または包含元と合わせて確認した
