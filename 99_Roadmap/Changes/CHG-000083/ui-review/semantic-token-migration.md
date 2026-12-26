# Semantic Token の移行対応表

対象：Workbench（UI-000021）の共通設計の Semantic Token。
状態：作業ツリーの設計候補。
人の正式承認前。
背景と判断は[Typography と Semantic Token の横断是正](typography-token-review.md)を参照する。

## 読み方

- 旧 ID は是正前の生成物（Typography と Semantic Token の横断是正の前の作業時点で、Git に記録していない）、新 ID は作業ツリーの生成物から作った。
- 値が変わらない読替えだけの行と、部品の再設計で廃止・新規になった行を、理由の列で分ける。
- 複数の Variant に共通する値は、最初の Variant に値を置き、他の Variant は別名で参照する。
- 同じ旧 ID が複数の Variant へ分かれる場合は、代表の新 ID と件数を示す。
- Navigation 5部品の再編（2026-12-25）で改名・統合・新規になった行は、[確認結果の Token の旧新対応](review-results.md#navigation-transfer)を正とする。
- Collections の再設計（2026-12-25）で改名・移動した List Row・Tooltip の行は、[確認結果の Token の旧新対応](review-results.md#collections-redesign)を正とする。
  下の表の `NavigationItem/Primary/*` は `IconButton/Navigation/*` へ移した。
- Tree・Board・Timeline・Dependency・Charts の再設計（2026-12-25）で改名・廃止・新規になった行（DependencyGraph・GraphNode・GraphEdge・DistributionBar・Legend など）は、[確認結果の Token の旧新対応](review-results.md#work-views-redesign)を正とする。
- Layout の再編（2026-12-25）で廃止・統合した行（Stack・Card・Panel・Scroll Area と、Divider・Splitter・Accordion Item の旧名）は、[確認結果の Token の旧新対応](review-results.md#layout-redesign)を正とする。
- インデックス（cc117ab05 にステージした変更）の生成物は中間の時点で、旧 ID の列と一致するのは Select の改名12件と部品の再設計の一部だけである。
  他の行は、インデックスの時点ですでに中間の ID（例：`SplitButton/Primary/...`）になっている。
- ID が変わらない行（145件）は載せない（是正前の生成物と比べた数で、Git からは再現できない。前回の記録の172件から、Inputs の再設計と Select の改名12件により減った）。
- Media の見直し（Icon・Image・Avatar とサイドバーのプロフィール）で廃止・新規になった行も、部品の再設計に数える（[経緯](media-review.md)）。
- Button 系の再設計と単行コントロールの標準操作高の統一（Button・Icon Button・Split Button・Text Field・Select）で廃止・改名・新規になった行も、部品の再設計に数える（[経緯](review-results.md#button-系の再設計と単行コントロールの標準操作高の統一)）。
  ID が変わらず値の参照先だけが変わった行（Button の共通属性を Primary へ集めた別名、Tabs・Menu Item の高さを標準操作高から外した行）は載せない。
  Text Area の高さは当時は参照先の変更だったが、後の Inputs の再設計で廃止したため表に載る。
- Inputs 11部品の再設計（Form Group・Form Field・Text Field・Text Area・Select・Checkbox・Checkbox Group・Radio Button・Radio Group・Segmented Control・Date Field）と、Link の無効の理由の表示で廃止・改名・新規になった行も、部品の再設計に数える（[経緯](review-results.md#inputs-11部品の再設計と焦点の表示の統一)）。
  Radio Group の項目単位の値は Radio Button へ、Date Field の Primary は Date へ、Segmented Control の最小高は外寸の高さへ移した。
  Text Area の高さと文字の大きさは廃止し、行数・最小高と Text の Variant で決める。
  Form Group は Variant を Vertical・Horizontal とし、Primary を Vertical へ移した（Horizontal は Vertical を参照する）。
  ID が変わらず意味か値が変わった行は表に載せず、次に示す。
  Radio Group の Container の PaddingInline・PaddingBlock は、項目の余白からグループの外枠の余白へ意味を変えた（PaddingBlock は値も 4px から 8px）。
  Checkbox・Radio Button の Indicator の Width・Height は 17px から 16px、Segmented Control の Option の PaddingInline は 12px から 10px にした。
  Segmented Control の選択中の Background と Text の色は、選択の色から強調色の塗りとその上の文字の色へ変えた。
- 8件の確定判断の反映で、Select の Ghost を OnBand へ改名し、Checkbox・Radio Button の行の最小高（MinHeight）を新規にした。
  改名の12件は値を変えず、旧 ID と新 ID を表に残す。
  共通の操作の角丸（`Semantic/Base/Interactive/Control/Radius`）は ID を変えず、6テーマとも 6px にした。
- Base の改名 36 件のうち 4 件（Height・Radius・Width で終わる ID）は、段数と末尾の属性名が合っていたため是正前の違反数（32件）に数えていない。
  並びが Kind/Category/Property だったため、他と同じ Category/Name/Property へ改めた。

## 理由ごとの件数

| 理由 | 件数 |
|---|---|
| Variant を Primary として明示 | 303 |
| 部品の再設計 | 335 |
| Base の並びを Category/Name/Property へ | 36 |
| Select の Ghost を OnBand へ改名 | 12 |
| 意味を State へ | 16 |
| Variant にあった増減を部位へ | 2 |
| MonoSmall の標準 12px を使う | 1 |
| Highlighted を State へ | 1 |

部品の再設計 335 件には、帯の上の Badge の色を Select の OnBand（旧 Ghost）が所有する2件を含む。

## 対応表

| 旧 ID | 新 ID | 理由 |
|---|---|---|
| `Semantic/Base/Color/Structural/Canvas` | `Semantic/Base/Structural/Canvas/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Surface` | `Semantic/Base/Structural/Surface/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Raised` | `Semantic/Base/Structural/Raised/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Floating` | `Semantic/Base/Structural/Floating/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/OnBand` | `Semantic/Base/Structural/OnBand/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Foreground` | `Semantic/Base/Structural/Foreground/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Strong` | `Semantic/Base/Structural/Strong/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Muted` | `Semantic/Base/Structural/Muted/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Divider` | `Semantic/Base/Structural/Divider/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Structural/Outline` | `Semantic/Base/Structural/Outline/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Accent/Default` | `Semantic/Base/Accent/Default/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/Disabled` | `Semantic/Base/Interactive/Disabled/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/Focus` | `Semantic/Base/Interactive/Focus/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/FocusOnBand` | `Semantic/Base/Interactive/FocusOnBand/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/ActionHover` | `Semantic/Base/Interactive/ActionHover/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/ItemHover` | `Semantic/Base/Interactive/ItemHover/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/Selected` | `Semantic/Base/Interactive/Selected/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/OnSelected` | `Semantic/Base/Interactive/OnSelected/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/Indicator` | `Semantic/Base/Interactive/Indicator/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Interactive/SelectedHover` | `Semantic/Base/Interactive/SelectedHover/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Functional/Success` | `Semantic/Base/Functional/Success/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Functional/Warning` | `Semantic/Base/Functional/Warning/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Functional/Error` | `Semantic/Base/Functional/Error/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Functional/Invalid` | `Semantic/Base/Functional/Invalid/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Functional/Danger` | `Semantic/Base/Functional/Danger/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Data/Primary` | `Semantic/Base/Data/Primary/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Color/Data/Secondary` | `Semantic/Base/Data/Secondary/Color` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Size/Interactive/Height` | `Semantic/Base/Interactive/Control/Height` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Shape/Structural/Radius` | `Semantic/Base/Structural/Surface/Radius` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Shape/Interactive/Radius` | `Semantic/Base/Interactive/Control/Radius` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Border/Structural/Width` | `Semantic/Base/Structural/Divider/Width` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Border/Interactive/FocusWidth` | `Semantic/Base/Interactive/Focus/Width` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Effect/Interactive/DisabledOpacity` | `Semantic/Base/Interactive/Disabled/Opacity` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Effect/Structural/BackdropBlur` | `Semantic/Base/Structural/Backdrop/Blur` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Effect/Structural/SurfaceShadow` | `Semantic/Base/Structural/Surface/Shadow` | Base の並びを Category/Name/Property へ |
| `Semantic/Base/Effect/Structural/FloatingShadow` | `Semantic/Base/Structural/Floating/Shadow` | Base の並びを Category/Name/Property へ |
| `Semantic/Components/Link/Text/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Text/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Dot/GoodMark/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Dot/WarnMark/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Dot/BadMark/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Dot/AccentMark/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Dot/MutedMark/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Badge/Text/LineHeight` | （廃止） | 部品の再設計 |
| `Semantic/Components/Identifier/Text/Color` | `Semantic/Components/Identifier/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/Identifier/Text/FontSize` | （廃止） | MonoSmall の標準 12px を使う |
| （新規） | `Semantic/Components/Identifier/Copyable/Text/Color` | 部品の再設計 |
| `Semantic/Components/Icon/Container/Width` | （廃止） | 部品の再設計 |
| `Semantic/Components/Icon/Container/Height` | （廃止） | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XXSmall/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XXSmall/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XSmall/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XSmall/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Small/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Small/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Medium/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Medium/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Large/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/Large/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XLarge/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XLarge/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XXLarge/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Icon/XXLarge/Container/Height` | 部品の再設計 |
| `Semantic/Components/Image/Container/Radius` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Background/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Text/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Container/Width` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Container/Height` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Text/FontWeight` | （廃止） | 部品の再設計 |
| `Semantic/Components/Avatar/Text/LineHeight` | （廃止） | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Container/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Small/Text/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Medium/Text/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/Large/Text/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Avatar/XLarge/Text/Color` | 部品の再設計 |
| `Semantic/Components/Button/CompactContainer/PaddingInline` | （廃止） | 部品の再設計 |
| `Semantic/Components/Button/CompactText/LineHeight` | （廃止） | 部品の再設計 |
| `Semantic/Components/SplitButton/OpenBackground/Color` | `Semantic/Components/SplitButton/Primary/MenuBackground/Color/Expanded` | 部品の再設計 |
| `Semantic/Components/SplitButton/Toggle/PaddingInline` | `Semantic/Components/SplitButton/Primary/MainButton/PaddingInline` | 部品の再設計 |
| `Semantic/Components/SplitButton/Border/Color/Default` | `Semantic/Components/SplitButton/Primary/Border/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Border/Color/Selected` | `Semantic/Components/SplitButton/Primary/Border/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Border/Width` | `Semantic/Components/SplitButton/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Border/Style` | `Semantic/Components/SplitButton/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Container/Radius` | `Semantic/Components/SplitButton/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Text/Color/Default` | `Semantic/Components/SplitButton/Primary/Text/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Text/Color/Selected` | `Semantic/Components/SplitButton/Primary/Text/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Background/Color/Default` | `Semantic/Components/SplitButton/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Background/Color/Selected` | `Semantic/Components/SplitButton/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Container/Height` | `Semantic/Components/SplitButton/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/HitBackground/Color/Default` | `Semantic/Components/SplitButton/Primary/MainBackground/Color/Default`（MenuBackground にも同じ値） | 部品の再設計 |
| `Semantic/Components/SplitButton/HitBackground/Color/Hover` | `Semantic/Components/SplitButton/Primary/MainBackground/Color/Hover`（MenuBackground にも同じ値） | 部品の再設計 |
| `Semantic/Components/SplitButton/HitBackground/Color/Pressed` | `Semantic/Components/SplitButton/Primary/MainBackground/Color/Pressed`（MenuBackground にも同じ値） | 部品の再設計 |
| `Semantic/Components/SplitButton/HitBackground/Color/Disabled` | `Semantic/Components/SplitButton/Primary/MainBackground/Color/Disabled`（MenuBackground にも同じ値） | 部品の再設計 |
| `Semantic/Components/SplitButton/Container/Opacity/Default` | `Semantic/Components/SplitButton/Primary/Container/Opacity/Default` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Container/Opacity/Disabled` | `Semantic/Components/SplitButton/Primary/Container/Opacity/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/FocusRing/Color` | `Semantic/Components/SplitButton/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/FocusRing/Width` | `Semantic/Components/SplitButton/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/SplitButton/Menu/Width` | `Semantic/Components/SplitButton/Primary/MenuButton/Width` | 部品の再設計 |
| `Semantic/Components/SplitButton/Arrow/Width` | （廃止） | 部品の再設計 |
| `Semantic/Components/SplitButton/Arrow/Height` | （廃止） | 部品の再設計 |
| `Semantic/Components/SplitButton/Divider/Width` | `Semantic/Components/SplitButton/Primary/Divider/Width` | Variant を Primary として明示 |
| `Semantic/Components/SplitButton/Divider/Opacity` | `Semantic/Components/SplitButton/Primary/Divider/Opacity` | Variant を Primary として明示 |
| `Semantic/Components/FormGroup/Container/Gap` | `Semantic/Components/FormGroup/Vertical/Container/Gap` | 部品の再設計 |
| `Semantic/Components/FormField/Container/Gap` | `Semantic/Components/FormField/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Border/Color/Default` | `Semantic/Components/TextField/Primary/Border/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Border/Color/Invalid` | `Semantic/Components/TextField/Primary/Border/Color/Invalid` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Border/Width` | `Semantic/Components/TextField/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Border/Style` | `Semantic/Components/TextField/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Container/Radius` | `Semantic/Components/TextField/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Container/PaddingInline` | `Semantic/Components/TextField/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/TextField/FocusRing/Color` | `Semantic/Components/TextField/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/TextField/FocusRing/Width` | `Semantic/Components/TextField/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Container/Height` | `Semantic/Components/TextField/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/TextField/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/TextField/SearchIcon/Width` | （廃止） | 部品の再設計 |
| `Semantic/Components/TextField/SearchIcon/Height` | （廃止） | 部品の再設計 |
| `Semantic/Components/TextArea/Border/Color/Default` | `Semantic/Components/TextArea/Primary/Border/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Border/Color/Invalid` | `Semantic/Components/TextArea/Primary/Border/Color/Invalid` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Border/Width` | `Semantic/Components/TextArea/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Border/Style` | `Semantic/Components/TextArea/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Container/Radius` | `Semantic/Components/TextArea/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Container/PaddingInline` | `Semantic/Components/TextArea/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/FocusRing/Color` | `Semantic/Components/TextArea/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/FocusRing/Width` | `Semantic/Components/TextArea/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/TextArea/Container/Height` | （廃止） | 部品の再設計 |
| `Semantic/Components/TextArea/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/TextArea/Container/MinHeight` | `Semantic/Components/TextArea/Primary/Container/MinHeight` | Variant を Primary として明示 |
| `Semantic/Components/Select/Border/Color/Default` | `Semantic/Components/Select/Primary/Border/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Select/Border/Color/Invalid` | `Semantic/Components/Select/Primary/Border/Color/Invalid` | Variant を Primary として明示 |
| `Semantic/Components/Select/Border/Width` | `Semantic/Components/Select/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/Select/Border/Style` | `Semantic/Components/Select/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/Select/Container/Radius` | `Semantic/Components/Select/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/Select/Container/PaddingInline` | `Semantic/Components/Select/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/Select/FocusRing/Color` | `Semantic/Components/Select/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/Select/FocusRing/Width` | `Semantic/Components/Select/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/Select/Container/Height` | `Semantic/Components/Select/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/Select/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/Checkbox/Background/Color/Default` | `Semantic/Components/Checkbox/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Background/Color/Hover` | `Semantic/Components/Checkbox/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Container/Opacity/Default` | `Semantic/Components/Checkbox/Primary/Container/Opacity/Default` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Container/Opacity/Disabled` | `Semantic/Components/Checkbox/Primary/Container/Opacity/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Container/PaddingInline` | `Semantic/Components/Checkbox/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Container/PaddingBlock` | `Semantic/Components/Checkbox/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/FocusRing/Color` | `Semantic/Components/Checkbox/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/FocusRing/Width` | `Semantic/Components/Checkbox/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Indicator/Color` | `Semantic/Components/Checkbox/Primary/Indicator/Color` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Indicator/Width` | `Semantic/Components/Checkbox/Primary/Indicator/Width` | Variant を Primary として明示 |
| `Semantic/Components/Checkbox/Indicator/Height` | `Semantic/Components/Checkbox/Primary/Indicator/Height` | Variant を Primary として明示 |
| `Semantic/Components/CheckboxGroup/Container/Gap` | `Semantic/Components/CheckboxGroup/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/RadioButton/Indicator/Color` | `Semantic/Components/RadioButton/Primary/Indicator/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioButton/Primary/Indicator/Color/Disabled` | 部品の再設計 |
| `Semantic/Components/RadioButton/Indicator/Width` | `Semantic/Components/RadioButton/Primary/Indicator/Width` | Variant を Primary として明示 |
| `Semantic/Components/RadioButton/Indicator/Height` | `Semantic/Components/RadioButton/Primary/Indicator/Height` | Variant を Primary として明示 |
| `Semantic/Components/RadioGroup/Background/Color/Default` | `Semantic/Components/RadioButton/Primary/Background/Color/Default` | 部品の再設計 |
| `Semantic/Components/RadioGroup/Background/Color/Hover` | `Semantic/Components/RadioButton/Primary/Background/Color/Hover` | 部品の再設計 |
| `Semantic/Components/RadioGroup/Container/Opacity/Default` | `Semantic/Components/RadioButton/Primary/Container/Opacity/Default` | 部品の再設計 |
| `Semantic/Components/RadioGroup/Container/Opacity/Disabled` | `Semantic/Components/RadioButton/Primary/Container/Opacity/Disabled` | 部品の再設計 |
| `Semantic/Components/RadioGroup/Container/PaddingInline` | `Semantic/Components/RadioGroup/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/RadioGroup/Container/PaddingBlock` | `Semantic/Components/RadioGroup/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/RadioGroup/FocusRing/Color` | `Semantic/Components/RadioButton/Primary/FocusRing/Color` | 部品の再設計 |
| `Semantic/Components/RadioGroup/FocusRing/Width` | `Semantic/Components/RadioButton/Primary/FocusRing/Width` | 部品の再設計 |
| `Semantic/Components/SegmentedControl/Border/Width` | `Semantic/Components/SegmentedControl/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Border/Style` | `Semantic/Components/SegmentedControl/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Border/Color` | `Semantic/Components/SegmentedControl/Primary/Border/Color` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Container/Radius` | `Semantic/Components/SegmentedControl/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Container/MinHeight` | `Semantic/Components/SegmentedControl/Primary/Container/Height` | 部品の再設計 |
| `Semantic/Components/SegmentedControl/Option/PaddingInline` | `Semantic/Components/SegmentedControl/Primary/Option/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Option/Opacity/Default` | `Semantic/Components/SegmentedControl/Primary/Option/Opacity/Default` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Option/Opacity/Disabled` | `Semantic/Components/SegmentedControl/Primary/Option/Opacity/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/FocusRing/Width` | `Semantic/Components/SegmentedControl/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/FocusRing/Color` | `Semantic/Components/SegmentedControl/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/Default` | `Semantic/Components/SegmentedControl/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/Hover` | `Semantic/Components/SegmentedControl/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/Pressed` | `Semantic/Components/SegmentedControl/Primary/Background/Color/Pressed` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/Disabled` | `Semantic/Components/SegmentedControl/Primary/Background/Color/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/Selected` | `Semantic/Components/SegmentedControl/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/SelectedHover` | `Semantic/Components/SegmentedControl/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/SelectedPressed` | `Semantic/Components/SegmentedControl/Primary/Background/Color/SelectedPressed` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Background/Color/SelectedDisabled` | `Semantic/Components/SegmentedControl/Primary/Background/Color/SelectedDisabled` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Text/Color/Default` | `Semantic/Components/SegmentedControl/Primary/Text/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/SegmentedControl/Text/Color/Selected` | `Semantic/Components/SegmentedControl/Primary/Text/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/DateField/Border/Color/Default` | `Semantic/Components/DateField/Date/Border/Color/Default` | 部品の再設計 |
| `Semantic/Components/DateField/Border/Color/Invalid` | `Semantic/Components/DateField/Date/Border/Color/Invalid` | 部品の再設計 |
| `Semantic/Components/DateField/Border/Width` | `Semantic/Components/DateField/Date/Border/Width` | 部品の再設計 |
| `Semantic/Components/DateField/Border/Style` | `Semantic/Components/DateField/Date/Border/Style` | 部品の再設計 |
| `Semantic/Components/DateField/Container/Radius` | `Semantic/Components/DateField/Date/Container/Radius` | 部品の再設計 |
| `Semantic/Components/DateField/Container/PaddingInline` | `Semantic/Components/DateField/Date/Container/PaddingInline` | 部品の再設計 |
| `Semantic/Components/DateField/FocusRing/Color` | `Semantic/Components/DateField/Date/FocusRing/Color` | 部品の再設計 |
| `Semantic/Components/DateField/FocusRing/Width` | `Semantic/Components/DateField/Date/FocusRing/Width` | 部品の再設計 |
| `Semantic/Components/DateField/Container/Height` | `Semantic/Components/DateField/Date/Container/Height` | 部品の再設計 |
| `Semantic/Components/NavigationItem/Container/Width` | `Semantic/Components/NavigationItem/Primary/Container/Width` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Text/Color/Default` | `Semantic/Components/NavigationItem/Primary/Text/Color/Default` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Text/Color/Selected` | `Semantic/Components/NavigationItem/Primary/Text/Color/Selected` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/Default` | `Semantic/Components/NavigationItem/Primary/Background/Color/Default` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/Hover` | `Semantic/Components/NavigationItem/Primary/Background/Color/Hover` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/Pressed` | `Semantic/Components/NavigationItem/Primary/Background/Color/Pressed` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/Disabled` | `Semantic/Components/NavigationItem/Primary/Background/Color/Disabled` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/Selected` | `Semantic/Components/NavigationItem/Primary/Background/Color/Selected` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/SelectedHover` | `Semantic/Components/NavigationItem/Primary/Background/Color/SelectedHover` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/SelectedPressed` | `Semantic/Components/NavigationItem/Primary/Background/Color/SelectedPressed` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Background/Color/SelectedDisabled` | `Semantic/Components/NavigationItem/Primary/Background/Color/SelectedDisabled` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/FocusRing/Color` | `Semantic/Components/NavigationItem/Primary/FocusRing/Color` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/FocusRing/Width` | `Semantic/Components/NavigationItem/Primary/FocusRing/Width` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Container/Opacity/Default` | `Semantic/Components/NavigationItem/Primary/Container/Opacity/Default` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/NavigationItem/Container/Opacity/Disabled` | `Semantic/Components/NavigationItem/Primary/Container/Opacity/Disabled` | Variant を Primary として明示（後に IconButton/Navigation へ統合） |
| `Semantic/Components/Tabs/Background/Color/Default` | `Semantic/Components/Tabs/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Background/Color/Hover` | `Semantic/Components/Tabs/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Background/Color/Selected` | `Semantic/Components/Tabs/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Background/Color/SelectedHover` | `Semantic/Components/Tabs/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Text/Color/Default` | `Semantic/Components/Tabs/Primary/Text/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Text/Color/Selected` | `Semantic/Components/Tabs/Primary/Text/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Text/FontSize` | `Semantic/Components/Tabs/Primary/Text/FontSize` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Container/PaddingInline` | `Semantic/Components/Tabs/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Container/PaddingBlock` | `Semantic/Components/Tabs/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Container/MinHeight` | `Semantic/Components/Tabs/Primary/Container/MinHeight` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Indicator/Color/Default` | `Semantic/Components/Tabs/Primary/Indicator/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Tabs/Indicator/Color/Selected` | `Semantic/Components/Tabs/Primary/Indicator/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/Menu/Container/Gap` | `Semantic/Components/Menu/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Container/MinHeight` | `Semantic/Components/MenuItem/Primary/Container/MinHeight` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Container/PaddingInline` | `Semantic/Components/MenuItem/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Container/Opacity/Default` | `Semantic/Components/MenuItem/Primary/Container/Opacity/Default` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Container/Opacity/Disabled` | `Semantic/Components/MenuItem/Primary/Container/Opacity/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/Default` | `Semantic/Components/MenuItem/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/Hover` | `Semantic/Components/MenuItem/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/Pressed` | `Semantic/Components/MenuItem/Primary/Background/Color/Pressed` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/Disabled` | `Semantic/Components/MenuItem/Primary/Background/Color/Disabled` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/Selected` | `Semantic/Components/MenuItem/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/SelectedHover` | `Semantic/Components/MenuItem/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/SelectedPressed` | `Semantic/Components/MenuItem/Primary/Background/Color/SelectedPressed` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Background/Color/SelectedDisabled` | `Semantic/Components/MenuItem/Primary/Background/Color/SelectedDisabled` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Text/Color/Default` | `Semantic/Components/MenuItem/Primary/Text/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Text/Color/Selected` | `Semantic/Components/MenuItem/Primary/Text/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/Text/FontSize` | `Semantic/Components/MenuItem/Primary/Text/FontSize` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/FocusRing/Width` | `Semantic/Components/MenuItem/Primary/FocusRing/Width` | Variant を Primary として明示 |
| `Semantic/Components/MenuItem/FocusRing/Color` | `Semantic/Components/MenuItem/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/Breadcrumb/Text/Color` | `Semantic/Components/Breadcrumb/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/List/Text/Color` | `Semantic/Components/List/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/ListRow/Mark/FontWeight` | `Semantic/Components/ListRow/Primary/Mark/FontWeight` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Good/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Success` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Bad/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Error` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Ink/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Neutral` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Muted/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Muted` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Warn/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Warning` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Rename/Mark/Color` | `Semantic/Components/ListRow/Primary/Mark/Color/Distinct` | 意味を State へ（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Container/MinHeight` | `Semantic/Components/ListRow/Primary/Container/MinHeight` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Container/PaddingInline` | `Semantic/Components/ListRow/Primary/Container/PaddingInline` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/Default` | `Semantic/Components/ListRow/Primary/Background/Color/Default` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/Hover` | `Semantic/Components/ListRow/Primary/Background/Color/Hover` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/Pressed` | `Semantic/Components/ListRow/Primary/Background/Color/Pressed` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/Disabled` | `Semantic/Components/ListRow/Primary/Background/Color/Disabled` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/Selected` | `Semantic/Components/ListRow/Primary/Background/Color/Selected` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/SelectedHover` | `Semantic/Components/ListRow/Primary/Background/Color/SelectedHover` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/SelectedPressed` | `Semantic/Components/ListRow/Primary/Background/Color/SelectedPressed` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Background/Color/SelectedDisabled` | `Semantic/Components/ListRow/Primary/Background/Color/SelectedDisabled` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Text/Color` | `Semantic/Components/ListRow/Primary/Text/Color` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/FocusRing/Color` | `Semantic/Components/ListRow/Primary/FocusRing/Color` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/FocusRing/Width` | `Semantic/Components/ListRow/Primary/FocusRing/Width` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Container/Gap` | `Semantic/Components/ListRow/Primary/Container/Gap` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Container/PaddingBlock` | `Semantic/Components/ListRow/Primary/Container/PaddingBlock` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Indicator/Width` | `Semantic/Components/ListRow/Primary/Indicator/Width` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Indicator/Color` | `Semantic/Components/ListRow/Primary/Indicator/Color` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Text/FontWeight` | `Semantic/Components/ListRow/Primary/Text/FontWeight` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/Text/LineHeight` | `Semantic/Components/ListRow/Primary/Text/LineHeight` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/PathText/LineHeight` | `Semantic/Components/ListRow/Primary/PathText/LineHeight` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/PathText/Color` | `Semantic/Components/ListRow/Primary/PathText/Color` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/ListRow/PathText/FontSize` | `Semantic/Components/ListRow/Primary/PathText/FontSize` | Variant を Primary として明示（後に ListItem へ改名） |
| `Semantic/Components/Table/Cell/PaddingInline` | `Semantic/Components/Table/Primary/Cell/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/Table/Cell/PaddingBlock` | `Semantic/Components/Table/Primary/Cell/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/Table/RowDivider/Color` | `Semantic/Components/Table/Primary/RowDivider/Color` | Variant を Primary として明示 |
| `Semantic/Components/Table/Background/Color` | `Semantic/Components/Table/Primary/Background/Color` | Variant を Primary として明示 |
| `Semantic/Components/Tree/Text/Color` | `Semantic/Components/Tree/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/TreeItem/Background/Color/Default` | `Semantic/Components/TreeItem/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/TreeItem/Background/Color/Hover` | `Semantic/Components/TreeItem/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/TreeItem/Background/Color/Selected` | `Semantic/Components/TreeItem/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/TreeItem/Background/Color/SelectedHover` | `Semantic/Components/TreeItem/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/TreeGrid/Background/Color` | `Semantic/Components/TreeGrid/Primary/Background/Color` | Variant を Primary として明示 |
| `Semantic/Components/Board/Container/Gap` | `Semantic/Components/Board/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/BoardColumn/Container/Gap` | `Semantic/Components/BoardColumn/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/Header/Color` | `Semantic/Components/Timeline/Primary/Header/Color` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/Header/FontSize` | `Semantic/Components/Timeline/Primary/Header/FontSize` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/TodayLine/Color` | `Semantic/Components/Timeline/Primary/TodayLine/Color` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/TodayLine/Style` | `Semantic/Components/Timeline/Primary/TodayLine/Style` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/RowBackground/Color/Default` | `Semantic/Components/Timeline/Primary/RowBackground/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Timeline/RowBackground/Color/Selected` | `Semantic/Components/Timeline/Primary/RowBackground/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/TimelineBar/Bar/Color` | `Semantic/Components/TimelineBar/Primary/Bar/Color` | Variant を Primary として明示 |
| `Semantic/Components/TimelineBar/Bar/Height` | `Semantic/Components/TimelineBar/Primary/Bar/Height` | Variant を Primary として明示 |
| `Semantic/Components/TimelineBar/Bar/Radius` | `Semantic/Components/TimelineBar/Primary/Bar/Radius` | Variant を Primary として明示 |
| `Semantic/Components/TimelineMarker/Text/Color` | `Semantic/Components/TimelineMarker/Primary/Text/Color` | Variant を Primary として明示 |
| （新規） | `Semantic/Components/TimelineMarker/Milestone/Text/Color` | 部品の再設計 |
| `Semantic/Components/DependencyGraph/Background/Color` | `Semantic/Components/DependencyGraph/Primary/Background/Color` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Text/Color/Default` | `Semantic/Components/GraphNode/Primary/Text/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Text/Color/Selected` | `Semantic/Components/GraphNode/Primary/Text/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Background/Color/Default` | `Semantic/Components/GraphNode/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Background/Color/Hover` | `Semantic/Components/GraphNode/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Background/Color/Selected` | `Semantic/Components/GraphNode/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/GraphNode/Background/Color/SelectedHover` | `Semantic/Components/GraphNode/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/GraphEdge/Path/Color` | `Semantic/Components/GraphEdge/Primary/Path/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/GraphEdge/Highlighted/Path/Color` | `Semantic/Components/GraphEdge/Primary/Path/Color/Highlighted` | Highlighted を State へ |
| `Semantic/Components/LineChart/Path/Color` | `Semantic/Components/LineChart/Primary/Path/Color` | Variant を Primary として明示 |
| `Semantic/Components/LineChart/Actual/Color` | `Semantic/Components/LineChart/Primary/Actual/Color` | Variant を Primary として明示 |
| `Semantic/Components/DistributionBar/Container/Height` | `Semantic/Components/DistributionBar/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/DistributionBar/Container/MarginBlock` | `Semantic/Components/DistributionBar/Primary/Container/MarginBlock` | Variant を Primary として明示 |
| `Semantic/Components/DistributionBar/GoodSegment/Color` | `Semantic/Components/DistributionBar/Primary/Segment/Color/Success` | 意味を State へ |
| `Semantic/Components/DistributionBar/WarnSegment/Color` | `Semantic/Components/DistributionBar/Primary/Segment/Color/Warning` | 意味を State へ |
| `Semantic/Components/DistributionBar/BadSegment/Color` | `Semantic/Components/DistributionBar/Primary/Segment/Color/Error` | 意味を State へ |
| `Semantic/Components/DistributionBar/FocusSegment/Color` | `Semantic/Components/DistributionBar/Primary/Segment/Color/Accent` | 意味を State へ |
| `Semantic/Components/DistributionBar/MutedSegment/Color` | `Semantic/Components/DistributionBar/Primary/Segment/Color/Muted` | 意味を State へ |
| `Semantic/Components/Legend/Item/Color/Default` | `Semantic/Components/Legend/Primary/Item/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Legend/Item/Color/Hover` | `Semantic/Components/Legend/Primary/Item/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Legend/GoodLegend/Color` | `Semantic/Components/Legend/Primary/Mark/Color/Success` | 意味を State へ |
| `Semantic/Components/Legend/WarnLegend/Color` | `Semantic/Components/Legend/Primary/Mark/Color/Warning` | 意味を State へ |
| `Semantic/Components/Legend/BadLegend/Color` | `Semantic/Components/Legend/Primary/Mark/Color/Error` | 意味を State へ |
| `Semantic/Components/Legend/FocusLegend/Color` | `Semantic/Components/Legend/Primary/Mark/Color/Accent` | 意味を State へ |
| `Semantic/Components/Legend/MutedLegend/Color` | `Semantic/Components/Legend/Primary/Mark/Color/Muted` | 意味を State へ |
| `Semantic/Components/Tooltip/Background/Color` | `Semantic/Components/Tooltip/Primary/Background/Color` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Text/Color` | `Semantic/Components/Tooltip/Primary/Text/Color` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Border/Color` | `Semantic/Components/Tooltip/Primary/Border/Color` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Border/Width` | `Semantic/Components/Tooltip/Primary/Border/Width` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Border/Style` | `Semantic/Components/Tooltip/Primary/Border/Style` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Container/Radius` | `Semantic/Components/Tooltip/Primary/Container/Radius` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Container/PaddingInline` | `Semantic/Components/Tooltip/Primary/Container/PaddingInline` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Container/PaddingBlock` | `Semantic/Components/Tooltip/Primary/Container/PaddingBlock` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Text/FontSize` | `Semantic/Components/Tooltip/Primary/Text/FontSize` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Text/LineHeight` | `Semantic/Components/Tooltip/Primary/Text/LineHeight` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Tooltip/Text/FontFamily` | `Semantic/Components/Tooltip/Primary/Text/FontFamily` | Variant を Primary として明示（後に Patterns/Tooltip へ移動） |
| `Semantic/Components/Notice/Text/Color` | `Semantic/Components/Notice/Primary/Text/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Notice/Primary/Text/Color/Error` | 部品の再設計 |
| `Semantic/Components/StateView/Text/Color` | `Semantic/Components/StateView/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/StateView/Container/PaddingInline` | `Semantic/Components/StateView/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/StateView/Container/PaddingBlock` | `Semantic/Components/StateView/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/StateView/Container/Gap` | `Semantic/Components/StateView/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/ProgressBar/Track/Color` | `Semantic/Components/ProgressBar/Primary/Track/Color` | Variant を Primary として明示 |
| `Semantic/Components/ProgressBar/Container/Height` | `Semantic/Components/ProgressBar/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/ProgressBar/Fill/Color` | `Semantic/Components/ProgressBar/Primary/Fill/Color` | Variant を Primary として明示 |
| `Semantic/Components/ProgressBar/Value/Color` | `Semantic/Components/ProgressBar/Primary/Value/Color` | Variant を Primary として明示 |
| `Semantic/Components/Stack/Container/Gap` | `Semantic/Components/Stack/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/Card/Border/Color/Default` | `Semantic/Components/Card/Primary/Border/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Card/Border/Color/Hover` | `Semantic/Components/Card/Primary/Border/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Card/Border/Color/Selected` | `Semantic/Components/Card/Primary/Border/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/Card/Container/PaddingInline` | `Semantic/Components/Card/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/Card/Container/PaddingBlock` | `Semantic/Components/Card/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/Card/Plane/Shadow/Default` | `Semantic/Components/Card/Primary/Plane/Shadow/Default` | Variant を Primary として明示 |
| `Semantic/Components/Card/Plane/Shadow/Hover` | `Semantic/Components/Card/Primary/Plane/Shadow/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Card/Background/Color/Default` | `Semantic/Components/Card/Primary/Background/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Card/Background/Color/Hover` | `Semantic/Components/Card/Primary/Background/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Card/Background/Color/Selected` | `Semantic/Components/Card/Primary/Background/Color/Selected` | Variant を Primary として明示 |
| `Semantic/Components/Card/Background/Color/SelectedHover` | `Semantic/Components/Card/Primary/Background/Color/SelectedHover` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Plane/Blur` | `Semantic/Components/Panel/Primary/Plane/Blur` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Plane/Shadow` | `Semantic/Components/Panel/Primary/Plane/Shadow` | Variant を Primary として明示 |
| `Semantic/Components/Panel/BodyBackground/Color` | `Semantic/Components/Panel/Primary/BodyBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Border/Color` | `Semantic/Components/Panel/Primary/Border/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Border/Width` | `Semantic/Components/Panel/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Border/Style` | `Semantic/Components/Panel/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Components/Panel/Container/Radius` | `Semantic/Components/Panel/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/Panel/HeaderBackground/Color` | `Semantic/Components/Panel/Primary/HeaderBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/SelectionCount/Color` | `Semantic/Components/Panel/Primary/SelectionCount/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/SelectionCount/LineHeight` | `Semantic/Components/Panel/Primary/SelectionCount/LineHeight` | Variant を Primary として明示 |
| `Semantic/Components/Panel/HeaderText/Color` | `Semantic/Components/Panel/Primary/HeaderText/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/HeaderDivider/Color` | `Semantic/Components/Panel/Primary/HeaderDivider/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/HeaderDivider/Width` | `Semantic/Components/Panel/Primary/HeaderDivider/Width` | Variant を Primary として明示 |
| `Semantic/Components/Panel/FooterBackground/Color` | `Semantic/Components/Panel/Primary/FooterBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/FooterText/Color` | `Semantic/Components/Panel/Primary/FooterText/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/FooterDivider/Color` | `Semantic/Components/Panel/Primary/FooterDivider/Color` | Variant を Primary として明示 |
| `Semantic/Components/Panel/FooterDivider/Width` | `Semantic/Components/Panel/Primary/FooterDivider/Width` | Variant を Primary として明示 |
| `Semantic/Components/Divider/Background/Color` | `Semantic/Components/Divider/Primary/Background/Color` | Variant を Primary として明示 |
| （新規） | `Semantic/Components/Divider/Vertical/Background/Color` | 部品の再設計 |
| `Semantic/Components/Splitter/Grip/Color/Default` | `Semantic/Components/Splitter/Primary/Grip/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/Splitter/Grip/Color/Hover` | `Semantic/Components/Splitter/Primary/Grip/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/Splitter/Grip/Width` | `Semantic/Components/Splitter/Primary/Grip/Width` | Variant を Primary として明示 |
| `Semantic/Components/Splitter/Grip/Height` | `Semantic/Components/Splitter/Primary/Grip/Height` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/Track/Color` | `Semantic/Components/ScrollArea/Primary/Track/Color` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/Track/Width` | `Semantic/Components/ScrollArea/Primary/Track/Width` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/Track/Height` | `Semantic/Components/ScrollArea/Primary/Track/Height` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/Thumb/Color/Default` | `Semantic/Components/ScrollArea/Primary/Thumb/Color/Default` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/Thumb/Color/Hover` | `Semantic/Components/ScrollArea/Primary/Thumb/Color/Hover` | Variant を Primary として明示 |
| `Semantic/Components/ScrollArea/FocusRing/Color` | `Semantic/Components/ScrollArea/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/Accordion/Text/Color` | `Semantic/Components/Accordion/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/AccordionItem/HeaderBackground/Color` | `Semantic/Components/AccordionItem/Primary/HeaderBackground/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/AccordionItem/Primary/HeaderBackground/Color/Expanded` | 部品の再設計 |
| `Semantic/Components/AccordionItem/HeaderText/Color` | `Semantic/Components/AccordionItem/Primary/HeaderText/Color` | Variant を Primary として明示 |
| `Semantic/Components/AccordionItem/Container/PaddingInline` | `Semantic/Components/AccordionItem/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/AccordionItem/Container/PaddingBlock` | `Semantic/Components/AccordionItem/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Components/TopBar/Plane/Blur` | `Semantic/Components/TopBar/Primary/Plane/Blur` | Variant を Primary として明示 |
| `Semantic/Components/TopBar/TopBarBackground/Color` | `Semantic/Components/TopBar/Primary/TopBarBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/TopBar/TopBarText/Color` | `Semantic/Components/TopBar/Primary/TopBarText/Color` | Variant を Primary として明示 |
| `Semantic/Components/TopBar/TopBarContainer/Height` | `Semantic/Components/TopBar/Primary/TopBarContainer/Height` | Variant を Primary として明示 |
| `Semantic/Components/SideBar/FocusRing/Color` | （廃止） | 部品の再設計 |
| `Semantic/Components/SideBar/Plane/Blur` | `Semantic/Components/SideBar/Primary/Plane/Blur` | Variant を Primary として明示 |
| `Semantic/Components/SideBar/SideBarBackground/Color` | `Semantic/Components/SideBar/Primary/SideBarBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/SideBar/SideBarText/Color` | `Semantic/Components/SideBar/Primary/SideBarText/Color` | Variant を Primary として明示 |
| `Semantic/Components/SideBar/SideBarContainer/Width` | `Semantic/Components/SideBar/Primary/SideBarContainer/Width` | Variant を Primary として明示 |
| `Semantic/Components/PageHeader/Header/MinHeight` | `Semantic/Components/PageHeader/Primary/Header/MinHeight` | Variant を Primary として明示 |
| `Semantic/Components/FilterBar/Count/Color` | `Semantic/Components/FilterBar/Primary/Count/Color` | Variant を Primary として明示 |
| `Semantic/Components/FilterBar/Filter/MarginBlock` | `Semantic/Components/FilterBar/Primary/Filter/MarginBlock` | Variant を Primary として明示 |
| `Semantic/Components/ToolBar/Container/Gap` | `Semantic/Components/ToolBar/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/CodeViewer/Text/FontFamily` | `Semantic/Components/CodeViewer/Primary/Text/FontFamily` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/Increase/Delta/Color` | `Semantic/Components/DiffViewer/Primary/Increase/Color` | Variant にあった増減を部位へ |
| `Semantic/Components/DiffViewer/Decrease/Delta/Color` | `Semantic/Components/DiffViewer/Primary/Decrease/Color` | Variant にあった増減を部位へ |
| `Semantic/Components/DiffViewer/Code/FontFamily` | `Semantic/Components/DiffViewer/Primary/Code/FontFamily` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/Code/FontSize` | `Semantic/Components/DiffViewer/Primary/Code/FontSize` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/Code/LineHeight` | `Semantic/Components/DiffViewer/Primary/Code/LineHeight` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/Code/PaddingInline` | `Semantic/Components/DiffViewer/Primary/Code/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/PlusBackground/Color` | `Semantic/Components/DiffViewer/Primary/PlusBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/MinusBackground/Color` | `Semantic/Components/DiffViewer/Primary/MinusBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/DiffViewer/HunkBackground/Color` | `Semantic/Components/DiffViewer/Primary/HunkBackground/Color` | Variant を Primary として明示 |
| `Semantic/Components/MarkdownViewer/Text/Color` | `Semantic/Components/MarkdownViewer/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Components/ImageViewer/Container/Gap` | `Semantic/Components/ImageViewer/Primary/Container/Gap` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/FocusRing/Color` | `Semantic/Components/ExecutionMonitor/Primary/FocusRing/Color` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Running/Color` | `Semantic/Components/ExecutionMonitor/Primary/Running/Color` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Pending/Color` | `Semantic/Components/ExecutionMonitor/Primary/Pending/Color` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Border/Color` | `Semantic/Components/ExecutionMonitor/Primary/Border/Color` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Container/Radius` | `Semantic/Components/ExecutionMonitor/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Container/Height` | `Semantic/Components/ExecutionMonitor/Primary/Container/Height` | Variant を Primary として明示 |
| `Semantic/Components/ExecutionMonitor/Text/Color` | `Semantic/Components/ExecutionMonitor/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/AppShell/Seam/Color` | `Semantic/Patterns/AppShell/Primary/Seam/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/AppShell/Main/PaddingBlock` | `Semantic/Patterns/AppShell/Primary/Main/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Patterns/AppShell/Main/PaddingInline` | `Semantic/Patterns/AppShell/Primary/Main/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Patterns/SplitView/Gutter/Gap` | `Semantic/Patterns/SplitView/Primary/Gutter/Gap` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Plane/Blur` | `Semantic/Patterns/Dialog/Primary/Plane/Blur` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Plane/Shadow` | `Semantic/Patterns/Dialog/Primary/Plane/Shadow` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Background/Color` | `Semantic/Patterns/Dialog/Primary/Background/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Text/Color` | `Semantic/Patterns/Dialog/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Title/LineHeight` | `Semantic/Patterns/Dialog/Primary/Title/LineHeight` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Border/Color` | `Semantic/Patterns/Dialog/Primary/Border/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Border/Width` | `Semantic/Patterns/Dialog/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Border/Style` | `Semantic/Patterns/Dialog/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Container/Radius` | `Semantic/Patterns/Dialog/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Container/PaddingInline` | `Semantic/Patterns/Dialog/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Patterns/Dialog/Container/PaddingBlock` | `Semantic/Patterns/Dialog/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Plane/Blur` | `Semantic/Patterns/Popover/Primary/Plane/Blur` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Plane/Shadow` | `Semantic/Patterns/Popover/Primary/Plane/Shadow` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Background/Color` | `Semantic/Patterns/Popover/Primary/Background/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Text/Color` | `Semantic/Patterns/Popover/Primary/Text/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Border/Color` | `Semantic/Patterns/Popover/Primary/Border/Color` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Border/Width` | `Semantic/Patterns/Popover/Primary/Border/Width` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Border/Style` | `Semantic/Patterns/Popover/Primary/Border/Style` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Container/Radius` | `Semantic/Patterns/Popover/Primary/Container/Radius` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Container/PaddingInline` | `Semantic/Patterns/Popover/Primary/Container/PaddingInline` | Variant を Primary として明示 |
| `Semantic/Patterns/Popover/Container/PaddingBlock` | `Semantic/Patterns/Popover/Primary/Container/PaddingBlock` | Variant を Primary として明示 |
| （新規） | `Semantic/Components/Link/Primary/Text/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Text/Color/Hover` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Text/Color/Pressed` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Text/Color/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Text/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Background/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Background/Color/Hover` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Background/Color/Pressed` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Background/Color/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/FocusRing/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Outlined/Text/LineHeight` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Text/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Background/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Filled/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Text/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Mark/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Dot/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Neutral` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Accent` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Success` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Warning` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Error` | 部品の再設計 |
| （新規） | `Semantic/Components/Badge/Plain/Text/Color/Muted` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/OnBand/BadgeText/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/OnBand/BadgeBorder/Color` | 部品の再設計 |
| `Semantic/Components/Button/Primary/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/Button/Secondary/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/Button/Danger/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/Button/Toggle/Text/FontSize` | （廃止） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Container/Width` | （廃止） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Container/Height` | （廃止） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Background/Color/Default` | `Semantic/Components/IconButton/Primary/Background/Color/Default` | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Background/Color/Hover` | `Semantic/Components/IconButton/Primary/Background/Color/Hover` | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Background/Color/Pressed` | `Semantic/Components/IconButton/Primary/Background/Color/Pressed` | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Background/Color/Disabled` | `Semantic/Components/IconButton/Primary/Background/Color/Disabled` | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Text/Color` | `Semantic/Components/IconButton/Primary/Icon/Color`（Toggle にも同じ値） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/FocusRing/Color` | `Semantic/Components/IconButton/Primary/FocusRing/Color` | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/FocusRing/Width` | `Semantic/Components/IconButton/Primary/FocusRing/Width`（Toggle にも同じ値） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Container/Opacity/Default` | `Semantic/Components/IconButton/Primary/Container/Opacity/Default`（Toggle にも同じ値） | 部品の再設計 |
| `Semantic/Components/IconButton/Toolbar/Container/Opacity/Disabled` | `Semantic/Components/IconButton/Primary/Container/Opacity/Disabled`（Toggle にも同じ値） | 部品の再設計 |
| （新規） | `Semantic/Components/IconButton/Primary/Container/PaddingInline`（Toggle にも同じ値） | 部品の再設計 |
| （新規） | `Semantic/Components/IconButton/Primary/Container/PaddingBlock`（Toggle にも同じ値） | 部品の再設計 |
| （新規） | `Semantic/Components/IconButton/Primary/Container/Radius`（Toggle にも同じ値） | 部品の再設計 |
| （新規） | `Semantic/Components/SideBar/Primary/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Checkbox/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/Checkbox/Primary/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Border/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Border/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Count/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/CheckboxGroup/Primary/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Border/Color/ReadOnly` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Border/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Border/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Border/Color/ReadOnly` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/FocusRing/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/Date/Region/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/DateField/DateTime/Region/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormField/Primary/Description/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormField/Primary/Label/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormField/Primary/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Description/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Vertical/Items/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Description/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/FormGroup/Horizontal/Items/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/Link/Primary/Reason/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioButton/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioButton/Primary/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioButton/Primary/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Border/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Border/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Description/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioGroup/Primary/Message/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/Hover` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/Pressed` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/Selected` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/SelectedDisabled` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/SelectedHover` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Background/Color/SelectedPressed` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Border/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/FocusRing/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Option/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Option/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Option/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Option/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Text/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Text/Color/Selected` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Compact/Track/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Primary/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Primary/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Primary/Option/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/SegmentedControl/Primary/Track/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Background/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Background/Color/Hover` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Border/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Border/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Compact/FocusRing/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/OnBand/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/OnBand/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Inline/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Inline/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Primary/Background/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Primary/Background/Color/Hover` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Primary/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/Select/Primary/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/TextArea/Primary/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/TextArea/Primary/Border/Color/ReadOnly` | 部品の再設計 |
| （新規） | `Semantic/Components/TextArea/Primary/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/TextArea/Primary/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/TextArea/Primary/Container/PaddingBlock` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Primary/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Primary/Border/Color/ReadOnly` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Primary/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Primary/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Primary/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Background/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Border/Color/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Border/Color/Invalid` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Border/Color/ReadOnly` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Border/Style` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Border/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/Gap` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/Height` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/Opacity/Default` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/Opacity/Disabled` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/PaddingInline` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/Container/Radius` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/FocusRing/Color` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/FocusRing/Width` | 部品の再設計 |
| （新規） | `Semantic/Components/TextField/Search/SearchIcon/Color` | 部品の再設計 |
| `Semantic/Components/Select/Ghost/Background/Color/Default` | `Semantic/Components/Select/OnBand/Background/Color/Default` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Background/Color/Hover` | `Semantic/Components/Select/OnBand/Background/Color/Hover` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Border/Color` | `Semantic/Components/Select/OnBand/Border/Color` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Border/Style` | `Semantic/Components/Select/OnBand/Border/Style` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Border/Width` | `Semantic/Components/Select/OnBand/Border/Width` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Container/PaddingBlock` | `Semantic/Components/Select/OnBand/Container/PaddingBlock` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Container/PaddingInline` | `Semantic/Components/Select/OnBand/Container/PaddingInline` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Container/Radius` | `Semantic/Components/Select/OnBand/Container/Radius` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/FocusRing/Color` | `Semantic/Components/Select/OnBand/FocusRing/Color` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/FocusRing/Width` | `Semantic/Components/Select/OnBand/FocusRing/Width` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Label/Color` | `Semantic/Components/Select/OnBand/Label/Color` | Select の Ghost を OnBand へ改名 |
| `Semantic/Components/Select/Ghost/Text/Color` | `Semantic/Components/Select/OnBand/Text/Color` | Select の Ghost を OnBand へ改名 |
| （新規） | `Semantic/Components/Checkbox/Primary/Container/MinHeight` | 部品の再設計 |
| （新規） | `Semantic/Components/RadioButton/Primary/Container/MinHeight` | 部品の再設計 |

<a id="structure-d2-d5"></a>
## 共通設計の構造の再編（2026-12-26、D2〜D5）

Patterns を Application と Main Content の二つにし、Overlay を Components へ移した変更の旧新対応。
旧 ID は第3段階の作業時点の生成物（`.crdd-tmp/tmp/audit-gap/ui/Design_System/Generated/semantic.tokens.json`、Git に記録していない）、新 ID は作業ツリーの生成物から作った。
値は変えていない。
Dialog・Popover・Tooltip は部位・属性を変えず、種類の段だけを Patterns から Components へ移した（旧 CMP-000020・030・033 の ID の復活ではなく、新しい CMP-000088〜090 で定義する）。
App Shell の `Seam/Color` は、この再編より前に Title Bar・Function Bar の境界（Border）へ移しており、この表には載せない。
第4段階で Main Content に置いた中間の名前は、記録した生成物がないため旧 ID を示せない。
次の Main Content の行は、この表では新規として扱う：`Base/Filter/Gap`、`Base/Switch/Gap`、`SinglePane/Filter/Gap`、`SplitPane/Boundary/Gap`、`SplitPane/Filter/Gap`、`SplitPane/Switch/Gap`、`ThreePane/Boundary/Gap`、`ThreePane/Filter/Gap`、`ThreePane/Switch/Gap`。

| 旧 ID | 新 ID | 理由 |
|---|---|---|
| `Semantic/Patterns/Dialog/Primary/Background/Color` | `Semantic/Components/Dialog/Primary/Background/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Border/Color` | `Semantic/Components/Dialog/Primary/Border/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Border/Style` | `Semantic/Components/Dialog/Primary/Border/Style` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Border/Width` | `Semantic/Components/Dialog/Primary/Border/Width` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Container/PaddingBlock` | `Semantic/Components/Dialog/Primary/Container/PaddingBlock` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Container/PaddingInline` | `Semantic/Components/Dialog/Primary/Container/PaddingInline` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Container/Radius` | `Semantic/Components/Dialog/Primary/Container/Radius` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Plane/Blur` | `Semantic/Components/Dialog/Primary/Plane/Blur` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Plane/Shadow` | `Semantic/Components/Dialog/Primary/Plane/Shadow` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Text/Color` | `Semantic/Components/Dialog/Primary/Text/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Dialog/Primary/Title/LineHeight` | `Semantic/Components/Dialog/Primary/Title/LineHeight` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Background/Color` | `Semantic/Components/Popover/Primary/Background/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Border/Color` | `Semantic/Components/Popover/Primary/Border/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Border/Style` | `Semantic/Components/Popover/Primary/Border/Style` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Border/Width` | `Semantic/Components/Popover/Primary/Border/Width` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Container/PaddingBlock` | `Semantic/Components/Popover/Primary/Container/PaddingBlock` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Container/PaddingInline` | `Semantic/Components/Popover/Primary/Container/PaddingInline` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Container/Radius` | `Semantic/Components/Popover/Primary/Container/Radius` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Plane/Blur` | `Semantic/Components/Popover/Primary/Plane/Blur` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Plane/Shadow` | `Semantic/Components/Popover/Primary/Plane/Shadow` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Popover/Primary/Text/Color` | `Semantic/Components/Popover/Primary/Text/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Background/Color` | `Semantic/Components/Tooltip/Primary/Background/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Border/Color` | `Semantic/Components/Tooltip/Primary/Border/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Border/Style` | `Semantic/Components/Tooltip/Primary/Border/Style` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Border/Width` | `Semantic/Components/Tooltip/Primary/Border/Width` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Container/PaddingBlock` | `Semantic/Components/Tooltip/Primary/Container/PaddingBlock` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Container/PaddingInline` | `Semantic/Components/Tooltip/Primary/Container/PaddingInline` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Container/Radius` | `Semantic/Components/Tooltip/Primary/Container/Radius` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Text/Color` | `Semantic/Components/Tooltip/Primary/Text/Color` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Text/FontFamily` | `Semantic/Components/Tooltip/Primary/Text/FontFamily` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Text/FontSize` | `Semantic/Components/Tooltip/Primary/Text/FontSize` | Overlay を Components へ（D4） |
| `Semantic/Patterns/Tooltip/Primary/Text/LineHeight` | `Semantic/Components/Tooltip/Primary/Text/LineHeight` | Overlay を Components へ（D4） |
| `Semantic/Patterns/AppShell/Primary/Main/PaddingBlock` | `Semantic/Patterns/Application/Base/Main/PaddingBlock`（Workbench は `Semantic/Patterns/Application/Workbench/Main/PaddingBlock`） | App Shell を Application へ改名し Variant を分ける（D2） |
| `Semantic/Patterns/AppShell/Primary/Main/PaddingInline` | `Semantic/Patterns/Application/Base/Main/PaddingInline`（Workbench は `Semantic/Patterns/Application/Workbench/Main/PaddingInline`） | App Shell を Application へ改名し Variant を分ける（D2） |
| `Semantic/Patterns/SplitView/Primary/Gutter/Gap` | `Semantic/Patterns/MainContent/SplitPane/Gutter/Gap`（Base・ThreePane にもあり） | Split View を Main Content の Variant へ統合（D3） |
