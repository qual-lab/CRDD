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

日付、時刻、日時を指定します。
時刻が必要な場合は地域も確認します。

文字での直接の入力と、選ぶ面を開いて選ぶ操作の両方を受ける。
選ぶ面は、[Calendar](../CMP-000101/component_definition.md)と[Time Picker](../CMP-000102/component_definition.md)を置いて組み立てる。
自分の幅は持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Date | 日付だけを指定する |
| Time | 時刻だけを指定する |
| DateTime | 日付と時刻を一緒に指定する。地域を明示する |

月日入力と日時を無理に同じ形式にしない。

## 設計根拠

- 値の形式は Variant で決まる。Date は `YYYY-MM-DD`、Time は `HH:mm`、DateTime は `YYYY-MM-DDTHH:mm` とする。
- 外観の Token は共有し、Time と DateTime が Date の値を参照する。
- 日付は選ぶと決まり、面を閉じる。選んでいる日をもう一度押しても閉じる。時刻と日時は、途中の値を誤って知らせないように「確定」で決める。
- 日付と時刻は、地域を足さずに文字のまま扱う。時差を黙って変えない。

## 適用条件・保証

- 未設定、min・max、Focus を扱う。
- 状態は Default・ReadOnly・Disabled・Invalid の四つとし、読取専用・無効・Invalid の扱いは Text Field と同じにする。
- 読取専用と無効のときは、選ぶ面を開けない。
- 選ぶ面は、広い幅では入力欄に付く面、狭い幅では画面に重ねる表示とする。
- 通知は、値が決まったときに一度だけ出す。書きかけ、選びかけ、同じ値では出さない。
- 「キャンセル」、Esc、面の外を押す操作は、選びかけの値を捨てる。閉じると、開く前の所へ焦点が戻る。
- 開いている間に値がほかから替わると、選びかけを捨て、新しい値から始め直す。
- 選ぶ面の時刻欄が書きかけか読めない間は、「確定」を押せない。
- 「クリア」は、必須でなく、値があるときだけ示す。
- 直接の入力は、全角・`/`・区切りのない数字・1桁の月日と時も受け、欄を離れたときにそろえる。
- 読めない文字、実在しない日時、`min`・`max` の外の値は決めず、元の値へ戻して、そのことを文で示す。近い値へは直さない。
- 日時の `min`・`max` は、日付と時刻を合わせて比べる。日付を替えて時刻が範囲の外になると、そのまま示して「確定」を押せなくする。
- `minuteStep` は、時刻の一覧に並べる分の間隔である。直接の入力と、渡された値は制限しない。
- DateTime は地域を見出しに併記し、Form Field の中では入力欄の下に示して `aria-describedby` に加える。
- Form Field の中では入力欄が部品の根を兼ね、大きさは Container だけで決める（Input の寸法は使わない）。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:274,work-desk:242）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

開いた姿は、`pinned` で入力欄の下に重ねたまま置いた見本で比べる。

## 履歴

第2版への追加（候補）　ブラウザー標準の選ぶ画面をやめ、Calendar と Time Picker で組み立て、Time を加えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第2版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
Form Field の中では入力欄が部品の根を兼ね、大きさは部品自身の Container だけで決める。

第1版（候補）　選定版D trial.27 の構成要素を再分析して発行。
