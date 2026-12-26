# CMP-000085 Expansion Control

成果物種別: 部品定義

- CMP ID: `CMP-000085`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/ExpansionControl`
- 対象資産版: `ds.6`
- 操作見本: [Expansion Control](../../Design_System/Components/ExpansionControl/expansion_control.html)
- 素材キー: expand-all collapse-all
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:74,work-views:107）を照合。
開閉の操作の図柄と名前を一か所でそろえる汎用の部品。
Primary は「すべて展開」と「すべて折り畳み」の2つの Icon Button の組で、図柄は expand-all・collapse-all に固定し、名前もこの部品がそろえる。
Item は行ごとの開閉の図柄で、閉じているとき右（right）、開いているとき下（down）を向く。
どの項目を開閉するか（対象の集合）・押せるかどうか（canExpand・canCollapse）・押した後の処理は利用側が渡す。
押せないときは実際の無効にする。
Item では、開いているかどうかと開閉の処理を行（Tree Item・Accordion Item・Board Column・List の節）が持ち、この部品は図柄・向き・読み上げ名だけを持つ。
label と toggle を渡すと開閉の Icon Button（aria-expanded 付き）になり、渡さないときは行の操作に添える飾り（読み上げない）になる。
図柄は Icon の Small（20px）に固定する（行・見出しに組み込む図柄は Small、文字の並びの中に置く Link・Identifier だけ XSmall という利用者の判断による）。
組の読み上げ名（label）は利用側が渡す（例：「変更ファイルの開閉」）。
利用先ごとに並べていた2つの Icon Button の組（ソース管理の除外パターン、Timeline、Accordion の見本）をこの部品へ置き換えた。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 依存と適用条件

Variant は Primary と Item。
Token は Primary の Container.Gap（`space.tight-gap`）だけで、Item は Token を持たず、色は置き場所の行の文字色を受け継ぐ。
ボタンの寸法・状態・焦点は Icon Button の Token をそのまま使う。
Variations は Primary の状況（両方押せる・すべて展開済み・すべて折り畳み済み・対象なし）と Item の開閉状態を比べ、各ボタンの状態は Icon Button で確かめる。
Relationships は、Icon Button と Icon を構成部品とし、Tree Item・Accordion Item・Board Column・List と Timeline・ソース管理の画面が使う。
Diff Viewer の同じ組は別の担当の変更中のため置き換えていない。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　すべて展開・すべて折り畳みの組（Primary）と、行ごとの開閉の図柄（Item）として発行。
