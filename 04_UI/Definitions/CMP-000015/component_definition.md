# CMP-000015 Identifier

成果物種別: 部品定義

- CMP ID: `CMP-000015`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Identifier`
- 対象資産版: `ds.6`
- 操作見本: [Identifier](../../Design_System/Products/Standard/Components/Identifier/identifier.html)

## 概要と責務

記録を一意に指定できる番号を、名称に添えます。

<a id="k001"></a>
### K001 使い方と使い分け

記録を一意に指定できる番号を、名称に添える場面で使う。

| Variant | 使い分け |
|---|---|
| Primary | 表示だけ |
| Copyable | コピーの Icon Button を加える |

押せる面（選べる Card・押せる行）の中では、Copyable でもコピーの操作を出さず表示だけにする（操作を入れ子にしない）。

## 設計根拠

- MonoSmall（12px・太さ500）で表示し、原本の 12.5px と専用の値は持たない（意図的な正規化）。
- コピーの有無は構造と提供する機能が変わるため Variant とした。
- 名称に添える番号は、主な情報を妨げない付随の色（Muted）にする。番号そのものを読んで照合する場所では `essential` を指定し、読む補足の色（Secondary）にする。

## 適用条件・保証

- 1つのIDの途中では折り返さず、複合IDは区切りで折り返す。
- Copyable は表示と異なるコピー文字列を指定できる。
- コピーの成功を通知し、失敗時は手動で選べる。
- コピーは親の選択や遷移を妨げない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （identifier:57,work-desk:82）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

コピーを持つ複合見本も用意する。

## 履歴

第2版（候補）　責務を再配置し、押せる面（選べる Card・押せる行）の中ではコピーの操作を出さないようにした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
