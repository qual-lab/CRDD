# 塗り・枠の継承と動き・Tokenの参照・共通処理の分離

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [Builderの責務と、UIが画面を置く構成](builder-checks-and-composition.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認・採用記録の更新とは別に扱う。

2026-12-28の七つの指示を反映した。
現在の契約は[設計書](../../../../06_Architecture/Details/design-system-builder/01_Architecture.md)と[ガイド](../../../../04_UI/Definitions/UI-000024/Guidelines/tokens.html)が持ち、ここには移行の対応・判断の理由・検証の結果を残す。

| 節 | 内容 |
|---|---|
| 1 | 部品の色を塗り（Fill）へ移し、テーマの背景をTokenにした |
| 2 | 枠の自動継承をやめ、位置・重なり・変形・不透明度・動きを加えた |
| 3 | Tokenの参照を、一緒に変えたいものだけに整理した |
| 4 | 部品の根を誰が描くかの手入力（`shared`）をなくした |
| 5 | CSSの性質の許可リストをなくした |
| 6 | 定義を読む共通処理と、Webの描画を分けた |

## 1. 塗り（Fill）

Colorは色の値、Fillは色の適用、部位は適用先、Web描画は実現の方法を担う。

### 移行の対応

| 変更前 | 変更後 | 件数 |
|---|---|---|
| 部品の定義の`Color`属性 | 同じ部位の`Fill`属性 | 258 → 0 |
| 部品の定義の`Fill`属性 | 同上。後の節で5件を追加した | 0 → 258 → 263 |
| 共通の色の参照 | 一色の層の中から同じ色を参照する | 参照を維持 |
| 部品の別の色への参照、状態・Variant・部品の間の継承 | `Fill`全体を参照する | 参照を維持 |
| 混色・透過の式 | 一色の層の中へ、式と材料の参照を移す | 参照を維持 |
| `None` | 塗りなし（空の並び） | 透明色とは区別する |
| テーマの背景のCSS（Cosmos・Holographic） | 共通のToken `Structural.Canvas.Fill` の層 | CSSの背景は0件 |

`Color`のまま残したのは、共通の役割（`Semantic.Base.….Color`）だけである。
色の値と、混色・配色の計算の材料になるためである。

### 塗りの種類を扱う処理

同じ種類の名前が複数の処理に出る理由は次のとおり。

| 区分 | 場所 | 理由 |
|---|---|---|
| 汎用的な複合値の対応 | 値の解決、参照の列挙、依存の向き | 影・塗りなど、中に参照を持つ値を同じ走査で読む |
| 塗り固有の処理 | 値の型と検査 | 層・停止位置・角度・大きさの形を決める |
| Webへの変換 | `renderers/web/bindings.ts` | 下から上の並びを、手前が先のCSSへ逆順に組む |
| 評価・見本 | 配色の評価、塗りの見本 | 層のある面は、文字との比を一つの値で出せない |
| 既存の資産の移行 | 各部品の定義とテーマのファイル | 移行だけ。Builderには残らない |

描けない場所への塗りは、場所とテーマを示して止める。
文字・線・図柄へのグラデーションがこれに当たる。
固有に描く部品（グラフなど）は、一色の塗りだけを受ける。

### 二つのテーマ

Cosmos・Holographicを、ソース管理の画面・Button・WorkCardの見本で幅1440・390・320について撮り、移行前と比べた。
18枚とも画素の差は0である。
計算値の差は、`background-position`と`background-repeat`が層の数だけ並ぶ表記だけである。

配色の評価は、層のある下地の上の34組が「範囲外」になった。
見える色が場所で変わり、一つの比で合否を言えないためで、合格に数えていない。

| 製品 | テーマ | 移行前の評価 | 移行後の評価 |
|---|---|---|---|
| UI-000021 | Default | 207 | 207 |
| UI-000021 | Cosmos・Holographic | 168 | 134 |
| UI-000021 | Snow・Sky・Lagoon | 381 | 381 |
| UI-000024 | Default | 159 | 159 |
| UI-000024 | Cosmos・Holographic | 124 | 90 |
| UI-000024 | Snow・Sky・Lagoon | 247 | 247 |

## 2. 枠の継承・配置・変形・動き

### 自動継承から明示の継承へ

Builderが寸法を自動で補う仕組み（`sizes`・`sizing`・寸法8属性の固定の一覧）を撤去した。
Workbench（標準の部品を含む76部品・141 Variant）の継承元は次のとおり。

| 継承元 | Variantの数 | 例 |
|---|---:|---|
| `Frame.Base`のすべて | 97 | Button.Primary、Text、Image |
| `Frame.Base`の一部 | 11 | 下の表 |
| 同じ部品の別のVariantの一部 | 17 | Button.Secondary、ListItem.Compact、MainContent.SplitPane、MenuItem.Next |
| `Frame.Base`と文字の書式 | 6 | Badge、Identifier |
| `Frame.Base`と`Frame.Primary`の一部 | 1 | Container.Base |
| 同じ部品のBaseのすべて | 2 | Container.Card、Container.Panel |
| 別の部品のVariantの一部 | 5 | WorkCard、CommitHistoryItem、AttentionItem、DiffViewer |
| なし | 2 | Frame.Base（基底そのもの）、ChangedFileItem（名前のない根に置いたListItemが持つ） |

一部だけを受け継ぐ理由は、定義の`reason`が正本である。

| 対象 | 受け継がないもの | 理由の要約 |
|---|---|---|
| TimelineBar | 位置、幅、回転、横の拡縮、動き | 横の位置と幅は日付が決める |
| TimelineMarker | 位置、幅、動き | 横の位置は日付、大きさは印が決める |
| Splitter | 位置、重なり順、変形、動き | 境界と操作する場所がずれる |
| Popover・Tooltip | 位置、重なり順、動き | 起点と画面の端が位置を決め、最前面の表示が出入りを決める |
| Divider・ScrollBar | 太さの側の寸法 | 太さは線・つまみの属性が持つ |

維持した最適化は、値が同じ継承の実値を重ねて出さないことである。
値の一致ではなく、参照の関係・上書きの有無・描く場所で判断する。

### 名前と優先順位

| 項目 | 採った形 | 理由 |
|---|---|---|
| 基準点 | `Anchor`（9点）と`X`・`Y`。右・下の基準点では内側へ数える | 指示の案どおり |
| 辺の固定 | `Left`・`Right`・`Top`・`Bottom`。`None`が未指定 | 0と未指定を分ける |
| 両端と下限が両立しないとき | 左・上を守る | 指示の案どおり |
| 不透明度 | 既存の`Plane.Opacity`を`Frame.Base`へ移した | 経路を変えない。`Container.Opacity`という別名は作らない |
| 動き | `Motion.Target`・`Duration`・`Delay`・`Easing` | 対象は属性の名前で挙げ、CSSの名前を書かない |
| 出入りの姿 | `Presence.<属性>.Enter`・`Exit`。表示中の姿との差で書く | 到達値を二か所に書かない |
| 合成の順 | 拡縮、回転、移動 | 指示の案どおり |

### 書き方の例

```ts
// 定義：直接の継承、一部の継承
Primary: { extends: 'Frame.Base', tokens: [/* … */] }
Primary: { extends: { from: 'Container.Card', parts: ['@Frame.Base'], reason: '外枠は部位 Card が引き受ける' }, tokens: [/* … */] }
```

```tsx
// 右下から8の位置へ重ね、少し回して薄くする
<Frame appearance={{ Container: { Position: 'Absolute', Anchor: 'BottomRight', X: px(8), Y: px(8), ZIndex: 1, Rotate: 8 }, Plane: { Opacity: 0.6 } }}>…</Frame>

// 一つのButtonだけに、状態の間の動きを足す
<Button appearance={{ Container: { ScaleX: { Hover: 1.05, Pressed: 0.95 }, ScaleY: { Hover: 1.05, Pressed: 0.95 } }, Motion: { Target: ['ScaleX', 'ScaleY'], Duration: ms(200), Easing: 'EaseOut' } }}>…</Button>

// 下から現れ、逆向きに消える
<Presence>{open && <Frame appearance={{ Motion: { Target: ['Opacity', 'TranslateY'], Duration: ms(200) }, Presence: { Opacity: { Enter: 0 }, TranslateY: { Enter: px(16) } } }}>…</Frame>}</Presence>
```

構成の定義に条件（`when`）を書いた配置では、`Presence`を生成した描画が置く。

### 公開の経路と利用関係

- Variantを省いたFrameは、これまでどおり`Primary`になる。
- 配置に使っていた`Frame.Base`の参照は、すべて`Frame.Primary`へ移した。
  配置での`Frame.Base`は、軽い枠として使うときの指定だけになり、今の定義では見本の1か所である。
- 継承は「スタイル参照」、子の配置は「配置」として、利用関係で区別する。

### 段階ごとの集計

| 段階 | 論理Token（Workbench） | 論理Token（標準） | 実値（Workbench） | 実値（標準） | 生成物（バイト） |
|---|---:|---:|---:|---:|---:|
| 着手時 | 10,178 | 8,192 | 1,664 | 1,563 | 41,383,545 |
| 継承の移行後 | 10,186 | 8,200 | 1,664 | 1,563 | 41,629,973 |
| 新しい属性の追加後 | 30,357 | 23,854 | 1,727 | 1,624 | 48,282,474 |
| 4〜6節の整理の後 | 31,976 | 24,958 | 1,339 | 1,246 | 43,385,386 |

論理Tokenが増えたのは、新しい属性がすべての継承先と部位の経路に加わるためである。
実値は、最後に4節の判定へ替えて減った。

### 動かせる属性

実際のブラウザーで、途中の値を測って分けた。

| 区分 | 属性 |
|---|---|
| 補間できる | 不透明度、移動、回転、拡縮、数値の寸法、角丸、一色の塗り、重なり順（整数で進む） |
| すぐ切り替わる | `Hug`・`Auto`・`Fill`の寸法、層のある塗り |
| 対象にできない | 並び・折り返し・文字の書式 |

### 動きの限界

- 出入りの動きは、条件を書いた配置で`Motion`を指定したときに働く。
  繰り返しの項目と、並びの差し込み先の中の条件には働かない。
- 省ける領域の中身が一つだけのとき、消えた後も領域の枠は残る。
- 消える途中の要素の中では、子の処理と時計は動き続ける。
- 動きか変形を持つ根は、中の固定配置の基準になる。

## 3. Tokenの参照

### 共通のTokenの20項目

現在の全6テーマで、値の解決に使った参照を読み出した結果である。

| 区分 | 項目 | 全6テーマの参照 |
|---|---|---|
| 共通の定義に残す（7件） | `Structural.Canvas.Fill` | 最下層が`Structural.Canvas.Color` |
| | `Functional.Invalid.Color` | `Functional.Error.Color` |
| | `Typography.XXSmall`・`XSmall`・`Medium`の`LineHeight` | `Typography.Compact.LineHeight` |
| | `Typography.Large`・`XLarge`の`LineHeight` | `Typography.Title.LineHeight` |
| 各テーマが決める（9件） | `Structural.Floating.Color` | `Structural.Canvas.Color` |
| | `Accent.Default.Color` | 暗色3テーマは`Accent.Vivid.Color`、明色3テーマは独立値 |
| | `Interactive.Link`・`Focus`・`OnSelected`・`Indicator`の`Color` | `Accent.Default.Color` |
| | `Interactive.FocusOnBand.Color` | `Structural.OnBand.Color` |
| | `Interactive.ActionHover.Color` | `Accent.Default.Color`と`Structural.Canvas.Color` |
| | `Interactive.SelectedHover.Color` | `Accent.Default.Color`と`Interactive.Selected.Color` |
| 独立させる（4件） | `Interactive.Disabled`・`Functional.Danger`・`Data.Primary`・`Data.Secondary`の`Color` | なし |
| 新設（1件） | `Syntax.Primary.Color` | なし。CodeViewerとDiffViewerの部品のTokenが参照する |

テーマが決める役割は、共通の定義では「テーマが必ず決める」とだけ宣言する。
足りないテーマは、テーマと名前を示して止まる。

### Web描画の直接参照

部品のCSS・TSXから共通のTokenを直接読む箇所を、26か所から0か所にした。
全部品・固有部品のWebのファイルで残りは0件である。

| 部品 | 箇所 | 移した先 |
|---|---:|---|
| SplitButton | 4 | 部品の角丸 |
| Text | 7 | 太さと色調の部品のToken |
| TitleBar | 3 | 根と各領域の間隔 |
| FunctionBar | 1 | 操作の間隔 |
| PageHeader | 4 | 操作の間隔、見出しの余白、狭い幅の文字 |
| FilterBar | 1 | 操作の間隔 |
| ToolBar | 1 | 操作群の間隔 |
| Tooltip | 2 | 既存の塗り |
| ExecutionMonitor | 3 | 入口と内部の間隔 |

画面全体の下地と、素のHTML要素の既定（標準の`base.css`）は対象外で、共通のTokenを読む。

Textの優先順位は、配置ごとの`appearance`、入力（`weight`・`tone`）、Variantの標準の順である。

### HolographicのグリッドとAliasの基準

- 直した2か所は、`Structural.Canvas.Fill`の90度と180度の層の先頭の色である。
  区切り線の色を薄めた式から、直接の値（透明度0.03）へ変えた。
- 維持した参照は、最下層の`Structural.Canvas.Color`である。
- 基準の掲載先は、[Tokensのガイド](../../../../04_UI/Definitions/UI-000024/Guidelines/tokens.html)の「色とテーマの変え方」と「色（Color）と塗り（Fill）の使い分け」である。
- 区切り線だけを別の色にすると、表の線は変わり、グリッドは変わらない。
  下地だけを変えると、最下層だけが追従する。
- 移行前と是正後は、幅1440・390・320とも画素の差が0である。
  是正の直前にあった最大2段階の差は、区切り線の色を経由した値の丸めで生じていた。

### 変更の伝わり方

共通のTokenを一つずつ仮の値にし、一緒に変わるものと変わらないものを両方向で確かめる試験を加えた（`propagation.integration.test.ts`、12件）。
構文色・系列色・配置ごとの上書きと解除は、実際のブラウザーでも4テーマで確かめた。

## 4. 部品の根を描く場所

| 旧`shared`が担ったこと | 今の判定に使う情報 |
|---|---|
| 根の属性を共通の描き方で描くか | 部品のWebの宣言に描き先があるか |
| 根を別の部品と共用するか | 構成の`root`指定 |
| 実値を出すか | 継承元の値との関係、描く場所 |
| 何も指定しないときの出力 | 標準の値が何かを描くか |

新しい手入力と、部品名による分岐はない。

`Frame.Base`を単独で置き、何も指定しないと、`<div class="frame-base">`だけを出力する。
指定した属性の分だけ、印とCSSの変数が加わる。
回転・不透明度は一度だけ効き、1.5倍と0.5倍の入れ子では幅が80・120・60になる。

外枠を共用する部品で、1.5倍と不透明度0.5を実測した。
Button、ListItem、WorkCard、CommitHistoryItem、AttentionItem、DiffViewer、TextField、Container、Popover、Tooltipのどれも、一つの要素に一度だけ効く。

この確認で、WorkCardの不透明度が中の本文へ出て、効かない欠けを見つけた。
部品の根に置いた部品が同じ場所へ描く属性は、その部品へ渡すように直し、全部品を調べる試験を加えた。

## 5. CSSの性質の検査

`accepts`・`fits`と、性質ごとの許可の一覧を撤去した。

| 誤り | 見つける段階 |
|---|---|
| CSSの性質の名前の間違い | 型検査。型検査を通さない生成では止まらず、ブラウザーの試験で見つかる |
| 属性に合わない値 | 生成 |
| 性質が受け付けない値（色を幅へ渡すなど） | ブラウザーの試験。以前は生成で止まることがあり、遅くなった |
| 描き手のない属性、二重の描き手 | 生成 |

属性を4件加えるときの変更は、Builderでは次のとおり。

| 属性 | 変えるファイル | 変更箇所 |
|---|---:|---:|
| 値がそのままCSSになる3件 | 1（`style-properties.ts`） | 各1 |
| 属性の値とCSSの語が違う1件（文字の寄せ） | 2（`bindings.ts`を加える） | 2 |

部品の定義・試験・文書の変更は、これと別に要る。

## 6. 共通処理とWeb描画

| 共通処理が読むもの | Web・閲覧画面だけが読むもの |
|---|---|
| `definition.ts`とその計算、値のファイル、方針、採用の記録 | `Web/`、`Samples/`、ガイド、試行、素材の実体 |

`relations`・`adopt`・`describe`は、Webの実装と見本を読まない。
読んだファイルとモジュールを監視する試験で、読取り0件を確かめた。
Webのフォルダーを消す・壊す・差し替えても、問い合わせの結果は変わらない。

再現の手順は、`40_Develop/design-system-builder`で`node --test tests/system/common.system.test.ts`を実行する。
監視は、開いたファイルの経路で判定する。
フォルダーの一覧だけで得た名前は、引数の経路で判定する。

### 関係の数

| 項目 | 変更前 | 変更後 | 差の理由 |
|---|---:|---:|---|
| 利用関係（Workbench） | 280 | 272 | Webの実装だけの共用8件を分けた |
| 利用関係（標準） | 205 | 197 | 同上 |
| 採用の記録との差（Workbench） | 67 | 73 | 記録済みだったWebの共用6件が「なくなった」と出る |
| 採用の記録との差（標準） | 63 | 69 | 同上 |

採用の記録は更新していない。
定義の計算の共用（SCR-000021とCMP-000046）は、設計上の関係として残る。

### 名前を変えた公開入力

| 部品 | 変更前 | 変更後 |
|---|---|---|
| Button・IconButton | `aria-expanded`・`aria-controls`・`aria-label` | `expanded`・`controls`・`label` |
| MenuItem | `aria-disabled` | `unavailable` |
| ExpansionControl | `aria-controls`、`data-expandable` | `controls`、削除 |
| TabPanel | 使われていない`className` | 削除 |

描いた画面の読み上げの属性は、変更前と同じである（Workbench 8,300件、標準 7,008件を照合）。

### ブラウザーとNodeの専用API

| 場所 | 使うもの | 時点 |
|---|---|---|
| `registry/`・`resolver/` | Nodeのファイルとモジュールの読込み | 生成・問い合わせの時 |
| `build/` | Node、型検査と束ねる道具 | 生成の時 |
| `contracts/`・`generator/` | なし | |
| `renderers/web/` | ブラウザー（大きさ、時計、画面の設定） | 表示の時 |
| `viewer/` | ブラウザー | 閲覧の時 |
| 部品の`Web/`（14部品） | ブラウザー（焦点、大きさ、最前面の表示） | 表示の時 |
| 部品の`definition.ts` | なし | |

### ほかの描画先が使えるもの

| 対象 | そのまま読めるもの | 描画先で作るもの |
|---|---|---|
| Button | 値、状態、入力、通知 | 押せる面、焦点、読み上げ |
| WorkCard | 値、構成（順序・条件・差し込み）、根の部品 | 枠・文字の描画、選択の操作 |
| Workbenchとソース管理 | 画面の構成、置いた画面の入力と通知、計算 | 分割の操作、一覧の仮の高さ、最前面の表示 |

計算の関数は、DOMを使わないTypeScriptとして再利用できる。
Web以外での動作は確かめていない。

### 残る依存

次は意味や公開契約の判断が要るため、変えていない。

| 対象 | 使う側 | 代替案 | 影響 |
|---|---|---|---|
| `Frame.as`・`Frame.role`、まとまりの`role` | 画面と標準の部品 | 意味の名前（一覧・領域など）にする | 読み上げの構造の契約 |
| 要素のid（`id`・`labelledBy`・`controls`） | Tabs、Tree、Board、Dependency、RadioButton | 部位の参照から導く | 複数の部品にまたがる結び付け |
| `TreeColumn.width`のCSS文字列 | TreeGrid | 寸法の値 | 列の書き方 |
| `Link.href` | Link | 行き先の値と、Webの変換 | 画面の移動の契約 |
| `previewState` | 見本 | 見本だけの入力へ分ける | 閲覧画面 |

## 7. 見つけた既存の不具合

| 不具合 | 処置 |
|---|---|
| Containerの外の送る領域で、スクロールバーの太さと色のTokenが効かない（以前から） | 直し、試験を加えた |
| WorkCardの不透明度が効かない（2節の追加で生じた） | 直し、試験を加えた |
| 根をほかの部品と共用すると、継承した属性の既定値と上書きが知らせなく消える | 直し、試験を加えた。描く相手がないときは、属性を示して止める |
| テーマだけが動きを与えると、出入りの動きが起きない | 直し、試験を加えた |
| 退場の途中で、動かない兄弟の要素を操作できる | 直し、試験を加えた |
| 部位の一部だけを継承すると、公開の型が、継承していない属性も受ける | 直し、試験を加えた |
| 定義がWebや見本のファイルを取り込んでも、共通処理が止めずに読む | 所有者とファイルを示して止め、試験を加えた |
| Timelineの範囲の外の帯の名前に、不透明度と変形が効かない | [追加の是正](public-interface-and-slots.md#composition-review)で直した |
| 狭い幅で、部品の一覧が横へ49pxはみ出す | [追加の是正](public-interface-and-slots.md#composition-review)で直した |

## 8. 検証

| 確かめたこと | 結果 |
|---|---|
| 型検査・整形・静的検査 | 指摘なし |
| 単体・結合（架空の定義） | 238件成功 |
| 正式な定義に対する試験 | 23組245件成功 |
| 共通処理がWebと見本を読まないこと | 6件成功 |
| 塗り・枠と動き（実ブラウザー） | 13件・18件成功 |
| 別の定義一式、公開Methods、閲覧画面 | 58＋5件、42＋10件、15件成功 |
| 同じ入力からの再生成 | 別のフォルダーでの2回と、正式な出力の内容が一致 |

独立した確認者の必須4件と推奨3件は直した。
両端を指定した幅で同じ注意が二度出る点は、動作に影響しないため直していない。
確認者は、親の破棄、時間0、動きの軽減、部品の種類ごとに違う動きの範囲を、自作の反例では確かめていない。

## 9. 残件と未確認

- Safari・Firefox、実機のタッチ、読み上げソフトでは確かめていない。
- 採用の記録との差は、人の採用判断を待つ。
- 外枠の共用のうち、手書きの部品が親のCSSの変数で描く属性は、描き手のない属性として検出できない。
- 見本の中で組み立てた変数の名前は、静的に検査しない。
- 後続のSemanticの見直し候補は、グラフとTimelineの補助線の参照である。
