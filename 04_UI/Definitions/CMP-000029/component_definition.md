# CMP-000029 Avatar

成果物種別: 部品定義

- CMP ID: `CMP-000029`
- 定義版: 2
- 状態: 発行済み・内容未承認
- 技術キー: `Components/Avatar`
- 対象資産版: `ds.6`
- 操作見本: [Avatar](../../Design_System/Components/Avatar/avatar.html)
- 素材キー: person
- 描画部品: CMP-000021

## 目的と採否

[全体設計](../UI-000021/ui_definition.md#coverage)の選定案 D trial.27 （app:21,access-desk:209）を照合。Variant は Small 24・Medium 32・Large 40・XLarge 48 とし、原本の 34px は Medium 32 に揃えた（意図的な正規化）。
原本はサイドバー（枠付き・強調色）と利用者一覧・プロフィール（枠なし・選択面）で外観が違い、サイドバーの枠付き（Outlined）の円形に統一した。
枠線は全サイズ 2px とした（原本は 1px）。
等倍表示では 1px の半透明の線が円に沿って途切れて見えたためで、意図的な変更である。
画像（Image の Cover）、頭文字（Text、最大2文字）、人物の図柄（Icon）の順で表示し、頭文字は呼出し側が作る。
文字の太さは Regular を明示し、親から受け継がない。
画像の読込に失敗したら Image の欠損表示ではなく頭文字へ切り替え、代替表示を二重にしない。
操作を持たず、押せる場所にするときは Icon Button の子にする。
面は強調面を内容の面に混ぜた不透明の色にし、帯の上など置いた面の色に頼らずに頭文字を読めるようにする（置き場所から色を変えない）。
個別採用と本体移植は未決。

## 構成部品

- [CMP-000034](../CMP-000034/component_definition.md) 第2版
- [CMP-000021](../CMP-000021/component_definition.md) 第2版
- [CMP-000037](../CMP-000037/component_definition.md) 第1版

## 共通利用と検証

[直接・間接利用](../../02_Visual_Design.html#usage)は画面登録から確認する。試行での利用を複数画面への組込実績とは扱わない。[対応表と未確認範囲](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)。

## 変更履歴

第2版（候補）　責務を再配置し、面を不透明にして Function Bar（旧 Side Bar）からの色の指定を撤去した。

第1版（候補）　選定版D trial.27 の構成要素を再分析して発行。
