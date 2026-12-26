# CMP-000083 Scroll Bar

成果物種別: 部品定義

- CMP ID: `CMP-000083`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ScrollBar`
- 対象資産版: `ds.6`
- 操作見本: [Scroll Bar](../../Design_System/Components/ScrollBar/scroll_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （trial.css の製品内のスクロールバー）を照合。
スクロールできる内容の位置と量を示す。
標準のスクロールだけを使い、独自の DOM やドラッグを持たない。
Container の Scroll（None・Vertical・Horizontal・Both）と表示（Auto・Always・Hidden）で使う。
Track の太さと色、Thumb の Default・Hover・Pressed と角丸を持つ。
標準テーマの選定案の値は太さ 8px、Track は透明、Thumb は 18%・Hover 36% で、Pressed は新しく設計した（56%）。
太さはテーマにより 4px・6px になる。
Disabled は持たず、焦点は Content が受ける。
対応する環境では擬似要素、それ以外は標準の CSS（scrollbar-width・scrollbar-color）で描く。
適用範囲は製品の範囲（.system）の中だけで、Viewer の枠には及ばない。
製品の見た目は .system の全域に付け、.system の中にある Visual Design の閲覧の道具（Variations の表・見本の枠）には漏らさず、閲覧側が自身の細いバーを指定する。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　旧 Scroll Area（CMP-000065）の見た目と、共通の効果に直接書いていたスクロールバーの指定を独立させて発行し、閲覧の道具へ広げない適用範囲を定めた。
太さを試行の仮置きの値から、全テーマの型付きの定義（size.scroll-bar）へ移した。
