# CMP-000096 Section Navigation

成果物種別: 部品定義

- CMP ID: `CMP-000096`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/SectionNavigation`
- 対象資産版: `ds.6`
- 操作見本: [Section Navigation](../../Design_System/Products/Standard/Components/SectionNavigation/section_navigation.html)

## 概要と責務

一つの長い内容の中で、読みたい節へ移り、いま読んでいる節を確かめます。

節の本文を含み、送る領域と現在地を自身が持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| 場面 | 使うもの |
|---|---|
| 続けて読める内容の、節の間を移る | Section Navigation |
| 同じ場所の内容を切り替える | [Tabs](../CMP-000011/component_definition.md) と [Tab Panel](../CMP-000095/component_definition.md) |

## 設計根拠

- 切り替える本文を持たないため、読み上げはナビゲーション（nav）とし、現在地を aria-current で示す。
- 現在地は背景を塗らず、文字の色と下線で示す。
- 高さや下線の太さが Tabs と同じ値でも、役割が違うため別の Token を持つ。

## 適用条件・保証

- 節を押すと、その節の見出しへ焦点が移る。ページ全体は送らない。
- 短い最後の節は先頭まで送れないため、押した節を、次に手で送るまで現在地に保つ。
- 手で送ると現在地が追従し、最後まで送ると最後の節を現在地にする。
- 利用側は、公開の処理 `visit` で節を指して送れる。別の画面から、節を指して開いたときに使う。
- 高さは、固定（Fixed）か、置いた面の残り（Fill）を選ぶ。
- `defaultValue` は最初の現在地だけを決め、本文の位置は動かさない。

## 検証・未決事項

操作見本は架空データで、実環境・実機・読み上げソフトは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[Tabs](../CMP-000011/component_definition.md) の Variant「Anchor」（公開入口 TabsAnchor）から独立させた（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
意匠・寸法・動きは変えていない。
節を指して送る処理（visit）を公開し、高さの決め方を選べるようにした。
