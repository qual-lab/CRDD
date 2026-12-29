# CMP-000084 Work Dependency Item

成果物種別: 部品定義

- CMP ID: `CMP-000084`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [UDC-000007](../UDC-000007/component_definition.md)
- 移行の理由: Workbenchだけで使うため、製品固有の部品へ移した。
- 技術キー: `Components/WorkDependencyItem`
- 対象資産版: `ds.6`
- 操作見本: [Work Dependency Item](../../Design_System/Products/Workbench/Components/WorkDependencyItem/work_dependency_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:102,work-graph:123）を照合。
依存関係の表示のまとまり（Milestone・Objective）の見出しを組み立てる Custom 部品。
Tree Item の Base の中に置き、Identifier・名称・状態・進み具合（Progress Bar）・判断待ちの印の順に並べる。
進み具合は見出しを出さず棒と値だけを示す（見出しは読み上げの名前に使う）。
進み具合の値は「完了数 / 全体の数 単位」（例：3 / 6 タスク）で件数を兼ね、進み具合がない・算出できないときだけ件数を出す。
進み具合の値は利用側が渡し、算出できないときは 0% にせず「未算出」と示す。
閉じた見出しでも進み具合・件数・状態を読め、幅が足りないときは名称を省略して右の並びを次の行へ送る。
Milestone ＞ Objective のまとまり ＞ Dependency の順に置き、Group の Variant と Accordion は使わない。
見出しの選択と開閉は Tree Item が分け、閉じた見出しの中に選択があるときは印を残す。
開いたときの依存の図は利用側が行の下に置き、各図の位置と倍率を利用側が保つ。
文言と状態の意味は利用側が渡す。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000015](../CMP-000015/component_definition.md) 第2版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000036](../CMP-000036/component_definition.md) 第1版
- [CMP-000017](../CMP-000017/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　依存関係の表示のまとまりの見出しとして発行し、見出しに Progress Bar の進み具合を加えた。
進み具合の棒の長さと数値の幅を Progress Bar の公開入力 appearance（Track.MinWidth・Value.MinWidth）で渡す。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
進み具合の属性を、部位 Progress で受ける（旧 ProgressValue・ProgressTrack）。
