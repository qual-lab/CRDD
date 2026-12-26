# CMP-000043 Menu

成果物種別: 部品定義

- CMP ID: `CMP-000043`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Menu`
- 対象資産版: `ds.6`
- 操作見本: [Menu](../../Design_System/Components/Menu/menu.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:77,button-controls:59）を照合。
Menu は項目の並び・間隔・キーボードでの移動を持つ。
開閉・外枠・Esc・押した操作への戻りは押す側（Popover）が持ち、Menu に重ねて持たない。
浮く面で開いたときの最初の焦点は現在値の項目、なければ最初の有効な項目とし、先頭が管理コマンドでも現在値を優先する。
上下・Home・End は無効な項目を飛ばし、全項目が無効なら焦点を置かない。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　選定案から独立抽出。
