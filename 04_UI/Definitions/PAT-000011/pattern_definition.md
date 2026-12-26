# PAT-000011 Three Pane View

成果物種別: パターン定義

- PAT ID: `PAT-000011`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: PAT-000015

現行参照：[Main Content](../PAT-000015/pattern_definition.md) の Variant「Three Pane」（技術キー `Patterns/MainContent`、[操作見本](../../Design_System/Patterns/MainContent/main_content.html#three-pane)）。
廃止の理由：主領域の方式を一つの Pattern に集め、領域の数の違いを Variant とした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
以下は廃止前の履歴。
- 技術キー: `Patterns/ThreePaneView`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （コミット履歴）を照合。24／28／残幅を基準に最小幅を適用。全列・左なし・右なし・中央のみ・右のみ、スマホ3段階。個別採用と本体移植は未決。

## 派生

- 派生元: [PAT-000010 Split View](../PAT-000010/pattern_definition.md)
- 受け継ぐもの: Base の決まりと、境界で幅を変えること
- 変えたもの: 領域を三つにし、境界を二つ持つ。
  狭い幅は DrillDown を二段重ね、一覧→ファイル→差分と一段ずつ進み戻る（スマホ3段階）

## 構成部品

- [CMP-000064](../CMP-000064/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止（候補）　Main Content の Variant（Three Pane）へ統合し、PAT-000015 を後継とした（定義版は据え置く）。
第1版（候補）　CMP-000019・PAT-000003 の責務を再配置、派生元・受け継ぐもの・変えたものを記した（定義版は承認まで据え置く）。
