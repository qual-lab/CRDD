# CMP-000075 Image Viewer

成果物種別: 部品定義

- CMP ID: `CMP-000075`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ImageViewer`
- 対象資産版: `ds.6`
- 操作見本: [Image Viewer](../../Design_System/Products/Standard/Components/ImageViewer/image_viewer.html)

## 概要と責務

画像の細部を拡大して確認します。

画像の中央配置・全体表示・原寸・移動・拡大縮小・市松の背景の切替を持つ。
倍率の操作帯（Zoom Control 等）は持たず、利用側に置く。

<a id="k001"></a>
### K001 使い方と使い分け

画像の細部を拡大して確かめる場面で使う。
Variant は Primary だけとする。

| 操作 | 結果 |
|---|---|
| ドラッグ・一本指・ホイール・矢印キー | 移動 |
| 焦点中の Ctrl／Cmd とホイール・二本指・＋／− | 拡縮 |
| 0、1 | 全体表示、原寸 |
| ダブルクリック／ダブルタップ | 原寸と全体表示の切替 |

## 設計根拠

位置と倍率の計算・入力は、Dependency と共有する内部 module とする。

## 適用条件・保証

- 原寸を 100% とする。
- 初期表示は全体表示とし、全体表示は原寸を超えない。
- 倍率の範囲は、10% と全体表示の小さい方から 800% までとする。
- 状態は Default・Loading・Error・Unselected とし、読込中・取得不能・未選択を区別する。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:291,review-desk:298）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　選定案から独立抽出し、全体表示・原寸・移動・拡大縮小・市松の背景を加え、倍率の操作帯を利用側へ移した。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
倍率と表示の入力を defaultView・onZoomChange・onViewChange、状態を status にした（旧 initial・zoom・view・state）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
倍率と表示範囲を変える処理を、置いた側から呼べる zoomTo・step・fit・actual・view・restore として公開した（旧 control）。
