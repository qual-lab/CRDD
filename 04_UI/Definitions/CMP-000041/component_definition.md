# CMP-000041 Radio Button

成果物種別: 部品定義

- CMP ID: `CMP-000041`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/RadioButton`
- 対象資産版: `ds.6`
- 操作見本: [Radio Button](../../Design_System/Products/Standard/Components/RadioButton/radio_button.html)

## 概要と責務

一つだけ選べる候補の選択状態を表します。

単一項目の選択・非選択、無効、Focus を持つ。

<a id="k001"></a>
### K001 使い方と使い分け

一つだけ選べる候補の、一つの項目に使う。
説明文は、ある場合とない場合がある。
単独で並べる場合も、選択肢ごとに同じ `name` を共有する範囲を利用側が決める。

## 設計根拠

- 入力の働きはブラウザー標準のまま使い、印の枠・面・点は定義で描く。
- 項目単位の背景・不透明度・焦点の Token は Radio Group から移し、余白と間隔は Radio Button に新設した。
- 行の最小の高さは標準操作高（PC 36px、タッチ環境 44px）とする。印は 16px のまま、長いラベルや説明では行を伸ばす。

## 適用条件・保証

- 選択はネイティブの checked で示す。
- 名前は label の文だけとし、説明は別の id で `aria-describedby` に入れて名前に混ぜない。
- 値の誤りは、まとまりの側（[Radio Group](../CMP-000026/component_definition.md)）が枠と文で示す。個々の印は、誤りの見た目を持たない。
- 単独で到達できる選択していない Radio Button は、焦点を受けてよい。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:605）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

Variations は選択状態 OFF・ON と Default・Hover・Disabled を比較する。

## 履歴

第1版への追加（候補）　印を定義で描くようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　CMP-000026 の責務を再配置。
