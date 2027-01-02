# CMP-000060 State View

成果物種別: 部品定義

- CMP ID: `CMP-000060`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/StateView`
- 対象資産版: `ds.6`
- 操作見本: [State View](../../Design_System/Products/Standard/Components/StateView/state_view.html)

## 概要と責務

情報が表示されない理由を利用者に伝えます。

どの状態で出すか、文言、操作の有無は利用側が決める。

<a id="k001"></a>
### K001 使い方と使い分け

内容を表示できない理由を、その領域の中で伝えるときに使う。

| 状態 | 場面 |
|---|---|
| Empty | データなし |
| NoResults | 絞り込みで0件 |
| Unselected | 未選択 |
| Loading | 読込中 |
| Failure | 取得失敗 |
| Denied | 権限なし |
| Offline | オフライン |

- Collection の0件は、各 Collection の本文の位置に置き、見出し・絞り込み・操作は残す。
- 折り畳みは0件ではない。
- 文言（Message）は必須、説明（Description）・図柄（Icon）・操作（Action）は任意。操作は必要なときだけ置く。

## 設計根拠

- 公開部品として Collections に置く。
- 状態の名前を見出しとして自動で出さず、文言と重複させない。
- 状態ごとに色・図柄を足さない。
- 選定案に合わせ、補足の文字色（Secondary）の13px、余白16px、間隔8px、背景と枠なし、中央寄せとする。
- Primary と別に Inline の Variant は設けず、置き場所の広さは利用側の領域が決める。

## 適用条件・保証

- 変化を通知するのは Loading・NoResults（status）と Failure（alert）だけとし、ほかの状態は通知しない。
- 焦点は中の操作が持つ。
- 余白は State View 自身の値で持ち、狭い幅でも16pxを保つ。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:774,work-views:135,source-views:29）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　CMP-000018 の責務を再配置。
