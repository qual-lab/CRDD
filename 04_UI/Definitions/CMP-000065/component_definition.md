# CMP-000065 Scroll Area

成果物種別: 部品定義

- CMP ID: `CMP-000065`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: CMP-000061 CMP-000083
- 技術キー: `Components/ScrollArea`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合した。
  公開前のため旧URLの転送ページは置かず、参照は後継の見本へ書き換えた。

現行参照：[Container](../CMP-000061/component_definition.md) の Scroll（None・Vertical・Horizontal・Both）と位置の取得・復元、見た目は [Scroll Bar](../CMP-000083/component_definition.md)。
以下は廃止前の履歴。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:49,work-graph:32）を照合。縦横、必要な位置保存・復元、選択と再表示の違い。子のスクロールを奪わない。個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止　Container の Scroll と Scroll Bar へ分割（Layout 再編）。

第1版　選定案から独立抽出。
