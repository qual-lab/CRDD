# CMP-000010 Select

成果物種別: 部品定義

- CMP ID: `CMP-000010`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Select`
- 対象資産版: `ds.6`
- 操作見本: [Select](../../Design_System/Products/Standard/Components/Select/select.html)

## 概要と責務

候補が多いときに、一覧を開いて一つの値を選びます。

開いた面は Popover、候補の並びは Menu、現在値と管理への移動は Menu Item が持つ。
開いた面の前景は通常の面の値へ戻る。
自分の幅は持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。
フォームの送信値は持たず、値は利用側へ渡す。
リポジトリや作業先の図柄、Isolation などの種別の Badge は、Select の外側で利用側が組む。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | 標準の入力 |
| Compact | 絞り込みの条件や表示方向などの狭い場所 |
| Plain | 上部バーなどの帯の上と、本文中。枠を持たない |

- 置き場所は Variant にしない。
- 管理コマンドと値の変更を分け、権限・並び順を再現する。
- テーマの切替は値の選択として示す。
- 狭幅の機能の入口は Select にせず、Icon Button と機能の一覧で組む。

## 設計根拠

- Variant は上の三つとする。trial.27 では Standard（現 Primary）／Compact／Ghost（現 Plain）。
- 単行の選択欄の外寸は標準操作高に合わせる。Compact は左右の余白だけを詰める。

### Plain の外観

- 通常時の背景は透明で、置いた場所の文字色を受け継ぐ。
- 開く印（下向きの矢印）を保ち、名称と印の間は狭い間隔（4px、D trial.27 の上部バーの切替に合わせた）にする。
- Hover は受け継いだ色を10%、Pressed は15%重ね、焦点の枠も受け継いだ色から描く。
- 帯の色が濃いテーマ（Deep Lagoon）でも、白い文字のまま明るい Hover 面を使わない。

## 適用条件・保証

- 開閉・未選択・無効・Focus の状態を持つ。
- Primary と Compact は入力欄の枠を持ち、押すと Plain と同じ独自のメニュー（開閉・現在値・無効候補）を開く。Plain は管理への移動も持つ。
- 枠の中のボタンは、Form Field の内外どちらでも「名前＋現在値」を読み上げ、必須は説明として伝える。
- 無効にすると実際に操作できなくなり、メニューは閉じる。
- 標準の select にあった、閉じたまま上下キーで値を変える操作と、文字の入力で候補へ移る操作は持たない。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  枠のない Plain が常に受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:72,review-desk:77,button-controls:47）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

### 見本の並べ方

- Variations の開閉状態 ON は、三つの Variant ともメニューを開いたまま並べ、現在値を示す。
- Plain は通常の面と帯の上の二つの置き場所で示す。
- 無効にするとメニューは閉じるため、開閉状態 ON と無効の組合せはない。

## 履歴

候補への追加　枠のない Plain で収まらない現在の値を、ブラウザー標準の吹き出しでなく Tooltip で示すようにした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第3版（候補）　CMP-000010・CMP-000031 の責務を再配置し、旧 OnBand・Inline を Plain に統合して図柄・種別の Badge を外側へ移した（旧 Variant・Token・Context Picker は撤去）。
幅を持たず置き場所の幅に合わせることを定めた。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択肢を options（id・label・supplement・disabled）、変更の通知を onChange にした（旧 set・change・name）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
ラベルを隠して、読み上げの名前だけに使う showLabel を加えた。
外の Form Field と結ぶ識別子（id）は、そのまま使える。

第2版（候補）　選択欄の焦点を外周にまとめる。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
