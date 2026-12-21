# IA分析: 管理不能時に管理責任を再確立する

成果物種別: IA分析
分析対象: [UC-000079](../../../02_UX/Definitions/UC-000079/uc_definition.md)

正式入力：[2026-12-21 Qual-Labの判断](../../../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)。採用済みIAはUIの正式入力とする。UI工程の改定とSPECへの引き渡し判断は別に扱う。

## 成果に必要な情報

| 情報 | 必要な理由 | 欠けた場合の誤認 |
|---|---|---|
| 管理不能時に再確立を申請する | 環境・組織・本人・希望範囲を特定。管理可能な人の不在と本人回復不能を確認する。 | 管理不能と単なる不通を区別。申請に管理者資格を要求せず、申請を権限付与としない。 |
| 別人への再確立の可否を決める | 承認時に管理者不在と本人回復不能を再確認。同じ申請について事前の条件、現在の指定・資格と利害関係を確認する。必要な対象だけを提示する。 | 管理者復帰・確認不能・未指定・条件不足・自己承認・矛盾なら付与しない。判断変更時は同じ申請を再確認。 |
| 承認後の本人確認と管理可否を確かめる | 製品は付与直前にも管理者不在・本人回復不能と現在の承認の効力を再確認。登録・招待と外部ログインで本人を結び付けた後、管理可能性と旧権限の失効を確認する。 | 管理者復帰・確認不能なら付与を止め、結果不明なら照会。前任者の資格や内容権限は継承しない。 |

## 情報の識別と区別

同じ申請、元の環境、指定版、承認者ごとの判断、後任本人を区別する。承認は権限付与ではない。

## 情報の関係・状態・責任

申請者、独立した指定承認者、承認対象の後任の間で開示を分ける。承認時と付与直前に管理不能・本人回復不能・現行の指定と資格を再確認。

現任復帰、不明、自己承認・不足時は付与しない。後任自身は権限を付与せず、旧資格や内容権限も継承しない。

## 情報設計への反映

利用経路の照合：[CH-000004](../CH-000004/ia_analysis.md)。

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| 管理不能時に再確立を申請する | [IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020136](../../Definitions/IA-020136/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md)<br>[IA-020124](../../Definitions/IA-020124/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md) | 利用 | 直接利用：[IA-020167](../../Definitions/IA-020167/ia_definition.md) 作成。内部照合は開示しない。自分の申請だけ。管理者一覧や指定者の名簿を返さない。 |
| 別人への再確立の可否を決める | [IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020124](../../Definitions/IA-020124/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020136](../../Definitions/IA-020136/ia_definition.md)<br>[IA-020127](../../Definitions/IA-020127/ia_definition.md) | 利用 | 直接利用：[IA-020167](../../Definitions/IA-020167/ia_definition.md) 参照・更新。内部照合は開示しない。承認時に管理者不在・本人回復不能を再照合。復帰・不明なら中止。対象の申請、範囲、事前条件だけ。本人の判断は履歴に追加。 |
| 承認後の本人確認と管理可否を確かめる | [IA-020167](../../Definitions/IA-020167/ia_definition.md)<br>[IA-020124](../../Definitions/IA-020124/ia_definition.md)<br>[IA-020125](../../Definitions/IA-020125/ia_definition.md)<br>[IA-020130](../../Definitions/IA-020130/ia_definition.md)<br>[IA-020137](../../Definitions/IA-020137/ia_definition.md)<br>[IA-020166](../../Definitions/IA-020166/ia_definition.md)<br>[IA-020134](../../Definitions/IA-020134/ia_definition.md)<br>[IA-020136](../../Definitions/IA-020136/ia_definition.md)<br>[IA-020127](../../Definitions/IA-020127/ia_definition.md)<br>[IA-020131](../../Definitions/IA-020131/ia_definition.md)<br>[IA-020132](../../Definitions/IA-020132/ia_definition.md)<br>[IA-020133](../../Definitions/IA-020133/ia_definition.md) | 利用 | 直接利用：[IA-020167](../../Definitions/IA-020167/ia_definition.md) 参照。内部照合は開示しない。付与直前に管理者不在・本人回復不能を再照合。復帰・不明なら中止。本人の結果だけ。反映時に製品が167を内部利用・更新。 |
| 状態の照合 | [LIF-020018/K001](../../Definitions/LIF-020018/lif_definition.md#lif-020018-k001) | 利用 | 現任復帰、不明、自己承認・不足時は付与しない。後任自身は権限を付与せず、旧資格や内容権限も継承しない。 |
| 同じ本人の回復との境界 | [REL-020022](../../Definitions/REL-020022/rel_definition.md) | 利用 | 同じ本人の回復可否だけを照合する。別人の申請や承認をこの関係で代替せず、後任への付与と結び付けない。 |

照合する情報マップ：[MAP-000004](../../Definitions/MAP-000004/map_definition.md)　同じ対象の管理可否・反映状況と引き渡しを混同しないか。

UIは採用済みIAを参照し、SPECへの引き渡しは別の承認に従う。実際の権限・開示・失敗時の結果は品質分析で検証する。

| 未解決事項 | 処置状況 | 判断者・戻り先 | 影響・再開条件 |
|---|---|---|---|
| 実利用での結果 | 後続の確認待ち | 共有環境の運用責任者／UC-000079 | 成立と例外を同一対象・時点で検証する。 |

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
