# CMP-000091 Frame

成果物種別: 部品定義

- CMP ID: `CMP-000091`
- 定義版: 1
- 状態: 発行済み・内容未承認
- 所属: [UI-000024](../UI-000024/ui_definition.md)
- 技術キー: `Components/Frame`
- 対象資産版: `ds.6`
- 操作見本: [Frame](../../Design_System/Products/Standard/Components/Frame/frame.html)

## 概要と責務

要素を横並び・縦積みに配置し、寸法・余白・面を一つの枠で決めます。

ほかの部品は、枠に共通の属性をここから受け継ぐ。

<a id="k001"></a>
### K001 使い方と使い分け

| 使うもの | 場面 |
|---|---|
| Primary（標準） | 横並び・縦積み・余白・スクロール・外観が要る枠。指定を省くとこれになる |
| Base | 大きさ・位置・変形・不透明度・動きだけを決めたい場所。並びは子自身が決める |
| Container | 見出し・本文・下部の領域が要るとき |
| Tool Bar | 同じ対象への操作のまとまり |

見本の「軽い枠との比較」と「置き方の比較」で違いを見比べる。

```
<Frame variant="Base" appearance={{Container:{WidthMode:'Fixed',Width:{value:160,unit:'px'}},Plane:{Opacity:.6}}}>
```

## 設計根拠

- 透明・装飾なし・余白なしの縦積みを標準にし、置いただけで見た目が変わらないようにする。
- 部品の枠に共通の属性は Base だけが持つ。部品は自身の `definition.ts` に継承元を書いて受け継ぎ、書かない部品へ自動では入らない。
- Base に属性を足すと、全体を受け継いだ部品へ届く。範囲を絞った部品は、その範囲の理由を見直して決める。

```
Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[…]}
// 一部だけを受け継ぐときは、範囲と理由を書く
Primary:{extends:{from:'Frame.Base',parts:['Container.Width','Plane.Opacity'],reason:'長さは分ける領域に従う…'},tokens:[…]}
```

## 適用条件・保証

### 寸法・余白・スクロール

- 寸法の方式は、Auto（置き場所の通常の動き）・Hug（中身）・Fill（並びの残り。並びと交わる向きは枠いっぱい）・Fixed（指定した寸法）の4つ。
- 寸法（Width・Height）は Fixed のときだけ効き、上限と下限（Min・Max）はどの方式とも組み合わせられる。
- 並びの向きが Fill の枠どうしは、残りを比（WidthWeight・HeightWeight。標準は1）で分け合う。広い画面では 2:1、狭い画面では 1:1 のように、利用側が切り替えて渡す。比の 0 は残りを受け取らない指定で、隠す指定ではない。
- 余白は四辺を別々に指定できる。軸（PaddingInline・PaddingBlock）の指定は、辺を指定していない側だけに効く。行と列の間隔（RowGap・ColumnGap）と Gap も同じ関係を持つ。
- スクロールする枠は Tab で入れる領域になり、読み上げ名（label）を付ける。
- keepClear を渡した枠は、画面に重ねる共通の表示（通知など）に覆わせない。画面の下に固定した操作の行に使う。
- スクロールバーの色と太さは Scroll Bar が持つ。Scroll Bar も Frame の寸法を受け継ぐため、Frame からは使わず、Container の本文が渡す。
- 指定のない Base は要素と子だけになり、大きさや変形の指定を出力しない。

### 見せ方

| Visibility | 見た目 | 場所 | 操作・読み上げ | 中身の状態 |
|---|---|---|---|---|
| Visible（標準） | 出す | 使う | 届く | 保つ |
| Hidden | 出さない | 残す | 届かない | 保つ |
| Collapsed | 出さない | 空ける | 届かない | 保つ |

隠した枠の中に焦点があるときの行き先は、枠ではなく利用側（並びを持つ部品や画面）が決める。

### 位置・重なり順・変形・不透明度

使う場所の `appearance` で指定する。

```
<Frame appearance={{Container:{Position:'Absolute',Anchor:'BottomRight',X:{value:16,unit:'px'},Y:{value:16,unit:'px'}}}}>
<Frame appearance={{Container:{Rotate:8,ScaleX:1.1,ScaleY:1.1},Plane:{Opacity:.8}}}>
```

- Position を Absolute にすると並びから外れ、隣は空いた場所を使う。基準は、いちばん近い Frame・Container の枠。
- X・Y は基準点（Anchor）から内側へのずれ。Left・Right・Top・Bottom は辺からの距離で、指定した軸では基準点に優先する。両端を指定すると伸び縮みする。
- 変形は拡縮、回転、移動の順に、部品全体へ一度だけ効く。並びの中で占める場所は変えない。
- ZIndex は同じ枠の中の順だけを決める。Dialog・Popover・Tooltip の上には出せない。
- Plane.Opacity は文字や中の部品も含めた全体に掛かる。面だけを透かすときは塗りの透明度を使う。

### 動き

Motion.Target に挙げた属性だけが動き、標準は何も動かさない。
動かせるのは Opacity・TranslateX・TranslateY・Rotate・ScaleX・ScaleY の6つで、塗りや大きさはその場で切り替わる。

```
// 状態の間
<Button appearance={{Container:{ScaleX:{Hover:1.05,Pressed:.95},ScaleY:{Hover:1.05,Pressed:.95}},Plane:{Opacity:{Pressed:.8}},
 Motion:{Target:['ScaleX','ScaleY','Opacity'],Duration:{value:200,unit:'ms'},Easing:'EaseOut'}}}>
// 表示の出入り。Presence には、表示中の姿との差を書く
<Presence>{open&&<Frame appearance={{Motion:{Target:['Opacity','TranslateY'],Duration:{value:200,unit:'ms'}},
 Presence:{Opacity:{Enter:0},TranslateY:{Enter:{value:16,unit:'px'}}}}}>…</Frame>}</Presence>
```

- Exit を書かなければ Enter の逆向きに消える。消える途中の中身は操作も読み上げも受けず、もう一度開くと今の姿から戻る。
- Duration の標準は0で、0なら Delay も待たずに切り替わる。利用者が動きを減らす設定にしているときも同じ。
- 最初の表示、描き直し、テーマの切替では動かない。
- 構成の定義では、条件（when）を書いた配置に Motion を指定すれば出入りが動く。繰り返し（each）の増減は動かない。見本など、コードで組み立てるときは Presence で囲む。
- 動きを指定した枠と変形した枠は、中の固定配置（position:fixed）の基準になる。

## 検証・未決事項

試行での利用を複数画面への組込実績とは扱わない。
検証の範囲は[Frameの独立・構成部位のToken展開・画面CSSの解消](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#frame-tokens)を参照する。
操作見本は架空データで、実環境・実機・読み上げは未確認。
個別採用と本体移植は未決。

## 履歴

第1版（候補）　[Container](../CMP-000061/component_definition.md) の Primary が持っていた汎用の配置を独立させ、寸法の方式・四辺の余白・行と列の間隔・外観の属性を足した。
置いた側から呼べる処理（公開の Methods）として focus を加え、位置は memoryId（覚える単位の名前）で保つ（旧 scrollRef・memory）。
Variant を Base と Primary に分け、位置・重なり順・変形・動きを足した。
見せ方（Visibility）と、残りを分ける比（WidthWeight・HeightWeight）を足した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/layout-entries.md)）。
重ねる表示に覆わせない指定（keepClear）を足した（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/messages-and-transitions.md#notice-place)）。
