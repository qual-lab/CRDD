# CMP-000010 Select

成果物種別: 部品定義

- CMP ID: `CMP-000010`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Select`
- 対象資産版: `ds.6`
- 操作見本: [Select](../../Design_System/Components/Select/select.html)
- 素材キー: settings down
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:72,review-desk:77,button-controls:47）を照合。trial.27 では Standard（現 Primary）／Compact／Ghost（現 Plain）。開閉・未選択・無効・Focus。管理コマンドと値変更を分け、権限・並び順を再現。個別採用と本体移植は未決。
単行の選択欄の外寸は標準操作高に合わせる。
Variant は Primary・Compact・Plain の三つとする。
Primary は標準の入力、Compact は絞り込みの条件や表示方向などの狭い場所に使う。
Plain は枠を持たず、通常時の背景は透明で、置いた場所の文字色を受け継ぐ。
上部バーなどの帯の上と本文中のどちらにも Plain を使い、置き場所を Variant にしない。
Plain は開く印（下向きの矢印）を保ち、名称と印の間は狭い間隔（4px、D trial.27 の上部バーの切替に合わせた）にする。
Plain の Hover は受け継いだ色を10%、Pressed は15%重ね、焦点の枠も受け継いだ色から描く。
帯の色が濃いテーマ（Deep Lagoon）でも、白い文字のまま明るい Hover 面を使わない。
無効にすると実際に操作できなくなる。
開いた面は Popover、候補の並びは Menu、現在値と管理への移動は Menu Item が持ち、開いた面の前景は通常の面の値へ戻る。
リポジトリや作業先の図柄、Isolation などの種別の Badge は Select の外側で利用側が組み、テーマの切替は値の選択として示す。
狭幅の機能の入口は Select にせず、Icon Button と機能の一覧で組む。
選択欄は自分の幅を持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。
Primary と Compact は入力欄の枠を持ち、押すと Plain と同じ独自のメニューを開く。
枠の中のボタンは、Form Field の内外どちらでも「名前＋現在値」を読み上げ、必須は説明として伝える。
フォームの送信値は持たず、値は利用側へ渡す。
標準の select にあった、閉じたまま上下キーで値を変える操作と、文字の入力で候補へ移る操作は持たない。
読み上げの実機確認は未実施。
Compact は絞り込みの帯など狭い場所で使い、左右の余白だけを詰める。
Variations の開閉状態 ON は、三つの Variant ともメニューを開いたまま並べ、現在値を示す。
Plain は通常の面と帯の上の二つの置き場所で示す。
無効にするとメニューは閉じるため、開閉状態 ON と無効の組合せはない。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000089](../CMP-000089/component_definition.md) 第1版
- [CMP-000043](../CMP-000043/component_definition.md) 第1版
- [CMP-000044](../CMP-000044/component_definition.md) 第1版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版（候補）　CMP-000010・CMP-000031 の責務を再配置し、旧 OnBand・Inline を Plain に統合して図柄・種別の Badge を外側へ移した（旧 Variant・Token・Context Picker は撤去）。
幅を持たず置き場所の幅に合わせることを定めた。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。

第2版（候補）　選択欄の焦点を外周にまとめる。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
