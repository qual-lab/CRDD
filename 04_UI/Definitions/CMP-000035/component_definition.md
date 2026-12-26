# CMP-000035 Link

成果物種別: 部品定義

- CMP ID: `CMP-000035`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Link`
- 対象資産版: `ds.6`
- 操作見本: [Link](../../Design_System/Components/Link/link.html)
- 素材キー: warning
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:304,daily-summary:113）を照合。
遷移だけを担い、`a` 要素で包む。
内部は同じタブ、外部は別タブで開く。
ダイアログ・展開・編集の開始は Button、別タブへの複製は Icon Button とし、実行操作をリンクに見せない。
Variant は Primary、内容は文字・図柄・両方。
状態は Default・Hover・Pressed・Disabled・Invalid とし、Focus は重ねて示す。
図柄だけのリンクは読み上げる名前を必須にする。
無効時は文字を残して灰色にし、移動を止め、支援技術へ無効を伝える。
無効のリンクは Tab で通過させ、クリック・Enter でも移動しない。
理由は焦点に頼らず、リンクの隣に文字で示す。
移動先が不明なリンク（Invalid）は警告を示したまま到達できる。
不正なURLは状態 Invalid とし、無効（Disabled）と区別する。
元の名前を残して灰色にし、警告の図柄を添え、理由は Tooltip で示す。
文字の選択・コピーは妨げない。
原本は全て button 要素で、多くは下線がなく（ファイル本文と依存参照だけに下線）、Hover は背景だけが変わるため、Hover は背景、Pressed は Hover と同じにした（意図的な正規化）。
下線を持たないことは人の判断待ち。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000090](../CMP-000090/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第1版（候補）　構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。（定義版は承認まで据え置く）

第1版　選定案から独立抽出。
