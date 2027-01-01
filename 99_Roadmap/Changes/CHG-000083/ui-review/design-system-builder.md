# Design System Builder への一本化と、Standard・Workbench の分離

状態：作業ツリーの設計候補。設計候補としての受け入れは[済み](#人の判断2026-12-27)、正式承認前。
対象日：2026-12-27。
基準：`4d1621a25` と、色の是正（[強調文字の連動](review-results.md#semantic-color-strong)・[選択中のホバー](review-results.md#selected-hover-contrast)）までの未コミットの変更。

人の指示により、共通の設計（Standard）と製品の設計（Workbench）の所有を分け、生成・評価・閲覧の仕組みを `40_Develop/design-system-builder/` へまとめた。
Builder は、定義を読むまで、どの部品・製品・テーマがあるかを知らない。
部品と画面の見た目・操作・値は変えていない。

## 所有の分け方

| 所有者 | 持つもの |
|---|---|
| [UI-000024 Standard](../../../../04_UI/Definitions/UI-000024/ui_definition.md) | 共通の役割・方針・条件、ブランドとテーマ、素材、共通のガイドと見本。画面は持たない |
| [UI-000021 Workbench](../../../../04_UI/Definitions/UI-000021/ui_definition.md) | Standard の継承、製品だけの差、共通枠、試行 |
| `CMP-*`（Standard）・`UDC-*`（Workbench） | 部品の構造・値・Web の描画・見本・説明 |
| `SCR-000021` | 画面の構成と見本 |
| `40_Develop/design-system-builder/` | 契約、参照の解決、評価の計算、描画先への変換、閲覧画面 |
| `04_UI/Design_System/`・`04_UI/02_Visual_Design.html` | 生成物と、その入口。手で編集しない |

設計は[Builder の詳細設計](../../../../06_Architecture/Details/design-system-builder/01_Architecture.md)、使い方は[作業手順](../../../../19_Workflows/05_Design_System_Builder.md)に置く。

## 旧新対応

### ID

| 旧 | 新 | 理由 |
|---|---|---|
| PAT-000006 Application | CMP-000093 | 組合せ（PAT）の種別をやめ、共通部品へ統合 |
| PAT-000015 Main Content | CMP-000094 | 同上 |
| PAT-000012 Dialog | CMP-000088 | 以前の統合。後継の表記だけをそろえた |
| CMP-000076 Execution Monitor | UDC-000001 | Workbench だけで使う |
| CMP-000077 Changed File Item | UDC-000002 | 同上 |
| CMP-000078 Commit History Item | UDC-000003 | 同上 |
| CMP-000079 Attention Item | UDC-000004 | 同上 |
| CMP-000081 Work Tree Item | UDC-000005 | 同上 |
| CMP-000082 Work Card | UDC-000006 | 同上 |
| CMP-000084 Work Dependency Item | UDC-000007 | 同上 |

旧 ID のフォルダーは「廃止・移行済み」と後継を示して残し、ID は再利用しない。
定義版の番号と承認の状態は変えていない。

### ファイルと URL

| 旧（`04_UI/` から） | 新 |
|---|---|
| `Design_System/design_system.html` | `Design_System/Products/Workbench/Guidelines/index.html`（`#concept` は `concept.html`、`#catalog` は `../Components/index.html`） |
| `Design_System/Components/…`・`Patterns/…` | `Design_System/Products/<Standard か Workbench>/Components/…` |
| `Design_System/Assets/icons.html` | `Design_System/Products/<製品>/Icons/index.html` |
| `Design_System/Tokens/primitive.html` | `Design_System/Products/<製品>/Tokens/palette.html` |
| `Design_System/Generated/semantic.tokens.json` | `Design_System/Products/<製品>/semantic.tokens.json` |
| `Definitions/SCR-000021/screen_definition.html`（操作見本） | `Design_System/Screens/SCR-000021/index.html`。定義書は元の場所の `screen_definition.md` |
| `Definitions/UI-000021/Trials/`（閲覧） | `Design_System/Trials/UI-000021/`。正本は元の場所 |
| `Assets/Brand/crdd-brand-icon-512x512.jpg`・`-400x400.jpg` | `Definitions/UI-000024/Assets/Logos/crdd.jpg`・`crdd-small.jpg`（内容は同じ） |
| `Assets/Viewer/Fonts/` | `Definitions/UI-000024/Assets/Fonts/`（OFL を同梱） |
| `Assets/Viewer/{Scripts,Styles}`・`reader.*` | `40_Develop/design-system-builder/src/viewer/` |
| `Definitions/Assets/`（試験用の見本） | 廃止。生成の試験は架空の定義を使う |

公開前の移動なので、転送ページは作らず、参照の行き先を書き換えた。
試行が使う旧い共通ファイルは、固定版の一部として `Definitions/UI-000021/Trials/Assets/` に写した。
案A〜D の内容は変えていない。
書体と許諾（OFL）は写さず、`trials.json` の `materials` が Standard の素材とハッシュを指定する。
生成のときに試行の出力へ入れ、内容が変われば止まる。
試行だけが使う旧い識別マークの処理（`identity.js`）は `Trials/Assets/Brand/` に置いた。
試行の見本のパスにある旧い部品名は、固定版の一部として変えていない。

### 比較・選定記録と、入口の中の行き先

| 旧 | 新 |
|---|---|
| 比較・選定記録の本文（`02_Visual_Design.html` の中） | `Definitions/UI-000021/Trials/records.html` と `trials.json`。比較条件・観察・選定理由・履歴は変えていない |
| `02_Visual_Design.html#usage` | `#UI-000021~usage` |
| `#inventory`・`#assembly`・`#brand-proof` | `#trial-UI-000021~inventory`・`~assembly`・`~brand-proof` |
| `#AppShell` | `#Application` |

116ファイルでリンクの行き先を書き換えた。
なくなった種別や部品を指す一部の表示だけは、現在の名前へ直した（作業ツリーの組立例の Splitter は Split View など）。
候補のひな型の02にあった比較・選定の記入欄は、`template/04_UI/Definitions/UI-XXXXXX/Trials/records.html`へ移した。
定義と索引から入口へのリンクは、着く所まで試験で確かめる。

## 指摘ごとの是正

判定は、`現存`（是正した）、`解消済み`（移行の途中でなくなっていた）、`未使用`（削除した）、`共通契約`（残す）で示す。

| 指摘 | 判定 | 是正後の所有者と形 |
|---|---|---|
| 部品別の下地の表（34件） | 現存 | 各部品の `definition.ts` の `contrast`。既定は「同じ部品の面の上」で、そこから決まらないものだけを書く |
| SegmentedControl の下の面 | 現存 | CMP-000024 |
| DependencyNode の非選択だけの評価 | 現存 | CMP-000056 の宣言（状態の条件） |
| 帯の3組 | 現存 | CMP-000067・CMP-000068 |
| Base 間の評価の組 | 現存 | UI-000024 の `Tokens/Base/policy.ts`（`contrasts`） |
| 部位名による図柄と文字の判別 | 現存 | 属性の用途（`role`）から決める。名前からの推定は用途を書かないときの標準だけで、定義に書いた用途が優先する |
| 実在しない指定が未評価へ落ちる | 現存 | 所有者と経路を示して止める |
| Frame の自動継承・寸法の扱い | 現存 | 提供元・Variant・理由を `policy.ts` の `sizes` に書く。対象の属性は提供元の定義から決まる |
| Text の前方一致・書式の連結 | 現存 | 通常の構成部位として解決。書式は部位の宣言から決める |
| TextMeta | 未使用 | 削除。文字の値の表は、部品が `page.json` で選ぶ汎用の表示に替えた |
| Splitter の説明 | 現存 | CMP-000064 の `contract` |
| 幅で変えてよい文字13種類 | 現存 | UI-000024 の `Conditions/conditions.json`。型と許可の検査は Builder に残る |
| 見本の 880px | 現存 | 同上。Viewer 自身の切替の幅は別に持つ |
| 既定テーマ `default` | 現存 | `Brands/<ブランド>/brand.json` の `defaultTheme` |
| 色の分類・系列色・帯の表示名 | 現存 | `policy.ts` の `groups`・`key`・`featured`。どの分類にも入らない役割は「未分類」に出す |
| `catalog.css` の部品・見本専用の書式 | 現存 | 下の分類 |
| 根の部位 `Container`、用途 `Text`、条件 `narrow`・`coarse` など | 共通契約 | 名前・意味・残す理由は[詳細設計の9節](../../../../06_Architecture/Details/design-system-builder/01_Architecture.md) |

### 閲覧画面の書式の分類

`catalog.css` の選択子385種類のうち、83種類を外へ移すか削除し、足したものはない。
残る302種類に、部品の内部を指すものはない。

| 分類 | 件数 | 行き先 |
|---|---|---|
| 共通の説明と見本の並べ方（素材の一覧、余白の例、状態の表、寸法の例、ブランドの説明） | 47 | UI-000024 の `Samples/samples.css` |
| 画面の領域図・案内 | 26 | UI-000021 の `Samples/samples.css` |
| 個別の部品の見本の置き方（`.button-set`・`.vs-band`・`.sample-type`・`.vs-surface`・`.shell-slot`） | 5 | CMP-000005・006・034・043・093 の `Samples/samples.css` |
| 部品の内部を隠す・上書きする規則（Tabs の `.vs-fixed .sections` 2件、Application の `.zone-main>.shell-slot`） | 3 | 削除。部品の公開入力と、部品が持つ見本で置き換えた |
| 使われていない規則（`.role-block i`・`.size-guide`） | 2 | 削除 |

見本側に残る「部品の class を指す規則」は、領域図の印と例の強調だけである。
試験が、選択子と理由の組で許可し、使われなくなった許可も誤りにする。

### 配色の評価の移行表

旧い Builder の指定と、移した先の宣言を1件ずつ照合した。

| 旧い指定 | 旧い面 | 所有者 | 新しい宣言 | 照合 |
|---|---|---|---|---|
| `AccordionItem.HeaderText` | `TriggerBackground` | `CMP-000012` | `TriggerBackground` | 同じ |
| `AccordionItem.Supplement` | `TriggerBackground` | `CMP-000012` | `TriggerBackground` | 同じ |
| `AccordionItem.Count` | `TriggerBackground` | `CMP-000012` | `TriggerBackground` | 同じ |
| `AccordionItem.Icon` | `TriggerBackground` | `CMP-000012` | `TriggerBackground` | 同じ |
| `List.Count` | `HeaderBackground` | `CMP-000046` | `HeaderBackground` | 同じ |
| `TreeGrid.HeaderText` | `Header` | `CMP-000050` | `Header` | 同じ |
| `MarkdownViewer.Notice` | `NoticeBackground` | `CMP-000074` | `NoticeBackground` | 同じ |
| `Timeline.TodayText` | `Today` | `CMP-000053` | `Today` | 同じ |
| `BoardColumn.Count` | `Container` | `CMP-000052` | `Container` | 同じ |
| `ProgressBar.UnavailableText` | `Track` | `CMP-000017` | `Track` | 同じ |
| `DiffViewer.Mark` | `Line` | `CMP-000073` | `Line` | 同じ |
| `DiffViewer.LineNumber` | `Line` | `CMP-000073` | `Line` | 同じ |
| `DiffViewer.Comment` | `Line` | `CMP-000073` | `Line` | 同じ |
| `DiffViewer.FileName` | `File.TriggerBackground` | `CMP-000073` | `File.TriggerBackground` | 同じ |
| `DiffViewer.Reveal` | `File.TriggerBackground` | `CMP-000073` | `File.TriggerBackground` | 同じ |
| `DiffViewer.Increase` | `File.TriggerBackground` | `CMP-000073` | `File.TriggerBackground` | 同じ |
| `DiffViewer.Decrease` | `File.TriggerBackground` | `CMP-000073` | `File.TriggerBackground` | 同じ |
| `WorkCard.Name` | `Card.Background` | `UDC-000006` | `Card.Background` | 同じ |
| `WorkCard.Meta` | `Card.Background` | `UDC-000006` | `Card.Background` | 同じ |
| `WorkCard.Attention` | `Card.Background` | `UDC-000006` | `Card.Background` | 同じ |
| `WorkCard.Identifier.Text` | `Card.Background` | `UDC-000006` | `Card.Background` | 同じ |
| `DependencyNode.Meta` | `Card.Background` | `CMP-000056` | `Card.Background（Selected を除く）` | 同じ |
| `AttentionItem.Due` | `Row.Background` | `UDC-000004` | `Row.Background` | 同じ |
| `AttentionItem.Reference.Text` | `Row.Background` | `UDC-000004` | `Row.Background` | 同じ |
| `ExecutionMonitor.RunState` | `Row.Background` | `UDC-000001` | `Row.Background` | 同じ |
| `ExecutionMonitor.WaitState` | `Row.Background` | `UDC-000001` | `Row.Background` | 同じ |
| `ExecutionMonitor.Identifier.Text` | `Row.Background` | `UDC-000001` | `Row.Background` | 同じ |
| `DateField.Message` | 部品の外 | `CMP-000027` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `DateField.Region` | 部品の外 | `CMP-000027` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `Checkbox.Message` | 部品の外 | `CMP-000025` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `Link.Reason` | 部品の外 | `CMP-000035` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `TimelineBar.OutsideText` | 部品の外 | `CMP-000032` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `Breadcrumb.Separator` | 部品の外 | `CMP-000045` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `Breadcrumb.Current` | 部品の外 | `CMP-000045` | `未評価（部品の面の外に出る文字：置いた場所の面で決まる）` | 同じ |
| `SegmentedControl.Background（下の面）` | `Track` | `CMP-000024` | `Background の下は Track` | 同じ |
| `DependencyNode.Meta（非選択だけ）` | `Selected を除く` | `CMP-000056` | `Card.Background（Selected を除く）` | 同じ |

帯の3組（TitleBar の文字、FunctionBar の文字と焦点の線）は、旧い表では Base の組として書かれていたため、両部品の宣言へ移した。

## 検証

### 値と評価

| 項目 | 結果 |
|---|---|
| 部品数・値の件数 | Standard 69部品・1,558件、Workbench 76部品・1,664件。差は UDC 7件・106件。調査時の観測値と同じ |
| 値・入力経路 | 移行前と一致（1,558件・1,664件の値、7,439本・8,618本の経路） |
| 評価の組 | 1テーマあたり Standard 674→632、Workbench 877→826 |
| 独立レビュー後に変わった組 | Cosmos と Holographic の各3組（TitleBar の文字、FunctionBar の文字と焦点の線）が、合格から未評価になった。旧い評価からの誤判定で、帯が透けるのに画面の下地の上だと仮定していた。ほかの4テーマは変化なし |
| 減った理由 | 同じ内容の行が2回数えられていた（42組・54組）。除いた行には、同じ前景・背景・比・理由の行が必ず残る |
| 増えた理由 | Workbench の3組（WorkCard・ExecutionMonitor・AttentionItem の、中に入れた文字）。旧い評価の漏れ。WorkCard は 8.15、ほかの2件は面が置き場所で決まるため未評価 |
| 残った組 | 上の3組のほかは、比・合否・未評価の理由とも変化0。基準に届かない組は前後とも0 |

Default の未評価は、Standard 473組、Workbench 625組である。
理由は「面が透ける・塗りなし・部品の中にない」「部品の外に出る文字」「無効の表示」「見分けるのに必要かが定義から決まらない線・面・図」に分かれ、画面に件数を出す。

### 見た目

| 対象 | 条件 | 結果 |
|---|---|---|
| 画面 SCR-000021 の5状態 | 1440・390・320、粗い入力の1440・390 | 全要素の計算後の書式が移行前と一致 |
| 試行 D案の8画面 | 1440・390・320 | 同上 |
| 部品のページ全体 | 320・1440 の Default、1440 の Cosmos、390 の Snow White（Workbench）、1440 の Default（Standard） | 下の意図した差のほかは一致 |
| Tabs・Application・Text・帯・Container・List Item・Diff Viewer | 1440・390・320 の Default と Cosmos、粗い入力の1440・390 | Tabs の見本だけに差がある |

意図した差は次のとおり。

- Tabs の見本に、Anchor の移動先の領域が見えるようになった。以前は閲覧画面の書式が、部品の一部を隠していた。
- 部品の一覧は、Standard と Workbench の区分で並べ直した。
- 素材の一覧の枠線が、Cosmos で見本台と同じ色になった。
- Standard のページには、Workbench の領域図がない。

### 試験

| 確認 | 結果 |
|---|---|
| Builder の試験（型検査・静的検査を含む） | 247件すべて合格。途中の1回は3件が失敗した。メモリの確保の失敗、ファイルの読み込みの失敗、作業領域を消せない失敗で、Builder を変えずにやり直すと再現しなかった。失敗した回のログは残っていない |
| 写しだけでの閲覧 | 入口と `Design_System/` だけをリポジトリの外へ写し、175ページ・5,265リンクを開いた。参照切れ・通信・例外は0。部品一覧の49pxの横はみ出しは移行前から同じ |
| 作り直し | `Design_System/` を消してから作り直しても、Standard だけを作り直しても、全ファイルの内容が同じ |
| localhost 配信 | 入口・画面・試行の4案を開いた。下の是正を含む |
| Checker | 1,365件で、作業前と同じ。新しい指摘は0 |
| crdd-server・document-model・workbench-ui・visual-preview・checker の静的検査 | すべて合格 |
| workbench-ui・visual-preview の通常の試験、Server のロゴに関わる試験 | 70件・17件・107件が合格 |

localhost 配信では、画面と試行の枠が表示されなかった。
配信の見出しが、同じ配信元からの埋込みも禁じていたためで、移行前の版でも同じだった。
同じ配信元の文書どうしだけを許可し、別の配信元からの埋込みは引き続き拒む。

「React の重複 0／部品の重複 1」は、`CMP-000034/Web/formats.ts` を指していた。
React を使わない定数の表で、部品の実体の重複ではない。
定義と描画の両方が読むため `Web/` の外（`CMP-000034/formats.ts`）へ移した。
生成時に、React と部品の描画が二つの束へ入ると止める検査を足した。
React の実体は、各製品の `system.js` に一つだけある。

### 独立性の試験

再現は、リポジトリのルートから次で行う。

```powershell
node --test "40_Develop/design-system-builder/tests/system/independence*.test.ts"
```

| ID | 確かめたこと | 結果 |
|---|---|---|
| I01 | Workbench を除いて Standard だけを生成。製品の参照・評価・見本・素材が混ざらない | 合格 |
| I02 | Workbench を足しても Standard の出力が変わらず、差だけが加わる | 合格 |
| I03 | 架空の CMP と UDC を足すと、所属・値・公開入力・見本・利用関係・評価に出る | 合格 |
| I04 | 一般の部品・Frame・Text の技術名を変えても、結果が等しい | 合格 |
| I05 | 新しい役割と、幅で変わる文字の値が、定義の許可と分類に従う | 合格 |
| I06 | `default` を持たないブランドで、既定・明示・復元のテーマが正しい | 合格 |
| I07 | 同名の部品を持つ兄弟の製品が混ざらず、一つの継承範囲の重複は止まる | 合格 |
| I08 | CRDD の定義を一つも置かない最小の構成で、生成・評価・閲覧が成り立つ | 合格 |
| I09 | 誤りを一つずつ入れ、意図した理由と所有者を示して止まり、前の出力が残る | 合格 |
| I10 | 順番・古い出力・作り直しに左右されない | 合格 |

I08 は、Builder と試験用のフォルダーだけを読める権限で動かし、本物の定義を読めない状態にしている。
Builder のファイルが試験の前後で変わらないことも、ハッシュで確かめる。

### 移行前からある失敗

次の試験は、今回の変更の前（`4d1621a25`）でも同じ理由で失敗する。
合格には数えない。

| 試験 | 理由 |
|---|---|
| document-model 2件（Root の公開集合、src の構成） | 期待値が現行と違う |
| checker 1件（UI・SPEC の領域担当） | 既知の Checker の指摘と同じ |
| workbench-ui の実ブラウザー：画面検査 | 対象の画面が見つからない |
| workbench-ui の実ブラウザー：活動の表示1件、AI 選定2件 | 作業領域の処置の拒否、管理者の確認ができない |
| workbench-ui の実ブラウザー：再読込を伴う5件 | 再読込の準備を確認できない |

## Web描画と閲覧画面の分離

将来、本番向けの UI ライブラリを出せるように、描画と見本を分けた。

- Web の描画は、`Samples/`・閲覧画面・Node.js を参照しない。検査で止める。
- 模擬データと見本の起動は、各 ID の `Samples/` に置く。
- 素材は「名前空間／種別／ファイル」の名前で指し、URL は起動する側が渡す。
- 描画の束と、閲覧画面の束は、別々に作る。

公開入力を変えないと分けられない箇所は、今回は変えずに残した。

| 残した箇所 | 将来の是正 |
|---|---|
| 見本で状態を固定する入力 `previewState`（Button・List Item・Container など）と、Split Button の `pinned` | 本番向けの公開入力から外し、見本だけが使う経路へ分ける |
| Breadcrumb の移動（`location.assign`）と Markdown Viewer の外部リンク（`window.open`） | 移動の実行を、組み込む側へ渡す |

本番向けライブラリの生成、公開イベントの再設計、BHV との対応付け、製品への組込みは行っていない。

## 独立レビュー

実装と、移行・規則・記録を、別々の確認者が同じ固定版で確かめ、是正のたびに新しい固定版で確かめ直した。
1回目は必須4件・重要13件・軽微12件、2回目は必須1件・重要12件・軽微13件、3回目は必須0件・重要2件・軽微10件、4回目は必須0件・重要1件・軽微2件、5回目は軽微1件だった。
表では、原因が同じ指摘を1行にまとめた。

### 1回目：実装

| 指摘 | 重さ | 処置 |
|---|---|---|
| 前景と面が同じなら、透けた先の面が違っても一組に数える | 必須 | 下の面の指定まで含めて比べる |
| 条件の境目の型・範囲・名前を検査しない | 必須 | 所有者とファイルを示して止める |
| 固有の CSS を持つ部品が一つもないと生成できない | 必須 | 空の CSS を書き出す |
| 役割を置く宣言が、透ける面でも画面の下地を仮定する。継承もしない | 重要 | 下の面、置いた場所の順に決め、継承する。上の表の3組が未評価になった |
| 意味の種別の前景と、操作の状態の面との組が抜けることがある | 重要 | 同じ種別の面と、操作の状態の面のすべてで評価する。現行の定義では件数は変わらない |
| 設計書の最小の契約が足りない | 重要 | 必要な項目と、動く一式の所在を書いた |
| 名前の残りの検査が、キー・要素・テンプレート文字列・class を見ない | 重要 | 構文の木で調べ、許可を「語・ファイル・コードの形」に絞った。読み上げ用の文字を製品の CSS に頼っていた1か所が見つかり、閲覧画面が自分で持つようにした |
| 描画から見本・閲覧画面を取り込める | 重要 | 双方のファイルを示して止める |
| 宣言・方針・見本の情報の書き間違い、誤りの所在、循環、根の部位の名前の直書き | 軽微 | 検査と表示を足し、直書きをやめた |

### 1回目：移行・規則・記録

| 指摘 | 重さ | 処置 |
|---|---|---|
| 比較・選定記録の正本の所在が、規則と実物で違う | 必須 | 規則・README・ひな型を実物に合わせた。手順の節とひな型の索引に残りがあり、2回目で直した |
| UI-000021 の経緯で、発行時の ID が新しい ID に置き換わっていた。現在の数も古い | 重要 | 発行時の ID へ戻し、現在の数を直した |
| 入口の中へのリンクが着かない | 重要 | 上の表のとおり書き換えた |
| 候補のひな型が、書いてあるとおりに埋めても生成できない | 重要 | 取り込んだ部品への相対パスを受け、記入例を実在の部品にした |
| 規則案と README に、旧い閲覧機能の所在・目次・生成手順が残る | 重要 | 現行の形へ直した。READMEの開き方に残りがあり、2回目で直した |
| 画面なしUI の規則がない | 重要 | 規則案に、発行する条件・必須の記載・省くもの・戻す条件を書いた。検査は先に対応しており、規則は候補のままである |
| 旧 ID の現行の参照先など | 軽微 | 直した |
| UI-000024 の承認待ちの表し方、試験名の `Host Process:` | 軽微 | 変えない。承認待ちは状態欄と制約に書いてある。接頭辞の対象のパッケージに Builder は含まれていない |

### 2回目：実装

配色の評価の指摘は、架空の定義で見つかったものである。
正式な定義では、直す前と後で、全テーマの組・比・合否・理由が一致する。
組ごとに直さず、「文字・図柄の種別、前景、面、下の面、状態」を一度に決める形へ書き直した。

| 指摘 | 重さ | 処置 |
|---|---|---|
| 透ける面の下にある面の状態を取り違え、読めない組が合格になる。下の面だけが持つ状態は、行も出ない | 必須 | 下の面を、面と同じ状態で選ぶ。下の面だけが持つ状態も評価する |
| 図柄として評価した組があると、同じ色の文字の組を省く | 重要 | 種別も含めて比べる |
| 使う側が面の色を変えても、その面に置く役割を評価し直さない | 重要 | 構成部位の面に置く役割もたどる |
| 入れ子の部位に書いた下の面の宣言が効かない | 重要 | 外側の部品の宣言から順に探す |
| 寸法だけを受け継いだ部品へ、提供元の評価の宣言が及ぶ | 重要 | 宣言の両端をともに受け継いだときだけ効く |
| Neutralを基準にする部品で、組が抜けるか、誤った理由が付く | 重要 | 標準の値がなければNeutralを基準にする |
| `--out`に既存のフォルダーを渡すと、無関係な内容や定義まで消える | 重要 | 定義と重なる場合、生成物ではない内容がある場合は、始める前に止める |
| 所有者を書き忘れた画面や、桁の足りないIDのフォルダーが、黙って対象から外れる | 重要 | 所在を示して止める |
| 設計書の「省けるもの」に、実際は必須のロゴ素材が入っている | 重要 | 必須へ移し、識別情報と素材の登録に書く項目を足した |
| 名前の残りの検査が、数値・キー・連なるプロパティ・CSSの属性値などを見ない | 重要 | 検査に加えた。新しく見つかった残りはなかった |
| 中継のファイルやCSSを経由した見本の取り込み、定義書と`definition.ts`の構成の食い違い、壊れたJSONの所在、条件の値の形、矛盾する宣言 | 軽微 | 所在を示して止める |

### 2回目：移行・規則・記録

| 指摘 | 重さ | 処置 |
|---|---|---|
| 規則案の手順とひな型の索引に、記録を02へ書く記述が残る | 重要 | `Trials/`の正本へ直した。規則案の1か所が残り、3回目で直した |
| READMEが表示できないひな型を開くよう案内し、比較・選定の記入欄も失われている | 重要 | 手順を直し、記入欄を戻した。所在と表示の仕組みを指す文だけを現在に合わせた。定義へのリンクで生成が止まる誤りがあり、3回目で直した |
| 本体へ移す対象の表が、今はないファイルと旧い件数を示す | 重要 | 現在の所在と件数へ直した |
| 参照の向きの書き方、所有物の一覧、移行の理由、許可の説明、旧い手順の前書き、記入例の参照、CHANGELOGの空行、この記録の書き過ぎ | 軽微 | 直した |

### 3回目

2回目の指摘は、記録の置き場所と記入欄の一部を除いて、解消したと確かめられた。
配色の評価の指摘は、2回目と同じく架空の定義で見つかったもので、正式な定義の評価は変わらない。

| 指摘 | 重さ | 処置 |
|---|---|---|
| 面か下の面だけが意味の種別を持つと、その種別と操作の状態の組が、未評価とも示されずに抜ける | 重要 | 組を加え、使う側が面に置く役割でも同じに評価する |
| 戻した比較・選定の記入欄は、試行を登録して生成すると、定義へのリンクが届かずに止まる | 重要 | 所在をパスで示した。試行を登録したひな型で生成できた |
| 標準とNeutralの両方を持つ一覧で標準の行が消える。現れない状態の宣言が、下の面と前景に効かない | 軽微 | 両方の行を残し、前景・面・下の面のどれにも効かせた |
| Windowsで、対象のパスの大文字小文字が違うと止まる。別の経路で定義の中を指すと、出力先の検査をすり抜ける | 軽微 | 実際の表記へそろえてから使う |
| 生成物に似た名前のフォルダーを入れ替える。`Thumbs.db`などがあると止まる | 軽微 | 閲覧の入口があるときだけ生成物とみなし、OSの管理用のファイルは数えない |
| 名前の検査が、列挙の要素と型の変換を見ない。識別子とCSSの変数名が対象外だと書いていない | 軽微 | 前の2つを検査に加え、後の2つを限界として書いた |
| 設計書で、画面の`Web/`が必須になっている。配色の評価の説明に不足がある | 軽微 | 実装に合わせた |
| 試行の登録に必要な項目の説明がない。記録の置き場所の旧い記述が1か所残る。2回目の記録が実態より強い | 軽微 | 直した |

### 4回目

移行・規則・記録は、3回目の指摘がすべて解消し、新しい指摘はなかった。
実装は、3回目の指摘のうち「現れない状態の宣言」の一部が残った。
どれも正式な定義には当てはまらず、正式な定義の評価は変わらない。

| 指摘 | 重さ | 処置 |
|---|---|---|
| 現れない状態に基準の状態を書くと、ほかの状態を補う値まで消え、読めない組の行が抜ける | 重要 | 組を作る状態と、値を補う一覧を分けた。前景だけでなく、面と下の面も同じに直した |
| 内側の部品が宣言した下の面の状態を、現れない状態として書けない | 軽微 | 評価と同じ順に、内側の宣言までたどる |
| 対象の`04_UI`が別の場所へのリンクだと、出力先の検査をすり抜ける | 軽微 | 定義の場所も、実際の表記へそろえてから比べる |

### 5回目（実装）

4回目の指摘はすべて解消し、実装側は合格とされた。

| 指摘 | 重さ | 処置 |
|---|---|---|
| 標準の状態で現れない前景が意味の種別を持つと、現れない標準の面と組んだ行が余分に出て、不合格に見える | 軽微 | その行を作らない。正式な定義の評価は変わらない |

### 結果

5回目の指摘も解消し、実装と、移行・規則・記録は、どちらも指摘が残っていない。
確かめていないのは、評価の全ての組み合わせ（代表例で反証した）、別ドライブ・ネットワークドライブへの出力、Windows 以外の OS である。
設計候補としての採否は、人が[判断した](#人の判断2026-12-27)。

## 人の判断（2026-12-27）

| 対象 | 判断 |
|---|---|
| 構成変更と、Builder の独立性の是正 | 設計候補として受け入れる。正式承認ではない |
| 画面を持たない UI 定義のひな型と検査 | 正式側（`template/` と `40_Develop/document-model`）に残す。通常の UI 定義との区別と、専用の検査を維持する |
| 規則案の「[画面を持たない共通の設計](25_UI.md#画面を持たない共通の設計)」 | ひな型と検査を残すことは、工程規則の正式承認を意味しない。規則は候補のまま |
| 比較の基準にした一時フォルダー（`.crdd-tmp/tmp/dsb`） | 維持する。Token の構造・構成定義・利用関係・描画の生成方式の見直しが続くため。その後、この判断を見落として2027-01-01の片付けで削除した（[経緯](messages-and-transitions.md#flow-areas)） |

## 未確認・残る範囲

- Figma の実機での往復、実機のタッチと読み上げ、Safari・Firefox・強制配色は確かめていない。
- 採用先のリポジトリでの実運用は確かめていない。候補のひな型を一時領域で展開し、取り込んだ CRDD の部品を案内どおりの相対パスで指定して、生成までを確かめた。
- 部品一覧の49pxの横はみ出しは、移行前からあり、直していない。
- UI と SPEC の対応の再確認は、UI の承認の後に行う。
