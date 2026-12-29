# PAT-000012 Dialog

成果物種別: パターン定義

- PAT ID: `PAT-000012`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000088

現行参照：[Dialog](../CMP-000088/component_definition.md)（技術キー `Components/Dialog`）。
廃止の理由：重ね表示（Overlay）は利用側が組み立てる部品として提供し、Patterns から外した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
以下は廃止前の履歴。
- 技術キー: `Patterns/Dialog`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （登録、議事録編集、プロフィール、確認、スマホ機能選択）を照合。見出し・内容・任意操作、Esc・復帰・未保存保護。個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000009](../CMP-000009/component_definition.md) 第3版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止（候補）　種類を Patterns から Components へ移し、CMP-000088 を後継とした（定義版は据え置く）。
第1版　CMP-000020・PAT-000004・PAT-000007 の責務を再配置。
