# CMP-000027 Date Field

成果物種別: 部品定義

- CMP ID: `CMP-000027`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/DateField`
- 対象資産版: `ds.6`
- 操作見本: [Date Field](../../Design_System/Components/DateField/date_field.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:274,work-desk:242）を照合。日付／日時、未設定、Invalid、無効。月日入力と日時を無理に同じ形式にしない。個別採用と本体移植は未決。
Variant は Date（日付）と DateTime（日時）の二つとし、外観の Token は共有して DateTime が Date の値を参照する。
DateTime は地域を見出しに併記し（Form Field の中では入力欄の下に示して `aria-describedby` に加える）、値の形式（日付だけか時刻を含むか）が Variant で決まる。
カレンダーの図柄から開く一覧はブラウザーが描くため、開閉状態を持たず、Variations では固定しない。
状態は Default・ReadOnly・Disabled・Invalid の四つとし、読取専用・無効・Invalid の扱いは Text Field と同じにする。
読取専用のときはブラウザーがカレンダーの図柄を出さない。
入力欄は自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。

第1版（候補）　選定版D trial.27 の構成要素を再分析して発行。
