# CMP-000067 Title Bar

成果物種別: 部品定義

- CMP ID: `CMP-000067`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/TitleBar`
- 対象資産版: `ds.6`
- 操作見本: [Title Bar](../../Design_System/Components/TitleBar/title_bar.html)
- 素材キー: menu
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:23,review-desk:72,monitor:34）を照合。
画面上部の帯で、左の領域（leading）と右の領域（trailing）と、狭い幅での機能メニューの入口を配置する汎用部品。
対象の切替・表示の設定・状況の表示などの中身・値・処理は利用側が渡し、この部品は持たない（汎用の部品なので、製品固有の部品を名指しで前提にしない）。
狭い幅の入口は Icon Button から Menu を開き、Function Bar に渡すのと同じ機能群から選ぶ（値の選択の Select にはしない）。
入口の Menu は現在地を示し、現在地を押し直しても遷移しない。
どの幅を狭いとするか・選んだ後の遷移は利用側が決める。
幅が足りないときは左の領域を縮め、中の部品（Select の Plain など）が自身で名称を省略し、右の領域と入口を残す。
ブランドロゴは置かない（Function Bar が持つ）。
画面の上端の帯という設計対象を引き継ぐため、旧 Top Bar（技術キー `Components/TopBar`）の ID を継承し、中身を利用側へ移した汎用の帯として改名した。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000043](../CMP-000043/component_definition.md) 第1版
- [CMP-000044](../CMP-000044/component_definition.md) 第1版
- [CMP-000089](../CMP-000089/component_definition.md) 第1版

## 依存と適用条件

Variant は Primary だけで、狭い幅は Variant ではなく表示の条件（narrow）とする。
Token は Primary の Plane.Blur、Background.Color、Text.Color、Text.FontSize、Border.Color、Border.Width、Container.MinHeight、Container.PaddingInline。
下端の境界（Border）は旧 App Shell の Seam から移し、帯の外観を親から指定しない。
高さは `size.bar-height` を Container.MinHeight として帯自身に付け、`.workspace` の変数を上書きしない。
狭い幅では横の余白と間隔を Base の段階（`--band-gap`）へ詰める（D trial.27 の狭い幅の余白 4px に合わせた）。
Relationships は、Application が上端に置き、Function Bar と同じ機能群を入口の Menu に渡す。
入口は Popover・Icon Button・Icon・Menu・Menu Item を組み合わせ、各部品の状態と焦点はその部品に任せる。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　PAT-000006 の責務を再配置し、Top Bar から改名して左右の領域と狭い幅の機能メニューの入口を持つ汎用の帯にした。
技術キーを `Components/TopBar` から `Components/TitleBar` へ変えた（旧見本 `Components/TopBar/top_bar.html` の転送ページは置かない）。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。