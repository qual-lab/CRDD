# CMP-000064 Splitter

成果物種別: 部品定義

- CMP ID: `CMP-000064`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Splitter`
- 対象資産版: `ds.6`
- 操作見本: [Splitter](../../Design_System/Components/Splitter/splitter.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:769,work-desk:350）を照合。
Variant は Horizontal（上下の領域の境界）と Vertical（左右の領域の境界）。
状態は Default・Hover・Pressed で焦点を重ね、操作できないときは表示しない。
ポインターのドラッグと、矢印キー・Home・End で比率を変え、変えるたびに利用側へ知らせる。
ドラッグ中の Esc と取消では元の比率へ戻す。
比率・最小・最大・戻す契機は利用側が持ち、隣の DOM から推測しない。
つまみは 48×4、角丸 2、押せる範囲は 20 で、縦横の両方の Token を持つ。
上下の境界の占める高さは選定案と同じ 10 とし、押せる範囲は前後へ広げる。
個別採用と本体移植は未決。

## 構成部品

なし

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　CMP-000019 の責務を再配置し、Horizontal・Vertical と Pressed、Home・End、ドラッグの取消、利用側からの長さの受取りを追加した。
つまみを 54 から 48 へ選定案に合わせた。
