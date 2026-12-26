# CMP-000055 Dependency

成果物種別: 部品定義

- CMP ID: `CMP-000055`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Dependency`
- 対象資産版: `ds.6`
- 操作見本: [Dependency](../../Design_System/Components/Dependency/dependency.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-graph:123,work-graph:183,work-graph:433）を照合。
依存の向きを持つ項目の配置・経路・分岐と合流・配線・表示範囲・パン・拡大縮小を持つ。
旧 Dependency Graph の責務を引き継ぎ、旧 Graph Edge の線は Edge の部位として持つ。
依存だけを配線し、関連の参照は配線しない。
選択の経路を他の配線と区別する。
別の項目を選んでも、表示の位置・パン・倍率を変えない。
経路だけの表示から戻ると、前の位置と倍率へ戻す。
範囲外の依存は、向き・相手・件数・移動先を示す。
配置の向き（自動・縦方向・横方向）、倍率、全体表示、選択した項目への移動を持つ。
自動の向きは、描画領域の幅が 1020px 未満で縦、それ以上で横にする。
選択した項目が表示に含まれないときは「絞り込みを解除して選択へ」とし、絞り込みの解除・親の展開・選択の指定は利用側が行う。
まとまりの見出しは利用側が持つ。
倍率は通常 25〜200% とし、全体表示は 150% を上限とする。
全体表示が下限を下回る大きな図でも全体を収める。
移動と拡大縮小の計算・入力は Image Viewer と共有する内部 module とする。
移動はドラッグ・一本指、拡縮は焦点中のホイール・二本指・＋／−で行い、ページのスクロールやブラウザーの拡大を奪わない。
ダブルクリック／ダブルタップで原寸と全体表示を切り替える。
連続した拡縮はポインターの位置、ボタンでの拡縮は表示の中央を基準にする。
項目の上から始めたドラッグは移動に使わず、項目の選択と競合させない。
倍率の操作は Zoom Control で行い、複数の図を1組の Zoom Control で操作するときは利用側が対象を切り替える。
図の外の1組の Zoom Control で操作する場合は内部の Zoom Control を外し（zoomTools=false）、焦点・ポインターが入った図を対象にする（control・zoom・activate）。
図ごとの倍率・位置・向きは安定ID（memoryId）ごとに保ち、折り畳みからの再展開や対象の切替の後に戻す。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000056](../CMP-000056/component_definition.md) 第1版
- [CMP-000059](../CMP-000059/component_definition.md) 第1版
- [CMP-000080](../CMP-000080/component_definition.md) 第1版
- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000010](../CMP-000010/component_definition.md) 第3版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000087](../CMP-000087/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、移動と拡大縮小を Image Viewer と共有する内部 module へ移し、倍率の操作を Zoom Control にした。
複数の図を図の外の1組の Zoom Control で操作する入口と、図ごとの倍率・位置・向きを安定IDで戻す保持を加えた。
