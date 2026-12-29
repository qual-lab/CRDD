# CMP-000049 Tree Item

成果物種別: 部品定義

- CMP ID: `CMP-000049`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TreeItem`
- 対象資産版: `ds.6`
- 操作見本: [Tree Item](../../Design_System/Products/Standard/Components/TreeItem/tree_item.html)

## 概要と責務

階層の一行です。
Primary・Grid・Timeline・Base の4つの並べ方を持ちます。

行の深さ・開閉・選択を持つ。
名称・状態などの内容は利用側が渡す。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | Tree の行 |
| Grid | Tree Grid の行 |
| Timeline | 名称の領域と時間の領域を持つ行 |
| Base | 行の中の配置と、開いたときに行の下に出す内容を利用側が渡す行 |

## 設計根拠

- 部位は Indent・Disclosure・Content とする。Content は、Grid では Cell、Timeline では NameArea と時間の領域になる。
- Base は、インデント・開閉・選択の面・Hover・焦点・キーだけを持つ。
- 葉は開閉の印を出さず、名称の開始位置を子を持つ項目とそろえる。

## 適用条件・保証

- 状態は未選択・選択中 × Default・Hover とし、焦点は重ねる。
- 選択は背景と左端の印で示し、文字の色と太さは変えない。
- 閉じた枝の中に選択があるときは、背景を変えずに左端の印だけを残す。
- 開閉の印は行の中の別の操作で、押しても選択しない。
- Base で開いた行の下の本文は treeitem の外の関連領域（role=region、名前は見出しの行）に置き、図や操作を見出しの treeitem の中に入れない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:282,work-views:186,work-desk:77,work-graph:102）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

Variations は Variant ごとに葉と子を持つ項目の行を作り、選択状態と開閉状態を並べる。

## 履歴

第1版（候補）　選定案から独立抽出し、Base の Variant と、閉じた枝の中の選択の印を追加した。
Base の行の下の本文を treeitem の外の関連領域にし、行の面の無効を data-disabled で示すようにした。
Timeline の行の区切り線と、行の面を透明にして時間の領域へ面を描く決まりを Timeline から Tree Item の Timeline へ移した（Timeline が Tree Item の内部の要素を指定しない）。焦点の位置・開閉の最小の高さ・名称の区切りの太さを Token にした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択と開閉の処理を onSelect・onToggle にした（旧 select・toggle）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
