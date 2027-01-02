# CMP-000017 Progress Bar

成果物種別: 部品定義

- CMP ID: `CMP-000017`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/ProgressBar`
- 対象資産版: `ds.6`
- 操作見本: [Progress Bar](../../Design_System/Products/Standard/Components/ProgressBar/progress_bar.html)

## 概要と責務

一つの値の進み具合を全体に対する割合で示します。

Variant は Primary だけとする。

<a id="k001"></a>
### K001 使い方と使い分け

一つの値の進み具合を示す場面で使う。
推移や状態の内訳は Line Chart・Bar Chart で示し、これで代用しない。

見出し（例：完了）は既定で棒の左に出す。
何の進み具合かが置き場所から分かるときは隠して、読み上げの名前だけに使える。

## 設計根拠

色の Default／Success／Warning／Error は利用側が決め、100％でも自動で変えない（Success にしない）。
Default は、主系列の色を画面の下地へ寄せた色（Semantic/Base/Data/Progress/Color）とし、操作の強調と張り合わないようにする。
溝は Semantic/Base/Data/ProgressTrack/Color とし、Default の色は、溝との対比が3に届くところまで自動で濃くする。

## 適用条件・保証

- 分母がある 0％と、算出できない場合を区別する。
- 棒は置き場所の幅に伸び、置き場所が棒の最小の長さ・値の枠の最小の幅を appearance で渡したときはその長さにする。

## 検証・未決事項

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （daily-summary:116）を照合。
試行での利用を複数画面への組込実績とは扱わない。
[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第2版（候補）　棒の最小の長さと数値の最小の幅を公開入力 appearance（Track.MinWidth・Value.MinWidth）にし、置き場所から内部の変数で受け取る方式をやめた。
間隔と既定の棒の長さを Token にした。
意匠と配置の差は、定義から生成する公開入力 appearance（部位 → 属性 → 状態）で受ける。
旧入力は trackWidth・valueWidth。
寸法は [Frame](../CMP-000091/component_definition.md) から受け継ぎ、構成部品の属性は部位ごとの ID で受ける。

第2版　CMP-000017 の責務を再配置。

第1版　共通設計 ds.2 の粒度見直しで発行。
