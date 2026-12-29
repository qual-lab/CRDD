# PAT-000015 Main Content

成果物種別: パターン定義

- PAT ID: `PAT-000015`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [CMP-000094](../CMP-000094/component_definition.md)
- 移行の理由: 組合せ（PAT）の種別をやめ、共通の部品（CMP）へ統合した。
- 技術キー: `Patterns/MainContent`
- 対象資産版: `ds.6`
- 操作見本: [Main Content](../../Design_System/Products/Standard/Components/MainContent/main_content.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の主領域を照合。
Application の主領域に置く方式で、見出し・画面全体の条件・本文の骨組みと共通の決まりを持つ Base と、領域の数と境界が違う Single Pane・Split Pane・Three Pane を Variant として持つ。
Variant 名は配置の構造の違いを表す。
どの幅を狭いとするか（Breakpoint）は利用側が決め、この方式は数値を持たない（[レスポンシブ設計](../../Design_System/Products/Workbench/Guidelines/responsive.html)）。
個別採用と本体移植は未決。

## Variant

### Base

- 受け継ぐもの：なし（Variant の基準）。
- 持つもの：上から次の3つの領域を持つ。
  見出し：Page Header を1面に1つ置き、スクロールしない。
  画面全体の条件（任意）：Filter Bar を置き、スクロールしない。
  一覧ごとの条件は各一覧の見出しに置く（[操作帯](../../Design_System/Products/Workbench/Guidelines/layout.html#bands)）。
  本文：Single Pane・Split Pane・Three Pane を置き、残りの高さを使う。
  狭い幅の切替は本文の先頭（見出しと条件の下）に出す。
  領域ごとに本文だけをスクロールする。
  幅を変えても選択・入力・位置を失わない（領域は描いたまま見せ方だけを変える）。
  狭い幅の方法を3つから選ぶ（対等な領域は Tabs で切り替え、選んで一段ずつ進み戻る領域は DrillDown、順に読む領域は Stack で縦に積む）。
- 切替の操作は既存の部品で組む（[レスポンシブ設計](../../Design_System/Products/Workbench/Guidelines/responsive.html#controls)）。
  この方式の実物は Tabs の Primary と Button を使い、専用の切替部品を作らない。
- 単独では画面を作らず、他の Variant を通して使う。

### Single Pane

- 受け継ぐもの：Base の見出し・条件・本文の領域、領域のスクロールと、幅を変えても状態を保つこと。
- 変えたもの：一つの領域だけを置き、全幅／幅制限を持つ。
  狭い幅でも見せ方を変えない（狭い幅の方法を使わない）。
- 照合した場面：選定案 D trial.27 の設定の一般・ツール・ネットワーク、利用開始、実行詳細。
  ログインは中央配置の利用例候補。

### Split Pane

- 受け継ぐもの：Base の決まりすべて（狭い幅の方法 Tabs・DrillDown・Stack を含む）。
- 変えたもの：二つの領域を左右に分け、境界（Splitter）で幅を変える。
  主副は対等でもよい。
  分割・主のみ・副のみ、独立位置と幅の復元を持つ。
  領域内の上下の分割は Split View を使う。
- 一覧の選択で詳細を変える組み方（`useSplitPane`、旧 PAT-000003 一覧と詳細から移した）と組み合わせられる。
  その DrillDown は一覧で選ぶと詳細へ進み、詳細から一覧へ戻る。
- 照合した場面：Summary、Work の4つの表示、Topics・宿題・会議、Files、管理、AI選択、コミット履歴以外のソース管理。

### Three Pane

- 受け継ぐもの：Split Pane の決まりと、境界で幅を変えること。
- 変えたもの：領域を三つにし、境界を二つ持つ。
  各領域に最小幅を適用し、全列・左なし・右なし・中央のみ・右のみを選べる。
  狭い幅は DrillDown を二段重ね、履歴→変更→差分と一段ずつ進み戻る。
- 境界の読み上げ名と最小幅は利用側の内容に合わせて渡す。
- 照合した場面：コミット履歴。

## 構成部品

- [CMP-000011](../CMP-000011/component_definition.md) 第3版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000064](../CMP-000064/component_definition.md) 第1版

## 依存と適用条件

部位と間隔の Token は、描画先を中に持つ Variant だけが持つ。
画面全体の条件の下の間隔（Filter.Gap）と、本文の全体の送り方（Body.Scroll）は Base が持つ。
狭い幅の間隔（Gutter.Gap）、切替の操作の間隔（Switch.Gap）、領域の間の境界の間隔（Boundary.Gap）は Split Pane が持ち、Three Pane が受け継ぐ。
領域の最小の高さ（Container.MinHeight）は Split Pane と Three Pane がそれぞれ標準を持つ。
中央の領域の最小の幅（MiddleRegion.MinWidth）は Three Pane が持つ。
Single Pane は、Frame から受け継ぐ寸法だけを持つ。
Relationships は、Tabs・Button・Splitter・Page Header・Filter Bar を構成部品とし、見出し・条件・各領域の中身は利用側が組む。

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　Single Pane View（PAT-000009）・Split View（PAT-000010）・Three Pane View（PAT-000011）を Variant として統合し、名称を Main Content にした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)、定義版は承認まで据え置く）。
主領域の方式に共通する決まりを Base として独立させ、見出し（Page Header）・画面全体の条件（Filter Bar）・本文の3つの領域を Base に持たせた（[Main Content の再編とレスポンシブ設計](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#main-content-responsive)）。
構成部品を自身が直接使う部品に限った（header・filter で受け取る Page Header・Filter Bar は組み立てる側の直接利用として数える）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
本文のスクロール（Body.Scroll）、領域の最小の高さ、中央の領域の最小の幅を Token にし、分割の比率の保存を ratioMemory、比率の通知を onRatioChange、狭い幅で示す領域を activePane にした（旧 memory・resize・phone）。
狭い幅の切替の通知を narrow の onChange にした（旧 change）。
狭い幅と条件の間隔を、描画先を中に持つ Variant だけの Token にした。
領域の幅の計算は境界の実測の幅を使う。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
領域の最小の高さを Container.MinHeight で受ける（旧 Region.MinHeight）。
Single Pane も公開入力 appearance を受け、Frame から受け継ぐ寸法を指定できる。
