# 組み込みの描画5種と、設計定義の一本化

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [スタイル初期値の一本化と、配置で決めた属性の公開](initial-values.md)
- 後の変更: [見本の一本化と、応答の前提](samples.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認とは別に扱う。

## 目的

部品の設計が、`definition.ts`・部品ごとのCSS・部品ごとの描画・詳細の値（Detail）に分かれていた。
設計を`definition.ts`だけにし、描画は部品の名前を知らない共通の処理だけにする。
決まりは[基盤の規定](25_UI.md#foundation-rules)、書き方は[設計書の組み込みの描画](../../../../06_Architecture/Details/design-system-builder/01_Architecture.md#組み込みの描画)に書いた。

## 廃止したものと移した先

| 廃止したもの | 着手時の数 | 移した先 |
|---|---:|---|
| 定義フォルダーの`Web/` | 75ファイル | 共通の描画5種（`@Region`・`@Text`・`@Image`・`@Input`・`@Shape`）と、`definition.ts`の構成・計算 |
| 描画の接続`drawing`・`draw` | 61件 | 構成の配置。部品ごとの描画は0件になった |
| 詳細の値（Detail） | 24部品・82件 | 下の表 |
| Webだけの共用（`shares`・`usage.json`） | 残っていた全件 | 部品の配置か、公開の計算。共用の区分をなくした |
| `box`・`as`・`format:true`、文字だけの`value` | 残っていた全件 | `@Region`・`@Text`の役割と入力 |

着手時の定義フォルダーには、見本を含めて、CSS 58ファイル（636行）、TSX 64ファイル（2,213行）、TypeScript 140ファイル（1,845行）があった。
いまの`Definitions/`のコードは、`Trials/`を除き、各IDの`definition.ts`だけである。

### 詳細の値の移し先

| 以前の値 | 移した先 |
|---|---|
| 日程の印・強調の印の塗り（`Marker.Fill`・`EmphasisMarker.Fill`） | 部位の面（`Surface`） |
| 印と棒の寸法、印の幅、切り欠きの幅、曜日・目盛の幅 | `definition.ts`の計算 |
| 折れ線の点の寸法 | 点の半径と輪の計算 |
| 目盛線・観測日の線 | 線の属性（`Line`） |
| 目盛・軸の文字の寸法 | 置いた文字の部品の属性 |
| 棒の太さ、軸と目盛の余白 | 図の領域の計算 |
| 日程の軸・土日・週の線 | 見出しの層と、`@Shape`の図形 |

## 公開の契約が変わった部品

論理的な属性の数は、共通の側が26,855から28,741へ、Workbenchを含む側が34,286から36,440へ増えた。
増えたのは、部品ごとの描画の中に隠れていた子部品を、構成の配置として公開したためである。

| 部品 | 変わったこと |
|---|---|
| Dependency（CMP-000055） | 線の入力`edges`を`{from,to}`の並びにし、`relation`をなくした。倍率の状態はZoom Controlが持つ。公開の処理は`zoomTo`・`step`・`fit`・`actual`・`view`・`restore` |
| Dependency Node（CMP-000056） | 塗りと文字の属性を、部位ごとの名前にそろえた |
| Timeline（CMP-000053） | 日程の入力`schedule`をなくし、項目が開始・終了・節目を持つ。行の描き方は`Tree.VisibleRow`を受ける。日と期間の文字の色（`DayNumber.Fill`・`PeriodText.Fill`）を足した |
| Timeline Marker（CMP-000054） | 表示範囲`window`は数の並び（省略できる）。範囲の外の余白`Outside.PaddingInline`を足した |
| Line Chart・Bar Chart（CMP-000058・CMP-000023） | 図の下地`Ground.Fill`を足した。Bar Chartは、値ごとの読み上げと表示の文を受ける。Line Chartの値の文字は`DataLabel.Fill`を使う |
| Legend Item（CMP-000080） | 印の型を公開しない。系列の色の型は`Color` |
| Icon Button（CMP-000006） | `pressed`はToggle、`current`はNavigationだけの必須の入力。焦点の枠の不透明度をなくした |
| Button（CMP-000005） | 切替の種類に、角の指定（`Container.Corners`）を足した |
| Select（CMP-000010） | 枠の全体を一つの操作にした |
| Date Field（CMP-000027）・Text Field（CMP-000009）・Text Area（CMP-000022） | 入力の文字を`Text`の一つの部位にまとめた。Date Fieldの範囲は、最小・最大だけを受ける |
| Checkbox・Radio Button・それぞれのGroup（CMP-000025・41・40・26） | 項目の文字と補足を、置いた部品の属性として公開した。Radio Buttonの`name`は省ける |
| Menu Item（CMP-000044）・Link（CMP-000035） | 補足と理由の文字の属性を足した。Linkの`onClick`は、移動を止めたことを返せる |
| Breadcrumb（CMP-000045） | 一覧としての読み上げにした |
| Function Bar（CMP-000068）・Title Bar（CMP-000067） | 二つ目の並び`secondary`は省くと空。帯の入力の型を公開した |
| Segmented Control（CMP-000024） | 小さい種類の属性を4つ足した |
| Tabs（CMP-000011）・Tab Panel（CMP-000095） | 項目と領域を`panel`で結ぶ。領域が焦点・測定・保持の入力を持つ |
| Splitter（CMP-000064）・Split View（CMP-000092） | 操作できる範囲とつまみを部位にした。Split Viewは、動かせない境を`fixed`で示し、間隔を`RowGap`にそろえた |
| Section Navigation（CMP-000096）・Container（CMP-000061） | 角丸・余白・見出し・選択の属性の名前をそろえた |
| Page Header（CMP-000069）・Main Content（CMP-000094）・Application（CMP-000093） | 見出しと狭い幅の指定を入力で受ける。Main Contentの領域の属性は`Area`の部位に置いた |
| Filter Bar（CMP-000070） | 帯の幅の指定を`WidthBasis`にした |
| Diff Viewer（CMP-000073） | 行と開始位置を`{before,after}`で受け、参照は一つの記録で受ける |
| Code Viewer（CMP-000072）・Markdown Viewer（CMP-000074）・Image Viewer（CMP-000075） | 種類の名前`Line`、対象の所在`path`、参照と画像の通知の戻り値を公開した。外部へのリンクは、別のタブで開く本物のリンクにした |
| List Item・Board・Tree Grid・Work Card（CMP-000014・51・52・50、UDC-000006） | 置いた文字と見出しの色を、部位ごとの属性にした |

## 描画で直したこと

- 置いた部品の根の値と、置く側が渡した値が重なったとき、置く側の値を優先する。
- 使えない値を受けたとき、値を捨てて、その部品が決めた初期値を使う。
- 選択を伴う領域の構成を、別の場所に置いても選択が伝わる。
- Tab Panelの縦の送りが、狭い幅のソース管理で働く。

- 同じ指定の見た目は、並びの項目ごとに計算し直さず、一度作ったものを使う。

## 値を指定しても描画に出ない公開属性

公開デザイン属性のうち、次の25件は、値を渡しても現在の構成では描かれない。
使われない部位や、別の指定で幅が決まる部位の属性が、下位の部品からそのまま公開されている。
試験は、この一覧と実際の一致を確かめる。
公開から外すか、描くようにするかは決めていない。

| 部品 | 属性 |
|---|---|
| Select（Primary・Compact・Plain） | 値の幅、Plainの見出し |
| List Item（Base・Primary・Compact） | 上の補助行、Compactの補足 |
| Bar Chart（Grouped） | 細い棒の高さ |
| Checkbox Group | 項目の説明と知らせ |
| Board・Board Column・Timeline | 見出し・名前の幅 |
| Zoom Control・Dependency | 倍率と向きの値の幅、管理の項目 |
| Split View | 戻る操作の幅 |
| Execution Monitor・Changed File Item・Commit History Item | 行の上の補助行 |

## 検証

| 確かめたこと | 結果 |
|---|---|
| 利用の数（継承と配置） | FrameのBaseの継承37、Frame.Primaryの配置59、Button.Primary90、ProgressBar.Primary174で、着手時の計画と一致 |
| `Definitions/`に残る、試行以外の別のTS・TSX・CSS | 0件 |
| 共通の処理と描画に残る、部品・製品の名前 | 0件（[共通契約の名前](../../../../06_Architecture/Details/design-system-builder/01_Architecture.md#9-共通契約として残すもの)を除く） |

### 基盤の最終版での確認

2026-12-29の作業ツリーで確かめた。
独立した確認の指摘を直した後に、すべてを流し直した結果である。

| 確かめたこと | 結果 |
|---|---|
| 形式・型・静的検査 | 指摘0件 |
| 単体・結合の試験 | 543件成功。失敗・未実施0件 |
| 生成物と実ブラウザーの試験 | 304件成功。失敗・未実施0件 |
| 出力のない写しからの生成（2回） | 終了0。15.9秒と16.1秒。2回の結果と正式な出力は、すべてのファイルが同じ |
| Standardだけの生成 | 終了0。10.8秒。全体の生成のStandardと同じ |
| 全ページの表示（6テーマ×1440・880・390・320px） | 5,088回の表示で、実行時の誤り・外部への通信・ページの横のはみ出しは0件 |
| 見本の応答の操作（画面だけ・Workbench込み） | 前提の違い、取り消し、失敗、権限の喪失、版の進みを含む11の流れが、設計どおりに動く |
| 確認の3対話・7場面 | 取り消しと実行の両方が、設計どおりに動く。画面離脱はWorkbench込みの表示で確かめた |
| 規則の検査（Checker） | 着手前の1,382件から1,365件。18件が解消し、1件は同じ規則の照合値が変わっただけで、ほかに増えたものはない |
| 周辺のパッケージの試験 | 配信サーバーは17件成功。文書モデルは258件のうち2件、Checkerは115件のうち1件が失敗し、どちらも以前からの失敗である。Checkerでは、試験の対応表に種類を誤って載せていた9件も見つけ、直した |
| 定義のあるID | 83件すべてが、`Samples/sample.json`だけを持つ |

生成の警告2件は、日本語の文言が仮のもの（UI-000021の306件、UI-000024の120件）であることを示す。

3,000行の表示では、以前の描画より時間がかかる。
同じ計算の結果を使い回して縮めたが、差は残る。

| 表示 | 最初の表示（以前→今） | 一部の更新（以前→今） |
|---|---|---|
| コード | 290→394ミリ秒 | 45→128ミリ秒 |
| Markdown | 50→128ミリ秒 | 23→71ミリ秒 |
| 差分（1列） | 546→937ミリ秒 | 106→422ミリ秒 |
| 差分（2列） | 773→1,380ミリ秒 | 141→762ミリ秒 |

5回の中央値で、同じ端末のブラウザーで続けて測った。
