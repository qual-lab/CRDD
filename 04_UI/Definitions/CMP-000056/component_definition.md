# CMP-000056 Dependency Node

成果物種別: 部品定義

- CMP ID: `CMP-000056`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/DependencyNode`
- 対象資産版: `ds.6`
- 操作見本: [Dependency Node](../../Design_System/Components/DependencyNode/dependency_node.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:219,work-graph:266）を照合。
Dependency の一つの項目の表示と操作。
Container の Card（選べる）を一つの操作面として使い、名称（2行まで）と利用側が渡す補足（Identifier・状態など）を子として載せる。
旧 Graph Node の責務を引き継ぐ。
選択・Hover・Pressed・Disabled・焦点の描画は Card に任せ、選択用の描画を複製しない。
固有の差は、未選択の後続の枠（選択マークの色の 65%、1px、印なし）と内側の間隔だけとする。
後続の枠は通常の枠と二重に描かず、選択と重なったら Card の選択の表示を優先し、焦点はどちらにも重ねる。
関係線の強調、座標、後続の判定、項目間の移動は Dependency が持ち、項目はグラフの知識を持たない。
大きさは置き場所（Dependency の配置）に合わせ、項目自身には幅を持たせない。
状態の Badge は親から色を変えない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000061](../CMP-000061/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、独自の押せる面を Container の Card（選べる）へ置き換えた（Node の枠・背景・文字・角丸・焦点の Token は撤去）。
