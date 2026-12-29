# CMP-000004 Panel

成果物種別: 部品定義

- CMP ID: `CMP-000004`
- 定義版: 2
- 状態: 廃止・移行済み
- 後継: CMP-000061
- 技術キー: `Components/Panel`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合した。
  公開前のため旧URLの転送ページは置かず、参照は後継の見本へ書き換えた。

現行参照：[Container](../CMP-000061/component_definition.md) の Panel。
旧 Flat は Panel、旧 Joined は Panel の中の Accordion Item、旧 Stacked は Panel の本文に絞り込みと Accordion Item・Splitter を置く形へ実利用を確認して移した。
以下は廃止前の履歴。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:333,review-desk:391）を照合。固定見出し／可変本文／任意フッター。Joinedで角と外枠を一本化、列間の余白維持。個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

廃止　Container の Panel へ統合（Layout 再編）。

第2版　CMP-000004 の責務を再配置。

第1版　外周・見出し・本文・フッターを維持。
