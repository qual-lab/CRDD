# CMP-000086 Indicator

成果物種別: 部品定義

- CMP ID: `CMP-000086`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Indicator`
- 対象資産版: `ds.6`
- 操作見本: [Indicator](../../Design_System/Products/Standard/Components/Indicator/indicator.html)

## 概要と責務

他の要素に重ねて、確認が必要なことを小さな印で知らせます。

対象の角に印を重ね、印の意味を対象の説明として付ける。
見える文字で理由を示す場合は、利用側が対象の近くに置く。

<a id="k001"></a>
### K001 使い方と使い分け

他の要素（対象）に、確認が必要なこと（例：更新が必要）を知らせる印を重ねるときに使う。
Badge は文字を持つ流れの中の要素で、Indicator は他の要素に重ね、文字を持たず、操作を受けない。

| 選ぶもの | 選び方 |
|---|---|
| Variant | Primary だけ |
| 置き場所 | 左上（TopStart）を基本とし、右上（TopEnd）も選べる。Variant ではなく利用側が指定する |
| 種別 | Accent・Warning・Error（`data-meaning`）。意味上の種別で、状態として持つ |

部位名としての Indicator（Checkbox・Tabs・List Item・Tree Item・Card などの印）と、Base の Interactive.Indicator.Color とは別のもので、この部品に置き換えない。

## 設計根拠

- 廃止した Notice（CMP-000018）の用途の移行先として追加した。Notice の用途のうち「更新が必要」を、共通の更新ボタンに重ねる印と近くの理由の文字で受ける。
- Badge との上の違いから、Badge の Dot の Variant にはしない。
- Token は Primary の Mark.Fill（Accent・Warning・Error）、Mark.Width、Mark.Height、Mark.Radius、Ring.Fill、Ring.Width とする。
- Mark の寸法は、新しい `size.indicator-mark`（8px）と `size.indicator-mark-radius`（4px）を使う。
- Ring は置いた場所の面との境目を作り、`Base.Structural.Surface.Color` を使う。

## 適用条件・保証

- 印は操作を受けず（ポインターを通す）、操作の状態を持たない。
- 対象の大きさ・位置・Tab の順序を変えない。
- 常設の帯のように本文を上下に動かさない。
- 色だけに頼らないよう、印の意味（description）を対象の説明（aria-describedby）として読み上げる。
- show が false のときは、印も説明も付けない。
- 強制配色では、印を CanvasText で描く。
- 利用側は、説明を受け取れる一つの要素（例：Icon Button、共通の更新ボタン）を対象とし、子として渡す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 に対応する独立の部品はない。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　他の要素に重ねる印として発行。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
種別の入力を tone にした（旧 meaning）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、指定が根へ届くようにした。
