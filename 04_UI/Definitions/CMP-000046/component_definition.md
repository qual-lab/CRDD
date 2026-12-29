# CMP-000046 List

成果物種別: 部品定義

- CMP ID: `CMP-000046`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/List`
- 対象資産版: `ds.6`
- 操作見本: [List](../../Design_System/Products/Standard/Components/List/list.html)

## 概要と責務

複数の記録から、確認したい対象を選びます。

集合・順序・グループ・選択の方式を持つ。

<a id="k001"></a>
### K001 使い方と使い分け

| Variant | 場面 |
|---|---|
| Primary | 一つの並び |
| Section | 見出し付きのグループの並び |

## 設計根拠

- 選択なし・単一・複数は、利用側が指定する振る舞いとして扱い、Variant にしない。
- 範囲選択、グループ内の一括選択、絞り込み外の選択の区別を共通に持つ。

## 適用条件・保証

- Section は、グループの見出し（名前・件数・補足・開閉）とグループ内の字下げを持つ。件数は、絞り込み中に表示件数と総数を示す。
- 0件の表示は State View を利用側が渡す。Section ではグループごとに0件を示せる。
- 畳んだグループを0件と扱わない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （topic-desk:98,review-desk:391）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　構成部品を自身が直接使う部品に限った（children の List Item と empty の State View は受け取る入力で、組み立てる側の直接利用として数える）。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
節の開閉を expanded・onToggle にした（旧 collapsed・toggle）。
真偽が逆になり、省くと開く。
複数選択の件数は selectedCount、切替は pressed・onPressedChange にした（旧 selected・on・change）。
見本の操作中の見た目は、公開入力を持たず、閲覧画面が固定する。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。
この部品が決して描かない部位の属性は、理由を定義に書いて公開から外した。
行へ焦点を移す処理を、置いた側から呼べる focus として公開した（旧 control）。
移せる行がなければ false を返し、別の行へは移さない。
複数選択の切替とまとめての選択を [Multi Selection Control](../CMP-000097/component_definition.md) として独立させ、一つの公開入口にした（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
選択の計算（choose・bulk・scope・rangeSelection）は List と一緒に公開する。

第1版　PAT-000001 の責務を再配置。
