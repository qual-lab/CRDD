# CMP-000060 State View

成果物種別: 部品定義

- CMP ID: `CMP-000060`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/StateView`
- 対象資産版: `ds.6`
- 操作見本: [State View](../../Design_System/Components/StateView/state_view.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:774,work-views:135,source-views:29）を照合。
内容を表示できない理由を、その領域の中で伝える公開部品で、Collections に置く。
状態は Empty（データなし）・NoResults（絞り込みで0件）・Unselected（未選択）・Loading（読込中）・Failure（取得失敗）・Denied（権限なし）・Offline（オフライン）の7つ。
文言（Message）は必須、説明（Description）・図柄（Icon）・操作（Action）は任意とする。
状態の名前を見出しとして自動で出さず、文言と重複させない。
選定案に合わせ、弱い文字色の13px、余白16px、間隔8px、背景と枠なし、中央寄せとし、操作は必要なときだけ置く。
余白は State View 自身の値で持ち、狭い幅でも16pxを保つ。
変化を通知するのは Loading・NoResults（status）と Failure（alert）だけとし、ほかの状態は通知しない。
Primary と別に Inline の Variant は設けず、置き場所の広さは利用側の領域が決める。
どの状態で出すか、文言、操作の有無は利用側が決める。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版　CMP-000018 の責務を再配置。
