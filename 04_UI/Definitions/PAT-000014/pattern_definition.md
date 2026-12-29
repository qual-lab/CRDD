# PAT-000014 Tooltip

成果物種別: パターン定義

- PAT ID: `PAT-000014`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000090

現行参照：[Tooltip](../CMP-000090/component_definition.md)（技術キー `Components/Tooltip`）。
廃止の理由：重ね表示（Overlay）は利用側が組み立てる部品として提供し、Patterns から外した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
以下は廃止前の履歴。
- 技術キー: `Patterns/Tooltip`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （interactions:13）を照合。
起点の近くに一時的に重ねる短い補足で、Popover・Dialog と同じ重ね表示（Overlay）の方式として扱う。
Hover／Focus で開き、遅延・端回避・Esc で閉じる。
アイコンの読み上げ名を別に保持する。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止（候補）　種類を Patterns から Components へ移し、CMP-000090 を後継とした（定義版は据え置く）。
第1版　CMP-000033 の責務を重ね表示の方式として再配置。
