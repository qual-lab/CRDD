# CMP-000068 Function Bar

成果物種別: 部品定義

- CMP ID: `CMP-000068`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/FunctionBar`
- 対象資産版: `ds.6`
- 操作見本: [Function Bar](../../Design_System/Components/FunctionBar/function_bar.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:15,layout.css:31）を照合。
PC の左端に全高で置く機能の帯。
上からロゴ（logo）、主要な機能（items）、下部の機能（secondary）とプロフィール（profile）を縦に並べる。
各項目は Icon Button の Navigation で、現在地の印・面と読み上げの現在地（aria-current）は Icon Button が持つ。
どれを現在地にするか・権限による可否・選んだ後の遷移は利用側が渡す。
狭い幅では Application がこの帯を外し、同じ機能群を Title Bar のメニューから選ぶ。
下部のナビゲーションは作らない。
展開版を先に作らない。
画面の左端の全高に置く機能の帯という設計対象を引き継ぐため、旧 Side Bar（技術キー `Components/SideBar`）の ID を継承して改名した。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 依存と適用条件

Variant は Primary だけ。
Token は Primary の Logo.Radius、Plane.Blur、Background.Color、Text.Color、Border.Color、Border.Width、Container.Width、Container.PaddingBlock。
Logo.Radius は左上のロゴの表示枠だけに付け、画像素材・プロフィールの Avatar・現在地の印には広げない。
右端の境界（Border）は旧 App Shell の Seam から移す。
幅は `size.rail-width` を Container.Width として帯自身に付け、`.workspace` の変数を上書きしない。
現在地の印・面は各項目の Icon Button（Navigation）の Token をそのまま使い、ここで上書きしない。
Relationships は、Application が左端の全高に置き、Title Bar の狭い幅の入口へ同じ機能群を渡す。
プロフィールの Avatar は利用側が渡す。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000006 の責務を再配置し、Side Bar から改名してロゴ・機能・下部の機能・プロフィールを受ける機能の帯にした。
技術キーを `Components/SideBar` から `Components/FunctionBar` へ変えた（旧見本 `Components/SideBar/side_bar.html` の転送ページは置かない）。
