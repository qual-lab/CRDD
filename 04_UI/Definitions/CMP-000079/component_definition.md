# CMP-000079 Attention Item

成果物種別: 部品定義

- CMP ID: `CMP-000079`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [UDC-000004](../UDC-000004/component_definition.md)
- 移行の理由: Workbenchだけで使うため、製品固有の部品へ移した。
- 技術キー: `Components/AttentionItem`
- 対象資産版: `ds.6`
- 操作見本: [Attention Item](../../Design_System/Products/Workbench/Components/AttentionItem/attention_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の判断待ち・宿題の行を照合。
期限のある項目の一行を、List Item の Detailed で表す。
上の補足に期限（13px）と参照の Identifier、表題（14px・600）、下の補足（13px）を置き、間隔は3px、高さは中身に合わせる。
参照は複数を渡せ、宿題は「宿題の ID ← 元の議題の ID」のようにそれぞれを別の Identifier で示す。
宿題には依頼元を下の補足に添える。
遷移する行だけ Chevron を出し、行の中に別の操作を置かない。
期限切れ・今日・それ以降の3段階の色を持ち、どの段階に当たるかは利用側が判定する。
段階の名前は部品が読み上げ用の文字で出し、色だけに頼らない。
List Item を使う製品固有の部品（Custom）として、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録する。
現在は Design System の見本だけで使い、画面での利用はない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000014](../CMP-000014/component_definition.md) 第3版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000015](../CMP-000015/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　List Item を使う Custom 部品として発行し、複数の参照・依頼元・遷移する行の Chevron を加えた。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
大きさは部品自身の Container だけで指定し、行（Row）の寸法としては公開しない。
