# CMP-000086 Indicator

成果物種別: 部品定義

- CMP ID: `CMP-000086`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Indicator`
- 対象資産版: `ds.6`
- 操作見本: [Indicator](../../Design_System/Components/Indicator/indicator.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 に対応する独立の部品はなく、廃止した Notice（CMP-000018）の用途の移行先として追加した。
他の要素（対象）の角に重ねる小さな印で、確認が必要なこと（例：更新が必要）を知らせる。
置き場所は左上（TopStart）を基本とし、右上（TopEnd）も選べる。
印は操作を受けず（ポインターを通す）、対象の大きさ・位置・Tab の順序を変えない。
常設の帯のように本文を上下に動かさない。
色だけに頼らないよう、印の意味（description）を対象の説明（aria-describedby）として読み上げる。
見える文字で理由を示す場合は、利用側が対象の近くに置く。
show が false のときは印も説明も付けない。
対象は説明を受け取れる一つの要素にする（例：Icon Button）。
Badge の Dot の Variant にしない。
Badge は文字を持つ流れの中の要素で、Indicator は他の要素に重ね、文字を持たず、操作を受けないためである。
部位名としての Indicator（Checkbox・Tabs・List Item・Tree Item・Card などの印）と、Base の Interactive.Indicator.Color とは別のもので、この部品に置き換えない。
Notice の用途のうち「更新が必要」を、共通の更新ボタンに重ねる印と近くの理由の文字で受ける。
個別採用と本体移植は未決。

## 構成部品

なし

## 依存と適用条件

Variant は Primary だけで、状態は意味上の種別（Accent・Warning・Error、`data-meaning`）。
操作の状態は持たない（印は操作を受けない）。
置き場所（TopStart・TopEnd）は Variant ではなく利用側の指定とする。
Token は Primary の Mark.Color（Accent・Warning・Error）、Mark.Width、Mark.Height、Mark.Radius、Ring.Color、Ring.Width。
Mark の寸法は新しい `size.indicator-mark`（8px）と `size.indicator-mark-radius`（4px）を使う。
Ring は置いた場所の面との境目を作り、`Base.Structural.Surface.Color` を使う。
強制配色では印を CanvasText で描く。
Relationships は、構成部品を持たず、利用側が対象（例：共通の更新ボタン）を子として渡す。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　他の要素に重ねる印として発行。
