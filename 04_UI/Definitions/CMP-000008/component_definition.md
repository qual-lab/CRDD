# CMP-000008 Split Button

成果物種別: 部品定義

- CMP ID: `CMP-000008`
- 定義版: 4
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/SplitButton`
- 対象資産版: `ds.6`
- 操作見本: [Split Button](../../Design_System/Products/Standard/Components/SplitButton/split_button.html)

## 概要と責務

主な操作と、それに関連する選択肢を隣り合わせにします。

左は選択を保持する切替、右はメニューを開く独立した操作とする。

<a id="k001"></a>
### K001 使い方と使い分け

主な操作と、それに関連する選択肢を隣り合わせに置く場面で使う。
Variant は Primary だけとする。
左は一回の操作でなく切替で、Action 型は利用実績確認後とする。

## 設計根拠

- 左は Button の Toggle（チェック印なし）、右は短い区切り線と下向き矢印のメニュー操作とする。
- 外枠は一重で、高さは標準操作高に合わせる。
- 矢印は Icon の XXSmall（12px）とし、原本の 13px から1px 小さい。

## 適用条件・保証

- 主操作とメニューは独立して活性・無効になる。左右はそれぞれ実際の `disabled` で無効にできる。
- 0件で OFF のときは両方無効、0件で ON のときは左だけ有効とする。
- メニューを開いても左の切替は変わらず、選択（Selected）と展開（Expanded）は独立に表す。
- 展開は右の操作の `aria-expanded="true"` で示す。
- Esc でメニューを閉じ、右の操作（トリガー）へ焦点を戻す。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:59）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

### 見本の並べ方

- Variations は Variant を分けず、「操作対象」の列で左・主操作（選択状態 OFF・ON）と右・メニュー（開閉状態 OFF・ON）の行を作る。
- 各セルは左右の全体を描き、Hover・Pressed・焦点は比べる側だけに付ける。
- 右の開閉状態 ON はメニューを開いたまま並べ、焦点はメニューの項目でなくトリガーに描く（開いたメニューの無効は成り立たないため「—」）。
- Preview では、左の選択を保ったまま右を開閉し、Esc で閉じてトリガーへ焦点が戻ることを確かめる。

## 履歴

第4版（候補）　構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。（定義版は承認まで据え置く）
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
切替の入力を pressed・onPressedChange にした（旧 on・change）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
メニューの位置は Popover が決め、起点との間だけを Menu.Offset で渡す。
配置の CSS を Button から分けた。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
操作の本体・重ね表示の属性を、部位 MainButton・Popover で受ける（旧 MainBackground・Menu.Offset ほか）。

第4版　CMP-000008 の責務を再配置。

第3版　矢印の説明を共通化し、左右の焦点とモードを区別する。

第2版　一時表示の位置・終了はCMP-000030に委ね、選択指示は利用側に残す。

第1版　共通設計 ds.2 の粒度見直しで発行。
