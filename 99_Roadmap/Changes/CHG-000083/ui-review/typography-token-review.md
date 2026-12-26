# Typography と Semantic Token の横断是正

対象：Workbench（UI-000021）の共通設計。
Text（CMP-000034）、Link（CMP-000035）、Badge（CMP-000036）、Identifier（CMP-000015）と、全 CMP・PAT の意味別トークン（Semantic Token）・閲覧機能（Viewer）。
状態：作業ツリーで是正と検証を終え、人のレビュー待ち。
正式承認、正式規則への切替、コミット・プッシュは行っていない。
比較の原本は D案 trial.27、比較の基準は是正前の作業ツリー（Text N2 と Variations 共通化の後で、HEAD cc117ab05 にインデックスの変更を加えた状態）。

## 結論

- Text の9種類・36件の Token は変えずに維持した。
- Link・Badge・Identifier を新しい契約で再設計し、原本との差は「意図的な正規化」として理由を残した。
- Semantic Token は全件を新しい命名体系へ移した。
  命名違反は是正前411件、是正後13件（いずれも判断待ち）。
- 既存の値の変化は、Identifier の文字サイズ（12.5px → 12px）と、整数化した6か所だけ。
- Viewer の暗黙の補正（Variant の補完と補足表示）を撤去し、命名体系に合わない ID は実際の ID のまま不整合として示す。
- 独立レビュー・文書監査・不足影響監査の指摘のうち、一意に直せるものは是正した。
  判断が要るものは下の表にまとめた。
- 全体 Checker の指摘は是正前後とも1,365件で、増減はない。

## 人が決めること（推奨）

| 論点 | 推奨 | 理由 | 保留した場合 |
|---|---|---|---|
| ① Base の ID 変更 | 採用する | 新体系 `Base/{Category}/{Name}/{Property}` に合わせた。値は変えていない。N2 では Base を変えない前提だったため、人の確認が要る | 旧 ID が命名違反として32件残る |
| ② 密度（Compact）の軸 | Button も Select・DistributionBar と同じく Variant にする（Button は Primary 等の種類と密度の2軸を持つため、`PrimaryCompact` のような組合せの Variant にするか、密度を別の軸として命名体系に足すかを決める） | 規則案は密度を Variant としたが、Button だけ `CompactContainer`・`CompactText` を部位名に置いており、同じ意味が2通りに書かれている | Button の命名違反8件が残り、密度の書き方が部品ごとに違う |
| ③ DiffViewer の増減と見出し | `Increase`・`Decrease` を部位として残し、`PlusBackground`・`MinusBackground`・`HunkBackground` の名前は別途見直す | 増減は表示する部位の違いで、状態の切替ではない | 命名違反3件が残る |
| ④ Link の下線 | 持たない | 原本の Link 相当の表示の多くは下線がなく、ファイル本文と依存参照だけに下線がある。下線を Token にするには新しい属性型が要る | ファイル本文と依存参照の下線は原本の利用側の装飾として残る |
| ⑤ Badge Outlined の狭幅 | 12px・余白1px×6px のまま | 原本の狭幅は11px・余白0×2pxだが、上部バーの実測で見切れ・折返しは起きない | 狭幅だけ別の書式を持つことになる |
| ⑥ 狭幅の状態行のコミットID | 12px のまま（未解消として記録） | 原本は13px、是正前は11.67px。行の文字と揃えた | 原本との1px差が残る |
| ⑦ 定義版の更新 | Link・Badge を第2版、Identifier を第3版にし、変更履歴に今回の再設計を書く。参照する定義（CMP-000045、CMP-000010）・画面の利用記録・新旧対応の版も合わせて更新する（2026-12-25 の8件の確定判断の⑤で採らない。承認前は第1版候補とし、レビューの回ごとに版を上げない。[定義版の整理](../change.md#定義版の整理と共通規則との照合2026-12-25)） | 契約（要素、部位、属性名、文字サイズ）が変わった | 版が同じまま内容だけが変わり、利用側が変更に気づけない |
| ⑧ FocusRing の名前 | 例外として認める | 焦点線は状態ではなく部位そのもので、全部品で共通に使う | 全部品で部位名を変える必要がある |
| ⑨ SplitButton の部位名 | `OpenBackground` は開いた状態の背景を Open の State に、`Toggle` は開閉の部位名（例：Arrow）に改める | 今回の検査の強化で新たに見つかった。状態と部位が混ざっている | 命名違反2件が残る |
| ⑩ Variations の継承の見なし | 定義側で継承を明示する方法を決めるまで、規則案に暫定の例外として書き、Viewer にも推定であることを示す | 対象要素が Primary と同じなら Primary の属性も見せる推定で、CSS では実際に効くが正本にはない。規則案の「閲覧側で補わない」と食い違う | Viewer に規則と食い違う推定が残る |
| ⑪ 親による子の色の指定 | 認める（帯に置く Select の OnBand（旧 Ghost）が、内包する Badge の帯上の色を指定する） | 帯の上という利用文脈に依存する色で、規則案の「利用文脈に依存する視覚属性は親が定義する」に当たる | Badge が帯上の色を持つことになり、帯の外で見えないテーマが出る |
| ⑫ Link の見た目の手がかり | 別タブの印（↗）と、無効（Disabled）の理由の表示は、画面の見直しで決める（不正な URL は警告の図柄と Tooltip で示すことにした）。無効の理由の表示は後の [Inputs の再設計](review-results.md#inputs-11部品の再設計と焦点の表示の統一)で隣に文字で示すことにし、別タブの印は未決 | 今は読み上げでだけ伝わる。原本の「↗」は別タブを開かなかった | 見た目では別タブ・無効の理由が分からない |
| ⑬ Link の Hover の背景の余白 | 原本の該当箇所と照合してから決める | 背景は付くが余白がなく、文字の大きさぴったりになる | 原本との見た目の差が未確認のまま残る |
| ⑭ AccordionItem の開閉（決定済み） | 開閉を State（Expanded）として共通の状態に足し、Variations の列にする | 利用者の操作で切り替わる表示状態。共通の状態の一覧に Expanded がなく、追加には状態の選択子と見本の描き方の拡張が要る | 開閉が比較属性の列のまま残る |
| ⑮ Notice の成否（State は決定済み） | 意味の State（Success・Error）とし、見た目の違いを足すかを画面の見直しで決める | 今は読み上げの役割（alert・status）だけが違い、見た目は同じ | 成否が比較属性の列のまま残り、見た目では区別できない |

## Typography

### Text の最終 Token

Text は Variant ごとに書体・サイズ・行高・既定の太さを Base へ別名で結ぶ（9種類×4属性＝36件）。
太さは全 Variant で4種類（Regular・Medium・Semibold・Bold）を選べ、指定した場合は Base の太さを直接参照する。

| Variant | 書体 | サイズ／行高 | 既定の太さ |
|---|---|---|---|
| DisplayLarge | Sans | XXLarge（24px・狭幅20px／1.35） | Semibold |
| HeadingLarge | Sans | XLarge（20px・狭幅18px／1.4） | Bold |
| HeadingMedium | Sans | Large（18px・狭幅17px／1.4） | Semibold |
| HeadingSmall | Sans | Medium（16px／1.55） | Semibold |
| BodyLarge | Sans | Small（14px／1.65） | Regular |
| BodyMedium | Sans | XSmall（13px／1.55） | Regular |
| BodySmall | Sans | XXSmall（12px／1.55） | Regular |
| MonoMedium | Mono | XSmall（13px／1.55） | Regular |
| MonoSmall | Mono | XXSmall（12px／1.55） | Medium |

ID は `Semantic/Components/Text/{Variant}/Text/{FontFamily|FontSize|LineHeight|FontWeight}`。
Variations の見本文字列は「報告 Aa 123」に短縮し、1440px・1200px では表の内側でも横スクロールしない。
390px では表の内側だけがスクロールし、先頭の列は欠けない。

### Link（CMP-000035）

| 項目 | 是正後 | 原本 trial.27 | 判定 |
|---|---|---|---|
| 要素 | `a` 要素で包む | 全て `button`（`a` は0件） | 意図的な正規化 |
| 責務 | 遷移だけ。ダイアログ・展開・編集は Button、別タブへの複製は Icon Button | ボタンと見分けにくい表示が9系統 | 意図的な正規化 |
| 別タブ | 外部だけ別タブ。読み上げ用に「（別タブで開く）」 | 「↗」でも別タブを開かない | 意図的な正規化 |
| Variant／内容 | Primary。文字・図柄・両方。Variations の見本は最も要素の多い図柄と文字だけにし、内容の違いは Preview で確かめる | 同左 | 一致 |
| 文字色 | Default・Hover・Pressed は焦点色、Disabled・Invalid は無効色 | 焦点色 | 一致 |
| Hover・Pressed | 背景だけ変わる（行の Hover と同じ色）。Pressed は Hover と同じ | 背景だけ変わる | 一致 |
| 下線 | なし | ファイル本文と依存参照だけ下線 | 意図的な正規化（④） |
| Focus | 独立した焦点線を重ねる | 同左 | 一致 |
| 無効 | 文字を残して灰色、移動を止める、キーボードの焦点は受ける、必要な場合だけ理由を読み上げの文で示す、支援技術へ無効を伝える。「参照できません」の表示は撤去 | 該当なし | 意図的な正規化 |
| 不正なURL | 状態 Invalid とし、Disabled と区別する。元の名前を残して灰色にし、警告の図柄を添える。理由「参照先を確認できません」は Tooltip で示す。移動先は持たず、Hover の背景は付けず、文字の選択・コピーは妨げない。既存の URL 検査を維持 | 該当なし | 意図的な正規化（利用者の指示で状態に追加） |

Token は13件：`Link/Primary/Text/Color/{Default,Hover,Pressed,Disabled,Invalid}`（Invalid は Disabled の別名）、背景色、間隔、角丸、焦点線の色と幅。
図柄だけのリンクは読み上げる名前（label）を型で必須にした。
文字の書式を選ぶ属性名は、Link の Variant と区別するため `textVariant` とした。
警告の図柄は原本になく、図柄の素材に `warning`（三角に感嘆符）を新しく足した。

### Badge（CMP-000036）

種類（Variant）4つ×状態（State）6つの24通り。
属性名は `status`・`tone` を `state` に統一し、使われていない `compact` を撤去した。

| 種類 | 部位 | 書式 | 寸法 | 原本との差 |
|---|---|---|---|---|
| Outlined | Container・Text・Border | BodySmall・Regular（12px） | 線1px、角丸3px、余白1px×6px | 角丸5px→3px（意図的な正規化）。Neutral は原本の Isolation と全値一致 |
| Filled | Container・Text・Background | BodySmall・Medium（12px） | 余白2px×7px、角丸3px。背景は文字色の10% | 原本の13px・太さ600から正規化。原本の背景は状態によって不透明 |
| Dot | Container・Text・Mark | BodyMedium・Medium（13px） | 真円8px、間隔6px。印と文字の色は別 Token | 原本の太さは行ごとに600・500・400が混在。Accent の印は原本と別の色 |
| Plain | Container・Text（Container は独自の値がなく Token なし） | BodyMedium・Medium（13px） | なし | 一致 |

24通りは6テーマの1440px、1200px、390pxで、ページの横スクロールと実行時エラーがないことを確認した。
Outlined の Neutral は通常の文字色にした。
Deep Lagoon（lagoon）では帯上の色（白）と背景が同じで、帯の外では見えなかったため。
帯に置く Select の OnBand（旧 Ghost）が、内包する種別の Badge の帯上の色を指定する（2件）。
組立画面の上部の Badge の色は、6テーマとも是正前と同じことを確認した。

### Identifier（CMP-000015）

| 項目 | 是正後 | 原本 trial.27 | 是正前 |
|---|---|---|---|
| Variant | Primary（表示だけ）と Copyable（コピーの Icon Button を加える） | — | `copy` の有無を属性で指定 |
| 書式 | MonoSmall（12px・太さ500・行高18.6px） | 12.5px・太さ500・行高19.375px | 12.5px（専用 Token） |
| 専用の値 | なし（Token を1件削除） | — | `Identifier/Text/FontSize` |
| 折返し | 1つの ID の途中では折り返さない。複合 ID は区切り（／ → , 、など）で折り返す | — | 区切りの扱いなし |
| コピー | Copyable だけが持つ。Icon Button で行い、表示と別のコピー文字列を指定できる。成功を通知し、失敗時は手動で選べる。親の選択・遷移を妨げない | 4か所にコピー | 表示と同じ文字列だけ |

コピーの有無は、構造（操作部品の追加）と提供する機能（コピー、成功・失敗の通知、キーボードの操作対象の追加）が変わるため Variant とした。
Variations は Identifier 自身の差分だけを示し、Icon Button の状態は展開しない。
間隔の Token は、管理する必要が出た場合だけ足す。

原本の ID 表示は34種類（専用クラス23、通常書体11）。
報告された12.5px→12pxでの行数変化3件は、指定の幅では再現しなかった。
わずかに狭い幅（例：380〜384px、1168〜1188px）で行数が変わることを確認した。
組立画面の比較では、ID の行数・見切れの変化は0件。

## trial.27 との一致性

### 比較の条件

- 原本、是正前、是正後の三つを同じ場面・幅で撮影し、文字のサイズ・太さ・行高・色を照合した。
- 場面：作業ツリー、詳細、変更レビュー、コミット履歴、サブモジュール、除外パターン、プッシュ。
- 幅：1440px・1200px・390px（既定テーマ）。
  作業ツリーは既定以外の5テーマ（計6テーマ）の1440px・390pxも撮影した。
- ブラウザの200%拡大は、画面幅の変更とは別に、実際に表示した Edge の既定倍率で撮影した（ローカルファイル、外部通信なし）。

### 結果

| 判定 | 件数（属性単位） | 内容 |
|---|---|---|
| 一致 | 5,074 | 三者とも同じ |
| 既存差（今回不変） | 1,452 | Text N2 で決めた尺度による差。今回は変えていない |
| 意図的な正規化 | 3 | 狭幅の状態行の文字（是正前11.67px → 12px、原本12px） |
| 未解消 | 7 | 狭幅の状態行のコミットID（原本13px、是正後12px）と行高（⑥） |
| 原本の不具合是正候補 | 0 | — |
| 未確認 | — | 原本と組立画面で見本データの ID が違うため、ID の自動照合はできない。個別の実測で比較した（上表） |

三者を照合できた文字は1,634件（29組）。
是正前と是正後の比較（66組、6,759件）では、行数の変化・見切れ・消失は0件だった。
サイズが変わったのは Identifier（12.5px→12px）、整数化した状態行（11.67px→12px）と画面名の見出し（20.02px→20px）だけ。

### 実際のブラウザ200%拡大

| 窓の幅 | 表示幅（CSS） | 組立画面（是正前・是正後） | 原本 | 部品ページ |
|---|---|---|---|---|
| 1440px | 711px | 5場面とも横スクロール・見切れ0 | 見切れ4〜6件（原本の表示どおり） | Text・Badge・Identifier は0。Link は表の内側だけ横スクロール |
| 1200px | 591px | 同上 | 同上 | 同上 |

## Semantic Token

### 命名体系

- `Semantic/Base/{Category}/{Name}/{Property}`
- `Semantic/{Components|Patterns}/{Owner}/{Variant}/{Part}/{Property}/[State]`
- Variant は必須で、固有名がなければ Primary。
- State は操作状態・表示状態（Highlighted）・意味上の種別（Neutral・Accent・Success・Warning・Error・Muted・Distinct）に使う。
- Part や Variant に意味や状態を埋め込まない。

### 件数

| 区分 | 是正前 | 是正後 |
|---|---|---|
| Base | 56 | 56 |
| Components の束縛 | 526 | 598 |
| Patterns の束縛 | 25 | 25 |
| 合計（Base を除く） | 551 | 623 |

増えた72件は Badge（7→54）、Link（1→13）、Identifier の Copyable・Divider の Vertical・TimelineMarker の Milestone・RadioButton の Disabled・AccordionItem の Expanded・Notice の Error（各1件、別名）、Button の Compact の共通別名（74→80）と、帯上の Badge の色を持つ Select の Ghost（2件）による。
減ったのは Identifier の専用サイズ1件。

### Variant 階層不足と命名違反

Variant の階層不足は、是正前の生成物で次のとおり数え直した。
候補とされた258件と一致する数え方は確認できていない。

| 観点 | 是正前 | 是正後 |
|---|---|---|
| Variant がない ID | 365件（Owner・Part・Property の組で294、67部品） | 0 |
| Base の並び違い | 32 | 0 |
| Variant 名に状態・意味（Good・Highlighted など） | 9 | 0 |
| Part 名に意味・区別（GoodMark・Compact など） | 20 | 13 |
| 違反の実数（重複を除く） | 411 | 13 |

残る13件は②の Button Compact 8件、③の DiffViewer の背景3件、⑨の SplitButton の2件。
生成時の検査は、名前付きの Variant を持つ所有者で Variant の省略を拒否するようにした（Primary の明示を52件追加）。
Viewer の検査は、Part 名を単語に分けて状態・意味・区別の語を探すようにした。
この強化で SplitButton の2件が新たに見つかった。
FocusRing は⑧の判断まで例外とした。
是正前後で、同じ描画先・属性・状態の解決値は6テーマとも変わっていない（意味の移動108件も一対一で一致）。
全件の対応は[移行対応表](semantic-token-migration.md)を参照する。

## Viewer

### 撤去した補正

- Token の ID に Primary を補って表示する処理と、「表示名と元の ID」の補足を撤去した。
- 命名体系に合わない ID は、実際の ID のまま「命名不整合」と示し、ページに注記を出す。
- 見本の行の Variant を空にして Primary とみなす処理を撤去し、見本の定義に Primary を明示した。
- 旧 Base の ID で角丸を読んでいた値の一覧を、新しい ID に直した。
- Button の Ghost（定義にない種類）を Preview と Variations から撤去した。
- Select の Inline は実部品の ContextPicker で描くようにした。
- TimelineBar に Viewer だけで付けていた選択背景を撤去した。
- SplitPane の転送先を実体の SplitView に直した。
- 到達しない AppShell の分岐を撤去した。
- Link の Variations は Primary の1行に状態を列で並べ、見本は最も要素の多い図柄と文字だけにした。内容の違いは Preview で確かめる。
- Variant が複数ある表は、状態が一つでも見出し（Variant と状態名）を示すようにした。

### Variations の振り分け

横軸に Preview の比較属性を置いていた15部品を、構造・外観・提供する機能の違いから振り分け直した。

| 部品 | 是正前の横軸 | 振り分け | Variations の表示 |
|---|---|---|---|
| Divider | 配置（横・縦） | Variant（Primary・Vertical） | Variant の2行 |
| TimelineMarker | 種類（期限・節目） | Variant（Primary・Milestone） | Variant の2行 |
| RadioButton | 操作（操作可・無効） | State（Disabled） | Default・Disabled の列（後の Inputs の再設計で選択状態と Hover を加えた） |
| Breadcrumb | 名称（標準・長文） | 内容 | 代表の見本1つ |
| StateView | 状態（対象なし等4種） | 内容（見出しの文と読み上げの役割だけが違う） | 代表の見本1つ |
| ProgressBar | 進捗（進行中・完了・未算出） | 内容（値の有無） | 代表の見本1つ |
| Stack | 配置（横・縦） | 配置の属性（間隔・整列・折返しと同じ並べ方の指定） | 代表の見本1つ |
| CheckboxGroup | 初期選択 | 子の部品の状態 | 代表の見本1つ |
| FormField | 初期入力 | 子の部品の状態 | 代表の見本1つ |
| Menu | 初期選択 | 子の部品の状態 | 代表の見本1つ |
| Avatar・Icon・Image | 名前・図柄・画像幅 | Media の見直しで扱う | 是正前のまま |
| AccordionItem | 初期表示（閉じる・開く） | State（Expanded）。共通の状態に表示状態として追加（⑭で決定） | Default・Expanded の列 |
| Notice | 結果（保存済み・失敗） | 意味の State（Success・Error）（⑮で決定）。見た目は同じで、読み上げの役割だけが違う | Success・Error の列（Default は作らない） |

- 内容・子の部品の状態・配置の属性の違いは Preview で確かめる。
- Divider と TimelineMarker の部品の指定は、真偽値（`vertical`・`goal`）から `variant` に変えた。
- RadioButton の Disabled の色は Default の別名とし、無効の見た目はブラウザーの描画による。

### 継続して人の判断が要る事項

| 事項 | 内容 |
|---|---|
| Button の Ghost | 実部品は ghost を受け取るが定義がない。定義するか、部品の属性から外すか |
| Count の所有者 | Text への転送か、一覧配下の部品か |
| ListRow の印 | 部品の公開 API にするか |
| 旧 CSS 変数の表示 | Type・Spacing・Dimensions の表示元として残すか |
| TimelineBar の選択 | 状態として定義するか |
| 図柄の分類 | 正本に持たせるか |
| Semantic Token 外の入力 | 147件の表示と扱い |
| 状態の見本不足 | GraphNode、Timeline、Splitter、ScrollArea、SegmentedControl、Tabs、Panel の Stacked |
| 名称の不一致 | IconButton の Preview（Action）と定義（Toolbar） |
| 見本の代替描画 | Splitter・SplitButton・NavigationItem・RadioButton の Preview が別部品で描く |

## 絶対寸法の整数化

| 対象 | 是正前 | 是正後 |
|---|---|---|
| Identifier の文字 | 12.5px | 12px（MonoSmall） |
| 画面名の見出し | 1.43em（20.02px） | XLarge（20px） |
| 狭幅の状態行の文字 | smaller（11.67px） | XXSmall（12px） |
| 狭幅の状態行の余白 | 0.33em（3.85px） | 4px |
| 狭幅の状態行の間隔 | 0.33em（3.85px） | 4px |
| コミット詳細の段落間隔 | .5em（6.5px） | 6px |
| 縦帯の幅 | 2.43em（34.02px） | 操作高の Token（34px） |

狭幅の状態行の余白と間隔は、既存の詰めた間隔の Token（4px）を参照する。
コミット詳細の段落間隔 6px は、同じ用途の Token がないため直接値とした。

タッチ操作（`pointer:coarse`）でも是正前後を比べた（作業ツリー・詳細・変更詳細の各場面、1440px・1200px・390px）。
画面名の見出しは 1440px・1200px で 20px（是正前20.02px）、390px で 18px（是正前と同じ）。
狭幅の状態行の変化は既定の入力方式と同じだった。
縦帯は、隠した Icon Button の代わりに同じ幅を空ける部品で、測った場面には現れない。
タッチ操作では Icon Button が 44px になり、縦帯も同じ操作高の Token で 44px になる（是正前は約34px で、Icon Button と幅が合っていなかった）。

Token の直接値に小数の px はない。
CSS で描いた矢印の線幅1.5px は図柄の光学補正として残し、レビュー対象とした。
グラデーションの座標と字間は対象外とした。

## 規則・ひな型への反映

- [UI工程規則改定案](25_UI.md)：命名体系、State の適用範囲、責務の分離、標準書式と選べる属性、親子の責務、整数化、原本との比較の判定、子の変更が親に与える影響、Viewer の補正禁止を追記した。
- CMP・PAT 定義ひな型：Token の Variant・Part・Property・State と意図的な正規化を書く欄を追加した。
- Design System ひな型の Semantic ページ：ID を正本のまま表示し、命名体系に合わない ID を不整合として示すことを追記した。
- 章名を全 CMP・PAT で「Variations」に統一した。
  種類（Variant）と状態（State）の用語は変えていない。
- 契約試験と関連試験は、新しい ID と章名に追従した。
- 規則案から、閲覧で論理名へ読み替える旧い記述と、ひな型の「種類と状態がなければ省略」「ID 変換案は元 ID と併記」を削除した。
- 生成時の検査は、名前付きの Variant を持つ所有者で Variant の省略を拒否する。
  Viewer の検査は、Variant 名と Part 名に状態・意味・区別の語が入る ID を不整合として示す。

## 検証

| 検証 | 結果 |
|---|---|
| 型検査（Design System・Definitions） | 成功 |
| ビルド（両方） | 成功 |
| 関連試験 | Design System 30件、Definitions 4件、すべて成功（是正後に再実行） |
| Viewer 契約試験 | 成功 |
| 単独移送・再生成 | 契約試験の中で、ひな型の単独配布を新しい配布先へ展開して成功 |
| 解決値の比較（是正前後） | 同じ描画先・属性・状態の値の変化0件（6テーマ）。差は Badge・Link・Identifier の再設計に伴う廃止・新規だけ |
| 組立画面の比較（是正前後） | 66組で行数・見切れ・消失・横スクロールの変化0件 |
| 上部の帯の Badge の色 | 6テーマとも是正前と同じ |
| タッチ操作の比較 | 上記「絶対寸法の整数化」のとおり |
| 全体 Checker | 是正前1,365件、是正後1,365件。指摘の全件を（コード、パス、文言）の組で照合し、追加・解消とも0件 |
| 独立レビュー・文書監査・不足影響監査 | 初回の指摘のうち一意に直せるものを是正し、是正後の改訂版を別の確認者が再レビューした（下記） |

## レビューと監査

| 確認 | 初回 | 是正後 |
|---|---|---|
| 独立レビュー | 重大3件・軽微7件・細部6件 | 再レビューで初回の是正をすべて確認。新たな重大1件（タッチ操作の値）・軽微7件・細部7件は是正し、タッチ操作では意図しない変化がないことを確かめた |
| 文書監査 | 条件付き。重大5件（定義版の更新を含む）・軽微14件 | 定義版の更新（⑦）以外を是正 |
| 不足影響監査 | 16件 | 一意に直せるものを是正。後続へ送るものは下の表 |

再レビューは是正後の作業ツリーを読み取り専用で確認した。
実ブラウザーでの表示と読み上げの実機確認は、再レビューの範囲に含まれない。

### 後続で扱うこと

| 事項 | 内容 |
|---|---|
| 遷移をボタンで描く箇所 | MarkdownViewer、作業画面、パッチのリンク一覧は、遷移に button を使っている。Link への置換は画面の見直しで扱う |
| 変更記録・Project Context | 正式承認の後、CHANGELOG、change.md、PROJECT_CONTEXT へ反映する |
| 画面の意味の語彙 | 画面の表示属性（good・warn 等）と State 名（Success・Warning 等）の対応は定義に置いたが、画面側の語彙は変えていない |
| Button の公開 API の抜粋 | 操作見本の API の抜粋に、定義にない ghost が残る（「継続して人の判断が要る事項」と同じ） |
| 画面の直接参照 | 画面の CSS には、Base の Token や直接値を部品を通さずに使う箇所が残る |

## 未解消・未確認

- 狭幅の状態行のコミットID は原本の13pxと1pxの差が残る（⑥）。
- 原本と組立画面の ID の照合は、見本データが違うため自動では行えず、個別の実測で比較した。
- Panel の Stacked は見本がない。
- CSS で描いた矢印の線幅1.5px は、図柄の扱いを決めるまで残す。
- 外部リンクを別タブで開くことと、無効なリンクの理由は、読み上げでだけ伝わり、画面上には表示しない。
- 読み上げの実機確認はしていない。
