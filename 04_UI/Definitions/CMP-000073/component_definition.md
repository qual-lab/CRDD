# CMP-000073 Diff Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000073`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/DiffViewer`
- 対象資産版: `ds.6`
- 操作見本: [Diff Viewer](../../Design_System/Products/Standard/Components/DiffViewer/diff_viewer.html)

## 概要と責務

複数のファイルの変更前後を照合します。

ファイルごとの開閉（Accordion Item）は内部に持つ。
左右比較・折返しの切替、全開閉、前後の移動のボタンは、利用側の操作帯に置く。
比較対象名・コミットの詳細・ステージ等の操作は、利用側が header・footer に合成する。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 表示 |
|---|---|
| Primary | 統合 |
| Split | 左右 |

- 折返し・行番号・構文色は、それぞれ入力で決める。
- 利用側の操作帯では、全開閉に Expansion Control、前後の移動に Icon Button の対を使う。可否は Diff Viewer の状態の通知から決める。
- 競合の解消（Merge Viewer）は扱わない。

## 設計根拠

- 左右では、対応する行を一つの格子の同じ行に置き、折り返しても高さをそろえる。片側だけの行の向かいは空き（Placeholder）とする。
- 追加・削除の背景は記号（＋／−）と併用する。
- 追加・削除の行の面は Semantic/Base/Change の AddedSurface・RemovedSurface を使い、番号・コード・注釈が読める淡さに保つ。

## 適用条件・保証

- 複数の変更範囲、旧新の開始行、前後の行（Context）・追加・削除、行番号を扱う。
- 前後のファイルと前後の変更へ移動でき、閉じたファイルは移動の際に開く。
- 未選択・差分なし・取得不能を区別する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:414,review-desk:420）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　PAT-000005 の責務を再配置し、左右（Split）の Variant と複数の変更範囲・旧新の開始行を加えた。
内蔵の全開閉・前後の移動のボタンを撤去して利用側の操作帯へ移し、素材キー expand-all・collapse-all を Expansion Control へ移した。
Code Viewer と共有する行の描画（非公開の CodeLines）は内部の描画で、Code Viewer 本体の利用には数えない。
ファイルの見出しの地色・間隔・余白・文字の大きさを Accordion Item の公開入力 appearance で渡し、Accordion Item・Container の内部の要素を指定しない。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
状態を status・onStatusChange にした（旧 state・status）。
操作帯・下部の高さの上限とスクロール、本文とファイルの並びの配置を自身の Token にし、Container の公開入力へ渡す。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、面（Panel）の寸法としては公開しない。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
面・ファイルの並び・ファイルの見出しの属性を、部位 Panel・Files・File で受ける（旧 Header・Footer・Content・FileHeader・FileHeaderBackground）。
操作の入口を、置いた側から呼べる focus・expandAll・collapseAll・move として公開した（旧 control）。
差分の位置は memoryId（覚える単位の名前）で保つ（旧 memory）。
