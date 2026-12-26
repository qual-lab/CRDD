# PAT-000009 Single Pane View

成果物種別: パターン定義

- PAT ID: `PAT-000009`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: PAT-000015

現行参照：[Main Content](../PAT-000015/pattern_definition.md) の Variant「Single Pane」（技術キー `Patterns/MainContent`、[操作見本](../../Design_System/Patterns/MainContent/main_content.html#single-pane)）。
廃止の理由：主領域の方式を一つの Pattern に集め、領域の数の違いを Variant とした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
以下は廃止前の履歴。
- 技術キー: `Patterns/SinglePaneView`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （設定の一般・ツール・ネットワーク、利用開始、実行詳細）を照合。全幅／幅制限。ログインは中央配置の利用例候補。個別採用と本体移植は未決。

## 派生

- 派生元: [PAT-000015 Main Content / Base](../PAT-000015/pattern_definition.md)
- 受け継ぐもの: 領域のスクロールと、幅を変えても状態を保つこと
- 変えたもの: 一つの領域だけを置き、狭い幅でも見せ方を変えない（狭い幅の方法を使わない）。
  全幅／幅制限を持つ

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止（候補）　Main Content の Variant（Single Pane）へ統合し、PAT-000015 を後継とした（定義版は据え置く）。
第1版（候補）　選定案から独立抽出、派生元・受け継ぐもの・変えたものを記した（定義版は承認まで据え置く）。
