# CMP-000022 Text Area

成果物種別: 部品定義

- CMP ID: `CMP-000022`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TextArea`
- 対象資産版: `ds.6`
- 操作見本: [Text Area](../../Design_System/Components/TextArea/text_area.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:411,topic-desk:217）を照合。単独利用・Form Field内、未保存、読取専用、選択位置復帰。下書き管理は外側。個別採用と本体移植は未決。
Text Area は高さを標準操作高に固定せず、行数（既定3行）と最小高から始めて縦にだけ伸縮できる。
設定の JSON などコードを書く欄は `code` で等幅の書体にする。
読取専用・無効・Invalid の扱いは Text Field と同じにする。
入力欄は自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
