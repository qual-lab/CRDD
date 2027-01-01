# CMP-000056 Dependency Node

成果物種別: 部品定義

- CMP ID: `CMP-000056`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/DependencyNode`
- 対象資産版: `ds.6`
- 操作見本: [Dependency Node](../../Design_System/Products/Standard/Components/DependencyNode/dependency_node.html)

## 概要と責務

依存の中の一つの項目を表します。

名称（2行まで）と、利用側が渡す補足（Identifier・状態など）を子として載せる。
関係線の強調、座標、配置・配線、後続の判定、項目間の移動は [Dependency](../CMP-000055/component_definition.md) が持ち、項目はグラフの知識を持たない。

<a id="k001"></a>
### K001 使い方と使い分け

Dependency の一つの項目を表示し、操作するときに使う。
大きさは置き場所（Dependency の配置）に合わせ、項目自身には幅を持たせない。

## 設計根拠

- [Container](../CMP-000061/component_definition.md) の Card（選べる）を一つの操作面として使う。選択・Hover・Pressed・Disabled・焦点の描画は Card に任せ、選択用の描画を複製しない。
- 固有の差は、未選択の後続の枠（選択マークの色の 65%、1px、印なし）と内側の間隔だけとする。
- 旧 Graph Node の責務を引き継ぐ。

## 適用条件・保証

- 後続の枠は通常の枠と二重に描かない。選択と重なったら Card の選択の表示を優先し、焦点はどちらにも重ねる。
- 状態の Badge は親から色を変えない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:219,work-graph:266）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　収まらない名前を、ブラウザー標準の吹き出しでなく Tooltip で示すようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第1版（候補）　選定案から独立抽出し、独自の押せる面を Container の Card（選べる）へ置き換えた（Node の枠・背景・文字・角丸・焦点の Token は撤去）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
Container へ渡す高さの伸縮を自身の Token にした。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
カードの属性を、部位 Card で受ける（旧 Container・Highlight）。
