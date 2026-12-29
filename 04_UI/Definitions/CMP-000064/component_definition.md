# CMP-000064 Splitter

成果物種別: 部品定義

- CMP ID: `CMP-000064`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Splitter`
- 対象資産版: `ds.6`
- 操作見本: [Splitter](../../Design_System/Products/Standard/Components/Splitter/splitter.html)

## 概要と責務

隣り合う領域の幅や高さを利用者が調整できるようにします。

比率・最小・最大・開閉・狭い幅での切替・復元と戻す契機は、利用側（親の方式）が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Horizontal | 上下に分ける領域の境界 |
| Vertical | 左右に分ける領域の境界 |

## 設計根拠

- 隣の DOM や、親の DOM の兄弟の数から、比率や配置を推測しない。
- つまみは 48×4、角丸 2、押せる範囲は 20 とし、縦横の両方の Token を持つ。
- 上下の境界の占める高さは選定案と同じ 10 とし、押せる範囲は前後へ広げる。

## 適用条件・保証

- 状態は Default・Hover・Pressed で、焦点を重ねる。
- 操作を止めるとき（disabled）は、境界の場所だけを残し、つまみ・ドラッグ・キー操作を外す。
- ポインターのドラッグと、矢印キー・Home・End で比率を変え、変えるたびに利用側へ知らせる。
- ドラッグ中の Esc と取消では、元の比率へ戻す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:769,work-desk:350）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　CMP-000019 の責務を再配置し、Horizontal・Vertical と Pressed、Home・End、ドラッグの取消、利用側からの長さの受取りを追加した。
つまみを 54 から 48 へ選定案に合わせた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 change）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は、描画で成り立つ属性だけを [Frame](../CMP-000091/component_definition.md) から受け継ぐ。
操作を止めた境界（disabled）と、操作の始まり・取消の通知（onGrab・onCancel）を加えた。
値が変わらない操作は通知しない。
