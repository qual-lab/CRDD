# CMP-000052 Board Column

成果物種別: 部品定義

- CMP ID: `CMP-000052`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/BoardColumn`
- 対象資産版: `ds.6`
- 操作見本: [Board Column](../../Design_System/Products/Standard/Components/BoardColumn/board_column.html)

## 概要と責務

同じ状態の対象を一列にまとめます。

見出し・件数・開閉（狭い幅だけ）・列の中の縦の移動を持つ。

<a id="k001"></a>
### K001 使い方と使い分け

Board の一列として、同じ状態の対象をまとめるときに使う。

## 設計根拠

- 0件の列も見出しと 0 を残す。
- 列の開閉とカードの選択は別の操作とする。

## 適用条件・保証

- 各列は独立して縦に送り、カードの中身は送らない。
- 0件のときは、本文の位置に State View で理由を示す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:151）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
開閉の処理を onToggle にした（旧 toggle）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
カードを縮めずに並べ、列が送るようにした（低い画面でカードがつぶれる不具合の是正）。

第1版　選定案から独立抽出。
