# CMP-000094 Main Content

成果物種別: 部品定義

- CMP ID: `CMP-000094`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [PAT-000015](../PAT-000015/pattern_definition.md)
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/MainContent`
- 対象資産版: `ds.6`
- 操作見本: [Main Content](../../Design_System/Products/Standard/Components/MainContent/main_content.html)

## 概要と責務

画面名と操作を見失わずに、残りの広さを仕事に使えるようにします。

[Application](../CMP-000093/component_definition.md) の主領域に置く。
画面の見出し（[Page Header](../CMP-000069/component_definition.md)）と画面全体の条件を上に固定し、残りの高さを本文に使う。
本文に何をどう並べるかは、利用側が組む。

<a id="k001"></a>
### K001 本文の組み立て

| 本文 | 使うもの | 狭い幅 |
|---|---|---|
| 一つの領域を全幅で使う | 領域をそのまま置く | 見せ方を変えない |
| 一つの領域の読み幅を抑える、中央に寄せる | [Frame](../CMP-000091/component_definition.md) の MaxWidth（48em）と Align・Justify | 見せ方を変えない |
| 二つの領域を左右に分ける | [Split View](../CMP-000092/component_definition.md) | Tabs・DrillDown・Stack から選ぶ |
| 三つの領域を並べる | まず、関係の近い二つを上下に分けて左右二つの領域にできるかを確かめる。できないときは Split View。間の領域は最小の幅を保つ（`keep`） | DrillDown を二段重ねるか、Tabs で切り替える |
| 順に読む領域を縦に積む | Frame の縦の並び | 見せ方を変えない |

各組み立ては[操作見本](../../Design_System/Products/Standard/Components/MainContent/main_content.html)と[レスポンシブ設計](../../Design_System/Products/Standard/Guidelines/responsive.html#patterns)で確かめられる。

<a id="k002"></a>
### K002 上に固定するもの

- 画面名（`title`）は必ず渡す。見出しの階層は、渡す要素で利用側が決める。
- 表示の切替（`views`）が本文全体を切り替えるときは、`panel` に Tabs と同じ領域の名前と選択中の項目を渡す。
- 画面全体に掛かる条件だけを `filter` に置く。一つの一覧だけの条件は、その一覧の見出しに置く。
- 作業の状態や結果の知らせは、固定せず本文に置く。

## 設計根拠

- 枠と本文は [Container](../CMP-000061/component_definition.md) の Base、見出しは Page Header を使い、同じ構造を持ち直さない。
- 見出しの帯は、Page Header が並びと余白を持つため、Container の標準の横並び・折返し・境界線を使わない。
- 領域を並べる方式は Split View と Frame が持つ。Main Content は領域の数を知らない。

## 適用条件・保証

- 見出しと条件はスクロールしない。本文は標準では送らず、各領域が自分の本文を送る。低い画面で本文全体を送るときは、`Body.Container.Scroll` を渡す。
- 面・境界線・角丸を持たず、本文に置いた面の影を切らない。
- どの幅を狭いとするか（Breakpoint）は利用側が決める。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の主領域を照合。

| 本文の組み立て | 照合した場面 |
|---|---|
| 一つの領域 | 設定の一般・ツール・ネットワーク、利用開始、実行詳細。ログインは中央配置の利用例候補 |
| 二つの領域 | Summary、Work の4つの表示、Topics・宿題・会議、Files、管理、AI選択、ソース管理。コミット履歴は、左を履歴と変更ファイルの上下に分ける |

試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　Single Pane View（PAT-000009）・Split View（PAT-000010）・Three Pane View（PAT-000011）を Variant として統合し、名称を Main Content にした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#patterns-overlay)、定義版は承認まで据え置く）。
PAT-000015 から移し、技術キーを `Patterns/MainContent` から `Components/MainContent` に変えた。設計の内容は変えていない。
主領域の方式に共通する決まりを Base として独立させ、見出し（Page Header）・画面全体の条件（Filter Bar）・本文の3つの領域を Base に持たせた（[Main Content の再編とレスポンシブ設計](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#main-content-responsive)）。
構成部品を自身が直接使う部品に限った（header・filter で受け取る Page Header・Filter Bar は組み立てる側の直接利用として数える）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
本文のスクロール（Body.Scroll）、領域の最小の高さ、中央の領域の最小の幅を Token にし、分割の比率の保存を memoryId（覚える単位の名前。旧 ratioMemory）、比率の通知を onRatioChange、狭い幅で示す領域を activePane にした（旧 memory・resize・phone）。
狭い幅の切替の通知を narrow の onChange にした（旧 change）。
狭い幅と条件の間隔を、描画先を中に持つ Variant だけの Token にした。
領域の幅の計算は境界の実測の幅を使う。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
領域の最小の高さを Container.MinHeight で受ける（旧 Region.MinHeight）。
Single Pane も公開入力 appearance を受け、Frame から受け継ぐ寸法を指定できる。
見出しのタブと本文を、領域の名前（panel.name、Three Pane は panels）で結ぶ（旧 panel.id・panel）。
要素のIDは描画が画面ごとに作り、同じ画面を二つ置いても重ならない。
見出し（Page Header）と枠（Container）を自身で組み、画面名（title）を必須にした（旧 header）。
領域を並べる方式（Split Pane・Three Pane）を [Split View](../CMP-000092/component_definition.md)、一つの領域（Single Pane）を Frame の標準の組み立てに移し、Variant を Base だけにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
