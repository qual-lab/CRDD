# CMP-000009 Text Field

成果物種別: 部品定義

- CMP ID: `CMP-000009`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TextField`
- 対象資産版: `ds.6`
- 操作見本: [Text Field](../../Design_System/Components/TextField/text_field.html)
- 素材キー: search
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:42,access-desk:10）を照合。trial.27 では Standard（現 Primary）／Search。入力種別、クリア、読取専用、無効、Invalid、Focusは外周一重。個別採用と本体移植は未決。
単行の入力欄の外寸は標準操作高に合わせ、中身を上下中央に置く。
Variant は Primary と Search の二つとし、Search は先頭に虫眼鏡の印を持つ。
消去ボタンは独自に作らず、検索欄の標準の消去に任せる。
読取専用（ReadOnly）は値を選択・複写でき、Tab で到達できる点で無効（Disabled）と分け、見た目は通常の境界を保つ。
Invalid は境界の色で示し、焦点の枠は境界の内側に描いて Invalid の色を隠さない。
入力欄は自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。

第2版（候補）　表示ラベルとヒントの重複をなくし、焦点を外周にまとめる。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
