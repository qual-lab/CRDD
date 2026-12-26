# CMP-000015 Identifier

成果物種別: 部品定義

- CMP ID: `CMP-000015`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Identifier`
- 対象資産版: `ds.6`
- 操作見本: [Identifier](../../Design_System/Components/Identifier/identifier.html)
- 素材キー: copy-id
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （identifier:57,work-desk:82）を照合。
MonoSmall（12px・太さ500）で表示し、原本の 12.5px と専用の値は持たない（意図的な正規化）。
1つのIDの途中では折り返さず、複合IDは区切りで折り返す。
Variant は Primary（表示だけ）と Copyable（コピーの Icon Button を加える）とする。
コピーの有無は構造と提供する機能が変わるため Variant とした。
Copyable は表示と異なるコピー文字列を指定できる。
成功を通知し、失敗時は手動で選べる。
コピーは親の選択や遷移を妨げない。
押せる面（選べる Card・押せる行）の中では、Copyable でもコピーの操作を出さず表示だけにする（操作を入れ子にしない）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　責務を再配置し、押せる面（選べる Card・押せる行）の中ではコピーの操作を出さないようにした。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
