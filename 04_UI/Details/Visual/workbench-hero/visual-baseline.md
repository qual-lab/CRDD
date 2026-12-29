# Workbench Visual Baseline

状態: G5 Revalidation PASS

適用先はこの構成を指定する旧画面・既存の実装設計に限る。[新しい操作環境の候補](../../../Definitions/UI-000021/ui_definition.md)には構成や測定結果を自動適用しない。

G5の判定は当時の試作に対するもので、[現在のWorkbench試行](../../../02_Visual_Design.html)の判定ではない。旧試作を現行画面の契約や認可の根拠にしない。[現行画面設計](../../02_Workbench_Screen_Architecture.md)を参照する。

## 1. 結論

Workbenchは`A — Decision Rail`をVisual Baselineとする。暗色、高密度、判断優先の基調を用い、左Navigation、中央作業面、右Evidence Railで構成する。

Workbench左上のBrand表示は、文字で作った代替Markを用いず、[CRDD公式ブランドアイコン](../../../Definitions/UI-000024/Assets/Logos/crdd.jpg)の原本を縮小表示する。画像byte、色、形状および図柄をWorkbench側で改変しない。

## 2. Typography

| 項目 | Baseline | 例外 |
|---|---|---|
| UI全体 | `Noto Sans CJK JP` | 未導入時は`Noto Sans JP`、`Yu Gothic UI`、`Hiragino Sans`、`system-ui`の順でFallbackする |
| 見出し | UI全体と同じ | N/A: Product内でSerif／明朝を混在させない |
| ID／数値 | UI全体と同じ＋tabular numerals | 固定幅が意味成立に必要なCode EditorだけDetailで再評価する |
| Font synthesis | 無効 | N/A: 存在しないWeightをBrowserへ合成させない |

### Brand Asset

| 項目 | Baseline | 例外／禁止 |
|---|---|---|
| 左上アイコン | `04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg` | 別の文字Mark、CSSによる代替描画、色改変を行わない |
| 表示 | 33×33 CSS px、比率1:1、`object-fit: cover` | 非比例拡大縮小、切抜きの変更を行わない |
| アクセシブル名 | `CRDD` | 装飾画像として無名にしない |

### Type Scale

| Token | 値 | 用途 |
|---|---:|---|
| `--text-xs` | 12px | 補助Label、Metadata、Statusの下限 |
| `--text-sm` | 13px | Navigation、Rail、Panel Header |
| `--text-md` | 14px | 日本語本文、説明、通常の操作文言 |
| `--text-lg` | 16px | Item Title、重要な短文 |
| `--heading-sm` | 18px | Section Title候補 |
| `--heading-md` | 24px | Sub Screen Title候補 |
| `--heading-lg` | 30px | Hero／Screen Title |

8〜11pxで密度を作っていた初期Fixtureは不適合と判定し、12pxを絶対的な表示下限、14pxを常用本文の基準へ改訂した。

## 3. Composition

```text
┌──────────────┬──────────────────────────────┬──────────────────┐
│ Navigation   │ Current Work                 │ Evidence /       │
│ where        │ understand / decide / act    │ Boundary / Next  │
└──────────────┴──────────────────────────────┴──────────────────┘
```

中央Compositionは画面目的に合わせて変える。三列Shellを同じにすることと、すべての画面を同じCard配置にすることを混同しない。

## 4. Visual Hierarchy

- 通常状態より判断待ち、Risk、失敗、欠測を先に識別できる。
- Accent ColorはAttentionまたは主要Actionへ限定する。
- Source、Coverage、Authorityおよび破壊操作境界を右Railで常時確認できる。
- AIへの依頼は補助入口とし、画面の主役または会話履歴の正本にしない。

## 5. PatternとComponentの境界

G5でDecision Rail Shell、Screen Context Header、Attention Treatment、Evidence Rail、Collection Control BarをPattern候補とした。PatternはProduct固有Ruleであり、Reusable Componentではない。CMPはBehavior、State、AccessibilityおよびAuthority Contractが複数画面で同一と確認できた後に発行する。

## 6. Visual Design Principle Evaluation

| 観点 | 判定 | Token／測定値／実表示Evidence | 例外・Gap・再評価条件 |
|---|---|---|---|
| Type Scale | PASS | 12／13／14／16／18／24／30pxへToken化 | Code Editorの固定幅書体は実装時に再評価 |
| 日本語最小文字サイズ | PASS | 補助情報12px、本文14px | N/A: 12px未満を使用しない |
| Line Height／Line Length | PASS | 本文1.5〜1.7、長文は中央Column内に限定 | 実Dataの最長文で再検証する |
| Text／Non-text Contrast | PASS | 通常幅5画面の可視文字351要素で4.5:1未満0件。Focus Outlineは暗色面10.41:1、明色面6.89:1 | Disabled Stateは実装時に再測定する |
| Pointer／Touch Target | PASS | 5画面75操作要素を通常幅・720px幅で測定し、32px未満0件 | Touch中心では44pxを後続Surfaceで要求する |
| Proximity／Grouping／Alignment | PASS | 三列Shell、Panel、Rail、CardのGroup境界 | 狭幅時は一列へ再配置する |
| Spacing Rhythm | PASS | 4／8／12／16／24px Token | 既存Fixtureの個別余白は実装化時にTokenへ完全移行する |
| Color非依存の状態識別 | PASS | Label、Border、位置、説明を色と併用 | Icon System確定時に再確認する |
| 長文／大量情報／Overflow | PASS | Search、Filter、継続読込、Tree遅延展開を画面責務化 | 実Data Stress FixtureはSPEC Detail後に実行する |
| 200%／400%拡大と狭幅 | PASS | localhost Previewと専用Chrome Profileを用い、5画面を100%／200%／400%で実測した。1280px Windowの実効CSS幅が1258／629／314pxへ変化し、全15条件で指定倍率を観測した | 横Overflow、12px未満、32px未満操作対象および正の`tabindex`はいずれも0件。狭幅Sampling 40条件とは別結果として保持する |
| Reading Order／Keyboard Focus | PASS | 5画面で正の`tabindex` 0件。DOM順をNavigation→Current Work→Evidenceへ揃え、`:focus-visible`を2px Outlineで明示 | Dialog等のFocus Returnは該当Interactionの実装時に再評価する |

### 実測サマリー

| 表示条件 | 対象 | 文字サイズ | 文字Contrast | 操作対象 | 横Overflow | Focus順 |
|---|---|---:|---:|---:|---:|---:|
| 通常幅 1280〜1440px | Hero 2案＋Secondary 3画面 | 12px未満 0件 | 4.5:1未満 0件 | 32px未満 0件 | 0件 | 正の`tabindex` 0件 |
| Sampling: 320／360／412／768／1024／1280／1440／1920 CSS px | 同じ5画面 | 12px未満 0件 | 4.5:1未満 0件 | 32px未満 0件 | 0件 | 正の`tabindex` 0件 |
| 実Browser Zoom: 100%／200%／400% | 同じ5画面・15条件 | 12px未満 0件 | N/A: Contrastは同じComputed Colorを維持 | 32px未満 0件 | 0件 | 正の`tabindex` 0件 |

上記は端末Profileではなく、現在のVisual Fixtureに対するSampling Evidenceである。実Browser Zoomとは扱わない。計測はRendered DOMのComputed StyleとBounding Rectangleを対象とし、目視だけでPASSへしなかった。localhost Preview導入後に旧900px境界の横Overflowを検出し、固定最小幅を廃止したうえで新しい1120px境界の前後を再評価した。

### Platform／Adaptive Layout Evaluation

| Profile | 条件 | 技術結果 | 人間判断 | Evidence／Gap／再評価条件 |
|---|---|---|---|---|
| `REFLOW-320` | 320 CSS px幅 | PASS | Accepted | 5画面で横Overflow、12px未満文字、4.5:1未満文字、32px未満操作対象および正の`tabindex`が0件 |
| `ZOOM-200` | 実Browserの200% Zoom | PASS | Accepted | 5画面すべてでDPR 2、実効幅629pxを観測し、横Overflow、12px未満、32px未満操作対象および正の`tabindex`が0件 |
| `ZOOM-400` | 実Browserの400% Zoom | PASS | Accepted | 5画面すべてでDPR 4、実効幅314pxを観測し、横Overflow、12px未満、32px未満操作対象および正の`tabindex`が0件 |
| `RANGE-SAMPLING` | 360／412／768／1024／1280／1440／1920 CSS px | PASS | Accepted | 5画面40条件のComputed Style／Bounding Rectangle計測 |
| `PRODUCT-BASELINE` | 1440 × 960 | PASS | Accepted | Direction比較とSecondary ScreenのRendered View |
| `BREAKPOINT-BOUNDARY` | 899／900／901px、および1119／1120／1121px | PASS | Accepted | localhost Preview上の5画面30条件で横Overflow 0件、12px未満0件。旧900px境界で検出した反例を固定最小幅廃止と1120px付近の一列化へ反映した |

## 7. Evidence

- [旧試作のHTML・画像・共通CSS（削除前の版）](https://github.com/qual-lab/CRDD/tree/2505575ea7706aa98f75638c5fb7b7d4738cc8e8/04_UI/Details/Visual/workbench-hero)。画像は撮影時の表示名を含み、後のHTMLとは異なる。
- [ブラウザ拡大検証記録の指紋と一致するHTML・共通CSS](https://github.com/qual-lab/CRDD/tree/a565fb7f71b7464138a759081c87bdd020cb5470/04_UI/Details/Visual/workbench-hero)
- [Secondary Screen Expansion](../../05_Workbench_Secondary_Expansion.md)
- [実Browser Zoom検証](../../../../99_Roadmap/Changes/CHG-000081/Evidence/260927-1323_visual-browser-zoom.md)

## Checklist

- [x] Human Direction Decisionと一致している
- [x] Typographyを一つのFont Family系統へ統一した
- [x] Workbench左上は代替MarkではなくCRDD公式ロゴ画像の原本を参照した
- [x] Compositionと画面固有Layoutを区別した
- [x] Attention、根拠、不完全性、次行動のVisual順序を定義した
- [x] PatternとCMPを同一視していない
- [x] 3つのSecondary Screenで成立を確認した
- [x] Direction比較後に検出した原則違反をRule、Format、Checkerおよび自己適用へ還元した
- [x] 本文14px、補助情報12pxを原則下限として再描画した
- [x] Type ScaleとSpacingをToken化した
- [x] Contrast、操作対象、状態識別、内容増加および狭幅を評価した
- [x] Pointer／Touch Targetの寸法と間隔を評価した
- [x] 色だけに依存せず状態を識別できるようにした
- [x] 実Browserの200%／400% Zoomを専用Profileで観測し、狭幅Viewportと分離して評価した
- [x] 固定端末一覧ではなくReflow、Layout区間およびProduct Baselineとして記録した
- [x] 実Browser Zoomと狭幅Viewportの結果を同一視していない
- [x] DOM順と視覚順を揃え、Keyboard Focusを色だけに依存しないOutlineで表示した
