# CMP-000022 Text Area

成果物種別: 部品定義

- CMP ID: `CMP-000022`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TextArea`
- 対象資産版: `ds.6`
- 操作見本: [Text Area](../../Design_System/Products/Standard/Components/TextArea/text_area.html)

## 概要と責務

段落を含む文章やメモを編集します。

下書き管理は外側が持つ。
自分の幅は持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

<a id="k001"></a>
### K001 使い方と使い分け

段落を含む文章やメモを編集する場面で、単独でも Form Field の中でも使う。
設定の JSON などコードを書く欄は、`code` で等幅の書体にする。

## 設計根拠

高さは標準操作高（単行の操作高）に固定せず、行数（rows、既定3行）と最小高から始めて、利用者が縦にだけ伸縮できる。

## 適用条件・保証

- 未保存、読取専用、選択位置の復帰を扱う。
- 読取専用・無効・Invalid の扱いは Text Field と同じにする。
- 書体は Text（本文または等幅）が決める。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:411,topic-desk:217）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第2版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 set）。
渡した属性で class・style を置き換えられない。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、4つの方式がすべて入力欄へ届く。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
