# CMP-000061 Container

成果物種別: 部品定義

- CMP ID: `CMP-000061`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Container`
- 対象資産版: `ds.6`
- 操作見本: [Container](../../Design_System/Components/Container/container.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （layout.css:23,access-desk.css:27,work-views:140,work-desk:333,review-desk:391）を照合。
並べる・まとめる・作業の領域を作る Layout の器。
Variant は Primary（素の配置）・Card（情報のまとまり）・Panel（作業領域）。
領域は見出し（Header、任意）・本文（Content、必須）・下部（Footer、任意）で、渡さない領域は余白も線も描かない。
領域の境界は Divider で示し、Header と Footer は固定して Content だけをスクロールする。
配置は Direction・Alignment・Justify・Wrap・大きさ（Hug・Fill・Fixed）・Gap・Padding で指定する。
間隔と余白は Base の段階 L1〜L9 を使い、指定しない（Variant・領域の既定）と None（0）を区別する。
Card の Selectable は既定で OFF とし、選択は親が持つ。
選べる Card は一つの押せる面で、本文（Content）だけを持ち、見出し・下部・内部のスクロール・子の独立した操作を持たない（中に区画や別の操作を入れない）。
型で見出し・下部・スクロールを禁じ、描画では中の部品へ押せる面の中であることを伝える（中の Identifier はコピーの操作を出さない）。
中に操作できる要素が置かれたときは警告する。
選べない Card（静的）は見出し・下部・子の操作を持てる。
状態は Default・Hover・Pressed・Disabled で、焦点は重ねる。
選択しても文字の色と太さは変えず、入れ子のボタンを作らない。
選べる Card の選択中は、淡い選択面、左端の内側の 4px の印、通常の枠の色の四辺 2px の枠で示し、未選択は通常の 1px の枠で印を描かない。
選択を切り替えても外寸・角丸・文字の位置・接続点を動かさない（太い枠は通常の太さとの差を内側に描く）。
選択の表示は選べる Card すべての正本で、Work Card・Dependency Node などの複合部品は描画を複製しない。
選べる Card は、操作面への入力（焦点の移動・キー操作・読み上げの説明）と、未選択のときの強調の枠の色（emphasis）を型付きで受ける。
強調の枠は選択の表示より弱く、選択中は選択の表示を優先する。
Scroll は None・Vertical・Horizontal・Both、表示は Auto・Always・Hidden（Hidden でもスクロールする）。
スクロールする本文の読み上げ名は、名前（label）か見出しの名前を指す ID（labelledBy）で示す。
Content は位置の取得・復元を持ち、安定した ID で戻して、描画し直しても位置を初期化しない。
開閉・分割の比率・戻す契機は利用側が持ち、画面ごとに背景や角丸を上書きしない。
旧 Stack（本CMP）を一般化し、旧 Card（CMP-000062）・Panel（CMP-000004）・Scroll Area（CMP-000065）を統合した。
従来の Stack の並べる役割を Primary に含むため、Stack の ID（CMP-000061）を継承した。
旧 Card・Panel・Scroll Area は廃止・移行済みの定義として残して ID を再利用しない。
旧見本（Stack・Card・Panel・Scroll Area）は公開前のため転送ページを置かず、参照は Container の見本へ書き換えた。
旧 Panel の Flat・Joined・Stacked は Variant として追加せず、実利用を確認して移した。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000063](../CMP-000063/component_definition.md) 第1版
- [CMP-000083](../CMP-000083/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出した Stack を Container へ一般化し、Card・Panel・Scroll Area を統合して、選べる Card の選択の表示・強調の枠・操作面への入力を加えた。
技術キーを `Components/Stack` から `Components/Container` へ変えた（旧見本の転送ページは置かない）。
構成部品の Scroll Bar は描画要素を持たない依存（本文のスクロールバーの CSS）として維持する（自動試験で読込みを確認）。
見出し・下部の間隔と余白の公開入力（headerGap・headerPadding・footerGap・footerPadding）を見出し・下部の要素へ届くように直し、見出しの地色と文字の大きさの公開入力（headerBackground・headerFontSize）を加えた。
