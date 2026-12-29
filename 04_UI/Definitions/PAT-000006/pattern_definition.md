# PAT-000006 Application

成果物種別: パターン定義

- PAT ID: `PAT-000006`
- 定義版: 4
- 状態: 廃止・移行済み
- 後継: [CMP-000093](../CMP-000093/component_definition.md)
- 移行の理由: 組合せ（PAT）の種別をやめ、共通の部品（CMP）へ統合した。
- 技術キー: `Patterns/Application`
- 対象資産版: `ds.6`
- 操作見本: [Application](../../Design_System/Products/Standard/Components/Application/application.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （共通枠。ログインは外）を照合。
画面の外枠の方式で、どの製品にも共通する骨組みを持つ Base と、Base の配置を使って Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる Workbench を Variant として持つ。
二つの Variant は同じ関数（Application）の variant で選び、別の PAT や継承にしない。
アプリの共通枠は、Application / Base → Application / Workbench → 製品の UI 定義 → SCR の順に段階づける。
製品固有の共通枠（リポジトリ・作業領域の選択、外観、実行モニター、機能一覧、プロフィール）は UI 定義が持ち、主領域の中身は [Main Content](../PAT-000015/pattern_definition.md) で SCR が組む。
画面名・権限・業務データ・遷移の判定は持たない。
各バーの中身・外観と、見出し（Page Header）・条件（Filter Bar）・ペインの組立は利用側が渡す。
旧版が内蔵していた機能の Tabs・作業先の Select・更新・詳細の開閉・別タブ・一覧と詳細の分割は利用側（SCR）へ移した。
個別採用と本体移植は未決。

## Variant

### Base

- 受け継ぐもの：なし（Variant の基準）。
- 持つもの：横の帯は左端の全高、上の帯は残りの幅の上端に置き、主領域は残りの全体に広げる。
  画面全体は送らず、領域ごとに送る。
  狭い幅（narrow）では横の帯を外し、上の帯を全幅にする。
  どの幅を狭いとするかは利用側が決めて渡す。

### Workbench

- 受け継ぐもの：Base の配置・主領域の余白・狭い幅の切替（配置と値を複製せず、余白は Base の値を別名で参照する）。
- 組み立てるもの：上の帯に Title Bar、横の帯に Function Bar と現在のブランドのロゴを置く。
  狭い幅では Function Bar とロゴを外し、同じ一覧（機能・管理・本人の入口）を Title Bar のメニューから選ぶ。
  ロゴは Title Bar へ移さず、二重に表示しない。
- 利用側が渡すもの：Title Bar の中身（leading・trailing）、機能の一覧（items・secondary・profile）と現在地・可否・選択の処理、狭い幅の判定（narrow）、主領域の名前と中身。
- 持たないもの：製品名・権限・行き先・見本データ・幅の閾値・ロゴの画像。
- Base と Workbench の入力は型で分け、矛盾する組合せ（Workbench に titleBar を渡すなど）を型の検査で拒む。

## 構成部品

- [CMP-000067](../CMP-000067/component_definition.md) 第1版
- [CMP-000068](../CMP-000068/component_definition.md) 第1版
- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 依存と適用条件

自身の Token は Main.PaddingBlock と Main.PaddingInline だけで、主領域の余白に付ける（Base の値を Workbench が受け継ぐ）。
旧版の Seam.Color（各バーの境界）は Title Bar・Function Bar の Border へ移し、親から子の外観を指定しない。
格子は Function Bar の幅と Title Bar の高さを各バーの寸法から決め（auto）、`.workspace` の変数を上書きしない。
画面の領域を示す class 名（zone-top・zone-side・zone-main）は、共通設計の見本の領域表示が参照するため維持する。
Relationships は、Title Bar・Function Bar と本人の入口の Icon Button を構成部品とし、各バーの中身と主領域の中身は利用側が渡す。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第4版（候補）　Workbench が利用側の中身（titleBarContent・functionBarContent）から Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる形にし、Base と Workbench の入力を型で分けた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#workbench-frame)）。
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
