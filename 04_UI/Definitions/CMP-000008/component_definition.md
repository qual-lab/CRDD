# CMP-000008 Split Button

成果物種別: 部品定義

- CMP ID: `CMP-000008`
- 定義版: 4
- 状態: 発行済み・内容未承認
- 技術キー: `Components/SplitButton`
- 対象資産版: `ds.6`
- 操作見本: [Split Button](../../Design_System/Components/SplitButton/split_button.html)
- 素材キー: down
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:59）を照合。主操作とメニューの独立活性。0件OFFは両方無効、0件ONは左だけ有効。Escで閉じて右に焦点を戻す。Action型は利用実績確認後。個別採用と本体移植は未決。
Variant は Primary だけとし、左は Button の Toggle（チェック印なし）、右は短い区切り線と下向き矢印のメニュー操作とする。
外枠は一重で、高さは標準操作高に合わせる。
メニューを開いても左の切替は変わらず、選択（Selected）と展開（Expanded）は独立に表す。
展開は右の操作の `aria-expanded="true"` で示す。
Variations は Variant を分けず「操作対象」の列で左・主操作（選択状態 OFF・ON）と右・メニュー（開閉状態 OFF・ON）の行を作る。
各セルは左右の全体を描き、Hover・Pressed・焦点は比べる側だけに付ける。
右の開閉状態 ON はメニューを開いたまま並べ、焦点はメニューの項目でなくトリガーに描く（開いたメニューの無効は成り立たないため「—」）。
左右はそれぞれ実際の `disabled` で無効にでき、Preview で左の選択を保ったまま右を開閉し、Esc で閉じてトリガーへ焦点が戻ることを確かめる。
矢印は Icon の XXSmall（12px）とし、原本の 13px から1px 小さい。

## 構成部品

- [CMP-000005](../CMP-000005/component_definition.md) 第3版
- [CMP-000043](../CMP-000043/component_definition.md) 第1版
- [CMP-000044](../CMP-000044/component_definition.md) 第1版
- [CMP-000090](../CMP-000090/component_definition.md) 第1版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000089](../CMP-000089/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第4版（候補）　構成部品の重ね表示（Dialog・Popover・Tooltip）を Components へ移した後継に付け替えた。（定義版は承認まで据え置く）

第4版　CMP-000008 の責務を再配置。

第3版　矢印の説明を共通化し、左右の焦点とモードを区別する。

第2版　一時表示の位置・終了はCMP-000030に委ね、選択指示は利用側に残す。

第1版　共通設計 ds.2 の粒度見直しで発行。
