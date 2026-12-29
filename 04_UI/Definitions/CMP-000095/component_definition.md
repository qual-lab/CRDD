# CMP-000095 Tab Panel

成果物種別: 部品定義

- CMP ID: `CMP-000095`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TabPanel`
- 対象資産版: `ds.6`
- 操作見本: [Tab Panel](../../Design_System/Products/Standard/Components/TabPanel/tab_panel.html)

## 概要と責務

[Tabs](../CMP-000011/component_definition.md) が切り替える本文を、離れた場所に置いても、選んだ項目と正しく結びます。

選択の状態は利用側が持つ。
並び・余白・送り方は [Frame](../CMP-000091/component_definition.md) と同じ属性で決める。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 渡し方 |
|---|---|
| 本文を一つだけ置き、中身を替える | Tabs と Tab Panel に同じ名前を渡し、Tab Panel の `panel.value` に選択中の項目を渡す |
| 項目ごとに本文を置く | Tabs に項目から名前への対応を渡し、それぞれの Tab Panel に自身の名前と項目を渡す。見せない本文は `Visibility` を Collapsed にする |
| 狭い幅だけ Tabs で切り替える | 広い幅では `panel` を渡さない。本文の実体はそのままで、読み上げの対応だけが外れる |
| 切り替えない本文 | Frame を使う |

## 設計根拠

- 本文の対応は、これまで Main Content・Three Pane・Tabs の三つの部品がそれぞれ作っていた。同じ決まりを一つの部品にまとめた。
- 要素の ID は論理名から画面ごとに作るため、同じ画面を二つ置いても重ならない。

## 適用条件・保証

- 項目の `aria-controls` と本文の ID、本文の `aria-labelledby` と項目の ID が対になる。
- 標準では本文に Tab で入れる。中の操作から入って送れる本文は `tabStop` を false にし、Tab の停止を二重にしない。
- 同じ画面の中では、別の本文に同じ論理名を使わない。

## 検証・未決事項

操作見本は架空データで、実環境・実機・読み上げソフトは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　Tabs の公開入口だった TabPanel を独立させ、Main Content と Three Pane が個別に作っていた本文の対応をまとめた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
旧入力の `id`・`value` は、一組の `panel`（name・value）にした。
