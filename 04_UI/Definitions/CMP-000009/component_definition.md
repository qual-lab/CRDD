# CMP-000009 Text Field

成果物種別: 部品定義

- CMP ID: `CMP-000009`
- 定義版: 3
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/TextField`
- 対象資産版: `ds.6`
- 操作見本: [Text Field](../../Design_System/Products/Standard/Components/TextField/text_field.html)

## 概要と責務

短い文字列を入力します。
候補を絞るときは検索用の欄を選びます。

自分の幅は持たず、置き場所の幅に合わせる（入力欄の幅は置き場所が決める）。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | 短い文字列の入力 |
| Search | 候補を絞る検索。先頭に虫眼鏡の印を持つ |

読取専用（ReadOnly）は、値を選択・複写でき、Tab で到達できる点で無効（Disabled）と分ける。

## 設計根拠

- Variant は上の二つとする。trial.27 では Standard（現 Primary）／Search。
- 単行の入力欄の外寸は標準操作高に合わせ、中身を上下中央に置く。
- Search の消去は Icon Button で示し、ブラウザー標準の消去は出さない。値があり、書き換えられるときだけ置く。消した後は入力欄へ焦点を戻す。

## 適用条件・保証

- 入力種別、消去、読取専用、無効、Invalid、Focus を扱う。
- 読取専用の見た目は、通常の境界を保つ。
- Invalid は境界の色で示す。
- 入力の中のキーを onKey で利用側が受けられる。
  文字の変換中のキーは渡さない。
- Focus の枠は外周に一重とし、境界の内側に描いて Invalid の色を隠さない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （button-controls:42,access-desk:10）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第3版への追加（候補）　入力の中のキーを受ける onKey と、焦点を移す focus を加えた。

第3版への追加（候補）　Search の消去を、ブラウザー標準から Icon Button へ替えた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/canvas-and-material.md#date-time)）。

第3版（候補）　責務を再配置し、幅を持たず置き場所の幅に合わせることを定めた。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
変更の通知を onChange にした（旧 set）。
渡した属性で class・style を置き換えられない。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第2版（候補）　表示ラベルとヒントの重複をなくし、焦点を外周にまとめる。

第1版（候補）　共通設計 ds.2 の粒度見直しで発行。
