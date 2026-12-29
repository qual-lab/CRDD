# CMP-000081 Work Tree Item

成果物種別: 部品定義

- CMP ID: `CMP-000081`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [UDC-000005](../UDC-000005/component_definition.md)
- 移行の理由: Workbenchだけで使うため、製品固有の部品へ移した。
- 技術キー: `Components/WorkTreeItem`
- 対象資産版: `ds.6`
- 操作見本: [Work Tree Item](../../Design_System/Products/Workbench/Components/WorkTreeItem/work_tree_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:77,work-views:165）を照合。
作業の名称・識別子・状態・補足を、階層の一行の中で組み立てる Custom 部品。
行の操作は Tree Item。
Milestone・Objective・Task の階層で名称の強さを変える。
状態名と意味色は利用側が渡す。
Variant は Primary（単独の行・Tree）・Grid（列を持つ行）・Timeline（日程の行）で、置く行に合わせて利用側が明示する（既定は Primary）。
Variant は自身の属性で決め、置き場所の行の属性をたどらない。
Grid では名称と識別子の間（1px）と識別子の行の最小高（21px）を持つ。
Primary と Timeline では持たず、Timeline は名称を1行に省略する。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000015](../CMP-000015/component_definition.md) 第2版
- [CMP-000036](../CMP-000036/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　Tree・Board・Timeline・Dependency・Charts の再設計で発行し、Primary・Grid・Timeline を自身の Variant にした（置き場所の行の属性をたどる規則を撤去）。
継承の判断：List Item・Tree Item・Container 等をそのまま置き、それらの属性を変えないため、継承ではなく利用とする。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
状態の種別を status の tone にした（旧 meaning）。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
