# CMP-000051 Board

成果物種別: 部品定義

- CMP ID: `CMP-000051`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Board`
- 対象資産版: `ds.6`
- 操作見本: [Board](../../Design_System/Components/Board/board.html)
- 素材キー: next-column previous-column
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:133）を照合。
状態ごとの列を並べ、列の順序と横の移動を持つ。
列は Board Column、項目は利用側（Work Card（Container の Card）などで組み立てる）。
列の幅は画面の幅から見える列数を決め、残りは前後の列の操作と横の移動で送る。
前後の操作は端で使えない。
利用側の操作（表示する対象の切替など）は同じ行の末尾に置ける。
狭い幅では列を縦に積み、列を開閉する。
選んだ項目へ戻るときは、その列とカードを見える位置へ送る。
ドラッグ操作は持たない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000052](../CMP-000052/component_definition.md) 第1版
- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　選定案から独立抽出。
