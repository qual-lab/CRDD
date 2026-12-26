# CMP-000045 Breadcrumb

成果物種別: 部品定義

- CMP ID: `CMP-000045`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Breadcrumb`
- 対象資産版: `ds.6`
- 操作見本: [Breadcrumb](../../Design_System/Components/Breadcrumb/breadcrumb.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （work-desk:260）を照合。
祖先への移動と、末尾の現在地を示す。
祖先は URL への遷移なら Link、ファイルの表示でフォルダーの階層を切り替えるように URL を持たない切替なら操作とする。
現在地は操作できない文字で、区切りは読み上げない。
現在地は Tab の順序に入らず、焦点を移すときだけ受ける。
押した祖先が消えたときは焦点を新しい現在地へ移す。
常に1行で表示し、ファイルを選び直しても高さを変えない（本文の閲覧位置を動かさない）。
幅が足りないときは中間の祖先から順に「…」へ畳み、直前の祖先と先頭の祖先は最後に畳む。
畳んだ祖先は「…」のメニューから選べ、キーボードとタッチで操作できる。
祖先をすべて畳んでも収まらないときだけ現在地の名称を省略し、全文はポインターの説明と「…」のメニューの現在地の項目で読める。
この1行の扱いは D trial.27（全階層を折り返す）と異なり、人の指示による。
閲覧履歴や ID の列とは区別する。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000035](../CMP-000035/component_definition.md) 第1版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000043](../CMP-000043/component_definition.md) 第1版
- [CMP-000044](../CMP-000044/component_definition.md) 第1版
- [CMP-000089](../CMP-000089/component_definition.md) 第1版
- [CMP-000090](../CMP-000090/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　選定案から独立抽出し、見本に祖先が URL を持つ場合（Link）の例を操作の例と並べた。
置き場所より長い階層が畳まれない不具合を是正し、現在地の焦点の扱いを定めた。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。