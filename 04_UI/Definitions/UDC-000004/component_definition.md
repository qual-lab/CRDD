# UDC-000004 Attention Item

成果物種別: 部品定義

- UDC ID: `UDC-000004`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000079](../CMP-000079/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/AttentionItem`
- 対象資産版: `ds.6`
- 操作見本: [Attention Item](../../Design_System/Products/Workbench/Components/AttentionItem/attention_item.html)

## 概要と責務

判断待ち・宿題を期限の近さと一緒に読みます。

期限のある項目の一行を、List Item の Detailed で表す。
期限の3段階の色はこの部品が持ち、どの段階に当たるかは利用側が判定する。

<a id="k001"></a>
### K001 使い方と使い分け

判断待ち・宿題の行に使う。

| 位置 | 置くもの |
|---|---|
| 上の補足 | 期限（13px）と参照の Identifier |
| 表題（14px・600） | 項目の表題 |
| 下の補足（13px） | 補足。宿題には依頼元を添える |
| Chevron | 遷移する行だけに出す |

参照は複数を渡せ、宿題は「宿題の ID ← 元の議題の ID」のようにそれぞれを別の Identifier で示す。

## 設計根拠

List Item を使う製品固有の部品（Custom）として、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録する。

## 適用条件・保証

- 期限は、期限切れ・今日・それ以降の3段階で色を持ち、期限切れは太字にする。
- 段階の名前は部品が読み上げ用の文字で出し、色だけに頼らない。
- 間隔は 3px、行の高さは中身に合わせて変わる。
- 行の中に別の操作を置かない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の判断待ち・宿題の行を照合。
現在は Design System の見本だけで使い、画面での利用はない。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　List Item を使う Custom 部品として発行し、複数の参照・依頼元・遷移する行の Chevron を加えた。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、行（Row）の寸法としては公開しない。
