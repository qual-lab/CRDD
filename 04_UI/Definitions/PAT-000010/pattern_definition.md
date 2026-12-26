# PAT-000010 Split View

成果物種別: パターン定義

- PAT ID: `PAT-000010`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: PAT-000015

現行参照：[Main Content](../PAT-000015/pattern_definition.md) の Variant「Split Pane」（技術キー `Patterns/MainContent`、[操作見本](../../Design_System/Patterns/MainContent/main_content.html#split-pane)）。
廃止の理由：主領域の方式を一つの Pattern に集め、領域の数の違いを Variant とした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
以下は廃止前の履歴。
- 技術キー: `Patterns/SplitView`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （Summary、Workの4View、Topics・宿題・会議、Files、管理、AI選択、下記の履歴以外のソース管理）を照合。主副は対等でもよい。分割・主のみ・副のみ、独立位置と幅の復元。領域内の上下の分割は別の境界。狭い幅は Main Content / Base の方法（Tabs・DrillDown・Stack）から利用側が選ぶ。個別採用と本体移植は未決。

## 派生

- 派生元: [PAT-000015 Main Content / Base](../PAT-000015/pattern_definition.md)
- 受け継ぐもの: 領域のスクロール、幅を変えても状態を保つこと、狭い幅の方法（Tabs・DrillDown・Stack）
- 変えたもの: 二つの領域を左右に分け、境界（Splitter）で幅を変える。
  分割・主のみ・副のみを持つ。
  一覧の選択で詳細を変える組み方（`useMasterDetail`、旧 PAT-000003 一覧と詳細から移した）と組み合わせられ、その DrillDown は一覧で選ぶと詳細へ進み、詳細から一覧へ戻る

## 構成部品

- [CMP-000064](../CMP-000064/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止（候補）　Main Content の Variant（Split Pane）へ統合し、PAT-000015 を後継とした（定義版は据え置く）。
第1版（候補）　CMP-000019・PAT-000003 の責務を再配置、派生元・受け継ぐもの・変えたものを記した（定義版は承認まで据え置く）。
