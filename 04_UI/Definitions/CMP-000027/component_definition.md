# CMP-000027 Date Field

成果物種別: 部品定義

- CMP ID: `CMP-000027`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/DateField`
- 対象資産版: `ds.6`
- 操作見本: [Date Field](../../Design_System/Products/Standard/Components/DateField/date_field.html)

## 概要と責務

日付や日時を指定します。
時刻が必要な場合は地域も確認します。

カレンダーと入力形式はブラウザー標準とする。
自分の幅は持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Date | 日付だけを指定する |
| DateTime | 時刻を含む日時を指定する。地域を明示する |

月日入力と日時を無理に同じ形式にしない。

## 設計根拠

- 値の形式（日付だけか時刻を含むか）が Variant で決まる。
- 外観の Token は共有し、DateTime が Date の値を参照する。

## 適用条件・保証

- 未設定、min・max、Focus を扱う。
- 状態は Default・ReadOnly・Disabled・Invalid の四つとし、読取専用・無効・Invalid の扱いは Text Field と同じにする。
- 読取専用のときは、ブラウザーがカレンダーの図柄を出さない。
- カレンダーの図柄から開く一覧はブラウザーが描くため、開閉状態を持たない。
- DateTime は地域を見出しに併記し、Form Field の中では入力欄の下に示して `aria-describedby` に加える。
- Form Field の中では入力欄が部品の根を兼ね、大きさは Container だけで決める（Input の寸法は使わない）。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:274,work-desk:242）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

カレンダーの開閉は、Variations では固定しない。

## 履歴

第2版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
Form Field の中では入力欄が部品の根を兼ね、大きさは部品自身の Container だけで決める。

第1版（候補）　選定版D trial.27 の構成要素を再分析して発行。
