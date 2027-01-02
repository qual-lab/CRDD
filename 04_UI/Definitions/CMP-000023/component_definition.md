# CMP-000023 Bar Chart

成果物種別: 部品定義

- CMP ID: `CMP-000023`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/BarChart`
- 対象資産版: `ds.6`
- 操作見本: [Bar Chart](../../Design_System/Products/Standard/Components/BarChart/bar_chart.html)

## 概要と責務

区分ごとの値を棒の長さで比べます。

凡例とは独立する。

<a id="k001"></a>
### K001 使い方と使い分け

区分ごとの値を棒の長さで比べる場面で使う。

- Variant は Primary・Grouped・Stacked・PercentStacked から選び、向きは横・縦から選ぶ。
- 100％の積み上げは PercentStacked で示す。
- 円グラフは持たない。
- 0件・取得失敗は State View で示す。

## 設計根拠

- 旧 Distribution Bar を一般化した。
- 系列の色は、元の系列集合に対する ID の位置で自動に決め、並べ替え・絞り込み・追加でも変えない。部位 Series の色から、広い面に向く濃さで生成し、標準は Semantic/Base/Data/Primary/Color とする。
- 積み上げの棒は太さ12px、系列の間を2px空ける。枠や陰影を足さずに、隣の系列との境を分けるためである。

## 適用条件・保証

- 意味色は系列ごとに指定できる。
- 軸（Axis・GridLine・TickLabel）・値の文字（DataLabel）・溝（Track）は指定とする。
- 欠測は 0 と区別して描かない。
- 系列の間を空けても、系列の始まりと終わりの位置は値の割合のまま変えない。短い系列では間を縮め、値のある系列を消さない。
- 値があってすべて0の区分は溝だけを描き、すべて欠測の区分は描かない。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:111,work-desk:142,work-graph:113）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第2版（候補）　意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第2版　CMP-000023 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
