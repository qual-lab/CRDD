# CMP-000058 Line Chart

成果物種別: 部品定義

- CMP ID: `CMP-000058`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/LineChart`
- 対象資産版: `ds.6`
- 操作見本: [Line Chart](../../Design_System/Components/LineChart/line_chart.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:93）を照合。
複数の系列の推移。
計画は破線、実績は実線で、観測日・目盛・単位・終点の値を示す。
欠測は 0 で結ばず、実績を観測日より先へ延ばさない。
文字は図の幅で拡大縮小しない。
欠測に挟まれた1点は、実線・破線とも点の印で描く。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　選定案から独立抽出。
