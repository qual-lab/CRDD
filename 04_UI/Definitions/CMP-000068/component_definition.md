# CMP-000068 Function Bar

成果物種別: 部品定義

- CMP ID: `CMP-000068`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/FunctionBar`
- 対象資産版: `ds.6`
- 操作見本: [Function Bar](../../Design_System/Products/Standard/Components/FunctionBar/function_bar.html)

## 概要と責務

主要機能を常に同じ場所から開けるようにします。

PC の左端に全高で置く機能の帯に、上からロゴ（logo）、主要な機能（items）、下部の機能（secondary）、プロフィール（profile）を縦に並べる。
どれを現在地にするか・権限による可否・選んだ後の遷移と、プロフィールの Avatar は利用側が渡す。

<a id="k001"></a>
### K001 使い方と使い分け

| 幅 | 機能の選び方 |
|---|---|
| PC | Application が左端の全高に置くこの帯から選ぶ |
| 狭い幅 | Application がこの帯を外し、同じ機能群を Title Bar のメニューから選ぶ |

- 下部のナビゲーションは作らない。
- 展開版を先に作らない。

## 設計根拠

- Variant は Primary だけとする。
- 各項目は Icon Button の Navigation とし、現在地の印・面はその Token をそのまま使って、ここで上書きしない。
- Logo.Radius は左上のロゴの表示枠だけに付け、画像素材・プロフィールの Avatar・現在地の印には広げない。
- 右端の境界（Border）は旧 App Shell の Seam から移す。
- 幅は `size.rail-width` を Container.Width として帯自身に付け、`.workspace` の変数を上書きしない。
- 画面の左端の全高に置く機能の帯という設計対象を引き継ぐため、旧 Side Bar（技術キー `Components/SideBar`）の ID を継承して改名した。

## 適用条件・保証

現在地の印・面と、読み上げの現在地（aria-current）は、各項目の Icon Button が持つ。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:15,layout.css:31）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　PAT-000006 の責務を再配置し、Side Bar から改名してロゴ・機能・下部の機能・プロフィールを受ける機能の帯にした。
技術キーを `Components/SideBar` から `Components/FunctionBar` へ変えた（旧見本 `Components/SideBar/side_bar.html` の転送ページは置かない）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
