# CMP-000097 Multi Selection Control

成果物種別: 部品定義

- CMP ID: `CMP-000097`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/MultiSelectionControl`
- 対象資産版: `ds.6`
- 操作見本: [Multi Selection Control](../../Design_System/Products/Standard/Components/MultiSelectionControl/multi_selection_control.html)

## 概要と責務

一つずつ選ぶか、複数をまとめて選ぶかを切り替え、すべて選択・選択解除を行います。

何を選んでいるか（選択の実体）は利用側が持ち、件数だけを受け取る。

<a id="k001"></a>
### K001 使い方と使い分け

- 一覧の見出しの操作として置き、同じ見出しに [Count](../CMP-000098/component_definition.md) で選択件数を示す。
- 一覧に限らず、件数を数えられる対象の選択に使える。
- 切替とメニューの中身がほかの操作のときは、[Split Button](../CMP-000008/component_definition.md) を使う。

## 設計根拠

- 一覧の外に置く操作のため、[List](../CMP-000046/component_definition.md) の部位に数えない。
- 枠・切替・メニューは Split Button をそのまま使い、自身の Token を持たない。

## 適用条件・保証

| 場面 | 切替 | すべて選択 | 選択解除 |
|---|---|---|---|
| 一つずつ選ぶ状態 | 使える | 使えない | 使えない |
| 複数選択で、選択が0件 | 使える | 使える | 使えない |
| 複数選択で、一部を選択 | 使える | 使える | 使える |
| 複数選択で、全件を選択 | 使える | 使えない | 使える |
| 対象が0件で、一つずつ選ぶ状態 | 使えない | メニューを開けない | メニューを開けない |
| 複数選択の途中で対象が0件になった | 解除のために使える | メニューを開けない | メニューを開けない |
| 無効 | 使えない | メニューを開けない | メニューを開けない |

## 検証・未決事項

操作見本は架空データで、実環境・実機・読み上げソフトは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[List](../CMP-000046/component_definition.md) の公開入口 ListMultiSelection から独立させた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
使える操作の決まりと見た目は変えていない。
