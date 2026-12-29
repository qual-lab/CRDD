# UDC-000007 Work Dependency Item

成果物種別: 部品定義

- UDC ID: `UDC-000007`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000084](../CMP-000084/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/WorkDependencyItem`
- 対象資産版: `ds.6`
- 操作見本: [Work Dependency Item](../../Design_System/Products/Workbench/Components/WorkDependencyItem/work_dependency_item.html)

## 概要と責務

依存関係の表示のまとまり（目標など）の見出しを、名称・状態・件数・判断待ちの印で示します。

依存関係の表示のまとまり（Milestone・Objective）の見出しを、Tree Item の Base の中で組み立てる Custom 部品。
開いたときの依存の図は持たず、利用側が行の下に置く。
遷移・判定を持たない。

<a id="k001"></a>
### K001 使い方と使い分け

依存関係の表示で、Milestone と Objective のまとまりの見出しに使う。
Milestone ＞ Objective のまとまり ＞ Dependency の順に置く。
Group の Variant と Accordion は使わない。

## 設計根拠

- Identifier・名称・状態（Badge の Dot）・進み具合（Progress Bar）・件数・判断待ちの印の順に並べる。
- 進み具合は見出しを出さず、棒と値だけを示す（見出しは読み上げの名前に使う）。
- 進み具合の値は「完了数 / 全体の数 単位」（例：3 / 6 タスク）で件数を兼ね、進み具合がない・算出できないときだけ件数を出す。

## 適用条件・保証

- 見出しの選択と開閉は Tree Item が分け、閉じた見出しの中に選択があるときは印を残す。
- 閉じた見出しでも進み具合・件数・状態を読め、幅が足りないときは名称を省略して右の並びを次の行へ送る。
- 進み具合の値は利用側が渡し、算出できないときは 0% にせず「未算出」と示す。
- 文言と状態の意味は利用側が渡す。
- 依存の各図の位置と倍率は、利用側が保つ。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:102,work-graph:123）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　依存関係の表示のまとまりの見出しとして発行し、見出しに Progress Bar の進み具合を加えた。
進み具合の棒の長さと数値の幅を Progress Bar の公開入力 appearance（Track.MinWidth・Value.MinWidth）で渡す。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
進み具合の属性を、部位 Progress で受ける（旧 ProgressValue・ProgressTrack）。
