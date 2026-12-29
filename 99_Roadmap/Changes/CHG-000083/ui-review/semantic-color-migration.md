# 色の割当の契約と移行対応表

対象：Workbench（UI-000021）の共通設計（`04_UI/Design_System`）の色。
状態：作業ツリーの設計候補。
人の正式承認前。
基準：[デザイン定義とWeb描画の分離](review-results.md#design-web-split)と、[軸の追従の修正](review-results.md#theme-axis)を終えた作業ツリー（`4d1621a25` に未コミットの変更を足した状態）。
根拠：人の設計判断（2026-12-26）。
実装・検証の結果は[確認結果](review-results.md#semantic-color)に記録する。

色の正本は「どの意味に、どのテーマで、何を割り当てるか」である。
Color Palette はその結果から作る表示で、手で登録する台帳を持たない。

## 着手時の再集計

| 項目 | 参考値 | 着手時の作業ツリー |
|---|---|---|
| Semantic/Base の役割 | 70（色27・書体20・間隔9・その他14） | 同じ |
| 論理色セル | 1,487（Base に到達1,103、到達しない384） | 同じ |
| Base に到達しない参照元 | 44種（直接84・間接300） | 同じ |
| テーマの色が直接参照した Primitive | 123（122は1テーマだけ） | 同じ。残る1件は White/Pure/Solid |
| テーマ別の直接参照 | 20・26・23・18・18・21 | 同じ |
| テーマ別の使用色（RGBA） | 39・45・42・35・35・40 | 同じ |

順は Default・Cosmos・Holographic・Snow White・Clear Sky・Deep Lagoon。

<a id="contract"></a>
## 変更後の契約

### 値の種類

| 種類 | テーマ・ブランドのファイル（`$value`） | 定義（`*.definition.ts`・`roles.ts`） | 意味 |
|---|---|---|---|
| 値（Value） | 型付きの sRGB の色 | 書けない（塗りなしの `Value.None` だけ） | その場所だけの実色。元の精度と不透明度を保つ |
| 参照（Alias） | `{Semantic.….Color}` | `Base.….Color`、`@状態` | 一緒に変えたいときだけ使う。同じ値というだけでは使わない |
| 混色（Mix） | `{"mix": [左, 割合, 右]}` | `Mix(Base.….Color,82%,Base.….Color)` | sRGB の成分を不透明度で重み付けして混ぜる |
| 透過（Opacity） | `{"opacity": [元, 割合]}` | `Opacity(Base.….Color,10%)` | 元の色の不透明度に割合を掛ける |
| 不透明化 | 混色に `"opaque": true` | 使わない | 混ぜた後の成分を保ち、不透明度だけを100%にする |

- 参照先は Semantic の ID だけとする。
  例外は、識別色と連動させるときの `{brand.mark}` だけである。
- 式の材料は、参照か、テーマのファイルに書いた型付きの色である。
  材料だけに使う色は式の中に置き、名前を付けて登録しない。
- 混色・透過は途中で8ビットへ丸めない。
- 交換用の生成物は、解決した色を `$value` に、参照と式を `$extensions` に持つ。
  式の書き方は CRDD のソースだけの拡張で、DTCG の標準の値ではない。

### 重ねる順と評価

1. 共通の既定（`roles.ts` と部品の定義）を読む。
2. ブランドの差、テーマの差の順に、同じ ID を置き換える。
   テーマはブランドより優先する。
3. 重ね終わってから、参照と式をまとめて評価する。
4. 幅と入力方式の条件は色を変えない。
   使う場所の指定（appearance）は、すべてに優先する。

- ID への明示の指定は、その ID だけを変える。
  指定を消すと、既定の参照・式へ戻る。
- 既定が `Theme` の共通の役割は、すべてのブランド・テーマの組で値が要る。
  欠けたときは、ID とテーマを示して止まり、別のテーマの値で補わない。
- 部品の色はすべて、共通の役割を起点にした既定を持つ。
  新しい部品は、テーマへ追記しなくても解決する。
- 共通の役割は部品を参照しない。
  標準の部品は Custom の部品を、部品（CMP）は組合せ（PAT）を参照しない。
- 循環・自己参照・参照切れ・重複・型違い・範囲外・禁止した向きは、ID と経路を示して止まる。

### 参照を足す基準

- 部品の色は、意味で追従する共通の役割を標準にする。
  値が違うテーマだけに差を書く。
- 旧来は別のキーに分けていて、標準の参照へまとめた所は、[意図した連動の変更](review-results.md#semantic-color-coupling)に列挙する。
- 色名の一致と、同じ値のテーマの数は、まとめる理由にしない。

## 役割の追加と採否

| 候補 | 採否 | 理由 |
|---|---|---|
| Accent.OnAccent | 採用 | 強調の面に載る文字を、画面の下地から切り離す。Segmented Control・Timeline の今日・Button の主操作の3部品が使う |
| Structural.SubtleSurface | 採用 | 常に見えている控えめな面を、ホバーから切り離す |
| Change.Added・Change.Removed | 採用 | 変更の追加・削除を、成功・異常から切り離す |
| Interactive.Link | 採用（Accent.Default の Alias） | Link と Breadcrumb の文字を一緒に変える。焦点線とは独立する |
| Structural.BandDivider | 採用 | Title Bar と Function Bar の境界を一緒に変える。既存の役割と部品の継承では、二つの部品にまたがる同じ範囲を表せない |
| Structural.PanelSurface | 採用 | Panel・ファイルの見出し・差分の行の下地・Avatar の下地・Card の5か所が同じ面を指す。Cosmos・Holographic では Surface と違う |
| Accent.Vivid | 採用（指示の候補にない追加） | 旧 `accent-base`。Avatar の面と枠、カードと「つまみ」のホバー、発光の4か所が共有する元色で、文字に使う Accent.Default とは明るさが違う |
| PrimaryFill・OnPrimaryFill | 不採用 | 主操作の塗りは Button だけが使う。文字は OnAccent と同じ意味である |
| Success・Warning などの淡色 | 不採用 | Badge だけが使い、式で成功・注意などに追従する |

## 旧キーから新しい指定

`rail-muted`・`rail-current`・`clear` は、旧の生成処理だけが持っていたキーである。

| 旧キー | 新しい指定（`Semantic/Base/` の接頭辞と `/Color` は省略） | 扱い・理由 |
|---|---|---|
| `canvas` | Structural.Canvas ／ Accent.OnAccent（選択の文字・今日の文字・主操作の文字） | 用途で分割 |
| `panel` | Structural.Surface | 維持 |
| `surface` | Structural.PanelSurface（Panel・ファイルの見出し・差分の行と Avatar の下地） | 新設。Cosmos・Holographic で Surface と違う |
| `raised` | Structural.Raised | 維持。Progress Bar の下地と Default の標準のカードは下の行 |
| `hover` | Interactive.ItemHover ／ Structural.SubtleSurface（引用・コード・常設の見出し・差分の空白） | 用途で分割 |
| `selected` | Interactive.Selected | 維持 |
| `line` | Structural.Divider | 維持 |
| `edge` | Structural.Outline | 維持 |
| `strong` | Structural.Strong ／ Button/Primary/Background/Color/Hover（各テーマの差） | 主操作のホバーを強調文字から分離 |
| `ink` | Structural.Foreground | 維持 |
| `muted` | Structural.Muted（Disabled・Data.Secondary は Alias） | 維持 |
| `focus` | Accent.Default（Focus・Indicator・OnSelected・Data.Primary・Link は Alias） | 維持・Link を新設 |
| `good` | Functional.Success ／ Change.Added | 用途で分割 |
| `warn` | Functional.Warning | 維持 |
| `bad` | Functional.Error（Invalid・Danger は Alias） ／ Change.Removed | 用途で分割 |
| `chrome` | FunctionBar/Primary/Background/Color | 部品へ |
| `topbar` | TitleBar/Primary/Background/Color | 部品へ |
| `chrome-seam` | Structural.BandDivider | 新設。上部の帯と機能帯で共有 |
| `chrome-text` | Structural.OnBand（FocusOnBand は Alias） | 維持 |
| `primary` | Button/Primary/Background/Color/Default（標準は Accent.Default、Lagoon は差） | 部品へ |
| `nav-active` | IconButton/Navigation/Background/Color/Selected（標準は Interactive.Selected、Cosmos・Lagoon は差） | 部品へ |
| `nav-over` | IconButton/Navigation/Background/Color/Hover（標準は Interactive.ItemHover、Cosmos・Lagoon は差） | 部品へ |
| `rail-muted` | IconButton/Navigation/Icon/Color/Default（標準は Muted、Lagoon は OnBand） | 部品へ。テーマ名による特例を廃止 |
| `rail-current` | IconButton/Navigation/Icon/Color/Selected（標準は OnSelected、Lagoon は OnBand） | 部品へ。テーマ名による特例を廃止 |
| `chrome-good` | ExecutionMonitor/Primary/Running/Color（標準は Success、Lagoon は差） | 部品へ |
| `chrome-warn` | ExecutionMonitor/Primary/Waiting/Color（標準は Warning、Lagoon は差） | 部品へ |
| `chrome-edge` | ExecutionMonitor/Primary/Border/Color（標準は Outline、Lagoon は差） | 部品へ |
| `thumb` | ScrollBar/Vertical/Thumb/Color/Default（標準は Outline、Horizontal は Vertical の Alias） | 部品へ。縦横を共通化 |
| `thumb-over` | ScrollBar/Vertical/Thumb/Color/Hover（標準は Accent.Vivid の36%） | 部品へ。縦横を共通化 |
| `thumb-press` | ScrollBar/Vertical/Thumb/Color/Pressed ＝ Opacity(Accent.Default, 56%) | 派生式 |
| `track` | ProgressBar/Primary/Track/Color（標準は Raised、明るい3テーマは差） | 部品へ |
| `card` | Container/Card/Background/Color/Default（標準は PanelSurface、Default は差） | 部品へ |
| `card-line` | Container/Card/Border/Color/Default（標準は Divider、Cosmos・Holographic は差） | 部品へ |
| `card-over` | Container/Card/Background/Color/Hover（標準は ItemHover、暗い3テーマは差。Pressed は Hover に追従） | 部品へ |
| `card-over-line` | Container/Card/Border/Color/Hover（標準は Accent.Vivid の36%、暗い3テーマは差） | 部品へ |
| `accent-base` | Accent.Vivid | 新設。Avatar の面と枠・カードのホバーの枠・つまみのホバー・発光が共有する強調の元色 |
| `accent-line` | Avatar/*/Border/Color ＝ Opacity(Accent.Vivid, 36%) | 派生式 |
| `fill-solid` | Avatar/*/Background/Color ＝ Mix(Accent.Vivid, 12%, PanelSurface) | 派生式 |
| `fill` | 廃止 | 部品・見本からの参照なし |
| `floating` | Structural.Floating（標準は Canvas、暗い3テーマは Mix(Canvas, 96%, 色の値)） | 維持 |
| `action-hover` | Interactive.ActionHover ＝ Mix(Accent.Default, 13%, Canvas) | 維持 |
| `marked-hover` | Interactive.SelectedHover ＝ Mix(Accent.Default, 15%, Interactive.Selected)。明るい3テーマは差（Snow White 8%、ほか5%） | 維持 |
| `danger-hover` | Button/Danger/Background/Color/Hover ＝ Opacity(Functional.Danger, 10%) | 派生式 |
| `bulk-hover` | SplitButton の4つのホバー・展開 ＝ Opacity(Accent.Default, 16%) | 派生式。展開はホバーに追従 |
| `path-text` | ListItem/Primary・Detailed/SupportingText/Color（標準は Muted、各テーマは Mix(Muted, 82%, 色の値)） | 派生式 |
| `follow-line` | DependencyNode/Primary/Card/Emphasis/Color ＝ Opacity(Interactive.Indicator, 65%) | 派生式 |
| `patch-add` | DiffViewer/*/Line/Color/Added ＝ Mix(Change.Added, 14%, PanelSurface) | 起点を成功から追加へ移す |
| `patch-remove` | DiffViewer/*/Line/Color/Removed ＝ Mix(Change.Removed, 12%, PanelSurface) | 起点を異常から削除へ移す |
| `accent-tint` | Badge/Filled/Background/Color/Accent ＝ Opacity(Accent.Default, 10%) | 派生式 |
| `success-tint` | Badge/Filled/Background/Color/Success ＝ Opacity(Functional.Success, 10%) | 派生式 |
| `warning-tint` | Badge/Filled/Background/Color/Warning ＝ Opacity(Functional.Warning, 10%) | 派生式 |
| `error-tint` | Badge/Filled/Background/Color/Error ＝ Opacity(Functional.Error, 10%) | 派生式 |
| `muted-tint` | Badge/Filled/Background/Color/Muted ／ Timeline/Primary/Weekend/Color ＝ それぞれ Opacity(Structural.Muted, 10%) | 用途で分割 |
| `mark-good` | ChangedFileItem の Status/Color/Added ＝ Change.Added（各テーマは74%と色の値の混色） | 起点を成功から追加へ移す |
| `mark-warn` | 同 Modified ／ Conflicted ＝ それぞれ Functional.Warning（各テーマは74%と色の値の混色） | 用途で分割 |
| `mark-bad` | 同 Deleted ＝ Change.Removed（各テーマは74%と色の値の混色） | 起点を異常から削除へ移す |
| `mark-muted` | 同 Untracked ／ Unknown ＝ それぞれ Structural.Muted（各テーマは74%と色の値の混色） | 用途で分割 |
| `mark-ink` | 同 Submodule ＝ Structural.Foreground（各テーマは74%と色の値の混色） | 派生式 |
| `mark-rename-mark` | 同 Renamed。標準は Accent.Default、各テーマは紫74%と色の値の混色（明るい3テーマは別の紫） | 専用の色を維持 |
| `clear` | Value.None（塗りなし） | 型付きの共通の定数。まとめて着色しない |
| `added` | 廃止 | 製品・見本からの参照なし。値は成功の素材色の10%（Lagoon は薄い緑）で、追加の文字色ではないため Change.Added へ転用しない |
| `removed` | 廃止 | added と同じ（異常の素材色の12%、Lagoon は薄い赤） |
| `surface-line` | 廃止 | 参照なし |
| `ahead` | 廃止 | 閲覧画面の見本の枠1か所だけ。見本を Data.Primary へ替える |
| `rename` | 廃止 | 参照なし。改名の記号は mark-rename-mark を維持 |
| `warning-fill` | 廃止 | 旧見本（.needs-action）だけ。見本を Badge へ替える |
| `warning-base` | 廃止 | warning-fill の材料。暗い3テーマでは Functional.Warning の式の中の材料色として残る |

影（`shadow.*`）の色は、変更前から型付きの色をテーマのファイルに直接持ち、旧 Primitive を参照していない。
値は変えず、Color Palette の別の集計で示す。

## 旧 Primitive の142件

端数を含む元の値はテーマのファイルへそのまま移した。
同じ具体名の L1〜L5 と Solid が RGB を共有する関係は、具体色へ展開した。
一つの RGB を直すと同じ名前の濃淡がまとめて変わる編集は、できなくなる。
色名の台帳をなくすためで、一緒に変えたい範囲は、代わりに役割の Alias と式で表す。

| 旧 ID（`Primitive/Color/` を省略） | 旧の値（表示用の丸め） | 直接参照していた旧キー（テーマ） | 行き先 |
|---|---|---|---|
| `White/Pure/Solid` | #FFFFFF | strong（cosmos）、canvas（snow・sky・lagoon）、panel（snow・sky・lagoon）、surface（snow・sky・lagoon）、card（snow・sky・lagoon）、chrome-text（lagoon） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `White/Frost/L5` | #ECF8FF 97% | strong（default） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `White/Pearl/Solid` | #EEF1F8 | ink（cosmos）、chrome-text（cosmos） | 役割の具体色へ（役割の行を参照） |
| `White/Ice/Solid` | #E8F8FF | strong（holographic） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `White/Snow/Solid` | #F7F9FB | raised（snow） | 役割の具体色へ（役割の行を参照） |
| `White/Mist/Solid` | #EEF1F5 | chrome（snow）、topbar（snow） | 役割の具体色へ（役割の行を参照） |
| `White/Cloud/Solid` | #F4FAFE | raised（sky） | 役割の具体色へ（役割の行を参照） |
| `White/Porcelain/Solid` | #F5FAFA | raised（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Gray/Fog/Solid` | #D9E0E8 | line（snow）、surface-line（snow）、track（snow）、card-line（snow）、chrome-seam（snow） | 役割の具体色へ（役割の行を参照） |
| `Gray/Silver/Solid` | #CCD4E4 | muted（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Gray/Steel/Solid` | #BAC8D7 | edge（snow）、chrome-edge（snow） | 役割の具体色へ（役割の行を参照） |
| `Gray/Ash/L2` | #8C96B4 10% | surface-line（cosmos）、card-line（cosmos）、chrome-seam（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Gray/Slate/Solid` | #536477 | muted（snow）、thumb-over（snow） | 役割の具体色へ（役割の行を参照） |
| `Gray/Storm/Solid` | #47647D | muted（sky）、thumb-over（sky） | 役割の具体色へ（役割の行を参照） |
| `Gray/Pewter/Solid` | #50686E | — | 廃止（参照なし） |
| `Gray/Graphite/Solid` | #465E62 | muted（lagoon）、thumb-over（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Transparent` | #000000 0% | 混色の材料 | `Value.None` へ |
| `Navy/Abyss/Solid` | #03050C | canvas（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Midnight/Solid` | #050914 | canvas（default） | 役割の具体色へ（役割の行を参照） |
| `Navy/Deep/Solid` | #080F1E | chrome（default） | 役割の具体色へ（役割の行を参照） |
| `Navy/Dark/Solid` | #091422 | panel（default）、surface（default）、topbar（default） | 役割の具体色へ（役割の行を参照） |
| `Navy/Marine/Solid` | #0D1A2C | raised（default）、track（default）、card（default） | 役割の具体色へ（役割の行を参照） |
| `Navy/Ink/Solid` | #0E1120 | canvas（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Harbor/Solid` | #182536 | strong（snow）、ink（snow）、chrome-text（snow） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `Navy/Ocean/Solid` | #102A43 | strong（sky）、ink（sky）、chrome-text（sky） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `Navy/Eclipse/L4` | #000816 55% | chrome（holographic）、topbar（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Trench/L5` | #000C1E 82% | panel（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Fjord/L4` | #000C1C 48% | surface（holographic）、card（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Baltic/L5` | #001026 76% | raised（holographic）、track（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Admiral/L5` | #001024 72% | card-over（holographic） | 役割の具体色へ（役割の行を参照） |
| `Navy/Twilight/L4` | #0E162E 62% | panel（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Night/L4` | #121C38 56% | raised（cosmos）、track（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Prussian/L4` | #182442 65% | hover（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Denim/L5` | #1C2A4C 70% | selected（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Charcoal/L3` | #202332 30% | chrome（cosmos）、topbar（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Charcoal/L4` | #202332 50% | surface（cosmos）、card（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Navy/Charcoal/L5` | #202332 80% | card-over（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Snow/Solid` | #EDF3F9 | hover（snow）、nav-over（snow）、card-over（snow） | 役割の具体色へ（役割の行を参照） |
| `Blue/Ice/Solid` | #EAF6FF | hover（sky）、nav-over（sky）、card-over（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Frost/Solid` | #E4EEF9 | selected（snow）、nav-active（snow） | 役割の具体色へ（役割の行を参照） |
| `Blue/Breeze/Solid` | #E3F2FC | chrome（sky）、topbar（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Pale/Solid` | #CDE9FC | selected（sky）、nav-active（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Cloud/Solid` | #C9DFEF | line（sky）、surface-line（sky）、track（sky）、card-line（sky）、chrome-seam（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Powder/L4` | #C4E0F2 78% | muted（default） | 役割の具体色へ（役割の行を参照） |
| `Blue/Powder/L5` | #C4E0F2 95% | ink（default）、chrome-text（default） | 役割の具体色へ（役割の行を参照） |
| `Blue/Glacier/Solid` | #C0E0F0 | ink（holographic）、chrome-text（holographic） | 役割の具体色へ（役割の行を参照） |
| `Blue/Sky/Solid` | #9FC6E0 | edge（sky）、chrome-edge（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Mist/Solid` | #7AAEC8 | muted（holographic） | 役割の具体色へ（役割の行を参照） |
| `Blue/Sapphire/L4` | #64A0FF 42% | card-over-line（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Azure/L2` | #5A9FFF 10% | nav-active（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Azure/L4` | #5A9FFF 45% | thumb-over（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Cornflower/L1` | #5082DC 8% | line（cosmos）、nav-over（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Cornflower/L2` | #5082DC 14% | edge（cosmos）、chrome-edge（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Cornflower/L3` | #5082DC 25% | thumb（cosmos） | 役割の具体色へ（役割の行を参照） |
| `Blue/Cobalt/Solid` | #4E83CD | accent-base（cosmos） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `Blue/Slate/Solid` | #6173AD | ahead（snow） | 廃止（廃止する役割だけが参照） |
| `Blue/Indigo/Solid` | #5769BD | ahead（sky） | 廃止（廃止する役割だけが参照） |
| `Blue/Bright/Solid` | #0078C8 | accent-base（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Royal/Solid` | #2563A6 | accent-base（snow） | 役割の具体色へ（役割の行を参照） |
| `Blue/Deep/Solid` | #005C9F | focus（sky）、primary（sky） | 役割の具体色へ（役割の行を参照） |
| `Blue/Steel/Solid` | #20578F | focus（snow）、primary（snow） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Bright/Solid` | #46D2FF | accent-base（default）、ブランド識別色 | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした。識別色はブランド定義の具体色へ |
| `Cyan/Bright/L1` | #46D2FF 6% | hover（default）、nav-over（default） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Bright/L2` | #46D2FF 10% | selected（default）、nav-active（default） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Bright/L3` | #46D2FF 12% | line（default）、surface-line（default）、card-line（default）、card-over（default）、chrome-seam（default） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Bright/L4` | #46D2FF 18% | edge（default）、chrome-edge（default）、thumb（default） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Bright/L5` | #46D2FF 28% | card-over-line（default） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Vivid/L1` | #00C8FF 6% | hover（holographic）、nav-over（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Vivid/L2` | #00C8FF 10% | selected（holographic）、nav-active（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Vivid/L3` | #00C8FF 15% | line（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Vivid/L4` | #00C8FF 28% | edge（holographic）、chrome-edge（holographic）、thumb（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Vivid/L5` | #00C8FF 32% | surface-line（holographic）、card-line（holographic）、chrome-seam（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Electric/L4` | #00DCFF 55% | thumb-over（holographic）、card-over-line（holographic） | 役割の具体色へ（役割の行を参照） |
| `Cyan/Turquoise/Solid` | #00C8F0 | accent-base（holographic） | 役割の具体色へ（役割の行を参照）。混色の材料は、強調の元色だけを役割への参照にし、強調文字と同じ値は式の中の色の値にした |
| `Teal/Mist/Solid` | #EDF8F7 | hover（lagoon）、card-over（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Pale/Solid` | #D4EFEC | selected（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Haze/Solid` | #C8DEDC | line（lagoon）、surface-line（lagoon）、track（lagoon）、card-line（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Sage/Solid` | #97BFBD | edge（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Steel/Solid` | #62969C | chrome-edge（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Medium/Solid` | #006571 | focus（lagoon）、nav-over（lagoon）、accent-base（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Dark/Solid` | #005862 | chrome（lagoon）、primary（lagoon）、topbar（lagoon）、chrome-seam（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Deep/Solid` | #003239 | strong（lagoon）、nav-active（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Ink/Solid` | #1B333B | ink（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Teal/Spruce/Solid` | #176957 | 混色の材料 | 式の中の材料色として残す |
| `Teal/Emerald/Solid` | #006958 | 混色の材料 | 式の中の材料色として残す |
| `Green/Pale/Solid` | #E5F6E8 | added（lagoon） | 廃止（廃止する役割だけが参照） |
| `Green/Light/Solid` | #BCFFCB | chrome-good（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Green/Spring/Solid` | #72F5BC | 混色の材料 | 式の中の材料色として残す |
| `Green/Emerald/Solid` | #00E896 | 混色の材料 | 式の中の材料色として残す |
| `Green/Grass/Solid` | #2F9458 | 混色の材料 | 式の中の材料色として残す |
| `Green/Forest/Solid` | #237336 | good（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Yellow/Butter/Solid` | #FFF4DC | warning-fill（lagoon） | 廃止（廃止する役割だけが参照） |
| `Yellow/Cream/Solid` | #FFF1DA | warning-fill（sky） | 廃止（廃止する役割だけが参照） |
| `Yellow/Straw/Solid` | #FFE1A5 | chrome-warn（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Yellow/Amber/Solid` | #FFC65C | warning-base（default） | 式の中の材料色として残す |
| `Orange/Cream/Solid` | #FBF2E6 | warning-fill（snow） | 廃止（廃止する役割だけが参照） |
| `Orange/Bright/Solid` | #FF8C00 | warning-base（holographic） | 式の中の材料色として残す |
| `Orange/Caramel/Solid` | #B87A20 | warning-base（cosmos） | 式の中の材料色として残す |
| `Orange/Ochre/Solid` | #935000 | warn（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Orange/Copper/Solid` | #8B4B00 | 混色の材料 | 式の中の材料色として残す |
| `Orange/Bronze/Solid` | #874B0E | 混色の材料 | 式の中の材料色として残す |
| `Orange/Rust/Solid` | #8D430B | — | 廃止（参照なし） |
| `Red/Blush/Solid` | #FFEDF0 | removed（lagoon） | 廃止（廃止する役割だけが参照） |
| `Red/Coral/Solid` | #FF6E78 | 混色の材料 | 式の中の材料色として残す |
| `Red/Pink/Solid` | #FF4466 | 混色の材料 | 式の中の材料色として残す |
| `Red/Brick/Solid` | #C56868 | 混色の材料 | 式の中の材料色として残す |
| `Red/Carmine/Solid` | #AC2541 | bad（lagoon） | 役割の具体色へ（役割の行を参照） |
| `Red/Crimson/Solid` | #AE2544 | 混色の材料 | 式の中の材料色として残す |
| `Red/Ruby/Solid` | #A52F44 | 混色の材料 | 式の中の材料色として残す |
| `Purple/Lilac/Solid` | #D9AFFF | — | 改名の記号の式の材料色として残す |
| `Purple/Violet/Solid` | #AA72FA | — | 廃止（rename の材料） |
| `Purple/Iris/Solid` | #59549C | ahead（lagoon） | 廃止（廃止する役割だけが参照） |
| `Purple/Grape/Solid` | #624494 | — | 廃止（参照なし） |
| `Purple/Plum/Solid` | #653897 | — | 改名の記号の式の材料色として残す |
| `Cyan/Sky/Solid` | #73DCFF（混色） | focus（default）、primary（default）、ahead（default） | 役割の式（素材色と色の値の混色）へ |
| `Green/Mint/Solid` | #93F6CE（混色） | good（default）、chrome-good（default） | 役割の式（素材色と色の値の混色）へ |
| `Yellow/Honey/Solid` | #FBD07C（混色） | warn（default）、chrome-warn（default） | 役割の式（素材色と色の値の混色）へ |
| `Red/Peach/Solid` | #FB8C95（混色） | bad（default） | 役割の式（素材色と色の値の混色）へ |
| `Green/Spring/L2` | #72F5BC 10%（混色） | added（default） | 廃止（廃止する役割だけが参照） |
| `Red/Coral/L2` | #FF6E78 12%（混色） | removed（default） | 廃止（廃止する役割だけが参照） |
| `Blue/Periwinkle/Solid` | #95B5E1（混色） | focus（cosmos）、primary（cosmos）、ahead（cosmos） | 役割の式（素材色と色の値の混色）へ |
| `Green/Leaf/Solid` | #69B287（混色） | good（cosmos）、chrome-good（cosmos） | 役割の式（素材色と色の値の混色）へ |
| `Orange/Sand/Solid` | #D3AD75（混色） | warn（cosmos）、chrome-warn（cosmos） | 役割の式（素材色と色の値の混色）へ |
| `Red/Dusty/Solid` | #D28989（混色） | bad（cosmos） | 役割の式（素材色と色の値の混色）へ |
| `Green/Grass/L2` | #2F9458 10%（混色） | added（cosmos） | 廃止（廃止する役割だけが参照） |
| `Red/Brick/L2` | #C56868 12%（混色） | removed（cosmos） | 廃止（廃止する役割だけが参照） |
| `Cyan/Aqua/Solid` | #41D5F4（混色） | focus（holographic）、primary（holographic）、ahead（holographic） | 役割の式（素材色と色の値の混色）へ |
| `Green/Seafoam/Solid` | #41ECB3（混色） | good（holographic）、chrome-good（holographic） | 役割の式（素材色と色の値の混色）へ |
| `Orange/Apricot/Solid` | #FAA233（混色） | warn（holographic）、chrome-warn（holographic） | 役割の式（素材色と色の値の混色）へ |
| `Red/Rose/Solid` | #FA6C88（混色） | bad（holographic） | 役割の式（素材色と色の値の混色）へ |
| `Green/Emerald/L2` | #00E896 10%（混色） | added（holographic） | 廃止（廃止する役割だけが参照） |
| `Red/Pink/L2` | #FF4466 12%（混色） | removed（holographic） | 廃止（廃止する役割だけが参照） |
| `Teal/Pine/Solid` | #17564E（混色） | good（snow）、chrome-good（snow） | 役割の式（素材色と色の値の混色）へ |
| `Orange/Umber/Solid` | #714316（混色） | warn（snow）、chrome-warn（snow） | 役割の式（素材色と色の値の混色）へ |
| `Red/Wine/Solid` | #862D41（混色） | bad（snow） | 役割の式（素材色と色の値の混色）へ |
| `Teal/Spruce/L2` | #176957 10%（混色） | added（snow） | 廃止（廃止する役割だけが参照） |
| `Red/Ruby/L2` | #A52F44 12%（混色） | removed（snow） | 廃止（廃止する役割だけが参照） |
| `Teal/Jade/Solid` | #045752（混色） | good（sky）、chrome-good（sky） | 役割の式（素材色と色の値の混色）へ |
| `Orange/Chestnut/Solid` | #72440D（混色） | warn（sky）、chrome-warn（sky） | 役割の式（素材色と色の値の混色）へ |
| `Red/Berry/Solid` | #8B2644（混色） | bad（sky） | 役割の式（素材色と色の値の混色）へ |
| `Teal/Emerald/L2` | #006958 10%（混色） | added（sky） | 廃止（廃止する役割だけが参照） |
| `Red/Crimson/L2` | #AE2544 12%（混色） | removed（sky） | 廃止（廃止する役割だけが参照） |
