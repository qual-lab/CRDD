# SCR-000007 入口をまたぐ共通依頼・結果

成果物種別: Logical Screen Detail
Screen ID: `SCR-000007`
状態: Canonical
維持責任者: Qual-Lab

## 1. Screenの目的と入口・終了条件

- 利用者の作業・認識目的: CLI、MCP、Workbenchの入口を変えても同じ依頼と結果を扱える。
- 対象UI Definition: [UI-000007](../../../../Definitions/UI-000007/ui_definition.md)
- Area: [operation](../area.md)
- 入口: 利用者が「入口をまたぐ共通依頼・結果」を必要とし、対象Contextを識別できた時
- 終了条件: 公開した入口で同じTaskの受付と結果を扱える。次の安全な行動または所有正本を選べる。相談の会話はMCPクライアント側で行い、Workbenchでは保持しない。
- Route／Surface候補: CLI、MCP、Markdownまたは将来GUI。SurfaceはScreen Identityではない

## 2. Screen Composition

```text
+---------------- SCR-000007 ----------------+
| PRT-000007  入口をまたぐ共通依頼・結果 |
|  現在状態 → 根拠・不足 → 主要操作 → 次の行動 |
+-----------------------------------------------+
```

| PRT | 意味／責務 | 情報 | 操作 | State／Variant |
|---|---|---|---|---|
| `PRT-000007` | 公開された入口で同じTaskの実行を扱う。 | Task、作業領域、試行、状態、結果と根拠、不足、次行動 | 実行する／同じ試行を照会・取消する／明示的にやり直す。 | ready／pending／blocked／unknown／restricted |

## 3. InteractionとBHV対応

| Interaction Key | PRT | 利用者の意図 | Feedback | BHV | Coverage |
|---|---|---|---|---|---|
| `PRT-000007.spec-000011` | PRT-000007 | 作業領域でTaskの試行を開始し、同じ試行の結果を確かめる。 | 受付、結果、失敗、判断不能および安全な次行動を区別し、Task完了だけでマージや送信をしない | [BHV-000011](../../../../../05_SPEC/Details/BHV-000011/behavior.md) | Covered |

## 4. State／Variant

| State／Variant | 発生条件 | 表示する意味 | 操作 | 回復／次の状態 |
|---|---|---|---|---|
| ready | 必要情報とAuthorityを確認できる | 安全に主要操作へ進める | 依頼する／結果を受け取る／別入口で続ける。 | 結果を同じContextで確認 |
| pending | 外部処理または人間判断を待つ | 未完了とOwnerを示す | 待機／取消／判断 | 同じIdentityで再観測 |
| blocked | 前提、権限または入力が不足 | 理由と影響範囲を示す | 修正／再確認 | readyへ戻る |
| unknown／stale | 現在状態を断定できない | 正常・不存在と区別する | 再観測 | 根拠取得後に再判定 |
| restricted | 開示または操作不可 | 許可範囲だけを示す | Authority確認 | Grant更新後に再評価 |

作業領域の編集では、Directなら現在の作業ツリー、Isolationなら選択した独立作業領域を編集する。作業指示パスは指示と事後検証に使い、ファイル別の書込み防止は保証しない。既存の未コミット変更を自動退避・巻戻しせず、同一ファイルを同時編集するリスクを表示する。コミット・マージ・送信は別操作とする。

確認済み事実、共有済み分析、追加推論および次の選択肢は、各項目を本文と一件以上の正本参照の組として表示する。根拠参照を欠く項目は事実等として部分表示せず、結果契約違反として停止する。参照表示そのものから任意Pathの読取りAuthorityは生成しない。

## 5. VisualとAccessibility

- Visual Baseline参照: [v0.21 UI Visual Baseline](../../../Visual/visual_baseline.md)
- Area Design Guide参照: [operation](../area.md)
- Screen固有の視覚判断: 結論、状態、主要操作、根拠、詳細の順に示す
- Reading Order: Screen目的→状態→根拠・不足→操作→戻り先
- Focus Order: 対象→主要操作→根拠→戻る
- Keyboard／Alternative: TextとKeyboardだけで全判断情報へ到達可能にする

## 6. Pattern／CMP昇格判断

| Candidate | 判定 | 反復根拠 | 昇格先／非昇格理由 |
|---|---|---|---|
| 状態・根拠・次行動 | Keep as PRT | 意味順序は共通だが実画面の構造反復は未確認 | Product固有GUIで複数画面の反復を確認するまでCMPを発行しない |

## 7. 未確認事項・戻り条件

| 項目 | 現在状態 | Owner | 影響 | 戻り条件／再評価契機 |
|---|---|---|---|---|
| Product固有Layout | N/A | v0.22 UI工程Owner | v0.21の意味契約には影響しない | GUI Productを設計する時 |
| CMP昇格 | OPEN | UI工程Owner | 再利用Component未発行 | 複数実画面で反復を確認した時 |

## 補足分析

v0.21のUI DefinitionをLogical Screenへ具体化した。SourceやWIPの配置をScreen Identityへ使っていない。

## Checklist

- [x] ScreenをRoute、URLまたはFigma Frameだけで定義していない
- [x] 利用者の目的、入口、終了条件を明示した
- [x] 対象UI DefinitionとAreaへ接続した
- [x] 意味あるPRTを全件示した
- [x] Interaction、Feedback、StateおよびVariantを評価した
- [x] System Behaviorを伴うInteractionをBHVへ接続した
- [x] Failure、Unknown、PendingおよびRecoveryの表示を評価した
- [x] Visual BaselineとArea Design Guideの適用を示した
- [x] Accessibilityを評価した
- [x] Pattern／CMP昇格を反復根拠から判断した
- [x] N/Aに理由、OPENにOwner・影響・戻り条件を記録した
