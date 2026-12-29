# UDC-000005 Work Tree Item

成果物種別: 部品定義

- UDC ID: `UDC-000005`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000081](../CMP-000081/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/WorkTreeItem`
- 対象資産版: `ds.6`
- 操作見本: [Work Tree Item](../../Design_System/Products/Workbench/Components/WorkTreeItem/work_tree_item.html)

## 概要と責務

作業の名称・識別子・状態・補足を、階層の一行の中で組み立てます。

計画と作業の一行の内容を、Tree Item の中で組み立てる Custom 部品。
名称・Identifier・状態（Badge の Dot）・補足を持つ。
行の操作は Tree Item が持ち、この部品は遷移・判定を持たない。

<a id="k001"></a>
### K001 使い方と使い分け

Variant は、置く行に合わせて利用側が明示する（既定は Primary）。
行の中の表現だけが変わる。

| Variant | 置く行 | 違い |
|---|---|---|
| Primary | 単独の行・Tree | 名称と識別子の間・識別子の行の最小高を持たない |
| Grid | 列を持つ行 | 名称と識別子の間（1px）と、識別子の行の最小高（21px）を持つ |
| Timeline | 日程の行 | 名称と識別子の間・識別子の行の最小高を持たず、名称を1行に省略する |

## 設計根拠

Variant は自身の属性で決め、置き場所の行の属性をたどらない。

## 適用条件・保証

- Milestone・Objective・Task の階層で、名称の強さを変える。
- 絞り込みで親が見えないときは、親の表示を前に置く。
- 状態の名前と意味色、補足の文言は、利用側が渡す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:77,work-views:165）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　Tree・Board・Timeline・Dependency・Charts の再設計で発行し、Primary・Grid・Timeline を自身の Variant にした（置き場所の行の属性をたどる規則を撤去）。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
状態の種別を status の tone にした（旧 meaning）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
