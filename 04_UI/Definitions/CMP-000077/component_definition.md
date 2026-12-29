# CMP-000077 Changed File Item

成果物種別: 部品定義

- CMP ID: `CMP-000077`
- 定義版: 1
- 状態: 廃止・移行済み
- 後継: [UDC-000002](../UDC-000002/component_definition.md)
- 移行の理由: Workbenchだけで使うため、製品固有の部品へ移した。
- 技術キー: `Components/ChangedFileItem`
- 対象資産版: `ds.6`
- 操作見本: [Changed File Item](../../Design_System/Products/Workbench/Components/ChangedFileItem/changed_file_item.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の変更ファイルの行を照合。
変更されたファイルの一行を、List Item の Primary に変更の種別の印を加えて表す。
印は Added・Modified・Deleted・Renamed・Untracked・Conflicted・Submodule・Unknown の8種別で、色は種別ごとの Semantic Token が持つ。
Hover・選択中・焦点でも印の色は変えない。
ファイル名を表題、フォルダのパスを補足に置き、長いパスは途中を省略する。
表題と補足の行間は List Item の公開入力（Tight）で詰め、List Item の中の要素を指定しない。
見た目は List Item / Primary を継承する（背景の全状態・焦点・文字・選択の印・補足の色・最小の高さ・間隔は List Item / Primary の Token への別名）。
余白だけを作業ツリーの密度に合わせて自身の値（上下 cell-y・左右 file-x）にし、List Item の内部の変数は上書きしない。
種別の名前は読み上げ用の文字で示し、行の名前は内容から作るため末尾の補足も読み上げる。
追加・削除した行数（lines）は末尾に「+n −n」で示し、Diff Viewer の件数と同じ書式・同じ色の元（追加・削除の色）を使う。
色は Hover・選択でも変えない。
List Item を使う製品固有の部品（Custom）として、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録する。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000014](../CMP-000014/component_definition.md) 第3版
- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000090](../CMP-000090/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#UI-000021~usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　List Item を使う Custom 部品として発行し、表題と補足の行間を List Item の公開入力で詰めるようにした（List Item の中の要素を指す規則を撤去）。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
見た目を List Item / Primary の継承に変えた（背景の全状態・焦点・文字・印・補足の色・最小の高さ・間隔は List Item / Primary の Token への別名、余白だけを自身の値 cell-y・file-x にする）。
List Item の内部の変数（--item-x・--item-y）の上書きを撤去した。
状態の印と増減の行数は自身の属性のまま。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
選択の処理を onSelect にした（旧 select）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
継承した属性も appearance で個別に渡せ、List Item と他の行は変わらない。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
