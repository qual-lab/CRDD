# CMP-000083 Scroll Bar

成果物種別: 部品定義

- CMP ID: `CMP-000083`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ScrollBar`
- 対象資産版: `ds.6`
- 操作見本: [Scroll Bar](../../Design_System/Products/Standard/Components/ScrollBar/scroll_bar.html)

## 概要と責務

スクロールできる内容の位置と量を示します。

標準のスクロールに見た目だけを与え、独自の DOM やドラッグを持たない。
方向と表示は Container が決める。

<a id="k001"></a>
### K001 使い方と使い分け

Container のスクロールする内容に使う。
Variant は Vertical・Horizontal で、Container の指定に従う。

| Container の指定 | 選べる値 |
|---|---|
| Scroll（方向） | None・Vertical・Horizontal・Both |
| Visibility（表示） | Auto・Always・Hidden。Hidden でもスクロールできる |

## 設計根拠

- Container は太さ、Track は色、Thumb は Default・Hover・Pressed の色と角丸を持つ。
- 標準テーマの選定案の値は、太さ 8px、Track は透明、Thumb は 18%・Hover 36% とする。Thumb の Pressed（56%）は新しく設計した。
- 太さはテーマにより 4px・6px になる。
- 製品の見た目は、製品の範囲（.system）の全域に付ける。Viewer の枠と、.system の中にある Visual Design の閲覧の道具（Variations の表・見本の枠）には及ぼさず、閲覧側が自身の細いバーを指定する。

## 適用条件・保証

- 無効の状態（Disabled）は持たない。
- 焦点は、スクロールする本文（Content）が受ける。
- 対応する環境では擬似要素、それ以外は標準の CSS（scrollbar-width・scrollbar-color）で描く。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （trial.css の製品内のスクロールバー）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　旧 Scroll Area（CMP-000065）の見た目と、共通の効果に直接書いていたスクロールバーの指定を独立させて発行し、閲覧の道具へ広げない適用範囲を定めた。
太さを試行の仮置きの値から、全テーマの型付きの定義（size.scroll-bar）へ移した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
個別の見た目は Container の部位 VerticalBar・HorizontalBar で渡す（旧 scrollBars）。
代替の表示（scrollbar-color）も同じ局所の変数を読む。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。
太さを Container の Width・Height で受ける（旧 Track）。
