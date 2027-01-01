# CMP-000061 Container

成果物種別: 部品定義

- CMP ID: `CMP-000061`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Container`
- 対象資産版: `ds.6`
- 操作見本: [Container](../../Design_System/Products/Standard/Components/Container/container.html)

## 概要と責務

見出し・本文・下部の領域を持つまとまりや作業の領域を作ります。

Layout の器で、外枠は Container が持つ。
開閉・分割の比率・戻す契機と、Card の選択は利用側（親）が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 使うもの | 場面 |
|---|---|
| Base | 見出し・本文・下部の構造だけが要るとき |
| Card | 情報のまとまり。選べるかは任意 |
| Panel | 作業領域 |
| [Frame](../CMP-000091/component_definition.md) | 領域の構造が要らず、並べるだけの配置（この部品を使わない） |

| Card の種類 | 持てるもの |
|---|---|
| 選べない Card（静的。既定） | 見出し・下部・子の操作を持てる |
| 選べる Card（Selectable） | 本文（Content）だけ。見出し・下部・内部のスクロール・子の独立した操作を持たず、中に区画や別の操作を入れない |

## 設計根拠

### 構造と見た目

- Card と Panel は Base を受け継ぐ。
- 3つの領域はそれぞれ Frame とし、上下の境界は Divider で示す。
- 画面ごとに背景や角丸を上書きしない。

### 選択の表示

- 選べる Card は一つの押せる面とし、入れ子のボタンを作らない。
- 選択中は、淡い選択面、左端の内側の 4px の印、通常の枠の色の四辺 2px の枠で示す。未選択は通常の 1px の枠で、印を描かない。
- 選択しても文字の色と太さは変えない。
- 選択を切り替えても外寸・角丸・文字の位置・接続点を動かさない（太い枠は通常の太さとの差を内側に描く）。
- 選択の表示は選べる Card すべての正本で、Work Card・Dependency Node などの複合部品は描画を複製しない。

### 旧部品の統合

- 旧 Stack（本CMP）を一般化し、旧 Card（CMP-000062）・Panel（CMP-000004）・Scroll Area（CMP-000065）を統合した。
- 従来の Stack の並べる役割を含めて一般化したため、Stack の ID（CMP-000061）を継承した。並べる役割はその後 Frame へ分けた。
- 旧 Card・Panel・Scroll Area は廃止・移行済みの定義として残し、ID を再利用しない。
- 旧見本（Stack・Card・Panel・Scroll Area）は公開前のため転送ページを置かず、参照は Container の見本へ書き換えた。
- 旧 Panel の Flat・Joined・Stacked は Variant として追加せず、実利用を確認して移した。

## 適用条件・保証

### 領域と配置

- 領域は見出し（Header、任意）・本文（Content、必須）・下部（Footer、任意）。渡さない領域は余白も線も描かない。
- 配置は Direction・Alignment・Justify・Wrap・大きさ（Hug・Fill・Fixed）・Gap・Padding で指定する。
- 並べ方・余白・大きさ・外観は、領域ごとに公開入力（appearance）で変える。
- 間隔と余白は Base の段階 L1〜L9 を使い、指定しない（Variant・領域の既定）と None（0）を区別する。

### スクロール

- Header と Footer は固定し、Content だけをスクロールする。
- 下部（Footer）は、画面に重ねる共通の表示（通知など）に覆わせない。
- Scroll は None・Vertical・Horizontal・Both、表示は Auto・Always・Hidden（Hidden でもスクロールする）。
- スクロールする本文の読み上げ名は、名前（label）で示す。
- Content は位置の取得・復元を持ち、安定した ID で戻して、描画し直しても位置を初期化しない。

### 選べる Card

- 状態は Default・Hover・Pressed・Disabled で、焦点は重ねる。
- 型で見出し・下部・スクロールを禁じる。中に操作できる要素が置かれたときは警告する。
- 描画では、中の部品へ押せる面の中であることを伝える（中の Identifier はコピーの操作を出さない）。
- 操作面への入力（control：焦点の移動・キー操作・読み上げの説明）と、未選択のときの強調の枠（emphasized、色は appearance の Emphasis.Fill）を型付きで受ける。
- 強調の枠は選択の表示より弱く、選択中は選択の表示を優先する。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  作業面の Panel が受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （layout.css:23,access-desk.css:27,work-views:140,work-desk:333,review-desk:391）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

候補への追加　使われていなかった公開入力 `title` を撤去した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第1版（候補）　選定案から独立抽出した Stack を Container へ一般化し、Card・Panel・Scroll Area を統合して、選べる Card の選択の表示・強調の枠・操作面への入力を加えた。
技術キーを `Components/Stack` から `Components/Container` へ変えた（旧見本の転送ページは置かない）。
構成部品の Scroll Bar は描画要素を持たない依存（本文のスクロールバーの CSS）として維持する（自動試験で読込みを確認）。
見出し・下部の間隔と余白の指定を見出し・下部の要素へ届くように直し、見出しの地色と文字の大きさを加えた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
並べ方・大きさ・スクロール・余白・見出しと下部の値を appearance に一本化した（旧 direction・align・justify・wrap・gap・padding・width・height・size・scroll・scrollbar・headerGap ほか）。
見出し・下部の高さの上限とスクロール、本文のスクロールバーの見た目（scrollBars）を加えた。
本文の位置は memoryId（覚える単位の名前）で保つ（旧 scrollId・memory）。
Fixed の寸法不足と、効かない組み合わせを知らせる。
選べる Card の選択の処理を onSelect、強調の指定を emphasized にした（旧 select・emphasis）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
Variant の Primary を Base にし、汎用の配置は [Frame](../CMP-000091/component_definition.md) へ分けた（旧 Primary のうち見出し・下部を持たない並べるだけの用途は Frame、領域を持つ用途は Base）。
見出し・本文・下部はそれぞれ別の Frame で描き、属性を Header・Content・Footer の部位の Container・Background などで受ける。
スクロールバーの見た目は appearance の VerticalBar・HorizontalBar で受ける（旧 scrollBars）。
見出し・下部の中身が空のときは、領域も区切り線も描かない。
置いた側から呼べる処理（公開の Methods）として focus（本文へ焦点を移す）を加えた（旧 scrollRef）。
下部を、重ねる共通の表示に覆わせないようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/messages-and-transitions.md#notice-place)）。
