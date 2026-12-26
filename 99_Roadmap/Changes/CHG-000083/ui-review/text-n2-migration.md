# Text の視覚階層化（N2）の移行記録

対象：Workbench（UI-000021）の Text（CMP-000034）。
状態：作業ツリーへ移し、設計を是正した。
人の正式承認前。
比較の原本は D案 trial.27、比較の基準は現在の N1（14用途・27書式）。
本書の Semantic Token の ID は N2 の時点のもので、その後の[横断是正](typography-token-review.md)で改名した（[移行対応表](semantic-token-migration.md)）。

## 先に決めること（推奨）

| 論点 | 推奨 | 主な根拠 | 退けた案 |
|---|---|---|---|
| ① 識別子 | 12px（MonoSmall を XXSmall に揃える） | 原本の識別子737断片を12pxにした投影で、行数・見切れ・横スクロールの変化は0件。半端な専用尺度を増やさずに済む。 | 12.5px の維持：専用の尺度が一つ増え、等幅とその他で段階が揃わない。組立画面には識別子がなく、12.5px との差を実画面で示せなかった。 |
| ② 見出しと狭幅の尺度 | 7段階の主案を採用する。ただし狭幅の表のセルは、表（親）が BodySmall を選ぶ | 原本の狭幅は画面名16pxが詳細の見出し16〜19pxより小さく、序列が逆転していた。N2 は 18 > 17 > 16 になり逆転が消える。Summary の画面名は 22px から 20px になるが、画像では序列は保たれている。 | 狭幅の操作名を一律12pxに戻す：13pxの読みやすさを全体で失う。表のためだけに尺度を変えるのは、親の決めることを尺度へ持ち込むことになる。 |
| ③ 行高 | 標準行高を既定にし、親の5部品（6か所）だけが上書きする主案 | 標準行高だけにすると、パス付きの一覧行が 20.3px から 23.1px に伸び、作業ツリーの一覧が目に見えて長くなる。差分のコードは 21.45px から 20.15px に縮む。 | 標準行高だけの案：一覧の密度が下がる。N1 の公開8択を残す案：用途の名前が行高の選択肢に戻ってしまう。 |

### 狭幅の表で見つかった不具合（②の条件）

原本コピーへの投影で、ワークスペース管理（390px）の表のセルが 12px から 13px になった。
その結果、「Isolation」が単語の途中で折り返され、「変更なし」も2行になった。
同じ条件で、トピック詳細の長い説明（13px から 14px）は1行増えたが、見切れはなかった。
表は組立画面にまだないため、親が狭幅で BodySmall を選ぶ定義は、表の部品を組み立てるときに入れる。

## 構造

- Base の尺度：`Semantic/Base/Typography/{XXSmall…XXLarge}/{FontSize,LineHeight}`、書体は `Sans`・`Mono` の `FontFamily`、太さは `Regular`・`Medium`・`Semibold`・`Bold` の `FontWeight`。
- 公開役割は38件から56件になった（書体の2件は名前を変え、尺度14件と太さ4件を追加）。
- Text は Variant ごとに4属性（書体・サイズ・既定の太さ・行高）を Base へ別名で結ぶ（9 Variant、36件）。
- 太さは全 Variant で4種類を選べる。指定した太さは `data-weight` で Base の太さを直接参照し、組み合わせの値は作らない。
- Text は状態を持たない。タブの選択で太さを変えるのはタブ（親）である。
- 行高の上書きは親の部位に置く。子孫へは漏らさない（直下の子や自身だけを指す）。

| 尺度 | 広幅 | 狭幅 | 標準行高 | 参照する既存の倍率 |
|---|---:|---:|---:|---|
| XXSmall | 12 | 12 | 1.55 | compact-line |
| XSmall | 13 | 13 | 1.55 | compact-line |
| Small | 14 | 14 | 1.65 | leading |
| Medium | 16 | 16 | 1.55 | compact-line |
| Large | 18 | 17 | 1.4 | title-line |
| XLarge | 20 | 18 | 1.4 | title-line |
| XXLarge | 24 | 20 | 1.35 | display-line |

新しい倍率は増やしていない。
狭幅は既存の条件（880px 以下）で切り替える。

### 書体の ID の変更

| 旧 | 新 | 利用先 |
|---|---|---|
| `Semantic.Base.Typography.Family.Default` | `Semantic.Base.Typography.Sans.FontFamily` | Tooltip、Text |
| `Semantic.Base.Typography.Family.Monospace` | `Semantic.Base.Typography.Mono.FontFamily` | CodeViewer、DiffViewer、Text |

## N1 から N2 への対応

| N1 | N2 | 太さ |
|---|---|---|
| Display/Default、Metric/Default | DisplayLarge | Semibold |
| PageTitle/Default | HeadingLarge | Bold |
| Title/Default | HeadingMedium | Semibold |
| Heading/Default、Subheading/Default | HeadingSmall | Semibold |
| Body/Default、Reading/Default、List/Regular | BodyLarge | Regular |
| Body/Medium、List/Default | BodyLarge | Medium |
| List/Semibold | BodyLarge | Semibold |
| Body/Bold、List/Bold、Count/Strong | BodyLarge | Bold |
| Label/Default ほか Medium・Semibold・Bold | BodyMedium | 同じ太さ |
| Count/Emphasis | BodyMedium | Bold |
| Caption/Default ほか Medium・Semibold・Bold、Count/Default | BodySmall | 同じ太さ |
| Code/Default | MonoMedium | Regular |
| Identifier/Default | MonoSmall | Medium |

### 利用先

| 利用先 | N1 | N2 | 行高の扱い |
|---|---|---|---|
| Avatar | Caption, Standard | BodySmall | Avatar が 1.65 に上書き |
| Badge | Caption, Standard | BodySmall | Badge が 1.65 に上書き |
| Button | Label（主操作 Semibold、Ghost Medium）、詰めた表示は Tight | BodyMedium、太さは同じ規則 | 詰めた表示（ツールバー以外）だけ Button が 1.5 に上書き |
| DiffViewer | Caption、Count、Code | BodySmall、BodySmall、MonoMedium | 差分の行は既存の `.patch code` の行高のまま |
| ExecutionMonitor | Count/Strong | BodyLarge Bold | 標準 |
| Identifier | Identifier | MonoSmall | 標準 |
| Link | Label/Medium, Compact | BodyMedium Medium | 標準（1.55 で同じ） |
| ListRow | List, パス付きは List 行間 | BodyLarge Medium、パスは BodySmall | パス付きのときだけ ListRow が名前とパスを 1.45 に上書き |
| Select（Ghost） | Label/Medium | BodyMedium Medium | 標準（1.65 から 1.55） |
| Select | Body、詰めた表示は Label Compact | BodyLarge、BodyMedium | 標準 |
| Tabs | Label、選択中 Bold・他 Medium | BodyMedium、太さは同じ規則 | 標準 |
| TextArea・TextField | Body、Label Compact | BodyLarge、BodyMedium | 標準 |
| Dialog | Title, Standard | HeadingMedium | Dialog が見出しを 1.65 に上書き |
| Count（件数部品） | Count、選択中は Tight | BodySmall | 選択中は見出し（Panel）が 1.5（是正で件数部品から移した） |
| SCR-000021 | PageTitle、Label Bold Tight ほか | HeadingLarge、BodyMedium Bold ほか | 群の見出しは画面で上書きしない（1.5 から 1.55、差 0.65px） |

参照しなくなった Text 用の値（`text.page`、`text.page-title`、`text.detail-title` など）は削除していない。
削除は統合の後に別に判断する。

### 色・件数の扱い（是正）

Text は書式の36件だけを持ち、色と件数の値は表示を所有する親へ移した。
名前の付け替えで済ませず、実際の利用元を所有者にした。

| 旧（Text） | 参照していた値 | 移した先 | 利用元 |
|---|---|---|---|
| `Text/Good/Text/Color` | `Base.Color.Functional.Success` | `Badge/Dot/GoodMark/Color`、ListRow の `Good` の印 | Badge の点、Git の印 A |
| `Text/Warn/Text/Color` | `Base.Color.Functional.Warning` | `Badge/Dot/WarnMark/Color`、ListRow の `Warn` の印 | Badge の点、Git の印 M・! |
| `Text/Bad/Text/Color` | `Base.Color.Functional.Error` | `Badge/Dot/BadMark/Color`、ListRow の `Bad` の印 | Badge の点、Git の印 D |
| `Text/Accent/Text/Color` | `Base.Color.Accent.Default` | `Badge/Dot/AccentMark/Color` | Badge の点 |
| `Text/Muted/Text/Color` | `Base.Color.Structural.Muted` | `Badge/Dot/MutedMark/Color`、ListRow の `Muted` の印 | Badge の点、Git の印 ? |
| `Text/Distinct/Text/Color` | `color.rename` | ListRow の `Rename` の印 | Git の印 R |
| `Text/Count/Text/Color` | `Base.Color.Structural.Muted` | `FilterBar/Count/Color`、`Panel/SelectionCount/Color` | 絞り込みの件数、見出しの選択件数 |
| `Text/Selection/Count/LineHeight` | `text.leading-title` | `Panel/SelectionCount/LineHeight` | 見出しの選択件数 |

- Git の意味から印への対応（A→Good、M→Warn、D→Bad、R→Rename、?→Muted、!→Warn、S→Ink）は SCR-000021 が持つ。印の色は ListRow が持つ。
- SCR-000021 で意味の表示と `data-mark` を重ねていた箇所は、`data-mark` だけにした。
- 件数の整形と読み上げ（`aria-live`）は件数部品に残し、文字の書式は Text の BodySmall のままである。
- 件数部品は Text から一覧の部品群へ移した。意味の表示（`Meaning`）は削除し、利用元は Badge の点と ListRow の印へ移した。
- 選択件数の行高は、標準行高（18.6px）では見出しの文字が約1px上へずれたため、Panel が従来の値（18px）を持つ。
- 見出しの外で使う選択件数（SplitButton の見本）は標準行高になる。

### 移行の確認

- 生成物の Text は 36件（9 Variant × 書体・サイズ・太さ・行高）。太さの組み合わせの値、Text 固有の状態色・件数の値は0件。
- 旧名と `data-tone` の参照は0件（禁止を確かめる試験だけが名前を持つ）。
- Badge の点の色は、6テーマとも是正前と一致した。
- FilterBar の件数と選択件数の色・行高は、是正前と一致した。
- ListRow の印の色、本文の色・太さは、ホバー・押下・焦点・無効・選択で変わらない。
- SCR-000021 の組立画面66条件（全場面、6テーマ、1440・1200・881・879・390px、200%の模擬）は、是正前と画素単位で一致した。是正前は trial.27 と照合済みの状態であり、照合結果は変わらない。

## 検証

- Design_System：型検査・生成は成功、試験30件中30件成功（Text の試験は、36件だけを持ち太さの組み合わせ・色・件数を持たない契約に置き換えた）。
- Definitions：型検査・生成は成功、試験4件中4件成功。
- Viewer 契約：1件成功（古い名前で探していた2か所を BodyMedium に直した。Button の比較表は共通の描画部品の構造に合わせた）。
- 全詳細ページ90件を 1440・390px で開き、初期表示の例外0件、ページ全体の横溢れ0件、4章がそろわないページ0件。
- Variants & States の共通化の棚卸しは [variants-states-inventory.md](variants-states-inventory.md) に記録した。
- 旧書式（`data-format`・`data-leading`）を Text に指定している箇所は0件。

### 比較の条件

- ヘッドレス Edge、通信はオフライン、フォントの読込完了後に撮影した。
- データは標準。テーマは default。代表場面は6テーマすべてで撮った。
- 幅は 1440・1200・881・879・390px と、1440 ウィンドウを200%に拡大した状態の模擬（CSS幅720、倍率2）。ブラウザの実際の拡大は行っていない。
- 場面は作業ツリー、詳細（狭幅）、変更レビュー（分岐元との比較）、コミット履歴、狭幅のコミット選択後の変更と差分、サブモジュール、除外パターン、プッシュ、破棄の確認。
- 計測は文字ノードの Range、入力欄の値・プレースホルダー、選択欄の表示値を使った。

### 結果

| 比較 | 結果 |
|---|---|
| 組立画面 N1 ↔ N2 | 変わったのは画面名（広幅 31px → 28px の行高、狭幅 16px → 18px）、詳細・ダイアログの見出し（広幅 19px → 18px）、Ghost の選択欄と群見出しの行高だけ。行数・見切れ・横スクロールの変化は0件。 |
| N2 ↔ 識別子 12.5px | 組立画面には識別子がなく、差は0件。 |
| N2 ↔ 標準行高のみ | パス付きの一覧が 20.3px → 23.1px、パスが 17.4px → 18.6px、差分のコードが 21.45px → 20.15px。 |
| 原本 ↔ 投影（ソース管理） | 照合は全行が特定成功。行数・見切れ・横スクロールの変化は0件。 |
| 原本 ↔ 投影（75条件） | 行数の変化は6条件。そのうち狭幅の表で単語の途中の折返しを確認した（上記）。横スクロールは0件。 |

### 75条件の照合

| 区分 | 行 | 断片 |
|---|---:|---:|
| 対応表（map）・特定成功 | 1,868 | 5,065 |
| 対応表・複数候補 | 42 | 110 |
| 対応表・一部未特定 | 4 | 13 |
| 対応表・未特定 | 212 | 526 |
| 対応表・比較不能（操作手順が分からない9条件） | 414 | 1,053 |
| 保留（hold）・特定成功 | 24 | 174 |
| 部位（part）・ネイティブ（native） | 118 | 269 |

未特定の多くは、監視画面とプロフィール画面（両幅）である。
URL の場面名だけでは、対応表を作ったときの画面を再現できなかった。
`-extra` の9条件は、ソース管理（プッシュ）を除いて操作手順が分からず、比較不能とした。

### 設計表と組立画面の差

対応表の値と、組み立てた画面の実装値が違う断片が106件あった。
N1 と N2 で同じ差であり、N2 の変更による差ではない。
多いのは、コミット履歴のファイル一覧（設計は等幅13px、実装は14px Medium）と、Text を通さないリンク・ツールバーの文字である。
照合は画面内で一意な文字だけを使ったため、件数は目安である。

## まだ確認していないこと

- 識別子 12px と 12.5px の差を、識別子が多い組立画面で比べていない（組立画面に識別子がない）。
- 表の部品は組み立てていない。狭幅の表を親が BodySmall にする定義は未作成。
- 監視・プロフィールの画面と、`-extra` の9条件は照合できていない。
- ブラウザの実際の200%・400%拡大、キーボード操作と復帰は確認していない。
- 6テーマは代表場面だけで撮った。

## 正式承認の後に行うこと

1. 参照しなくなった Text 用の値の削除と、表の親が狭幅で書式を選ぶ定義は、別の変更で行う。
2. 棚卸しで残した例外（Button の Ghost の定義、転送ページ Count の転送先）を判断する。
