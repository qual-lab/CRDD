# UDC-000002 Changed File Item

成果物種別: 部品定義

- UDC ID: `UDC-000002`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 旧 ID: [CMP-000077](../CMP-000077/component_definition.md)
- 所属: [UI-000021](../UI-000021/ui_definition.md)
- 技術キー: `Components/ChangedFileItem`
- 対象資産版: `ds.6`
- 操作見本: [Changed File Item](../../Design_System/Products/Workbench/Components/ChangedFileItem/changed_file_item.html)

## 概要と責務

変更したファイルの種別・名前・フォルダーを一行で読み分けます。

List Item の Primary に、変更の種別の印を加えて一行を表す。
並び・選択の方式は List、件数・差分は利用側が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

作業ツリー・履歴の変更ファイルの行に使う。

| 位置 | Primary（二段） | Compact（一段） |
|---|---|---|
| 先頭 | 変更の種別の印 | 同じ |
| 本文 | 上にファイル名、下にフォルダー。長いパスは途中を省略する | フォルダー、ファイル名の順に続けて置く。入りきらないときは、フォルダーの途中から省く |
| 末尾の補足 | 追加・削除した行数（lines）など | 同じ |

- どちらを使うかは、置く側が一覧の実際の幅から決め、一つの一覧の中では混ぜない。
- 省いた文字は見た目だけで、渡されたパス（path）は変えない。同じ名前のファイルも、パスで区別する。
- 一段では、パスの全体をツールチップで示す。
- 幅が足りないときは、先頭のフォルダーとファイル名を残して途中を省く。途中は、ファイルに近いフォルダーから残す。

| 種別 | 印 |
|---|---|
| Added | A |
| Modified | M |
| Deleted | D |
| Renamed | R |
| Untracked | ? |
| Conflicted | ! |
| Submodule | S |
| Unknown（不明） | — |

## 設計根拠

- List Item を使う製品固有の部品（Custom）として、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録する。
- List Item / Primary を根に直接置き、背景の全状態・焦点・文字・選択の印・補足の色・最小の高さ・間隔はその値を使う。
- 余白だけを、作業ツリーの密度に合わせて自身の値（上下 cell-y・左右 file-x）にする。List Item の内部の変数は上書きしない。
- 表題と補足の行間は List Item の公開入力（Tight）で詰め、List Item の中の要素を指定しない。
- 印の色は、種別ごとの Semantic Token としてこの部品が持つ。
- 行数は「+n −n」で示し、Diff Viewer の件数と同じ書式・同じ色の元（追加・削除の色）を使う。

## 適用条件・保証

- 印の色は Hover・選択中・焦点でも変えない。行数の色も Hover・選択で変えない。
- 種別の名前（印の意味）は、Tooltip の説明と読み上げ用の文字で示す。
- 行の名前は内容から作るため、末尾の補足も読み上げる。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 の変更ファイルの行を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

一段の表示（Compact）を加えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/split-and-density.md)）。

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
見た目の継承をやめ、List Item / Primary を根に直接置く形へ変えた。
公開する属性の名前は変えていない。
