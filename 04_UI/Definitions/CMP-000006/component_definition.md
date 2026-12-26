# CMP-000006 Icon Button

成果物種別: 部品定義

- CMP ID: `CMP-000006`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 技術キー: `Components/IconButton`
- 対象資産版: `ds.6`
- 操作見本: [Icon Button](../../Design_System/Components/IconButton/icon_button.html)

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （icons:43,work-desk:319）を照合。
通常時台座なし。
Primary／Toggle／Navigation、Tooltip、無効、Focus。
中身は Icon または Avatar を子として一つだけ受け取り（受け取る部品は組み立てる側の直接利用として数える）、図柄の寸法は中身の Variant が決める。
Icon Button は操作領域、状態（Hover・Pressed・Disabled・Selected・Focus）、Tooltip、読み上げる名前を持つ。
操作できる要素を中に入れず、汎用の入れ物にしない。
プロフィールのような人物の入口も、専用部品を作らず Icon Button と Avatar で組む。
Variant は一回の操作の Primary、設定を保つ Toggle、機能の入口の Navigation の3つとし、behavior で一つだけ選ぶ。
Primary は behavior を省略し（型の値は Action）、Toggle と Navigation はその名前を渡す。
Navigation は現在地を aria-current で示し、Toggle の選択（aria-pressed）とは異なる。
現在地を押し直しても外れず、二つの属性を同時に持つ組合せは型で禁止する。
旧 [CMP-000042](../CMP-000042/component_definition.md) Navigation Item を Navigation として統合した。
置き場所（ツール帯など）は Variant にしない。
Primary と Toggle の外寸は固定の幅・高さを持たず、上下左右の余白と中身の寸法から決まる（例：Icon 20px なら 36px、16px なら 32px、Avatar 32px なら 48px）。
Navigation も外寸は図柄（Icon の Small）と上下左右の余白（12px）で決まり、44px の正方形になる。
画面の高さでは変えない（D trial.27 は幅 44px 固定・高さを画面の高さに応じて 31〜46px で変えていたが、他の IconButton と決め方を揃える利用者の判断による）。
Navigation は現在地の縦の印・面と aria-current を自身で持ち、印は自身の外側の先頭に置く（D trial.27 と同じく帯の端に寄せる）。
印の幅と外側へ出す距離（6px）は Token、高さは構造として持つ。
外側へ出す距離は帯の幅とボタンの幅の差の半分に当たり、帯の幅を変えるときは合わせて見直す。
Primary は置いた場所の文字色を図柄と焦点の枠に受け継ぎ、Hover は受け継いだ色を10%、Pressed は15%重ねる。
Toggle の図柄の色は Icon Color として Icon Button が持ち、Avatar の色・枠・文字は Avatar が持つ。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000090](../CMP-000090/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第3版（候補）　責務を再配置し、Primary を置いた場所の前景色の継承に変え、Navigation の現在地の印・面を自身の内側に持たせた（配置先の要素への依存を撤去）。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
構成部品を自身が直接使う部品に限った（中身の Icon・Avatar は子として受け取る入力で、組み立てる側の直接利用として数える）。

第2版（候補）　操作名を共通のツールチップで示す。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
