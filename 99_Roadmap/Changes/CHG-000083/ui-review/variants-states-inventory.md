# Variations の共通化の棚卸し

章の名前は Variants & States から Variations へ改めた。
表の Variant・State は Typography と Semantic Token の横断是正の前の時点で、現在の値は[横断是正](typography-token-review.md)と生成物を正とする。

対象：Workbench（UI-000021）の Design System の全 CMP・PAT 詳細ページ。
状態：作業ツリーで是正済み、人の正式承認前。
この表は今回の変更の記録であり、恒久的な台帳にはしない。
その後の Button 系の再設計で、焦点（Focus）の列を表の近くの切替へ移し、選択状態の列を加え、Button の密度と Ghost、Icon Button の Toolbar を廃止した（[経緯](review-results.md#button-系の再設計と単行コントロールの標準操作高の統一)）。
下の表と残件の Button・Icon Button・Split Button の行は、その前の時点の記録である。
List Row・Tooltip・List・Table・State View の行も、[Collections の再設計](review-results.md#collections-redesign)より前の時点の記録である。
Inputs 11部品の再設計と焦点の表示の統一（[経緯](review-results.md#inputs-11部品の再設計と焦点の表示の統一)）の対象の行（Text Field・Text Area・Select・Checkbox・Radio Button・Radio Group・Segmented Control・Date Field・Form Field・Form Group・Link など）も同じく、その前の時点の記録である。
Navigation 5部品の照合・再編（[経緯](review-results.md#navigation-transfer)）の対象の行（Tabs・Breadcrumb・Menu・Menu Item・Navigation Item と Icon Button）も同じく、その前の時点の記録である。
Tree から Charts までの行（Dependency Graph・Graph Edge・Graph Node・Distribution Bar を含む）も、[Tree・Board・Timeline・Dependency・Charts の再設計](review-results.md#work-views-redesign)より前の時点の記録である。
Layout の行（Stack・Card・Panel・Scroll Area・Divider・Splitter・Accordion・Accordion Item）は、[Layout の再編](review-results.md#layout-redesign)より前の時点の記録である。

## 方針

- すべての詳細ページは、一つの共通の描画部品で Variations を表示する。
- 縦軸は種類（Variant）、横軸は状態（State）または比較する属性。種類と状態は定義から取る。
- 見本は固定で、ホバーやクリックで変わらない。Preview の操作は Variations に影響しない。
- 状態は、その状態を定義している対象要素にだけ属性で固定する。焦点は焦点の枠を持つ部位に付ける。
- 表（Matrix）は見本を横に並べて比べられるもの、縦積み（Stacked）は大きな領域や配置を確かめるもの。
- 縦積みの比較条件は上部の共通の切替で、全種類に同じく適用する。値が一つなら切替を出さない。
- 成立しない組み合わせは生成しない（空欄）。

## 集計

| 区分 | 件数 |
|---|---:|
| 詳細ページ | 90 |
| うち旧名からの転送（棚卸しの対象外） | 19 |
| 棚卸しの対象 | 71 |
| 表（Matrix） | 37 |
| 縦積み（Stacked） | 34 |
| 初期表示の例外（エラー） | 0 |
| ページ全体の横溢れ（1440・390px） | 0 |
| 4章がそろわないページ | 0 |

転送ページは、旧名（Count、Status、ToggleButton など）を統合先へ移すだけで、内容を持たない。

## 一覧

定義の Variant・State は、定義の対応付けから取った値である。
「—」は定義に該当がないことを示す。
Focus は焦点の枠の定義から加えるため、定義の State の列には現れない。

| 種別 | 部品 | 方式 | 定義の Variant | 定義の State | 横軸 | 共通の切替 | 補足・例外 |
|---|---|---|---|---|---|---|---|
| CMP | Accordion | Stacked | — | — | — | 開閉（2） |  |
| CMP | AccordionItem | Matrix | — | — | 閉じる、開く | — |  |
| CMP | Avatar | Matrix | — | — | あり、なし | — |  |
| CMP | Badge | Matrix | Dot | — | 成功、注意、異常、補足、注目 | — | 横軸は意味（比較属性）。Outlined は意味の色を持たないため1列だけ。 |
| CMP | Board | Stacked | — | — | — | 初期選択（2） |  |
| CMP | BoardColumn | Stacked | — | — | — | 初期選択（2） |  |
| CMP | Breadcrumb | Matrix | — | — | 標準、長文 | — |  |
| CMP | Button | Matrix | Primary、Secondary、Danger、Toggle | Default、Disabled、Hover、Pressed、Selected、SelectedHover、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | 密度（2） | 密度は表全体の共通切替。Selected は Toggle の行だけ。Ghost は定義に束縛がない（契約「Ghostは実例で判断」）ため実物の外観だけを示す。 |
| CMP | Card | Matrix | — | Default、Hover、Selected、SelectedHover | Default、Hover | — |  |
| CMP | Checkbox | Matrix | — | Default、Hover、Disabled | Default、Hover、Focus、Disabled | — | Focus は焦点の枠の定義から加える。 |
| CMP | CheckboxGroup | Matrix | — | — | 一つ、なし | — |  |
| CMP | CodeViewer | Stacked | — | — | — | 内容（2） |  |
| CMP | DateField | Matrix | — | Default、Invalid | Default、Focus、Invalid | — |  |
| CMP | DependencyGraph | Stacked | — | — | — | 初期選択（2） |  |
| CMP | DiffViewer | Stacked | Increase、Decrease | — | — | ファイル数（2） | Increase・Decrease は差分行の部位で、同じ見本に含まれる。 |
| CMP | DistributionBar | Matrix | Compact | — | 内訳あり、対象なし | — | Standard と Compact を行に分ける（高さ 9px／7px）。 |
| CMP | Divider | Matrix | — | — | 横、縦 | — |  |
| CMP | ExecutionMonitor | Stacked | — | — | — | 表示例（3） |  |
| CMP | FilterBar | Stacked | — | — | — | 対象（2） |  |
| CMP | FormField | Matrix | — | — | 空、入力済み | — |  |
| CMP | FormGroup | Stacked | — | — | — | 初期入力（2） |  |
| CMP | GraphEdge | Stacked | Highlighted | — | — | 初期選択（2） | Default と Highlighted は同じ見本に含まれる（選択に連動）。 |
| CMP | GraphNode | Stacked | — | Default、Selected、Hover、SelectedHover | — | 初期選択（2） | Selected は初期選択で示す。Hover は固定見本で再現していない。 |
| CMP | Icon | Matrix | — | — | 更新、鍵、検索 | — |  |
| CMP | IconButton | Matrix | Toggle、Toolbar | Default、Hover、Pressed、Disabled、Selected、SelectedHover、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | — | Selected は Toggle の行だけ。 |
| CMP | Identifier | Matrix | — | — | あり、なし | — |  |
| CMP | Image | Matrix | — | — | 標準、小 | — |  |
| CMP | ImageViewer | Stacked | — | — | — | 画像（2） |  |
| CMP | Legend | Matrix | — | Default、Hover | Default、Hover | — |  |
| CMP | LineChart | Stacked | — | — | — | 実績（2） |  |
| CMP | Link | Matrix | — | — | ページ内、別タブ、参照不能 | — |  |
| CMP | List | Stacked | — | — | — | 選択方式（2） |  |
| CMP | ListRow | Matrix | Good、Bad、Ink、Muted、Warn、Rename | Default、Hover、Pressed、Disabled、Selected、SelectedHover、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | — | 定義の Good・Bad・Ink・Muted・Warn・Rename は印（Mark）の部位で、行にしない。 |
| CMP | MarkdownViewer | Stacked | — | — | — | 本文（2） |  |
| CMP | Menu | Matrix | — | — | なし、先頭 | — |  |
| CMP | MenuItem | Matrix | — | Default、Disabled、Hover、Pressed、Selected、SelectedHover、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | — |  |
| CMP | NavigationItem | Matrix | — | Default、Selected、Hover、Pressed、Disabled、SelectedHover、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | — |  |
| CMP | Notice | Matrix | — | — | 保存済み、失敗 | — |  |
| CMP | PageHeader | Stacked | — | — | — | 更新回数（2） |  |
| CMP | Panel | Stacked | Stacked、Flat、Joined | — | — | 外枠（3） | Stacked・Flat・Joined を縦に積む。 |
| CMP | ProgressBar | Matrix | — | — | 進行中、完了、未算出 | — |  |
| CMP | RadioButton | Matrix | — | — | 操作可、無効 | — |  |
| CMP | RadioGroup | Matrix | — | Default、Hover、Disabled | Default、Hover、Focus、Disabled | — | Focus は焦点の枠の定義から加える。 |
| CMP | ScrollArea | Stacked | — | Default、Hover | — | 行数（2） | Hover は擬似要素で固定できない（例外）。 |
| CMP | SegmentedControl | Matrix | — | Default、Disabled、Hover、Selected、SelectedHover、Pressed、SelectedPressed、SelectedDisabled | Default、Hover、Focus、Pressed、Disabled | — |  |
| CMP | Select | Matrix | Compact、Ghost、Inline | Default、Hover、Invalid | Default、Hover、Focus、Invalid | — | Ghost の配置違い（Bar／Inline）を行に分ける。 |
| CMP | SideBar | Stacked | — | — | — | 現在地（2） |  |
| CMP | SplitButton | Matrix | — | Default、Selected、Hover、Pressed、Disabled | Default、Hover、Focus、Pressed、Disabled | — | 成立しない3組は空欄。 |
| CMP | Splitter | Stacked | — | Default、Hover | — | 初期表示（3） | Hover は擬似要素で固定できない（例外）。 |
| CMP | Stack | Matrix | — | — | 横、縦 | — |  |
| CMP | StateView | Matrix | — | — | 対象なし、読込中、取得失敗、権限不足 | — |  |
| CMP | Table | Stacked | — | — | — | 行数（2） |  |
| CMP | Tabs | Matrix | Anchor | Default、Hover、Selected、SelectedHover | Default、Hover | — |  |
| CMP | Text | Matrix | DisplayLarge、HeadingLarge、HeadingMedium、HeadingSmall、BodyLarge、BodyMedium、BodySmall、MonoMedium、MonoSmall | — | Regular 400、Medium 500、Semibold 600、Bold 700 | — | 横軸は太さ（比較属性）。●は標準の太さ。行に大きさと標準行高を示す。 |
| CMP | TextArea | Matrix | — | Default、Invalid | Default、Focus、Invalid | — |  |
| CMP | TextField | Matrix | — | Default、Invalid | Default、Focus、Invalid | — |  |
| CMP | Timeline | Stacked | — | Default、Selected | — | 初期選択（2） | Selected は初期選択で示す。 |
| CMP | TimelineBar | Stacked | — | — | — | 期間（3） |  |
| CMP | TimelineMarker | Matrix | — | — | 期限、節目 | — |  |
| CMP | ToolBar | Stacked | — | — | — | 変更件数（2） |  |
| CMP | Tooltip | Stacked | — | — | — | 起点（2） | 開いて示す重なりのため、見本だけ操作できる（例外）。 |
| CMP | TopBar | Stacked | — | — | — | 作業先（2） |  |
| CMP | Tree | Stacked | — | — | — | 名称（2） |  |
| CMP | TreeGrid | Stacked | — | — | — | 名称（2） |  |
| CMP | TreeItem | Matrix | — | Default、Hover、Selected、SelectedHover | Default、Hover | — |  |
| PAT | AppShell | Stacked | — | — | — | 初期表示（2） |  |
| PAT | Dialog | Stacked | — | — | — | 表示（2） | 開いて示す重なりのため、見本だけ操作できる（例外）。 |
| PAT | Popover | Stacked | — | — | — | 内容（2） | 開いて示す重なりのため、見本だけ操作できる（例外）。 |
| PAT | SinglePaneView | Stacked | — | — | — | 配置（2） |  |
| PAT | SplitView | Stacked | — | — | — | 初期表示（3） |  |
| PAT | ThreePaneView | Stacked | — | — | — | 初期表示（2） |  |

## 是正した重複・欠落

| 対象 | 是正前 | 是正後 |
|---|---|---|
| Text | 用途ごとの格子と比較の見本が別々にあり、初期表示で例外が出ていた。 | 9×4 の表一つ。標準の太さを ● で示す。 |
| Badge | 外観と意味の色を別の表で示していた。 | 外観を行、意味を列とする表一つ。 |
| Button | 密度の切替が独自の表の中にあった。 | 共通の描画部品の切替として表の上に置く。 |
| ListRow ほか | 焦点の状態で、行の中の印や文字にも枠が付いていた。 | 状態を定義している対象要素だけに固定する。 |
| Panel | 定義の Variant（Stacked・Flat・Joined）を切替で一つずつ示していた。 | 縦に積んで同時に示す。 |
| DistributionBar | 定義の Compact を示していなかった。 | Standard と Compact を行に分ける。 |

## 残る未確認・例外

- GraphNode の Hover は、縦積みの見本では固定していない。
- ScrollArea・Splitter の Hover は擬似要素の指定で、属性で固定できない。
- Dialog・Popover・Tooltip は開いて示す重なりのため、見本だけ操作できる。
- Button の Ghost は定義に束縛がなく、定義の Variant と表示が一致していない。定義に加えるかは別に判断する。
- 転送ページ Count の転送先は Text のままである。件数の文字色と行高は FilterBar・Panel へ移したため、転送先を見直すかは別に判断する。
