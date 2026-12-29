# CMP-000067 Title Bar

成果物種別: 部品定義

- CMP ID: `CMP-000067`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TitleBar`
- 対象資産版: `ds.6`
- 操作見本: [Title Bar](../../Design_System/Products/Standard/Components/TitleBar/title_bar.html)

## 概要と責務

画面を移動しても使う対象の選択や共通操作を置きます。

画面上部の帯に、左の領域（leading）・右の領域（trailing）と、狭い幅での機能メニューの入口を配置する。
対象の切替（リポジトリ・作業先）・表示の設定（テーマ）・状況の表示（実行モニター）などの中身・値・処理は利用側が渡し、この部品は持たない。
どの幅を狭いとするかと、機能を選んだ後の遷移も利用側が決める。

<a id="k001"></a>
### K001 使い方と使い分け

Application が画面の上端に置く。

| 置くもの | 置き場所 |
|---|---|
| 画面を移動しても使う対象の選択・共通操作 | 左右の領域 |
| 狭い幅での機能の選択 | 先頭の機能メニューの入口。Function Bar に渡すのと同じ機能群から選ぶ |
| ブランドロゴ | ここには置かない（Function Bar が持つ） |

## 設計根拠

- 汎用の部品なので、製品固有の部品を名指しで前提にしない。
- Variant は Primary だけとし、狭い幅は Variant ではなく表示の条件（narrow）とする。
- 狭い幅の入口は Icon Button から Menu を開く形とし、値の選択の Select にはしない。
- 下端の境界（Border）は旧 App Shell の Seam から移し、帯の外観を親から指定しない。
- 高さは `size.bar-height` を Container.MinHeight として帯自身に付け、`.workspace` の変数を上書きしない。
- 狭い幅では横の余白と間隔を Base の段階（`Narrow.Gap`・`Narrow.PaddingInline`）へ詰める（D trial.27 の狭い幅の余白 4px に合わせた）。
- 画面の上端の帯という設計対象を引き継ぐため、旧 Top Bar（技術キー `Components/TopBar`）の ID を継承し、中身を利用側へ移した汎用の帯として改名した。

## 適用条件・保証

- 幅が足りないときは左の領域を縮め、中の部品（Select の Plain など）が自身で名称を省略する。右の領域と入口は残す。
- 入口の Menu は現在地を示し、現在地を押し直しても遷移しない。
- 入口に組み合わせる各部品の状態と焦点は、その部品に任せる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:23,review-desk:72,monitor:34）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　PAT-000006 の責務を再配置し、Top Bar から改名して左右の領域と狭い幅の機能メニューの入口を持つ汎用の帯にした。
技術キーを `Components/TopBar` から `Components/TitleBar` へ変えた（旧見本 `Components/TopBar/top_bar.html` の転送ページは置かない）。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
機能メニューの選択の処理を functions の onSelect にした（旧 select）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
