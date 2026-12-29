# CMP-000033 Tooltip

成果物種別: 部品定義

- CMP ID: `CMP-000033`
- 定義版: 2
- 状態: 廃止・移行済み
- 後継: PAT-000014
- 技術キー: `Components/Tooltip`
- 対象資産版: `ds.6`
- 旧版の操作見本は上記の後継へ統合した。
  公開前のため旧URLの転送ページは置かず、参照は後継の見本へ書き換えた。

現行参照：[Tooltip](../CMP-000090/component_definition.md)（PAT-000014 を経て統合）。起点の近くに一時的に重ねる表示であり、Popover・Dialog と同じ重ね表示（Overlay）の方式として扱うため、部品から方式へ移した。以下は移行前の履歴。

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （interactions:13）を照合。Hover／Focus、遅延・端回避・Esc。アイコンの読み上げ名を別に保持。

## 構成部品

なし

## 変更履歴

第2版　CMP-000033 の責務を再配置。

第1版　操作時の補足を独立して検証できるよう発行。
