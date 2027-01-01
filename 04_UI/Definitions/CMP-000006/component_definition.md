# CMP-000006 Icon Button

成果物種別: 部品定義

- CMP ID: `CMP-000006`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/IconButton`
- 対象資産版: `ds.6`
- 操作見本: [Icon Button](../../Design_System/Products/Standard/Components/IconButton/icon_button.html)

## 概要と責務

繰り返し使う操作を、図柄だけで簡潔に示します。

操作領域、状態（Hover・Pressed・Disabled・Selected・Focus）、Tooltip、読み上げる名前を持つ。
中身は Icon または Avatar を子として一つだけ受け取る（受け取る部品は組み立てる側の直接利用として数える）。
操作できる要素を中に入れず、汎用の入れ物にしない。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 | behavior |
|---|---|---|
| Primary | 一回の操作 | 省略する（型の値は Action） |
| Toggle | 設定を保つ切替 | Toggle |
| Navigation | Function Bar の機能の入口 | Navigation |

- behavior で一つだけ選ぶ。
- Navigation は現在地を aria-current で示し、Toggle の選択（aria-pressed）とは異なる。現在地を押し直しても外れない。
- プロフィールのような人物の入口も、専用部品を作らず Icon Button と Avatar で組む。
- 置き場所（ツール帯など）は Variant にしない。

## 設計根拠

### 外寸

外寸は、固定の幅・高さを持たず、中身の寸法と上下左右の余白から決まる。
図柄の寸法は中身の Variant が決める。

| Variant | 中身 | 外寸 |
|---|---|---|
| Primary・Toggle | Icon 20px | 36px |
| Primary・Toggle | Icon 16px | 32px |
| Primary・Toggle | Avatar 32px | 48px |
| Navigation | Icon の Small、余白は自身の12px | 44px の正方形 |

Navigation の外寸は画面の高さでは変えない。
D trial.27 は幅 44px 固定・高さを画面の高さに応じて 31〜46px で変えていたが、他の Icon Button と決め方を揃える利用者の判断による。

### Navigation の現在地

- 現在地の縦の印・面と aria-current は、Navigation が自身で持つ。
- 印は自身の外側の先頭に置く（D trial.27 と同じく帯の端に寄せる）。
- 印の幅と外側へ出す距離（6px）は Token、高さは構造として持つ。
- 外側へ出す距離は帯の幅とボタンの幅の差の半分に当たり、帯の幅を変えるときは合わせて見直す。
- 旧 [CMP-000042](../CMP-000042/component_definition.md) Navigation Item を Navigation として統合した。

### 色

- 通常時は台座なし。
- Primary は置いた場所の文字色を図柄と焦点の枠に受け継ぎ、Hover は受け継いだ色を10%、Pressed は15%重ねる。
- Toggle の図柄の色は Icon.Fill として Icon Button が持ち、Avatar の色・枠・文字は Avatar が持つ。

## 適用条件・保証

- どの Variant も、Tooltip・読み上げる名前・無効・Focus を持つ。
- aria-current と aria-pressed を同時に持つ組合せは型で禁止する。
- 質感は、テーマが質感の役割に値を持つときだけ現れる。
  Toggle と Navigation が、選択中だけ受ける。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （icons:43,work-desk:319）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第3版（候補）　責務を再配置し、Primary を置いた場所の前景色の継承に変え、Navigation の現在地の印・面を自身の内側に持たせた（配置先の要素への依存を撤去）。
構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。
構成部品を自身が直接使う部品に限った（中身の Icon・Avatar は子として受け取る入力で、組み立てる側の直接利用として数える）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
切替の入力を pressed・onPressedChange にした（旧 on・change）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
置いた側から呼べる処理（公開の Methods）として focus を加えた。

第2版（候補）　操作名を共通のツールチップで示す。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
