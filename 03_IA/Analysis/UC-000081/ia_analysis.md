# IA分析: 移行先での再開範囲と元に残る仕事を確かめる

成果物種別: IA分析
分析対象: [UC-000081](../../../02_UX/Definitions/UC-000081/uc_definition.md)

正式入力：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。採用済みIAはUIの正式入力とする。UI工程の改定とSPECへの引き渡し判断は別に扱う。

## 成果に必要な情報

| 情報 | 必要な理由 | 欠けた場合の誤認 |
|---|---|---|
| 移行先で利用を再開できる範囲を決める | 移行前の範囲を保存し、移行先で本人・登録・資格・指定・交代を再確認。受付先と処置の対応が分かる範囲だけ案内する。 | 旧側を確認できなければ未移行と不明を分ける。移行元の廃止はK015の別判断。 |
| 切替前後の稼働と未完了件数を確認する | 移行元と先の個体・時点・受付状況を、業務内容を開示せず引き渡す。 | 構成や稼働だけで資格を有効にしない。接続不能ならUX-000117/K016へ。 |

## 情報の識別と区別

同じ移行・元と先・基準時点、元の依頼と処置の対応を識別する。

## 情報の関係・状態・責任

元と先の管理者は各許可内で照合。ホスト運用者は個体・稼働・受付・集計までで、業務内容と資格には進まない。

旧側を観測できないことを未移行・完了と断定しない。同じ依頼へ戻り、再発行せず廃止も別判断。

## 情報設計への反映

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)、[CH-000005](../CH-000005/ia_analysis.md)。

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| 移行先で利用を再開できる範囲を決める | [IA-020169](../../Definitions/IA-020169/ia_definition.md)<br>[IA-020129](../../Definitions/IA-020129/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md)<br>[IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md)<br>[IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020168](../../Definitions/IA-020168/ia_definition.md)<br>[IA-020083](../../Definitions/IA-020083/ia_definition.md)<br>[IA-020094](../../Definitions/IA-020094/ia_definition.md)<br>[IA-020080](../../Definitions/IA-020080/ia_definition.md)<br>[IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 利用 | 直接利用：[IA-020169](../../Definitions/IA-020169/ia_definition.md) 作成・更新。内部照合は開示しない。両側がそれぞれの許可範囲で照合。元の依頼別に残件を保持。 |
| 切替前後の稼働と未完了件数を確認する | [IA-020160](../../Definitions/IA-020160/ia_definition.md)<br>[IA-020169](../../Definitions/IA-020169/ia_definition.md)<br>[IA-020161](../../Definitions/IA-020161/ia_definition.md)<br>[IA-020163](../../Definitions/IA-020163/ia_definition.md)<br>[IA-020165](../../Definitions/IA-020165/ia_definition.md) | 利用 | 直接利用：[IA-020160](../../Definitions/IA-020160/ia_definition.md)・[IA-020169](../../Definitions/IA-020169/ia_definition.md) 参照。内部照合は開示しない。対象個体、受付状況と集計まで。個別内容を見せない。 |
| 状態の照合 | [LIF-020018/K004](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k004) | 利用 | 旧側を観測できないことを未移行・完了と断定しない。同じ依頼へ戻り、再発行せず廃止も別判断。 |
| 関係の照合 | [REL-020037](../../Definitions/REL-020037/rel_definition.md) | 利用 | 同じ移行・元と先・基準時点、元の依頼と処置の対応を識別する。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　同じ対象の管理可否・反映状況と引き渡しを混同しないか。

UIは採用済みIAを参照し、SPECへの引き渡しは別の承認に従う。実際の権限・開示・失敗時の結果は品質分析で検証する。

| 未解決事項 | 処置状況 | 判断者・戻り先 | 影響・再開条件 |
|---|---|---|---|
| 実利用での結果 | 後続の確認待ち | 共有環境の運用責任者／UC-000081 | 成立と例外を同一対象・時点で検証する。 |

## Checklist

- [x] 同じIDのUC定義から成果・成立条件・反例を確認した
- [x] 必要な情報と理由、何を一件とするかを示した
- [x] 同一性・関係・時点・版を区別した
- [x] 状態・判定・適用可否を分け、欠損と不明の影響を確認した
- [x] 責任・判断権限と知る必要のある範囲を分けた
- [x] 優先度・まとまり・見つけ方を確認した
- [x] 必要な情報ごとに反映先・処置・理由を照合した
- [x] 実装を先取りせず後続の義務と検証意図を示した
- OPEN: 実利用と後続への移行は別判断 — 必要な設計への反映と未決事項の解消を確認した
