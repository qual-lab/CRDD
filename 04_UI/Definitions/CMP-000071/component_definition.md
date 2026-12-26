# CMP-000071 Tool Bar

成果物種別: 部品定義

- CMP ID: `CMP-000071`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ToolBar`
- 対象資産版: `ds.6`
- 操作見本: [Tool Bar](../../Design_System/Components/ToolBar/tool_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-views:114,work-graph:23,review-desk:297）を照合。
同じ対象に作用する操作の帯。
操作群（groups）を Divider で区切って並べ、end は帯の右端へ寄せる。
幅が足りないときは群ごとに折り返す。
操作の意味・可否・処理と、どの操作をどの群に置くかは利用側が渡す。
日程・Graph・Files で構成が異なる。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000063](../CMP-000063/component_definition.md) 第1版

## 依存と適用条件

Variant は Primary だけ。
Token は Primary の Container.Gap。
label を渡すと群全体を一つのまとまり（group）として読み上げる。
Relationships は、群の区切りに Divider の Vertical を使う。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、操作群・区切り・末尾の群の配置を持つようにした。
