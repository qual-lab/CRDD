# CMP-000085 Expansion Control

成果物種別: 部品定義

- CMP ID: `CMP-000085`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ExpansionControl`
- 対象資産版: `ds.6`
- 操作見本: [Expansion Control](../../Design_System/Products/Standard/Components/ExpansionControl/expansion_control.html)

## 概要と責務

項目をまとめて開閉する組と、行ごとに開閉する図柄をそろえます。

開閉の操作の図柄と名前を一か所でそろえる汎用の部品。
どの項目を開閉するか（対象の集合）・押せるかどうか（canExpand・canCollapse）・押した後の処理は、利用側が渡す。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 使う場面 | この部品が持つもの |
|---|---|---|
| Primary | 項目をまとめて開閉する | 「すべて展開」と「すべて折り畳み」の2つの Icon Button の組。図柄は expand-all・collapse-all に固定し、名前もそろえる |
| Item | 行ごとに開閉する | 図柄・向き・読み上げ名だけ。閉じているとき右（right）、開いているとき下（down）を向く |

Item は、渡すものによって役割が変わる。

| label と onToggle | 役割 |
|---|---|
| 渡す | 開閉の Icon Button（aria-expanded 付き） |
| 渡さない | 行の操作に添える飾り（読み上げない） |

## 設計根拠

- 図柄は Icon の Small（20px）に固定する。行・見出しに組み込む図柄は Small、文字の並びの中に置く Link・Identifier だけ XSmall という利用者の判断による。
- 自身の Token は Primary の Container.Gap（`space.tight-gap`）だけとする。Item は自身の値を持たず、色は置き場所の行の文字色を受け継ぐ。
- 寸法と構成部品の属性は、Primary・Item とも継承と部位の ID で受ける。
- ボタンの寸法・状態・焦点は、Icon Button の Token をそのまま使う。
- 利用先ごとに並べていた2つの Icon Button の組を、この部品へ置き換えた。

## 適用条件・保証

- 押せないときは実際の無効にする。
- 組の読み上げ名（label）は利用側が渡す（例：「変更ファイルの開閉」）。
- Item の開閉の状態と処理は、行（Tree Item・Accordion Item・Board Column・List の節）が持つ。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:74,work-views:107）を照合。
Diff Viewer の同じ組は、別の担当の変更中のため置き換えていない。
Variations は Primary の状況（両方押せる・すべて展開済み・すべて折り畳み済み・対象なし）と Item の開閉状態を比べ、各ボタンの状態は Icon Button で確かめる。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

この部品へ置き換えた組は、ソース管理の除外パターン、Timeline、Accordion の見本にあったもの。

## 履歴

第1版（候補）　すべて展開・すべて折り畳みの組（Primary）と、行ごとの開閉の図柄（Item）として発行。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
処理を onExpand・onCollapse・onToggle にした（旧 expand・collapse・toggle）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
行の中の開閉に使う Item を加えた。
Item のボタンの大きさは、部品自身の Container だけで指定する。
