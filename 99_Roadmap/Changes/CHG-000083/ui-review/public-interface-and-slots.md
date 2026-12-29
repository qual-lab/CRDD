# 公開Interfaceの自動生成とSlotの整理

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [5つの基本概念によるUI定義の再構成](five-concepts.md)
- 後の変更: [Builderの責務と、UIが画面を置く構成](builder-checks-and-composition.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認とは別に扱う。

## 目的

部品を直接配置しても、利用時にSlotへ差し込んでも、同じ書き方で使えるようにする。
部品が外へ約束するものは公開Properties・公開Methods・Eventsの三つだけで、それらから部品のInterfaceを自動で作る。
Interfaceへの適合は型の検査であり、継承や部品の利用には数えない。

## 代表3例

実装の前に決めた、変更前後の書き方。

### 1. Containerに自由な中身を置く

変更しない。
要求のないSlotは、文字・複数の要素・条件付きの中身をこれまでどおり受ける。

```ts
// 変更前・変更後とも同じ（CMP-000061 の公開Property）
children:'slot?'
```

```ts
// 配置側も同じ
{part:'Area',of:'Container.Base',children:[{value:'自由な文'},{part:'Save',of:'Button.Primary',children:[{value:'保存'}]}]}
```

### 2. Treeの行を利用側が指定し、現在行のデータを受け取る

```ts
// 変更前（CMP-000048）。VisibleRow の中身は Web の実装にしかない
render:{type:'slot?',gives:{row:'VisibleRow'}}
```

```ts
// 変更後。行データの型は Tree の types が持ち、Timeline・Tree Grid も同じ型を参照する
types:{VisibleRow:{id:'text',node:'unknown',depth:'number',parent:'text|empty',expandable:'boolean',expanded:'boolean',index:'number',setSize:'number',position:'number'}},
properties:{render:{type:'slot?',properties:{row:'VisibleRow'}}}
```

```ts
// 配置側は変更前・変更後とも同じ。row を名前で読む
slots:{render:[{value:bind('row.id')}]}
```

Webの差し込みは、位置で決まる引数から、名前で決まる一つの引数へ変える。

```tsx
// 変更前
<Tree render={row=><b>{row.node.label}</b>}/>
// 変更後
<Tree render={({row})=><b>{row.node.label}</b>}/>
```

### 3. Workbenchにソース管理を差し込み、未保存の確認を行う

この例の「変更後」は、後の変更で差し込み先そのものをやめ、UIが画面をIDで置く形へさらに変えた。

```ts
// 変更前（UI-000021）
children:{type:'slot',
 gives:{narrow:'boolean',workspace:'Workspace',notice:'WorkbenchNotice',
  detach:{type:'event',args:['Detail[]']},decideLeave:{type:'event',args:['boolean']}},
 offers:{unsaved:{returns:'boolean'},confirmLeave:{}}}
// 配置
{slot:'children',id:'Content',gives:{narrow:bind('narrow'),…,decideLeave:event('decideLeave')}}
```

```ts
// 変更後。値・通知・処理を、部品の公開宣言と同じ三つで書く。離脱の確認は、名前の付いた一組として一度だけ書く
interfaces:{LeaveGuard:{
 methods:{unsaved:{returns:'boolean'},confirmLeave:{}},
 events:{decideLeave:{args:['boolean']}}
}},
properties:{children:{type:'slot',
 properties:{narrow:'boolean',workspace:'Workspace',notice:'WorkbenchNotice'},
 events:{detach:{args:['Detail[]'],optional:true}},
 supports:['LeaveGuard']}}
// 配置。型はSlotの宣言から決まる
{slot:'children',id:'Content',props:{narrow:bind('narrow'),workspace:bind('workspace'),notice:bind('notice'),
 detach:event('detachScreen'),decideLeave:event('decideLeave',bind('pending'),raised(0))}}
```

```ts
// ソース管理（SCR-000021）は変更前・変更後とも同じ。型を転記せず、同じ名前の公開Methodsと通知の接続だけを持つ
frame:{use:'UI-000021',into:'children',props:{current:'git'}}
methods:{unsaved:{public:true,returns:'boolean',run:…},confirmLeave:{public:true,run:…}}
```

## Slotの書き方

| 項目 | 意味 |
|---|---|
| `type` | `slot`・`slot?`・`slot[]`・`slot[]?`。従来と同じ |
| `properties` | 中身へ渡す値 |
| `events` | 中身から受ける通知・要求。`optional` のないものは、中身が必ず接続する |
| `methods` | 中身が必ず公開する処理。置けるのは、対象を一つに決められる中身だけ |
| `supports` | 中身が一組として対応してもよい、名前の付いた契約 |
| `count` | 必要な配置の数。`1` は一つの要素、`2` 以上は領域の数 |

どれも書かないSlotには、中身の制約がない。
要求する側は具体的な部品の名前を持たないため、差し込む中身が決まる前に親だけで検査できる。

一組の契約（`supports`）は、中身の公開Methodsと、実際に接続した通知から適合を判定する。

| 中身の状態 | 判定 |
|---|---|
| 契約のMethodを一つも公開せず、契約の通知にも接続しない | 対応しない中身として通す。契約の通知は渡さない |
| 契約のMethods・Eventsがすべてそろい、型が合う | 対応する中身として接続する |
| 一部だけある、公開していない、引数・戻り値が違う | 足りないものと違うものを示して止める |
| 契約にない公開Methodがほかにある | 判定に影響しない |

## 起動側が渡すもの

共通枠の `by:'Host'` は廃止し、通常のPropertiesとEventsにした。
この変更の途中で置いた「画面が決めてよい入力の名前（`fromScreen`）」と、画面が共通枠を採用する入口は、続く変更で廃止した。
今の向きは「起動側 → UI → 画面」で、[Builderの責務と、UIが画面を置く構成](builder-checks-and-composition.md)に記録する。

## 11候補の判断

| 候補 | 判断 |
|---|---|
| UIElement | 既存の配置の型で判定する。空の型は作らない |
| FieldInput | Form FieldのSlotの `required`・`disabled`・`invalid` から決まる。IDと読み上げの関連付けはRendererが持つ |
| Focusable | 各部品の公開 `focus` のまま。引数と戻り値の違いを保つ |
| Selectable | 選択の状態は利用側のPropertiesが持ち、行・CardがRendererの登録先へ状態を知らせる。HTML属性の検索をやめる |
| TreeRowContent | Treeの `types.VisibleRow` を共有する |
| ChartLegend | Legendの `types.SeriesColor` を共有する。Legendの公開契約は要求しない |
| PopoverTrigger | 起点のSlotの `open` と `toggle` で決まる |
| TooltipTarget | 対象のSlotの `count:1` で決まる。操作の接続はRendererが持つ |
| Describable | 公開入力の説明の文と、Rendererの説明の追加・取り外しで保証する |
| WorkbenchContent | UI-000021の `children` から決まる |
| LeaveGuard | 名前を付ける唯一の契約。UI-000021の `interfaces` に一度だけ書く |

## 旧指定の移行先

| 旧指定 | 件数 | 移行先 |
|---|---|---|
| `by:'Host'` | 11 | 通常のPropertiesとEvents。起動側の型は導出する |
| `gives` | Slot 10、配置 1 | Slotの `properties`・`events`、配置の `props` |
| `offers` | 1 | Slotの `methods` と `supports` |
| `attach` | 3定義 | 通常のPropertiesとEvents。実要素の参照・位置・IDはRenderer |
| `passes` | 4定義 | 必要な入力だけを公開し、描画どうしの接続は型を限った内部の入口へ分ける |

## 着手前の整合確認

| 観点 | 確認結果 |
|---|---|
| 正本 | 公開契約は各 `definition.ts`。この記録は判断と結果だけを持つ |
| 公開パス・Token | Token、公開スタイルパス、CMP・PATの版は変えない |
| 影響を受ける利用側 | SlotのWebの引数を使う描画・見本・Viewer、共通枠の起動側、ひな型、Builderの試験 |
| 変えないもの | 採用記録、版番号、他工程の承認状態、ステージ状態 |
| UIで決めないこと | 実行モニターの行き先、権限、失敗の分類はBHV・SPECの判断として残す |

## Slotの件数

差し込み先の宣言を、公開入力・型の記録・Variant・公開入口の中まで数えた。

| 時点 | 定義 | 宣言のある定義 | 合計 | `slot` | `slot?` | `slot[]` | `slot[]?` |
|---|---|---|---|---|---|---|---|
| 変更前 | 79 | 49 | 98 | 30 | 64 | 3 | 1 |
| Slotの整理の後 | 79 | 50 | 113 | 34 | 74 | 4 | 1 |
| UIが画面を置く構成の後 | 79 | 49 | 112 | 33 | 74 | 4 | 1 |

変更前の98か所は、場所と型を変えていない。
うち83か所は制約なしのまま、15か所に中身への要求を書いた。
増えた15か所は、Webの実装の型にだけあった記録の中の差し込み先を、定義へ書き出したものである。
最後に減った1か所は、UI-000021の本文の差し込み先である。

| 要求を持つ差し込み先 | 要求 |
|---|---|
| Icon Button・Form Field・Indicator・Tooltipの中身、Popoverの起点 | 一つの要素（`count:1`） |
| Form Fieldの中身 | `required`・`disabled`・`invalid` を受ける |
| Popoverの起点と中身 | 起点は `open` と `toggle`、中身は省略できる `close` |
| Split View・Split Pane・Three Pane | 領域の数（2・2・3） |
| Tree・Tree Column・Timelineの行 | Treeの `VisibleRow` |
| Bar Chart・Line Chartの凡例 | Legendの `SeriesColor` |
| Applicationのプロフィール | 一つの要素 |

書き出した差し込み先：List Sectionの `children`・`empty`・`extra`・`label`、Tree Columnの `render`、Board Laneの `empty`・`items`、Accordion Entryの `actions`・`body`・`count`・`supplement`・`title`、Applicationの `profile.content`・`titleBarContent.leading`・`titleBarContent.trailing`。

## 公開契約の差

| 部品 | 差 |
|---|---|
| Text Field・Select・Text Area・Select Card（CMP-000009・10・22・27） | `id`・`labelId`・`aria-describedby`・`aria-invalid` をなくし、`invalid` を足した。読み上げの関連付けは描画が行う |
| Icon Button | `isolated?` を足し、中身を一つに限った |
| Menu Item | `aria-disabled?` を足した |
| Tooltip | `show?` を足し、対象を一つに限った |
| Button・Icon Button・Menu Item・Frame | 操作の受け渡し専用の `passes` をなくした |
| Tree・Legendほか8件（CMP-000046・48・50・51・59・66・68・93） | 差し込む側が読む型を `types` に書いた |
| Bar Chart・Timeline・Line Chart（CMP-000023・53・58） | 自身の `types` は足さず、LegendとTreeが公開した型を参照する |
| Form Field（CMP-000039） | 中身を一つに限り、`required`・`disabled`・`invalid` を渡す |
| Popover（CMP-000089） | 起点を一つに限って `open` と `toggle` を渡し、中身には省略できる `close` を渡す |
| Indicator（CMP-000086）、Applicationの `profile.content`（CMP-000093） | 中身を一つに限った |
| Split View（CMP-000092）、Split Pane・Three Pane（CMP-000094） | 領域の数を2・2・3に決めた |
| UDC-000001・UDC-000002 | 操作のまとめ渡し（`attach`）を、個別の値と通知へ分けた |

## 残した手書きの契約と理由

- `LeaveGuard`：離脱の確認は、処理と通知が一組でそろって初めて働く。
  組で任意にする約束は、部品の宣言からは導けないため、UI-000021に一度だけ書く。
- 固有に描く部品の型名：データの型だけで、画面の要素の型は含まない。
- 描画の中の要素の検索：自身の中の要素を探すものだけが残る。
  置いた部品の中を探す処理はない。

## 既存の制限

- 閉じた公開入力を持つ部品へ、宣言にない `aria-*`・`data-*` を渡すと、型検査で止まらず表示にも出ない。
  定義と見本での使用は0件である。
- ダイアログを閉じて焦点が戻ったとき、説明（Tooltip）は出し直さない。
  変更前と同じである。
- 一つのForm Fieldは一つの入力欄だけを持つ。

<a id="composition-review"></a>

## 構成とWeb描画の見直し（2026-12-28）

追加の指示を受け、不具合を直し、構成の書き方・公開入力・Webの依存を見直した。
文言の判断と型検査は、[文言の辞書](strings.md)に分けて記録する。

### 直した不具合

| 不具合 | 原因 | 処置 |
|---|---|---|
| 移動が受け付けられなくても、書きかけのコミット文と除外パターンが消える | 確認の直後に入力を消していた | 作業領域が実際に替わったときだけ消す |
| 移動を断られた理由が、作業領域を替えた後も残る | 通知が作業領域に結び付いていなかった | 替えたときに消す |
| Timelineの範囲の外の帯と節目に、不透明度・変形が効かない | 範囲の外を描く枝が、根の属性を受けていなかった | どの枝も、根の属性を一つの要素で受ける |
| 狭い幅で、部品の一覧が横へ49pxはみ出す | 見本の枠が中身より狭くなれなかった | 枠を縮め、見本は枠の中で送る。320・390・880・1440pxで0px |
| 一つのページで要素のIDが重なる | 分類の見出しと部品が同じIDを使い、並べた見本が記憶の名前を共有していた | IDを分け、見本ごとに記憶の範囲を分けた |
| Tree Gridの見出しと値の列が、行ごとにずれる | 行ごとに列の幅を決めていた | 見出しとすべての行が、同じ列を分け合う |
| 狭い幅のパンくずが畳まれず、現在地が見えない（以前から） | 畳んだ数が同じだと、測り直さなかった | 毎回測り直す。祖先が多くても、要る数をまとめて畳む |
| TreeのIDで、日本語などの異なる項目が同じ要素のIDになる（見本では0件） | 文字を潰していた | 一意に変換する |

表の列の変更では、先頭の列の幅と、幅を省いた列の揃えが一度効かなくなった。
独立レビューで見つかり、直して試験を加えた。
再レビューでは、パンくずの祖先が52件以上で表示が消える退行も見つかった。
直して、120件で試験した。
独立の再確認で、解消を確かめた。
そこで見つかった、現在地を省いた状態から広げると余計に畳んだまま残る軽微な誤りも、試験を加えて直した。

### 公開入力の変更

| 対象 | 変更 | 理由 |
|---|---|---|
| 17定義の`previewState` | 廃止 | 見本だけが使っていた。操作中の見た目は、閲覧画面が固定する |
| `Frame.id`・`labelledBy`、`Container.labelledBy`、`Button`・`IconButton`・`ExpansionControl`の`controls`、`TreeItem.id` | 公開から外す | Webの要素のIDである。部品の間で、描画だけの接続として渡す |
| Text `wrap` | `lines`（`One`・`OneEnd`・`Keep`・`Anywhere`・`Natural`） | 構成の`lines`と同じ名前・同じ規則にした |
| `Frame.as`・`Container.as` | HTMLの名前から、構成と同じ意味の名前へ。使われていない選択肢を外す | 意味から要素への変換を一か所にした |
| `TreeColumn.width` | CSSの文字から数値へ | 画面の部品以外でも同じ値を使える |
| `appearance`・`ref`・`key`・`derived` | 定義の名前に使えない | 描画どうしが使う名前と重なると、照合から外れて誤りに気付けない |

### 比べて決めたこと

| 対象 | 結論 | 理由 |
|---|---|---|
| 子が一つの`group`（14か所） | 条件を子へ移し、`group`を外した | 描画は同じで、書く量が減る |
| WorkCardの本文の枠 | Cardの本文の枠を使う | 新しいFrameを置くより公開パスが少ない（387に対し325） |
| 見出しの空き（PageHeader・ToolBar・ExecutionMonitor）の`Spacer` | 残す | 両端へ寄せる指定では、中央の領域の位置が変わる |
| ToolBar・PageHeaderなどの並び | 残す | Frameにすると公開パスが52から113へ増えるが、独立して変える用途がない |
| ExecutionMonitorの、色を持つ文字の枠 | 残す | 広い幅と狭い幅で同じ塗りのTokenを共有し、対比の宣言もそこに付く |
| ExecutionMonitorの入口 | 残す | 帯の色を受け継ぎ、焦点の輪も帯に合わせる。同じ見た目のButtonのVariantがない |
| CommitHistoryItemの線と点 | 残す | 固有の図形である |

### 残した`box`の内訳

構文を解析して数えた。
同じ補助の関数から作る配置は、書いた場所を1件とする。

| 用途 | 件数 | 既存の部品へ替えない理由 |
|---|---:|---|
| 並び | 16 | 部品の内部の配置で、外から変える用途がない |
| 領域・まとまり | 15 | 読み上げの役割や部品の公開属性を受ける根・領域である |
| 色や塗りを持つ書式付きの文字 | 8 | 面と文字が同じTokenを共有する |
| 書式を受け継ぐ文字 | 7 | 親の書式をそのまま使い、Textの書式を持たない |
| 残りの幅を占める空き | 3 | 上の表のとおり |
| 押せる面 | 1 | 上の表のとおり |
| 固有の図形 | 1 | 上の表のとおり |
| 合計 | 51 | 画面とUIの定義には0件 |

同じ数え方で、`part`は246件、`group`は40件、`as`は29件、文字だけの`value`は99件である。
前の指示にある件数（`box` 69件など）とは数え方が違うため、増減としては比べない。

### 件数の新旧

| 対象 | 標準 | Workbench |
|---|---:|---:|
| 論理Token（部位と状態を含む公開の経路） | 24,968 → 24,968 | 31,986 → 31,985 |
| 状態を除いた公開パス | 21,419 → 21,419 | 27,531 → 27,530 |
| 出力するCSSの変数 | 1,374 → 1,374 | 1,467 → 1,467 |
| 部品の利用関係 | 197 → 197 | 272 → 272 |
| 採用の記録との差 | 69 → 69 | 73 → 73 |

減った1件は、WorkCardの本文の枠である。
採用の記録との差は、以前の変更で増えた利用の確認待ちで、今回は記録を更新していない。

### 検証

| 確かめたこと | 結果 |
|---|---|
| 型検査・整形・静的検査 | 指摘なし |
| 単体・結合（架空の定義） | 239件成功 |
| 正式な定義に対する試験 | 23組、248件成功 |
| 文言、別の定義一式とひな型からの生成、公開Methods、共通処理、塗り、枠 | 24＋4件、58＋5件、42＋10件、6件、13件、18件成功 |
| 閲覧画面（実ブラウザー） | 24件成功 |
| 同じ入力からの再生成 | 別のフォルダーでの2回と、正式な出力（`Design_System`）の内容が一致 |
| ソース管理の画面（6テーマ×1440・880・390・320px×5表示） | 120場面とも、変更前と位置・色・文字が一致。はみ出し0 |
| 同じ画面の空・多数・読込中・失敗・権限なし（4つの幅） | 100場面とも、変更前と一致 |
| 長い擬似訳（画面の4つの幅、6テーマの1440・390px） | はみ出し0。狭い幅の見出し2つは、記録済みの省略 |
| リポジトリの全体検査（Checker） | 1,365件で、変更前と同じ。新しい指摘0 |

### 残件と未確認

- 判断待ちの対象を外で開く操作は、置いた側が画面を離れるかを決めるため、未保存の確認の対象にしていない。
- 作業領域を替えても、選択と検索語は残る。
  破棄と規則の削除には確認が出るが、別の作業領域の同じ名前の項目が選ばれた状態になり得る。
- Tree Gridで、長い文の列の幅を省くと、名称の列がつぶれる。
  幅を決める約束とした。
- Safari・Firefox、実機のタッチ、読み上げソフトでは確かめていない。
