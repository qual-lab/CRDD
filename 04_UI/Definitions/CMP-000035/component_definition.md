# CMP-000035 Link

成果物種別: 部品定義

- CMP ID: `CMP-000035`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Link`
- 対象資産版: `ds.6`
- 操作見本: [Link](../../Design_System/Products/Standard/Components/Link/link.html)

## 概要と責務

別の資料やページ内の参照先へ移動します。

遷移だけを担い、`a` 要素で包む。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 使うもの |
|---|---|
| 別の資料やページ内の参照先へ移動する | Link |
| ダイアログ・展開・編集を始める | Button |
| 別タブへ複製する | Icon Button |

実行操作をリンクに見せない。
Variant は Primary だけで、内容は文字・図柄・両方から選ぶ。

## 設計根拠

- 原本は全て button 要素で、多くは下線がなく（ファイル本文と依存参照だけに下線）、Hover は背景だけが変わる。このため、Hover は背景、Pressed は Hover と同じにした（意図的な正規化）。
- 不正な URL は状態 Invalid とし、無効（Disabled）と区別する。

## 適用条件・保証

### 移動と名前

- 内部は同じタブ、外部は別タブで開く。
- 図柄だけのリンクは、読み上げる名前を必須にする。
- 文字の選択・コピーは妨げない。

### 状態

状態は Default・Hover・Pressed・Disabled・Invalid とし、Focus は重ねて示す。

- Hover は背景だけを変え、文字色・下線は変えない。Invalid には Hover の背景を付けない。
- Disabled は文字を残して灰色にし、移動を止め、支援技術へ無効を伝える。Tab で通過させ、クリック・Enter でも移動しない。
- Disabled の理由は必要な場合だけ添え、焦点に頼らず、リンクの隣に文字で示す。
- Invalid は検査で拒否した参照先（移動先が不明なリンク、不正な URL）で、元の名前を残して Disabled と同じ灰色にし、警告の図柄を添える。警告を示したまま到達でき、理由は Tooltip で示す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （review-desk:304,daily-summary:113）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

下線を持たないことは人の判断待ち。

## 履歴

第1版（候補）　構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。（定義版は承認まで据え置く）
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第1版　選定案から独立抽出。
