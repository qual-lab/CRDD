# CMP-000089 Popover

成果物種別: 部品定義

- CMP ID: `CMP-000089`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Popover`
- 対象資産版: `ds.6`
- 操作見本: [Popover](../../Design_System/Components/Popover/popover.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （対象選択のメニュー、PCの実行モニター）を照合。
起点、端回避、外側、Esc、フォーカス復帰。
スマホの全面表示は別に確認。
個別採用と本体移植は未決。
重ね表示（Overlay）の部品で、利用側が起点・内容・閉じた後の処理を渡して組み立てる。
汎用の組み方が必要になった場合は、この部品を使う Patterns を別に作る。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　[PAT-000013](../PAT-000013/pattern_definition.md) の内容を、種類を Patterns から Components（分類 Overlay）へ移して発行した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
