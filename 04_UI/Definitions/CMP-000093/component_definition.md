# CMP-000093 Application

成果物種別: 部品定義

- CMP ID: `CMP-000093`
- 定義版: 4
- 状態: 発行済み・内容未承認
- 旧 ID: [PAT-000006](../PAT-000006/pattern_definition.md)
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Application`
- 対象資産版: `ds.6`
- 操作見本: [Application](../../Design_System/Products/Standard/Components/Application/application.html)

## 概要と責務

画面の外枠として、機能の移動先と共通操作の帯と主領域を配置します。

配置と狭い幅の切替だけを持つ。
画面名・権限・業務データ・遷移の判定・行き先・幅の閾値と、見出し・条件・ペインの組立は持たず、利用側が渡す。
主領域の中身は [Main Content](../CMP-000094/component_definition.md) で画面が組む。

<a id="k001"></a>
### K001 使い方と使い分け

どの製品にも共通する骨組みだけが要るときは Base、Title Bar・Function Bar・ロゴ・狭い幅の機能メニューまで組み立てるときは Workbench を選ぶ。

<a id="base"></a>
### Application / Base

- 横の帯は左端の全高、上の帯は残りの幅の上端、主領域は残りの全体に広げる。
- 画面全体は送らず、領域ごとに送る。
- 狭い幅（narrow）では横の帯を外し、上の帯を全幅にする。
- 画面を替えても残す表示は、共通の差し込み先（common）へ渡せる。渡さなければ領域を作らない。何を出すかは利用側が決める。
- 共通の差し込み先は下端に重ねる。画面の下に固定した操作の行（[Container](../CMP-000061/component_definition.md) の下部と、keepClear を渡した [Frame](../CMP-000091/component_definition.md)）があれば、そのすぐ上に置き、行の高さや有無が変わると追従する。
- 差し込んだものの大きさだけを占め、その外側では、下の操作をそのまま押せる。
- 上の帯と、焦点のある操作・入力欄も隠さない。一覧や差分のように中を送れる枠に焦点があるときは、枠の一部が隠れることがある。
- 空いた所がない低い画面では、焦点のある要素を先に避け、固定した操作への重なりが最も小さい所に置く。

<a id="workbench"></a>
### Application / Workbench

- 配置・主領域の余白・狭い幅の切替は Base から受け継ぎ、複製しない。
- 利用側は Title Bar の中身（titleBarContent：leading・trailing）と機能の一覧（functionBarContent：items・secondary・profile・onSelect）を渡す。上の帯に Title Bar、横の帯に Function Bar と現在のブランドのロゴを組み立てる。
- 狭い幅では Function Bar とロゴを外し、同じ一覧（機能・管理・本人の入口、現在地、可否、選択の処理）を Title Bar のメニューから選ぶ。ロゴは Title Bar へ移さず、二重に表示しない。

## 設計根拠

- 二つの Variant は同じ関数（Application）の variant で選び、別の部品や継承にしない。
- アプリの共通枠は、Application / Base → Application / Workbench → 製品の UI 定義 → SCR の順に段階づける。製品固有の共通枠（リポジトリ・作業領域の選択、外観、実行モニター、機能一覧、プロフィール）は UI 定義が持つ。
- 旧版が内蔵していた機能の Tabs・作業先の Select・更新・詳細の開閉・別タブ・一覧と詳細の分割は利用側（SCR）へ移した。

## 適用条件・保証

- 狭い幅の判定（narrow）は利用側が決めて渡す。
- Base と Workbench の入力は型で分ける。Base に titleBarContent・functionBarContent、Workbench に titleBar・functionBar を渡すと型の検査で拒む。
- 自身の Token は主領域の余白（Main.PaddingBlock・Main.PaddingInline）だけとする。各バーの境界は Title Bar・Function Bar の Border が持ち、親から子の外観を指定しない。
- 格子は Function Bar の幅と Title Bar の高さを各バーの寸法から決め（auto）、`.workspace` の変数を上書きしない。
- 画面の領域を示す class 名（zone-top・zone-side・zone-main）は、共通設計の見本の領域表示が参照するため維持する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （共通枠。ログインは外）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第4版（候補）　画面を替えても残る表示の差し込み先（common）を加えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/messages-and-transitions.md)）。
共通の差し込み先が、下に固定した操作の行を覆わないようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/messages-and-transitions.md#notice-place)）。
Workbench が利用側の中身（titleBarContent・functionBarContent）から Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる形にし、Base と Workbench の入力を型で分けた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#workbench-frame)）。
PAT-000006 から移し、技術キーを `Patterns/Application` から `Components/Application` に変えた。設計の内容は変えていない。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
Workbench の機能の選択の処理を functionBarContent の onSelect にした（旧 select）。
責務を再配置し、配置と狭い幅の切替だけを持つ外枠にした。
画面名・作業先・更新・詳細の開閉・別タブ・分割の内蔵を利用側へ移し、各バーの境界（Seam）を Title Bar・Function Bar へ移した。
名称を App Shell から Application に変え（技術キー `Patterns/AppShell` → `Patterns/Application`）、Variant を Base・Workbench に分けた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第3版（候補）　共通枠の対象選択・機能移動・主領域を組み立て、完成例と構造の対応を確認できるようにした。

第2版（候補）　構成部品の改版に追従。
利用目的と確定条件は維持する。

第1版（候補）　選定版D trial.27 の構成要素を再分析して発行。
