# UDC-000001 Execution Monitor

成果物種別: 部品定義

- UDC ID: `UDC-000001`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000076](../CMP-000076/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/ExecutionMonitor`
- 対象資産版: `ds.6`
- 操作見本: [Execution Monitor](../../Design_System/Products/Workbench/Components/ExecutionMonitor/execution_monitor.html)

## 概要と責務

進行中の処理と判断が必要な作業を見渡します。

実行中・判断待ちの件数を帯に示す入口と、作業領域ごとの実行の一覧を持つ。
一覧の取得・閲覧の権限・行の行き先の決定は、利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

Title Bar に置き、進行中の処理と判断が必要な作業を見渡すときに使う。
Variant は Primary のみとする。

| 場面 | 示し方 |
|---|---|
| 閉じているとき | 件数を図柄と区切り線で並べ、Tooltip に現在の作業領域の状況とリポジトリ全体の件数を示す |
| PC で開くとき | Popover |
| 狭い幅で開くとき | 全面の Dialog |

## 設計根拠

- 一覧はリポジトリ単位で受け取り、現在の作業領域を先頭に、作業領域ごとの List の Section で示す。
- 行は List Item で組み、現在の印・Task 名・状態・試行 ID・AI・段階・経過時間・Chevron を置く。

## 適用条件・保証

- 閉じる操作・Esc・外側の操作・ブラウザーの戻るで閉じる。
- 閉じると焦点を入口へ戻し、元の画面の選択とスクロールを変えない。
- 選んだ行は、作業領域・Task・試行を区別して利用側へ渡す。
- 取得中・取得不能・閲覧範囲外は 0 件として描かない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （monitor:21,monitor:34,monitor:71）を照合。
見本は行き先の画面へ未接続。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、Title Bar の入口・PC の Popover・狭い幅の全面の Dialog・List Item の行で作り直した。
構成部品から Menu・Menu Item を外し、配置先の親からの規則を撤去した。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
開く処理を onOpen にした（旧 open）。
件数の間の区切り線の長さを自身の Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
区切り線の属性を、Divider と同じ Separator.Container で受ける（旧 Separator.HeightMode）。
二か所以上に置く構成部品の属性を、置いた場所ごとの部位で受ける。
狭い幅の全面表示の履歴と焦点は Dialog が受け持ち、この部品は開閉と行き先の通知だけを持つ。
