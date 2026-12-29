# CMP-000076 Execution Monitor

成果物種別: 部品定義

- CMP ID: `CMP-000076`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [UDC-000001](../UDC-000001/component_definition.md)
- 移行の理由: Workbenchだけで使うため、製品固有の部品へ移した。
- 技術キー: `Components/ExecutionMonitor`
- 対象資産版: `ds.6`
- 操作見本: [Execution Monitor](../../Design_System/Products/Workbench/Components/ExecutionMonitor/execution_monitor.html)
- 素材キー: signal flag monitor repo time close back down
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （monitor:21,monitor:34,monitor:71）を照合。
Variant は Primary のみ。
Title Bar に置く入口で、実行中・判断待ちの件数を図柄と区切り線で並べ、閉じているときは Tooltip に現在の作業領域の状況とリポジトリ全体の件数を示す。
PC は Popover、狭い幅は全面の Dialog で開く。
閉じる操作・Esc・外側の操作・ブラウザーの戻るで閉じ、閉じると焦点を入口へ戻し、元の画面の選択とスクロールを変えない。
一覧はリポジトリ単位で受け取り、現在の作業領域を先頭に作業領域ごとの List の Section で示す。
行は List Item で組み、現在の印・Task 名・状態・試行 ID・AI・段階・経過時間・Chevron を置く。
一覧の取得・閲覧の権限・行の行き先の決定は利用側が持ち、選んだ行は作業領域・Task・試行を区別して渡す。
取得中・取得不能・閲覧範囲外は 0 件として描かない。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000014](../CMP-000014/component_definition.md) 第3版
- [CMP-000046](../CMP-000046/component_definition.md) 第1版
- [CMP-000015](../CMP-000015/component_definition.md) 第2版
- [CMP-000036](../CMP-000036/component_definition.md) 第1版
- [CMP-000063](../CMP-000063/component_definition.md) 第1版
- [CMP-000060](../CMP-000060/component_definition.md) 第1版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000006](../CMP-000006/component_definition.md) 第3版
- [CMP-000089](../CMP-000089/component_definition.md) 第1版
- [CMP-000088](../CMP-000088/component_definition.md) 第1版
- [CMP-000090](../CMP-000090/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、Title Bar の入口・PC の Popover・狭い幅の全面の Dialog・List Item の行で作り直した。
構成部品から Menu・Menu Item を外し、配置先の親からの規則を撤去した。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
開く処理を onOpen にした（旧 open）。
件数の間の区切り線の長さを自身の Token にした。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
区切り線の属性を、Divider と同じ Separator.Container で受ける（旧 Separator.HeightMode）。
