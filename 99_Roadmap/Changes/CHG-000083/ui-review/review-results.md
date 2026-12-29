# ①のレビュー資料｜新旧対応と検証

Standard・Workbench の分離と Design System Builder への一本化は、[別の記録](design-system-builder.md)に置く。
以下の各節は、それぞれの確認時点の配置と件数で書いている。

<a id="semantic-color"></a>
## 色の割当の再整理とColor Palette

人の設計判断（2026-12-26）により、色の正本を「どの意味に、どのテーマで、何を割り当てるか」へ改めた。
全テーマ共通の基本色の台帳（142件）と、`color.good` などの中間キー（67件）、混色の台帳をなくした。
作業ツリーの設計候補であり、人の正式承認前である。
契約と、旧→新・追加・統合・維持・廃止の理由は[移行対応表](semantic-color-migration.md)に示す。

| 対象 | 結果 |
|---|---|
| 共通の役割 | 70から78へ。色は27から35。追加は、強調の元色・強調面の文字・パネルの面・控えめな常設面・帯の境界・リンクの文字・追加・削除 |
| テーマ | Semantic の ID へ、色の値・参照・式を直接書く。差を消すと標準の参照へ戻る |
| 部品の定義 | 共通の役割の参照か、それを材料にした式だけを持つ |
| 設計資料 | Primitive のページを、テーマごとの Color Palette（概要・パレット・利用関係・配色の評価）へ替えた。旧い URL は、テーマを保って同じ色の見本へ案内する |
| Figma への変換 | 参照は別名として渡す。式で決まる色は、解決した値と元の式の説明を渡す。基本色のコレクションは作らない |
| 書き方の例 | [Tokens の「色とテーマの変え方」](../../../../04_UI/Design_System/Products/Workbench/Tokens/index.html#edit)に、色の追加・1テーマだけの例外・テーマの追加を載せた。例は試験でそのまま解決している |

### テーマ別の色数

| 項目 | Default | Cosmos | Holographic | Snow White | Clear Sky | Deep Lagoon |
|---|---|---|---|---|---|---|
| 使用色（移行前後とも） | 39 | 45 | 42 | 35 | 35 | 40 |
| 定義：直接の色 | 22 | 26 | 23 | 22 | 22 | 33 |
| 定義：参照 | 575 | 572 | 575 | 576 | 576 | 570 |
| 定義：式 | 35 | 34 | 34 | 34 | 34 | 29 |
| 定義：塗りなし | 27 | 27 | 27 | 27 | 27 | 27 |
| 別に数える影の色 | 1 | 1 | 5 | 0 | 0 | 0 |

使用色は、部品・方式の色の属性1,487か所を標準の幅・標準の入力で解決し、赤・緑・青・不透明度が同じものを1色とした数である。
塗りなしは全体で1色に数える。
影・画像・図柄・背景の飾りのグラデーション・画面側で計算する系列色と構文の色・画面が渡す指定は含めない。

### 表示の差

| 確認 | 結果 |
|---|---|
| 部品・方式の値 | 6テーマ×4つの表示条件の224,664値が、移行前とすべて一致。なくなった属性は0件 |
| 見本と代表画面 | 560見本で、計算後の色の差は0件。画像は、撮るたびに1〜2枚で最大49画素の差が出る。大きさは256段階の2以下 |
| 意図して変えた表示 | Primitive のページ（Color Palette へ再編）、色の経路と「標準の指定」の表示、構造・Tokens などの説明 |

<a id="semantic-color-coupling"></a>
### 一緒に変わる範囲の変更

今の表示は同じだが、次に色を変えたときに届く範囲が変わったものを示す。
テーマが自身の値・参照を書いている場所は、そのテーマだけ表の連動に従わない。
差の多いのは Cosmos と Deep Lagoon で、ナビゲーション・主操作・実行モニターなどに自身の値を持つ。
テーマごとの例外は、Color Palette の「テーマ間の整合」で確認できる。

| 対象 | 変更後 |
|---|---|
| 差分の行・記号・増減の文字、変更ファイルの追加・削除の記号と増減 | 正常・異常から離し、追加・削除に従う |
| 正常・異常の Badge | 文字と淡い面が、同じ正常・異常に従う |
| 常設の控えめな面 | 項目ホバーから離した |
| 強調面の上の文字 | 画面下地から離した |
| 主操作のボタン | 面は強調、文字は強調面の文字に従う。ホバー・押下は、6テーマとも自身の値を持ち、強調文字に従わない |
| ナビゲーションのホバー・選択、レールの図柄 | 専用の色をやめ、項目ホバー・選択面・補足文字・選択文字に従う |
| 実行モニターの枠・正常・注意、つまみ、カードの枠と面、進捗の溝 | 専用の色をやめ、操作枠・正常・注意・区切り線・面の役割に従う |
| 破壊操作のホバー | 破壊操作の色に従う |
| リンクとパンくず | リンクの文字に従う |
| 強調文字を変えたとき | 文字色として直接参照する場所だけが変わる。ほかの役割・記号・面へは届かない（[追加の是正](#semantic-color-strong)） |
| 強調の元色を変えたとき | 暗い3テーマでは、強調と、それに従う焦点・選択・リンクも変わる |
| 同じ具体名で不透明度だけが違った基本色 | 共有をやめ、使う場所ごとの値にした。一方を変えても他方は変わらない |

強調の元色と強調の関係は、同じ意味の派生なので残した。
変更ファイルの記号は、表す意味の色（追加・注意・削除・補足・通常の文字）に従い、改名だけが専用の色を持つ。

<a id="semantic-color-strong"></a>
### 強調文字との連動の是正（2026-12-27）

人の判断により、濃さや明るさを変える材料としてだけ使っていた強調文字への参照を、同じ値の具体的な色へ替えた。
表示の色は変えていない。

| 対象 | 是正前 | 是正後 |
|---|---|---|
| 正常・注意・異常・追加・削除、暗い3テーマの強調 | テーマの式の材料が強調文字への参照 | 材料を、そのテーマの式の中の色の値にした |
| 浮く面 | 標準が、画面下地と強調文字の混色 | 標準は画面下地への参照。暗い3テーマだけが、画面下地と色の値の混色を持つ |
| 変更ファイルの8つの記号、一覧の補足文字 | 部品の標準が、意味の色と強調文字の混色 | 標準は意味の色への参照。混色は各テーマが持つ |

次の関係は、意味として一緒に変わるので残した。

- 正常・注意・異常などの色と、その淡い面
- 強調と、焦点・選択の印・選択の文字・リンク・主系列
- 強調の元色と、強調・Avatar・カードのホバーの枠・つまみのホバー
- 追加・削除と、差分の行・記号・件数

6テーマで、強調文字を材料に持つ式は0件、強調文字から届く共通の役割も0件である。
試験「強調文字を変えても、文字色として参照する場所のほかは変わらない」で固定した。

<a id="selected-hover-contrast"></a>
### 選択中のホバーと押下の読みやすさ（別の変更、2026-12-27）

人の判断により、色の割当の再整理とは別の変更として、[コントラストの候補](#semantic-color-contrast)の未達を直した。
変えたのは、明るい3テーマの「選択中のホバー」の面（押下も同じ面）だけである。
暗い3テーマと、共通の標準（強調15%と選択の面85%）は変えていない。

| テーマ | 強調の混色率 | 文字の最小の比 | 選択中との差 | 選択していないホバーとの差 |
|---|---|---|---|---|
| Snow White | 15% → 8% | 4.15 → 4.61 | 0.073 → 0.039 | 0.061 → 0.027 |
| Clear Sky | 15% → 5% | 3.97 → 4.59 | 0.070 → 0.023 | 0.087 → 0.043 |
| Deep Lagoon | 15% → 5% | 3.92 → 4.53 | 0.071 → 0.024 | 0.074 → 0.029 |

差は OKLab の距離で、6テーマの「選択中」と「選択していないホバー」の差（0.015〜0.032）を目安にした。
Snow White を5%にすると、選択していないホバーとの差が0.014へ縮むため、8%にした。
選択中かどうかは、行の左端の印でも示している。
ホバーと押下は、以前から同じ面であり、今回は分けていない。

前景の色を濃くする案は採らなかった。
面を15%のままで4.5へ届かせるには、次の役割そのものを変える必要があり、選択していない場所の文字まで変わる。

| テーマ | 濃くする役割 | 強調文字の方へ寄せる量 |
|---|---|---|
| Snow White | 補足文字 | 9% |
| Clear Sky | 補足文字、強調 | 15%、3% |
| Deep Lagoon | 正常・追加、注意 | 16%、9% |

確認は、ソース管理の画面で、選択・ホバー・通常・選択中ホバー・選択中押下の行を並べ、3テーマの実表示を見比べた。
部品と方式の224,664値のうち、変わったのは3テーマの選択中ホバーと押下の456値だけである。
6テーマとも、評価できる組で基準に届かない文字は0件になった。

### 検証

| 確認 | 結果 |
|---|---|
| 型検査・ビルド | エラー0 |
| Design System の試験 | 139件すべて合格。旧い基本色を前提にした試験は、新しい契約へ書き直した |
| 伝播 | 6テーマで、正常と追加、異常と削除、項目ホバーと常設面、画面下地と強調面の文字が、互いに影響しない |
| 差と解除 | 値・参照・式のテーマ差、ブランドとテーマの優先、解除後の復帰、入れ子の部品、他テーマへの非伝播 |
| 製品固有の部品 | テーマに差を持たない今の製品固有の部品5件が、本番の解決だけで6テーマの色を得る。新しく足す場合は、試験用の部品で定義の組み立てと式の計算までを確かめた。画面への接続は確かめていない |
| 画面の CSS | Default と試験用のテーマの2つで、式・透過・小数の成分を含む色を CSS の計算どおりに求め、定義の値と一致 |
| 誤り | 循環・自己参照・参照切れ・型の不一致・禁止した向き・範囲外の色・不正な式・必須の色の欠落・重複を、ID と理由を示して拒む |
| クリーン生成 | 生成物のない複製で生成し、11ファイルが現行とバイト単位で一致 |
| Color Palette | 6テーマの色数が移行前の独立集計と一致。検索、詳細の中の移動と戻り、焦点の戻り、URL から詳細を開く操作。全見本の詳細の件数、テーマ切替、旧い URL 5通り、キーボード、1440・390・320px、320px・390px の横あふれとタッチ相当の操作 |
| Definitions・Viewer 契約・実ブラウザー | 6件・合格・56件 |
| Checker | 1,365件で、作業前と同じ |

### 独立レビュー

作成と別の担当が、編集せずに実装・Color Palette・文書を確認した。

| 対象 | 指摘（必須・重要・軽微） | 主な是正 |
|---|---|---|
| 実装 | 0・6・6 | 識別色への参照、構成部位の数え方、片方だけにある状態のコントラスト、部品の面の外に出る文字、式の色を Figma から戻すときの理由、試験の追加 |
| Color Palette | 2・6・7 | 同じ色の関係の説明、検索、届く場所の内訳、未評価の理由、詳細の中の移動と焦点の戻り |
| 文書 | 1・6・8 | テーマを足すときの必須項目、一緒に変わる範囲、旧い用語、移行対応表 |

是正後の版を、別の担当がもう一度確認した。
結果は必須0件・重要2件・軽微6件だった。
重要の2件は、カードや行に載る文字と、種別だけで色が決まる文字の組が、コントラストの評価から漏れていたものである。
8件とも是正し、試験を4件足した。
この是正は、作成側が試験・実ブラウザー・同じ計算で確かめた。
独立の担当による3回目の確認は行っていない。

<a id="semantic-color-contrast"></a>
### コントラストの候補（是正前）

部品の中で下地が決まる組を、状態ごとに計算した。
基準4.5に届かなかったのは次の組で、どれも移行前から同じ色だった。
この表は是正前の記録で、今は[別の変更](#selected-hover-contrast)で0件になっている。

| テーマ | 場所（選択中の行・カード・ボタンの、ホバーと押下） | 比 |
|---|---|---|
| Clear Sky | 切替ボタンの文字 | 4.43 |
| Clear Sky | 補足文字の色を使う小さな文字：詳細な一覧の上の文字、作業カードの補足とID、要対応の項目の期限（後日）と参照、実行モニターの行のID | 3.97 |
| Snow White | 同じ補足文字の6か所 | 4.15 |
| Deep Lagoon | 変更ファイルの追加行数、実行モニターの行の実行中 | 3.92 |
| Deep Lagoon | 実行モニターの行の待機中、要対応の項目の期限（今日）、作業カードの注意 | 4.14 |

### 未確認・残る範囲

- Figma の実ファイルでの再現と往復は確かめていない。
- 実機のタッチと読み上げ、Safari・Firefox、強制配色は確かめていない。
- コントラストは、面が透ける・塗りなし・部品の外に出るなど、部品だけでは下地が決まらない組を未評価とし、理由ごとの件数を画面に示した。
- 評価の候補（類似色・状態の差・補助系列の未参照）は設計の見直しの材料で、今回は統合も削除もしていない。

<a id="design-web-split"></a>
## デザイン定義とWeb描画の分離

基準：[Frameの独立](#frame-tokens)までを終えた作業ツリー（`4d1621a25` に未コミットの変更を足した状態）。
状態：作業ツリーの設計候補。
人の正式承認前。
比較には、未追跡の新しいソースを含む変更前の写しを使い、その生成物は比較中に作り直していない。
作業の一時記録は `.crdd-tmp/tmp/split/`、比較に使ったスクリプトは `.crdd-tmp/tests/split/`（どちらも追跡しない）。

部品の構造・公開属性・参照・値を、画面の実装を読まずに取り出せるようになった。
Web の描画、Figma への変換、閲覧画面は、同じ共通の定義を使う。
画面の見た目と操作は変えていない。

### 依存の向き

以下のパスは `04_UI/Design_System` からの相対。

| 対象 | 変更前 | 変更後 |
|---|---|---|
| 部品の定義（`*.definition.ts`） | 値と一緒に、選択子・CSS の性質・CSS の変数・data 属性を書く | 部位・属性・値・状態・継承・利用・領域の並びだけを書く |
| 描き方 | 定義と `Contracts/attributes.ts` | 各部品の隣の `*.web.ts`（76件）と `Web/`。部位の ID で定義に結び付け、値と継承は書かない |
| 値の解決 | `Tokens/compiler.ts`。CSS の生成と一体 | `Tokens/resolve.ts`。CSS を知らない |
| 公開入力の検証・優先順の計算 | `Contracts/appearance.ts`。React と CSS の適用と一体 | `Contracts/evaluate.ts`。ブランドとテーマを引数で受ける。画面への適用は `Web/appearance.ts` |
| ブランド・テーマの受け渡し | `Tokens/brand.tsx` | 型は `Contracts/environment.ts`、React の実装は `Web/brand.tsx`・`Web/environment.ts` |
| Figma への変換 | 対象の層を CSS の変数名などから決める | 属性の用途（`role`）と辺（`side`）から決める。`Tokens/figma.ts` は共通の結果だけを受ける |
| 描画の対応表 | `Generated/appearance.ts` の公開契約に混在 | `Generated/web.ts` に分離 |

共通の入口は `Contracts/design.ts` である。
ここから、型の参照を含めて、`Web/`・`*.tsx`・CSS・`Generated/`・外部の部品へはたどれない。
`Tokens/compiler.ts`・`Tokens/input.ts` は撤去し、CSS まで作る入口を `Web/compiler.ts`・`Web/input.ts` に置いた。

### 定義に足した情報

| 情報 | 内容 |
|---|---|
| 用途（`role`） | 文字、面、線、外側に重ねる輪郭、大きさ、部品固有の描画。部位と属性の名前から決まるものは書かず、異なるときだけ書く |
| 辺（`side`） | 一辺だけの線と余白が、どの辺を指すか |
| 領域の並び（`layout`） | 並び順、省略できる領域、一緒に現れる境界、現れる条件。Container・List Item・Accordion Item・Main Content・Application の5件に書いた |

### フロントAIが Container / Panel を読む手順

現在の読み方は[作業手順](../../../../19_Workflows/05_Design_System_Builder.md)の`describe`を使う。
以下は当時の手順である。

画面の実装は読まなくてよい。
`04_UI/Design_System` で次を実行する（Node.js 24.12 以上。追加の導入は要らない）。

1. 部品・テーマの一覧と、値の読み方を得る。

   ```powershell
   node Contracts/design.ts
   ```

2. Panel の構造・公開属性・参照・値を、テーマを指定して得る。

   ```powershell
   node Contracts/design.ts Container.Panel crdd/cosmos
   ```

3. 狭い幅・粗い入力での値を得る。

   ```powershell
   node Contracts/design.ts Container.Panel crdd/default narrow coarse
   ```

| 結果の項目 | 読み方 |
|---|---|
| `layout` | 領域の並び。`optional` は中身を渡したときだけ、`with` は指す領域が現れるときだけ現れる。`when` は、開いている間（`Expanded`）、狭い幅でないとき（`Wide`）、狭い幅のとき（`Narrow`）だけ現れる。`at` は、領域と属性を持つ部位の名前が違うときの部位の名前 |
| `uses` | 部位ごとの利用先。例：`Header` は `Frame.Base` |
| `attributes[].path` | 部位と属性。例：`Header.Background.Color` |
| `attributes[].route` | 直接の参照を順にたどった経路。例：Panel の見出し → Base の見出し → Frame |
| `attributes[].value` | 指定したテーマ・条件での値 |
| `attributes[].changed` | テーマのファイルが、その ID に直接差を書いているもの。今の6テーマには1件もない |
| `attributes[].state`・`origin` | 状態。値の由来（`own` 自身、`variant` 派生元の Variant、`inherit` 継承、`use` 利用する部品） |
| `attributes[].given` | 使う場所の指定で決まったもの |
| `inherits`・`own` | 継承元と、部品自身が持つ部位 |
| `attributes[].role`・`side`・`choices` | 用途、辺、選べる値 |

テーマの差は、二つのテーマの結果で同じ `id` の `value` を比べて得る。
参照先の値が違うだけのものは `changed` に出ない。

`04_UI/Design_System` に置いたスクリプトからは、同じファイルの `describe`・`valueOf`・`routeOf`・`resolve`・`logical` を使う。
使う場所の指定を加えた値は、`describe` の最後の引数に `appearance` と同じ形で渡すと得られる。

```js
import {describe,resolve} from './Contracts/design.ts'
const panel=describe(resolve(),'Container','Panel',{brand:'crdd',theme:'cosmos'},{narrow:true},{Header:{Container:{Gap:'L2'}}})
console.log(panel.attributes.filter(a=>a.given))
```

部品の意図は、同じ結果の `contract` と、`Components/Container/container.definition.ts` のコメントにある。

### 件数

件数だけでなく、ID の集合と、ID ごとの直接の参照・由来・状態・値を照合した。

| 項目 | 前回の記録 | 今回の実測 | ID ごとの差 |
|---|---|---|---|
| 所有者／Variant | 76／140 | 76／140 | 0 |
| 公開属性 | 8,618 | 8,618 | 0 |
| 論理 Token（状態別） | 9,361 | 9,361 | 0 |
| 物理出力 | 1,664 | 1,664 | 0（順も同じ） |
| CSS（`system.css`・`themes.css`） | — | 変更前と完全に同じ | 0 |
| Figma（直接・解決した値・近い表現など） | 1,430・169・65 | 1,430・169・65 | 下の表 |

### Figma の記録の差

| 差 | 件数 | 理由 |
|---|---|---|
| 変数の適用範囲が面の塗りから線の色へ変わった | 5 | Line Chart の補助線・軸・実測の線と、Dependency の線（2状態）。線として描くため、線の色が正しい |
| 変数の適用範囲が面の塗りから文字の色へ変わった | 6 | Line Chart の目盛りと値の文字、Legend Item の値（4 Variant）。文字として描くため、文字の色が正しい |
| Tree Item（Timeline）の名前の列の境界を、面と幅から、右の辺の線の色と太さへ変えた | 2（色1・太さ1） | 右の辺の線として描くため |
| FunctionBar の境界の太さを、全周でなく右の辺だけに渡す | 1 | 実際に描くのは右の辺だけ |
| Diff Viewer の増減の印の余白を、左だけに渡す | 2 | 実際に効くのは左だけ |
| 補足の文 | 122 | CSS の変数名を使った説明を、描き方の確認を求める文に変えるか、不要なものを外した |

値・別名・到達度（直接・解決した値・近い表現）は、6テーマとも変わらない。

### 公開契約の変更

| 対象 | 変更 |
|---|---|
| 部品の Props・`appearance` の型 | 変更なし |
| 定義を書く関数 | `bind`・`mark`・`size` を `attr` へ統一した。描き方は `*.web.ts` の `web` に書く |
| 定義の `variants` | 選択子の対応表から、名前の一覧へ変えた |
| `Generated/appearance.ts` | 描画の対応（局所変数・data 属性・寸法・全体の値）を外した |

旧名の別名は置いていない。

### 確認

| 確認 | 前回の記録 | 今回 |
|---|---|---|
| 型検査・ビルド（共通設計・定義） | 成功 | 成功。共通だけの型検査（`tsconfig.common.json`。ブラウザーと React の型なし）を加えた |
| 共通設計の試験 | 93件成功 | 110件成功（追加17件） |
| 定義の試験 | 6件成功 | 6件成功 |
| 公開入力・部品の実描画 | 56・20件成功 | 56・20件成功 |
| 計算値の比較 | 77ページ × 幅1440・390 × 6テーマと、Default の320px | 同じ範囲で差0（延べ242,697要素） |
| 5画面の操作 | 幅1440・390、390のタッチ | 同じ範囲で、変更前と同じ結果。5画面は SCR-000021 の `tree`・`review`・`log`・`subs`・`ignore` の状態 |
| 幅の境界・上下の分割・差分の位置 | 変更前と同じ | 変更前と同じ。881・880・601・600・521・520px の5画面は計算値も差0 |
| 試験用のテーマ | 部位ごとに届く範囲を実測 | Panel の見出しの差は Panel の見出しと、それを使う部位だけに届く |
| 閲覧画面の契約試験 | 成功 | 成功。領域の並びの照合48通りを加えた |
| Checker | 1,365件 | 1,365件。内容も一致 |

加えた検査は次のとおり。

- 共通の独立（`common.test.mjs`）：共通のファイルだけを別の場所へ写して動かし、構造・値・公開契約・Figma の記録が元と一致することを確かめる。読込み先と、選択子などの混入も調べる。
- Web の変更の隔離（`web.test.mjs`）：Button のクラス名と描く性質を変え、変わるのが Button の CSS だけで、値・公開契約・Figma の記録が変わらないことを確かめる。
- 描画漏れの検出（同）：接続を一つ外すと、部品・Variant・部位・属性・状態を示して止まる。未知の部位・属性・Variant、型の違い、二重の適用、根や状態の欠落も拒む。
- 値の一致（同）：値・参照・途中の部位に差を書いた試験用のテーマで、4つの表示条件の値を、画面の CSS を解いた結果と照合する。表示条件よりテーマの差が優先することも確かめる。影と、式のまま渡す派生色は比べない。
- 変数の渡し漏れ（同）：部品の CSS・TSX が読む独自の変数に、接続か宣言が値を渡すことを確かめる。変数へ渡す接続105件を一つずつ外し、92件で分かる。残る13件は同じ名前の変数をほかでも宣言するため分からず、一覧を試験に書いた。変数でなく標準の性質を上書きする接続は、外しても描く性質が標準へ戻るだけなので対象に含めない。
- 領域の並び（閲覧画面の契約試験）：定義の `layout` と、実ブラウザーで描かれた順・省略を照合する。

既存の試験は、確かめる内容を残して読込み先と試験用の定義の書き方を変えた。
描画の指定を確かめていた箇所は、公開契約ではなく `Generated/web.ts` と接続を見る。

### 別の環境で再現するときに不足する情報

- 領域の並びを持つのは5部品だけである。構成部位を持つほかの部品（Dialog・Timeline・Diff Viewer など）の並びと省略は、契約の文か実装を読む必要がある。
- `layout` は順と有無だけを表す。帯が左端の全高を占めるなどの面の割付けは、契約の文にある。選べる Card が本文だけを持つことも、`layout` では区別しない。
- 用途が「部品固有の描画」の属性は20部品の67件ある（Variant を分けた宣言は72件）。グラフの線、依存の線、カードの枠の重ね方などは、値と名前だけでは描き方が決まらない。
- 計算で描くもの（Timeline の日付から位置への換算、Dependency の線の経路、Popover の開く向き、分割の比率の範囲）は、共通の定義にない。
- 部品自身の部位（焦点の枠・選択件数など）をどの領域に描くかは、値の一覧に出ない。契約の文・定義のコメントか `*.web.ts` を読む必要がある（例：Panel の焦点の枠は本文に、Date Field の焦点の枠は入力欄に出る）。
- Container の本文は、標準では送らない（`Content.Container.Scroll` は `None`）。送る向きは使う場所が `appearance` で指定する。指定がないとき、見出しか下部があれば溢れた分は枠の中で切れ、本文だけなら Container 自身は切らない。
- Accordion Item を閉じている間は、実装が本文を、送らない（`None`）・上下の余白0・高さ `Auto`・最小の高さ0に置き換える。値の一覧は開いているときの値を示す。
- Split Pane・Three Pane の領域は、表示する領域の選択（`display` など）と狭い幅の切替で隠れる。`layout` はすべて表示するときの並びを示す。
- 操作・焦点・読み上げの振る舞いは、各部品の定義文書にある。共通の値には含めない。

### 独立レビュー

作成とは別の担当2名（実装、文書）が確かめ、全結果がそろってから直した。

| 観点 | 必須 | 重要 | 軽微 | 主な指摘と処置 |
|---|---|---|---|---|
| 実装 | 0 | 6 | 7 | 入れ子の指定で指定していない属性まで指定扱いになる、接続の型違いを見逃す、優先順の誤りを試験が見つけない、Application と Accordion Item の領域の漏れ、文字の色の用途が面になっている。重要の5件を直し、変更前からあった1件は分けて[後で直した](#theme-axis) |
| 文書 | 1 | 3 | 6 | 使用指針の定義の説明が古い、`changed` の説明が結果と違う、不足する情報の漏れ。必須と重要はすべて直した。軽微のうち、箇条書きと表の「。」は、この記録の既存の書き方にそろえて残した |

再レビューでは、初回の必須と重要は、下の1件を除いてすべて解消と判定された。
新しい指摘は、実装が軽微5件、文書が重要2件・軽微6件だった。
文書の重要は、その時点で直していなかった不具合の追跡先がないことと、部品固有の描画の件数が古いことである。
どれも直し、変数の渡し漏れの検査の限界は上に書いた。
接続の検査・件数・単位の一覧などの実装側の修正は、[次の修正](#theme-axis)のレビューで解消を確かめた。
文書側の最後の修正は、担当だけが確かめた。

<a id="theme-axis"></a>
### 変更前からあった不具合の修正（2026-12-27）

分離のレビューで見つかり、人の指示で、分離とは別の変更として直した。
テーマの Token ファイルで軸の余白（`PaddingInline`・`PaddingBlock`）や間隔（`Gap`）だけに差を書いても、辺の余白（`…Start`・`…End`）や行・列の間隔（`RowGap`・`ColumnGap`）が追従しない部位があった。
実装のレビュー担当の実測では、90か所中64か所だった。
原因は、軸に差を書いても、辺の参照先が受け継ぎ元の辺のまま残ることである。

| 項目 | 内容 |
|---|---|
| 直し方 | テーマが軸だけに差を書いたら、定義で軸に追従する辺・行・列を、そのテーマだけ同じ場所の軸へつなぐ（`Tokens/resolve.ts`）。ほかの状態に追従する状態も同じ規則で扱う |
| 優先順 | 辺に直接書いた差、受け継ぎ元の同じ辺に書いた差、その場所の定義で決めた辺の値は、軸より優先する。ブランドが辺に書いた差も、テーマが軸に書いた差より優先する |
| 書けない差 | 軸の差から、その軸に追従する辺・行・列は参照できない。循環として、経路を示して止まる |
| 変わらないもの | 今の6テーマの CSS（変更前とバイト単位で同じ）、論理 Token の ID・参照・値、Figma の記録、部品の Props |
| 直接の差の区別 | 解決結果に、ファイルへ直接書いた ID の一覧（`written`）を足した。`describe` の `changed` と閲覧画面の「このテーマの差」は、追従で変わった辺には付かない |
| 参照の表示 | 閲覧画面の参照の経路と、Figma の記録の別名は、テーマの差がある所ではその差の参照先を示す |

| 確認 | 結果 |
|---|---|
| 全部の軸 | 追従する軸すべてに別々の値を書いた試験用のテーマで、追従する辺・行・列がすべて軸の値になる |
| 実ブラウザー | Card の見出しに余白41px・間隔29px だけを書くと、修正なしではどちらも0px のまま、修正後は左右とも41px、行・列とも29px になる。Panel の見出しは変わらない |
| 使う場所の指定 | Card の見出しの余白を使う場所で `L2` にすると、テーマの差に代わって左右とも4px になる |
| 値と CSS の照合 | 4つの表示条件で、定義の入口の値と画面の CSS の解決結果が一致する |

独立レビューは必須0・重要0・軽微5だった。
値の解決は、レビュー担当が規則を別に書き起こした計算と、乱数で作った差24組で一致した。
軽微5件（閲覧画面の印と経路、Figma の別名、優先順の書き足し、追従の連なりの試験、仮の行）はすべて直した。
この軽微の修正は、担当が試験と実ブラウザーで確かめた。

### 未確認・残る範囲

- Figma の実ファイルでの再現と往復は、今回の対象外である。
- 実機のタッチ・読み上げ、Safari・Firefox、強制配色の実表示は確かめていない。
- 領域の割合・最小幅などの一部の寸法は、Web の実装に固定のまま残る。

<a id="frame-tokens"></a>
## Frameの独立・構成部位のToken展開・画面CSSの解消

基準：前回の作業後の作業ツリー（`4d1621a25` に[公開Propsの共通化](#public-props)を足した状態）。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、変更は各定義の変更履歴に（候補）として記した。
試行（Trials）、Primitive の142件、`Tokens/spacing.css`、生成物は手で編集していない。
作業の一時記録は `.crdd-tmp/tmp/frame/`、実ブラウザーの試験は `.crdd-tmp/tests/frame/`（どちらも追跡しない）。

新しいテーマの Token ファイルに2行の差を書くだけで、Panel の見出しの背景色と横余白を変えられる。
Frame 全体、Card、Panel の本文・下部、既存の6テーマは変わらない。
画面の一箇所だけの指定も同じ属性で行え、外すと現在のテーマの値へ戻る。

### 採用した契約

| 契約 | 内容 |
|---|---|
| 継承 | Frame 以外のすべての部品と方式が、寸法を Frame から直接または Base を経由して受け継ぐ。寸法の一部を別の Variant・部品から受け継ぐ部品は、残りも同じ相手から受け継ぐ |
| 利用 | 定義の `uses` に、部位の名前・利用先・標準から変える値だけを書く。利用先の公開属性は、入れ子の部位と状態を含めて部位ごとの ID へ自動で展開する |
| 省略 | 部品が決して描かない部位・属性（26か所）と、部品自身の Container と重なる部位の寸法（3か所）は、理由を定義に書いて展開から外す。外した属性は ID も型も持たず、指定すると誤りとして知らせる。条件によって描く部位は外さない |
| 大きさ | 部位が部品の根になるときは、大きさの指定を部品自身の Container だけで受ける。利用先の寸法の標準も引き継ぐ部品（4か所）は `root`、引き継がない部品は寸法の省略で書く。同じ要素の大きさを二つの経路から変えない |
| 参照 | 一段ずつ進む（例：Panel の見出し → Base の見出し → Frame）。途中の部位の値を飛ばさない。どの Variant も自身の ID を通して描く |
| 出力 | 全件の ID は `Generated/logical.tokens.json` と閲覧で追える。CSS の変数は、値を持つ所と描く所だけに出す |
| テーマの差 | テーマの Token ファイルの `Semantic.…` に、変える ID と値または参照を書く。色は基本色か Semantic の参照だけを受ける |
| 誤りの検出 | 定義にない ID・状態、型の違い、列挙値にない値、自己参照、循環、未宣言の部位、重複する経路、標準から Custom・CMP から PAT への参照、Fixed とスクロールの成り立たない組合せを、箇所を示して拒む |

同じ属性の優先順は、置いた場所の `appearance`、テーマの差、幅・入力方式の条件、テーマ・ブランドの標準値の順である。
同じ ID がブランドとテーマの両方にあるときは、テーマを使う。
辺・行・列の指定は、同じ場所の軸や全体の指定に優先する。
部品が構成部品へ渡す標準値は、置いた場所の指定とは扱わない。

`Text` の意味の色（`tone`）と改行の可否（`wrap`）は、単独で使う文字だけの入力にした。
Token の属性にすると、ほかの部品の文字の中で親が決めた色を上書きするためである。

### 件数

前回の数は「物理出力」に当たる。
目標値として使わず、実測を記録する。

| 項目 | 変更前 | 変更後 |
|---|---|---|
| 所有者（部品・方式） | 74（公開属性を持つもの 73） | 76（すべて公開属性を持つ。Frame・Split View を追加） |
| 人が書く属性の宣言 | 908 | 798 |
| 人が書く継承・利用の宣言 | 1・0 | 15・242（標準から変える値は継承34・利用93、省略の理由29） |
| 論理 Token（状態別） | 1,496 | 9,361 |
| うち自身 | 1,480 | 1,074 |
| うち継承 | 16 | 891 |
| うち利用 | —（中継50） | 5,520 |
| うち派生元の Variant を参照 | 自身に含む | 1,876 |
| 公開属性（状態をまとめた数） | 1,219 | 8,618 |
| 物理出力（CSS の変数） | 1,496 | 1,664 |
| 既存テーマの個別の差 | — | 0 |

「自身」には、派生先の Variant が値か参照先を変えた45件を含む（一覧ファイルの由来の列では派生元と表示する）。

論理 Token が多い上位は、Diff Viewer 851、Dependency 535、Timeline 506、Execution Monitor 479、Container 422である。
いずれも複数の構成部品を持ち、その中の Text・Container・Icon の属性が部位ごとに加わったためで、データの行数では増えない。

### 運用の負荷

| 項目 | 変更前 | 変更後 |
|---|---|---|
| 生成物の合計 | 12.19MB | 15.98MB |
| `appearance.ts`（型と対応表） | 0.35MB | 1.15MB |
| `system.js`（圧縮後） | 5.62MB（503KB） | 6.42MB（549KB） |
| `themes.css`（圧縮後） | 1.24MB（107KB） | 1.36MB（115KB） |
| `semantic.tokens.json` | 4.41MB | 5.07MB |
| `logical.tokens.json` | — | 1.25MB |
| 共通設計のビルド | — | 約3秒 |
| 読込（4回の中央付近。Diff Viewer の見本・Semantic の一覧・SCR-000021） | 369・309・639ms | 407・358・640ms |

読込は同じ端末で4回測った参考値である。
閲覧は論理 Token を定義から組み立て、部位を開いたときだけ描く。

### 受け継ぐ寸法を絞った部品

| 部品 | 受け継ぐ属性 | 理由 |
|---|---|---|
| Popover | 幅と、高さの上限 | 高さは中身と画面の端から決まる |
| Tooltip | 幅の範囲と、高さの上限 | 幅と高さは文字の量と画面の端から決まる |
| Timeline Bar・Timeline Marker | 高さの範囲 | 横の位置は日付から決まる。幅は、Bar は日付、Marker は印の大きさが決める |
| Splitter・Scroll Bar | 太さ | 長さは分ける領域・送る領域に従う |
| Divider | 線の長さの4属性（Horizontal は幅、Vertical は高さ） | 太さは線の太さの属性が決める |

ほかの部品は、寸法の8属性をすべて受け継ぐ。
並び・余白・外観は、その部品の描画で成り立つ属性だけを持つ。
構成部品を使わない部品（Frame・Text・Badge・Icon・Menu・Table・Line Chart・Legend・Indicator・Divider・Splitter・Scroll Bar・Page Header・Popover・Tooltip）は、部位の展開を持たない。

### 旧属性と新しい経路

互換の別名は置いていない（公開前で、利用側はすべてこのリポジトリにある）。

| 部品 | 旧 | 新 |
|---|---|---|
| Container | Variant の Primary | 並べるだけの用途は Frame、領域を持つ用途は Container の Base |
| Container | `Header.Gap`・`Content.Scroll`・`Footer.MaxHeight` など | `Header.Container.Gap`・`Content.Container.Scroll`・`Footer.Container.MaxHeight` など |
| Container | `HeaderBackground.Color`・`FooterBackground.Color`・`FooterDivider.Color` | `Header.Background.Color`・`Footer.Background.Color`・`FooterDivider.Line.Color` |
| Container | `scrollBars` | `appearance` の `VerticalBar`・`HorizontalBar` |
| Accordion Item | `HeaderBackground.Color`・`Header` の間隔と余白・`HeaderText.FontSize`・`Content` の並びとスクロール | `Region.Header.Background.Color`・`Region.Header.Container`・`Region.HeaderText.FontSize`・`Region.Content.Container`（`HeaderText` の色と太さは同じ場所のまま） |
| Diff Viewer | `Header`・`Footer`・`Content` | `Panel.Header.Container`・`Panel.Footer.Container`・`Panel.Content.Container` |
| Diff Viewer | `Files.HeightMode`、`Files` の並び・間隔・スクロール | `Files.Container.HeightMode`、`Files.Content.Container` |
| Diff Viewer | `FileHeaderBackground.Color`・`FileHeader` の間隔と余白・`FileHeader.FontSize` | `File.Region.Header.Background.Color`・`File.Region.Header.Container`・`File.Region.HeaderText.FontSize` |
| Divider・Scroll Bar | `Length` の寸法・`Track.Width`・`Track.Height` | `Container` の同じ属性（`Track.Color` は同じ場所のまま） |
| Tool Bar・Filter Bar・Execution Monitor | `Separator.HeightMode` | `Separator.Container.HeightMode` |
| Tabs・Breadcrumb・Dialog・Markdown Viewer | `Text.FontSize`・`Current.FontSize`・`Title.LineHeight`・`Body.LineHeight` | 部位 `Label`・`CurrentLabel`・`Current`・`Title`・`Body` の `Text` |
| Split Button | `MainButton.PaddingInline`・`MainBackground.Color`・`Menu.Offset`・`Container.Opacity` | `MainButton.Container.PaddingInline`・`MainButton.Background.Color`・`Popover.Anchor.Offset`・左右の操作ごとの `MainButton.Container.Opacity` と `MenuButton.Opacity` |
| Dependency Node | `Container` の余白と間隔・`Container.HeightMode`・`Highlight.Color` | `Card.Content.Container`・`Card.Container.HeightMode`・`Card.Emphasis.Color`（今の `Container.HeightMode` は外側の枠の高さで、旧属性とは対象が違う） |
| Work Dependency Item | `ProgressValue.MinWidth`・`ProgressTrack.MinWidth` | `Progress.Value.MinWidth`・`Progress.Track.MinWidth` |
| Main Content | `Region.MinHeight` | `Container.MinHeight` |
| Image | Props の `width`・`height` | `appearance` の `Container` |
| Code Viewer | Props の `height` | `Container.HeightMode`・`Container.Height` |

### 画面のCSSの移し先

`desk.css`・`workbench.css` は撤去した。
UI-000021・SCR-000021 の CSS・`style`・`className` は0件である。

| 旧 | 移し先 |
|---|---|
| `.desk`・`.buckets` の囲みと、class を使う焦点の復帰 | 囲みを撤去し、一覧・差分・本文の操作の入口（`control`・`scrollRef`）で焦点を戻す |
| `.tools`・`.grow`・`.group`・`.status`・`.mobile-switch` | Frame の横並び・折り返し・残りの幅・行間（指定は `layout.ts` に集めた） |
| `.desk-title` | Text の `wrap={false}` |
| `.slot`（空の操作の場所） | 空の要素をやめ、行の最小の高さで場所を保つ |
| `.bucket-hidden`・`.commit-filter` | Frame の余白、残りの幅と最小の幅 |
| `.commit-info`・`.commit-detail`・`.pane-text` | Frame の高さの上限（20dvh）・スクロール・段落と見出しの間隔 |
| `.increase`・`.decrease` | Text の `tone` |
| `.buckets` の行の割当てと境界の計測 | Split View |
| `.workbench-context` | Frame |
| `.system.crdd-workbench` の高さと外側の送り | 共通の `DesignRoot`（`size`）。画面全体と、埋め込みの両方を持つ |

ほかの UI・SCR の定義は現時点になく、UI-000021 と SCR-000021 が現役のすべてである。

### 上下の分割の所属

| 案 | 判断 |
|---|---|
| Split Pane に縦の向きを足す | 不採用。Split Pane は主領域の方式で、狭い幅の切替と全幅表示を持つ。面の中の上下の配分とは責務が違う |
| 計算の共通化だけを行い、画面が配置を持つ | 不採用。配分の CSS が画面に残る |
| 独立した部品（Split View）にする | 採用。境界は Splitter を使い、長さの計算は Split Pane と同じ関数を使う |

比率と開閉の値は画面が持ち、高さの配分・境界の計測・ドラッグの換算は Split View が持つ。

### 見た目の差

変更前との計算値の比較は75ページ × 幅1440・390 × 6テーマと、Default の320px で行った。
実画面は、画像と操作でも比べた。

| 差 | 種別 |
|---|---|
| Container の見本 | Variant の再編による意図した差 |
| Board・Board Column のカードが、低い画面でつぶれなくなった（22px → 90px） | 不具合の是正 |
| Accordion Item・Diff Viewer の見出しの地色を持つ要素が変わった | 構造の差。見た目は同じ |
| 差分に操作がないとき、下部の空の領域と区切り線が消え、本文が11px 広がった | 空の領域を出さない契約による差 |
| サブモジュールの詳細で、見出しの文字が 16.38px から 16px、上下の余白が約5px 狭い | ブラウザー既定の余白・大きさをやめ、段階の値にした差 |
| 除外パターンの詳細で、全幅の操作が 1〜2px 動いた | 操作の間隔を段階の値にそろえた差 |
| 変更レビューの幅1000px 以下で、件数が名前のすぐ後、複数選択が右端に並ぶ | コミット履歴の一覧と同じ並びにした差 |
| 幅601〜880px で、状態の行が 4px 低い | 固定の最小の高さ（52px）をやめた差 |

### Figma への対応

物理出力 1,664件の内訳は、変数へ直接つなげる 1,430件、解決した値で渡す 169件、近い表現・未対応 65件である。

| 項目 | 扱い |
|---|---|
| Frame の階層 | 部品の根と部位の Frame を、そのまま入れ子の Frame に写す |
| 並び・間隔・余白 | Auto Layout の向き・揃え・折り返し・四辺の余白へ写す |
| Hug・Fill・Fixed | Auto Layout の同じ方式へ写す。Auto は置き場所で決まるため、解決した方式で渡す |
| 割合・`em`・`lh`・`dvh` | 直接は表せない。元の値と、書き出した幅・文字での px を併せて渡す |
| 幅・入力方式の条件 | 条件ごとの値として記録する |

実機の Figma での往復は確かめていない。

### 確認

| 確認 | 結果 |
|---|---|
| 型検査・ビルド | 共通設計・定義とも成功 |
| 共通設計の試験 | 93件成功。公開した寸法の属性がすべて描画へ届くこと、省いた部位への指定を知らせること、画面の CSS が0件であることを含む |
| 定義の試験 | 6件成功 |
| 公開入力の実描画 | 56件成功。Frame の寸法の方式、四辺の余白、部位別・一箇所だけの指定と解除、6テーマの往復、狭い幅、Diff Viewer のファイルの見出し、Split View の開閉と比率を含む |
| 部品の実描画 | 20件成功 |
| Popover の高さと位置 | 上限20dvh で180px。上限なし・None・200dvh は画面に残る高さに収まる。下端では、上限が低ければ下、足りなければ上へ開く。中を送った位置は、画面の送り・大きさの変更で失われず、末尾まで届く（表示の高さ900px） |
| 見た目の比較 | 77ページ × 幅1440・390 × 6テーマと、Default の320px。独立レビュー後の是正による計算値の差は0件 |
| 試験用のテーマ | 全体・部位・Variant・多段の利用・列挙値・真偽値・0の差を別々に加え、届く範囲と止まる枝を実測した。試験用のテーマは写しの中だけにあり、正本に残していない |
| 子の属性の追加 | Divider に属性を一つ足す試験で、使うすべての部位に ID・型・参照が加わり、物理出力は Divider の2件だけ増える |
| 画面の操作 | 5画面 × 幅1440・390（390 はタッチも）で、名前・操作・焦点の順が同じ。高さの差は、1440 の差分の本文の11px だけ |
| 粗い入力 | 操作部の高さが 36px から 44px になる |
| 幅の境界 | 881・880・601・600・521・520・465・320px と、幅1440px で左右の境界を両端へ寄せた状態。横あふれは変更前と同じ |
| 上下の分割 | 4通りの開閉の高さ、比率56%の保持が変更前と一致 |
| 差分の位置 | 別のコミットへ引き継がず、戻ると復元する。表示域が11px 広がったため、下端で止まる位置だけが変わる |
| 閲覧画面の契約試験 | 成功 |
| Checker | 指摘1,365件。着手前と内容まで一致し、今回の追加は0件（既存の指摘は残る） |

### 閲覧

各部品のページの Tokens の節で、属性ごとの由来（自身・継承・利用・派生元）、現在のテーマの値、幅・入力方式で変わる値、参照の経路を確かめられる。
部位ごとに畳み、標準から変えた項目だけに絞れる。

### 未確認・残る範囲

- 実機のタッチ・読み上げ、Safari・Firefox、強制配色の実表示、Figma の実機での往復。
- テーマの配色の種類（明暗）と一部の派生色は、Snow・Sky・Lagoon などの既存のテーマ名で決まる。新しいテーマで明るい配色を作るときは、近い既存の型（profile）を選ぶ。公開属性ごとの差は、どの型でも書ける。
- E1〜E19 のうち、今回確かめたのは E19（共通枠と直接利用の数え方）だけである。E1（狭い幅の DrillDown の焦点）と E17 は未対応のままである。
- UI/SPEC の照合値は、定義の更新で変わった。値の更新は下流の担当へ引き継ぐ（従来と同じ扱い）。

### 使われていない CSS の撤去（2026-12-26）

使う箇所が見つからない規則として残していた5件を調べ、同じ状態の規則を共通設計の CSS 全体で探して外した。

| 対象 | 外したクラス名 |
|---|---|
| 部品の共通 CSS（`Foundations`） | `document-view`・`calendar-grid`・`period`・`duration`・`dates`・`shell`・`manage` |
| 文字の設計値（`Tokens/typography.css`） | `crdd-type` の中の用途別の補助（`figures`・`meta`・`menu`・`body`・`item`・`section`・`page`・`display`） |
| 見本ページの CSS（`Assets/catalog.css`） | `type-guide`・`route-pairs`・`palette-tabs`・`token-line`・`part-list`・`doc-state`・`review-scroll`・`review-matrix`・`reading-row`・`tone-line`・`type-pair`・`type-proof`・`side-controls`・`matrix-density`・見本の中の `crdd-type` |

- `list-item-title` は残した。List Item が部位名から組み立てて描いており、名前の検索に出なかっただけである。
- 使用中の名前と同じ行にある規則は、使用中の側だけを残した。
- 共通設計の全ページと SCR-000021 の画面（103ページ）を幅1440・390で変更前後に開き、全要素の主な計算値と配置に差がなく、外した名前が描かれないことを確かめた。操作で開く表示は、ソースに名前がないことで確かめた。
- 型検査、ビルド、共通設計93件・定義6件の試験、閲覧画面の契約試験は成功した。Checker は1,365件のまま（追加0・解消0）。
- 閲覧画面とひな型で共用する `Assets/Viewer` の CSS からは、`docs.css` の `cta`・`chapters`・`chapter` を外した。ひな型の同じファイルもそろえた。`docs.css` を使う9ページ（各案の Trials とひな型を含む）を通常と画面だけの表示、幅1440・900・390で比べ、全要素の計算値と配置に差がなかった。
- `boardTools` はひな型の視覚設計ページと契約試験、`vd-base` はひな型、比較・試作設定・警告の規則は `docs.js` が操作時に作る表示で使うため残した。
- `reader.css` の `ds-guide` は、除外条件（`:not(.ds-guide)`）にだけ出る。外すと規則の優先度が下がり、`docs.css` の余白の指定に負けるため残した。
- `docs.css` の `.trialRecord` の直前にあった余分な `}` を取り除いた。直後の規則1件（試行の記録の余白・行間・文字の大きさ）が効くようになり、試行の記録の表示だけが変わる。
- 独立レビューは受けていない。

### 独立レビュー

作成に関わっていない確認者2名（実装、文書）が、読み取り専用で確かめた。

| 回 | 実装 | 文書 |
|---|---|---|
| 初回 | 必須3・重要3・軽微6 | 必須4・重要6・軽微5 |
| 2回目 | 必須0・重要4・軽微8 | 必須0・重要2・軽微3 |
| 3回目 | 必須1・軽微2 | 必須0・重要1・軽微4 |
| 4回目（3回目の実装の是正だけ） | 残り0 | —（置換文どおりに反映し、作成者が照合） |

主な指摘は、指定できるのに描画へ届かない属性（根の大きさの方式、決して描かれない部位）、同じ要素の大きさを二つの経路から変えられること、旧属性の移行表の誤りだった。
描かれない部位は、理由を書いて省く仕組みを足して解消した。
自動の展開を保ったまま、指定できる属性と描画を一致させるためである。
3回目の必須は、2回目の是正で入れた Popover の高さの計測が、中を送った位置を先頭へ戻す不具合だった。
計測の順序を直し、実ブラウザーで確かめた。
届かない属性の検査は、全部品・全 Variant・入れ子の部位を対象に試験へ加えた。

人の正式承認は受けていない。

<a id="public-props"></a>
## 構造化Tokenの拡張と公開Propsの共通化

基準：`4d1621a25` の画面と計算値。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、変更は各定義の変更履歴に（候補）として記した。
試行（Trials）、Primitive の142件、`Tokens/spacing.css`、生成物は手で編集していない。
作業の一時記録は `.crdd-tmp/tmp/props/`、実ブラウザーの試験は `.crdd-tmp/tests/props/`（どちらも追跡しない）。

### 採用した契約

| 契約 | 内容 |
|---|---|
| 公開入力 `appearance` | 全部の部品・方式が受ける。形は「部位 → 属性（→ 状態）」。部品と方式が持つ Token をすべて載せ、個別の公開の可否はない。描画先を中に持つ Variant だけが属性を持つ（Main Content の Single Pane は属性がなく、受けない） |
| 生成 | 定義から型・適用の対応表・閲覧の一覧を導く（`Tokens/appearance.ts` → `Generated/appearance.ts`）。手で書いた型や標準値はない |
| 適用 | Token を CSS で描く属性は根の局所変数、列挙値で描く属性は data 属性、子へ渡す属性は子の `appearance` へ変える（`Contracts/appearance.ts`） |
| 受ける値 | 間隔の段階 L1〜L9・None・型の合う Token・列挙値・真偽値・0・割合（%）・行の高さ（lh）。存在しない Token、負の割合、任意の CSS の文字列と内部の変数名は受けない |
| 解除 | 省略と undefined は、その幅・入力方式・テーマで有効な自身の Token へ戻る。0 と false は有効な値 |
| 状態の追従 | 同じ部位・属性の中で別の状態を参照する状態（定義の `@Hover` など）は、参照先の状態への指定に追従する。直接の指定があればそれを優先する |
| 誤りの検出 | 公開していない属性・状態、型の合わない値、寸法のない Fixed、Fixed でない寸法、スクロールしない領域のバー、横に送る領域の均等な列を開発時に知らせる |
| 追加した属性の型 | WidthMode・HeightMode、Direction・Align・Justify・Wrap、Scroll・Scrollbar、Placement（Inline・Below）、Columns（Auto・Two・Three・Four） |
| 機能の入力 | `Contracts/inputs.ts` に、値と通知・チェック・押下・選択肢・開閉・見本の状態・位置の保存・フォーム欄を共通の型で置いた |

再発を防ぐ検査は `boundary.test.mjs` にある。
利用側の CSS は部品の class・属性・操作の要素・変数を、処理は部品の class と data 属性を指すと失敗する。
部品への `style`・`className` は構文木で調べる。
見本と Viewer の CSS が部品の class を指す箇所は、説明の印など6種類の理由付きの許可だけを残した。

名前の衝突（width、HTML の属性、機能の入力）は、意匠を `appearance` の下に入れることで避けた。

### 件数

| 項目 | 変更前 | 変更後 |
|---|---|---|
| 展開した Token | 1,364 | 1,496 |
| 公開入力（部位と属性の組） | — | 1,219（73の部品・方式。状態ごとの値は395件） |
| 描き方 | — | 局所変数 1,422件、子への引渡し 50件、data 属性 24件 |
| 公開・接続していない Token | — | 0件 |
| 別の部品からの継承 | 18件（別名16件・自身の余白2件） | 同じ |
| 禁止方向の参照・循環・`trial.*` | 0件 | 0件 |

### 移行表

互換の別名は置いていない（公開前で、利用側はすべてこのリポジトリにある）。
試行は自身の写しを使うため影響しない。

| 対象 | 旧 | 新 | 値の変換 |
|---|---|---|---|
| Text Field・Text Area・Select（Primary・Compact）・Tabs | `set` | `onChange` | なし（変更後の値） |
| Select（Plain）・Checkbox・Radio Button・Radio Group・Segmented Control・Date Field・Splitter・Zoom Control | `change` | `onChange` | なし |
| Filter Bar | `query`・`set` | `value`・`onChange` | なし |
| Checkbox Group | `selected`・`change` | `value`・`onChange`（全体の `disabled` を追加） | なし |
| Tabs（節の移動） | `initial` | `defaultValue` | なし |
| Select・Tabs・Segmented Control の選択肢 | 名前の対応表・部品ごとの形 | `options`（`{id,label,disabled}` の配列。Select は `supplement`、Tabs は `icon` を足せる） | 対応表は `toOptions` で変える |
| Button・Icon Button・Split Button・List の複数選択 | `on`・`change` | `pressed`・`onPressedChange` | なし |
| List の複数選択 | `selected` | `selectedCount` | なし |
| Accordion・Accordion Item | `open`／`expanded`・`change`・`initial` | `expanded`・`onExpandedChange`・`defaultExpanded` | なし |
| Tree・Tree Grid・Timeline | `change` | `onExpandedChange` | なし |
| List の節 | `collapsed`・`toggle` | `expanded`・`onToggle` | 真偽が逆。省くと開く |
| Board・Board Column・Tree Item・Expansion Control | `toggle`・`expand`・`collapse` | `onToggle`・`onExpand`・`onCollapse` | なし |
| 一覧・図・帯の選択 | `select` | `onSelect` | なし |
| Breadcrumb・Select（Plain）の表示名 | `name` | `label` | なし |
| Badge・Indicator・Work Status | `state`・`meaning` | `tone` | なし |
| 見本で固定する操作の状態 | `state`・`data-state` | `previewState` | なし |
| Diff・Markdown Viewer | `state`・通知の `status` | `status`・`onStatusChange` | なし |
| Image Viewer | `state` | `status` | なし |
| 狭い幅の切替（Main Content の `narrow`） | `change` | `onChange` | なし |
| List Item（行への class） | `className` | 撤去（土台にする部品だけが `derived` で渡す） | — |
| Image Viewer・Dependency | `zoom`・`initial`・`view` | `onZoomChange`・`defaultView`・`onViewChange` | なし |
| 位置の保存（Container ほか） | `scrollId` | `memory`・`memoryId` | なし |
| 分割 | `memory`・`resize`・`phone` | `ratioMemory`・`onRatioChange`・`activePane` | なし |
| Execution Monitor | `open` | `onOpen` | なし |
| Container の配置・寸法・余白・見出し | `direction`・`align`・`justify`・`wrap`・`gap`・`padding`・`width`・`height`・`size`・`scroll`・`scrollbar`・`headerGap`・`headerPadding`・`headerBackground`・`headerFontSize` | `appearance` | 寸法は `Width`・`Height`、伸縮は `WidthMode`・`HeightMode` に分けた |
| Container の強調の枠 | `emphasis`（色） | `emphasized`（真偽）と `appearance` の `Emphasis.Color` | 色と有無を分けた |
| Progress Bar | `trackWidth`・`valueWidth` | `appearance` の `Track.MinWidth`・`Value.MinWidth` | なし |
| Divider | `length`・`size` | `appearance` の `Length` | 伸縮と寸法を分けた |

### SCR-000021 の CSS の横断指定

前回の「19件」は規則の数で、数え方の台本は残っていない。
今回は、部品が付ける class・属性を対象に、条件（`@media`・`@container`）の中も含めて数え直した。
結果は27規則・32セレクタ（重複を除いて22）で、同じセレクタを条件ごとに重ねて書いた規則と、`:has()`・読み上げ名を使う規則を含む。
是正後は0件で、`desk.css` は76行から31行になった。

| 元のセレクタ（変更前の行） | 条件 | 目的 | 所有者 | 対応 |
|---|---|---|---|---|
| `.three-frame`・`.division:not(.three)`（7・23・26） | 全幅・1000px 以下 | 主領域の残りを埋める | Main Content | 標準の伸縮に含まれ、重複のため撤去 |
| `.buckets>.accordion-item`（14） | 全幅 | 縮められるようにする | Accordion Item | 部品の標準と同じため撤去 |
| `.zone-header nav`（27） | 520px 以下 | 切替を次の行へ | Page Header | 切替は `nav` でなく一致せず無効。撤去 |
| `.zone-header`（27・42・61） | 520・880px 以下、全幅 | 帯の余白と縮み | Page Header | `Header` の間隔と `NarrowHeader` の余白を `appearance` で渡す。縮みは標準と同じ |
| `.container-footer`（36） | 全幅 | 下部を最大55%にして送る | Container の Panel | `Footer.MaxHeight` 55% と `Footer.Scroll` |
| `.zone-header h1`（39） | 全幅 | 題を折り返さない | 画面 | 画面自身の `h1` の class へ移した |
| `.zone-header .tabs`（40・48・53・62・64） | 全幅・880px 以下 | 切替を次の行へ、横いっぱい、中央 | Page Header・Tabs | `Views.Placement` と、`List` の折返し・寄せ・間隔・列 |
| `.zone-main .container[Panel]` と中の `code`（44・45）、`.zone-main .status`（50） | 全幅・880px 以下 | 縮み・折返し・文字の大きさ | — | `.desk` は主領域の内側にあり、一致していなかった。撤去 |
| `.main-content-body`（47・49） | 880px 以下 | 本文を送り、領域の高さを280px以上にする | Main Content | `Body.Scroll` と `Region.MinHeight` |
| `.tabs button`（54・63） | 880px 以下 | 三等分 | Tabs | 29% は後の33.33%に上書きされ無効。有効だった三等分を `Columns` の Three にした |
| `.group .bulk`（57） | 880px 以下 | 一括操作を左へ | List の複数選択 | 計算値に差がなく撤去 |
| `.commit-info .accordion-body`（67） | 全幅 | 詳細の並び | 画面 | 画面自身の入れ物（commit-detail）へ移した |
| `:has(.commit-info)>.container-header`（70） | 三領域 | 見出しを最大65%にして送る | Container の Panel | Diff Viewer の `Header.MaxHeight` 65% と `Header.Scroll` |
| `:has(…"コミットの内容"…) .filters`（71） | 三領域 | 絞り込みを広げる | Filter Bar | 画面自身の入れ物（commit-filter）で並べ、読み上げ名への依存をやめた |
| `.three .group`（73） | 320px 以上の領域 | 見出しの幅 | 画面 | 画面自身の class（log-group）へ移した |
| `.proof`（28・29） | 全幅 | 使っていない | — | 撤去 |

確かめ方：5画面 × 13の幅（1440・1001・1000・881・880・601・600・521・520・466・465・390・320）で全要素の計算値と位置を変更前と比べた。
位置の差は、三等分の端数（33.33% と 1/3）による 0.1px 以下だけだった。
割合の上限（見出し65%・下部55%）の基準は、部品の高さのままで変えていない。

### 部品の間の内部の指定と固定値

| 対象 | 処置 |
|---|---|
| Accordion Item が Container の内部を指定（3件） | 見出しを自身の要素で並べ、残りは Container の公開入力で渡す |
| Split Button のメニューの位置 | Popover が決める。Split Button は起点との間だけを自身の Token で渡す |
| Button の CSS にあった Menu Item・Split Button の規則 | それぞれの部品の CSS へ分けた |
| ネイティブの属性の転送 | 部品の属性・class・style を後に置き、置き換えられないようにした。イベント・参照・読み上げの属性は通す |
| Three Pane の 276・280・20 | 領域の最小の寸法を Token にし、境界の幅は実測を使う |
| Popover・Tooltip の起点との間と画面の端の余白 | Token にし、位置の計算と描画が同じ値を読む |
| 部品の CSS が別の部品を指すまま残す箇所 | 4組。Board→Board Column（列の並べ方）、Code Viewer→State View（欄いっぱいに置く）、Container→Divider（線を縮ませない）、Code Viewer→Diff Viewer（コードの行の書式の共有）。子の根の置き方か共有する行の書式だけで、組が増えると試験が失敗する |
| 残す数値 | 座標・比率・添字の計算、Tooltip の 320ms（操作の時間）、強制色の代替の 2px（利用者の設定の色に合わせる線） |

### Figma への対応

対応表と変換の規則は `Tokens/figma.ts`、例と反証は `figma.test.mjs` にある。
属性を足して対応を書かないと型検査で分かる。
1,496件のうち、直接結べるものは 1,304件、解決した値で再現するものは 125件、近似・未対応は 67件。

| 分類 | 属性 | 限界 |
|---|---|---|
| 直接結べる | 色、間隔・余白、固定・最小・最大の寸法、角、線の太さ、文字の大きさ・書体・太さ、不透明度、ぼかしの大きさ | 色は単色の塗りだけ。部品の CSS が描画の寸法として使う値は、結ぶ層を部品ごとに決める |
| 解決した値で再現 | 向き・揃え・伸縮・折返し、スクロールの方向、行の高さ、線の種類、影、割合・行の高さを単位とする寸法 | 元の式・条件・別名は記録が持つ。置き場所に任せる伸縮（Auto）と Stretch は、親の側に対応する値がない |
| 近似・未対応 | 焦点の外枠、起点からの距離、外側の余白、バーの見せ方、列の数、切替の行の割当て | Figma の値から戻さない |

記録は、所有者・Variant・部位・属性・状態・別名・継承元・元の式・テーマを持つ。
値だけが戻った場合は、別名を外さず定義も書き換えず、場所だけの差・標準値の見直し・戻せない値に分けて返す。
API の仕様は、2026-12-26 に公開文書（[Plugin API](https://developers.figma.com/docs/plugins/api/VariableBindableNodeField/) の Variables を結べる項目、Auto Layout、Overflow、Component Properties）で確かめた。
Figma の実機での往復、幅・入力方式の条件ごとの値と切替の幅の記録（今は標準の条件の値だけを持つ）、不透明度と行の高さの単位は確かめていない。

### 確認

| 確認 | 結果 |
|---|---|
| 型検査・ビルド | 共通設計・定義とも成功 |
| 共通設計の試験 | 77件成功。接続・生成の一致・属性の追加だけでの追従、適用時の値の検査、利用側と見本の境界、Figma の対応を含む |
| 定義の試験 | 6件成功 |
| 実描画（ヘッドレス Edge） | 20件成功。Button の高さは 36/36 → 36/53 → 61/53 → 61/61 |
| 公開入力の実描画 | 34件成功。列挙値・false・0・解除・状態別・部位別・幅とテーマの条件別、兄弟・入れ子・継承元への漏れなし。試験値は台本の中だけにある |
| 実画面の操作 | 5画面 × 幅 1440・390（タッチ）・320 で変更前と同じ結果。横あふれ・名前のない操作・例外は0件。広い幅では差分の位置が表示の往復で戻る |
| 描画先への到達 | 部品・方式の根と描画先の組を全見本と実画面で調べ、見本に出ない条件付きの部分はコードで経路を確かめた。繰り返し確かめる試験は Main Content だけにある |
| 見た目の比較 | 75ページ × 幅 1440・390 × 6テーマと、Default の 320px。変更前との差は下の一覧の範囲だけ。レビュー後の是正による差は、約23万要素で0件 |
| コントラスト | Default・Snow・Sky・Lagoon は、無効を除く見える文字がすべて 4.5 以上。Cosmos・Holographic は背景が階調のため測れず、計算値が変更前と同じことだけを確かめた |
| Checker | 1,365件で変更前と同じ。UI/SPEC の照合値だけが変わった |
| 閲覧画面の契約試験 | 成功 |

操作の差が1つある。
コミット履歴で別のコミットを選んで元のコミットへ戻ると、差分の本文は以前の位置から始まる（変更前は先頭）。
別のコミットの差分は、変更前と同じく先頭から始まる。
この動きは、人が採用を判断した（2026-12-26）。

変更前との計算値の差のうち、見た目に関わるものは次だけである。

- SplitButton の見本で固定表示したメニューの位置が、起点から 4px 下になった（実物の Popover の位置と同じ）。
- Menu Item の見本から、成り立たない組み合わせの行を除いた。
- Filter Bar・Divider・Container の見本ページの余白・説明が変わった。

ほかは、入れ物の追加、`justify-content` の書き方、送らない軸の `overflow` など、位置と色に影響しない値の差である。

### 未確認・残る範囲

- 実機のタッチ・読み上げ、Safari・Firefox、強制色の実表示、Figma の実機での往復。
- 狭い幅で表示を往復した後の、差分の本文の位置。一覧は戻るが、閉じた領域にある差分は先頭から始まる。広い幅では戻る。
- 境界の検査は、変数に入れた選択子を補助関数へ渡す書き方と、名前空間付きの `createElement` を検出しない。今の利用側にはない。
- 24px 未満の押せる範囲（作業ツリーと差分の見出し、高さ21〜23px）は変更前からあり、今回は変えていない。
- 操作の方式を変える改修（狭い幅の DrillDown を共通の方式にまとめる等）は、今回の CSS の是正に含めない。
- E1〜E19 との照合：E19（共通枠の数え方）は両経路の試験を維持した。E6 のうち直書きの寸法は、今回の Token 化で解消した。E1（DrillDown の焦点を Main Content の共通の処理にする）は未対応で、画面側の処理が焦点を行へ戻すことだけを確かめた。E17（Supported Viewport の欄）と見本の比較幅の注記も未対応。ほかの項目は今回あらためて確かめていない。
- UI/SPEC の照合値は、定義の履歴の更新で変わった。値の更新は下流の担当へ引き継ぐ（従来と同じ扱い）。

### 独立レビュー

作成に関わっていない確認者2名（実装、文書と規則案）が、読み取り専用で確かめた。

| 回 | 実装 | 文書 |
|---|---|---|
| 初回 | 必須0・重要5・軽微9 | 必須3・重要6・軽微7 |
| 再レビュー | 重要1（コミットを替えたときに前の差分の位置を引き継ぐ退行）・軽微（値の検査の抜けなど） | 必須0・重要4・軽微6 |
| 最終確認 | 必須0・重要0。軽微2（測り方と実際の動作の差、検査の循環と条件式の class）を直した。直した後の再確認は受けていない | 再レビューの残件は置換案のとおり反映した。反映後の再確認は受けていない |

人の正式承認は受けていない。

<a id="token-inheritance"></a>
## CMP間のToken継承と描画・利用関係の是正

基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、変更は各定義の変更履歴に（候補）として記した。
試行（Trials）、Primitive の142件、`Tokens/spacing.css`、生成物は手で編集していない。
作業の一時記録は `.crdd-tmp/tmp/tokinh/`（計測・台本）、実描画の試験は `.crdd-tmp/tests/tokinh/`。

### 変えたこと

| 対象 | 変更前 | 変更後 |
|---|---|---|
| Variant の描画 | 複数の Variant に共通する属性は先頭の Variant の Token だけで描き、他の Variant の Token は描画に使われていなかった | 各 Variant の根の要素が自身の Token を局所変数（`--bind-*`）へ渡し、描画面は局所変数を読む。属性を持たない Variant は局所変数を無効にする |
| 共通の値の持ち主 | List Item・Tree Item は Base が Primary を参照していた（逆向き） | Base（なければ先頭の Variant）が値を持ち、他の Variant が別名で受け継ぐ |
| 部品間の継承 | Changed File Item が List Item の内部の変数（`--item-x`・`--item-y`）を上書きしていた | 定義の `inherits` で List Item / Primary を継承し、余白だけを自身の値にする |
| 子へ渡す見た目 | Accordion Item・Diff Viewer・画面が Container の内部の変数（`--ch-*`）と見出しの要素を指定していた | Container の公開入力（headerBackground・headerGap・headerPadding・headerFontSize）、Accordion Item の公開入力 appearance で渡す |
| 進み具合の棒 | Work Dependency Item が Progress Bar の内部の変数を指定していた | Progress Bar の公開入力（trackWidth・valueWidth） |
| Timeline の行 | Timeline が Tree Item の行の区切り線・面を指定していた | Tree Item の Timeline の属性へ移した |
| 仮置きの値 | `trial.*` の5値（スクロールバーの太さ・ぼかし・面の影・カードの影・浮遊面の影） | 6テーマの型付きの定義（`size.scroll-bar`・`blur.backdrop`・`shadow.surface`・`shadow.card-hover`・`shadow.floating`）。影なしは空の配列、ぼかしなしは 0 |
| 意匠の直書き | 部品の CSS の 0 以外の px の直書き70宣言（値83個） | 2宣言（強制色の代替の線。利用者の設定の色に合わせる線で Token にしない） |
| 利用の記録 | 画面の利用の定義に共通枠の部品を `via` で混ぜ、直接と共通枠の重なりを禁止していた | UI-000021 が自身の利用の定義（11件）を持ち、画面は直接の23件と共通枠への参照を持つ。重なりは両方の経路を残す |

継承の判断：Changed File Item は List Item / Primary の余白を変えるため継承とした。
Commit History Item・Attention Item・Work Tree Item・Work Card は List Item・Tree Item・Container をそのまま置き、属性を変えないため利用とした。
Main Content の Three Pane は Split Pane の Boundary を同じ部品の中で受け継ぐ（従来どおり）。

### 件数

| 項目 | 変更前 | 変更後 |
|---|---|---|
| 展開した Token | 1,266 | 1,364（直書きの Token 化と継承の分） |
| 別の部品への別名 | 0 | 16（Changed File Item → List Item / Primary。ほかに自身の値で外した余白2件） |
| 同じ部品の別の Variant への別名 | 328（21部品） | 353（21部品） |
| 描画に使われない Token | 328 | 0（子の公開入力へ渡す16件は所有者の TSX が渡す） |
| Base から他の Variant への別名 | 30（List Item 18・Tree Item 12） | 0 |
| `trial.*` の参照 | 3属性＋公開役割3件 | 0 |
| 部品の CSS の 0 以外の px の直書き（説明文を除く宣言の数） | 70 | 2 |

### 確認

| 確認 | 結果 |
|---|---|
| 共通設計の試験 | 60件成功（継承・描画の試験 9件を追加） |
| 定義の試験 | 6件成功（直接と共通枠の両経路の試験を追加） |
| 実描画（ヘッドレス Edge・通信なし） | 20件成功。Button の高さは 36/36 → Secondary に 53 → 36/53 → Primary に 61 → 61/53 → Secondary の値を外す → 61/61。狭い幅・粗い入力でも Secondary は Primary の値に従う |
| Changed File Item の実測 | 背景（Default・Hover・Pressed・Selected・SelectedHover・Disabled）・焦点の色・選択の印は List Item / Primary の Token と一致。余白は上下 4px・左右 10px（List Item / Primary は 8px・12px）、最小の高さは 32px で同じ。派生先の値を変えても兄弟と入れ子の List Item は変わらず、継承元の値を変えると派生先に届く |
| 見た目の差 | 全75ページ（部品・方式・画面）× 幅1440・390 × テーマ Default・Holographic の全要素と擬似要素の計算値を変更前と比べ、差0件 |
| Checker | 1,365件で変更前と同じ（新規0件） |
| 閲覧画面の契約試験 | 成功（直接と共通枠の両経路・Select の利用画面1件・Badge の共通枠だけの経路を追加。Button を使う Components は Dialog が外れて 6 → 5） |

### 残る課題

この節の時点の記録である。
強制色の代替の線を除く3項目は、[公開Propsの共通化](#public-props)で処置した。

- 画面（SCR-000021）の `desk.css` に、Main Content・Tabs・Container・Accordion Item の内部を指定する規則が19件残る。各部品の公開入力を足す変更で、画面の見た目の再確認を伴うため別に扱う。
- Accordion Item の構造の CSS が Container の内部の要素を3件指定する（並び・重なりの構造）。Split Button の固定表示のメニューの位置（Popover の内部）を Button の CSS が持つ。
- TSX・描画処理の直書き（Three Pane の境界の幅 20、Popover の位置の計算等）は未対応。
- 強制色（forced-colors）の代替の 2px は利用者の設定の色に合わせる線で、Token にしない。

<a id="app-structure-viewers"></a>
## App Structure・Viewer・Custom の再編

基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、対象資産版も ds.6 のままにした。
試行（Trials）、`Tokens/spacing.css`、Primitive の142件、生成物は手で編集していない。
作業の一時記録は `.crdd-tmp/tmp/appstruct/`（作業ログ `log.md`、計測・画像）。

### 分類と ID

| 変更前 | 変更後 | 理由 |
|---|---|---|
| CMP-000067 Top Bar | CMP-000067 Title Bar（ID を継承、技術キー `Components/TitleBar`、旧見本を転送） | 画面の題・対象・全体の操作を持つ帯で、表す対象は同じ |
| CMP-000068 Side Bar | CMP-000068 Function Bar（ID を継承、旧見本を転送） | 機能の入口の帯で、表す対象は同じ |
| PAT-000006 App Shell | ID を継承。配置と狭幅の切替だけを持つ | 帯の中身は各部品が持つ |
| CMP-000018 Notice | 廃止・移行済み。後継は CMP-000086 Indicator と CMP-000060 | 用途ごとの移行先は定義に記録した。一時通知（Toast）は登録保留、持続する警告の帯（Banner）は未発行 |
| なし | CMP-000085 Expansion Control（Buttons） | 一括の開閉（Primary）と行ごとの開閉の図柄（Item）を一つの部品にし、素材キー expand-all・collapse-all と開閉の向き（right・down）の所有を一つにした。Tree Item・Accordion Item・Board Column・List の節は Item を使う（利用者の判断で、指示書の「行単位の開閉は行に残す」を、状態と処理を行に残す意味に限定した） |
| なし | CMP-000086 Indicator（Layout） | 件数や状態の有無を示す小さな印 |
| なし | CMP-000087 Zoom Control（Buttons） | 縮小・倍率・拡大・全体表示を図や画像の外の1組で操作する |
| Select の OnBand・Inline | Select の Plain（旧見本を転送） | 置き場所の違いだけで Variant を分けない |
| Typography・Media の分類 | Data Display | カタログの分類だけを変え、値の名前は改名しない |

廃止した ID は再利用しない。

### 14件の判断の反映

| 番号 | 処置 | 反映先 | 確認結果 | 未確認 |
|---|---|---|---|---|
| ① Stack の ID 継承 | 維持 | 規則案の識別子の継承、CMP-000061 の定義 | Container は並べる役割を Primary に含むため CMP-000061 を継承。旧 Card・Panel・Scroll Area の廃止記録と転送を維持 | — |
| ② 依存関係の見出し | 是正 | CMP-000084、組立検証 | Milestone・Objective の見出しに Progress Bar（完了／タスク数）。値は利用側が供給し、不明は「未算出」で0%にしない。長い名称・狭幅・折り畳みで見切れなし | — |
| ③ 左205・右203 | 是正・再計測 | 組立検証 `work.js` | 見出しの進み具合で外側の最大スクロールが 200→232 になり、左205・右203 が期待値（指定値と最大の小さい方）と一致。同じ作業の再描画では詳細の位置を保ち、別の作業で先頭へ。はみ出す図（200%・縦方向・横位置120）は折り畳みと再展開・すべて開閉・対象の切替で保持 | 縦方向では図の高さに枠が伸びるため内部の縦スクロールはない（該当なし） |
| ④ Tree Item / Base の行と本文 | 是正 | Tree・Tree Item、組立検証 | 本文は treeitem の外の関連領域（行の名前を持つ region）。tree は行だけを所有（aria-owns）。図の項目の選択・倍率の操作で行の選択・開閉が変わらない。本文に焦点があるまま閉じると行へ戻る | aria-owns の読み上げ（Safari・実際の読み上げ） |
| ⑤ 選べる Card | 是正 | Container、Contracts/pressable.ts | 選べるのは本文だけ。中の Identifier は複写を出さず、中に操作要素があればエラーを出す。Work Card・Dependency Node で確認 | — |
| ⑥ Scroll Bar | 維持・是正 | Scroll Bar、閲覧の catalog.css | 製品の見た目は .system 全域。閲覧ツールの道具（Variations の表・見本の枠）へ漏れていたため、閲覧側で自身の細いバーを指定 | Firefox・Safari、強制配色の実表示 |
| ⑦ 版と履歴 | 是正 | 対象の部品・パターンの定義、規則案、ひな型 | 承認前の同じ版の行を候補の要約1行にまとめ、理由と検証は本記録に残す | — |
| ⑧ 配布用ひな型 | 引継ぎ | CHG 配下のひな型 | 候補側に複合部品の記述観点と領域の行を収録。正式側の既存のステージ済み変更（「Layout／Region」「Relations」）は巻き戻さない | 正式側への切替は承認時 |
| ⑨ 構成部品と配置先 | 是正 | 部品の定義 | Dependency Node に Container・Text、Work Dependency Item に Progress Bar（Tree Item / Base は含めない）、Dependency に Zoom Control | — |
| ⑩ 部位名 | 維持 | 部品の定義、規則案 | 部位名は所有者を含む完全な名前で判定し、一括改名しない | — |
| ⑪ Disabled | 是正 | Contracts/attributes.ts、規則案 | `data-disabled="true"` を共通の判定に追加。`false` や属性なしは無効にしない。装飾の要素の描画だけの `aria-disabled` を撤去 | — |
| ⑫ UI/SPEC の照合値 | 引継ぎ | change.md の未決事項 | 正式値は更新せず、対象 ID・差の理由・再開条件・担当・再照合の方法を記載 | 照合値の更新（下流の担当） |
| ⑬ Work Tree Item | 是正 | CMP-000081 | Primary・Grid・Timeline を自身の Variant にし、親の `.tree-item[data-variant]` への依存を撤去。Grid の値が単体・Timeline へ漏れない | — |
| ⑭ 初期展開 | 是正 | Tree（useTree） | 初回は利用側の指定を優先し、選択の ID が変わったときだけ祖先を開く。手で閉じた枝は同じ選択の再描画で開かない | — |

### 利用者の指摘と判断（作業中）

| 指摘・判断 | 処置 |
|---|---|
| 子ページの Variations の上に内容の切替が残る | Variations の内容の切替を撤去し、内容の場面は Preview だけで切り替える |
| Breadcrumb が表示幅で畳まれない | 置き場所が grid・flex でも内容の幅で広がらないようにした。1200px は全表示、720px は中間2つ、390・320px は祖先すべてを畳む |
| App Structure の各ページの表示幅 | 自動・1200・720・390・320px ではみ出し・横スクロール0。Title Bar の場面に長い名前、Filter Bar の見出しと件数の折返しを是正 |
| Form Field・Date Field の Preview のボタン | 確かめ用の「確認」と「確定」「取消」を撤去（確定・取消は置き場所のフォームが持つ）。Radio Group の候補を外すボタンは残す |
| 入力欄の幅 | 置き場所が決める。Preview は最大 360px（Form Group は 480px）の枠に置く |

### 再現手順

1. Visual Design の各部品のページを開き、Preview の表示幅を既定値（Desktop Wide〜Mobile Compact）と Custom（幅 720・320 を数値で指定）に切り替える。
   上の「App Structure の各ページの表示幅」の行は、表示幅を既定値へ切り替える前（自動・1200・720・390・320px）に測った記録である。
2. 組立検証 `99_Roadmap/Changes/CHG-000083/ui-review/assembly/work.html?scene=graph&theme=lagoon` を 1440×900 で開き、外側の欄 `.frame-graph` を 205、詳細の欄 `.frame-detail` を 203 にスクロールしてから、同じ作業と別の作業（TSK-000202）を選ぶ。
3. 同じ画面で図を 200%・縦方向にして横に動かし、行の開閉・すべて開閉・対象の切替のあとに倍率・向き・位置を確かめる。
4. 計測の台本：`.crdd-tmp/tmp/appstruct/w7/scroll.cjs`・`restore.cjs`、`.crdd-tmp/tmp/appstruct/scn/wdi.cjs`・`widths.cjs`。

### 人の判断を待つもの

系列の色の3色の差、Markdown の解析を外部のものへ置き換えるか、Markdown の H1 の 20px への正規化（D は 22px）、Mermaid の描画範囲、Avatar の Filled、通知の受け先（Toast・Banner）、Title Bar の狭幅のメニュー8項目、Filter Bar の置き場所を部品の属性にするか、Execution Monitor の幅（340px、D は 402px）・0件の文言・開いた起点の見た目・Progress Bar の見出しを常に出すか。

### 作業中の追加の判断（2026-12-26）

| 指摘・判断 | 処置 | D との差 |
|---|---|---|
| 行・見出しに組み込む図柄の大きさ | Link・Identifier だけ 16px（XSmall）、他は 20px（Small）にそろえた（人の判断） | D の 16px の図柄は 20px になる |
| Changed File Item の増減の文字色 | 差分の表示（Diff）の追加・削除の色に合わせた | なし |
| Work Dependency Item の列 | 状態・進み具合（題なし）・値・注意の順に固定の幅の列にし、行ごとの列のずれを解消した。Milestone も状態を持ち、件数は「目標」で数える | 列の幅を固定した |
| Execution Monitor の Variations | 吹き出しが見本の枠を突き抜けていたため、見本の枠の中で右端へ寄せた | なし |
| Icon Button の Navigation の外寸 | 他の Icon Button と同じく図柄 20px と自身の余白 12px で 44×44 の正方形にした（人の判断）。画面の高さでは変えない | D は画面の高さに応じて 31〜46px の高さ |
| Navigation の現在地の縦の印 | D と同じく、ボタンの外側の先頭（帯の端）に置いた。外へ出す距離 6px は Token（`space.nav-marker-offset`） | なし（責務の整理で内側へ移していたものを戻した） |

<a id="workbench-frame"></a>
### Application の Variant と Workbench の共通枠の責務（2026-12-26）

利用者の追加の指示で、Application の Variant の責務と、UI-000021 の共通枠と SCR-000021 の分担を決めた。
人の正式承認前で、定義版は据え置き、変更履歴に「（候補）」の行を足した。

| 階層 | 持つもの | 利用側が決めるもの |
|---|---|---|
| PAT-000006 Application / Base | 上・横の帯と主領域の配置、主領域の余白、狭い幅での切替 | 各帯の中身、狭い幅の判定 |
| PAT-000006 Application / Workbench | Base の配置と余白を使い、Title Bar・Function Bar・ロゴ・狭い幅の機能メニューを組み立てる | 各バーの中身、機能の一覧・現在地・可否・選択の処理、本人の入口、狭い幅の判定、主領域の中身 |
| UI-000021 共通枠（`CrddWorkbench`） | 対象の選択（リポジトリ・作業領域・種別）、外観、共通の狭い幅の判定、実行モニター、機能・管理・本人の入口、別タブの共通の条件、未保存の離脱の確認の連携 | なし（SCR からは current と children だけを受ける） |
| SCR-000021 ソース管理 | Page Header・条件・各表示の領域、コミット・ファイルの選択・絞り込み・差分・下書き・ペインの表示・確認 | — |

**処置**

| 対象 | 処置 |
|---|---|
| Application の型 | Base（titleBar・functionBar）と Workbench（titleBarContent・functionBarContent）を判別共用体に分け、矛盾する組合せを型の検査で拒む。同じ関数で Variant を選び、継承や別の PAT にしない |
| Workbench の組立 | 広い幅の Function Bar と狭い幅の Title Bar のメニューを同じ一覧から作る。管理・本人の入口も狭い幅のメニューに残す。ロゴは現在のブランドで、狭い幅では Function Bar ごと外す（Title Bar へ移さない） |
| 余白 | 主領域の余白は従来の Base の値を Workbench が別名で参照する仕組みのまま。配置の格子も同じ要素を使い、複製しない |
| UI-000021 | `CrddWorkbench({current,children})` と `useWorkbench`・`useLeaveGuard` を持つ。ブランド・外観の初期化、閲覧画面への未保存の通知と単独表示の離脱の保護、実行モニターの見本データ（`sample.ts`、URL の data から決める）を画面から移した |
| SCR-000021 | `screen.tsx` は `<CrddWorkbench current="git"><SourceControlContent/></CrddWorkbench>` だけを描く。本文は `useWorkbench` で狭い幅・作業領域・別タブを読み、未保存の判定を `useLeaveGuard` で渡す。モデルから実行の行、操作から detach、本文の入力から外観を外した |
| 作業領域の変更 | 共通枠が受け、画面に未保存があれば画面の確認を出す。取消では対象・入力・選択を保ち、続ける場合は入力を破棄してから変更する。変更が成立した後に画面が表示を両方の領域から始め直す（初回と幅の切替では選択・入力を消さない） |
| 共通枠の操作の結果 | 見本で未接続の行き先などの通知は、共通枠が `useWorkbench` の notice で渡し、画面は自分の操作の結果と同じ状態行に新しい順で示す（変更前と同じ位置）。途中で共通枠の右下に出した通知は、コミットの操作に重なったため撤去した |
| 狭い幅の機能メニュー | 本人の入口（プロフィール）を加えた。trial.27 の狭い幅のメニューにもあり、変更前の画面で欠けていたものを戻した。見出し（機能を選択）と閉じるボタンを持つ trial.27 の形と、現在地に印を付ける Title Bar のメニューの形の差は、変更前から残る |
| 利用の数え方 | Title Bar・Function Bar は Application の構成部品として数え、共通枠経由の一覧から外した（二重に数えない）。Application の構成部品に Icon Button（本人の入口）を加えた |

**確かめたこと**

| 確認 | 結果 |
|---|---|
| 型・生成・試験 | Design_System と Definitions の型検査・生成が成功。試験は Design_System 49件、Definitions 5件が成功 |
| SCR の受け渡し | 画面が共通枠へ渡す属性が current だけであることを Definitions の試験で確かめる |
| 実ブラウザー（SCR） | 1440→390→1440 で一覧・現在地・下書き・選択が残る。狭い幅のメニューに機能・管理・本人の入口が並び、現在地が付く。作業領域の変更は下書きがあると確認を出し、取消で対象と下書きを保ち、続けると破棄して変わる。外観の切替、別タブの URL（ブランド・見本データ・表示・外観・表示中の表示）、本人の入口、実行モニターの5状態、5つの表示、単独表示の離脱の保護、機能の遷移の確認。ブラウザーのエラー0 |
| 単純な本文 | ソース管理ではない最小の本文（作業用の一時領域の見本）で、current だけから機能名・現在地・主領域の名前が決まり、狭い幅・外観・作業領域の確認が働く |
| 回帰 | 1440 の作業ツリーの撮影は変更前と画素まで一致。390 のコミット履歴も同じ内容 |

<a id="patterns-overlay"></a>
### Patterns の再分類と Overlay の移管（2026-12-26）

独立レビュー・文書監査・不足影響監査（W10）の後に、利用者の判断 D1〜D15 で Patterns を二つにし、Overlay を Components へ移した。
定義版は据え置き、変更履歴に「（候補）」の行を足した。

| 判断 | 処置 |
|---|---|
| D1 Patterns の目次 | Application と Main Content の二つにし、各ページに Variant を並べた |
| D2 Application | PAT-000006 の ID を継承し、名称を App Shell から Application、技術キーを `Patterns/Application` に変えた。Variant は Base・Workbench |
| D3 Main Content | PAT-000015 を Main Content とし、Variant を Base・SinglePane・SplitPane・ThreePane にした。PAT-000009・010・011 は廃止・移行済み（後継 PAT-000015 の各 Variant） |
| D4 Overlay | Dialog・Popover・Tooltip を CMP-000088〜090（分類 Overlay）として発行し、PAT-000012・013・014 を廃止・移行済みにした。旧 CMP-000020・030・033 の ID は再利用しない |
| D5 Token の名前 | 種類に合わせて改めた（[移行対応表](semantic-token-migration.md#structure-d2-d5)） |
| D6 参照の向き | CMP→CMP、PAT→CMP、UI・SCR→PAT・CMP だけを許し、CMP→PAT・UI・SCR と PAT→他の PAT を禁じた。実装の参照（Design_System の `dependency.test.mjs`）と構成部品・UI・SCR の参照（Definitions の `registry.test.mjs`）を試験にした。違反0件 |
| D7 URL | 転送ページを作らず、現行の参照と過去記録のリンクの行き先を書き換えた（過去記録は href だけ） |
| D8 Preview の表示幅 | 閲覧画面の既定の幅8件と Custom にした。変えるのは見本の枠の幅だけで、メディアクエリと高さは変わらないことを画面に示した。一致は `responsive.test.mjs` で確かめる |
| D9 Tabs | Primary は tablist・tab・tabpanel（aria-controls、←→・Home・End）、Anchor は nav のまま。全利用側（見本・Main Content の狭い幅・SCR-000021 の表示と履歴の切替）でパネルとの対応を実ブラウザーで確かめた |
| D10 共通枠の部品 | 画面の直接の利用と分け、「UI-000021 の共通枠経由」として usage.json・閲覧画面・試験で数える |
| D11 書き出す名前 | SinglePane・SplitPane・ThreePane・useSplitPane・Application にし、旧名の別名（SplitView・Filtering・Progress・SplitToggleButton）を撤去した |
| D12 確認の仕組み | useUnsavedChanges・useDestructiveAction を共通設計から外し、SCR-000021 の `confirm.tsx` へ移した。共通設計の見本は見本専用の `dialogs.tsx` を使う |
| D13 改名 | TabsAnchor（旧 SectionNav）、ListMultiSelection（旧 MultiSelection）、TextCount（旧 Count、Components/Text へ）。ToggleButton は `Button behavior="Toggle"` にした |
| D14 Main Content / Base | 見出し（Page Header、固定）・画面全体の条件（Filter Bar、任意）・本文の3つの領域を持つ MainContent を加え、構成部品に CMP-000069・070 を加えた |
| D15 Overlay の Variations | 表示・内容・起点の軸を撤去した。Dialog の `full` は Execution Monitor が使うため残した |

Patterns の Variations は、部品と同じく行を Variant にした（Application は切替のボタン、Main Content は Base だけの表示だったものを改めた）。
規則案（[25_UI.md](25_UI.md)）のパターンの分類・Variant・転送・参照の向き・Preview の表示幅と、ひな型の PAT・CMP の定義を合わせて改めた。
既存の転送ページ（約18件）の削除と、CMP-000004・018・033・042・057・061・062・065・067・068 の「旧見本は転送する」の文の書き換えは、利用者の判断を待つ。
その後、利用者の判断（2026-12-26）で転送ページ18件を削除し、上記の定義の文を「公開前のため転送ページは置かず、参照は後継へ書き換えた」に改めた。
過去記録（本書の Primitive 対応表）の旧見本へのリンク11件は、行き先だけを後継の見本へ書き換えた（D7）。

<a id="main-content-responsive"></a>
### Main Content の再編とレスポンシブ設計

基準：D案 trial.27（観察だけに使い、切替の幅の値は引き継がない）。
状態：作業ツリーの設計候補、人の正式承認前。
正式の規則への切替、製品への実装はしていない。

**派生の構成**

| PAT | 派生元 | 受け継ぐもの | 変えたもの |
|---|---|---|---|
| PAT-000015 Main Content / Base（新規） | なし | — | 主領域の分け方の基本と、狭い幅の3つの方法（Tabs・DrillDown・Stack）、幅を変えても状態を保つこと |
| PAT-000009 Single Pane View | PAT-000015 | 主領域の決まり | 領域を一つにし、狭い幅でも見せ方を変えない |
| PAT-000010 Split View | PAT-000015 | 狭い幅の3つの方法 | 領域を二つに分け、境界の分割部品を持つ。一覧と詳細の連動（旧 PAT-000003）を組み合わせる |
| PAT-000011 Three Pane View | PAT-000010 | 分割部品と DrillDown | 領域を三つにし、狭い幅は DrillDown を二段重ねる |

番号は付け直さず、名前も機械的に揃えていない（人の判断で「Base」を使う）。

**他の方式との重なりの確認**

| 方式・部品 | 関係 | 処置 |
|---|---|---|
| App Shell（PAT-000006） | 共通枠の配置。主領域の中は持たない | 重ならない。Application / Workbench にあたる位置づけを定義に記した |
| 一覧と詳細（旧 PAT-000003 → PAT-000010・011） | 内容の連動（`useMasterDetail`） | Split View と組み合わせて使う。Main Content には重ねない |
| 絞り込み（旧 PAT-000002 → CMP-000070 Filter Bar） | 領域の中の部品 | 重ならない |
| 複数選択（旧 PAT-000001 → CMP-000046） | 領域の中の部品 | 重ならない |
| 差分の連続閲覧（旧 PAT-000005 → CMP-000073） | 領域の中の部品 | 重ならない。狭い幅の扱いはレスポンシブ設計の例に記した |
| 日程（旧 PAT-000008 → CMP-000053・054） | 領域の中の部品 | 重ならない。狭い幅の扱いはレスポンシブ設計の例に記した |
| 未保存の入力・破棄の確認（旧 PAT-000004・007 → PAT-000012） | 一時的に重ねる表示 | 重ならない。DrillDown の「戻る」でも領域を作り直さないため入力は残る |
| Dialog・Popover・Tooltip（PAT-000012〜014） | 一時的に重ねる表示 | 重ならない |

**表示幅の既定値（Viewer）**

- 既定値は8つ（Desktop Wide 1920×1080、Desktop 1440×900（既定）、Laptop 1280×640、Tablet Landscape 1024×768、Tablet Portrait 768×1024、Mobile Large 430×932、Mobile 390×844、Mobile Compact 360×800）と Custom（幅 320〜3840・高さ 320〜2160 を数値で指定）。
- 旧 URL の `width=720` は Custom 720×900、既定値と同じ数値の幅は既定値へ読み替える。
- 表示幅と倍率は別に変える。
  比較の軸は Desktop と Mobile。
- 既定値の表は閲覧画面（`04_UI/Assets/Viewer/Scripts/docs.js`）を正本とし、レスポンシブ設計の表との一致を試験（`responsive.test.mjs`）で確かめる。
  この試験で Desktop の確かめる目的の文言の不一致を見つけ、閲覧画面の側を表に合わせた。
- 閲覧画面の操作（表示幅・倍率の選択）をデザインシステムの部品の見た目へ合わせることは未実施。

**レスポンシブ設計（Guidelines）**

`04_UI/Design_System/Guidelines/responsive.html` を追加した。
用語と単位、確かめる表示幅、狭い幅の方法と実物3つ、方式ごとの対応、切替の部品、内容ごとの例（表・ツリー・ボード・日程・依存の図・差分）、状態を保つこと、確かめ方（機械と目視）を載せた。
画面構成のページの狭い幅の文はこのページへ寄せた。

**製品の共通枠と画面**

- 共通枠を UI-000021 の部品（`04_UI/Definitions/UI-000021/workbench.tsx`）にし、SCR-000021 はそれを使って主領域だけを定義する形に組み直した。
  見た目は 1440・390 で組み直す前と同じで、横スクロールとブラウザーのエラーはない。
- 画面の登録の照合（`registry.test.mjs`）は、共通枠の部品の中で使う部品を画面の利用に含めて数える。
- 画面ごとの方式と狭い幅の方法は [UI-000021](../../../../04_UI/Definitions/UI-000021/ui_definition.md#main-content) に引き渡した。
  コミット履歴は Three Pane View の DrillDown を二段重ねる方針で、D の Tabs による切替との差として記録した（見本は変えていない）。

**検証（2026-12-26、作業ツリー）**

| 確認 | 結果 |
|---|---|
| 型・構築・試験 | Design System：型検査・構築のエラー0、試験47件成功。Definitions：型検査・構築のエラー0、試験4件成功 |
| 閲覧画面の契約試験 | `Viewer: OK`。Button を使う Patterns の件数の期待値を 1 から 2 へ更新した（Main Content / Base の「戻る」） |
| Checker | 1365件で、作業前と同じ件数。差は UI/SPEC の照合値の指紋だけ（⑫で引き継いだもの） |
| 狭い幅の方法 | Tabs・DrillDown・Stack の表示と切替、一覧の選択とメモが幅や方法の切替で残ること、Three Pane View の履歴→変更→差分と一段ずつ戻ること |
| 表示幅 | 既定値8つの順序、Custom の数値欄（720×900 の適用、範囲外の拒否）、旧 URL の読み替え |
| Navigation | 1440×900・1280×640・1024×768 で 44×44、現在地の印は帯の端（ボタンの外 6px）。はみ出しなし |
| 比較撮影 | 6テーマ×1440、1200・390（Default）で D・SCR・組立検証・各部品の108枚。横スクロール0（前回の撮影で残った組立検証の依存の図の 390px も0）。写真は `.crdd-tmp/tmp/appstruct/cap/after4` |
| 追加の撮影 | レスポンシブ設計・Main Content と各方式のページ、SCR の 360px と 200% 相当（CSS 720×450、倍率2、実ブラウザーの描画）。横スクロール0、ブラウザーのエラー0。写真は `.crdd-tmp/tmp/appstruct/cap/p4` |
| 改行コード・原本 | 変更したテキストに CR なし。試行の原本と `Tokens/spacing.css` は作業ツリーで変更なし |
| インデックス | 作業の開始時点で、利用者が第3段階と第4段階前半の成果をステージ済みだった。この作業ではステージしておらず、第4段階の編集は未ステージに残る |

未実施：実際の Edge の拡大操作（ブラウザーの表示倍率メニュー）による 200%、待機の印のコントラストの計測。

**人の判断を待つもの（追加）**

| 対象 | 今の状態 |
|---|---|
| Application / Base に何を持たせるか | 未決。PAT-000006 を Application / Workbench として扱う（2026-12-26 の利用者の指示で責務を決めた。[処置](#workbench-frame)。内容は未承認） |
| Milestone の状態の定義 | 契約に実行状態がなく、検証画面の「計画中」は定義がない |
| 子の判断待ちと Objective の状態の関係 | 未決 |
| 状態の表示名の不ぞろい（進行中・実行中） | 未決 |
| 360px での Title Bar の名前の省略 | 残る（D と同じ） |
| 閲覧画面の操作のデザインシステムへの追従 | 未実施 |
| コミット履歴の狭い幅（DrillDown の二段重ね） | SCR の実装は D と同じ Tabs のまま。切り替えるかは画面の改版で判断する |

<a id="layout-redesign"></a>
## Layout の再編と既存の部品の移行

基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、対象資産版も ds.6 のままにした。
試行（Trials）、`Tokens/spacing.css`、Primitive の142件、生成物は手で編集していない（試行と spacing.css は変更前のインデックスと一致）。

### 分類と ID

| 変更前 | 変更後 | 理由 |
|---|---|---|
| CMP-000061 Stack | CMP-000061 Container（ID を継承、技術キーを `Components/Container` に変更） | 並べる器を一般化した。表す対象（内容を並べ・まとめる器）は同じ |
| CMP-000062 Card | 廃止・移行済み。後継は CMP-000061 の Card | 情報のまとまりを Container の Variant にした |
| CMP-000004 Panel | 廃止・移行済み。後継は CMP-000061 の Panel | 作業領域を Container の Variant にした |
| CMP-000065 Scroll Area | 廃止・移行済み。後継は CMP-000061（Scroll）と CMP-000083 | スクロールの範囲と位置は Container、見た目は Scroll Bar に分けた |
| なし | CMP-000083 Scroll Bar（Layout） | スクロールの見た目を独立して変更・検証する |
| CMP-000063 Divider、CMP-000064 Splitter | ID を継承。Horizontal・Vertical | 向きを Variant にした |
| CMP-000066 Accordion、CMP-000012 Accordion Item | ID を継承し Collections へ移す | 項目を並べ開閉する集合のため |
| CMP-000049 Tree Item | ID を継承。Base を追加 | 行の中を利用側が組み立てる一般の行 |
| なし | CMP-000084 Work Dependency Item（Custom） | 依存関係の表示のまとまり（Milestone・Objective）の見出し |
| CMP-000082 Work Card | ID を継承。Container の Card（Selectable）へ移行 | 選択の面を Container が持つ |

廃止した ID は再利用しない。
旧見本の URL（Stack・Card・Panel・Scroll Area）は Container の見本へ転送する。
Container が Stack の ID を継承する読み方は、規則案の識別子の継承の「同じ設計対象の汎用化（従来の表現を Variant として含む場合）」に従う。
この読み方は人が判断した（[App Structure・Viewer・Custom の再編](#app-structure-viewers)の①）。

### 移行の記録

| 利用側 | 処置 | 内容・理由 |
|---|---|---|
| Work Card | 移行 | Container の Card（Selectable）。選択は親（Board の利用側）が持つ |
| Diff Viewer | 移行 | 外枠は Container の Panel。ファイルの見出しは Accordion Item。表示の切替と移動の行は見出し（固定）に置き、差分だけをスクロールする |
| SCR-000021 作業ツリー | 移行 | 旧 Panel の Joined（ステージ済み・未ステージ）を Panel の中の Accordion Item 2つと Horizontal の Splitter にした。上下は 50:50 から始まり、それぞれ独立してスクロールする |
| SCR-000021 コミット詳細 | 移行 | 旧 Disclosure を Accordion Item にした |
| SCR-000021 その他の欄 | 移行 | 旧 Panel の Flat を Container の Panel にした。文字の欄（パターン・サブモジュールの詳細）は段落の余白で間隔を取る |
| Board・Board Column | 移行（間接） | 項目は Work Card。列の器は変更なし |
| Tree Grid・Timeline | 変更なし | 行は Tree Item の Grid・Timeline。Layout の部品を使わない |
| Dependency | 変更 | 位置・倍率・向きを利用側の記憶（安定した ID）から戻す |
| 依存関係の表示（組立検証） | 移行 | Tree（Base）で Milestone ＞ Objective の見出しを置き、開いた Objective の行の下に Dependency を置く |
| Split View・Three Pane View | 移行 | Splitter の新しい入力（値の通知・長さの受取り）にした。比率は利用側が持つ |
| Tabs・Popover・Dialog | 変更なし | Layout の部品を使わない。Tabs は契約試験（横のスクロール・位置の追従）が通過 |
| 閲覧画面（統合・単独） | 移行 | Preview・Variations・Token・関連を新しい部品に合わせた |
| Markdown Viewer の `details` | 残す | 文書の内容から生成するため部品にしない。基礎の `summary` の指定を残す |
| `.grow`（共通の伸びる余白） | 残す | 帯（Top Bar・Page Header・App Shell）が自身の配置に使う。撤去の条件：帯を Container へ移すとき |
| Viewer の列の幅の調整（semantic-book） | 残す | 閲覧ツール自身の表示で、製品の部品ではない |
| SCR-000021 の見出し・下部のスクロールと `--ch-x` の上書き（desk.css） | 残す | コミット詳細の見出しを D に合わせて詰め、長い下部（コミットの入力）を枠の中でスクロールさせるため。規則案の「見出しと下部は固定」と異なる。撤去の条件：Container に見出し・下部の高さの上限と左右の余白を受け取る入口を足すとき |
| SCR-000021 の順序による位置の復元（desk.tsx） | 残す | スクロールする本文を並び順で保存・復元している。安定した ID（`memory`・`scrollId`）は使っていない。撤去の条件：画面の各欄へ `scrollId` を与えるとき |
| 組立検証の手組みの枠と Dependency の上書き（work.css・work.js） | 残す | 組立の記録用の枠（角丸を直接書く）と、図の欄で Dependency の最大の高さを外す指定。比較の条件に影響する。撤去の条件：組立を Container の Panel で組み直すとき |
| 撤去したもの | 撤去 | Stack・Card・Panel・Scroll Area の実装と定義、旧 Panel・Disclosure の基礎の CSS、共通の効果に直接書いていたスクロールバーの指定（Scroll Bar の CSS へ移した）、Accordion Item の旧名の別名 `Disclosure`、旧 Panel の Joined だけが使っていた寸法 `space.joined-y`（意味の Token ではないため件数は変わらない）、Splitter のドラッグ中の印（どの指定も使っていなかった） |

### 値と Token

間隔の段階を Base に追加した（`Semantic/Base/Spacing/L1..L9/Size` ＝ 2・4・6・8・10・12・14・16・20px）。
0 は Token を持たず、構造の既定値で表す。
Panel・Accordion Item・Diff Viewer の見出しの左右の余白は、旧 Panel と同じ `space.panel-x`（16px、狭い幅で12px）を使う。
L8 の一律の値にすると、390px で見出しの絞り込みが次の行へ落ちたため、旧の値に戻した。

| 対象 | 変更前 | 変更後 |
|---|---|---|
| 意味の Token（`Semantic/`） | 1,186件 | 1,255件（追加135件、撤去66件） |
| Base の役割 | 57件 | 66件（Spacing 9件） |
| 追加の主な所有者 | — | Container 45、Splitter 18、Accordion Item 16、Tree Item 15、Scroll Bar 12、Diff Viewer 11、Work Dependency Item 5、Divider 4 |
| 撤去の主な所有者 | Panel 29、Card 18、Scroll Area 7、Accordion Item 5、Splitter 4、Divider 2、Stack 1 | — |

変更前の数は前回の記録（1,186件）による。
比較に使った前回末の生成物の写しは1,182件で、その後の前回の是正（Work Tree Item・Timeline の4件）を含まない。
Primitive の142件は変えていない。

部品の Token の旧新対応（撤去66件の行き先）は次のとおり。
追加の一覧は `Generated/semantic.tokens.json` との差で再現できる。

| 撤去した Token（件数） | 行き先 |
|---|---|
| `Panel/Primary/*`（17）、`Panel/Flat/*`（5）、`Panel/Joined/*`（2）、`Panel/Stacked/*`（5） | `Container/Panel/*`。境界の線は Divider（`Divider/Horizontal/Line/*`）、見出しの選択件数は `Container/Panel/SelectionCount/*`。Joined の見出しは `AccordionItem/Primary/Header*`、Stacked の絞り込みの余白は Panel の本文の余白へ。Border/Style は構造（solid）にした |
| `Card/Primary/*`（18） | `Container/Card/*`。Container/Padding は `Container/Card/Content/Padding*`。Pressed と Disabled の不透明度を追加 |
| `ScrollArea/Primary/*`（7） | `ScrollBar/Vertical/*`・`ScrollBar/Horizontal/*`。Pressed を追加。FocusRing は Container の本文（Panel の `FocusRing`）へ |
| `AccordionItem/Primary/Container/Padding*`、`HeaderBackground/Color/Default`・`Expanded`、`HeaderText/Color`（5） | `AccordionItem/Primary/Header/*`、状態を持たない `HeaderBackground/Color`、`HeaderText/Color/Default`・`Disabled` |
| `Splitter/Primary/Grip/*`（4） | `Splitter/Horizontal/Grip/*`・`Splitter/Vertical/Grip/*`。占める太さ・押せる範囲・焦点・Pressed を追加 |
| `Divider/Primary/Background/Color`・`Divider/Vertical/Background/Color`（2） | `Divider/Horizontal/Line/*`・`Divider/Vertical/Line/*`（色と幅） |
| `Stack/Primary/Container/Gap`（1） | `Container/Primary/Content/Gap` |

### D との比較

同じデータ・幅・状態で、変更前・変更後・D を並べた（1440×900、1200、390px、標準と6テーマ）。
D 自身の画面は変更前と全件一致した。

| 対象 | 結果 | 区分 |
|---|---|---|
| 作業ツリーの高さ・余白・各区分のスクロール | 一致 | — |
| Accordion Item の図柄 | 左端から右端へ（閉じて右・開いて下） | 意図的な変更（指示） |
| コミット詳細の見出しの地色 | D の薄い地色を持たず、Divider で境界を示す | 意図的な正規化（画面ごとに背景を上書きしない） |
| 差分のファイル見出し・移動の行 | 高さ29.4px（変更前約29px）、境界と差分の開始は ±2px | 一致（許容差） |
| パターン・サブモジュールの詳細の左右の余白 | D は余白なし（文字が枠に接する）、変更後は Panel の既定 | 原本の不具合是正候補 |
| Splitter の上下の境界 | 占める高さは D と同じ10px、押せる範囲は前後へ広げて20px（隣の見出しより前に置く）、つまみ 48×4 | 意図的な正規化（D は54） |
| 依存関係の表示の道具（向き・倍率・全体・選択へ） | D は全体で一つ、変更後は Objective の図ごと | 意図的な変更（図ごとの位置・倍率を保つ） |
| 依存関係の表示の見出し | D は帯の地色と進捗の棒を持つ。変更後は Tree Item Base の行の面と Work Dependency Item の件数・状態・判断待ち | 進捗の棒は解消（Progress Bar を再利用。[反映](#app-structure-viewers)の②）。帯の地色は持たず Tree Item Base の行の面を維持する（人の判断） |
| 依存の図の選択中の面 | 変更後は明るい塗り、D は暗い青 | 既存の差（今回の変更外。Dependency Node の定義は変えていない） |

### 操作の確認

| 観点 | 結果 |
|---|---|
| Splitter（作業ツリーの上下） | 矢印で2ずつ、Home で最小25、End で最大75。ドラッグ中の Esc で元の値に戻る。最小・最大を超えるドラッグは止まる |
| Splitter（左右・三区分） | 各境界が隣の領域の最小を守る（一つ目を最大にすると二つ目の最大が縮む）。ドラッグの取消で元に戻る |
| 上下の区分の独立したスクロール | ステージ済み・未ステージの本文がそれぞれスクロールする |
| 依存関係の表示（1440×900、Deep Lagoon、分割表示） | T-184 で外側の欄 200・詳細 203。T-202 を選ぶと 200・0、描き直し後・再選択後も同じ |
| 閉じた見出しの選択の印 | T-202 を選んで Objective を閉じると、その行に印が残る。Milestone を閉じても残る |
| 図の倍率の復元 | Objective の図を140%にして Milestone を閉じて開くと140%に戻る |
| スクロールバーの指定の範囲 | 生成した CSS のスクロールバーの指定はすべて `.system` の中。閲覧画面の枠・入力欄へ及ばない。擬似要素を描けない環境の標準の指定・角の透明・強制配色も生成物に含まれる（監査の是正の後。試験で確認） |

依存関係の表示の「左 205・右 203」は、外側の欄（`.frame-graph`）と詳細の欄（`.frame-detail`）の縦のスクロール位置と解釈した。
この組立では外側の欄の最大が200のため、205の指定は200で止まる。
各図の内側のスクロールは0のまま（図が欄に収まるため、位置の復元は測れていない）。
左右の意味の解釈は人の確認を待つ。

### 検証

| 検証 | 結果 |
|---|---|
| 型・構築・試験 | Design System：型検査・構築・試験31件が成功（監査の是正後は試験を加えて33件）。Definitions：型検査・構築・試験4件が成功 |
| 閲覧画面の契約試験 | 成功（`Viewer: OK`）。Accordion から一括のボタンを外したため、展開・折り畳みの図柄の参照先の期待を Diff Viewer に変えた |
| Checker | 1,365件で着手時と同じ。UI/SPEC の照合値の既存の指摘は、定義の変更に伴い値だけが変わった。正式な照合値（`05_SPEC/06_UI_SPEC_Correspondence.md`）の更新は今回の範囲外で、既存の[後続](../change.md#未決事項)に従う |
| 撮影 | 91枚、例外0、ページの横のはみ出し0 |
| 実 Edge の200% | 16ページ（検証画面5場面、組立1、部品10）でページの横のはみ出し0、ボタンと件数の切れ0 |
| 390px | 作業ツリーの見出しは操作を次の行へ回し、件数を折り返さない。サブモジュールの絞り込みは1行に収まる |
| 改行・インデックス | 変更したファイルは LF。インデックスは着手時と同じ（ステージ・コミットなし） |

### 是正の記録（比較で見つけたもの）

| 見つけたこと | 是正 |
|---|---|
| コミット詳細と範囲・操作が1行に詰まった | Diff Viewer の見出しを折り返す並びに戻し、詳細を全幅の段にした |
| ファイル見出しの名前の開始が8px | 見出しの左右の余白を旧 Panel と同じにした |
| 表示の切替と移動の行の間に線が増えた | 移動の行を見出しの中へ戻した |
| 詳細の欄の段落の間隔が約2倍 | 文字の欄の中を通常のブロックの並びにして、余白を重ねる |
| 依存の図が途中で切れた | 凡例を伸ばさず、縦の余白を図の欄へ渡した |
| 390px で件数が1文字ずつ折り返した | 見出しを折り返し、件数を折り返さない |
| 390px で絞り込みが次の行へ落ちた | 見出しの左右の余白を狭い幅で12pxにした |
| 旧 Panel の見出しの選択件数の指定がなくなった | Container の Panel と Accordion Item へ移した |

### 未確認・残る範囲

- 読み上げ、実機のタッチは未確認である。
- Scroll Bar の Hover・Pressed はブラウザーが描くため、Variations は Token の値で描いた見本である（表の近くに記した）。
- 依存の図の位置の復元は、図が欄に収まるため測れていない。
- 独立レビューと監査の結果と是正は下の「監査の是正」に記録する。

### 残る差と後続

| 項目 | 扱い | 担当・契機 |
|---|---|---|
| Container が Stack の ID を継承する読み方 | 規則案の汎用化として継承した | 人が判断した（[反映](#app-structure-viewers)の①） |
| 依存関係の表示の見出しに進捗の棒・帯の地色を持たせるか | 今は持たない（D との差） | 人が判断した（[反映](#app-structure-viewers)の②） |
| 「左 205・右 203」を外側の欄と詳細の欄の縦の位置と読むこと | 上の操作の確認の解釈 | 人が判断した（[反映](#app-structure-viewers)の③） |
| Base の行の下の内容（依存の図の操作）を行（treeitem）の外へ出す構造 | 今は読み上げ名だけを見出しの行にした。図の操作は行の中に入れ子のまま残る | 人が判断した（[反映](#app-structure-viewers)の④） |
| 選べる Card に見出し・下部・スクロールを許す構造 | 今は型で禁じる | 人が判断した（[反映](#app-structure-viewers)の⑤） |
| Scroll Bar の見た目を `.system` 全域にするか、Container の本文だけにするか | 今は全域 | 人が判断した（[反映](#app-structure-viewers)の⑥） |
| 版を変えない見直しを定義の変更履歴に残すか | 今は残す（経緯は CHG と確認結果にもある） | 人が判断した（[反映](#app-structure-viewers)の⑦） |
| 配布用のひな型（`template/04_UI`）を今変えるか | 指示に従い契約の行を足した。規則案のひな型にも同じ記入例を置いた | 人が判断した（[反映](#app-structure-viewers)の⑧） |
| 構成部品の規則が「置かれる親」を含むか | 今は含めない（Work Dependency Item から Tree Item を外した） | 人が判断した（[反映](#app-structure-viewers)の⑨） |
| 部位名 Stack（Board Column）・Disclosure（Tree Item）と部品名 Container の重なり | 改名しない | 人が判断した（[反映](#app-structure-viewers)の⑩） |
| Work Tree Item が Tree Grid の中だけで持つ値の付け方 | 今回は扱っていない（Layout の部品の外） | 人が判断した（[反映](#app-structure-viewers)の⑬） |
| UI/SPEC の照合値の更新を担う既存の後続（[未決事項](../change.md#未決事項)）の担当の位置付け | 今回は扱わない | 人が判断した（[反映](#app-structure-viewers)の⑫） |
| 前回の判断①〜④（名称の幅、Dependency の向きの切替と選択への移動、ID の継承、汎用部品の見本）の実装 | 人の判断済み（[前回の記録](#work-views-redesign)）。今回の独立レビューで実装との一致を再確認した | — |
| role のない要素（Base の行の部分、Icon 方式の見出しの名前）の `aria-disabled` | 生成した状態の規則が無効を `aria-disabled` で判定するため残す。判定に別の印（`data-disabled`）を加える案は共通の規則に及ぶ | 人が判断した（[反映](#app-structure-viewers)の⑪） |
| 見出しのメニューが隣の区分・Splitter に重なる可能性 | 1440×900 で上の区分を最小25%にして「選択操作」を開くと、2項目とも押せた。項目の多いメニューで隣へ届く場合は未確認 | この変更の作業者。契機：見出しに長いメニューを置く時点 |
| 読み上げ・実機のタッチ、Scroll Bar の Hover・Pressed の実表示、図の位置の復元 | 未確認 | この変更の作業者。契機：画面の組立と本体実装の確認 |
| 見本のデータに残る製品の ID（comparison.tsx・specimens.tsx・collections.tsx） | 今回より前からある。汎用の見本のデータに置き換える | この変更の作業者。契機：次の Design System の見直し |
| 見本ページの型の記述と実装の差（Avatar・Image ほか、Layout の外） | 今回より前からあり、未分類 | この変更の作業者。契機：次の Design System の見直し |

### 監査の是正

独立レビュー（必須1・重要4・軽微15）、文書監査（重要8・軽微7）、影響監査（重要8・軽微5）の結果を一つの方針にまとめ、各監査に整合を確かめてから直した。

| 指摘 | 是正 |
|---|---|
| Scroll Bar の CSS がどこからも読み込まれず、標準の指定・角の透明・強制配色が生成物に入らない（必須） | Container が Scroll Bar の CSS を読み込む。生成物を確かめる試験を加えた |
| Splitter の押せる範囲の下半分が、後ろの見出しに覆われる | 境界を隣の領域より前に置いた |
| Card・Panel で Hug が効かない（Panel は幅がつぶれる） | Variant の既定の大きさの詳細度を下げ、Panel の Hug の幅では封じ込めを外した |
| Base の行の読み上げ名に、行の下の図の全文が入る | 名前を見出しの行から作る。構造の変更は人の判断として残した |
| 選べる Card に領域を付けると button の中に区画が入る | 型で見出し・下部・スクロールとの同時指定を禁じ、その描画の分岐を撤去した |
| 見本ページの導入文・型の記述、閲覧の説明が旧のまま | Splitter・Divider・Accordion・Accordion Item・Tree Item・Three Pane View を現行に合わせた |
| 概要・UI 定義に廃止した Card と旧件数が残る | Container（Card）へ替え、依存関係と作業ツリーの部品を足し、公開を67部品にした |
| 次回に送った項目・Token の旧新対応・残る判断が記録にない | 元の記録を解消へ接続し、旧新対応と残る差の表を加えた |
| 利用側が Container の内部に依存している | 残す理由と撤去の条件を移行の記録へ加えた |
| 廃止前の履歴の書換え、構成部品の過不足、1文1行、用語の揺れ、テーマごとの値 | 原文に戻し、Work Dependency Item から Tree Item を外し、文を分け、表記を揃え、値の範囲を書いた |
| 軽微（Hover・無効・読み上げの二重・規則の明記・不要な印・コメント・未使用の値） | 無効の行に Hover を出さない、Icon 方式の無効、領域の二重を直し、Single の規則を定義に書き、未使用の印と寸法を撤去した |

#### 是正後の再レビュー

3つの監査が是正後の作業ツリーを前回の結果を使わずに確かめ直した。
前回の指摘は解消、または人の判断・範囲外として記録済みと判定された。
新しい指摘は重要1件（スクロールする Accordion Item の本文の領域の名前が消える、是正による新規）と軽微・記録の漏れで、第2回の統合方針にまとめて各監査の整合を確かめてから直した。

| 指摘 | 是正 |
|---|---|
| スクロールする Accordion Item の本文の領域に名前がない | Container に labelledBy を加え、Accordion Item は見出しの名前を指す |
| 強制配色のつまみの指定が、生成した Token の指定に詳細度で負ける | 詳細度を上げ、試験を新しい指定に合わせた |
| Container の見本の型の記述が古い | 実装の宣言に合わせ、選べる Card の制限と読み上げ名の入口を書いた |
| 記録の漏れ（UI/SPEC の担当、①〜④の出典、role のない要素の無効、メニューの重なり）、リンク先、1文1行 | 残る差の表へ加え、リンク先を未決事項へ替え、文を分けた |

第2回の是正後の確認：

| 確認 | 結果 |
|---|---|
| 試験 | Design System 33件、Definitions 4件が成功 |
| 契約試験・Checker | `Viewer: OK`。Checker は1,365件で、着手時と code・path の組まで同じ |
| 実表示 | 作業ツリーの2つの欄の本文の領域は各項目に1つで、見出しの名前（ステージ済みの変更・未ステージの変更）を持つ。Splitter の押せる範囲は前後20pxすべて Splitter。Hug は Card・Panel・Primary とも中身の大きさ |
| 撮り直し | 91枚、例外0。第1回の是正後との差は、日付が変わったことによる Timeline の今日の位置だけ |
| 改行・インデックス | LF。インデックスは着手時と同じ |

#### 最終の再レビュー

3つの監査が第2回の是正後の作業ツリーを、前回の結果を使わずに確かめ直した。
前回の指摘はすべて解消または記録済みで、必須・重要の残指摘は0件、人の判断が要る新しい事項はない。
軽微な指摘4件（強制配色の指定が Hover・Pressed のつまみとは読込みの順序で勝っていたこと、見本の空白、括弧の中の句点、1文の読みやすさ）は直した。

<a id="work-views-redesign"></a>
## Tree・Board・Timeline・Dependency・Charts の再設計

基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版の番号は据え置き、対象資産版も ds.6 のままにした。
試行（Trials）は変更していない（変更前後のSHA-256が一致）。

### 分類と ID

| 変更前 | 変更後 | 理由 |
|---|---|---|
| CMP-000048 Tree、CMP-000049 Tree Item、CMP-000050 Tree Grid | ID を継承し Collections に残す | Tree が可視行・開閉・選択・焦点・キーボード操作を持ち、Tree Grid と Timeline は同じモデルと Tree Item を直接使う |
| CMP-000051 Board、CMP-000052 Board Column、CMP-000062 Card | ID を継承 | 項目の内容は利用側の部品に移し、Board は列の並び・横の移動・前後の操作を持つ。表す対象は同じで、責務は利用側への移譲にとどまる |
| CMP-000053 Timeline、CMP-000032 Timeline Bar、CMP-000054 Timeline Marker | ID を継承。行は Tree Item の Timeline | 平らな行を持たず、階層と同じ可視行（表示中の行。開いた枝の子を含む）を使う。表す対象（日程の軸・期間・期限）は同じ |
| CMP-000055 Dependency Graph | CMP-000055 Dependency（Charts、ID を継承） | 配置・配線・合流・移動・倍率の責務は変わらない |
| CMP-000056 Graph Node | CMP-000056 Dependency Node（ID を継承） | 一つの項目の表示と操作の責務は変わらない |
| CMP-000057 Graph Edge | 廃止・移行済み。後継は CMP-000055 の Edge の部位。旧見本は転送のページ | 線だけを独立して変更・検証する必要がない |
| CMP-000023 Distribution Bar | CMP-000023 Bar Chart（ID を継承） | 100%の積み上げを PercentStacked とし、Grouped・Stacked と向きを加えた。表す対象（区分ごとの量の棒）は同じで、責務の一般化にとどまる |
| なし | CMP-000080 Legend Item、CMP-000081 Work Tree Item（Custom）、CMP-000082 Work Card（Custom） | 凡例の一項目を独立して検証する。業務の識別子・状態・担当・期限・注意の組合せは製品固有の部品が持つ |

廃止した ID は再利用しない。
ID を継承した行は、規則案の「責務が変わらなければ継承する」を、表す対象が同じで責務の一般化・利用側への移譲にとどまる場合も含むと読んだ。
この読み方は人が判断した（[App Structure・Viewer・Custom の再編](#app-structure-viewers)の①）。

### 値・部位・名前の変更

| 対象 | 変更 | 理由 |
|---|---|---|
| 寸法 `distribution` `distribution-compact` | `bar`（9px）・`bar-thin`（7px）に改名 | 所有者が Bar Chart になったため |
| 余白 `distribution-y` | 削除 | Bar Chart の間隔は既存の `control-gap` で足りる |
| Tree Item の部位 `Toggle` | `Disclosure` | `Toggle` は部位名に使えない予約語のため |
| Legend Item の部位 `ActiveStroke` `ActiveMarker` | `EmphasisStroke` `EmphasisMarker` | `Active` を状態と混同しないため |
| Card の class `board-card` | `card` | Board 以外でも使う汎用部品のため |
| 共通 CSS の旧 Tree・Board・依存・凡例の規則 | 削除 | 新しい Tree Grid と凡例を上書きしていたため |
| 閲覧画面の class `legend` | `guide-legend` | Legend 部品の class と重なっていたため |
| Tree Item（Grid）の名称の上下余白 | `space.cell-y`（4px）を接続 | trial.27 の名称ボタンの上下余白と同じ値。新しい値は足さない |
| Tree Grid の見出しの最小高 | `size.tree-row`（39px）を接続 | trial.27 の見出し行と同じ。1行の行と同じ最小高 |
| Timeline・Tree Grid の上に残る見出し | 半透明の Raised を不透明な Canvas に重ねる（`AxisBase` `HeaderBase`） | 暗いテーマで下の行・日付が透けていたため |
| Timeline の土日の列 | 既存の `color.muted-tint` を接続 | 新しい色を足さない |
| Card・Board Column の見出しの横の余白 | `space.card-y` から `space.card-compact-x`（10px）へ | 縦の余白を変えると横も変わっていたため。既存の `card-x`（16px）は Form Group が使う |
| Bar Chart の縦向きの高さ | 変数を `--bar-chart-height`（既定160px）へ改名 | Top Bar の `--bar-height`（48px）と名前が重なり、縦向きの棒の帯が0の高さになっていたため |

### 追加した値

いずれも `Tokens/Semantic/Base/layout.tokens.json` の値で、既存の値は所有者か大きさが合わないため足した。

| 値 | 大きさ | 既存の値で表せない理由 |
|---|---|---|
| `size.tree-indent`・`size.tree-toggle` | 16px・24px | 階層の1段の字下げと開閉の印の幅。trial.27 の値で、近い `row-indent` は一覧の字下げを所有する |
| `size.tree-row` | 39px | 1行の階層の行と Tree Grid の見出しの最小高。trial.27 の見出し行と同じ |
| `size.work-meta-line`・`space.work-meta-gap` | 21px・1px | Tree Grid の中の Work Tree Item の識別子の行の高さと、名称との間。trial.27 の等幅文字が押し広げる行（21.4px）に最も近い整数と、名称との1px。書体（MonoSmall）の共通の行の高さを変えないため、部品の中だけに置く |
| `size.timeline-row`・`size.timeline-axis` | 50px・46px | 日程の行と見出しの高さ。trial.27 の値 |
| `size.timeline-mark`・`size.timeline-bar-min` | 9px・7px | 期限の印の大きさと、同じ日の期間の最小の幅 |
| `size.timeline-week`・`size.timeline-tick-min` | 18px・24px | 週の表示の1日の幅と、日の目盛りの最小幅。部品が描画の前に読んで目盛りを計算する |
| `size.board-column` | 216px | ボードの列の最小幅。部品が見える列の数の計算にも使う |
| `size.dependency-node-width`・`size.dependency-node-height`・`size.dependency-node-radius`、`space.dependency-node-x`・`space.dependency-node-y` | 212px・80px・7px、12px・7px | 依存の図の項目の寸法と余白。配置の計算にも使う |
| `size.dependency-edge`・`size.dependency-edge-highlight` | 2px・3px | 依存の線と、選択の経路の線の太さ |
| `size.legend-square`・`size.legend-circle`・`size.legend-line`・`size.legend-radius`、`space.legend-gap` | 10px・8px・16px・2px、6px | 凡例の印の形ごとの大きさと、印と名前の間 |
| `size.chart-line`・`size.chart-line-highlight`・`size.chart-point` | 2px・3px・4px | 折れ線の太さ、強調の太さ、点の半径 |
| `size.bar`・`size.bar-thin`・`size.bar-radius` | 9px・7px・2px | 棒の太さ（旧 `distribution`・`distribution-compact` の改名）と角 |
| `space.card-compact-x` | 10px | Card と Board Column の見出しの横の余白。trial.27 の値 |

削除した値は `space.distribution-y`・`size.distribution`・`size.distribution-compact` の3件（`size.distribution` などは改名）。
動的に計算する寸法（Board の列の数、依存の図の配置、Timeline の目盛り）は、CSS 変数から読み、読めないときだけ同じ大きさの予備の値を使う。
予備の値は Token の値と二重に持つため、Token を変えるときは予備の値も合わせる。

### 部品の Token の旧新対応

意味の Token（`Semantic/`）は着手時のインデックスの959件から1,186件になった（追加264件、撤去37件）。
部品の Token は866件から1,093件である。

| 旧 | 新 |
|---|---|
| `Semantic/Components/DependencyGraph/*` | `Semantic/Components/Dependency/*` |
| `Semantic/Components/GraphNode/*` | `Semantic/Components/DependencyNode/*` |
| `Semantic/Components/GraphEdge/*` | `Semantic/Components/Dependency/*` の Edge・Arrow の部位 |
| `Semantic/Components/DistributionBar/*` | `Semantic/Components/BarChart/*`（意味の色は系列の color で渡し、部品の Token に持たない） |
| `Semantic/Components/Legend/Primary/Item`・`Mark` | `Semantic/Components/LegendItem/*` |
| `Semantic/Components/Timeline/Primary/Header`・`RowBackground` | `Semantic/Components/Timeline/*` の Axis・AxisBase と、行の `Semantic/Components/TreeItem/Timeline/*` |
| `Semantic/Components/TreeGrid/Primary/Background` | `Semantic/Components/TreeGrid/*` の Header・HeaderBase と、行の `Semantic/Components/TreeItem/Grid/*` |
| `Semantic/Components/LineChart/Primary/Actual`・`Path`、`ProgressBar/Primary/*` の旧部位、`TimelineMarker/*/Text`、`BoardColumn/Primary/Container/Gap` | 各部品の新しい部位（生成物 `Generated/semantic.tokens.json` で確認できる） |

### 組み合わせたときの比較

[検証画面](assembly/work.html)で、trial.27 と同じデータ・幅・テーマの画面を Design System の部品だけで組み立てた。
試行の CSS・HTML は写していない。
比較は 1440×900・1200（分割）・390（一覧）で、Default と Deep Lagoon を並べた。
6テーマは 1440 で確かめた。

| Dの場面 | CMP・Variant・状態 | 組み立てた場所 | 差と根拠 | 判定 |
|---|---|---|---|---|
| 階層の一覧 | Tree Grid、Tree Item（Grid・選択中）、Work Tree Item、Badge（Dot） | 検証画面の explorer（利用予定は計画と作業の階層） | 見出し39px は一致。行は D 61.5px に対し 61.1px。差の内訳は下の表 | 一致（0.4px は識別子の行を整数の 21px にした丸めの差） |
| 日程 | Timeline（日・週・全期間）、Tree Item（Timeline）、Work Tree Item、Timeline Bar、Timeline Marker | 検証画面の timeline（利用予定は計画と作業の日程） | 月・今日・名称の幅を左上の隅にまとめた。名称の幅の表記は S／M／L（D は小／中／大）。土日の塗り・今日の線は一致 | 理由のある差（表記は人の判断待ち） |
| ボード | Board（tools に目標／タスク）、Board Column、Work Card（選択中・注意） | 検証画面の board（利用予定は計画と作業のボード） | 狭い幅は列を縦に積んで開閉し、選んだ列を開く。前後の列の操作を Board に置いた | 一致 |
| 依存関係 | Dependency、Dependency Node（選択中・下流） | 検証画面の graph（利用予定は計画と作業の依存関係） | 目標ごとに見出しを付けて並べる組み方と、向きの切替（自動・縦）・選択への移動は持たない。前者は Layout の再編で Tree Item の Base と Work Dependency Item により組んだ（[記録](#layout-redesign)）。後者は人の判断で保持した | 解消（[Layout の再編](#layout-redesign)） |
| サマリー | Line Chart（計画は破線・実績は実線・観測日）、Bar Chart（PercentStacked）、Legend（Spread）、Legend Item（Square・値あり・0は無効） | 検証画面の summary（利用予定はサマリー） | 完了の色を D の Teal から Success に変えた（指示の意味の色）。目標ごとの棒に凡例は付けない | 理由のある差 |
| 詳細の状態の内訳 | Legend Item（Circle 8px、0は省く） | 作業の詳細 | 検証画面には組んでいない | 未確認 |

画面定義（SCR）への組込みはまだ行っておらず、利用の登録（usage.json）にも載せていない。
上の「組み立てた場所」は、検証画面 [assembly/work.html](assembly/work.html) の場面である。

Tree Grid の行の高さは、D と同じ 1440×900・Default の explorer で測り直した。
前回は名称の上下余白だけを接続し、識別子の行と名称との間の調整を取り消していた。
再評価の結果、識別子の行の高さと名称との間は、書体の共通の値を変えずに Work Tree Item の中で持てるため、戻して是正した。

| 要素 | D（trial.27） | 是正前 | 是正後 | 扱い |
|---|---|---|---|---|
| 行の最小高 | 未確認 | 39px | 39px | 1行の行の最小高。61px に固定しない |
| 行の上下余白 | 上下各4px（`ws-line`） | 上下各4px（Tree Item の Container、`space.cell-y`） | 上下各4px | 一致 |
| 名称の上下余白 | 上下各4px（名称のボタン） | 上下各4px（Tree Item の Content、`space.cell-y`） | 上下各4px | 一致 |
| 名称の行の高さ | 23.1px | 23.1px（BodyLarge） | 23.1px | 一致 |
| 名称と識別子の間 | 1px | 0 | 1px（`space.work-meta-gap`） | 是正 |
| 識別子の行の高さ | 21.4px（等幅 12.5px の文字が行を押し広げる） | 18.6px（MonoSmall） | 21px（`size.work-meta-line` を最小高に） | 是正。0.4px は整数の値に丸めた差 |
| 行の合計（実測） | 61.5px | 57.7px | 61.1px | 4＋4＋23.1＋1＋21＋4＋4＝61.1 |
| 見出し | 39px | 39px | 39px | 一致 |

除外パターンの行（36.6px）とコミット履歴の行（57.7px）は、同じ測り方で変わっていない。
どちらも人の判断で現行を維持した行で、今回の値は使っていない。

依存の図の選択の試験は、左（図）205・右（詳細）203の位置から TSK-000202 を選び、左205・左右の移動・倍率を保ったまま右だけが0に戻った。
今の検証画面は依存の図を一つにまとめているため、倍率を160%に上げて205px までずらせる高さを作って確かめた。

### 系列の色

自動の色はテーマのキー色（`Semantic/Base/Data/Primary/Color`）一つから、系列 ID の位置で作る。
意味を持つ状態は意味の色（完了＝Success、実行中＝Accent、判断待ち＝Warning、実行阻害＝Error、未試行＝Muted）を使い、自動の色と混ぜない。
括弧内はキャンバスとのコントラスト比。

| テーマ | キー色 | 自動の2色目〜5色目 | D の固定5色との比較 |
|---|---|---|---|
| Default | #73DCFF（12.7） | #FECACB（13.76）・#78C27B（9.28）・#BC81D8（6.89）・#FAC158（12.16） | 5色とも D と一致 |
| Cosmos | #95B5E1（8.91） | #FFB487（10.83）・#4FB09E（7.18）・#BB7197（5.29）・#B9C272（9.84） | D の色も 6.49 以上 |
| Holographic | #41D5F4（11.69） | #FEC4CB（13.55）・#79BF61（9.16）・#B47BE6（6.71）・#FFB957（11.96） | D の色も 7.05 以上 |
| Snow | #20578F（7.44） | #B45317（5.01）・#08927A（3.89）・#7F2761（8.88）・#636304（6.33） | D の色は 1.45〜2.89 で図の 3:1 に届かない |
| Sky | #005C9F（6.93） | #BD4F0B（4.9）・#069578（3.76）・#87196A（8.83）・#686403（6.15） | 同上 |
| Deep Lagoon | #006571（6.77） | #A8576D（4.94）・#698B4D（3.89）・#5A407F（8.49）・#875209（6.48） | 同上 |

10色の時点でも、明るいテーマの自動の色は最小 3.76:1 だった。
10を超える系列は、表を一周するごとに色相を 18° ずらして作るが、隣り合う色の区別は保証しない。
10を超える場合は、利用側が上位の系列だけを示し、残りを「その他」にまとめる。

### 監査の是正

独立レビュー（M1〜M9・m1〜m11）、文書監査（F1〜F15）、不足・影響監査（G1〜G15）の指摘を一つの方針にまとめ、各監査で整合を確かめてから直した。

| 指摘 | 処置 |
|---|---|
| Tree Grid の行の高さ（M1・F1・G1） | 上の表のとおり是正した |
| 全期間から「今日」を押しても今日へ移らない（M2） | 全期間からは単位だけを戻し、移動は単位の変更で動く処理に任せた |
| 行のキー操作が中の操作部品のキーを奪う（M3） | 行自身へのキーだけを扱う。名称の幅の切替で矢印・Space・Enter が効く |
| Timeline の行の役割（M4） | 行を row、名称と時間の領域を gridcell にした（見本の枠も同じ部品を使う） |
| 行・カードの読み上げ名が内容を隠す（M5） | Tree・Tree Grid・Timeline は読み上げ名を渡さず内容を読ませる。Work Card も同じ。期間の棒・期限・節目の印と範囲外の文字は、種類と日付を示す（種類の文言は Timeline の kinds で変えられる） |
| 祖先の展開（M6） | 選択が変わったときだけ、その行が閉じた枝の中にあれば、描画の前に祖先を開く。利用者が後で閉じた枝は開き直さない。最初の描画でも開くようにしたところ、Variations の「すべて閉じる」が開いて描かれる回帰が出たため、最初の描画では開かない形に戻した |
| 欠測に挟まれた1点（M7） | 点の印で描く。破線（計画）の系列でも、系列の最後の点を含め、孤立した点にだけ印を出す |
| 縦向きの Bar Chart の目盛り（M8） | 目盛りを棒の帯の行だけに重ね、文字の分の左余白を持たせた。高さの変数の名前の重なりも直した |
| Dependency の再計算（M9） | 辺と表示する項目の内容で再計算する |
| 依存の関係の読み上げ（m1） | 各項目に先行・後続の名称の説明を付けた。文言は利用側が渡せる |
| Token と固定値（m2・m3・m8） | Timeline の週の幅・目盛りの最小幅を Token から読む。凡例の矢じりを整数 px にした。Card の横の余白を分けた |
| Bar Chart のすべて0（m4）、使わない宣言（m5） | 値があってすべて0の区分は溝を描き、すべて欠測の区分は描かない。未定義の変数と使わない集計を削除した |
| 廃止定義の書式（m9） | CMP-000057 の項目の並びを先例と揃え、統合の理由を現行参照の行に書いた |
| Board Column（m6） | 中身の領域を group にし、狭い幅の開閉のボタンも見出しの中に置く |
| 開閉の印の入れ子（m7） | 行の中のボタンをやめ、押せる印にした。キーボードは行の左右の矢印で開閉する |
| Variations の見出しの固定（m10） | 表は横にだけスクロールするため、規則案を「Variant の列を左に残す」に合わせた |
| 見本のデータ（m11 の前半・G11 の一部） | 「担当なしの確認」「未割当」「（まだ作業なし）」を中立な名前にし、検索で親なしでは親の Identifier を前に出す |
| Timeline Bar の構成部品（G6）、図柄の宣言（G7） | Timeline Bar に Timeline Marker を、Board・Timeline に素材キーと描画部品を加えた |
| Work Card の Variations（G12） | 選択状態を行に移し、列を名称の長さにした |
| 記録の伝播・追跡・書式（F2〜F15・G2〜G5・G8〜G10・G13〜G15） | 本節・変更記録・定義・規則案・ひな型を直した |

残した指摘は次のとおり。

| 指摘 | 扱い |
|---|---|
| Panel の Stacked を閲覧画面が手で組んでいる（m11 の後半） | 解消（[Layout の再編](#layout-redesign)）。Panel を廃止し、Stacked は Panel の本文に絞り込み・Accordion Item・Splitter を置く形へ移した（CMP-000004） |
| 改名の経緯を変更履歴に置く（文書監査 I1） | 最初の正式承認で履歴を1行にまとめるときに併せて整理する |
| Legend Item の prop・CSS 変数の名前 `active`（文書監査 I2） | コードの名前で、部位の名前は Emphasis に改めた。次の部品の見直しで扱う |
| Work Tree Item の Grid の中だけの値を、Tree Item の印（`.tree-item[data-variant=Grid]`）で付けている（再レビュー） | 置き場所を部品の入口（Variant など）で受け取る形にするかを人の判断で扱う（Layout の再編では扱わなかった）。今は Tree Grid の中だけで効き、Timeline と単独の行では効かない |
| 計算に使う寸法の予備の値と Token の一致（再レビュー） | Board・Dependency・Timeline は CSS 変数を読めないときに同じ大きさの予備の値を使う。一致を確かめる試験は後続の作業とする |
| Timeline・Board・Dependency が寸法の Token を最初の描画で一度だけ読む（再レビュー） | 今は条件ごとに変わる値がないため影響はない。条件で変える値を足すときに読み直しを加える |

### 検証の結果

| 項目 | 結果 |
|---|---|
| 型検査・生成・試験 | Design System の型検査・生成と試験31件、Definitions の生成と試験4件が成功 |
| 閲覧画面の契約試験 | 監査の是正後の最終の生成で成功（`Viewer: OK`） |
| 生成の再現と単独移送 | Design System だけを作業用の場所へ複製して生成し、生成物9件が元と一致。試験31件も成功 |
| Variations | 全75ページで表示エラー0、セルの結合0、セルからのはみ出し0。長い名前の Tree・Legend が閲覧画面の折り返し禁止を受け継いではみ出していたのを是正 |
| 是正の再現 | 実ブラウザー（Edge）で、全期間から今日へ移ること、名称の幅の切替のキーが奪われないこと、行の役割、棒・印の読み上げ名、縦向きの目盛りと棒の一致を確かめた |
| 祖先の展開 | 実装を読んで確かめた。閉じた枝の中の項目を外から選ぶ見本がないため、実際の操作は未確認 |
| 実ブラウザーの200%表示 | 実 Edge の200%で検証画面の5場面と部品4ページに横のはみ出しなし（監査の是正前の確認）。Timeline の Preview の固定幅を表示幅に収めた。部品ページのタブ見出し（11px）は閲覧画面の既存の表示で、今回の変更外 |
| 文書の検査 | 検査の総数は 1,365 件で変わらず。差は既存の指摘1件の値（UI と SPEC の定義の指紋）だけ |
| 改行コード | 変更したファイルはすべて LF |
| インデックス | ステージ済みの内容は着手時から変わらない |

### 人の判断の反映（2026-12-25）

| 判断 | 反映 |
|---|---|
| 名称の幅は「小／中／大」 | Timeline の名称の幅の表記を「小／中／大」にし、内部の値を Small・Medium・Large にした。選定版と Segmented Control の例と同じ表記になる |
| Dependency は配置の向きの切替と選択への移動を持つ | 表示方向（自動・縦方向・横方向。自動は描画領域の幅が 1020px 未満で縦、それ以上で横）と「選択へ」を加えた。選択した項目が表示に含まれないときは「絞り込みを解除して選択へ」とし、絞り込みの解除・親の展開・選択の指定は利用側（`reveal`）が行う。表示に入った後に Dependency がその項目へ移動して焦点を移す。表示方向の切替に Select（CMP-000010）を使うため、構成部品に加えた。Variations に「選択が表示の外」「縦方向」を加えた |
| 責務が広がった部品も、設計対象が同じなら ID を継承する | 改名・再分類、同じ設計対象の汎用化、Variant・機能の追加、一部の責務の子部品・利用側への移管は継承し、設計対象そのものの変更と部品からパターンへの変更は新規とする。規則案の「識別子の継承」に明記した。今回の継承の判断は変えない |
| 汎用部品の Preview と Variations で Custom の部品と業務固有のデータを使わない | Tree・Tree Grid・Timeline・Board・Board Column・Dependency・Dependency Node・Tree Item・Charts・Legend の見本を、汎用の部品（Tree Item・Card・Text・Identifier・Badge など）と展示会の準備の見本のデータへ置き換えた。状態の名前も一般の名前（未着手・進行中・確認待ち・遅れ・完了）にした。Work Tree Item・Work Card は自身のページで作業の階層のデータを使う。規則案に「見本の部品とデータ」を加えた |

検証画面（assembly）は Work の部品を組み立てる場所なので、作業の階層のデータと Work の部品を使ったままにした。

### 残る差と後続

| 項目 | 扱い | 契機 |
|---|---|---|
| Tree Item への Base Variant の追加 | 解消（[Layout の再編](#layout-redesign)） | — |
| Base を使う Work Dependency Item の新設と、Dependency を目標ごとに組む構成 | 解消（[Layout の再編](#layout-redesign)） | — |
| 詳細の状態の内訳の組立 | 画面の組立で確かめる | 画面の組立 |
| Work Tree Item が Tree Grid の中だけで持つ値の付け方 | 部品の入口で置き場所を受け取る形にするかを決める。Layout の再編では扱わなかった（Layout の部品の外） | 人の判断 |
| 計算に使う寸法の予備の値と Token の一致の検査 | 試験を足す | 次の Design System の見直し |
| Timeline・Board・Dependency の寸法の Token の読み直し | 条件で変える値を足すときに加える | その値を足す時点 |
| 最初の描画で選ばれている項目の祖先を開くか | 今は開かない（利用側の開き方を優先する）。部品の契約に含めるかを決める | 人の判断 |

### 追跡が必要なファイル（リリース時のステージで扱う）

- 削除としてステージする（インデックスに追加の形で残り、作業ツリーにない）：`Components/DependencyGraph/`、`Components/DistributionBar/`、`Components/GraphEdge/`、`Components/GraphNode/` の `*.tsx`・`*.definition.ts`。
  転送のページ（`DependencyGraph/dependency_graph.html`・`GraphNode/graph_node.html`・`GraphEdge/graph_edge.html`・`DistributionBar/distribution_bar.html`・`Distribution/distribution.html` の5件）は残す。
- 追加としてステージする（未追跡）：`Components/BarChart/`、`Components/Dependency/`、`Components/DependencyNode/`、`Components/LegendItem/`、`Components/WorkCard/`、`Components/WorkTreeItem/`、既存の部品へ移した `*.css`、`Components/Tree/model.ts`・`useTree.ts`、`Contracts/series.ts`・`useSeries.ts`、`structures.tsx`（いずれも `04_UI/Design_System/` の下）と、`04_UI/Definitions/` の `CMP-000080`〜`CMP-000082`、`99_Roadmap/Changes/CHG-000083/ui-review/assembly/`。
- 全件は、ステージの前に `git status --short` の未追跡（`??`）とインデックスだけにある削除（`AD`）を、この一覧と照合して確かめる。

<a id="collections-redesign"></a>
## Collections の再設計と Feedback・Patterns の再分類

基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版は据え置き、最初の正式承認で第1版にする。

### 分類

| 分類 | 部品・方式 |
|---|---|
| Typography（4） | Text、Link、Badge、Identifier |
| Media（3） | Icon、Image、Avatar |
| Buttons（11） | Button、Icon Button、Split Button、Select、Checkbox、Checkbox Group、Radio Button、Radio Group、Segmented Control、Menu、Menu Item |
| Inputs（5） | Form Group、Form Field、Text Field、Text Area、Date Field |
| Collections（12） | List、List Item、Table、Tree、Tree Item、Tree Grid、Board、Board Column、Timeline、Timeline Bar、Timeline Marker、State View |
| Charts（7） | Progress Bar、Bar Chart、Line Chart、Dependency、Dependency Node、Legend、Legend Item |
| Layout（9） | Stack、Card、Panel、Divider、Splitter、Scroll Area、Accordion、Accordion Item、Tabs |
| App Structure（7） | Top Bar、Side Bar、Page Header、Filter Bar、Tool Bar、Breadcrumb、Notice |
| Viewers（4） | Code Viewer、Diff Viewer、Markdown Viewer、Image Viewer |
| Custom（6） | Execution Monitor、Changed File Item、Commit History Item、Attention Item、Work Tree Item、Work Card |
| Screen Layout（4） | App Shell、Single Pane View、Split View、Three Pane View |
| Overlay（3） | Dialog、Popover、Tooltip |

公開は68部品・7方式で、Feedback の分類はない（[Tree・Board・Timeline・Dependency・Charts の再設計](#work-views-redesign)の後の数）。
Content Layout・Form Layout・Toast は後続の作業とし、一覧に出していない。

### ID の対応

| 変更前 | 変更後 | 理由 |
|---|---|---|
| CMP-000033 Tooltip | PAT-000014 Tooltip（Overlay）。CMP-000033 は廃止・移行済み、旧見本は転送のページ | 一時的に重ねる表示の配置・開閉の設計のため |
| CMP-000014 List Row | CMP-000014 List Item（ID を継承）。旧見本は転送のページ | 一つの項目を表す責務は変わらないため |
| なし | CMP-000077 Changed File Item、CMP-000078 Commit History Item、CMP-000079 Attention Item | List Item を使う製品固有の部品。業務の意味の色・印・線だけを持つ |
| Popover の CSS（共通の CSS と Popover に分散） | Popover（PAT-000013）だけ | 所有を一つにするため |

変更ファイルとコミット履歴の一覧は部品にせず、SCR-000021 で List と List Item を組み合わせて作る。
Attention Item は Design System の見本だけで使い、画面での利用はない。
3部品は単一の画面または見本だけで使うが、業務の意味の表現を汎用部品と分けて独立に変更・検証するため登録した。
除外パターンの一覧は List の Section、List Item の Compact、Text の MonoSmall で組み、利用者と CRDD 標準のグループに件数・開閉・読取り専用の印を付けた。
削除と試行の操作は詳細の領域に置く。

### 追加・変更した Token

| Token | 値 | 理由 |
|---|---|---|
| `space.tab-gap` | 6px | Tabs の Primary の項目の間隔（指示値） |
| `space.tab-y` | 8 → 4px | Tabs の Primary を高さ36px にして Icon Button と中心を揃えるため |
| `space.item-x`・`space.item-y` | 12px・8px | List Item の Primary・Compact・Base と Section の見出しの余白。D の行の高さに合わせる |
| `space.item-detailed-x`・`-y`・`-gap` | 6px・7px・3px | List Item の Detailed（要対応の項目）の余白と行の間隔（指示値の 3px） |
| `space.section-indent` | 24px | List の Section の項目の字下げ |
| `space.file-x` | 10px | Changed File Item の左右の余白 |
| `size.commit-lane`・`size.commit-node` | 14px・8px | Commit History Item の線の幅と節の大きさ |
| `size.row-compact` | 撤去 | List Item の Compact の高さを余白と文字で決め、固定の高さを持たないため |

意味の Token は、インデックスとの比較で852件から959件になった（追加168件、撤去61件、参照先の変更5件。作業ツリーにある Navigation の再編の分を含む）。
このあと監査の是正で `space.state-x`（16px）を加えた。State View の左右の余白を狭い幅でも16pxに保つためである。

#### Token の旧新対応

| 変更前 | 変更後 |
|---|---|
| `Components/ListRow/Primary/*`（29件） | `Components/ListItem/{Primary・Compact・Detailed・Base}/*` と `Components/List/Section/*`。Detailed の行の高さ・余白は新しい値 |
| `Components/Tooltip/Primary/*`（11件） | `Patterns/Tooltip/Primary/*`（11件） |
| `Components/Table/Primary/Background/Color` | `Components/Table/Primary/HeaderBackground/Color` |
| なし | `Components/ChangedFileItem/Primary/*`、`CommitHistoryItem/Primary/*`、`AttentionItem/Primary/*` |
| `Components/NavigationItem/Primary/*` ほか | Navigation の再編の分。[Navigation の Token の旧新対応](#navigation-transfer)を参照 |
全件が `Semantic/{Components|Patterns}/{名前}/{Variant}/{部位}/{属性}[/{状態}]` の形である。

### D との差

| 対象 | 差 | 扱い |
|---|---|---|
| Breadcrumb | D は全階層を省略せず折り返す | 指示により1行に収め、途中を「…」のメニューにまとめた |
| コミット履歴の行 | 57.7px（D は59.4px） | trial.27 からの意図的な正規化差分（人の判断）。題名は共通の BodyLarge の標準の行の高さを使い、この部品だけの補正はしない |
| 除外パターンの行 | 36.6px（D は37.4px）、文字は 12px・太さ500（D は 13px・太さ400） | trial.27 からの意図的な正規化差分（人の判断）。Text の MonoSmall（12px・500）を維持する |
| Select の Primary・Compact | D は標準の select | 人の判断で Menu を使う独自のメニューにした。閉じたまま上下キーで値を変える操作、文字の入力で候補へ移る操作、フォームの送信値は持たない。開くことを示す読み上げ（aria-haspopup）は Split Button・Context Picker と揃えて付けない。入力エラーの aria-invalid はボタンに残し、枠の色とエラー文で伝える。読み上げの実機確認は未実施 |

### 0件の表示

List と Table は0件の表示を持つ（List は全体と各グループ、Table は列をまたぐ1行）。
折り畳みは0件として扱わない。
ほかの集合の部品は、次の不足を後続の作業として残す。

| 部品 | 現状 |
|---|---|
| Tree | 固定の文言を直接書いており、State View を使っていない |
| Tree Grid、Timeline、Dependency Graph | 0件の表示を持たない |
| Board・Board Column | 列ごとの件数は出すが、空の列の表示を持たない |

この表は記録した時点の状態である。
[Tree・Board・Timeline・Dependency・Charts の再設計](#work-views-redesign)で、Tree・Tree Grid・Timeline・Dependency（旧 Dependency Graph）・Board Column は利用側の State View を受け取る形にし、Variations に0件と空の列を加えた。
絞り込みで0件・読込中など区分ごとの扱いの確認は残す。

### 後続の作業

Content Layout、Form Layout、Toast、Notice の廃止、Banner、再読込のボタン、Tooltip・Popover の表示の制御、Progress Bar の詳細は今回扱っていない。
Notice を Banner に置き換えていない。
監査で見つけた、今回の変更より前からある構成部品の宣言漏れも残し、後続の Design System の是正で回収する。

| 部品 | 不足している参照先 | 根拠 |
|---|---|---|
| Execution Monitor（CMP-000076） | Menu（CMP-000043）第1版、Menu Item（CMP-000044）第1版 | `ExecutionMonitor` が Menu・MenuItem を import している |
| Filter Bar（CMP-000070） | List（CMP-000046）第1版 | `FilterBar` が List の Count を import している |

追跡先は変更記録の[後続対応](../change.md#後続対応--ロードマップ)とする。

### 監査の是正で広げた範囲

Link（CMP-000035）の構成部品に Tooltip（PAT-000014）を加えた。
Link は今回の再設計の対象ではないが、Tooltip の移動に伴う宣言漏れのため同時に直した。
Markdown Viewer に Link を加えた。

### 閲覧の変更

利用者の指示で、Variations の表の行の見出し（Variant・対象）・選択状態の列・見本を、上下の中央揃えから上揃えに変えた。
行の切り替わりを先頭の位置で読み取れるようにするためで、全ページの Variations に共通する。
Form Field の Variations は、送信の操作を外し、Primary の中に構成（任意・必須）を行、通常・エラー・無効を列にした固定見本に替えた。
値は「定員」とし、エラーの原因（数字でない・空欄）が見本だけで読めるようにした。

規則案の「行を Variant にする」に沿っていなかった39件（38部品と Tooltip の方式）の Variations を揃えた（統一漏れ）。
個別の組立を持たない部品は名前のない1行で描かれ、Variant の列や見出しが出ていなかった。

| 対象 | 処置 |
|---|---|
| 表で Variant の列がなかった8部品（Link・Checkbox Group・Radio Group・Text Area・Legend・Progress Bar・Stack・Notice） | 行の見出しに Primary を出し、列が一つでも表の見出しを出す |
| 切替で見本を1つずつ出す30件（Tree から Tooltip まで。Tooltip は方式） | 切替を Variant の中の比較条件として残し、見本の前に Primary の見出しを付ける |
| Panel | 表示していなかった Stacked（絞り込みの帯の下に一覧の面を積む外枠）を加える |

確認は、全73ページ（66部品・7方式）の Variations が Variant の見出しを持つことを閲覧の画面で走査して行った。

### 検証

| 確認 | 結果 |
|---|---|
| Design System（型・ビルド・試験） | 型エラー0、ビルド成功、31件成功 |
| Definitions（型・ビルド・試験） | 型エラー0、ビルド成功、4件成功 |
| 閲覧の契約試験 | 成功（Viewer: OK） |
| Checker | 1,365件のまま（code と path の組で追加0、解消0） |
| 閲覧用スクリプトの写し | 4つの写しは同じ内容 |
| 幅と倍率 | 変更した16ページを 1440・1200・390px と、幅 720px を2倍の密度で描く換算（200% 相当）で開き、ページの横溢れ0、表のマスのはみ出し0。1200px 以下では表の内側を横にスクロールする |
| テーマ | SCR-000021 の作業ツリー・コミット履歴・除外パターンを6テーマで表示し、崩れなし |
| Select の実操作 | 開く、現在値に焦点、下キー、決定、値の変更、閉じて焦点が戻るまでを確認 |
| 改行コード | 変更したファイルの改行コードはインデックスと同じ。新しいファイルは LF |

200% は実ブラウザーの拡大ではなく、幅と画素の密度の換算で確かめた。
読み上げ、実機のタッチ、実ブラウザーの200%は未確認である。

追跡が必要なファイル（リリース時のステージで扱う）：

- 削除としてステージする（インデックスに追加の形で残り、作業ツリーにない）：`Components/ListRow/ListRow.tsx`、`listRow.definition.ts`、`Components/Tooltip/Tooltip.tsx`、`tooltip.css`、`tooltip.definition.ts`。
  転送のページ `Components/ListRow/list_row.html` と `Components/Tooltip/tooltip.html` は残す。
- 追加としてステージする（未追跡）：`Components/List/list.css`、`Components/ListItem/`、`Components/StateView/state_view.css`、`Components/ChangedFileItem/`、`Components/CommitHistoryItem/`、`Components/AttentionItem/`、`Patterns/Tooltip/`、`Patterns/Popover/popover.css`、`collections.tsx`（いずれも `04_UI/Design_System/` の下）と、`04_UI/Definitions/` の `CMP-000077`〜`CMP-000079`、`PAT-000014`。

<a id="navigation-transfer"></a>
## Navigation 5部品の照合・再編と角丸の分割

対象：Tabs（CMP-000011）、Navigation Item（CMP-000042）、Menu（CMP-000043）、Menu Item（CMP-000044）、Breadcrumb（CMP-000045）と、角丸の Token。
基準：D案 trial.27。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版は据え置き、最初の正式承認で第1版にする。
Tab Item、Menu Container、Breadcrumb Item には ID を付けない。

### 分類

| 分類 | 変更後 |
|---|---|
| Buttons（11） | Button、Icon Button、Split Button、Select、Checkbox、Checkbox Group、Radio Button、Radio Group、Segmented Control、Menu、Menu Item |
| Inputs（5） | Form Group、Form Field、Text Field、Text Area、Date Field |
| Layout | 既存の部品と Tabs |
| App Structure | 既存の部品と Breadcrumb |

Navigation の分類は撤去し、Selection の分類は作っていない。
Select・Checkbox・Checkbox Group・Radio Button・Radio Group・Segmented Control の6部品は分類だけを移し、契約は変えていない。
公開する部品は65から64になった（Navigation Item の廃止）。

### 部品ごとの記録

| 部品 | D の使用箇所 | 変更前 | 変更後 | 許容した差・残る差 |
|---|---|---|---|---|
| Tabs の Primary | 計画と作業の表示切替（4項目、図柄付き）、ソース管理の表示切替（5項目、文字だけ） | Switch。文字だけ。下線・余白・Hover を CSS に直書き | Primary に改名し、図柄（Icon の XSmall）を任意で付ける。押した項目だけを選択中にする。下線の太さ・項目の間隔・図柄との間隔を Token に接続 | 余白は人の判断で D の 7/10px を偶数にした 8/10px の候補にした（専用の `space.tab-y`・`space.tab-x`）。項目の幅は D と同じになり、高さは38px で D の34〜35px より高い。Hover の文字色は D に合わせて強調色にした。項目の間隔 8px（D は 4〜6px）は変えていない |
| Tabs の Anchor | 作業の詳細の節の移動 | 背景・枠線つきの見た目で、手動のスクロールに追従しない | D と同じ 13px・太さ500・高さ38px・透明の背景・2px の下線・現在地以外は控えめな色。手動のスクロールに追従し、末尾の短い節でも押した節を現在地に保つ。押しても閲覧ページは動かない | D の Anchor には Hover がないため、Variations の Hover は「—」 |
| Breadcrumb | ファイルのフォルダーの移動（02_UX / Definitions / UC-000023 / uc_definition.md） | 祖先は `#gallery` への Link、14px の控えめな色 | 祖先は URL への遷移なら Link、表示中の階層の切替なら操作（13px・太さ500・強調色・高さ32px・余白2px）。現在地は操作できない文字（13px・太さ400）。区切りは読み上げない。押した祖先が消えると焦点を現在地へ移す | 長い名称は省略せず折り返す（D と同じ）。焦点の位置（D は内側 −3px）は共通の焦点に合わせた |
| Menu | ソース管理の作業先の切替、Split Button のメニュー | 開いたときの最初の焦点の規則がない | 最初の焦点は現在値、なければ最初の有効な項目。上下・Home・End は無効な項目を飛ばす。開閉・外枠・Esc は Popover | 行の高さ 34px を保つ（D の上部の帯では 43〜44px。44px に広げない指示による）。粗いポインターでは共通のタッチ規則により44px |
| Menu Item | 作業先の切替の項目（現在値、補足、管理） | 呼出し側が「✓ 」を文字で付ける。補足・末尾の印を持たない | 先頭の印（✓）・図柄・本文・補足・末尾の印（›）を Menu Item が描き、呼出し側は内容だけを渡す | 人の判断で D に合わせ、現在値の文字は強調文字の色（Default で白に近い）にし、別画面へ進むコマンド（›）の下に区切り線（操作枠の色、1px）を引いた。管理の文字色・文字の大きさ（D は強調色・14px）は変えていない |
| Navigation Item → Icon Button の Navigation | サイドバーの機能の入口 | 独立した部品。Icon Button に `placement="rail"` を渡して作る | Icon Button の Variant（`behavior="Navigation"`、`current`）。`aria-current` だけを持ち、`aria-pressed` との同時指定は型で禁止。`placement` は内部の属性にした。現在地の印の幅を Token にした | 角丸 6px（D は 5px、Deep Lagoon は 3px）は人の判断で維持。焦点の色と位置は共通の焦点の規則を優先して変えていない。現在地の印の幅は人の判断で List の選択の印と分けた（専用の `size.rail-marker`、値は 3px のまま）。画面 SCR-000021 の8項目は Default・Deep Lagoon で寸法・色・印とも変更前と同じ |

### Token の旧新対応

変更前は52件、変更後は82件。
全件が `Semantic/Components/{部品}/{Variant}/{部位}/{属性}[/{状態}]` の形で、全件に CSS の利用先がある。

| 変更前 | 変更後 | 理由 |
|---|---|---|
| `NavigationItem/Primary/Container/Width`・`Opacity`（3件） | `IconButton/Navigation/Container/Width`・`Opacity` | Icon Button へ移した |
| `NavigationItem/Primary/Text/Color/Default`・`Selected` | `IconButton/Navigation/Icon/Color/Default`・`Selected` | 文字を持たず、図柄の色だけを決めるため |
| `NavigationItem/Primary/Background/Color/*`（8件） | `IconButton/Navigation/Background/Color/*` | Icon Button へ移した |
| `NavigationItem/Primary/FocusRing/Color`・`Width` | `IconButton/Navigation/FocusRing/Color`・`Width` | Icon Button へ移した |
| なし | `IconButton/Navigation/Container/Radius`、`Marker/Width` | 直書きの角丸と現在地の印の幅を Token にした（印の幅は後に `size.rail-marker` へ分離） |
| `Tabs/Anchor/Background/Color/*`（4件） | `Tabs/Anchor/Background/Color` | 背景を塗らないため状態を分けない |
| なし | `Tabs/Anchor/Text/FontSize`、`Container/*`（3件）、`List/Gap`、`Indicator/*`（3件） | D の寸法と下線を Token にした |
| なし | `Tabs/Primary/Container/Gap`、`List/Gap`、`Indicator/Width` | 直書きの間隔と下線を Token にした |
| なし | `Tabs/Primary/Text/Color/Hover` | Hover の文字色を D に合わせた（選択中の文字色を参照） |
| `Breadcrumb/Primary/Text/Color` | `Breadcrumb/Primary/Text/Color/*`（3件）と `Background`・`Container`・`FocusRing`・`Separator`・`Current`（14件） | 祖先の操作、区切り、現在地を分けた |
| なし | `MenuItem/Primary/Container/Gap` | 図柄・本文・補足の間隔 |
| なし | `MenuItem/Primary/Divider/Color`・`Width` | 別画面へ進むコマンドの下の区切り線 |
| `Tabs/Primary/Container/PaddingInline`・`PaddingBlock` の参照先 | `space.cell-x`・`space.hunk-y` から `space.tab-x`・`space.tab-y` へ | 人の判断で余白を 8/10px の候補にし、ほかの部品と分けた |
| `MenuItem/Primary/Text/Color/Selected` の参照先 | 選択文字の色から強調文字の色へ | 現在値の文字色を D に合わせた |

Navigation の15件は、移した後も6テーマすべてで値の参照が変更前と同じである。

### 角丸の分割

| Token | 用途 | 値 |
|---|---|---|
| `Semantic/Base/Interactive/Control/Radius`（`radius.control`） | 操作の角丸 | 6px |
| `Semantic/Base/Structural/Floating/Radius`（`radius.floating`） | 補足表示（Tooltip）とメニュー（Popover）の浮く面 | 6px |
| `radius.logo`（Side Bar の Logo/Radius） | サイドバーのロゴの印 | 6px（D は 7px。人の判断で維持） |
| `radius.thumb`（Scroll Area の Thumb/Radius） | スクロールバーのつまみ | 6px |

値は変えていない（108ページ・474値で変更前後の差0）。
Default テーマで一つずつ 11px に変えると、操作の角丸は操作だけ、浮く面は Tooltip と Popover だけ、ロゴは SCR-000021 のロゴの印だけ、つまみはつまみだけに届いた。

### 仮の値で届く範囲

追加した Token を一つずつ仮の値に変えて11ページを比べ、元に戻した（戻した後の定義ファイルは変更前と同じ）。

| Token | 仮の値 | 変わった範囲 |
|---|---|---|
| `space.tab-icon-gap` | 6 → 13px | Tabs の Primary の項目（Tabs、App Shell、SCR-000021）だけ |
| `space.section-tab-gap` | 12 → 23px | Tabs の Anchor の並びだけ |
| `size.tab-indicator` | 2 → 7px | Tabs の Primary・Anchor の項目だけ |
| `size.section-tab` | 38 → 57px | Tabs の Anchor の項目だけ |
| `space.tab-x` | 10 → 21px | Tabs の Primary の項目（Tabs、App Shell、SCR-000021）だけ |
| `space.tab-y` | 8 → 17px | Tabs の Primary の項目（Tabs、App Shell、SCR-000021）だけ |
| `size.rail-marker` | 3 → 9px | Icon Button の Navigation の現在地の印（Icon Button、Side Bar、SCR-000021）だけ |
| `size.marker` | 3 → 9px | List Row の選択の印（List、SCR-000021）だけ |

現在地の印の幅は、人の判断で List Row の選択の印と分けた。
分ける前は `size.marker` を共有し、9px にすると両方が変わっていた。

### 実操作の確認

| 部品 | 確認 |
|---|---|
| Tabs の Anchor | 2番目・末尾の短い節・3番目・先頭を押して、現在地・焦点（節の見出し）が正しく、閲覧ページの位置は0のまま。手動のスクロールの0・50%・100%で現在地が先頭・2番目・末尾 |
| Breadcrumb | 祖先を押して階層が変わり、焦点が現在地へ移る。最初の位置に戻す操作も動く。閲覧ページの位置と URL は変わらない |
| Menu | 作業先を開くと現在値に焦点、下で次、末尾から無効を飛ばして先頭へ戻る、上・Home・End、Esc で閉じて押した操作へ戻る、Enter で決定。全て無効のメニューでは焦点を置かず、キーは何もしない |
| Icon Button の Navigation | 押した項目が現在地になり、現在地を押し直しても外れない |

### 検証

| 確認 | 結果 |
|---|---|
| Design System（型・ビルド・試験） | 型エラー0、ビルド成功、31件成功 |
| Definitions（型・ビルド・試験） | 型エラー0、ビルド成功、4件成功 |
| 閲覧の契約試験 | 成功（Viewer: OK） |
| Checker | 1,365件のまま（code と path の組で追加0、解消0） |
| 焦点の重ね（6テーマ） | 変更した8ページ・53セルで、印の数・印の付いた要素・実際に Tab で移る要素の食い違いは各テーマ0 |
| 幅と倍率 | 1440・1200・390px と、幅 720px を2倍の密度で描く換算（200% 相当）で7ページを開き、ページの横溢れ・見本のはみ出しは0。1200px 以下では表の内側を横にスクロールする |
| Token | 82件すべてに CSS の利用先があり、6テーマで値が解決する |
| 画面 SCR-000021 | サイドバーの8項目（Default・Deep Lagoon）は、寸法・色・印とも変更前と同じ。表示切替の5項目は、人の判断の後の余白の候補で、幅が D と同じ（作業ツリーで 81 → 85px）になり、高さが 34 → 38px（D は 34〜35px）になった |
| 人の判断の後の調整 | Default で、Tabs の余白 8/10px と Hover の強調色、Menu Item の現在値の文字色と区切り線（1px）が D の値と一致。追加した Token の届く範囲は上の表のとおり。焦点の重ね（Default・Deep Lagoon、4ページ・37セル）の食い違い0、幅と倍率（4ページ）の横溢れ・はみ出し0 |
| 改行コード | 変更したファイルの改行コードはインデックスと同じ |

200% は実ブラウザーの拡大ではなく、幅と画素の密度の換算で確かめた。
読み上げ、実機のタッチは未確認である。
比較の画像は作業用の一時領域に置き、成果物からは参照しない。

追跡が必要なファイル（リリース時のステージで扱う）：

- `04_UI/Design_System/Components/NavigationItem/NavigationItem.tsx` と `navigationItem.definition.ts` はインデックスに追加の形で残り、作業ツリーにはない（Icon Button へ統合した）。
- リリース時のステージでは、この2件を削除としてステージする。
  旧見本の `navigation_item.html` は転送のページとして残す。
- 角丸の分割（roles.ts、6テーマ、Side Bar・Scroll Area の定義、生成物）はインデックスにステージ済みで、その記録（change.md・本書・規則案）はステージしていない。
  レビューと監査は HEAD から作業ツリーまでの差で行う。

### 人のレビューの入口

同じ条件（Default テーマ、1440px）で並べて見る。

- 作業の表示切替の2種：[Tabs の Preview](../../../../04_UI/Design_System/Products/Workbench/Components/Tabs/tabs.html)と、D の計画と作業・ソース管理の表示切替
- ファイルの階層：[Breadcrumb の Preview](../../../../04_UI/Design_System/Products/Workbench/Components/Breadcrumb/breadcrumb.html)と、D のファイルのフォルダーの移動
- 管理のメニュー：[Menu の Preview](../../../../04_UI/Design_System/Products/Workbench/Components/Menu/menu.html)の作業先と、D のソース管理の作業先の切替
- 帯の上の現在地：[Icon Button の Variations](../../../../04_UI/Design_System/Products/Workbench/Components/IconButton/icon_button.html)の Navigation と、[SCR-000021](../../../../04_UI/Definitions/SCR-000021/screen_definition.md)のサイドバー

検査が通ったことと、D と同じに見えることは別に扱う。
人の判断で決めた採否は、部品ごとの表の「許容した差・残る差」に記した。
Tabs の Primary の余白 8/10px は候補で、D と並べて見て採否を決める。
今回の判断の対象外で残る差（Tabs の項目の間隔、Menu Item の管理の文字色・文字の大きさ、Breadcrumb の名称を省略しないこと）は、人の確認で採否を決める。
この2文の Tabs の余白・間隔と Breadcrumb の扱いは、2026-12-25 の[Collections の再設計](#collections-redesign)で置き換えた（高さ36px・間隔6px、Breadcrumb は1行で途中の階層を畳む）。

## 8件の確定判断の反映

対象：Visual Design の8件の確定判断（2026-12-25）と、Variations の全部品の再点検、Guidelines の再構成。
状態：作業ツリーの設計候補。
人の正式承認前。
過去の判断番号と記録は残し、当時の方針を引用する現在の本文だけを改めた。

| # | 確定内容 | 反映先 | 確認結果 |
|---|---|---|---|
| ① | Split Button は Variant を Primary のまま「操作対象」の列で左・主操作（選択状態 OFF・ON）と右・メニュー（開閉状態 OFF・ON）を比べる。Hover・Pressed・焦点は比べる側だけ。右の開閉状態 ON の無効は「—」 | [Split Button](../../../../04_UI/Definitions/CMP-000008/component_definition.md)、見本の描画部品（操作対象の列）、Preview（左右別々の無効） | 15セルで、左の行は主操作、右の行はトリガーに枠1、無効のセルは0。開いたメニューは隣のセルに重ならない。Preview で左を ON にしたまま右を開閉でき、Enter で開くと最初の項目へ、Esc で閉じるとトリガーへ焦点が戻る。左右の無効はクリックしても動かない |
| ② | 排他選択の焦点は選択中で有効な項目に追従する（OFF の行は週・小、ON の行は日・中）。無効の項目には描かない | [Segmented Control](../../../../04_UI/Definitions/CMP-000024/component_definition.md)、[Radio Group](../../../../04_UI/Definitions/CMP-000026/component_definition.md)、[Radio Button](../../../../04_UI/Definitions/CMP-000041/component_definition.md)、描画部品 | 16セルとも枠の位置と実際の Tab の到達先が一致（選択中の項目が無効の行は最初の有効な項目）。Edge で日 →（右矢印）→ 週 → Tab で離脱 → Shift+Tab で週 →（左矢印）→ 日 の各段階で、選択値・焦点・枠が一致 |
| ③ | Checkbox・Radio Button の行は最小 36px（タッチ 44px）、印は 16px。長い文は行を伸ばす | [Checkbox](../../../../04_UI/Definitions/CMP-000025/component_definition.md)、[Radio Button](../../../../04_UI/Definitions/CMP-000041/component_definition.md)の定義（標準操作高を参照する MinHeight） | PC 36px・タッチ 44px、説明付きは 47〜48px、印 16px。単独・グループとも同じ。Tabs・Menu Item は 34px（タッチ 44px）のままで変わらない |
| ④ | グループの部品は横軸を代表の「状況」とし、子の状態は子の部品で確かめる | [Checkbox Group](../../../../04_UI/Definitions/CMP-000040/component_definition.md)、[Radio Group](../../../../04_UI/Definitions/CMP-000026/component_definition.md)、[規則案](25_UI.md)、[ひな型](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md) | 状況の名前は Variant・Token の状態に出していない |
| ⑤ | 定義版は原則1リリース1回。承認前は第1版候補、レビューの回ごとに上げない | [定義版の整理](../change.md#定義版の整理と共通規則との照合2026-12-25)、規則案、ひな型 | 版番号は据え置き。現行定義の参照は全件一致。廃止定義の16件の古い参照は廃止時点の記録として据え置く。共通規則との食い違い4件と改定案を変更トレースに記録 |
| ⑥ | 共通の操作の角丸 `Semantic/Base/Interactive/Control/Radius` は6テーマとも 6px | 6テーマの `radius.control` | 13ページ×6テーマで変更前後を比べ、変わった値はすべて 6px、他の値の変化は0。個別の CSS に 6px の直書きはない。Card・Panel・内側の項目の角丸は変えていない。Control Radius を共有する Tooltip と Popover のメニューも 6px になった（Holographic と Deep Lagoon の実物で確認）。サイドバーの署名とスクロールバーのつまみも同じ角丸を参照する。Holographic（パネル 0px）と Deep Lagoon・Clear Sky・Snow White（パネル 4px）では、操作と浮く面の角丸がパネルより大きい |
| ⑦ | Select は Primary・Compact・OnBand（帯の上）・Inline（本文中）。旧 Ghost を OnBand へ改名 | 公開の型、定義、Token、CSS の属性値、ファイル名（OnBand.tsx）と読込み、Preview・Variations、試験、App Shell、画面の見本、UI-000021、[移行対応表](semantic-token-migration.md) | 改名12件と旧 ID の対応を移行表に追加。Select の現行の参照に旧名なし（Button の Ghost と過去の記録は残す）。Deep Lagoon の帯で文字と焦点の枠は背景に対して 8.16:1 |
| ⑧ | 無効は全部品で実際の無効 | 見本の描画（Button・Icon Button・Navigation Item・Menu Item・List Row・Split Button に実際の `disabled`）、規則案、ひな型 | 全71部品の Variations の Disabled のセル35件すべてが実際の無効（`:disabled` または `aria-disabled`）を持つ |

Variations の再点検（全部品）：

- Tree Item は「項目」の列で葉と子を持つ項目の行を作り、子を持つ項目では選択状態と開閉状態の4つの組合せを縦に並べた。
  葉の開閉状態は「—」。
  焦点は項目名に描き、開閉の操作（▸）は Tab で項目名より先に到達する。
- Accordion Item は縦軸を開閉状態（OFF・ON）とし、開いた行だけ本文を示す。
- 開閉状態の列を Variations に持つのは Split Button・Tree Item・Accordion Item・Select（OnBand・Inline）である。
  Board Column・Timeline・Execution Monitor・Dependency Graph・Markdown Viewer・Accordion・Tree は、開閉を含む組立てを場面の比較（縦に並べる表示）と Preview で示し、Preview で開く・閉じるの往復を確かめた。
- Split Button の Variations は、右端に揃えた開いたメニューが隣の列に重ならないよう、全セルの左にメニューのはみ出す幅を同じだけ確保し、状態の列の幅を揃えた（1440px で各 179px）。
  標準の選択欄と日付欄の一覧はブラウザーが描くため、Preview で確かめる。

Guidelines の再構成：

- 親ページ（代表画面と目的別の読み方）と子7ページ（デザインコンセプト、デザインシステムの構造、画面構成、パターン構成図、共通設計原則、ブランドとテーマ、見え方の比較）にした。
- デザインシステムの構造は新設し、全体図、責務、定義の構造、Token の実例、Brand・Theme・Assets の関係を示す。
  Token の実例（Button の高さの参照の連鎖、6テーマの背景色）は生成済みの定義から実行時に読む。
- 旧4ページのうち、ブランド一覧とテーマ一覧は「ブランドとテーマ」の節へ転送する（検索条件とハッシュを引き継ぎ、履歴を増やさない）。
  組み合わせ比較は「見え方の比較」、ブランドとテーマは同じパスのまま統合先にした。
  統合版の旧ハッシュ（#brands・#themes）も統合先の節へ読み替える。
- 見え方の比較では、選択肢が一つだけの切替（現在のブランド）は操作できない。

検証（Guidelines の行を除き、同じ最終の作業ツリーで実施）：

| 確認 | 結果 |
|---|---|
| Design System（型・ビルド・試験） | 型エラー0、ビルド成功、31件成功 |
| Definitions（型・ビルド・試験） | 型エラー0、ビルド成功、4件成功 |
| 再生成の一致 | 2回のビルドで、両方の生成物の SHA-256 が一致 |
| 閲覧の契約試験 | 成功（Viewer: OK）。排他選択の枠の位置、Split Button の行の対象と枠の位置の一致・開いたメニューのセル内の収まり、Guidelines の子7ページ・旧 URL の転送・構造ページの実例の確認を加えた |
| 焦点の数え上げ（全71部品） | Default テーマで切替のある60ページ・346セル。OFF の枠は0（Image の見本の外枠は焦点ではない）、ON で1セルに2つ以上の枠は0。操作できるセル220件で、枠の位置と実際の Tab の到達先の食い違いは0 |
| 6テーマ | Default・Cosmos・Holographic・Snow White・Clear Sky・Deep Lagoon で、焦点の対象になる19ページ・155セルの食い違いは各0 |
| 実際の無効 | 全部品の Disabled のセル35件がすべて実際の無効 |
| 幅と倍率 | 変更した11ページを 1440・1200・390px と、幅 720px を2倍の密度で描く換算（200% 相当）で開き、ページの横溢れ・見本のはみ出し・画面外の入力欄は0。表の内側の横スクロール（ページの横溢れではない）は、1440px で Radio Group、1200px で Split Button・Radio Group・Checkbox Group、200% 相当で7ページ、390px で10ページに出る |
| タッチ環境 | 390px・タッチの模擬で、Checkbox・Radio Button の行は 44px、印は 16px、Tabs・Menu Item は 44px |
| Guidelines | 新8ページ×6テーマ×4幅の192件で横溢れ0・スクリプトのエラー0、旧 URL の転送17件が正しい移動先に着きループなし（Guidelines の再構成の作業時に測定） |
| 単独移送 | Design System だけを写した10ページで、フォルダー外の読込み0、画像の欠け0 |
| Checker | 1,365件のまま（code と path の組で追加0、解消0） |
| 改行コード | 変更した146ファイルの改行コードはインデックスと同じ |

200% は実ブラウザーの拡大ではなく、幅と画素の密度の換算で確かめた。
タッチ環境は実機ではなく模擬で確かめた。
実機のタッチ、読み上げ、組み立てていない画面（計画と作業・設定の JSON・会議・宿題）の全体は未確認である。

追跡が必要なファイル（リリース時のステージで扱う）：

- 未追跡：`04_UI/Design_System/guidelines.tsx`、`Guidelines/structure.html`、`Assets/guidelines.css`、`Components/Select/OnBand.tsx`、`Components/SegmentedControl/segmentedControl.css`、ひな型の `Guidelines/structure.html`。
- 旧 `Components/Select/Ghost.tsx` はインデックスに追加の形で残り、作業ツリーにはない（OnBand.tsx へ改名した）。
- リリース時のステージでは、インデックスの Ghost.tsx を削除としてステージし、未追跡の6件を追加する。
  インデックスだけをコミットしない。

## Inputs 11部品の再設計と焦点の表示の統一

対象：Form Group（CMP-000038）、Form Field（CMP-000039）、Text Field（CMP-000009）、Text Area（CMP-000022）、Select（CMP-000010）、Checkbox（CMP-000025）、Checkbox Group（CMP-000040）、Radio Button（CMP-000041）、Radio Group（CMP-000026）、Segmented Control（CMP-000024）、Date Field（CMP-000027）と、全部品の Variations の焦点の表示・Link（CMP-000035）の無効。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版は上げていない（版の扱いは[8件の確定判断](#8件の確定判断の反映)の⑤で確定した）。
11部品の ID は維持した。

### 変えたこと

| 対象 | 変更 |
|---|---|
| Text Field | Variant を Primary・Search とし、Search の印の色を弱めの文字色にした。面は作業面の色（trial.27 と同じ）。消去はブラウザー標準だけを使う。 |
| Text Area | 高さを標準操作高に固定せず、最小高から縦に伸縮する。`code` で等幅の書体（設定の JSON）。 |
| Date Field | Variant を Date・DateTime とした。値の形式と地域の表示が違い、外観の Token は共有する。Form Field の中でも地域を入力欄の下に示す。開いたカレンダーはブラウザーが描くため開閉状態を持たない。状態は Default・ReadOnly・Disabled・Invalid。 |
| Select | Variant を Primary・Compact・Ghost（現 OnBand）・Inline とした。Compact は絞り込みの帯で左右の余白だけを詰める。Ghost・Inline は独自のメニューで、Variations の開閉状態 ON はメニューを開いたまま並べる。Primary・Compact の一覧は OS が描くため固定しない。 |
| Segmented Control | Variant を Primary（日／週、外寸 36px）と Compact（小／中／大、外寸 30px）とした。選択中は強調色で塗り太さ 700、選んでいない項目は 500。無効は項目の input の `disabled`。 |
| Checkbox・Radio Button | 印を 16px、Label を Text の BodyMedium にした。項目単位の背景・不透明度・焦点の Token を Radio Group から Radio Button へ移し、余白と間隔を新設した。名前は label の文だけとし、説明は別の id で関連付ける。 |
| Checkbox Group | 件数を見出しから分け「選択 N 件（変更できない k 件を含む）／全 M 件」とした。グループのエラーを fieldset に関連付ける。 |
| Radio Group | 見出し・説明・エラーと項目を囲む枠だけを持つ。候補が消えた場合はグループのエラーとして示す。 |
| Form Field | 説明とエラーを別の行・別の id とし、`aria-describedby` に両方を入れる。未操作の空欄に初期エラーを出さない。無効のときはエラーを出さない。 |
| Form Group | fieldset と見出し・説明。Variant を Vertical・Horizontal とした。Horizontal は狭い幅で折り返す。狭い幅は表示の条件として Variant にせず、Preview の表示幅で確かめる。Variations は他の部品と同じ Variant の表で、両方を同じ幅で描く。 |
| 読取専用 | ReadOnly の状態を加え、無効と分けた（Tab で到達でき、値を選択・複写できる）。見た目は通常の境界を保つ。 |
| 利用先 | 絞り込みの帯の検索を Search、状態・担当者の選択を Compact、名称列の幅を Segmented の Compact へ移した。 |
| Variations | 縦軸を Variant・選択状態・開閉状態とし、成り立たない組み合わせを「—」で示す。状態の見出しに ReadOnly を加えた。 |
| 焦点の重ね（全部品） | 切替は初期 OFF。ON で操作できる見本の対象に枠を一つだけ描き、無効には描かない。描いた見本に焦点を受ける要素がないセルも対象外とする。操作できる見本がない部品は切替を出さない。実際のキーボードの焦点は動かさない。 |
| Link の無効 | Tab で通過させ、理由を隣に文字で示す。移動先が不明な Link は警告を示したまま到達できる。 |

### 焦点の不具合の前後

| 不具合 | 変更前 | 変更後 |
|---|---|---|
| Link の無効に Tab で到達する | 到達した | 通過する（実際の Tab 操作で0回） |
| Radio Button の枠 | 0個 | 単独・グループとも1個 |
| Segmented Control の枠 | 日と週の両方 | 比較の対象（日・中）だけ（当時。後に確定判断②で選択中の有効な項目へ変更） |
| Split Button の枠 | 左右に同時 | 左だけ（右の展開は Preview で確かめる。当時。後に確定判断①で右の行を追加） |
| Identifier の Copyable の枠 | 0個 | 中の Icon Button だけ1個 |
| 入力エラーの見本 | — | 焦点を重ねてもエラーの境界の色を保つ（枠は境界の内側） |

原因は共通の描画部品にあった。
状態の印を付ける要素の取り違え、見本どうしで共有した `name`、複数の要素への焦点の印、無効の見本で属性だけを付けた描き方の4つである。
描画部品は焦点の対象を一つに絞り、無効・読取専用・入力エラーは部品の実物の属性で描くようにした。

### 焦点の数え上げ（全71部品）

- 母集団は Design System のカタログ（71部品）。
- 「焦点を重ねる」OFF では全部品で枠0。
- ON では、操作できるセルごとに枠1、無効のセルと操作できない見本（Identifier の Primary）は枠0。
- 切替を出さない部品（操作できる見本がない）：Text・Badge・Icon・Image・Avatar・Line Chart・Distribution Bar・Notice・State View・Progress Bar・Divider。
- Image の見本の外枠は焦点ではなく、OFF・ON で変わらない。

### Token の変更

- 廃止2件・改名17件・新規141件（[移行対応表](semantic-token-migration.md)）。
- Radio Group の項目単位の値は Radio Button へ、Date Field の Primary は Date へ、Segmented Control の最小高は外寸の高さへ移した。
- Text Area の高さと文字の大きさは廃止した。
- Form Group の値は Primary から Vertical へ移し、Horizontal は Vertical を参照する。
- ID を変えずに意味か値を変えた行（Radio Group の外枠の余白、印の 16px など）は移行対応表の読み方に示した。
- タッチ環境では `size.row-action` も 44px にし、Button 系の再設計で Tabs・Menu Item の操作領域が 34px に縮んでいたのを戻した。
- Segmented Control で外枠と項目の面が同じ部位名（Background）を使い、項目の状態別の値が出力から消えていたため、外枠を Track へ分けた。
  同じ衝突を検出する試験を加えた。

### 選定案と違う値・判断の記録

| 対象 | trial.27 | 変更後 | 理由 |
|---|---|---|---|
| Segmented の Primary の外寸 | 74×34 | 74×36 | 単行の標準操作高に合わせた。項目は 33×28 → 33×30。 |
| Segmented の外枠の角丸 | 6px | 共通の操作の角丸（6テーマとも 6px） | 確定判断⑥で共通の操作の角丸を 6px にし、原本と一致した。 |
| Segmented の Compact | 82×30 | 82×30 | 一致。タッチ環境では 44px にした。 |
| チェックの印 | 17px | 16px | 偶数の寸法に揃えた。 |
| 検索欄 | 628×34、図柄は左から10px | 569×36、図柄は左から9px | 高さは標準操作高。幅は画面の配置で決まり、今回の対象外。 |
| 読取専用の境界 | 特別な見た目なし | 通常の境界（`ReadOnly` は Default を参照） | 状態を Token として持ち、将来の変更点を残す。 |

### 検証

| 確認 | 結果 |
|---|---|
| Design System（型・ビルド・試験） | 型エラー0、ビルド成功、31件成功 |
| Definitions（型・ビルド・試験） | 型エラー0、ビルド成功、4件成功 |
| 閲覧の契約試験 | 成功（Viewer: OK）。焦点の回帰（上の不具合と、入力エラーの境界、Link の Tab、入力系の6部品の枠の数）を加えた |
| 6テーマ | Default・Cosmos・Holographic・Snow White・Clear Sky・Deep Lagoon の各テーマで、11部品と Link・Identifier・Split Button の14ページの焦点の枠の数を数え、期待との差は0件（指摘への修正を終えた版で測り、Form Group は表に変えた後に6テーマで測り直した） |
| 焦点の数え上げ（全71部品） | Default テーマで331セル（切替のある60ページ）を数え、期待との差は0件（Form Group を表に変えた後の版で測った。表にしたためセルが1つ増えた） |
| Checker | 1,365件のまま。UI 定義と SPEC の対応の照合値の不一致1件は、部品の定義を変えたため実際の値だけが変わった（変更前からある指摘） |
| 幅と倍率 | 11部品のページを 1200px・390px・200%（720px 相当を2倍）で開き、ページの横溢れ、見本のはみ出し、画面外の入力欄がないことを確かめた |
| 改行コード | 変更したファイルの改行コードはインデックスと同じで、混在はない |

再現手順：

1. `04_UI/Design_System` と `04_UI/Definitions` で `npx tsc --noEmit -p .`、`npm run build`、`npm test` を実行する。
2. リポジトリ直下で `node 99_Roadmap/Changes/CHG-000083/ui-review/viewer-contract.test.cjs` を実行する。
3. 各部品のページの Variations で「焦点（Focus）を重ねる」を切り替え、枠の数を見る。
   Link の無効は Preview の「操作」を「無効」にして Tab で巡る。

### 規則案とひな型

- [規則案](25_UI.md)の Variations の項に、縦軸の開閉状態、「—」、OS やブラウザーが描く一覧の扱い、焦点の重ねの規則、Link の無効、入力の項目の関連付けと読取専用、表示の条件を Variant にしないことを加えた。
- [ひな型](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md)の Variations と焦点の記入欄に、焦点の対象の種類の例（単一・複数のうち一つ・子だけ・対象なし）を加えた。

### 独立レビューと監査

- 独立レビュー、文書監査、不足影響監査を同じ改訂に行い、結果を一つの修正方針にまとめて各確認者へ再提示し、整合を確かめてから直した。
- 直したこと：部品の定義と見本のページ（型と操作の入口、部位の一覧、構成部品の Text）、Link の定義、Form Field の無効時の関連付け、Date Field の地域、Checkbox・Radio Button の名前と説明の分離、Radio Group の候補の消失のエラー表示、必須の表記、件数の数え方、規則案の文言。
- Select の Ghost・Inline を Variant とした記述（[全体設計](../../../../04_UI/Definitions/UI-000021/ui_definition.md)の共通枠）は、確定判断⑦で OnBand・Inline に改めた。

### 判断待ち（2026-12-25 に確定）

次の8件は[8件の確定判断](#8件の確定判断の反映)で確定した。
当時の現状と選択肢を記録として残す。

| 対象 | 現状 | 選択肢 |
|---|---|---|
| 定義版 | 11部品と Link の版を上げていない | 当時は未決の版の扱いの判断（旧番号の判断⑦。今回の8件の確定判断の⑤で確定）に従った |
| Segmented の外枠の角丸 | テーマごとの角丸（Default で 5px） | 維持する／trial.27 の 6px に戻す |
| Select の Ghost・Inline | 外観（境界・前景・焦点の色）が違うため Variant | 維持し規則案に例を足す／置き場所として Variant から外す |
| ネイティブの無効の範囲 | Inputs は実物の `disabled`、Button などの見本は無効の見た目だけ | 全部品へ広げる／Inputs だけと規則案に書く |
| Split Button の左右 | 比較の対象は左だけ、右は Preview で確かめる（見本ごとに対象を指定する入口は未使用） | 左だけにする（入口を外す）／右の行も作る（入口を使う） |
| 排他選択の焦点の位置 | 選択していない行でも、比較の対象（日・中）に枠を描く | 維持する／選択中の項目に描く／選択した行だけ重ねる |
| Checkbox・Radio の行の高さ | 34px（タッチ環境では 44px） | 維持し規則案に単行の操作から外すと書く／36px にする |
| グループ部品の横軸 | 「状況」（未選択・検証エラー・無効など） | 複合部品の例外として規則案に書く／状態名の列へ寄せる |

Date Field の開閉は、開いたカレンダーをブラウザーが描くため状態に持たない扱いで、規則案・定義・見本の注記が揃っている（利用者の指摘への回答）。

### 未確認・後続

- 実機のタッチ操作、読み上げは未確認である。
- 計画と作業・設定の JSON・会議・宿題の画面は、まだ画面の設計がない。
  部品の見本と Preview で確かめ、組み立てた画面での確認は画面の設計時に行う。
- パターンの定義が参照する部品の版の一部は現行と違う（廃止・移行済みの定義の16件で、廃止時点の版の記録として据え置く。[定義版の整理](../change.md#定義版の整理と共通規則との照合2026-12-25)）。
- Segmented Control の CSS ファイルは未追跡で、リリース時のステージで追跡に加える必要がある。
- 見本専用の `pinned`（メニューを開いたまま固定する）は製品の画面では使わない。

## Button 系の再設計と単行コントロールの標準操作高の統一

対象：Button（CMP-000005）、Icon Button（CMP-000006）、Split Button（CMP-000008）、Text Field（CMP-000009）、Select（CMP-000010）と、その利用先・Variations・規則案・ひな型。
状態：作業ツリーの設計候補。
人の正式承認前。
定義版は上げていない（版の扱いは[8件の確定判断](#8件の確定判断の反映)の⑤で確定した）。

### 変えたこと

| 対象 | 変更 |
|---|---|
| 標準操作高 | `Base/Interactive/Control/Height` を 34px から 36px にし、各部品の外寸はこれへ別名で結ぶ。 |
| 単行でない操作 | タブ・メニュー項目・選択肢の行・期間の切替は新しい寸法 `size.row-action`（34px）へ分け、高さを変えない。タッチ環境の 44px は当初漏れており、後の Inputs の再設計で戻した。Text Area は長文入力の寸法（64px）へ結び直した。 |
| Button | Variant を Primary・Secondary・Danger・Toggle に限定。Ghost・文字リンク型と密度（Standard／Compact）を撤去。左右の余白 8px、文字の大きさは Text に任せる。 |
| Icon Button | Toolbar を Primary へ改名。固定の幅・高さをやめ、上下左右の余白 8px と中身の寸法で外寸を決める。図柄の色は Icon Color。 |
| Split Button | 外枠一重・高さ 36px。左は Button の Toggle、右はメニュー。Part を MainButton・MainBackground・MenuButton・MenuBackground へ移した。展開は右の `aria-expanded="true"` でも効くようにした。 |
| Text Field・Select | 外寸 36px、中身を上下中央。表示ラベルを Text の Variant で描き、部品側の文字の大きさと検索の図柄の寸法の上書きを撤去した。 |
| Link | 焦点の輪が文字・図柄に重なっていたため、外側に 2px 離して描く。 |
| Ghost の利用先 | 実行モニターの行は Menu Item、Markdown の本文中の参照は Link（画面内で開く `onClick` を追加）、「未コミットは作業ツリーへ」は Secondary へ移した。 |
| Variations | 共通の描画部品に選択状態の列（OFF・ON・—）、同じ Variant の縦の結合、表の近くの焦点の切替を加えた。焦点は無効の見本に描かない。Split Button の表は左の切替を基準にする（当時。後に確定判断①で左右の行に変更）。 |
| 追加3点 | Icon・Avatar の Variant 名の下に解決した外寸を表示。Avatar の画像の見本を架空の人物の図に替えた。Link の Hover・Pressed を照合した（下記）。 |

この表の Variations の縦の結合は、2026-12-25 の[閲覧の変更](#collections-redesign)と[再設計](#work-views-redesign)で、結合しない表示に置き換えた。

### 外寸の計測（Default テーマ、1440px）

| 対象 | trial.27 | 変更前 | 変更後 |
|---|---|---|---|
| 盤面の Button（フェッチ） | 72×32 | 68×34 | 70×36 |
| 危険操作（変更を破棄） | 81×34 | 81×34 | 83×36 |
| Split Button の外枠（複数選択） | 98×34 | 98×34 | 100×36 |
| Icon Button（更新） | 34×34 | 34×34 | 36×36 |
| Icon Button（識別子のコピー） | — | — | 32×32 |
| プロフィール（操作領域） | 32×32 | 44×46 | 48×48 |
| Avatar 本体 | 32×32 | 32×32 | 32×32 |
| 検索欄 | 628×34 | 568×34 | 568×36 |
| 上部バーの選択欄（リポジトリ） | — | 69×34 | 69×36 |
| 上部バーの帯の高さ | — | 48 | 48 |
| 一覧の先頭の行の位置 | 253 | 253 | 257 |
| 群の見出しの開閉 | — | 24×34 | 24×34 |

- 1200px・390px でも同じ外寸で、ページ全体の横溢れはない。
- 390px では、ステージ済みの見出しの「複数選択」が次の行へ折り返し、trial.27 と同じ並びになった（変更前は見出しの右に並んでいた）。
- 6テーマで盤面とサイドバーを変更前と並べ、配置・色の崩れがないことを確かめた。
- 実際に表示した Edge の 200%（1440・1200px の窓）で、作業ツリー・変更レビュー・コミット履歴・プッシュ・破棄の確認と5部品の詳細を撮り、横溢れ・切れ・スクリプトの例外がないことを確かめた。
- Split Button は、メニューを開いても左の切替が変わらず、展開中は右の背景が変わり、Esc で閉じて右に焦点が戻ることを確かめた。

### 選定案と違う値・判断の記録

- Split Button の矢印を Icon の XXSmall（12px）とした（原本は 13px）。
- 群の見出しの開閉は親（平面のパネル）が幅 24px・高さ `size.row-action` を指定する。Icon Button の余白だけでは操作領域が 24×16px に縮むためである。
- 実行モニターの開閉、日付欄、区分の切替は単行の操作として 36px にした。
- 上部バーのアイコンだけの外観の選択（Select の Ghost、現 OnBand）は 34×36px で正方形にならない。新しい Variant は作らず、制約として記録した。
- サイドバーのプロフィールの Avatar の色・焦点の色は、帯の上の読みやすさのためサイドバーが持つ。
- Variations の選択状態の列は横移動で固定しない（固定するのは Variant の列と列見出し）。
- Link の Hover と Pressed は同じ見た目のまま残した。
  trial.27 では押下時の明るさの変化をボタンにだけ当てており、リンクには当てていない。
  6テーマで現行と押下時の明るさを変えた案を撮って比べ、原本どおりとした。
- Link の Disabled は当時、理由を読み上げられるよう実物でもフォーカスできた。
  後続の焦点の表示の統一で、Tab で通過させ理由を隣に文字で示す形へ改めた（[経緯](#inputs-11部品の再設計と焦点の表示の統一)）。

### 検証

| 確認 | 結果 |
|---|---|
| Design System（型・ビルド・試験） | 型エラー0、ビルド成功、30件成功 |
| Definitions（型・ビルド・試験） | 型エラー0、ビルド成功、4件成功 |
| 閲覧の契約試験 | 成功（Viewer: OK。Inputs の再設計後の作業ツリーで確認） |
| ひな型からの再現 | 閲覧の契約試験の中で、ひな型を一時領域へ複写して確認 |
| Checker | 1,365件のまま（追加0・解消0。Inputs の再設計後の作業ツリーで確認）。Biome は 04_UI と ui-review を対象外とする設定のため適用しない |
| 旧名の横断検索 | Button の Ghost・密度、Icon Button の Toolbar、Split Button の旧 Part、検索の図柄の寸法は製品の設計・見本に残っていない（Select の Compact と Ghost（現 OnBand）は維持する Variant） |

### 規則案とひな型

- [規則案](25_UI.md)に、種類・選択・状態・焦点・中身・置き場所の区別、標準操作高と部品の余白、複合部品の親子の所有、Variations の表、選定案との比較、解決した寸法と見本の選び方の6点を加えた。
- [ひな型](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md)に同じ観点の記入欄を加え、Checkbox の見本の Variations を選択状態の列を持つ表にした。
  UI 定義の確認項目に、選択なし・選択あり・混在の3つの部品で表を確かめる項目を加えた。
- 移行の対応は[Semantic Token の移行対応表](semantic-token-migration.md)に加えた。

### 未確認

- キーボードだけでの全操作、読み上げ、実機のタッチ操作は未確認である。

## ds.6｜Visual Design Viewer v10 と共通ひな型（改定候補）

[統合閲覧の規則案](25_UI.md#統合閲覧の入口と個別の使い方)と[ひな型](template/04_UI/02_Visual_Design.html#Checkbox)を同期した。以下の旧記録にある部位図・閉じた末尾表は当時の評価条件。現在の詳細は操作見本、Variations、値、関係の4章。部位と描画先の定義は残し、部位図による絞り込みは要求しない。

| 照合 | 方法と範囲 |
| --- | --- |
| 共通資材 | ひな型と配布先の統合・単独用 reader.css 計4ファイルは同一。ひな型の一覧・詳細・意味別・図柄の6ページで相対参照41件の実在と文書内の識別子重複なしを確認。 |
| 操作 | Edge 159・ローカル直接起動、1440／390px。ひな型の単独2詳細で章移動、統合で Checkbox → Split View → Checkbox を確認。Night を維持し、固定帯の下に章見出しを表示。提供元なしの模擬条件でもテーマを変更できた。 |
| 独立レビュー後の是正 | 単独閲覧のリンク移動で既定テーマに戻っていたため、単独配布先の閲覧中だけ選択を保持。単独の Checkbox → Split View → Checkbox で Night を維持し、明示した Sand が優先。実物のみ・埋込には単独の選択が伝わらず、無効指定・保存不可時は Default。統合での往復も再確認。 |
| 回帰 | リポジトリ直下で `node 99_Roadmap/Changes/CHG-000083/ui-review/viewer-contract.test.cjs`。旧「外観」指定を Button の Variant に更新。ひな型の検索・解除、4章の順序と現在地、関係の件数、製品のみの表示、Button の両密度で横移動時の行名固定を確認する。 |
| 限界 | 関係は定義上の直接参照。実装全体の依存解析ではない。ひな型2例に独自の値はなく、全テーマの値を持つ製品の表は置き換えない。実機・読み上げ・全製品の外観一致はこの同期では未評価。 |

<a id="text-d27"></a>

## ds.6｜文字の移管（Text 第2版・未承認）

[文字見本](../../../../04_UI/Design_System/Products/Workbench/Components/Text/text.html) ／ [部品定義](../../../../04_UI/Definitions/CMP-000034/component_definition.md) ／ [ソース管理](../../../../04_UI/Definitions/SCR-000021/screen_definition.md)

**画面ごとの文字の役割を維持する案。** 対象名と指標は同じ24pxでも行高32.4／39.6px、画面名と詳細主題は情報階層が異なる。長文・一覧は読み進め方、コード・識別子は改行と操作が異なるため、従来の6用途に8用途を追加。見出しレベル・文字色・数値整形・状態記号・コピーを組版へ混ぜない。テーマの基本色142件・共通の意味38件は据置。親別組版は実測に対応する候補で、複数の役割に同値があっても自動採用しない。

|対象|観測と処置|
|---|---|
|画面名・件数|サマリー22/700/36.3 → 統一案20/700/31、見出し件数13/900/21.45 → 13/700/21.45。縮小・減量は未採用。実行件数14/700/23.1と選択件数12/400/18を分離。|
|一覧・差分|ファイル名14/500/20.3、パス12/400/17.4、差分13/400/21.45。ツリー補足の M は通常書体12/400/18.6。変更行の等幅 M は別の状態記号。仮名に新規IDを与えず、行の部位と画面側の意味に分けた。|
|実装境界|入力欄・選択肢はネイティブのまま。ダイアログ、件数、タブ、操作ボタン、識別子と一覧、差分、組立済み画面へ接続。未組立の機能は組版候補まで。取得失敗・空や動的表示は試行の分岐を参照し、今回の観測外を合格に含めない。|

### 再現と限界

1. D trial.27 固定。添付の75条件をオフラインの Edge 159、Default、1440／390×900、書体読込後に再現。画面・末尾DOM・出力種・採取文（長文は前方照合）・書式で、具体的な状態を優先し重複使用せず突合。busy と記された条件は添付の件数と概要に合わせ通常の3件を使用。2,677行7,210断片で観測10項目一致。主要値一致2,803、変更候補4,138、ブラウザ依存68、親の部位201。実フォント報告は7,209断片の要素で取得（子を含む。会議入力 R2258 は未取得）。
2. 幅ごとの生成CSSから同一用途のサイズ・太さ・行高を実測し、該当値のみを原本の一時DOMに投影。単一候補5,452、複数候補1,315。位置、外寸、文字矩形列、縦横のはみ出し判定の変化0。非該当は変更せず。親の配色・字間・書体・折返しを維持した組版単体の比較であり、移植後の全画面一致ではない。ネイティブは外寸までで、内部の行箱は未確認。
3. 同じ条件で添付統一案を一括適用（normal も倍率指定、親の部位は直接変更なし）。周辺への波及を含め5,890断片で矩形等が変化、うち31で矩形数変化。矩形数と実際の改行位置は同義でなく、クリッピングの目視・字形の画素一致は全件未確認。固有差24行174断片は日程軸152、文書16、ログイン4、空状態2。固定軸・文書内のリズム・限定入口の例外を一律の基準にせず、各利用側の組立時に再照合。
4. 文字見本とソース管理の直接起動、1440／1200／390pxとブラウザ200%（実効705px）、6テーマ。見本の選択前後の文字色・太さ、フォーカス、無効、計測値とページ横溢れを確認。390pxのタブは画面固有の相対縮小を外し12/700/18.6に復帰。両プロジェクトの型検査・生成・試験30＋4件成功。実機・読み上げ・全動的状態と他画面の実組立、親候補の最終確定は未実施。

5. 実行時に7,180断片のDOM挿入元を取得。残る30は計画と作業で実行モニターを差し替える経路（work-desk.js:316 → monitor.js:32）を静的照合。共通描画の挿入元と文字列を作る関数は別であり、全ての生成行・親の種類を確定したわけではない。
6. 独立レビュー・文書監査・不足影響監査の初回指摘は、この検証への参照追加と汎用の区別色・名前変更記号の分離。数字幅の継承差も是正。R は実データ例がないため、行の記号と状態属性を検証時だけ差し替え、6テーマで通常・ホバー・選択と組合せの色・太さ・外寸が変わらないことを確認。実画面のMの色には微差が残る。名称の省略、差分の空白、パスの改行は利用側の差として残し、文字単独の一致と区別する。

<a id="detail-ds6"></a>

## ds.6 閲覧再編の続き｜実物から種類・部位を読む

開始点は前回の閲覧候補（7b1809b6d3ad）。[統合入口](../../../../04_UI/02_Visual_Design.html#Button)・[単独入口](../../../../04_UI/Design_System/Products/Workbench/Guidelines/index.html)・[Button](../../../../04_UI/Design_System/Products/Workbench/Components/Button/button.html)・[Text](../../../../04_UI/Design_System/Products/Workbench/Components/Text/text.html)・[Badge](../../../../04_UI/Design_System/Products/Workbench/Components/Badge/badge.html)・[Semantic](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html)。選定した D trial.27 の変更、製品との一致判定、定義の承認ではない。

### 閲覧環境で直した点

- 一覧・詳細の用途を同じ閲覧用情報に集約。各 HTML の旧説明や構成キーの文は元資料として保持し、閲覧時は旧章を外して構成部品・型の補足だけを折り畳む。文字・余白・寸法・形状の採寸例は Semantic 下部に維持。名称の探し方は表、採寸結果は検証、操作領域と密度の原則は Guidelines への移動候補。
- Preview は局所条件と利用幅を選び直せる一つの文脈に変更。Button の既定は Secondary。外観・動作・密度を分け、切替だけ選択状態を指定。Text は書式6種と件数出力を分離。Badge は外観2種→丸印の色の順。比較のための分類は製品の入力契約ではない。
- 部位図は単一の実物上で一つの強調を切り替える。表は初回全体を閉じ、部位選択で所有者内を絞る。独自定義のない2方式は構成部品へ。横断表は初回PCで Surface の3値を6列、390幅では1列。詳細と横断の値・コピー・参照処理を共用。
- 規則改定案とひな型では単一見本・独立した比較軸・初期化の範囲・元の検索条件への復帰・検証粒度を共通化。ひな型の例は実物と比較の操作を分け、ページ再読込による初期化を廃止。

### 再現条件と確認結果

| 区分 | 観測 |
| --- | --- |
| 構造・条件 | Edge 159 で65部品＋6パターンの目次と本文、冒頭用途、比較・見本の存在、先頭の条件を2番目に変更して初期化、専用表の初回非表示、部位の描画先を巡回。初回に図の対象がないのは独自定義のない SinglePaneView・ThreePaneView と開いたときだけ現れる Dialog・Popover・Tooltip。 |
| 代表表示 | 統合・単独で Button、Text、Badge の変更前後。上記3件と TextField、FilterBar、Tooltip、Dialog、Split View、List、Popover は Chrome 159 の1440・1200・390幅、Edge 159 の200%（720×450相当）、6テーマで外枠・固定部・テーマを測定。横長の比較表は内部で横送り。実機ではない。 |
| 操作 | Cosmos の Button を Primary・Toggle・Compact・ON に変更し初期化。Cosmos のまま Secondary・通常操作・標準に戻る。TextField の入力は初期化で月次報告に戻り、入力焦点の実線は外側2pxのみ。FilterBar は絞り込み後解除、Tooltip は Tab で表示。Dialog は Esc で起点に復帰。Split View は右キーで境界831→851px。 |
| 参照 | Primary の Border 4、Background 4、Text 3、CompactContainer 1、FocusRing 2末端を確認。FocusRing/Color でコピーした完全名、6列の値と Base の参照先が横断表と一致。統合で Base→Cyan/Sky/Solid から履歴を2回戻り、経路と縦1587pxを復元。閉じて再訪すると表は閉状態。 |
| 再生成 | Design_System・Definitions 各 npm run typecheck / build / test（29件・4件）。既存依存を使う独立配置でも共通設計を再生成しバイト一致、直接起動。試行原本と原始色・派生定義は着手前と同じ。 |

### 製品定義・実装に残る問題

| 対象・条件 | 期待と現状／次に判断すること |
| --- | --- |
| Button の Ghost・Toggle・Compact | 外観ごとの優先度を識別したい。Ghost は専用色・枠がなく標準描画が残る。Toggle は押下属性があるため通常外観の指定対象外。密度は外観と別。専用外観の要否、切替の優先規則、共通寸法の所属を確認する。 |
| Text の Mark・Ink・Count | 書式と意味を区別したい。本文の種類ではない記号・増減色・件数専用表示・親操作のラベルが同じ所有者に混在。次に試行版の全使用先と照合し、書式と意味色の境界を判断する。 |
| Badge の Dot | 記号と文字の色の由来を別々に追いたい。文字は共通で丸印のみ意味色。独自の部位定義が必要か判断する。 |
| FilterBar と RadioButton | 配置条件を外すと定義の対象がない。外側の余白は共通枠、選択印はグループ配下。親を含む見本で再現し、単独時の責務を別途確認する。 |

### 未確認

全71件の全組合せの目視とキー操作、実機・読み上げ、最上位に開く浮動面・ダイアログの全位置での図との重なり、各部品と試行版の画素一致は未判定。範囲線は閲覧補助で製品の計測仕様ではない。

### 独立レビュー・文書監査・不足影響監査の是正

初回の指摘を受け、Ghost の通常操作に他の外観の値を表示しないよう専用部位の選択を止め、明示的な Secondary 切替を付けた。部位の選択と枝の開閉を分離し、Viewer 契約試験では比較表でなく Preview の実物に限定して色を照合。統合・単独の Edge で Ghost → 明示切替 → Danger/Text 検索（縦1030px）→ FocusRing（Secondary のみ2件）→ 親を閉じる → 部位解除で元の検索2件・縦1030pxに復帰。CompactContainer は共通の1件。ひな型は通常操作・無効比較・局所初期化を分けた。

<a id="reading-ds6"></a>

## ds.6 閲覧再編｜D trial.27 基準・人間レビュー待ち

[統合入口](../../../../04_UI/02_Visual_Design.html#Button) ／ [単独入口](../../../../04_UI/Design_System/Products/Workbench/Guidelines/index.html) ／ [Button](../../../../04_UI/Design_System/Products/Workbench/Components/Button/button.html) ／ [Semantic](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html) ／ [Primitive](../../../../04_UI/Design_System/Products/Workbench/Tokens/palette.html) ／ [Icons](../../../../04_UI/Design_System/Products/Workbench/Icons/index.html)。対象は作業ツリー（基点 cc117ab05）。試行原本55ファイル・原始色と派生定義2ファイルは着手時と同一。製品の見た目・責務・正本のID・承認状態は変更していない。

| 以前の情報 | 閲覧先と理由 |
| --- | --- |
| 個別見本・使い方・参照 | Preview に操作と復帰、Variants & States に選択肢と差、Anatomy & Tokens に実物上の部位・定義と経路を集約。表示中の部位を選択し、閉じた部位を常時あるものとして描かない。版・判断経緯は定義と本記録で追う。 |
| 分類・一覧・素材 | 親ページ自身に一覧。Icons に素材差替と同図形の着色。選択はページ内、試行条件は別。統合側は公開目次を読む。 |
| 規則・ひな型 | 改定案25と同所の共通閲覧枠・例に反映。Guidelines への移動候補は Button の持続状態と押下の区別、Panel の一重外枠、Dialog の消失時だけの確認。複数対象で同じ判断を繰り返さないため。今回は原則の全面移動・正式切替なし。 |

### 読取時の変換と次の設計判断

後続の[Typography と Semantic Token の横断是正](typography-token-review.md)で表示 ID の変換を撤去し、Link・Badge・Identifier を再設計した。
以下は当時の記録である。

正本は変更せず token-path.ts だけで表示IDを変換。Base 38件と Link の文字色1件は変換案（元IDを併記）。未確定の Variant を Primary に決め打ちせず旧パスのまま保持。専用トークンのない SinglePaneView と ThreePaneView は子の定義を水増ししない。

| 対象 | 定義・実装・試行の差と次の判断候補 |
| --- | --- |
| Link | 旧 Text/Color のみを Primary と仮置き。実装は安全な移動先のリンクまたは参照不能の文、試行の文書内には下線付き button.link もある。遷移と処理を分け、下線・フォーカス・参照不能の責務を判断する。 |
| Badge | 共通文字色に対し Outlined と Dot があり、Dot の記号だけが意味色を受け取る。試行の状態記号とラベルを分離し、文字は共通か、枠・記号のみ別かを判断する。 |
| Text | Body・Heading・Label・Caption・Code・Count と Ink／Mark は一対一でない。Count 専用出力もあり、試行の等幅ID・Git変更記号・増減の意味まで本文の種類にしない。書式と意味色、業務記号の所有を分ける案。 |
| Button | CompactContainer は Variant 未確定。実装は compact と primary／secondary／danger／ghost を別に指定し、試行でも密度と主操作は別の判断。Primary 専用でなく共通寸法とするかを利用箇所で再確認。 |

### 再現・観測と限界

- オフラインの Edge 159 で単独版の部品65・パターン6の3章、1440幅の外枠を巡回。Semantic を全展開し Base 38・Patterns 24（4所有者）・Components 503（65所有者）＝565末端、6テーマ3,390値。Primitive 142。閉じた親の再開と検索解除で展開を復元、列幅キー操作316→332、横送り245で見出しと本文が一致。部品検索 Button の5件を復帰時も保持。
- 末端コピーの読戻しで Base の Structural/Surface/Shadow、AppShell の Seam/Color、Button の Primary/Background/Color/Pressed、詳細の CompactContainer/PaddingInline を照合。拒否時は手動選択。統合入口の Button から FocusRing → Base → Primitive（Cyan/Sky/Solid）、履歴を2回戻り経路と位置を復元。別に Cosmos 列の経路から戻り横166・縦211を維持。親が1件の Link、Surface 配下、部位選択も確認。
- Chrome 159 の1440・1200・390幅と Edge 200%（720×450相当）で代表12ページを確認。Button は6テーマ、入力・FilterBar・Tooltip・List・Dialog・SplitView 等は代表条件。EscでDialogとPopoverを閉じ起点へ復帰。実機・読み上げ・全71対象の全状態×全テーマの目視、破損データの循環・欠落を注入したブラウザ試験は未確認。全章の存在と全状態の再現一致は別。
- Design_System と Definitions で各 npm run typecheck / build / test、CHG の viewer-contract.test.cjs。Design_System だけを取り出し既存の依存一式で再生成し、生成先のファイルをバイト比較（一致）、直接起動。オフライン新規導入は Vite のキャッシュ不足で未成立。閲覧者のインストールは不要。

### レビューと再確認

独立レビュー・文書監査（51）・不足影響監査（53）の初回照合で、横断表だけ Link の Variant 候補が Link となり結果0件、参照復帰時に単体テーマと検索前の位置を失い得る点を検出。表示用 Variant の対応表を候補と検索で共用し、テーマを明示URL→有効な保存値→初回Default、検索前位置を復帰対象へ修正。未変換の356件（67所有者）は Variant 未記載のまま。Link→Primary は横断表と詳細で同じ1件。Edge の統合・単独で初回Defaultから単体Cosmosに変更、縦263pxで Button/Primary/FocusRing/Color を検索→参照先の Interactive/Focus/Color →履歴で復帰し、Cosmos・検索語・展開中の経路を確認。検索を消すと両方263pxに復帰。規則案とひな型は閲覧契約の範囲。正式な準拠表明は対象外。

<a id="ds6"></a>

## 共有する役割と画面組立（ds.6・内容未承認）

選定版は D trial.27。検証対象は [役割と参照](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html) と [共通枠を含む5表示](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~assembly)。以下の旧版の観測を今回の評価へ繰り入れない。

### 再現と判断順

1. [統合入口](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~assembly)の組立比較で原本と第6版を開き、同じタブを選ぶ。全体一致は未達。①差分本文と数値、②履歴の情報密度、③子の管理境界、④除外判定、⑤狭幅・拡大時の操作帯を先に比較する。
2. [意味別](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html)は属性／意味で同一項目を抽出。名前欄に Components/Button/Primary/FocusRing と入力→参照→Base→ブラウザで戻る。名前・詳細と起点焦点を確認。基本色はモードを持たない。[部品](../../../../04_UI/Design_System/Products/Workbench/Components/index.html)・[配置方式](../../../../04_UI/Design_System/Products/Workbench/Components/index.html)は実寸と状態を別に見る。
3. 2026-12-24、codex/feature/v0.22、cc117ab05fb82c3be1564efd0b94bbe69e4ab765 と開始時の作業中変更（A 462、AM 2、D 1、M 29、MM 1、R 1）。04_UI と本レビュー領域の依存導入先を除く1,451ファイル、照合値先頭 a8e2b290f01a。ID・定義責任は維持、配布資産版を ds.5 → ds.6、画面定義を第5→6版。構成の内容は未承認。機能網羅ではなく再現の確認。旧承認値、採用判断、上流を上書きしない。

### 値の移行と影響

実ファイルの旧共通キーは6モード和集合131、用途456（直接416・状態経由40）。旧レビュー案は69。採用候補は色27・書体2・余白0・寸法1・角2・線2・効果4、1ブランド6テーマで228解決。38件とも利用あり。旧用途454は同名、両帯の境界色2件は AppShell.Seam.Color へ合流。用途名の行方不明0、現在527（共通参照262、個別225、状態継承40）。状態別の終点は [配布データ](../../../../04_UI/Design_System/Products/Workbench/semantic.tokens.json) の design.bindings と design.modes で往復。定義の接続と全状態の実描画は別。使用場所は[画面別の適用候補](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~inventory)と[移行元別の例](#d27-map)を参照。

- 基本色142（固定114・派生28）、Mint・Honey・Peach・Cyan/Sky の混合後100%、Bright 14→12、Vivid 30→28 と同値統合は下の基本色移行表による。入力を変えない。Defaultの記号MはHoney系の再混合、主操作はSky。移行時の差分件数を許容値にしない。
- 型付き宣言をモードごとに生成し、参照・混色式を併記。色の直接経路は基本色を使用。従来の短縮名は内部入力であり、公開共通キーではない。DTCG交換で保持できないCSS計算、0層の影（なし）、重ねた描画順は生成境界で解決。黒 #0002 と発光色 #00c8ff0f／#00c8ff08 は基本色外の効果内sRGB（不透明度34/255、15/255、8/255）。基本色の追加や近似ではない。HolographicのカードHoverだけ発光増。Cosmosの星・Holographicのグリッドと図像発光はテーマ固有。ぼかしは20／16px、ほかなし。浮遊影は暗色だけ。Deep Lagoonは帯・接合・主操作 #005862、強調 #006571。スクロール厚は順に8／6／4／8／8／8px。疑似要素が使える環境のみ。OSの表示方式を強制しない。
- 非伝播：隔離データでFocus・Error・Canvasだけを順に透明、罫線幅だけ7pxへ。各参照先と状態継承だけが変化し、選択、帯、Graph、混色、主操作、入力と破棄等の参照外は不変。StateViewとDialogの横を24／32pxにして縦16／20pxは不変、選択線6pxでも期間角3px。粗いポインターと狭幅の合成は値の試験。全状態での実描画試験ではない。

<details><summary>旧69案から外した31件（判断の移行。実ファイルの削除数ではない）</summary>

|論理名|移管先|理由|
|---|---|---|
|Color/Surface/Content|Panel|内容面の背景と外枠はPanelが所有|
|Color/Border/Surface|Panel|内容面の背景と外枠はPanelが所有|
|Color/Shell/Top|TopBar|横帯の地色は部品単位で変更|
|Color/Shell/Side|SideBar|縦帯の地色は部品単位で変更|
|Color/Shell/Seam|AppShell|上部と側部の接合は共通の配置仕様|
|Color/Text/Link|Link|リンク文字の色はLinkが所有|
|Color/Action/Primary|Button.Primary|主操作の面・文字・Hoverを一組で管理|
|Color/Action/OnPrimary|Button.Primary|主操作の面・文字・Hoverを一組で管理|
|Color/Action/PrimaryHover|Button.Primary|主操作の面・文字・Hoverを一組で管理|
|Color/Utility/Transparent|Primitive/Color/Transparent|透明は固定値。用途のAliasは保持|
|Typography/FontSize/Body|Text|サイズ・字重・行高はVariantで統一|
|Typography/FontSize/Label|Text|サイズ・字重・行高はVariantで統一|
|Typography/FontSize/Caption|Text|サイズ・字重・行高はVariantで統一|
|Typography/FontSize/Heading|Text|サイズ・字重・行高はVariantで統一|
|Typography/FontSize/Code|Text|サイズ・字重・行高はVariantで統一|
|Typography/Weight/Regular|Text|サイズ・字重・行高はVariantで統一|
|Typography/Weight/Strong|Text|サイズ・字重・行高はVariantで統一|
|Typography/Weight/Heading|Text|サイズ・字重・行高はVariantで統一|
|Typography/LineHeight/Body|Text|サイズ・字重・行高はVariantで統一|
|Typography/LineHeight/Heading|Text|サイズ・字重・行高はVariantで統一|
|Typography/LineHeight/List|Text／ListRow|一覧の行高は行内の文字仕様へ|
|Spacing/Frame/Inline|AppShell|画面の外周と狭幅時の変化を管理|
|Spacing/Frame/Block|AppShell|画面の外周と狭幅時の変化を管理|
|Spacing/Pane/Gap|SplitView／ThreePaneView|共通のペイン配置定義で間隔を共有|
|Spacing/Cell/Inline|一覧・選択項目のCMP|セルと選択項目の余白を用途別に管理|
|Spacing/Cell/Block|一覧・選択項目のCMP|セルと選択項目の余白を用途別に管理|
|Spacing/Field/Inline|入力系CMP|共通の入力枠で左右余白を共有|
|Spacing/Control/Gap|Stack／ToolBar|配置側で隣接要素の間隔を管理|
|Size/Row/MinHeight|ListRow|行の最小高とポインター条件を管理|
|Size/Icon/Standard|Icon|標準寸法はIconのサイズVariantへ|
|Size/Choice/Indicator|Checkbox／RadioButton|選択記号の寸法は選択系の共通仕様へ|

</details>

<details><summary>ds.5 実キー131件 → 新用途（種類・部位・属性・状態）。旧基本参照数は状態継承を除く</summary>

|旧 Base 配下|旧直接|新共通経路または個別値の出典キー|所有用途（同じ出典の新設を含む）・未接続の扱い|
|---|---:|---|---|
|space.segment-x|1|space.segment-x|SegmentedControl.Option.PaddingInline|
|space.frame-x|1|space.frame-x|AppShell.Main.PaddingInline|
|space.frame-y|0|個別|AppShell.Main.PaddingBlock|
|space.panel-gap-x|1|space.panel-gap-x|SplitView.Gutter.Gap|
|space.panel-x|2|space.panel-x、space.state-y|StateView.Container.PaddingInline、StateView.Container.PaddingBlock|
|space.panel-y|2|space.dialog-x、space.panel-y|Dialog.Container.PaddingInline、Dialog.Container.PaddingBlock|
|space.section-y|1|space.section-y|FilterBar.Filter.MarginBlock|
|space.card-x|0|個別|Card.Container.PaddingInline|
|space.card-y|0|個別|Card.Container.PaddingBlock|
|space.cell-x|6|space.cell-x、分布の縦は space.distribution-y|Select.Ghost.Container.PaddingInline、Select.Inline.Container.PaddingInline、Checkbox.Container.PaddingInline、RadioGroup.Container.PaddingInline、Tabs.Container.PaddingInline、DistributionBar.Container.MarginBlock、ListRow.Container.PaddingInline、Table.Cell.PaddingInline|
|space.cell-y|9|space.cell-y（上下）、space.compact-field-x（小型左右）、space.tight-gap（近接間隔）。狭幅帯は band-gap／monitor-x|FormField.Container.Gap、Select.Compact.Container.PaddingInline、Select.Ghost.Container.PaddingBlock、Select.Inline.Container.PaddingBlock、Checkbox.Container.PaddingBlock、CheckboxGroup.Container.Gap、RadioGroup.Container.PaddingBlock、Menu.Container.Gap、ListRow.Container.PaddingBlock、Table.Cell.PaddingBlock|
|space.control-gap|12|space.control-gap、入力左右は space.field-x|FormGroup.Container.Gap、TextField.Container.PaddingInline、TextArea.Container.PaddingInline、Select.Container.PaddingInline、DateField.Container.PaddingInline、ListRow.Container.Gap、Board.Container.Gap、BoardColumn.Container.Gap、StateView.Container.Gap、Stack.Container.Gap、ToolBar.Container.Gap、ImageViewer.Container.Gap|
|space.row-indent|0|個別|TreeItem：深さはemで算出。旧2pxは直接結線なし|
|space.code-x|1|space.code-x|DiffViewer.Code.PaddingInline|
|space.hunk-y|4|space.hunk-y、浮遊面は space.popover-x／space.popover-y|Tabs.Container.PaddingBlock、Tooltip.Container.PaddingBlock、Popover.Container.PaddingInline、Popover.Container.PaddingBlock|
|space.button-x|5|space.button-x|Button.Primary.Container.PaddingInline、Button.Secondary.Container.PaddingInline、Button.Danger.Container.PaddingInline、MenuItem.Container.PaddingInline、Tooltip.Container.PaddingInline|
|space.summary-x|1|space.summary-x|AccordionItem.Container.PaddingInline|
|space.summary-y|1|space.summary-y|AccordionItem.Container.PaddingBlock|
|space.dense-action|3|space.dense-action|Button.CompactContainer.PaddingInline、Button.Toggle.Container.PaddingInline、SplitButton.Toggle.PaddingInline|
|size.row-min|0|個別|ListRow.Container.MinHeight|
|size.control|14|Base/Size/Interactive/Height|Button.Primary.Container.Height、Button.Secondary.Container.Height、Button.Danger.Container.Height、Button.Toggle.Container.Height、IconButton.Toolbar.Container.Width、IconButton.Toolbar.Container.Height、SplitButton.Container.Height、TextField.Container.Height、TextArea.Container.Height、Select.Container.Height、SegmentedControl.Container.MinHeight、DateField.Container.Height、Tabs.Container.MinHeight、MenuItem.Container.MinHeight|
|size.icon-size|2|size.icon-size|Icon.Container.Width、Icon.Container.Height|
|size.marker|2|size.marker、size.period-radius|ListRow.Indicator.Width、TimelineBar.Bar.Radius|
|size.stroke|19|Base/Border/Structural/Width|Button.Primary.Border.Width、Button.Secondary.Border.Width、Button.Danger.Border.Width、Button.Toggle.Border.Width、SplitButton.Border.Width、SplitButton.Divider.Width、TextField.Border.Width、TextArea.Border.Width、Select.Ghost.Border.Width、Select.Inline.Border.Width、Select.Border.Width、SegmentedControl.Border.Width、DateField.Border.Width、Tooltip.Border.Width、Panel.Border.Width、Panel.HeaderDivider.Width、Panel.FooterDivider.Width、Dialog.Border.Width、Popover.Border.Width|
|size.focus-width|18|Base/Border/Interactive/FocusWidth|Button.Primary.FocusRing.Width、Button.Secondary.FocusRing.Width、Button.Danger.FocusRing.Width、Button.Toggle.FocusRing.Width、IconButton.Toolbar.FocusRing.Width、SplitButton.FocusRing.Width、TextField.FocusRing.Width、TextArea.FocusRing.Width、Select.Ghost.FocusRing.Width、Select.Inline.FocusRing.Width、Select.FocusRing.Width、Checkbox.FocusRing.Width、RadioGroup.FocusRing.Width、SegmentedControl.FocusRing.Width、DateField.FocusRing.Width、NavigationItem.FocusRing.Width、MenuItem.FocusRing.Width、ListRow.FocusRing.Width|
|size.header-height|1|size.header-height|PageHeader.Header.MinHeight|
|size.bar-height|1|size.bar-height|TopBar.TopBarContainer.Height|
|size.rail-width|1|size.rail-width|SideBar.SideBarContainer.Width|
|size.rail-action|1|size.rail-action|NavigationItem.Container.Width|
|size.arrow-area|1|size.arrow-area|SplitButton.Menu.Width|
|size.indicator|2|size.indicator|SplitButton.Arrow.Width、SplitButton.Arrow.Height|
|size.long-input|1|size.long-input|TextArea.Container.MinHeight|
|size.search|2|size.search|TextField.SearchIcon.Width、TextField.SearchIcon.Height|
|size.check|4|size.check|Checkbox.Indicator.Width、Checkbox.Indicator.Height、RadioButton.Indicator.Width、RadioButton.Indicator.Height|
|size.distribution-compact|1|size.distribution-compact|DistributionBar.Compact.Container.Height|
|size.distribution|1|size.distribution|DistributionBar.Container.Height|
|size.progress|1|size.progress|ProgressBar.Container.Height|
|size.grip|1|size.grip|Splitter.Grip.Width|
|size.handle|1|size.handle|Splitter.Grip.Height|
|size.period|1|size.period|TimelineBar.Bar.Height|
|size.avatar|2|size.avatar|Avatar.Container.Width、Avatar.Container.Height|
|text.meta|2|text.meta|Text.Count.Text.FontSize、ListRow.PathText.FontSize、Text.Caption.Text.FontSize、Timeline.Header.FontSize|
|text.nav|12|text.nav|Identifier.Text.FontSize、Button.Primary.Text.FontSize、Button.Secondary.Text.FontSize、Button.Danger.Text.FontSize、Button.Toggle.Text.FontSize、SplitButton.Text.FontSize、TextField.Text.FontSize、TextArea.Text.FontSize、Select.Text.FontSize、Tabs.Text.FontSize、MenuItem.Text.FontSize、Tooltip.Text.FontSize、Text.Label.Text.FontSize、Panel.Flat.Header.FontSize|
|text.body|0|個別|Text.Body.Text.FontSize|
|text.item|0|個別|一覧本文の比較用・直接結線なし|
|text.section|0|個別|Text.Heading.Text.FontSize|
|text.page|0|個別|ページ文字比較用。試行のタイトルと異なるため自動適用しない|
|text.display|0|個別|Text：Display 保留|
|text.leading|0|個別|Text.Body.Text.LineHeight、Text.Caption.Text.LineHeight|
|text.reading|1|text.reading|DiffViewer.Code.LineHeight、Text.Code.Text.LineHeight|
|text.list|1|text.list|ListRow.Text.LineHeight、Text.Count.Text.LineHeight|
|text.medium|1|text.medium|ListRow.Text.FontWeight、Text.Count.Text.FontWeight|
|text.strong|2|text.strong|Text.Label.Text.FontWeight、Avatar.Text.FontWeight|
|text.leading-title|1|text.leading-title|Tooltip.Text.LineHeight、Text.Heading.Text.LineHeight|
|text.heading|0|個別|Text.Mark.FontWeight、Text.Heading.Text.FontWeight|
|text.code|2|Base/Typography/Family/Monospace|CodeViewer.Text.FontFamily、DiffViewer.Code.FontFamily|
|text.code-size|1|text.code-size|DiffViewer.Code.FontSize、Text.Code.Text.FontSize|
|text.regular|1|text.regular|Text.StandardLabel.Text.FontWeight、Text.Body.Text.FontWeight、Text.Caption.Text.FontWeight、Text.Code.Text.FontWeight|
|line.solid|16|line.solid|Button.Primary.Border.Style、Button.Secondary.Border.Style、Button.Danger.Border.Style、Button.Toggle.Border.Style、SplitButton.Border.Style、TextField.Border.Style、TextArea.Border.Style、Select.Ghost.Border.Style、Select.Inline.Border.Style、Select.Border.Style、SegmentedControl.Border.Style、DateField.Border.Style、Tooltip.Border.Style、Panel.Border.Style、Dialog.Border.Style、Popover.Border.Style|
|line.dashed|1|line.dashed|Timeline.TodayLine.Style|
|effect.option-disabled|1|effect.option-disabled|SegmentedControl.Option.Opacity.Disabled|
|effect.disabled|10|Base/Effect/Interactive/DisabledOpacity|Button.Primary.Container.Opacity.Disabled、Button.Secondary.Container.Opacity.Disabled、Button.Danger.Container.Opacity.Disabled、Button.Toggle.Container.Opacity.Disabled、IconButton.Toolbar.Container.Opacity.Disabled、SplitButton.Container.Opacity.Disabled、Checkbox.Container.Opacity.Disabled、RadioGroup.Container.Opacity.Disabled、NavigationItem.Container.Opacity.Disabled、MenuItem.Container.Opacity.Disabled|
|effect.visible|11|effect.visible|Button.Primary.Container.Opacity.Default、Button.Secondary.Container.Opacity.Default、Button.Danger.Container.Opacity.Default、Button.Toggle.Container.Opacity.Default、IconButton.Toolbar.Container.Opacity.Default、SplitButton.Container.Opacity.Default、Checkbox.Container.Opacity.Default、RadioGroup.Container.Opacity.Default、SegmentedControl.Option.Opacity.Default、NavigationItem.Container.Opacity.Default、MenuItem.Container.Opacity.Default|
|effect.divider|1|effect.divider|SplitButton.Divider.Opacity|
|brand.family|1|Base/Typography/Family/Default|Tooltip.Text.FontFamily|
|brand.mark|0|個別|ブランド素材・ガイド。帯と別|
|color.canvas|3|Base/Color/Structural/Canvas、color.canvas|Button.Primary.Text.Color.Default、Timeline.RowBackground.Color.Default、GraphNode.Text.Color.Selected|
|color.panel|5|Base/Color/Structural/Surface、color.card|Table.Background.Color、TreeItem.Background.Color.Default、TreeGrid.Background.Color、GraphNode.Background.Color.Default、Card.Background.Color.Default|
|color.raised|4|Base/Color/Structural/Raised|DependencyGraph.Background.Color、Panel.HeaderBackground.Color、Panel.FooterBackground.Color、AccordionItem.HeaderBackground.Color|
|color.hover|11|Base/Color/Interactive/ItemHover、color.card-over|Select.Inline.Background.Color.Hover、Checkbox.Background.Color.Hover、RadioGroup.Background.Color.Hover、SegmentedControl.Background.Color.Hover、Tabs.Anchor.Background.Color.Hover、Tabs.Background.Color.Hover、MenuItem.Background.Color.Hover、TreeItem.Background.Color.Hover、GraphNode.Background.Color.Hover、Card.Background.Color.Hover、Panel.Joined.HeaderBackground.Color|
|color.selected|12|Base/Color/Interactive/Selected|Avatar.Background.Color、Button.Toggle.Background.Color.Selected、IconButton.Toggle.Background.Color.Selected、SplitButton.Background.Color.Selected、SegmentedControl.Background.Color.Selected、Tabs.Anchor.Background.Color.Selected、MenuItem.Background.Color.Selected、ListRow.Background.Color.Selected、TreeItem.Background.Color.Selected、Timeline.RowBackground.Color.Selected、Card.Background.Color.Selected、DiffViewer.HunkBackground.Color|
|color.line|2|Base/Color/Structural/Divider|Panel.HeaderDivider.Color、Panel.FooterDivider.Color|
|color.edge|15|Base/Color/Structural/Outline|Button.Primary.Border.Color.Disabled、Button.Secondary.Border.Color、Button.Toggle.Border.Color.Default、SplitButton.Border.Color.Default、TextField.Border.Color.Default、TextArea.Border.Color.Default、Select.Inline.Border.Color、Select.Border.Color.Default、SegmentedControl.Border.Color、DateField.Border.Color.Default、Tooltip.Border.Color、Divider.Background.Color、Splitter.Grip.Color.Default、Dialog.Border.Color、Popover.Border.Color|
|color.strong|4|Base/Color/Structural/Strong、color.strong|Avatar.Text.Color、Button.Primary.Background.Color.Hover、Tooltip.Text.Color、AccordionItem.HeaderText.Color|
|color.ink|20|Base/Color/Structural/Foreground|Button.Secondary.Text.Color、Button.Toggle.Text.Color.Default、IconButton.Toolbar.Text.Color、SplitButton.Text.Color.Default、Select.Inline.Text.Color、SegmentedControl.Text.Color.Default、Tabs.Anchor.Text.Color.Default、Tabs.Text.Color.Default、MenuItem.Text.Color.Default、List.Text.Color、ListRow.Text.Color、Tree.Text.Color、GraphNode.Text.Color.Default、Notice.Text.Color、Panel.HeaderText.Color、Panel.FooterText.Color、Accordion.Text.Color、MarkdownViewer.Text.Color、Dialog.Text.Color、Popover.Text.Color|
|color.muted|11|Base/Color/Structural/Muted、Base/Color/Interactive/Disabled、Base/Color/Data/Secondary|Text.Muted.Text.Color、Text.Count.Text.Color、Identifier.Text.Color、Button.Primary.Text.Color.Disabled、Select.Inline.Label.Color、Breadcrumb.Text.Color、GraphEdge.Path.Color、LineChart.Path.Color、DistributionBar.MutedSegment.Color、Legend.MutedLegend.Color、StateView.Text.Color|
|color.focus|41|Base/Color/Accent/Default、Base/Color/Interactive/Focus、Base/Color/Interactive/OnSelected、Base/Color/Interactive/Indicator、Base/Color/Data/Primary、color.focus|Text.Accent.Text.Color、Link.Text.Color、Button.Primary.FocusRing.Color、Button.Secondary.FocusRing.Color、Button.Danger.FocusRing.Color、Button.Toggle.FocusRing.Color、Button.Toggle.Border.Color.Selected、Button.Toggle.Text.Color.Selected、IconButton.Toggle.FocusRing.Color、IconButton.Toolbar.FocusRing.Color、SplitButton.Border.Color.Selected、SplitButton.Text.Color.Selected、SplitButton.FocusRing.Color、TextField.FocusRing.Color、TextArea.FocusRing.Color、Select.Inline.FocusRing.Color、Select.FocusRing.Color、Checkbox.FocusRing.Color、Checkbox.Indicator.Color、RadioButton.Indicator.Color、RadioGroup.FocusRing.Color、SegmentedControl.FocusRing.Color、SegmentedControl.Text.Color.Selected、DateField.FocusRing.Color、Tabs.Anchor.Text.Color.Selected、Tabs.Text.Color.Selected、Tabs.Indicator.Color.Selected、MenuItem.Text.Color.Selected、MenuItem.FocusRing.Color、ListRow.FocusRing.Color、ListRow.Indicator.Color、TimelineBar.Bar.Color、TimelineMarker.Text.Color、GraphEdge.Highlighted.Path.Color、LineChart.Actual.Color、DistributionBar.FocusSegment.Color、Legend.FocusLegend.Color、ProgressBar.Fill.Color、ProgressBar.Value.Color、Splitter.Grip.Color.Hover、ScrollArea.FocusRing.Color|
|color.good|3|Base/Color/Functional/Success|Text.Good.Text.Color、DistributionBar.GoodSegment.Color、Legend.GoodLegend.Color|
|color.warn|4|Base/Color/Functional/Warning|Text.Warn.Text.Color、Timeline.TodayLine.Color、DistributionBar.WarnSegment.Color、Legend.WarnLegend.Color|
|color.bad|9|Base/Color/Functional/Error、Base/Color/Functional/Invalid、Base/Color/Functional/Danger|Text.Bad.Text.Color、Button.Danger.Border.Color、Button.Danger.Text.Color、TextField.Border.Color.Invalid、TextArea.Border.Color.Invalid、Select.Border.Color.Invalid、DateField.Border.Color.Invalid、DistributionBar.BadSegment.Color、Legend.BadLegend.Color|
|color.chrome|1|color.chrome|SideBar.SideBarBackground.Color|
|color.chrome-text|8|Base/Color/Structural/OnBand、Base/Color/Interactive/FocusOnBand|Badge.Text.Color、Select.Ghost.Text.Color、Select.Ghost.FocusRing.Color、Select.Ghost.Label.Color、NavigationItem.FocusRing.Color、TopBar.TopBarText.Color、SideBar.SideBarText.Color、ExecutionMonitor.Text.Color、SideBar.FocusRing.Color、ExecutionMonitor.FocusRing.Color|
|color.primary|2|color.primary|Button.Primary.Background.Color.Default、GraphNode.Background.Color.Selected|
|color.added|0|個別|DiffViewer：旧追加面。差分用混色とは別、未使用|
|color.removed|0|個別|DiffViewer：旧削除面。差分用混色とは別、未使用|
|color.surface|1|color.surface|Panel.BodyBackground.Color、Panel.Stacked.BodyBackground.Color|
|color.surface-line|1|color.surface-line|Panel.Border.Color|
|color.nav-active|1|color.nav-active|NavigationItem.Background.Color.Selected|
|color.nav-over|2|color.nav-over|Select.Ghost.Background.Color.Hover、NavigationItem.Background.Color.Hover|
|color.chrome-good|0|個別|ExecutionMonitor.Running.Color|
|color.chrome-warn|0|個別|ExecutionMonitor.Pending.Color|
|color.chrome-edge|1|color.clear|Select.Ghost.Border.Color、ExecutionMonitor.Border.Color|
|color.thumb|0|個別|ScrollArea.Thumb.Color.Default|
|color.topbar|1|color.topbar|TopBar.TopBarBackground.Color|
|color.track|1|color.track|ProgressBar.Track.Color|
|color.card|0|個別|Card.Background.Color.Default|
|color.accent-base|0|個別|強調面の計算入力、発光|
|color.warning-base|0|個別|暗色3種の警告面の計算入力|
|color.ahead|0|個別|進捗の先行。未組立|
|color.card-line|0|個別|Card.Border.Color.Default|
|color.card-over|0|個別|Card.Background.Color.Hover|
|color.card-over-line|0|個別|Card.Border.Color.Hover|
|color.chrome-seam|2|color.chrome-seam|AppShell.Seam.Color|
|radius.panel|2|Base/Shape/Structural/Radius|Panel.Container.Radius、Dialog.Container.Radius|
|radius.control|15|Base/Shape/Interactive/Radius|Image.Container.Radius、Button.Primary.Container.Radius、Button.Secondary.Container.Radius、Button.Danger.Container.Radius、Button.Toggle.Container.Radius、SplitButton.Container.Radius、TextField.Container.Radius、TextArea.Container.Radius、Select.Ghost.Container.Radius、Select.Inline.Container.Radius、Select.Container.Radius、SegmentedControl.Container.Radius、DateField.Container.Radius、Tooltip.Container.Radius、Popover.Container.Radius|
|color.fill|0|個別|強調面の内部計算|
|color.accent-line|0|個別|スクロールのつまみ等の計算入力|
|color.floating|3|Base/Color/Structural/Floating|Tooltip.Background.Color、Dialog.Background.Color、Popover.Background.Color|
|color.danger-hover|1|color.danger-hover|Button.Danger.Background.Color.Hover|
|color.bulk-hover|2|color.bulk-hover|SplitButton.OpenBackground.Color、SplitButton.HitBackground.Color.Hover|
|color.action-hover|5|Base/Color/Interactive/ActionHover|Button.Secondary.Background.Color.Hover、Button.Toggle.Background.Color.Hover、IconButton.Toggle.Background.Color.Hover、IconButton.Toolbar.Background.Color.Hover、ListRow.Background.Color.Hover|
|color.marked-hover|5|Base/Color/Interactive/SelectedHover|Button.Toggle.Background.Color.SelectedHover、IconButton.Toggle.Background.Color.SelectedHover、ListRow.Background.Color.SelectedHover、TreeItem.Background.Color.SelectedHover、Card.Background.Color.SelectedHover|
|color.path-text|1|color.path-text|ListRow.PathText.Color|
|color.rename|1|color.rename|Text.Rename.Text.Color|
|color.patch-add|1|color.patch-add|DiffViewer.PlusBackground.Color|
|color.patch-remove|1|color.patch-remove|DiffViewer.MinusBackground.Color|
|color.mark-good|0|個別|Text.Good.Mark.Color|
|color.mark-bad|0|個別|Text.Bad.Mark.Color|
|color.mark-warn|0|個別|Text.Warn.Mark.Color|
|color.mark-muted|0|個別|Text.Muted.Mark.Color|
|color.mark-ink|0|個別|Text.Ink.Mark.Color|
|color.mark-rename-mark|0|個別|Text.Rename.Mark.Color|
|color.thumb-over|0|個別|ScrollArea.Thumb.Color.Hover|
|color.warning-fill|0|個別|警告面の内部計算。通知との適用差を保留|
|color.card-active-line|0|個別|Card.Border.Color.Selected|
|color.rail-muted|1|color.rail-muted|NavigationItem.Text.Color.Default|
|color.rail-current|1|color.rail-current|NavigationItem.Text.Color.Selected|
|color.clear|20|color.clear|Button.Primary.Border.Color.Default、Button.Primary.Background.Color.Disabled、Button.Secondary.Background.Color.Default、Button.Danger.Background.Color.Default、Button.Toggle.Background.Color.Default、IconButton.Toggle.Background.Color.Default、IconButton.Toolbar.Background.Color.Default、SplitButton.Background.Color.Default、SplitButton.HitBackground.Color.Default、Select.Ghost.Background.Color.Default、Select.Inline.Background.Color.Default、Checkbox.Background.Color.Default、RadioGroup.Background.Color.Default、SegmentedControl.Background.Color.Default、NavigationItem.Background.Color.Default、Tabs.Anchor.Background.Color.Default、Tabs.Background.Color.Default、Tabs.Indicator.Color.Default、MenuItem.Background.Color.Default、ListRow.Background.Color.Default、Select.Ghost.Border.Color、Legend.Item.Color.Default、Panel.Flat.HeaderBackground.Color、Panel.Flat.FooterBackground.Color、ScrollArea.Track.Color|
|color.syntax-key|0|個別|CodeViewer：Lagoon 限定の構文色、原文表示で未組立|
|color.syntax-num|0|個別|CodeViewer：Lagoon 限定の構文色、原文表示で未組立|
|color.syntax-comment|0|個別|CodeViewer：Lagoon 限定の構文色、原文表示で未組立|

</details>

### 原本・候補の観測と限界

試行・画面のHTMLを file で別々に起動。Dは scene=diff、両者 mode=preview、data=standard、同じtheme。左からタブを順に選び、各先頭、フォント読込後2フレーム待つ。Edge 159の1440／1200／390×900、Chrome 159の1440×900・200%（実効720×450）、端末倍率指定1、各6テーマ。ヘッドレスのPCブラウザ、幅の模擬。全体画像を同寸で比較し、RGBA完全不一致の画素数を集計（マスクなし）。試行と見本は同じ代表パス・ブランチを使用するが、本文・付帯情報を含む全データの同一性は未達。これを完全な同条件比較とはしない。

|各24組・全画面|異なる画素数の最小〜最大|原因・是正と残件|
|---|---:|---|
|作業ツリー|49,007〜726,639|共通枠・検索・上下分割を是正。PC先頭は原本253.14、候補243→253px。狭幅390は390.73→候補394.48、拡大時298.15→329.69。操作帯の折返し、件数、差分行・下書き欄に差|
|変更レビュー|55,236〜656,174|合計比較を分離、6件・選択・増減色・作業ツリー導線。見出し余白、総増減値、差分の文脈に差|
|コミット履歴|39,665〜642,137|履歴詳細と開閉、作成者・日時・全体集計を追加。先頭は10ファイル＋11／−10と選択3ファイルを区別。列幅・IDの配置、狭幅の情報密度、参照先の操作は同等未達|
|サブモジュール|69,162〜617,243|状態検索を追加。取得・タグの模擬あり。親子の詳細、追加・解除、未送信時の契約は未組立|
|除外パターン|67,586〜684,583|区画2＋12、読取専用、相対パス判定を分離。行の書体・見出し・鍵と右側の配置、複雑な判定に差|

- 全体120組の一致0・未一致120。ページ横溢れ0。テーマによる面・影や透過の広域差、操作列、アイコンや文字の端数などの画素寄与の完全分離は未確認。一括で許容しない。計算値の別判定：作業ツリーの選択行・パス・記号の色、背景、太さは24組中20組一致、4組はDefaultの記号だけ承認済み補正。原本での混色式を整数に丸めたパスの差を是正。Edge 1440の選択・Hover前後の文字色・太さは6テーマ×双方不変。Viewer契約で主操作と折り返しも計算値照合。
- 多件の一括選択112→検索 render.ts で2件表示、非表示110は対象外。差分4通り、Escで矢印へ、入力の収納・再表示・破棄中止、独立スクロール、全幅→分割、履歴の2境界を確認。変更後の3幅は1440で339/391/574、1200で277/319/468px、開閉で復元。390は行から直接詳細へ変更。多件の15行目で Enter→一覧へ→Enter、選択・元の行焦点・568pxを復元。履歴→変更→差分は各366px。
- 変更レビューは複数差分2、子はタグを切替、除外は output/ を追加し output/test.js の親判定、削除取消、標準の削除不可を確認。空・権限不足・読込中・取得失敗を分離。実行系は模擬。共通枠の他機能・通信操作は対象名の案内に限定。未対応の規則を判定成功とはみなさない。
- 部品単位：単独ページ65＋6 × 6テーマをEdgeで巡回。426件すべて指定モード、ページ横溢れなし、先頭のフォーカス対象がある342件で焦点移動。全Variantの実キーボード操作・重畳、全疑似要素やSVG・Canvas・描画コードの逆引き、全トークンの使用実績は未確認。公開値の生成合格を実表示の合格にしない。
- 原本の別入口はサマリー、計画と作業4表示、トピック・宿題、会議、ファイル、リポジトリ・作業領域管理、設定、ユーザー管理、ログインの14条件とプロフィールを確認。日程の月・日・曜日、依存関係で左170px→選択後170px。上記の15条件は画面全体が未組立。構成例は一覧と詳細・確認・通知・日程とグラフの個別見本。全メニューと異常遷移、実機、読み上げ、実認可、実Git、全画面の同等性は未確認。
- 独立採番の再検討：グラフの全体・選択と画像の倍率・復帰では基準点が異なる。日程は時間単位なのでZoom Controlの共通操作にしない。コピーの単発結果は既存の通知で足り、重複抑制・時間・読み上げの共通管理が必要ならToastを再検討。Table Cellは編集なし、Legend Itemの操作は系列の選択、Chipは表示ラベルで単独削除なし。いずれも現状維持を推奨し判断は人に残す。親11・別枠保留11とFeedback Layoutは従来どおり。

### 独立レビュー・文書監査・不足影響監査による是正

- 初回固定版 8b7e86200676。履歴の初期複数選択を有効化、切替先との共通選択を維持。Edge 1440で4件を順に開き、選択3→2→0→0、先頭へ戻っても0。後半の通知と計測のパスを是正。履歴幅変更後、作業ツリー往復で339／365／600px維持。390で2番目のコミット→単一選択に変更→2番目のファイル→差分→変更→履歴で各366px、元の行へ焦点復帰。除外は利用者区画の重複を拒否、検索・折り畳み中に追加し、絞り込み解除と追加行への焦点を確認。
- 配布対象に exclude.ts を明示、現行の照合・旧ID表への案内を分離。ひな型の展開試験を説明文字列から描画検査へ変更。再監査 380bf55166f8 でコミット詳細のIDコピーに対する不使用指定の残存を検出。識別子（CMP-000015）経由でアイコン操作（CMP-000006）を使うため除外を解除し、copy-id から画面への逆引きを検査。対話の入力欄は未使用のまま。
- 入力の横、浮遊面の縦横、分布の縦を独立。再監査 c22c9c429498 で検出したセル縦の誤伝播を是正。小型左右・近接間隔・セル縦を含め10入力を1つずつ23pxへ仮変更し、定義から独立した期待先と6テーマ全用途を照合。390pxで行の上下4→23px、帯間隔とモニター左右は4pxのまま。Edge 1440で通常焦点だけ緑にしてもDeep Lagoonの実行モニターと側面のプロフィールは白。ぼかしは各所有者から生成し、CosmosのPanelだけ20→11pxとしても両帯は20px。仮変更は配布しない。

### 検査の再現

- Node 24.19、各ルートで npm run typecheck、npm run build、npm test。開始時24＋4→28＋4。共通だけを依存導入済み・生成物なしで別配置し型・生成・28試験と生成一致を確認。Viewer契約はリポジトリ直下から node 99_Roadmap/Changes/CHG-000083/ui-review/viewer-contract.test.cjs。空の場所にひな型を展開し、親の記号、共通焦点・個別色・個別幅・状態継承と比較記録を試す。表示した選択記号の実幅14px・通常と無効の背景 #226633・焦点 #1662a0 と02の比較記録表示を検査。利用側固有の件数は共通検査にしない。
- パスと内容を昇順に連結したSHA-256。D・共通資産55件 12d4c8ac158087debddfd30277f4f08fc0efe72b2cfd43dd0991c4471b01925d、基本色・派生2件 9a31ebcdcfc5258857da3623303227c0274ad6d6cbcc536e1f6fa8c9b060fa2b は開始時と同じ。生成12件は f27bf665d2d6 → 48417b168236。
- 全体Checker（--root . --json）は開始・是正後とも既存エラー1,363、警告2。UI/SPEC対応元の実測指紋だけ ebe6a06a661d → a397ea2dea53、既存記録との不一致は残る。当該実測値を同一値で置換した指摘配列のSHA-256は双方 e120b605759381393e88df831029d41682a1a02d379d5d8698604f0dae9ae377。旧規則との整合、正式承認、全体合格は主張しない。

<a id="d27-map"></a>

## 選定案から共通設計への移行（ds.5・内容未承認）

D trial.27 の配置・操作を基準とする。変更前は cc117ab05 と作業中の両領域 1,274 ファイル（照合値先頭 56871f46abe8）。選定原本は変更しない。実証はソース管理第5版のみ。[選定版と比較](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~assembly) ／ [部品](../../../../04_UI/Design_System/Products/Workbench/Components/index.html) ／ [配置方式](../../../../04_UI/Design_System/Products/Workbench/Components/index.html)。

設計対象76件から65部品を発行・維持し、11件は親の内部に統合。追加保留の11件とは別集合。配置方式は6件。Feedback Layout は独立発行しない。行内の通知は Notice、領域置換は State View、起点付きは Popover、操作を止めるものは Dialog。全画面と一部領域で異なる復帰対象は利用側が渡す。独自に連動する複数領域が必要なら再評価する。

この節の表の参照版は ds.5 当時の値で、現行の版とは異なる場合がある（例：CMP-000034 は現行第2版）。
CMP-000042 Navigation Item は、後に Icon Button の Navigation へ統合して廃止した（[経緯](#navigation-transfer)）。
CMP-000061 Stack は Container へ一般化し、CMP-000062 Card・CMP-000004 Panel・CMP-000065 Scroll Area は Container と Scroll Bar（CMP-000083）へ統合して廃止した（[経緯](#layout-redesign)）。

<details><summary>旧38定義からの移行（直接は旧画面の19参照）</summary>

|旧ID・技術名|直接|処置と理由|後継・参照版|
|---|---|---|---|
|CMP-000004 Panel|○|維持・改版：同じ利用目的を継承|[CMP-000004 Panel](../../../../04_UI/Definitions/CMP-000004/component_definition.md) 第2版|
|CMP-000005 Button|○|維持・改版：独立利用を切り分け、元の責務は維持|[CMP-000005 Button](../../../../04_UI/Definitions/CMP-000005/component_definition.md) 第3版、[CMP-000044 Menu Item](../../../../04_UI/Definitions/CMP-000044/component_definition.md) 第1版、[CMP-000034 Text](../../../../04_UI/Definitions/CMP-000034/component_definition.md) 第1版|
|CMP-000006 IconButton|○|維持・改版：独立利用を切り分け、元の責務は維持|[CMP-000006 Icon Button](../../../../04_UI/Definitions/CMP-000006/component_definition.md) 第3版、[CMP-000042 Navigation Item](../../../../04_UI/Definitions/CMP-000042/component_definition.md) 第1版|
|CMP-000007 ToggleButton|—|旧ID廃止：押下保持は動作、強弱は表示差|[CMP-000005 Button](../../../../04_UI/Definitions/CMP-000005/component_definition.md) 第3版|
|CMP-000008 SplitToggleButton|—|維持・改版：同じ利用目的を継承|[CMP-000008 Split Button](../../../../04_UI/Definitions/CMP-000008/component_definition.md) 第4版|
|CMP-000009 TextField|—|維持・改版：同じ利用目的を継承|[CMP-000009 Text Field](../../../../04_UI/Definitions/CMP-000009/component_definition.md) 第3版|
|CMP-000010 Select|—|維持・改版：同じ利用目的を継承|[CMP-000010 Select](../../../../04_UI/Definitions/CMP-000010/component_definition.md) 第3版|
|CMP-000011 Tabs|○|維持・改版：同じ利用目的を継承|[CMP-000011 Tabs](../../../../04_UI/Definitions/CMP-000011/component_definition.md) 第3版|
|CMP-000012 Disclosure|—|維持・改版：同じ利用目的を継承|[CMP-000012 Accordion Item](../../../../04_UI/Definitions/CMP-000012/component_definition.md) 第2版|
|CMP-000013 Status|○|旧ID廃止：文字色とバッジ形状を分離|[CMP-000034 Text](../../../../04_UI/Definitions/CMP-000034/component_definition.md) 第1版、[CMP-000036 Badge](../../../../04_UI/Definitions/CMP-000036/component_definition.md) 第1版|
|CMP-000014 ListRow|○|維持・改版：同じ利用目的を継承|[CMP-000014 List Row](../../../../04_UI/Definitions/CMP-000014/component_definition.md) 第3版|
|CMP-000015 Identifier|○|維持・改版：同じ利用目的を継承|[CMP-000015 Identifier](../../../../04_UI/Definitions/CMP-000015/component_definition.md) 第2版|
|CMP-000016 Count|○|旧ID廃止：件数は文字の書式|[CMP-000034 Text](../../../../04_UI/Definitions/CMP-000034/component_definition.md) 第1版|
|CMP-000017 Progress|—|維持・改版：同じ利用目的を継承|[CMP-000017 Progress Bar](../../../../04_UI/Definitions/CMP-000017/component_definition.md) 第2版|
|CMP-000018 Notice|○|維持・改版：独立利用を切り分け、元の責務は維持|[CMP-000018 Notice](../../../../04_UI/Definitions/CMP-000018/component_definition.md) 第2版、[CMP-000060 State View](../../../../04_UI/Definitions/CMP-000060/component_definition.md) 第1版|
|CMP-000019 SplitPane|○|旧ID廃止：可動境界と配置を分離|[CMP-000064 Splitter](../../../../04_UI/Definitions/CMP-000064/component_definition.md) 第1版、[PAT-000010 Split View](../../../../04_UI/Definitions/PAT-000010/pattern_definition.md) 第1版、[PAT-000011 Three Pane View](../../../../04_UI/Definitions/PAT-000011/pattern_definition.md) 第1版|
|CMP-000020 Dialog|○|旧ID廃止：遮蔽・焦点・復帰を持つ構成|[PAT-000012 Dialog](../../../../04_UI/Definitions/PAT-000012/pattern_definition.md) 第1版|
|CMP-000021 Icon|—|維持・改版：同じ利用目的を継承|[CMP-000021 Icon](../../../../04_UI/Definitions/CMP-000021/component_definition.md) 第2版|
|CMP-000022 TextArea|○|維持・改版：同じ利用目的を継承|[CMP-000022 Text Area](../../../../04_UI/Definitions/CMP-000022/component_definition.md) 第2版|
|CMP-000023 Distribution|—|維持・改版：独立利用を切り分け、元の責務は維持|[CMP-000023 Distribution Bar](../../../../04_UI/Definitions/CMP-000023/component_definition.md) 第2版、[CMP-000059 Legend](../../../../04_UI/Definitions/CMP-000059/component_definition.md) 第1版|
|CMP-000024 SegmentedControl|—|維持・改版：同じ利用目的を継承|[CMP-000024 Segmented Control](../../../../04_UI/Definitions/CMP-000024/component_definition.md) 第2版|
|CMP-000025 Checkbox|—|維持・改版：同じ利用目的を継承|[CMP-000025 Checkbox](../../../../04_UI/Definitions/CMP-000025/component_definition.md) 第3版|
|CMP-000026 RadioGroup|—|維持・改版：独立利用を切り分け、元の責務は維持|[CMP-000026 Radio Group](../../../../04_UI/Definitions/CMP-000026/component_definition.md) 第3版、[CMP-000041 Radio Button](../../../../04_UI/Definitions/CMP-000041/component_definition.md) 第1版|
|CMP-000027 DateField|—|維持・改版：同じ利用目的を継承|[CMP-000027 Date Field](../../../../04_UI/Definitions/CMP-000027/component_definition.md) 第2版|
|CMP-000028 SectionNav|—|旧ID廃止：同一面のアンカー切替|[CMP-000011 Tabs](../../../../04_UI/Definitions/CMP-000011/component_definition.md) 第3版|
|CMP-000029 Avatar|—|維持・改版：同じ利用目的を継承|[CMP-000029 Avatar](../../../../04_UI/Definitions/CMP-000029/component_definition.md) 第2版|
|CMP-000030 Popover|—|旧ID廃止：起点と画面端に合わせる構成|[PAT-000013 Popover](../../../../04_UI/Definitions/PAT-000013/pattern_definition.md) 第1版|
|CMP-000031 ContextPicker|—|旧ID廃止：対象選択は管理入口を分けた外観差|[CMP-000010 Select](../../../../04_UI/Definitions/CMP-000010/component_definition.md) 第3版|
|CMP-000032 TimelineBar|—|維持・改版：同じ利用目的を継承|[CMP-000032 Timeline Bar](../../../../04_UI/Definitions/CMP-000032/component_definition.md) 第3版|
|CMP-000033 Tooltip|○|維持・改版：同じ利用目的を継承|[CMP-000033 Tooltip](../../../../04_UI/Definitions/CMP-000033/component_definition.md) 第2版|
|PAT-000001 MultiSelection|○|旧ID廃止：選択範囲は一覧の動作であり配置ではない|[CMP-000046 List](../../../../04_UI/Definitions/CMP-000046/component_definition.md) 第1版|
|PAT-000002 Filtering|○|旧ID廃止：件数と条件欄を一体で選ぶ|[CMP-000070 Filter Bar](../../../../04_UI/Definitions/CMP-000070/component_definition.md) 第1版|
|PAT-000003 MasterDetail|○|旧ID廃止：内容連動は利用側、領域の数と復帰は配置方式|[PAT-000010 Split View](../../../../04_UI/Definitions/PAT-000010/pattern_definition.md) 第1版、[PAT-000011 Three Pane View](../../../../04_UI/Definitions/PAT-000011/pattern_definition.md) 第1版|
|PAT-000004 UnsavedChanges|○|旧ID廃止：入力の消失判定は対話の補助処理|[PAT-000012 Dialog](../../../../04_UI/Definitions/PAT-000012/pattern_definition.md) 第1版|
|PAT-000005 DiffViewing|○|旧ID廃止：差分の開閉と比較を一体で利用|[CMP-000073 Diff Viewer](../../../../04_UI/Definitions/CMP-000073/component_definition.md) 第1版|
|PAT-000006 AppShell|—|維持・改版：独立利用を切り分け、元の責務は維持|[PAT-000006 App Shell](../../../../04_UI/Definitions/PAT-000006/pattern_definition.md) 第4版、[CMP-000067 Top Bar](../../../../04_UI/Definitions/CMP-000067/component_definition.md) 第1版、[CMP-000068 Side Bar](../../../../04_UI/Definitions/CMP-000068/component_definition.md) 第1版、[CMP-000069 Page Header](../../../../04_UI/Definitions/CMP-000069/component_definition.md) 第1版|
|PAT-000007 DestructiveAction|○|旧ID廃止：確認文と名称照合は対話の条件|[PAT-000012 Dialog](../../../../04_UI/Definitions/PAT-000012/pattern_definition.md) 第1版|
|PAT-000008 ScheduleView|—|旧ID廃止：軸と行の連動、単一点は別に利用|[CMP-000053 Timeline](../../../../04_UI/Definitions/CMP-000053/component_definition.md) 第1版、[CMP-000054 Timeline Marker](../../../../04_UI/Definitions/CMP-000054/component_definition.md) 第1版|

</details>

<details><summary>分類別の採番・内部化・保留（行番号は試行のスクリプト内の照合目安）</summary>

|分類・候補|照合箇所|処置|判断の境界・再評価条件|
|---|---|---|---|
|Typography / Text|app:34,work-desk:82,daily-summary:116|[CMP-000034 Text](../../../../04_UI/Definitions/CMP-000034/component_definition.md) 第1版|Body・Heading・Label・Caption・Count・Code。Displayは必要性を比較。親が文字組みを指定し、色は状態別に受け渡す。件数と比率の書式を分離|
|Typography / Link|review-desk:304,daily-summary:113|[CMP-000035 Link](../../../../04_UI/Definitions/CMP-000035/component_definition.md) 第1版|内部参照・外部遷移の意味とFocus。実行操作をリンクに見せない|
|Typography / Badge|review-desk:72,work-desk:83|[CMP-000036 Badge](../../../../04_UI/Definitions/CMP-000036/component_definition.md) 第1版|Outlinedで種別、Dotで状態。Filled等は実例のある分だけ。業務状態の変換は利用側|
|Typography / Identifier|identifier:57,work-desk:82|[CMP-000015 Identifier](../../../../04_UI/Definitions/CMP-000015/component_definition.md) 第2版|表示・省略・全文・コピー成功と手動代替。現行はcode表示だけ。コピーを持つ複合見本も用意|
|Typography / Chip|work-desk:63|登録保留|CSSのchipという名前では判定しない。選択解除や削除の専用操作が必要な場合のみ|
|Media / Icon|icons:43,review-desk:72|[CMP-000021 Icon](../../../../04_UI/Definitions/CMP-000021/component_definition.md) 第2版|規格サイズ・縦横比維持・原色／継承。現行は登録キーと数値寸法。素材の出所制限を外し、任意サイズの直接指定を整理|
|Media / Image|app:18,review-desk:294|[CMP-000037 Image](../../../../04_UI/Definitions/CMP-000037/component_definition.md) 第1版|任意寸法・Contain／Cover。代替文、読込失敗、縦横比。ロゴは形状でIconと使い分け|
|Media / Avatar|app:21,access-desk:209|[CMP-000029 Avatar](../../../../04_UI/Definitions/CMP-000029/component_definition.md) 第2版|現行は頭文字のみ。画像・頭文字・代替Iconの切替とサイズ共有を確認。クリックの責任は外側|
|Actions / Button|button-controls:55,button-controls:66|[CMP-000005 Button](../../../../04_UI/Definitions/CMP-000005/component_definition.md) 第3版|Primary／Secondary／Danger、Ghostは実例で判断。Action／Toggle、選択中非活性・押下・Focus。Menuを分離しText/Labelを内部指定|
|Actions / Icon Button|icons:43,work-desk:319|[CMP-000006 Icon Button](../../../../04_UI/Definitions/CMP-000006/component_definition.md) 第3版|通常時台座なし。Action／Toggle、Tooltip、無効、Focus。Railの現在地表現を移管|
|Actions / Split Button|button-controls:59|[CMP-000008 Split Button](../../../../04_UI/Definitions/CMP-000008/component_definition.md) 第4版|主操作とメニューの独立活性。0件OFFは両方無効、0件ONは左だけ有効。Escで右に復帰。Action型は利用実績確認後|
|Actions / Zoom Control|work-graph:23,review-desk:298|登録保留|拡縮は共通。倍率・全体・選択へを分離し、Icon Button群で足りる間は独立させない|
|Inputs / Form Group|access-desk:138,work-desk:235,topic-desk:271|[CMP-000038 Form Group](../../../../04_UI/Definitions/CMP-000038/component_definition.md) 第1版|項目群の整列・列幅・折返し。縦横・列数は配置属性。条件分岐は利用側|
|Inputs / Form Field|access-desk:140,topic-desk:274|[CMP-000039 Form Field](../../../../04_UI/Definitions/CMP-000039/component_definition.md) 第1版|Label、必須、説明、エラー、入力との関連付け。縦／横。単体入力に外枠を強制しない|
|Inputs / Text Field|button-controls:42,access-desk:10|[CMP-000009 Text Field](../../../../04_UI/Definitions/CMP-000009/component_definition.md) 第3版|Standard／Search。入力種別、クリア、読取専用、無効、Invalid、Focusは外周一重|
|Inputs / Text Area|review-desk:411,topic-desk:217|[CMP-000022 Text Area](../../../../04_UI/Definitions/CMP-000022/component_definition.md) 第2版|単独利用・Form Field内、未保存、読取専用、選択位置復帰。下書き管理は外側|
|Inputs / Select|review-desk:72,review-desk:77,button-controls:47|[CMP-000010 Select](../../../../04_UI/Definitions/CMP-000010/component_definition.md) 第3版|Standard／Compact／Ghost。開閉・未選択・無効・Focus。種別Badgeを分離。管理コマンドと値変更を分け、権限・Direct順を再現|
|Inputs / Checkbox|topic-desk:270,review-desk:15|[CMP-000025 Checkbox](../../../../04_UI/Definitions/CMP-000025/component_definition.md) 第3版|未選択／選択と無効の組合せ、Invalid、Focus。中間状態は該当時のみ。ネイティブ状態も見本で確認|
|Inputs / Checkbox Group|topic-desk:270|[CMP-000040 Checkbox Group](../../../../04_UI/Definitions/CMP-000040/component_definition.md) 第1版|複数の宿題の選択。0・一部・全件、項目単位の無効|
|Inputs / Radio Button|review-desk:605|[CMP-000041 Radio Button](../../../../04_UI/Definitions/CMP-000041/component_definition.md) 第1版|単一項目の選択・非選択、無効、Focus。説明文の有無|
|Inputs / Radio Group|review-desk:599|[CMP-000026 Radio Group](../../../../04_UI/Definitions/CMP-000026/component_definition.md) 第3版|候補再取得、現在版、選択変更、グループ単位の操作。親の責任は排他制御|
|Inputs / Segmented Control|work-views:201,work-views:114|[CMP-000024 Segmented Control](../../../../04_UI/Definitions/CMP-000024/component_definition.md) 第2版|日／週と幅の小中大。排他選択と濃淡・フォーカス。Segmentは既存Button等を再利用できるか確認|
|Inputs / Date Field|topic-desk:274,work-desk:242|[CMP-000027 Date Field](../../../../04_UI/Definitions/CMP-000027/component_definition.md) 第2版|日付／日時、未設定、Invalid、無効。月日入力と日時を無理に同じ形式にしない|
|Inputs / Switch|button-controls:55|登録保留|切替ボタンのみでは不要。スイッチ固有の使用先を確認|
|Inputs / Slider|work-views:201|登録保留|名称幅の3択はSegmented Control。連続量の利用箇所が出るまで保留|
|Navigation / Navigation Item|app:15,access-desk:53|[CMP-000042 Navigation Item](../../../../04_UI/Definitions/CMP-000042/component_definition.md) 第1版|Current、Hover、Focus、Disabledを分離。CurrentはToggleの選択状態と異なる|
|Navigation / Tabs|work-desk:318,work-desk:172|[CMP-000011 Tabs](../../../../04_UI/Definitions/CMP-000011/component_definition.md) 第3版|Switch／Anchor。表示切替とスクロール追従、キーボード操作の違いを定義|
|Navigation / Tab Item|work-desk:318|親に統合：[CMP-000011 Tabs](../../../../04_UI/Definitions/CMP-000011/component_definition.md) 第3版|Icon・Label・Count、Current、Hover、Focus。下線の位置を確認|
|Navigation / Menu|review-desk:77,button-controls:59|[CMP-000043 Menu](../../../../04_UI/Definitions/CMP-000043/component_definition.md) 第1版|候補集合・コマンド・キーボード移動・開閉連携。表示位置はPopover|
|Navigation / Menu Container|review-desk:81|親に統合：[CMP-000043 Menu](../../../../04_UI/Definitions/CMP-000043/component_definition.md) 第1版|外枠、余白、最大高、スクロール。Popoverとの二重背景・境界を禁止|
|Navigation / Menu Item|review-desk:82|[CMP-000044 Menu Item](../../../../04_UI/Definitions/CMP-000044/component_definition.md) 第1版|選択済み・無効・Hover・Focus、補助情報、管理コマンド。子の名称を業務依存にしない|
|Navigation / Breadcrumb|work-desk:260|[CMP-000045 Breadcrumb](../../../../04_UI/Definitions/CMP-000045/component_definition.md) 第1版|親子の参照と現在地。閲覧履歴と区別。名称が長い場合の省略|
|Navigation / Breadcrumb Item|work-desk:260|親に統合：[CMP-000045 Breadcrumb](../../../../04_UI/Definitions/CMP-000045/component_definition.md) 第1版|遷移可能な祖先と現在地を分ける。区切りはPart。実際に独立遷移しない箇所はIdentifierで足りる|
|Collections / List|topic-desk:98,review-desk:391|[CMP-000046 List](../../../../04_UI/Definitions/CMP-000046/component_definition.md) 第1版|単一・複数・選択なし。フィルター外選択と操作対象を分ける。範囲選択の責任をSCRから分離|
|Collections / List Row|button-controls:33,topic-desk:98|[CMP-000014 List Row](../../../../04_UI/Definitions/CMP-000014/component_definition.md) 第3版|選択・Hoverは背景主体。Gitの変更種別色と文字ウェイト維持。Focus重畳|
|Collections / Item Grid|daily-summary:116|登録保留|指標4件だけならStackで十分。可変個数の反復配置が確認できれば独立|
|Collections / Table|review-desk:237|[CMP-000047 Table](../../../../04_UI/Definitions/CMP-000047/component_definition.md) 第1版|列定義・見出し・整列。Markdownの静的表に不要な操作を付けない|
|Collections / Table Header|work-desk:77,review-desk:237|親に統合：[CMP-000047 Table](../../../../04_UI/Definitions/CMP-000047/component_definition.md) 第1版|列名、固定、狭幅での列対応。ソートは実例確認後|
|Collections / Table Row|work-desk:81|親に統合：[CMP-000047 Table](../../../../04_UI/Definitions/CMP-000047/component_definition.md) 第1版|行単位の選択・高さと列の同期。静的行も許容|
|Collections / Table Cell|work-desk:83|親に統合：[CMP-000047 Table](../../../../04_UI/Definitions/CMP-000047/component_definition.md) 第1版|列の整列、省略、数値、任意の子CMP|
|Collections / Tree|review-desk:276|[CMP-000048 Tree](../../../../04_UI/Definitions/CMP-000048/component_definition.md) 第1版|階層、開閉、選択、検索結果への切替。File Treeはまず利用例|
|Collections / Tree Item|review-desk:282,work-views:186|[CMP-000049 Tree Item](../../../../04_UI/Definitions/CMP-000049/component_definition.md) 第1版|深さ、葉・親、展開、現在地。開閉と選択を分離。補足情報は差替可能|
|Collections / Tree Grid|work-desk:77|[CMP-000050 Tree Grid](../../../../04_UI/Definitions/CMP-000050/component_definition.md) 第1版|複数列、未所属、階層、親を絞り込んだ時の表示。狭幅時の列縮退|
|Collections / Board|work-views:133|[CMP-000051 Board](../../../../04_UI/Definitions/CMP-000051/component_definition.md) 第1版|目標／タスク、列幅とペイン追従、空・絞り込み。ドラッグ操作を新設しない|
|Collections / Board Column|work-views:151|[CMP-000052 Board Column](../../../../04_UI/Definitions/CMP-000052/component_definition.md) 第1版|独立CMP。件数、列開閉、列内スクロール、空列。PanelとCardを利用|
|Collections / Timeline|work-views:165|[CMP-000053 Timeline](../../../../04_UI/Definitions/CMP-000053/component_definition.md) 第1版|時間軸・名称列・行同期。横移動時は名称を固定。Tree Grid全体を流用しない|
|Collections / Timeline Header|work-views:173,work-views:201|親に統合：[CMP-000053 Timeline](../../../../04_UI/Definitions/CMP-000053/component_definition.md) 第1版|月・日付・曜日、日／週、今日・期間、名称列幅。目盛り・今日線はPart|
|Collections / Timeline Row|work-views:180|親に統合：[CMP-000053 Timeline](../../../../04_UI/Definitions/CMP-000053/component_definition.md) 第1版|Tree Itemと時間軸を同じ行に配置。先行・後続、選択、未設定、長い名称|
|Collections / Timeline Bar|work-views:184|[CMP-000032 Timeline Bar](../../../../04_UI/Definitions/CMP-000032/component_definition.md) 第3版|期間、範囲外、選択、Focus。点や菱形と区別|
|Collections / Timeline Marker|work-views:184|[CMP-000054 Timeline Marker](../../../../04_UI/Definitions/CMP-000054/component_definition.md) 第1版|期限点／到達菱形、範囲端、未設定時は偽の点を描かない|
|Collections / Dependency Graph|work-graph:123,work-graph:433|[CMP-000055 Dependency Graph](../../../../04_UI/Definitions/CMP-000055/component_definition.md) 第1版|グループ開閉、方向、ズーム、選択経路、他グループ参照。通常選択で左位置を維持。Canvasは内部|
|Collections / Graph Node|work-graph:219,work-graph:266|[CMP-000056 Graph Node](../../../../04_UI/Definitions/CMP-000056/component_definition.md) 第1版|選択・Hover・Focusと前後関係を分離。ID、名称、Status。現在の後続強調を維持|
|Collections / Graph Edge|work-graph:183,work-graph:199|[CMP-000057 Graph Edge](../../../../04_UI/Definitions/CMP-000057/component_definition.md) 第1版|角丸直交線、合流、Default／Highlighted。矢印はPart。関連と依存を混ぜない|
|Charts / Line Chart|daily-summary:93|[CMP-000058 Line Chart](../../../../04_UI/Definitions/CMP-000058/component_definition.md) 第1版|計画破線・実績実線、観測日、点、単位。未観測の値を0で結ばない。軸と目盛りはPart|
|Charts / Distribution Bar|daily-summary:111,work-desk:142,work-graph:113|[CMP-000023 Distribution Bar](../../../../04_UI/Definitions/CMP-000023/component_definition.md) 第2版|100%連続積上げ。Summaryの9px・Workの7px、Graphの短幅、0件／未取得／1件だけ判断待ち。値と凡例を分離|
|Charts / Legend|daily-summary:119,work-desk:143|[CMP-000059 Legend](../../../../04_UI/Definitions/CMP-000059/component_definition.md) 第1版|状態別の色・名称・件数、折返し。表示のみ／遷移可能|
|Charts / Legend Item|daily-summary:119,work-desk:143|親に統合：[CMP-000059 Legend](../../../../04_UI/Definitions/CMP-000059/component_definition.md) 第1版|Display／Action。0件・その他を誤操作させない。Hover・Focus・Disabled|
|Feedback / Tooltip|interactions:13|[CMP-000033 Tooltip](../../../../04_UI/Definitions/CMP-000033/component_definition.md) 第2版|Hover／Focus、遅延・端回避・Esc。アイコンの読み上げ名を別に保持|
|Feedback / Notice|app:32,settings-desk:124|[CMP-000018 Notice](../../../../04_UI/Definitions/CMP-000018/component_definition.md) 第2版|画面内の警告・結果・再取得。コンテンツ置換はState Viewへ。種類は必要分のみ|
|Feedback / State View|review-desk:774,work-views:135,source-views:29|[CMP-000060 State View](../../../../04_UI/Definitions/CMP-000060/component_definition.md) 第1版|Empty／No Results／Error／Restricted／Offline。条件解除と再取得を区別、領域を指定|
|Feedback / Progress Bar|daily-summary:116|[CMP-000017 Progress Bar](../../../../04_UI/Definitions/CMP-000017/component_definition.md) 第2版|単一値／未算出。ガイドの見本で利用。通常Dの推移や状態分布をこれで代用しない|
|Feedback / Toast|identifier:57|登録保留|持続時間と独立した一時通知の使用先を確認。コピー結果だけで採用しない|
|Feedback / Spinner|monitor:21|登録保留|稼働状態アイコンと読込中アニメーションを区別|
|Feedback / Skeleton|source-views:29|登録保留|未取得を空状態にしない。骨組み表示の明確な使用先が必要|
|Layout / Stack|layout.css:23,access-desk.css:27|[CMP-000061 Stack](../../../../04_UI/Definitions/CMP-000061/component_definition.md) 第1版|縦横・Gap・整列・折返し。親ごとにTrialの寸法を照合し、一律8pxへ丸めない|
|Layout / Spacer|layout.css:24,app:27,work-desk:319|親に統合：[CMP-000061 Stack](../../../../04_UI/Definitions/CMP-000061/component_definition.md) 第1版|余剰を伸縮、縦横双方。固定余白はGapで指定|
|Layout / Card|work-views:140|[CMP-000062 Card](../../../../04_UI/Definitions/CMP-000062/component_definition.md) 第1版|Board等の情報単位。選択・Hover・Focus、警告文、長文。見た目違いのみで種類を増やさない|
|Layout / Panel|work-desk:333,review-desk:391|[CMP-000004 Panel](../../../../04_UI/Definitions/CMP-000004/component_definition.md) 第2版|固定見出し／可変本文／任意フッター。Joinedで角と外枠を一本化、列間の余白維持|
|Layout / Divider|review-desk:75,app:25|[CMP-000063 Divider](../../../../04_UI/Definitions/CMP-000063/component_definition.md) 第1版|水平／垂直。装飾線と操作用の境界を区別|
|Layout / Splitter|review-desk:769,work-desk:350|[CMP-000064 Splitter](../../../../04_UI/Definitions/CMP-000064/component_definition.md) 第1版|縦横の境界、ドラッグ、キー、最小最大、折り畳み復帰。比率と開閉はPATへ|
|Layout / Scroll Area|review-desk:49,work-graph:32|[CMP-000065 Scroll Area](../../../../04_UI/Definitions/CMP-000065/component_definition.md) 第1版|縦横、必要な位置保存・復元、選択と再表示の違い。子のスクロールを奪わない|
|Layout / Scroll Bar|layout.css:68|親に統合：[CMP-000065 Scroll Area](../../../../04_UI/Definitions/CMP-000065/component_definition.md) 第1版|Thumb・Track・厚さ・Hover。OS標準を尊重し、疑似要素で実現しても定義を残す|
|Layout / Accordion|work-graph:123,review-desk:420|[CMP-000066 Accordion](../../../../04_UI/Definitions/CMP-000066/component_definition.md) 第1版|単一／複数展開、親子の復元、全開閉。見出し選択と開閉の分離|
|Layout / Accordion Item|work-graph:102,topic-desk:273|[CMP-000012 Accordion Item](../../../../04_UI/Definitions/CMP-000012/component_definition.md) 第2版|Expanded／Collapsed、Focus、見出し補足、選択中の子を隠した印。単独開閉にも対応|
|App Structure / Top Bar|app:23,review-desk:72,monitor:34|[CMP-000067 Top Bar](../../../../04_UI/Definitions/CMP-000067/component_definition.md) 第1版|Leading・Trailing、狭幅代替、セレクター群とモニター。ブランドロゴをトップへ複製しない|
|App Structure / Side Bar|app:15,layout.css:31|[CMP-000068 Side Bar](../../../../04_UI/Definitions/CMP-000068/component_definition.md) 第1版|上端から全高。ロゴ・現在地・下部操作。狭幅時は退避。展開版を先に作らない|
|App Structure / Page Header|work-desk:317,review-desk:798|[CMP-000069 Page Header](../../../../04_UI/Definitions/CMP-000069/component_definition.md) 第1版|見出し・任意のTabs・主操作・更新→詳細開閉→別タブ。詳細全幅化は別操作|
|App Structure / Filter Bar|work-desk:63,topic-desk:98,button-controls:51|[CMP-000070 Filter Bar](../../../../04_UI/Definitions/CMP-000070/component_definition.md) 第1版|通常はパネル外、ソース管理は列内。解除・条件件数・狭幅。フィルターの適用処理は外|
|App Structure / Tool Bar|work-views:114,work-graph:23,review-desk:297|[CMP-000071 Tool Bar](../../../../04_UI/Definitions/CMP-000071/component_definition.md) 第1版|アクション群・区切り・折返し、日程とGraphとFilesで構成差|
|App Structure / Status Bar|review-desk:650|登録保留|Git情報帯を独立させる理由があるか。まずTool BarとNoticeで構成|
|Viewers / Code Viewer|review-desk:294,review-desk:298|[CMP-000072 Code Viewer](../../../../04_UI/Definitions/CMP-000072/component_definition.md) 第1版|原文・コード、折返し、配色、長行、読取不可。単なるText/Codeとは役割を区別|
|Viewers / Diff Viewer|review-desk:414,review-desk:420|[CMP-000073 Diff Viewer](../../../../04_UI/Definitions/CMP-000073/component_definition.md) 第1版|左右と統合、折返し、複数ファイル、全開閉、競合。ステージ等は外部操作|
|Viewers / Markdown Viewer|review-desk:229,review-desk:304|[CMP-000074 Markdown Viewer](../../../../04_UI/Definitions/CMP-000074/component_definition.md) 第1版|プレビュー、原文、目次、相対リンク、アンカー、リンク切れ。HTMLは原文のまま|
|Viewers / Image Viewer|review-desk:291,review-desk:298|[CMP-000075 Image Viewer](../../../../04_UI/Definitions/CMP-000075/component_definition.md) 第1版|画像表示・倍率・拡縮。Graphのfit・パンは無条件に移植しない|
|Custom / Execution Monitor|monitor:21,monitor:34,monitor:71|[CMP-000076 Execution Monitor](../../../../04_UI/Definitions/CMP-000076/component_definition.md) 第1版|状態・件数・通知。PCはPopover、狭幅は全面。実行の集計や取得は注入|
|Custom / AI Briefing|daily-summary:77|登録保留|通常・初回・古い・未取得・根拠展開。Panel等で組める間はSCRで構成|
|Custom / Commit History|review-desk:441,review-desk:794|登録保留|Three Pane View＋List＋Diff Viewerの組立を先に試す。機能全体をCMPにしない|
|Patterns / App Shell|共通枠。ログインは外|[PAT-000006 App Shell](../../../../04_UI/Definitions/PAT-000006/pattern_definition.md) 第4版|Side Bar全高、Top Barは残幅、Main、狭幅で機能メニュー。各バーの外観は子が所有|
|Patterns / Single Pane View|設定の一般・ツール・ネットワーク、利用開始、実行詳細|[PAT-000009 Single Pane View](../../../../04_UI/Definitions/PAT-000009/pattern_definition.md) 第1版|settings-desk:112–125、access-desk:103、monitor:61。全幅／幅制限。ログインは中央配置の利用例候補|
|Patterns / Split View|Summary、Workの4View、Topics・宿題・会議、Files、管理、AI選択、下記の履歴以外のソース管理|[PAT-000010 Split View](../../../../04_UI/Definitions/PAT-000010/pattern_definition.md) 第1版|主副は対等でもよい。分割・主のみ・副のみ、独立位置と幅の復元。作業ツリー左上下は別の境界。Summary狭幅はセクション移動も維持|
|Patterns / Three Pane View|コミット履歴|[PAT-000011 Three Pane View](../../../../04_UI/Definitions/PAT-000011/pattern_definition.md) 第1版|24／28／残幅を基準に最小幅を適用。全列・左なし・右なし・中央のみ・右のみ、スマホ3段階|
|Patterns / Dialog|登録、議事録編集、プロフィール、確認、スマホ機能選択|[PAT-000012 Dialog](../../../../04_UI/Definitions/PAT-000012/pattern_definition.md) 第1版|views:1、access-desk:44,209、app:222。見出し・内容・任意操作、Esc・復帰・未保存保護|
|Patterns / Popover|対象選択のメニュー、PCの実行モニター|[PAT-000013 Popover](../../../../04_UI/Definitions/PAT-000013/pattern_definition.md) 第1版|review-desk:77、monitor:71。起点、端回避、外側、Esc、フォーカス復帰。スマホの全面表示は別に確認|

</details>

**画面側の責任**　選択対象と画面での効果、表示名と状態変換、条件・データの権限は画面側。旧来の補助関数名は呼出互換のため一部維持するが、別の公開単位には数えない。旧見本へのリンクは後継へ転送。以下の ds.4 以前の数値と利用先は当時の観察であり、現行の検証結果ではない。

### ds.5 の再現条件と限界

|境界|条件・結果|
|---|---|
|資産と参照|Design_System と Definitions それぞれで npm run typecheck・build・test。24件＋4件。旧38件から23件改版、15件廃止、48件新規。描画属性は旧402→456（狭幅・キーボード等の網羅率ではない）。SCR-000021 は直接17件・間接のみ7件。Dialog の任意の名称照合と Identifier の任意のコピー操作は不使用。|
|独立性|Design_System だけを空の一時領域へコピー（ローカルの依存を含む。Generatedを除外）。型検査・再生成・24件実行、生成先の各ファイルは同一。新規ダウンロード、外部デザインツール・サービス不要。全SCR・本体への移植は別判断。|
|直接閲覧|オフライン Edge で71個別入口に見本を確認。一覧1440・390。共通枠の1120×620の見本で側面幅56・全高620、上部は左56から高さ48。管理先頭→Direct→Isolation、管理権限なし・長名・テーマ変更・実行モニターを確認。Chromeで意味定義を Button / Primary で検索→高さの参照を展開→基準寸法→履歴で復帰。|
|組立|Chrome、多件・Deep Lagoon、コミット履歴の両境界を右キーで変更、履歴と詳細を閉じ復帰。1440で326/381/653→354/408/598、1200で269/314/538→291/336/493、復帰後も変更後と一致。390で履歴→変更→差分を各366で表示。200%の1440相当で作業ツリー上下独立、112件選択→2件表示・110件除外、Escの焦点、左右と折返し、入力保持・破棄中止を確認。|
|是正後の再試験|初回独立レビュー・文書監査・不足影響監査（66e89f25e2b5）を集約。履歴両境界を Home で絞ると幅881・1200では中央280。履歴と詳細を閉じて復帰後も同じ。390で実行モニターの通常・0件・取得不能から「閉じる」で起点へ復帰。共通枠の外観を Deep Lagoon から Default へ変え、長名リポジトリ・作業先・テーマ・選択を別タブ用URLで照合。選択ノードの文字色、素材の直接指定と利用除外、画面版、構成図の配置候補と実際の内包、現在参照とひな型を是正。|
|別タブ再確認|第2回（bb15b2542564）で構成例の受け側にテーマ読取漏れ。共通のブランド・テーマ検証を適用。Chromeでコンセプト・画面構成・App Shellから Default → Deep Lagoon、別タブの実表示がいずれも #005862、OBJ-000023 と一致。|
|同条件照合|標準の作業ツリーで選定版と画面見本を各6テーマで照合。Edge 1440・1200・390、Chrome 1440の200%（実効720）。選択中の render.ts の行文字色は24組で一致。PC両幅でそれぞれ詳細全幅へ切り替え「分割に戻す」を確認。狭幅では画面見本に明示の「詳細を開く」があるが選定版は行から進む。共通枠を含めない部分実証のため操作配置の同一性は未達。|
|比較|Viewer契約試験は標準の作業ツリーで選択行・パス・変更種別・主ボタン・折り返しの計算値を6テーマ照合。既決の不透明化補正のみ使用し、文字の重みは実際のラベルで取得。選定版・基本色142件は変更対象外。|
|全体検査|変更前後ともエラー1,363、警告2。UI/SPEC対応表の既存指摘の現定義集合値のみ 22d9bca6 → ebe6a06a。ここだけ置換した出力は変更前と全文一致。正式な旧契約への適合・工程通過を意味しない。|
|未確認・制約|確認した場面と表示属性のみ。全画面の画素一致、全入力×全状態、実機・読み上げ・400%、実権限・通信・本体操作は未評価。共通枠と各部品は利用例。ツリーの高度なキー移動、任意文書の構文処理、時間軸の全業務条件、グラフの任意配置・経路探索・大量データ、履歴以外の未組込3表示は選定案を置換しない。|

<a id="semantic-rebuild"></a>

## 適用先別の意味定義と閲覧の再編（ds.4 継続候補、未承認）

選定版 trial.27（cc117ab05）と作業開始時の両領域 1,221ファイル、照合値先頭 46ef8c997f1f を基準にした。試行・本体・正式規則は対象外。[UI定義](../../../../04_UI/Definitions/UI-000021/ui_definition.md#coverage)で画面への配分、[統合入口](../../../../04_UI/02_Visual_Design.html#semantic)で値と利用先を確認する。既存の抽出記録や版ごとの観察を今回の合格数には含めない。

| 選定版の出発点（Trials/Assets/Scripts） | 引継ぎと確認先 |
|---|---|
| app・monitor・interactions・icons：機能列、対象選択、監視、補足 | AppShell の上部と側面を分離。Avatar、ContextPicker、IconButton、Icon、Select、Popover、Tooltip。メニュー選択と状態通知、狭幅での機能選択を区別。 |
| daily-summary・work-desk・work-views・work-graph・identifier：進捗、所属、期間、担当 | Progress、Distribution、Disclosure、Identifier、Tabs、SectionNav、SegmentedControl、TimelineBar と ScheduleView。親の展開、表示モード切替と業務上の実行状態は別。依存線は独立した入力・出力が確定せず画面内に保つ。 |
| topic-desk・draft-guard：会議、宿題、入力の保持と破棄 | Checkbox、DateField、TextArea、Dialog、UnsavedChanges。受付や保存の可否は画面判断。 |
| review-desk・button-controls：ファイル、作業ツリー上下／履歴中央、まとめて読む差分 | Panel、SplitPane、ListRow、Count、Status、Button、ToggleButton、SplitToggleButton。Filtering、MasterDetail、MultiSelection、DiffViewing、DestructiveAction。隠れた選択と列内の表示件数を分ける。 |
| access-desk・settings-desk・model：ログイン・管理、設定、拒否・空・失敗 | TextField、RadioGroup、Notice。共通の概要、操作、確認に加え、権限と回復先は対象側の契約。未取得は空と混ぜない。 |

30部品・8方式は上記の公開目的を継承。新ID・統合廃止なし。描画先の追加や重複宣言の除去は既存所有者で扱う。画面固有の抽出は未登録と区別し、全SCRでの再利用実績にはしない。

### 参照移行と比較条件

- 固定・派生142色は前節の合意を維持。旧テーマの color.役割、radius.対象、旧レイアウトの space・size・text は同じ接尾辞の Semantic.Base へ展開。旧ファイルはブランド配下の Themes と Semantic/Base に移動し、二重入力を廃止。従来の短いCSS変数は合成と未移植の画面配置にも必要で、未使用として削除しない。
- 例：作業ツリーのステージ → [主操作](../../../../04_UI/Design_System/Products/Workbench/Components/Button/button.html) → Components/Button/Primary/Background/Color/Default → Base/color/primary → Default の Cyan/Sky/Solid。選択済み行は ListRow/Background/Color/Selected、文字や記号の強調とは別。旧所有者別の色先頭・状態先頭パスは出力しない。値・直接参照・描画先・逆引きは[意味別一覧](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html)、見本側では末尾の閉じた表を開く。
- 生成する semantic.tokens.json の既定ツリーは基本役割と専用別名。追加情報の design.modes は提供組ごとの解決値・参照・式、design.bindings は描画先と変数名。共通型と状態展開は Contracts、種類・部位は各定義。独自の混色やブラウザの描画条件、フォントの代替順を外部変数で完全再現する契約ではない。外部同期なし。
- Edge のオフライン起動で標準1440×900と390幅の試行入口（summary、explorer、timeline、board、graph、topics、actions、meet、files、diffと他4タブ、repos、spaces、settings、users、login）を確認。プロフィールは独立した scene とせず共通枠の操作として静的照合。全メニューの全遷移を再実測したものではない。
- D案の diff と SCR の標準で同じ先頭ファイル・同じ表示件数、6テーマ。複数選択の通常時は両者98×34、矢印13×13、ステージ84×34。対象0件のOFFは両方無効、ONは左だけ有効。Spaceで解除、メニューをEscで閉じ矢印に復帰。1200・390でも確認。独立見本は全体枠・Git通信や5タブ全体を再現しないので、絶対座標・ペイン高・全背景の画素一致は主張しない。
- Edge 1440・390とChrome 200%（1440→720 CSS px）で単独一覧30・8、部品・差分の閉じた表、基本色142・選択欄なし、意味別の部品絞り込み、図柄と代表画面を確認。試験用コピーの別ブランドで Default と独自 Ink だけを表示し、ロゴ差、文字16px・操作高38pxを確認。配布には含めない。全ブランドの実データ、400%、実機と読み上げ、全状態の背景合成と操作の完全一致は未判定。
- 再照合：Button のメニュー項目、表示単位選択の枠・無効・焦点を専用の定義に接続。共通の役割130件（全テーマの和集合）、部品380件、方式22件。独自の描画を持たない5方式は子の役割を再登録しない。Edge の統合表示で親名の遷移と開閉、旧リンク、単独で Button 71件・DiffViewing 7件の閉じた表を展開し、Default の別名・解決値を横断表と突合（差0）。試験用ブランドでは共通テーマのない比較を無効化し、文字・寸法の採寸見本も追随。移植範囲のソース・登録情報・依存を別ディレクトリに複製して型検査と定義生成を確認。本体への接続は未実施。
- 作業ツリーの分割→全幅→分割（1440・1200）、詳細→一覧（390、Chrome 200%）は両者でページ横超過0。共通設計23件、画面定義4件、Viewer契約試験に成功。両領域の生成物12ファイルは再生成で一致。生成と並行した試験は一時的にCSS未生成で失敗したため、生成完了後に検査する。
- 再現：Design_System、Definitions の順にそれぞれ npm run typecheck、npm run build、npm test。次に当資料群の viewer-contract.test.cjs をNodeで実行。全体Checkerは改定候補と現行契約が異なるため、差分と現行不合格を分ける。独立確認と監査は固定した作業版を対象に別途実施し、人による承認と区別する。

<a id="primitive-migration"></a>

## 基本色（Primitive Color）の移行｜4色の不透明化とシアン2件の統合

[基本色一覧](../../../../04_UI/Design_System/Products/Workbench/Tokens/palette.html) で具体名または完全名を検索し、色見本から参照先・参照元を確認する。以下の対応は変更時点の記録のみ。後続の編集は固定色と派生式を使う。下の[再抽出時の記録](#extraction)に対し、命名方針、派生4色のSolid化、シアン2件の統合は人の指定に基づく。定義全体の承認とは別。

|対象|着手時 → 移行後と照合結果|
|---|---|
|基準|cc117ab05＋先行変更（04_UI と本資料群、依存パッケージ除外、1,220ファイル、照合値先頭 9c6ebfd4e77b）。試行D trial.27 は変更なし|
|固定色|118 → 116 → 114。白の完全不透明と青の8%の重複各1組を統合後、シアンの14%と30%をそれぞれ同じRGBの既存強度へ統合。同じ具体名のRGBは同じグループ内の成分参照で共有。丸めたHEXだけで統合しない|
|派生色|28 → 28。生成時に既存の混合順・比率・小数精度で解決。混合処理と名前の変換は独自処理。解決値は生成物であり第2の編集元にしない|
|改名のみの全件照合|146 → 144。旧値ごとに解決後のRGBAを突合、値差なし。6テーマの用途別割当（Semantic）の解決値も全件同一。再抽出時と同じ301件の照合は一致301・差0・欠落0|
|指定変更後|146 → 142（固定114・派生28）。全件でRGBを維持。不透明度の変更は下記6件だけ。|
|可搬性|完全名 Primitive/Color/Cyan/Bright/L1、変数名 Color/Cyan/Bright/L1、単一モード Default。DTCG参照は `{Primitive.Color.Cyan.Bright.L1}`。生成名は色詳細で逆引き。外部ツールでの実取込は未検証|

<details><summary>移行元146件 → 完全名の対応（移行時点）</summary>

左の共通部分に / と右の強度を連結する。透明は直下で完結。統合前の仮名 Review は廃止。対応先は最終の強度を記載する。

|完全名の共通部分|旧ID → 強度|
|---|---|
|Primitive/Color/White/Pure|color025 → Solid、color058 → Solid|
|Primitive/Color/White/Frost|color008 → L5|
|Primitive/Color/White/Pearl|color026 → Solid|
|Primitive/Color/White/Ice|color046 → Solid|
|Primitive/Color/White/Snow|color059 → Solid|
|Primitive/Color/White/Mist|color070 → Solid|
|Primitive/Color/White/Cloud|color073 → Solid|
|Primitive/Color/White/Porcelain|color087 → Solid|
|Primitive/Color/Gray/Fog|color062 → Solid|
|Primitive/Color/Gray/Silver|color027 → Solid|
|Primitive/Color/Gray/Steel|color063 → Solid|
|Primitive/Color/Gray/Ash|color036 → L2|
|Primitive/Color/Gray/Slate|color065 → Solid|
|Primitive/Color/Gray/Storm|color079 → Solid|
|Primitive/Color/Gray/Pewter|color117 → Solid|
|Primitive/Color/Gray/Graphite|color094 → Solid|
|Primitive/Color/Transparent|source5 → 直下|
|Primitive/Color/Navy/Abyss|color039 → Solid|
|Primitive/Color/Navy/Midnight|color001 → Solid|
|Primitive/Color/Navy/Deep|color015 → Solid|
|Primitive/Color/Navy/Dark|color002 → Solid|
|Primitive/Color/Navy/Marine|color003 → Solid|
|Primitive/Color/Navy/Ink|color018 → Solid|
|Primitive/Color/Navy/Harbor|color064 → Solid|
|Primitive/Color/Navy/Ocean|color078 → Solid|
|Primitive/Color/Navy/Eclipse|color053 → L4|
|Primitive/Color/Navy/Trench|color040 → L5|
|Primitive/Color/Navy/Fjord|color056 → L4|
|Primitive/Color/Navy/Baltic|color041 → L5|
|Primitive/Color/Navy/Admiral|color106 → L5|
|Primitive/Color/Navy/Twilight|color019 → L4|
|Primitive/Color/Navy/Night|color020 → L4|
|Primitive/Color/Navy/Prussian|color021 → L4|
|Primitive/Color/Navy/Denim|color022 → L5|
|Primitive/Color/Navy/Charcoal|color032 → L3、color035 → L4、color104 → L5|
|Primitive/Color/Blue/Snow|color060 → Solid|
|Primitive/Color/Blue/Ice|color074 → Solid|
|Primitive/Color/Blue/Frost|color061 → Solid|
|Primitive/Color/Blue/Breeze|color084 → Solid|
|Primitive/Color/Blue/Pale|color075 → Solid|
|Primitive/Color/Blue/Cloud|color076 → Solid|
|Primitive/Color/Blue/Powder|color009 → L5、color010 → L4|
|Primitive/Color/Blue/Glacier|color047 → Solid|
|Primitive/Color/Blue/Sky|color077 → Solid|
|Primitive/Color/Blue/Periwinkle|color028 → Solid（派生）|
|Primitive/Color/Blue/Mist|color048 → Solid|
|Primitive/Color/Blue/Sapphire|color105 → L4|
|Primitive/Color/Blue/Azure|color037 → L2、source27 → L4|
|Primitive/Color/Blue/Cornflower|color023 → L1、color038 → L1、color024 → L2、source26 → L3|
|Primitive/Color/Blue/Cobalt|source6 → Solid|
|Primitive/Color/Blue/Slate|color107 → Solid|
|Primitive/Color/Blue/Indigo|color110 → Solid|
|Primitive/Color/Blue/Bright|color112 → Solid|
|Primitive/Color/Blue/Royal|color109 → Solid|
|Primitive/Color/Blue/Deep|color080 → Solid|
|Primitive/Color/Blue/Steel|color066 → Solid|
|Primitive/Color/Cyan/Bright|source1 → Solid、color004 → L1、color005 → L2、color006 → L3、color102 → L3、color007 → L4、color103 → L5|
|Primitive/Color/Cyan/Vivid|color042 → L1、color043 → L2、color044 → L3、color045 → L4、source28 → L4、color057 → L5|
|Primitive/Color/Cyan/Electric|source29 → L4|
|Primitive/Color/Cyan/Turquoise|source10 → Solid|
|Primitive/Color/Cyan/Sky|color011 → Solid（派生）|
|Primitive/Color/Cyan/Aqua|color049 → Solid（派生）|
|Primitive/Color/Teal/Mist|color088 → Solid|
|Primitive/Color/Teal/Pale|color089 → Solid|
|Primitive/Color/Teal/Haze|color090 → Solid|
|Primitive/Color/Teal/Sage|color091 → Solid|
|Primitive/Color/Teal/Steel|source25 → Solid|
|Primitive/Color/Teal/Medium|color095 → Solid|
|Primitive/Color/Teal/Dark|color099 → Solid|
|Primitive/Color/Teal/Deep|color092 → Solid|
|Primitive/Color/Teal/Ink|color093 → Solid|
|Primitive/Color/Teal/Pine|color067 → Solid（派生）|
|Primitive/Color/Teal/Spruce|color071 → L2（派生）、source14 → Solid|
|Primitive/Color/Teal/Jade|color081 → Solid（派生）|
|Primitive/Color/Teal/Emerald|color085 → L2（派生）、source17 → Solid|
|Primitive/Color/Green/Pale|color100 → Solid|
|Primitive/Color/Green/Light|source23 → Solid|
|Primitive/Color/Green/Mint|color012 → Solid（派生）|
|Primitive/Color/Green/Spring|color016 → L2（派生）、source2 → Solid|
|Primitive/Color/Green/Seafoam|color050 → Solid（派生）|
|Primitive/Color/Green/Emerald|color054 → L2（派生）、source11 → Solid|
|Primitive/Color/Green/Leaf|color029 → Solid（派生）|
|Primitive/Color/Green/Grass|color033 → L2（派生）、source7 → Solid|
|Primitive/Color/Green/Forest|color096 → Solid|
|Primitive/Color/Yellow/Butter|color114 → Solid|
|Primitive/Color/Yellow/Cream|color111 → Solid|
|Primitive/Color/Yellow/Straw|source24 → Solid|
|Primitive/Color/Yellow/Honey|color013 → Solid（派生）|
|Primitive/Color/Yellow/Amber|source3 → Solid|
|Primitive/Color/Orange/Cream|color108 → Solid|
|Primitive/Color/Orange/Sand|color030 → Solid（派生）|
|Primitive/Color/Orange/Apricot|color051 → Solid（派生）|
|Primitive/Color/Orange/Bright|source12 → Solid|
|Primitive/Color/Orange/Caramel|source8 → Solid|
|Primitive/Color/Orange/Ochre|color097 → Solid|
|Primitive/Color/Orange/Copper|source18 → Solid|
|Primitive/Color/Orange/Bronze|source15 → Solid|
|Primitive/Color/Orange/Rust|color116 → Solid|
|Primitive/Color/Orange/Umber|color068 → Solid（派生）|
|Primitive/Color/Orange/Chestnut|color082 → Solid（派生）|
|Primitive/Color/Red/Blush|color101 → Solid|
|Primitive/Color/Red/Peach|color014 → Solid（派生）|
|Primitive/Color/Red/Dusty|color031 → Solid（派生）|
|Primitive/Color/Red/Coral|color017 → L2（派生）、source4 → Solid|
|Primitive/Color/Red/Rose|color052 → Solid（派生）|
|Primitive/Color/Red/Pink|color055 → L2（派生）、source13 → Solid|
|Primitive/Color/Red/Brick|color034 → L2（派生）、source9 → Solid|
|Primitive/Color/Red/Carmine|color098 → Solid|
|Primitive/Color/Red/Crimson|color086 → L2（派生）、source19 → Solid|
|Primitive/Color/Red/Ruby|color072 → L2（派生）、source16 → Solid|
|Primitive/Color/Red/Wine|color069 → Solid（派生）|
|Primitive/Color/Red/Berry|color083 → Solid（派生）|
|Primitive/Color/Purple/Lilac|source21 → Solid|
|Primitive/Color/Purple/Violet|source20 → Solid|
|Primitive/Color/Purple/Iris|color113 → Solid|
|Primitive/Color/Purple/Grape|color115 → Solid|
|Primitive/Color/Purple/Plum|source22 → Solid|

</details>

### 不透明度の人間判断｜6件を適用

当初の比較専用の複製で次を同時に試した。前2件は参照を既存強度へ寄せ、後4件は派生式のRGBを保ったまま混合結果の不透明度だけを100%にし、L5からSolidへ参照を移して再生成。表の数値は単色面への合成計算（RGB整数丸め）であり、キャプチャの画素実測ではない。

|旧ID・具体名|適用した変更|背景に重ねたRGB（前 → 後）|比較する表示|
|---|---|---|---|
|color102 Cyan/Bright|14 → 12% L3|18,47,65 → 16,43,61|Defaultのカード境界|
|source28 Cyan/Vivid|30 → 28% L4|0,66,92 → 0,62,87|Holographicのスクロールつまみ|
|color011 Cyan/Sky|99.16 → 100%|115,219,253 → 115,220,255|強調・主操作|
|color012 Green/Mint|99.16 → 100%|146,244,205 → 147,246,206|成功・追加|
|color013 Yellow/Honey|99.40 → 100%|250,207,123 → 251,208,124|警告・変更|
|color014 Red/Peach|99.34 → 100%|249,139,148 → 251,140,149|異常・削除|

- 背景はつまみのみ #000816、他は #091422。前2件は細い境界・つまみが薄くなる。後4件も混合先へ波及する。同じ値を参照する役割は個別に変更できるように維持した。
- 当初の6件比較版では、解決値が変わるのはDefaultの19用途（focus、good、warn、bad、primary、chrome-good、chrome-warn、ahead、card-line、danger-hover、bulk-hover、action-hover、marked-hover、patch-add、patch-remove、mark-good、mark-bad、mark-warn、card-active-line）とHolographicのthumb。他4テーマは差なし。抽出301件では282一致・19差（chrome-good／chrome-warnはDefaultの抽出外、mark-warnは変更・競合の2件）。
- 再現は同じ倍率、同じデータでColorのSemantic側のカード見本、状態見本、共通枠、ソース管理の作業ツリー多件を比較。カードは見本でありボード画面全体の検証ではない。画像と比較用ビルドは一時資料。

**第1段階**：Mint・Honey・Peachと追加指定のCyan/Skyのみ、派生式に `opaque` を指定。混合後の不透明度だけを1にし、RGBと混合元への追従を維持。旧146件との比較で4件はRGB完全一致・不透明度だけ変更、他142件はRGBA一致。解決後は上記Defaultのうちcard-lineを除く18用途だけ変更。他5テーマは不変。抽出301件は一致284・意図した差17（上記の抽出範囲と重複に起因）・欠落0。共通枠・状態・作業ツリーは4件のみを適用した版で再比較。

旧Viewer契約試験は原本との完全一致を期待してDefaultで停止した。主操作の背景とMの文字色のみ、旧版は選定時のCSS、新版は混合比と不透明化の指定から独立に期待値を求める。新しい基本色は小数成分を保つためCSSにも color(srgb …) で出力。原本のブラウザ計算（8ビットの不透明度を経由）と定義値の計算には丸め差もあり、主操作の赤成分は旧0.452631、新0.452814。Mは不透明化した色を再混合するため最終不透明度は1ではない。比較する他の値と残る5テーマは完全一致を維持する。

### 確認範囲

**第2段階（今回の最終反映）**：第1段階（照合値先頭 76b43444ade3）との差は、Default のカード通常枠（`card-line`）と Holographic の通常つまみ（`thumb`）のみ。内部境界（`line`）・操作枠（`edge`）などとの役割統合はしていない。選定原本との差は上記6件比較版と同じ抽出282一致・19意図差・欠落0。Edgeの基本色一覧で142件・仮表示0件・透明1件、意味別のカード見本で12%、ソース管理の作業ツリー多件で28%を確認。D案のボードカードは別の操作枠を使用。共通設計18件・画面側4件、型検査と生成物11件の再生成一致（合算SHA-256先頭 f503b02d72bc）を確認。

第1段階までの記録：

- Design_System と Definitions で型検査・試験・再ビルド。基本色の階層、参照欠落・循環、同一名のRGBと強度順、値変更の伝播を確認。両Generatedの11ファイル再生成一致（合算SHA-256先頭 a88ac10c7e7f）。共通設計17件・画面側4件成功。正式規則・本体へ適用しない。
- 初回の独立レビュー・文書監査・不足影響監査で、基本色を既定にしたことによる旧リンクと閲覧位置のずれを検出。用途別の入口は #semantic を指定し、タブ選択とURLを同期。Edgeの統合・単独の双方で意味別表示を439px下へ移動し、別ページからブラウザで戻った時・再読込時ともに同じタブの439px、基本色への切替、役割別リンクからの到達を確認。再監査でテーマ見出しの位置混入を検出。タブ付きページの通常見出しの位置保存を除外し、両入口で基本色271px → 意味別 → #sky → 別ページ → 基本色271pxを確認。
- オフラインの統合入口と単独表示で、基本色144件・透明を含む12区分、開閉、完全名・HEX検索、派生元・用途・テーマ、Esc復帰を確認。コピーは代替の書込先と拒否時の手動選択で確認。実クリップボードの書換えは未確認。
- Edgeで1366×900と幅390、Chromeで200%（有効幅683）。基本色にはモード選択なし。狭幅は表内で閲覧しページ幅を超えない。6テーマは作業ツリー多件1280×800で確認。実機・全画面の画素一致・読み上げ・候補の最終採否は対象外。

<a id="extraction"></a>

## 選定版からの再抽出｜ds.4・画面第4版の是正候補

[外観と役割](../../../../04_UI/Design_System/Products/Workbench/Tokens/semantic.html) → [共通枠](../../../../04_UI/02_Visual_Design.html#Application) → [差分の組立](../../../../04_UI/02_Visual_Design.html#SCR-000021)。[前回の範囲表](#reproduction)と同じ選定原本。選定は試行Dのみ。定義承認・全画面移植・正式規則の変更は行わない。

### 値から画面まで

基準 cc117ab05 の D/index.html、buttons.html と参照資産（spacing.css を含む）を維持。作業中の比較元は先行変更込みの 1,219 ファイル（04_UI と本資料群、依存パッケージを除外、照合値先頭 4d51ad9f1723）。人の変更合意、選定版の実表示、抽出表、既存の共通設計の順で判断した。提供資料の宣言3,551件・関数355件は索引。未使用の規則・別案・継承前の値を表示実績に含めない。

|観点|照合と処置|
|---|---|
|選定版からの301件|テーマ別に独立した期待値と交換用JSONの成分を比較（RGBは255倍、透明度は0〜1、各差0.00001未満）。是正前は一致236・値差2・未対応63。是正後は49×5＋56＝301一致。変更・競合は意味を記号で区別し同じ強調色を共有。**画面の合格率ではない**。|
|値差2件|Default の上部を側面 #080F1E から #091422 に分離。つまみのホバーは本文系の色から強調境界 rgba(70,210,255,.36) への参照に戻した。実画面の多件一覧でつまみ中央を採色し、通常 RGB(20,54,73) → ホバー(30,88,113)。半透明の指定値と背景合成後を区別。|
|未対応63件|カード5役割・警告面・進捗の下地と先行・強調面と境界の10×6、Deep Lagoon の構文3。用途別に割当。警告面 #FFF4DC。選択・ホバーと構文は色見本で比較。旧 work.css の角装飾は通常の二列内カードに限定された指定で、現在のボード全体には移さない。文書・ボードの組立は未確認。|
|逆方向264件|移行元44×6。上の対応以外は帯の通常文字・実行・注意・操作枠（5テーマ分）、情報の区別 rename、通常記号 mark-ink、未使用 mark-focus（各6）。前四者は対象切替・実行表示、rename は source20 と強調文字の60:40で改名用ではない。mark-ink は S 等の通常記号。利用先のない mark-focus を廃止。ライト3件のつまみは補足56:前面44だけに統一。テーマ内の同名重複3→0。|
|固定色・派生|旧130件は固定102・生成28。既存参照を保ち固定16を追加。同じ白や半透明色でも変更元と意味を確認し、値だけで参照を統合しない。色名案・透明度の命名は未承認。改名記号は暗色 #D9AFFF／明色 #653897 と強調文字の74:26。追加・削除の面と実際の差分行の背景を分離。|

### 既存部品30件・方式8件の適用先

[構成キーからの判断](../../../../04_UI/Definitions/UI-000021/ui_definition.md)と[利用側](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)を分ける。以下は技術名による照合。登録済みIDは維持。列挙した適用候補を画面の直接利用に加算しない。

|試行の例|照合した部品と方式|適用条件・限界|
|---|---|---|
|上部の対象と機能移動|ContextPicker・Popover・Avatar・Icon・IconButton・Tooltip、AppShell|対象切替と一時表示、本人、移動、遅延補足。上部は対象選択、側面はアイコンと狭幅選択に限定して案内。表示例は本人管理や実行集計全体を含まない|
|作業ツリーと一覧|Panel・Button・SplitToggleButton・ListRow・Count・Status、MultiSelection|一外枠、上下別の選択、非表示分を除く一括操作。主操作と破棄、選択とホバーを分離。一括切替の内部で行・件数を直接描画するとは限らない|
|検索と切替|TextField・Select・Tabs・Notice、Filtering|検索・条件・表示切替・空／失敗。共通条件と列ごとの条件を区別。全業務フィルターは未組立|
|変更と証拠|Disclosure・ToggleButton・Identifier、DiffViewing|ファイル開閉、区間、折返しと比較、完全な識別子。業務番号の検索・コピーは画面責務。長文の全条件は未確認|
|状況・計画・日程|Progress・Distribution・SplitPane・TimelineBar・SegmentedControl、MasterDetail・ScheduleView|件数と進捗、期間と単位。独立した状況と計画は分割だけ。階層・依存・列別位置は共通化保留|
|会議・判断・各種管理|TextArea・Checkbox・RadioGroup・DateField・SectionNav・Dialog、UnsavedChanges・DestructiveAction|複数行、独立選択、保存する一択、期日、節移動と焦点、取消。入力消失と既存データ消失を区別。業務別の権限変化と実機復帰は未確認|

### 実表示と再現条件

- オフラインの Edge 159。共通枠は選定版の計画と作業、修正前後の AppShell を有効1120×620で照合。標準例だが共通枠は架空の別件名・件数。データ一致の証拠にしない。暗色の通常文字を強調色から本文色へ。Deep Lagoon の上部・側面・接合 #005862、現在地 #003239、ホバー #006571、白文字、実行 #BCFFCB、注意 #FFE1A5。作業面の選択 #D4EFEC とは別。Cosmos の星・ぼかし、Holographic の格子・光彩・角丸なしを保持。合成の全画素一致は未確認。
- 重点72件は余白・寸法・文字・焦点28、テーマの効果等44。差分は標準の src/diff/render.ts、試行1440×900／画面見本1384×900（側面なし）、差分本文幅660。選定版→修正前→後の左右余白14→8→14、区間見出し高31→29→31、13px・行高21.45px。本文行高倍率を1.65へ。行の追加余白と焦点枠は別の2px。881pxで左右、880・720・390pxで一列。狭幅の主ペイン間は20→12→20だが一列では見える差なし。履歴の内部列は独立の配置。タッチ模擬で共通操作34→44px。重点値をすべて実機測定した訳ではない。
- Edge で6テーマの同幅差分、1200px、一覧復帰、範囲選択と空・処理中・失敗・権限不足・多件、通常と選択のホバー（Default／Deep Lagoon の行記号・名称の前景不変）。Chrome で左右比較×折返し4通りの選択2件保持、ステージ変更後の確認中止・下書き保持、編集取消の焦点復帰、補足のEsc終了。38項目の6テーマ表示、200%の主要入口、Edge 390／1200pxの58項目に外側横溢れなし。全操作×全条件、実機・読み上げ・400%、実サービスは未確認。[画面別の母数](#reproduction)を拡大しない。

### 再生成・回帰

- 共通設計と定義の両ルートで npm run typecheck、npm run build、npm test（14／4成功）。Viewer契約試験成功。共通設計だけを移し npm ci --offline --ignore-scripts 後に同じ検査を再実行。欠落・不正な重み2000・重複・循環を拒否。狭幅の行余白から操作寸法を参照させた試験では粗い入力との同時指定で交換値・表示とも44px。
- 一時コピーの Snow White で補足色を本文色に置換し再生成。つまみの混色が配布CSS、交換値、Viewer、ソース管理の多件一覧へ伝播。通常 RGB(155,166,177) → (122,130,141)、ホバー(83,100,119)は不変。仮の提供元や試験値を製品に登録しない。
- 初回の独立レビューと文書・不足影響監査（c4e56c5bc203）で、余白説明、進捗の背景二重描画、[移植範囲](workbench-gap.md)の役割定義欠落を検出。881／880pxで説明と20px維持を照合。Edgeの白地下で未達部を採色し、Cosmos は RGB(63,72,94) → (122,128,143)、Holographic は (14,29,50) → (61,73,90) と単層見本に一致。移植対象に Themes/roles.ts を追加し、共通入口と記載の依存、型検査設定・固定依存と共通入口用のビルド処理だけを一時移送。閲覧用HTML・試行・画面を含めず型検査と64モジュールの生成に成功。
- 再生成した11ファイルの連結照合値は是正後の再ビルド前後とも 8d04871881f7。全体Checkerは既存エラー1,363・警告2。記録編集中に増えたアンカー1件は記録追記で解消。UI／仕様対応の既存指摘に含む定義集合の実値だけが 008a40c23a87 → dc5b2ddf6190 に変化。その実値を着手時に揃えた全診断の照合値は前後とも 2929d7de832f。既存の分析契約、対応表、下流不足等は未解消。承認・対応表の固定値は変更しない。

<a id="reproduction"></a>

## 選定版と再構成の照合｜ds.4 継続候補・未承認

[外観の比較](../../../../04_UI/02_Visual_Design.html#combinations) → [共通枠](../../../../04_UI/02_Visual_Design.html#Application) → [選定した試行](../../../../04_UI/02_Visual_Design.html#trials)の組立比較 → [ソース管理](../../../../04_UI/02_Visual_Design.html#SCR-000021)。旧記録は下に当時の観測として残す。後続の値・適用範囲の変更は[再抽出](#extraction)を優先する。

- 選定済みなのはD案 trial.27。基準は cc117ab05fb82c3be1564efd0b94bbe69e4ab765 の Trials（木 7c9ea2a0f06de2601a7260b13b7414737a1c2246）、04_UI/Assets（404932caac27ed648c2a7ac7da15e991f9e48dfc）と spacing.css（542c8458）。共有スクリプト、検証データ、書体、アイコンを含め Git から別展開してD/index.htmlを開いた。Dの別入口・部品一覧を含む試行は変更せず、基準後の入口と外部依存の変更を区別。
- 是正前は同HEADの作業中の ds.4・画面第4版。着手前のステージ済み追加202・変更26・移動2、04_UIと本資料群の1190ファイルの照合値先頭 18e1d4393736。是正前のビルド済み実物は一時保全し、履歴用の試行複製は追加しない。比較に使う候補は未承認の同版内で生成物指紋により区別する。後の改版時は個別定義・利用箇所を再照合する。
- 正式登録は原本 identity.js の **CRDD Workbench** のみ。ロゴ原本と単独配布用写しを照合。提供元は識別線・図柄・書体、テーマは面・役割・角丸、環境は幅と入力方法。[値の構造と対応範囲](../../../../04_UI/Design_System/Products/Workbench/Tokens/index.html)を参照。基本色101の既存名（固定73、計算28）と混色の入力、操作帯・スクロールの入力を分離。23色×6・15派生×6・半径2種×6は移行元の母数。操作帯の正常／注意／枠、スクロール、浮いた面を追加し、旧TSは互換参照へ。試行専用の密度表は選定時の比較用。表示用CSSと交換値を同じ解決から出す。条件の組合せは resolver.json、具体的な混色・複合描画は derived.ts・effects.css の独自処理。画像や専用書体の検証例は正式一覧に含めない。

### 画面別の比較範囲

Edge 159、オフライン、標準・1440×900・100%、書体読込後。Dの通常表示20経路×6で起動と横溢れを確認。プロフィールはサマリーから、ソース管理は各タブを順に選ぶ。共通枠はログインを除く各機能の横断要素。Dの各入口や試行専用設定は独立した製品画面に数えない。

- **部分**＝個別見本で再構成した領域のみ。**部品**＝対応する部品・方式の表示まで。どちらも画面全体は未確認。内訳は全体0、部分12、部品のみ108。画面固有の全状態が再現されたことを意味しない。案別の未所属・初期表示・制限・認可・更新失敗等の条件は[試行の記録と適用先](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~inventory)で別に確認。
- 逆引きは[実利用と内包](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)を優先。30部品・8方式の全件に6テーマの比較表示あり。直接利用は画面の usage.json にある19件のみ。Icon・ToggleButton・SplitToggleButton・TextField・Disclosure 等は内包から辿る。表は適用候補であり逆引きへの一括登録ではない。標準の入力・開示・進捗・対話の意味とキー操作は該当部品の内部。説明の目盛・構成図の強調は製品部品ではない。

|試行の対象|Default|Cosmos|Holographic|Snow White|Clear Sky|Deep Lagoon|照合した役割／未組立の境界|
|---|---|---|---|---|---|---|---|
|サマリー／概要・AI要約・判断待ちと宿題、独立した計画|部品|部品|部品|部品|部品|部品|AppShell・Panel・Distribution・Progress。個人別集計と欠測理由は画面|
|プロフィール／本人・連携・ログアウト|部品|部品|部品|部品|部品|部品|Avatar・Popover・Dialog。外部認証は未接続|
|計画と作業／階層|部品|部品|部品|部品|部品|部品|Filtering・Disclosure・ListRow・Identifier。未所属と単発の扱いは画面|
|計画と作業／日程|部品|部品|部品|部品|部品|部品|ScheduleView・TimelineBar・SegmentedControl。期間外と未設定を区別。試行の実データ連動なし|
|計画と作業／ボード|部品|部品|部品|部品|部品|部品|Panel・Status・Count。列別の移動・集約は未組立|
|計画と作業／依存関係|部品|部品|部品|部品|部品|部品|Disclosure・Distribution・IconButton。合流やズーム・パンは未組立|
|トピック／一覧・記録|部品|部品|部品|部品|部品|部品|Tabs・TextField・TextArea・UnsavedChanges。記録順と状態は画面|
|トピック／宿題・報告|部品|部品|部品|部品|部品|部品|Filtering・DateField・Status。報告と完了、議題参照は別|
|会議／議題・議事録|部品|部品|部品|部品|部品|部品|SectionNav・Disclosure・UnsavedChanges。履歴と元議題の対応は画面|
|ファイル／ツリー・本文・目次|部品|部品|部品|部品|部品|部品|ListRow・Filtering・SectionNav・ToggleButton。読取専用、長いパスと参照不能は画面|
|リポジトリ管理／登録・解除|部品|部品|部品|部品|部品|部品|ContextPicker・Dialog・DestructiveAction。対象名と削除範囲は画面|
|作業領域管理／追加・変更・削除|部品|部品|部品|部品|部品|部品|ContextPicker・Select・TextField・DestructiveAction。実行と変更の状態は別|
|ユーザー管理／登録・期限・権限|部品|部品|部品|部品|部品|部品|Avatar・Checkbox・RadioGroup・Notice。本人・権限付与は固有判断|
|設定／分類・詳細・下書き|部品|部品|部品|部品|部品|部品|Select・TextArea・UnsavedChanges。継承波及と入力検証は画面|
|ログイン／本人確認・拒否・再試行|部品|部品|部品|部品|部品|部品|Button・Notice・ブランド素材。本人確認の結果は模擬|
|ソース管理／作業ツリー|部分|部分|部分|部分|部分|部分|MultiSelection・DiffViewing・SplitPane・DestructiveAction。対象変更と部分ステージは画面|
|ソース管理／変更レビュー|部品|部品|部品|部品|部品|部品|Filtering・DiffViewing。比較元・未取得は画面|
|ソース管理／履歴|部分|部分|部分|部分|部分|部分|MasterDetail・MultiSelection・DiffViewing。選択した履歴内で再検索|
|ソース管理／サブモジュール|部品|部品|部品|部品|部品|部品|Select・Button・Notice。取得と切替、親子の整合は画面|
|ソース管理／除外|部品|部品|部品|部品|部品|部品|Disclosure・Filtering・TextField。先勝ち等の規則を共通化せず判定は画面|

### 差の分類と再現

以下は原因単位。画面別の数とは加算しない。同等2、是正6、合意差1、要判断1、未確認1。下地、効果の重ね順と実表示を照合し、輪郭のアンチエイリアス、データ量、見本外の説明欄を画像一致の合否に用いない。

|対象・条件|選定時の期待／是正前|原因・是正後の観測、影響先と限界|
|---|---|---|
|是正① 操作帯／Deep Lagoon|白文字で現在地 #003239、移動先 #006571。前は作業面 #D4EFEC／#EDF8F7 が流用|共通枠のトップとサイドの役割を分離。バー #005862、現在地とホバーを復元。選択中のホバーでも現在地は濃色、焦点は白枠。操作帯の境界・件数用に別参照。作業面は元の淡色|
|是正② 背景と効果|Cosmos は6層→3、Holographic は格子と光5層→格子2。ぼかし脱落|操作帯に20／16px、星と光の6層・格子と光の5層を周期込みで復元。読み物の面の内外の光彩と、作業面での非適用を分離。スクロール幅は標準8・星6・格子4。OSによる上書きは別|
|同等① 通常の面・差分|標準の面 #091422、削除 #262230・追加 #1C333A 相当。移行時の代表67要素×6に意図しない実効値差なし|Dは幅1440、共通枠なしの個別見本は1384でも確認し、片幅662・本文660で照合。6テーマとも差分面色・角半径8/8/0/4/4/4・削除色・影なし・ぼかしなしが一致。白系の操作帯と選択は別々の値を保持|
|是正③ 差分の密度|未ステージ src/diff/render.ts。Dは13px × 1.65、前は14px・行高21.7＋上下各4で約30px|共通差分で専用書体と行高を指定。実フォント Consolas、行高21.45px、要素高21px、上下0を6テーマで確認。行番号と変更記号、変更ブロック、折返しと左右の独立を維持|
|是正④ 情報と集計|Dの開閉・名称・パス・増減が単一文字列、下部が一色の浮いた面に縮退|開示の要約を構造化し名称・パス・増減を分離。下部は作業面、緑と赤、コミット開閉の向きを表示。各ファイルから同名別パスを識別して一覧へ移動。対象は実ファイルでなく模擬行|
|是正⑤ 幅・文字・構成|狭幅の外周12に対し固定10。大見出し30の欠落、強調600と見出し700の混同。先頭2部品等の抜粋|構成例360で外側1440／360のどちらも左右と下12、内容幅360。文字見本に表示用と強調を分離。構成図は定義の直接利用全件に接続。包含と適用候補は別|
|是正⑥ 操作|日程が進捗値、変更一覧が1面、上下境界と修飾キーなし|日程は日付軸と実期間の6例、上下2一覧の選択を分離。画面例で上下の調整、Ctrlで2件、Shiftで同一一覧の3件。部分ステージ3件は対象を示して中断、通常の新規ファイルは即時。下書き後の対象変更は再確認|
|同等② 入力と復帰|枠はラベル込みで1本、選択と焦点、トグルと行を区別|元の外枠の焦点を維持。検索と入力ヒントの重複を抑制。Chrome で説明表示の切替・Esc、保護取消時の入力、差分2件×左右・折返し4通り、前後移動を確認。選択行は背景と左線、意味色は画面の区分に残す|
|合意差｜設計者向け見本|Dの案件情報と機能をそのまま共通化しない|選定後の責務分離に従い、共通枠は架空データ。実SCRの挿入や試行の実行時参照はなし。実認可・実サービスなし|
|要判断｜参照先|Dの「ファイル ↗」にはファイル画面が必要|個別見本は「一覧で表示」で同じパスへ戻す。本文と全体の別タブ遷移は未組立。ファイルの個別設計時に読み取り専用で同一版を接続することを推奨。差分断片を全文とみなさない|
|未確認｜網羅|試行の全状態と全環境|大量行・非表示選択・0件・未取得・取得失敗・権限不足は模擬。複数変更ブロック、全画面の業務操作、全状態×全幅、他環境の代替等幅書体、実機・読み上げ・人間の初見評価は未確認。未組立の全体承認は留保|

### 検証手順と限界

1. Design_System と Definitions でそれぞれ npm run typecheck、npm run build、npm test。型検査・11件／4件成功。両 Generated 11ファイルのファイル名順連結 SHA-256 は 2b6857ff32d8b68d2e801d52a15c1e1e2346d7d7f15aad7e4b14b91f459a9a2b。Design_System は依存・出力を除いて移送し npm ci --offline 後にもビルド・型・単体を確認。固定色・混色入力、固有色、書体、セル縦横、角、狭幅を一つずつ変える試験。実物の初期値は変更しない。
2. オフラインの Edge／Chrome 159 でファイルから起動。統合58ページを320／1200で巡回。Chrome 200%は実効720、構成・代表部品・試行・個別設計を抽出。880前後は幅条件、粗いポインターは別にエミュレート（操作34→44、行下限32→44）。1200で分割・全幅・開閉、390で一覧復帰を6テーマ。比較は広幅で配色・作用範囲を優先し、狭幅は折返しと復帰を確認した。全条件の直積や400%は今回未実施。
3. ひな型を別展開。1案・1ブランド・1テーマは実名固定で単体1枠、ブランド空は理由表示で0枠、軸なしは項目を隠し1枠。通常は1ブランド×6、別環境のみ検証用ロゴ・更新図柄・識別色・書体を追加して2×6。ブラウザの描画フォントは同梱 Noto Sans JP と環境の游明朝を識別。別テーマ・別部品へ移動しても選択を保持。全字形と代替環境の完全性は未保証。
4. [選定後の工程](25_UI.md#element-analysis)と[適用ひな型](template/04_UI/02_Visual_Design.html)に再組立と比較の条件を追加。画面から利用を逆引きし、条件→適用箇所→状態を照合。viewer-contract.test.cjs 成功。全体Checkerは前後ともエラー1363・警告2。05_SPEC/06_UI_SPEC_Correspondence.md の既存の版不一致の実測値だけ fdeaaeebcb6a → 008a40c23a87。そこだけ旧値に正規化した全指摘の SHA-256 は変更前と一致（2ec9a2893f96）。既存指摘の是認・上流更新は行わない。

### 独立レビュー・文書監査・不足影響監査への対応

初回固定候補 1905fa333a16 の指摘を統合し、現行の記録への導線、ブランドの適用範囲・引継ぎ、差分見本の条件付き操作を規則案・ひな型・説明と揃えた。初見の設計者向けの確認経路は画面構成 → 一覧と詳細 → ペイン分割 → 余白・寸法。初見評価は独立した読取確認であり、利用者テストではない。

- Edge：旧 #brand-proof から組み合わせ比較へ転送。部品一覧840px → テーマ比較 → Button → 戻る → 単体で840px。画面見本の比較では他軸を維持、固定1件は比較不可。作業ツリーの上下を順次収納・再展開し、上下の高さは48/685 → 48/48 → 685/48 → 362/362px。差分で「一覧で表示」をEnter実行し本文を開いたまま行に復帰。履歴と作業ツリーの別タブ起動は開く要求のURLで現在の表示・ブランド・テーマ・データを確認（実タブでの再操作はこの試験の対象外）。
- 単独移送先のみテーマをDefaultの1件にし、一覧・値・形状・比較を確認。ブランド識別色を基本色への参照に差し替え、解決済み交換値と表示用 #050914 が一致。Chromeでは検証書体を補足表示にも適用し、焦点・ホバー・Escを確認。再ビルド前後の生成物11点は上記指紋で一致。
- 再確認 a0595a13a61f 後、試行全体の非適用と案単位の省略を区別し、比較中の左右の条件と単体の条件を分離。Edgeで単体 Clear Sky・多件 → データ比較 0件／権限不足 → Deep Lagoon（左右を維持）→ 単体（Clear Sky・多件に復帰）。部品見本の単体で日程 → テーマ比較 → 単体で日程6件を維持。単独の条件定義を Clear Sky だけにして再ビルドし、Chromeで色・形状・構造・一覧・組み合わせの適用先がすべて sky であることを確認。
- Chromeで比較中の削除行から一時的に Consolas を外し、D・画面見本とも実効660px、BIZ UDGothic、行高21.45px、要素高21pxを確認。OS・書体を変えた全文の改行位置までは未確認。

<a id="whole"></a>
## 完成画面からの設計（ds.4 ／ ソース管理第4版・個別設計は未承認）

[初回の完成例](../../../../04_UI/02_Visual_Design.html#concept) → 画面構成 → 主領域の構成図 → 一覧と詳細 → ペイン分割 → 余白、の順で対象と責務を確認する。共通枠は単なる容器ではなくリポジトリと作業先に対する判断の起点。共通設計だけで架空の仕事を構成し、業務の取得・認可・回答確定は実装しない。旧「適用範囲と検証」の対象・環境は指針、操作制約は各定義、工程の手順は[改定案](25_UI.md)、実測と移植は本節と[契約差](workbench-gap.md)へ分けた。以前の設計原則・文字・余白・一覧へのリンクを維持する。

- 30部品・8方式を再照合。構造の強調や寸法線は説明用、図柄は素材、変更区分とコミット対象は画面固有。既存方式の拡張（共通枠は第3版、差分は第4版）で対応。追加採番なし。構成図の適用候補と組立実績を分け、画面の共通枠は未組立。画面は直接13部品・6方式を利用。D案 trial.27 の選定と個別契約の判定は別。
- 余白は縦横の役割を編集元として従来名を参照に変更。単純行・差分の左右10→8、上下4。ファイル行は左右16を保ち、先頭に記号が付く余白を加算。操作本文の行高1.55、長文例1.65、行名称1.45を区別。角は外周と操作を名指し。混色・透過を単色と区別し、記号の業務上の意味は画面側。旧試行が読む標準密度の値は変更しない。
- 確認中の権限や送信結果は模擬。依存関係・日程の専門操作、残る画面の網羅、複数変更ブロック、実機タッチ・読み上げと初見の第三者による理解は未評価。色が一致しても全画面の一致とは判定しない。

| 条件・確認方法 | 観測 |
|---|---|
| オフラインのEdge・Chrome 159。単独55ページ（320／390／1200／1440）、統合の親項目を除く同じ55経路（320／1200）。200%はEdge、400%はChromeで完成例・構造・構成図・配色・テーマ・余白・操作・一覧詳細・試行・画面の11経路 | 巡回時に文書全体の横超過なし。狭幅で図の縦配置と補助メニュー、構造番号を確認。構造から余白まで進み履歴で主領域の選択を復元。目標を選んで表示変更・全幅・分割。狭幅の「一覧へ」で元の行に復帰。議事録の入力後に終了→Escで値と焦点を保持。補足は起点変更・Esc、分割ボタンは矢印への復帰を確認 |
| 一時コピーで基本色・本文行高・セル横・縦・外周角丸を1つずつ変更し、再生成。基礎見本と完成例・パネル・一覧詳細・画面の適用後を照合 | 5条件で対象の測定値だけが追従。通常行の横8に対して画面のファイル行は横16、双方が同量変化。縦は4、本文は21.7。外周と詳細の角だけが追従し、内側の上下接合は0を維持。検証値は配布しない |
| 1440×900、標準、作業ツリー。選定案と組立先の src/diff/render.ts を比較 | ステージ済み0/9・未ステージ1/10、変更120→80、確定対象9ファイル＋9 −9。6テーマで選択行・パス・M・主操作・トグルの代表色とホバーを照合。上下開閉と下書き収納を復元。ヘッダーの数字は選択、フッターは全ステージ。同じパスの開閉を区分別に分離。試行の変更開始表示に対し組立側は行ごとの前後番号を表示（差の採否は保留）。ファイル／変更へ移動、2件の差分4表示、絞り込み、メニュー、履歴往復、入力後の対象再確認と取消を操作。1200幅で対象外件数だけを操作の下へ移し主操作を同段に維持 |
| 各ルートで npm run typecheck、npm run build、npm test。共通側のみ別配置で依存をオフライン復元して再実行 | 共通7件・定義4件、生成9点の再生成一致。既存Viewer契約試験成功。全体Checkerは前後とも既存エラー1,363・警告2。UI／SPEC対応の現行指紋のみ bf3d1b96… → fdeaaeeb…（この値だけ置換した全指摘の照合値 5af074d2… 一致）。対応表の承認版を更新していない |

独立レビュー・文書監査・不足影響監査（初回 1110d7f6ef72）の是正：対象外の目標は選択のみ保持し、詳細と回答を抑止。狭幅でサマリーの2件目から条件解除を明示して根拠に進み、一覧で同じ目標に復帰。構成図で主領域から編集の保護へ選び直し、未保存入力を経て戻っても編集の保護を維持（Edge）。差分移動の文字ボタンに限る例外を明記し、4操作をEnterで実行。ファイルは見出し、変更は本文へ焦点移動、該当なしではすべて無効（Chrome）。初回表示の案内、現行の検証先、方式の変更履歴も修正した。

再確認（3de5c7d45fd9）で見つかった完成例の別タブへの引き渡しを修正。サマリーの判断待ちと作業一覧の選択を分け、Edgeでそれぞれ別タブを開き、元の選択（OBJ-000024、OBJ-000023）と名称・状態の一致を確認した。

<a id="parity"></a>
## 選定版との組立比較（ds.3、判定前）

[選定版](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~assembly)と[組立先](../../../../04_UI/Definitions/SCR-000021/screen_definition.md)を照合。共通資産 ds.3 は30部品・8パターン。個別定義の承認とは分ける。以下の過去の検証件数は当時の版のままとする。

|条件・再現操作|観測と是正|
|---|---|
|作業ツリー・標準・1440×900、ローカルEdge。D案 trial.27 と SCR-000021 第3版で同じファイルの変更記号、ファイル名、パス、ステージ操作、選択行と他行にポインターを重ねる|Deep Lagoon の M は #935000 → #6D480F、パスは #465E62 → #39565B、通常行のホバー #EDF8F7 → #DEEBED、選択行のホバー #BFE1E0 → #B4DADA。テーマの基本値ではなく適用時の混色・継承に差があった。6テーマで上記の色、主操作・無効・切替・補助矢印の代表状態、差分の追加・削除行の文字色と背景を照合。見出しの背景、選択線の描画方法と行内の要素構造は分けて確認。全要素の画像一致ではない|
|[補足表示](../../../../04_UI/Design_System/Products/Workbench/Components/Tooltip/tooltip.html)、更新、複数選択の矢印、変更記号|ブラウザ標準または表示なしから共通表示へ。Deep Lagoonで更新・矢印のマウスとキー移動、メニューをEscで閉じた焦点を確認。6テーマでMの説明「変更」とスクロール通知による消失を確認。Chromeの単独移送先で390px右下へ起点を寄せ、即時は非表示、400ms後は上側・幅内、Esc後と模擬タッチでは非表示。変更記号は行の一部で新たなタブ停止点にしない|
|入力・絞り込み、日付、複数行、独立選択・単一選択、メニュー付きトグル|入力・選択欄の内外に重なる枠を外周に集め、通常入力でラベルを繰り返さない。検索はヒントを保持。日付と複数行は入力自身、選択項目はラベル外周、分割操作は各起点に焦点を表示。組み合わせの例は未保存入力の取消、複数選択、絞り込み、差分切替を操作|
|閲覧・再生成|ツリーは一覧と同じ分類を使用。実寸の状態表は狭幅で縦配置。試行は操作の直後に実物、検証資料は下。Edge統合目次50項目（320・1200）、Chrome個別49ページ（320・390・1200・1440）、Chrome 200%代表9経路でページ幅超過なし。両ルートで型検査・生成・試験6＋4件、共通設計だけの別配置でもオフライン復元と生成・試験。既存の[閲覧契約試験](../../../../40_Develop/design-system-builder/tests/system/official/viewing.system.test.ts)に選定版・組立先・単独見本の6テーマ実表示比較を追加して成功。Chromeで一覧30件・6テーマ180枠、パターン8件、全幅復帰後のメモ保持を確認|
|未確認・対象外|画面組立は作業ツリー・履歴の範囲。共通枠とGit操作群、変更レビュー・サブモジュール・除外パターンは選定版で照合し、各画面の具体化時に再比較。全入力の全異常条件、実機タッチ、読み上げ、400%の再試験、本体接続は未確認。ツールチップに必須情報を限定しない|

全体検査は前後ともエラー1,363件、警告2件で不合格。指摘配列の照合値は fba6ac03654b → 5af074d22128。既存のUI／仕様対応表の再照合指摘で定義集合の実測値が b75d7d6b3b07 → bf3d1b969dd7 に変化。この実測値だけを変更前の値へ戻すと全指摘の再直列化結果の照合値が変更前と一致。仕様側の承認は更新しない。

独立レビュー・文書監査・不足影響監査（13077939d50b）で、入力方法が変わると補足が重なる点、画面の版属性と移植対象一覧の更新漏れを検出。文書ごとに補足を待機中から排他とし、画面第3版と[移植対象](workbench-gap.md)を同期。Edge・Chromeで「再集計」にキーで焦点を置き、50ms後または430ms後に「更新」をホバー。420ms後に「更新」だけが表示され、Escで0件、焦点は「再集計」に残る。生成物9点は再生成前後で一致（照合値先頭 91b856a220c2）。監査結果と内容の承認は区別する。

## 統合閲覧の確認（2026-12-23・D案 trial.27 選定後）

[統合入口](../../../../04_UI/02_Visual_Design.html)をローカルで開く。旧「使い方」は共通原則と各実物直下、旧「部品と状態」は部品一覧と個別の状態表、配色は色とテーマ、素材は基礎、組み合わせはパターンへ。試行の比較・単体・選定・履歴と組立比較・利用関係・適用先は試行側。ソース管理は所属UIの画面側。D案原本、個別定義の採否、製品実装は変更しない。

旧基準の継承範囲は読み順・状態の説明・操作支援とブランドの利用条件。書体は先頭2書体の優先順を入れ替え、同梱の Noto Sans JP を優先。文字の7段階と従来の密度値は参照用に保持し、製品の実寸は現行の基礎スタイルと実物で確認する。旧構成・配色の評価結果を引き継がない。比較時は共通設計版、対象版、書体、テーマ、表示条件、データ・権限をそろえる。

| 条件・手順 | 確認した範囲と限界 |
| --- | --- |
| 共通原則、部品一覧、ボタン、一覧＋詳細から先行確認 | 旧資料側の広い要素指定で内側余白が0、320pxでは幅757pxの比較が操作例より前にあった。専用枠に分離し、見本と表に同じ余白を確保。狭幅は表内だけで横移動。1200pxで画面説明が先に出る順序も修正 |
| Edge 159・直接起動 | カタログと目次を照合。共通原則の親子同一リンクを除く48ページを320・390・1200・1440pxで巡回。文書幅、主要な操作・見本のあふれ、空の実物を検査し該当なし。部品29件を1／1／2／3列、同一部品ごとに6テーマで174枠。組合せ8件。内部スクロールは対象別。全表示の目視合格を意味しない |
| 02の原則、部品一覧、ボタン、矢印付きトグル、色、テーマ、一覧＋詳細、試行、画面 | Chrome 159で200%、Edge 159で400%（1440px基準、実効720／360px、外枠の横超過なし）。Fitとは別。代表画像は一時領域のみ。統合内は部品一覧を840px下へ移動、Deep Lagoonを選択、Buttonから履歴で戻って840px。素材原本は統合時だけ供給する。未登録ブランドの切替は追加しない |
| 操作 | 絞り込み0件と独立一覧4件、表示4件の一括選択、分割復帰時のメモ、狭幅の一覧へ、日・週と期間移動後の選択B・基準日4/15、左右・折り返し・全開閉、収納した下書き、破棄中止後の入力・焦点の復帰、登録解除中止、機能変更を架空データで確認。選択メニューはEscで起点へ。見本での入力復帰は画面や本体の保証に拡張しない |
| 生成と試験 | 共通設計・個別定義でそれぞれ型検査、ビルド、試験（6／4件）。共通設計だけを別の一時領域でオフライン復元してビルド、Chromeで一覧29件。登録版の照合、改名、重複・循環・親なし・欠損の負例を含む。既存Viewer契約試験は試行の直リンクと新規読込を区別して成功。全体Checkerは前後ともエラー1,363・警告2、指摘全体の照合値先頭 fba6ac03654b（既存の工程間網羅差等は未解決） |

独立レビュー・文書監査・不足影響監査の初回指摘に対し、旧Boardの登録説明・旧値を通常の閲覧手順から分離。試行登録の逆照合、案の重複と相対参照の負例を追加した。EdgeでButtonの6テーマ比較から詳細へ進み、履歴復帰で対象と6枠を維持、単一に戻して840pxを復元。390pxの一覧＋詳細は4行目から「一覧へ」に焦点が移り、復帰で同じ行に戻る。320pxで試行面の最小高と縦横比から生じた横超過を解消（表示幅305px、文書幅331→305px）。利用関係の直リンクは初回でも展開し、固定帯の下に表示。別UIと未保存状態を一時的に模擬し、目次で切替を中止するとURL・履歴長・選択・見出し・表示枠が不変であることを確認。入力内容は比較条件に保存しない。

再監査ではひな型の旧入口の注記・リンク名と、履歴移動を取り消すと移動先が上書きされる点を是正。Edgeで別UIを模擬し、A→B→未保存のまま戻る→取消でBの同じ枠・履歴位置1を維持（確認1回）。再度戻る→承諾でAの位置0、進む→承諾でBの位置1を確認。共通設計は単独再生成した6ファイルすべてが配布内容と一致。

実機・支援技術、全テーマと全状態の直積、全メニューでのキーボード経路は未評価。単体の試行版は現に登録された現行版一つを表示し、過去版の実物や切替を捏造しない。比較履歴は02で保持。正式承認・工程判定は別。

<a id="d27-elements"></a>
## D案 trial.27 の再分析とUI定義への反映（2026-12-23）

対象は cc117ab05 上の作業版（共通設計 ds.2、画面第2版）。[選定した操作環境](../../../../04_UI/Definitions/UI-000021/ui_definition.md#elements)と[適用候補](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~inventory)を起点にする。採用したのはD案の方向。以下は設計候補の確認で、承認やG5の通過ではない。以降の旧版の件数・観測は当時のもの。

|論点・処置|規則案／ひな型と確認先|
|---|---|
|矛盾是正：分析は必須、分析専用の提出物は不要|[選定後の分析](25_UI.md#element-analysis)に分解、横断比較、判定、記入例と完了条件を集約。旧CSVひな型を廃止。[UI定義第7・8・10章とチェック](template/04_UI/Definitions/UI-XXXXXX/ui_definition.md#element-analysis)に判断を残す。上流7種のUI分析とは別。03の既存の一時領域・所管を踏襲。|
|追記：実装から独立した意味・制約|[論理仕様](25_UI.md#logical-contract) → [独立選択](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md) → [複数選択](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md) → [画面の適用と移植](template/04_UI/Definitions/SCR-XXXXXX/screen_definition.md#references)。補足を含める値と集計の取消を模擬し、出力の実行は含めない。|
|反映済み：責務と移送|25の独立定義・正本・引渡し、各定義の依存と適用条件。本文と操作見本を同居。色の用途、状態と設計差、素材とテーマ、直接と内包、2ビルド・再生成を維持。外部編集は提案。|
|保留：技術・業務の確認|UI第10章と[契約差](workbench-gap.md)。端末固有の操作、実認可・保存は未実証。下流差 → 維持・変更・保留の判断案 → 上流照合 → 人の全体方針 → 所管で是正・再検証。全面分析は今回未着手。|

### 判断を変えた箇所と適用限界

人の照合例42行を試行の入口と突合（41行のコード起点＋K017・K018の未具体化1行）。下の範囲はこの照合順。画面数・ID・実装実績ではない。要素単位の処置をまとめ、全行の保存や項目形式は要求しない。

|範囲・構成キー|表示・操作の照合と責務|
|---|---|
|1〜5 共通枠 K010|本人の頭文字はAvatar、選択先と管理を分けるContextPicker、外側操作と焦点復帰はPopover。AppShellは機能・対象・右上操作と狭幅の復帰。表示許可、実行件数と端末別入口は製品。|
|6〜8 現況 K010〜013|要約と根拠は開閉、本人の判断と宿題は別母数。欠測を0とせず進捗と状態分布を分離。左右は同時参照であって一覧詳細ではない。|
|9〜15 作業 K011・K014|階層の所属列とファイルの単列は開閉を共有できるが列間移動と検索範囲が異なる。TreeGrid／TreeViewはキー操作と列省略の同等性を確認後に再判定。日／週・名称幅・ボード対象は独立した即時一択。ScheduleViewが日付と選択を同期。期間の切断・未設定を単独判定できるTimelineBarだけを条件付候補から発行。節目や期限の点は期間にしない。カードは列固有。|
|16〜20 依存と詳細 K013・K014|開閉・分布は既存利用。依存先強調は行選択と異なるが合流・位置復元・向き・倍率と一体で、GraphNode／DependencyViewは作業側に保持。別文脈で接続・強調を単独検証できれば再検討。節内移動はSectionNav、回答と適用は分離。|
|21〜24 トピック・会議 K012|一覧と宿題は表示の切替、記録・履歴は節移動。任意の期限と地域付き開催日時はDateField。前回宿題はCheckbox、持越し条件と保存は会議。報告確認は完了と異なる。|
|25〜26 ファイル K015|単列探索と本文検索の範囲を分ける。折返しは共有。差分の対応行と文書中の空白・コピー範囲は同じ保証がなくCodeBlockを見送り。形式別表示・目次・読込不能からの復帰はファイルに置き、共通の復帰単位が成立するまでDocumentReadingは保留。|
|27〜33 ソース管理 K015|上下別選択と列検索を維持。部分変更の消失・破棄はDestructiveAction、下書きはUnsavedChanges。履歴は読取専用、変更レビューの比較元は現在の共通祖先。タグ選択はRadioGroup、切替処理・子の影響・除外判定は画面側。後三者は試行の適用候補。|
|34〜41 管理・設定・入口 K016|登録解除・削除の名称照合は破壊操作の条件。DirectとIsolation、分類の継承、連携・取消の保護は業務側。不正な編集中の値も保持。本人表示を共用し、権限不足を未登録と区別。|
|42 限定経路 K017・K018|未具体化。本人の選択と移行・廃止は類似画面で代替せず、対象・権限が決まった時点で再分析。|

既存20部品・5パターンにCMP-000024〜032、PAT-000006〜008を追加（初版・内容未承認）。[利用関係](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)は画面から直接12部品・6パターン、内包のみ6部品。複数選択はメニュー付き切替から一時表示を内包。一覧詳細の表示モード、境界の幅、画面の選択・位置保持は別の責務。親の説明・区切りと装飾には採番しない。主操作は設計差、無効は状態。試行専用の条件変更は共通設計に移さない。

### 確認結果（模擬データ、実サービス未接続）

- 両ルートの型検査・ビルド・試験。共通4件、定義2件から3件へ。画面の直接利用と登録を照合し、標準入力の直書きと未登録部品の挿入をそれぞれ検出。識別子を直接使う代表画面の検査であり、任意の別名・動的呼出しまで保証しない。
- 既存Viewer試験は変更前後とも成功。改訂後はひな型の独立選択・無効、複数選択と取消も直接起動。共通設計だけを移送し依存をオフライン復元、型検査・生成・試験。Edge／Chrome 159のヘッドレス・オフラインで37定義＋配色見本を6テーマ表示、書体読込。統合ZIP展開後の02からDと代表画面の並列を確認。
- 新規12定義は1440／1200／390 CSS pxでページの横超過なし。独立選択はラベルと空白キーで各一回通知、無効時不変。一択の再押下、候補消失、日付確定、節移動、外側への焦点移動とEsc、管理入口の値保持、名称照合と取消、狭幅の一覧から詳細、日程の週と行選択を操作。Edgeで試行原本の日程「週・小」とボード「目標」、依存の初期表示、会議登録で宿題2件の一方だけ反転することも確認。
- 代表画面では空・読込・権限不足・失敗、上下の独立、絞り込み・非表示選択、メニュー復帰、差分、下書き保護、解除と確定の模擬。実Git操作なし。今回の範囲で拡大、実機、支援技術、全状態の組合せ、実際の権限失効・保存後の回復、全画面移植を検証済みとはしない。

### 監査と再確認

- 固定版 8e99e006bbd9 の独立レビュー、文書監査（51）、不足影響監査（53）で、移植境界・設計差の語義・条件付き利用の過大表示・日程の内部操作・確定と破棄の混同・狭幅の焦点を指摘。全結果を統合して是正方針を照合。正式な準拠基準を変えないため52は対象外。
- 是正後は[引き渡し境界](workbench-gap.md)のコピーだけで共通入口と画面からの相対依存48ファイルを解決。共通入口の全構成と、画面の有効経路を分離。名称入力未使用の破棄確認から検索図柄を除外し、絞り込みからは維持。Viewer契約試験で確認。生成物8点の連結ハッシュ先頭 170634e78cc6。閲覧用HTML等44ファイルの相対参照564箇所に欠落なし。
- 390px相当で一覧からEnter→詳細の「一覧へ」→Enter→元の起点に焦点復帰。日程の名称・帯からそれぞれ行を選び両側の押下状態が同期。メッセージ入力後にステージ対象変更→コミット→取消で入力保持→再確認し通常の確定で入力消去。いずれも両ブラウザで再確認。更新・通知の厳密な一回性は実サービス未確認。
- 全体Checker（既存の --root . --json）は着手前後ともエラー1,363・警告2で不合格。UI／仕様対応表の既存指摘中の実際の照合値だけが 33405421ce7b → b75d7d6b3b07。そこだけ戻すと指摘配列の再直列化ハッシュ先頭 df5a162b3044 が着手時と一致。上流・対応表の追認はしない。

- 再確認対象 c01c20389ce6（04_UI と当レビュー範囲、依存パッケージを除き、この結果追記前）。独立再レビューで3件の解消、文書再監査（51）で2件、不足影響再監査（53）で3件の解消を確認。重複指摘あり。両監査は対象内で合格。実測は作業側で実行し、確認者は記録を照合した。全体検査の合格や内容承認とは別。

以下はこの再分析前の記録。旧構成と件数は現在の移植指示ではない。

<a id="split"></a>
## 選定後の配置と粒度の移行（2026-12-23、ds.2）

基準 cc117ab05 上の未コミットの発行案を含む。D trial.27 の原本・[選定結果](../../../../04_UI/02_Visual_Design.html#trials)は維持。G4の選定と定義の発行は内容の承認ではない。G1〜3・G5のOPENを維持。[手順と再生成](README.md)・[契約差](workbench-gap.md)・[利用関係](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)。

|旧配置・責任|移行後（04_UI基準）|
|---|---|
|Design_System 下のID別HTML|DefinitionsのID別MDが根拠・版・直接辺を所有。実寸見本と編集元は単独版のComponents／Patterns直下。分類のみcatalog.ts。旧4群と5方式の第1版・35キーは下表。旧CMP-000001〜3は分割廃止、再利用しない。Panelは同じ契約。|
|Build/library.ts・gallery・build.mjsのsystem、Assets/Generated|Design_System直下のindex.ts・gallery.tsx・vite.config.ts → Generated。テーマと書体、技術キーの見本は外側なしで完結|
|同screens・SCR別のpackageと出力|Definitions直下のregistry.ts・vite.config.ts → Generated。参照は直接ID＋定義版から引き、単独の資産版ds.2と区別。画面ごとの処理とCSSだけを起動|
|SCR-000021 第1版の旧9参照|分類3件を解消し一覧パネルを維持、目的が同じPAT5件は構成の明示で第2版。現在は直接11 CMP＋5 PAT（当時の `usage.json`。今は[定義](../../../../04_UI/Definitions/SCR-000021/definition.ts)から求める）、間接のみ6 CMP。SplitPaneは直接とP3経由の双方。Select・Progress・Distributionは代表画面の実績に含めない。旧行のGit種別はmodel.tsで意味付け。Sはこの見本のサブモジュール。ファイルツリーのS（ステージ済み）とは別。|

|移行元・構成キー|新定義・技術キーと見本|処置と理由|
|---|---|---|
|CMP-000001 K001 Action 操作を実行|[CMP-000005 第1版](../../../../04_UI/Definitions/CMP-000005/component_definition.md)・[Components/Button](../../../../04_UI/Design_System/Products/Workbench/Components/Button/button.html#K001)|独立契約。直接利用|
|CMP-000001 K002 Toggle 継続する二値を変更|[CMP-000007 第1版](../../../../04_UI/Definitions/CMP-000007/component_definition.md)・[Components/ToggleButton](../../../../04_UI/Design_System/Products/Workbench/Components/Button/button.html)|独立契約。SplitToggleButton・DiffViewing 内部|
|CMP-000001 K003 Bulk モードと対象範囲を独立操作|[CMP-000008 第1版](../../../../04_UI/Definitions/CMP-000008/component_definition.md)・[Components/SplitToggleButton](../../../../04_UI/Design_System/Products/Workbench/Components/SplitButton/split_button.html)|独立契約。MultiSelection 内部|
|CMP-000001 K004 Icon 操作名と図形を対応|[CMP-000006 第1版](../../../../04_UI/Definitions/CMP-000006/component_definition.md)・[Components/IconButton](../../../../04_UI/Design_System/Products/Workbench/Components/IconButton/icon_button.html#K001)|独立契約。直接利用|
|CMP-000002 K001 Field 入力・検索|[CMP-000009 第1版](../../../../04_UI/Definitions/CMP-000009/component_definition.md)・[Components/TextField](../../../../04_UI/Design_System/Products/Workbench/Components/TextField/text_field.html#K001)|独立契約。Filtering 内部|
|CMP-000002 K002 Select 候補の選択|[CMP-000010 第1版](../../../../04_UI/Definitions/CMP-000010/component_definition.md)・[Components/Select](../../../../04_UI/Design_System/Products/Workbench/Components/Select/select.html#K001)|独立契約。利用目的は残すが当該画面外|
|CMP-000002 K003 Tabs 表示単位の切替|[CMP-000011 第1版](../../../../04_UI/Definitions/CMP-000011/component_definition.md)・[Components/Tabs](../../../../04_UI/Design_System/Products/Workbench/Components/Tabs/tabs.html#K001)|独立契約。直接利用|
|CMP-000002 K004 Expand 内容の開閉|[CMP-000012 第1版](../../../../04_UI/Definitions/CMP-000012/component_definition.md)・[Components/Disclosure](../../../../04_UI/Design_System/Products/Workbench/Components/AccordionItem/accordion_item.html)|独立契約。DiffViewing 内部|
|CMP-000003 K001 Row 選択と情報の分離|[CMP-000014 第1版](../../../../04_UI/Definitions/CMP-000014/component_definition.md)・[Components/ListRow](../../../../04_UI/Design_System/Products/Workbench/Components/ListItem/list_item.html)|独立契約。直接利用|
|CMP-000003 K002 Status 意味色と状態|[CMP-000013 第1版](../../../../04_UI/Definitions/CMP-000013/component_definition.md)・[Components/Status](../../../../04_UI/Design_System/Products/Workbench/Components/Badge/badge.html)|独立契約。直接利用|
|CMP-000003 K003 Identifier 対象の識別|[CMP-000015 第1版](../../../../04_UI/Definitions/CMP-000015/component_definition.md)・[Components/Identifier](../../../../04_UI/Design_System/Products/Workbench/Components/Identifier/identifier.html#K001)|独立契約。直接利用|
|CMP-000003 K004 Count 件数と母数|[CMP-000016 第1版](../../../../04_UI/Definitions/CMP-000016/component_definition.md)・[Components/Count](../../../../04_UI/Design_System/Products/Workbench/Components/Text/text.html)|独立契約。直接利用|
|CMP-000003 K005 Progress 達成量|[CMP-000017 第1版](../../../../04_UI/Definitions/CMP-000017/component_definition.md)・[Components/Progress](../../../../04_UI/Design_System/Products/Workbench/Components/ProgressBar/progress_bar.html)|独立契約。利用目的は残すが当該画面外|
|CMP-000003 K006 Notice 欠測・例外|[CMP-000018 第1版](../../../../04_UI/Definitions/CMP-000018/component_definition.md)・[Components/Notice](../../../../04_UI/Design_System/Products/Workbench/Components/Indicator/indicator.html#K001)|独立契約。直接利用|
|CMP-000004 K001 Panel 外周|[CMP-000004 第1版](../../../../04_UI/Definitions/CMP-000004/component_definition.md)・[Components/Panel](../../../../04_UI/Design_System/Products/Workbench/Components/Container/container.html)|単一外周に統合、内部領域を別採番しない|
|CMP-000004 K002 header 固定見出し|[CMP-000004 第1版](../../../../04_UI/Definitions/CMP-000004/component_definition.md)・[Components/Panel](../../../../04_UI/Design_System/Products/Workbench/Components/Container/container.html)|単一外周に統合、内部領域を別採番しない|
|CMP-000004 K003 children 閲覧領域|[CMP-000004 第1版](../../../../04_UI/Definitions/CMP-000004/component_definition.md)・[Components/Panel](../../../../04_UI/Design_System/Products/Workbench/Components/Container/container.html)|単一外周に統合、内部領域を別採番しない|
|CMP-000004 K004 footer 任意の固定操作|[CMP-000004 第1版](../../../../04_UI/Definitions/CMP-000004/component_definition.md)・[Components/Panel](../../../../04_UI/Design_System/Products/Workbench/Components/Container/container.html)|単一外周に統合、内部領域を別採番しない|
|PAT-000001 K001 choose 単一・複数選択|[PAT-000001 第2版](../../../../04_UI/Definitions/PAT-000001/pattern_definition.md)・[Patterns/MultiSelection](../../../../04_UI/Design_System/Products/Workbench/Components/List/list.html#K001)|操作目的を継承。内部手順は別採番しない|
|PAT-000001 K002 scope 有効範囲|[PAT-000001 第2版](../../../../04_UI/Definitions/PAT-000001/pattern_definition.md)・[Patterns/MultiSelection](../../../../04_UI/Design_System/Products/Workbench/Components/List/list.html#K002)|操作目的を継承。内部手順は別採番しない|
|PAT-000001 K003 bulk 絞り込み後の一括操作|[PAT-000001 第2版](../../../../04_UI/Definitions/PAT-000001/pattern_definition.md)・[Patterns/MultiSelection](../../../../04_UI/Design_System/Products/Workbench/Components/List/list.html#K003)|操作目的を継承。内部手順は別採番しない|
|PAT-000002 K001 Filters 検索範囲|[PAT-000002 第2版](../../../../04_UI/Definitions/PAT-000002/pattern_definition.md)・[Patterns/Filtering](../../../../04_UI/Design_System/Products/Workbench/Components/FilterBar/filter_bar.html#K001)|操作目的を継承。内部手順は別採番しない|
|PAT-000002 K002 query 入力条件|[PAT-000002 第2版](../../../../04_UI/Definitions/PAT-000002/pattern_definition.md)・[Patterns/Filtering](../../../../04_UI/Design_System/Products/Workbench/Components/FilterBar/filter_bar.html#K002)|操作目的を継承。内部手順は別採番しない|
|PAT-000002 K003 shown 表示件数|[PAT-000002 第2版](../../../../04_UI/Definitions/PAT-000002/pattern_definition.md)・[Patterns/Filtering](../../../../04_UI/Design_System/Products/Workbench/Components/FilterBar/filter_bar.html#K003)|操作目的を継承。内部手順は別採番しない|
|PAT-000002 K004 total 対象件数|[PAT-000002 第2版](../../../../04_UI/Definitions/PAT-000002/pattern_definition.md)・[Patterns/Filtering](../../../../04_UI/Design_System/Products/Workbench/Components/FilterBar/filter_bar.html#K004)|操作目的を継承。内部手順は別採番しない|
|PAT-000003 K001 Split 一覧と詳細の配置|[PAT-000003 第2版](../../../../04_UI/Definitions/PAT-000003/pattern_definition.md)・[Patterns/MasterDetail](../../../../04_UI/Design_System/Products/Workbench/Components/MainContent/main_content.html#split-pane#K001)|操作目的を継承。内部手順は別採番しない|
|PAT-000003 K002 display 表示領域|[PAT-000003 第2版](../../../../04_UI/Definitions/PAT-000003/pattern_definition.md)・[Patterns/MasterDetail](../../../../04_UI/Design_System/Products/Workbench/Components/MainContent/main_content.html#split-pane#K002)|操作目的を継承。内部手順は別採番しない|
|PAT-000003 K003 separator 幅の調整|[PAT-000003 第2版](../../../../04_UI/Definitions/PAT-000003/pattern_definition.md)・[Patterns/MasterDetail](../../../../04_UI/Design_System/Products/Workbench/Components/MainContent/main_content.html#split-pane#K003)|幅操作のみCMP-000019へ分離、表示復帰は親|
|PAT-000004 K001 Guard 失う対象と範囲|[PAT-000004 第2版](../../../../04_UI/Definitions/PAT-000004/pattern_definition.md)・[Patterns/UnsavedChanges](../../../../04_UI/Design_System/Products/Workbench/Components/Dialog/dialog.html#K001)|焦点・表示のみCMP-000020へ分離、消失判断は親|
|PAT-000004 K002 cancel 編集継続|[PAT-000004 第2版](../../../../04_UI/Definitions/PAT-000004/pattern_definition.md)・[Patterns/UnsavedChanges](../../../../04_UI/Design_System/Products/Workbench/Components/Dialog/dialog.html#K002)|操作目的を継承。内部手順は別採番しない|
|PAT-000004 K003 confirm 明示した範囲の破棄|[PAT-000004 第2版](../../../../04_UI/Definitions/PAT-000004/pattern_definition.md)・[Patterns/UnsavedChanges](../../../../04_UI/Design_System/Products/Workbench/Components/Dialog/dialog.html#K003)|操作目的を継承。内部手順は別採番しない|
|PAT-000005 K001 Diff 差分の単位|[PAT-000005 第2版](../../../../04_UI/Definitions/PAT-000005/pattern_definition.md)・[Patterns/DiffViewing](../../../../04_UI/Design_System/Products/Workbench/Components/DiffViewer/diff_viewer.html#K001)|操作目的を継承。内部手順は別採番しない|
|PAT-000005 K002 files 対応行|[PAT-000005 第2版](../../../../04_UI/Definitions/PAT-000005/pattern_definition.md)・[Patterns/DiffViewing](../../../../04_UI/Design_System/Products/Workbench/Components/DiffViewer/diff_viewer.html#K002)|操作目的を継承。内部手順は別採番しない|
|PAT-000005 K003 controls 表示操作|[PAT-000005 第2版](../../../../04_UI/Definitions/PAT-000005/pattern_definition.md)・[Patterns/DiffViewing](../../../../04_UI/Design_System/Products/Workbench/Components/DiffViewer/diff_viewer.html#K003)|操作目的を継承。内部手順は別採番しない|
|PAT-000005 K004 footer 固有の入力|[PAT-000005 第2版](../../../../04_UI/Definitions/PAT-000005/pattern_definition.md)・[Patterns/DiffViewing](../../../../04_UI/Design_System/Products/Workbench/Components/DiffViewer/diff_viewer.html#K004)|操作目的を継承。内部手順は別採番しない|

PAT内の境界・ダイアログはそれぞれ [SplitPane](../../../../04_UI/Definitions/CMP-000019/component_definition.md)・[Dialog](../../../../04_UI/Definitions/CMP-000020/component_definition.md) 第1版。Tabsの改版でTextFieldを改版しない。Buttonの強さ、検索、通知の欠測理由、図柄と寸法は独立採番しない。

旧書体記録（trial.9、Aは6、Bは8を継承）：本文14px・行高1.65、補足12px、短い案内13px、Aの見出し16/18、B・Cの強調24。A・Dの570px以下の11px指定、30px候補とCの明朝は宣言比較であり現行の許容・実測ではない。

### D全域からの再抽出（UI-000021 第8章）

母数は画面ID数でなく、共通枠1、サマリー1、計画4、トピック2、会議1、ファイル1、ソース5、管理・設定・本人・ログイン6の21単位。Edgeで21単位の入口／主要表示を確認、入口未到達0。以下の未到達は内部条件であり不存在ではない。K017・018の2経路は未具体化で分母外。表中の番号はCMP第1版、PはPAT第2版、資産はds.2。入力や送信は模擬。

|領域・キー|Dの根拠（Trials/Assets/Scripts）と実測|移行先・固有条件・限界|
|---|---|---|
|共通 K010|app・monitor：外観、実行モニター、狭幅メニューを開く。Workspaceと種別、プロフィールを確認|06・21、P3。対象切替・通知・別タブと実認可は製品固有。更新は取得、Git取得とは別|
|サマリー K010/011/012/013|daily-summary：現況、要約と根拠、判断待ち、宿題、進捗と計画。多数・利用不可と未登録|12・17・23、P3。重み・観測日・業務判断は固有。生成失敗の全組合せ未測|
|階層・日程・ボード・依存 K011/013/014|work-desk・work-views・work-graph：多件で4表示往復、詳細開閉・新規メニュー・選択へ|11・12・14・15・23、P2/3。未所属・合流・今日線・ズーム計算・回答適用は固有。ズーム後の位置・作成確定は今回未再測|
|トピック・宿題 K012|topic-desk：新規本文・担当、期限と依頼元を確認|09・10・22、P2/4。報告と完了、並べ替えと検索は別。報告後の外部反映未評価|
|会議 K012|同上：新規で日時・参加者・複数行とチェックを確認。前回宿題と元議題への入口|22、P3/4。持越し・記録改訂は固有。履歴の全復帰は未再測|
|ファイル K015|review-desk：ツリー・本文内検索・目次を開く|07・09・12、P2。読取専用、画像倍率・コード・非表示理由は固有。全形式の実ファイル未検証|
|作業ツリー・履歴 K015|review-desk：分割・全幅・一覧復帰、コミット検索と変更検索。desk.tsxで複数差分・入力保持|[直接・内部利用](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)全5方式。textarea→22。比較元、追跡先、Git A/M/D/R/?/!/S は画面側。部分解除等は模擬|
|変更レビュー・サブモジュール・除外 K015|review-desk・source-views：各タブと検索範囲、パス判定欄|P1/2/5、10・12。共通祖先・子の版・保護対象は固有。SCR未組込、Git実操作なし|
|リポジトリ・Workspace K016|review-desk：登録と作成、一覧・解除／削除の入口|05・14・20、P3/4。対象名と認可は固有。破壊的操作・回復未実証|
|ユーザー・設定 K016|access-desk・settings-desk：登録欄とAI設定JSON編集欄|09・10・22、P4。招待／初回登録、継承差は固有。保存失敗・権限失効の全遷移未測|
|プロフィール・ログイン K016|app・access-desk：本人メニューと認証入口|05・06。本人限定・認証と連携解除は固有。外部認証なし|
|対象外と未具体化|K017本人の選択・K018移行と引継ぎ。旧viewsの固定根拠、directions等の別案、未到達の分岐|共用ファイルの存在だけでD利用としない。trial-settings、ボタン比較は試行専用。Viewerの倍率・Panは外枠|

重複候補6群：図柄・複数行・状態分布・開閉は順に21・22・23・12に統合。残る移行先未決2群は①Menu／Popover（メニューの焦点移動と補足閲覧）、②TreeGrid（階層とファイルツリーのキー操作）。前者は08の補助メニューと同一視せず、後者も座標移動を要するか詳細化後に独立判断を推奨。今まとめると操作差が隠れる。Checkbox・RadioGroup・DateField・DateTimeFieldは[標準入力](../../../../04_UI/Design_System/Products/Workbench/Guidelines/usage.html#native)で足りる範囲。SegmentedControlは即時表示切替と値入力を区別し、Toolbarは配置、CodeBlockは文書内、対応差分行はP5内部、GraphNodeは固有。差分開閉は制御値と開閉イベントを12に追加し、個別・全件を同期。

### 素材の照合と再現

|Dの用途・構成キー|主な照合元|試行キー→標準の意味キー（同名は省略）|
|---|---|---|
|共通 K010・016|app / review-desk / access-desk|summary、road、topics、meet、files、git、users、settings、repo、workspace、palette、menu、lock、close、down、right、up|
|各画面 K010〜016|icons / app / review-desk|refresh、openDetail→open-detail、hideDetail→close-detail、split、maximize、detach|
|実行状況 K010・014|monitor|monitor、signal、flag、time|
|一覧・詳細 K011〜015|identifier / work-desk / review-desk / button-controls|expandAll→expand-all、collapseAll→collapse-all、copyID→copy-id、go、back、listSearch→search、listChoice→sort|
|未確定 K011・014|列操作／同形で識別保留|previousColumn→previous-column、nextColumn→next-column|
|未確定 K010〜015|旧views等／Dで利用未確認|pin、spark、check、changes、work|

全41用途を標準の図柄見本へ移行。最初の4行は表示分岐と描画を照合、末尾2行は意味の同定または利用先が未確定。画面定義での実使用は[素材の指定元・描画部品と画面](../../../../04_UI/02_Visual_Design.html#UI-000021~usage)に限定。試行だけの用途を画面利用としない。

- Dのicons.js 39キー→[標準素材](../../../../04_UI/Definitions/UI-000024/Assets/Icons/symbols.json)はcamelCaseをハイフンに変換（copyID→copy-id、hideDetail→close-detail）。24格子・線幅1.7・丸い端と角。表示したSVGのパス照合では33キー相当。nextColumn、work、changes、spark、check、pinは今回の操作で独立に確認できず。rightとnextColumnは同形なので方向と列移動を意味で分ける。button-controls の listSearch・listChoice の直書きはsearch・sortへ換算し[計41用途](../../../../04_UI/Design_System/Products/Workbench/Icons/index.html)。操作ボタンの旧直書きの更新・詳細・全幅・復帰・別タブ・全開閉はDの形へ。分割矢印はdownを開閉で回転。＋／−・差分符号は文字、選択線と区切りはCSS疑似要素、サマリーの線・時系列・依存矢印はデータ描画。未観測分を削除しない。
- 出所は同梱試行の内部素材（ds.2、再配布時は提供元条件を再確認）。Assets/Brandの512角と独立版の写しは同一（SHA-256先頭1ca7f8bf）。製品原本だけ残し、ロゴを必要としない単独見本から除外。400角を代用しない。Noto Sans JPとOFLは共通設計Assetsの配布元と旧参照先Viewerで一致検査（48d8c9a3／1c05c68c）。旧試行の宣言と実測を区別。色体系・書体のブランド切替は対象外。
- [ブランド比較](../../../../04_UI/02_Visual_Design.html#trial-UI-000021~brand-proof)：案比較のテーマを変更。CRDDは指定なしで標準形、検証例のみ proof.svg と refresh を上書き。別タブのパラメータは見本専用。製品登録なし。12条件は代表画面の検証であり他画面の承認ではない。

|移行後の実測（Windows、Node 24.19、手順はREADME）|観測と限界|
|---|---|
|独立性|依存とGeneratedなしで共通側だけをコピー。オフラインci、型、生成、試験4件成功。画面側も型・生成・試験2件。二つの生成を順に再実行、8件の連結SHA-256先頭 d4ffa7065b524bd0、相手側も内容差なし。ヘッドレスEdge・Chrome 159のオフラインで単独の25定義と配色×6、書体loaded。|
|反証|一時コピーで参照版だけ変更、欠落ID、技術キー差で各ビルド拒否、復元後成功。仮2画面の起動DOM・個別CSS分離、撤去再生成で旧出力なし（ブランド追加前の分離段階）。未知図柄・必須ロゴ欠落を自動検査。|
|統合|ZIP展開の02・D・SCRと記入例。32 HTMLの419相対参照を点検。Viewer契約試験で旧試行、直接・内包利用、比較2枠。両ブラウザで12条件のロゴ読込・更新形・詳細の標準継承・選択背景・焦点・無効を照合。変更M／名称／パスの色と太さは移行前後で維持。|
|代表画面|1440／1200／390 CSS px×6で分割・全幅・狭幅往復と履歴。多件で上下900／0、112件選択→検索で表示2・非表示110。差分4通り・Escと入力保持、空／未取得／取得失敗／権限不足を模擬。200%相当はEdgeの倍率指定（実機操作ではない）。400%、実機・読み上げ、全面GAP、実通信、全条件の直積は未評価。|

### 分離後の再確認（R2）

固定範囲は上記2ビルド、利用側の画面・統合入口、改定候補・ひな型・関連試験と移行記録。R1の独立レビュー6件、文書監査（51）4件、不足影響監査（53）3件を集約し、是正方針の相互照合後に修正。R2の生成8件は再生成時とZIP展開時で一致。各担当が同一版を再確認し、対象の指摘は全件解消。正式規則と準拠表明は変えず、52は対象外。

|確認点|結果と限界|
|---|---|
|参照と配布|分割の直接・内包利用、部品の再帰参照、素材指定元と描画部品、検査用公開入口、ひな型の文書と操作見本の分離を訂正。CMP-000006の「構成部品」節を一時コピーで外すと拒否、復元すると25定義。Viewer契約試験成功。|
|復帰と保護|狭幅390で履歴の2行目 render.ts を開き「一覧へ」で同じ行に焦点復帰。分割幅のキー変更後に全幅から復帰。部分解除と通常解除の違い、比較枠・画面定義でのコミット下書き保護と確定を模擬確認。親ページ離脱時のブラウザ固有の確認表示は静的確認のみ。|
|D内の補足観測|画像拡大、未取得、形式非対応、権限制限の分岐とサブモジュール版選択のラジオボタン5個。表示の確認であり、実ファイルやGit操作の保証ではない。|
|全体Checker|リポジトリ直下で node 40_Develop/checker/bin/checker.ts --root . --json。前後ともエラー1,363・警告2で不合格。R1のリンク切れ2件と範囲外参照25件の増加はR2で解消。移行前コピーと突合し、05_SPEC/06_UI_SPEC_Correspondence.md の既存 ui-spec-correspondence-revision-invalid 内の実測値だけが 95114cbb901b → 33405421ce7b に変化。実リポジトリの指摘配列を再直列化し、この値だけ前の値に戻すと SHA-256 先頭が df5a162b3044 → 着手時の 32fb045a81ce と一致。対応表は自動追認せず後続の仕様照合へ。|

### 選定後の構成要素の分析｜旧記入例の確認（書式廃止前の記録）

基準 cc117ab05 上の作業版。UI工程内の手順変更として、[工程図と判定基準](25_UI.md#element-analysis)・01・UI定義第10章・部品／パターン／画面の受取欄・README・当時の記入例を照合。着手前に上流7種との区別、G4後の分析から詳細化への順序と決定権限を確認。正式な準拠基準は変更しないため52は対象外。

- 人の分析例は9項目・41照合単位と未具体化1行。画面数・部品数とは別。日程の表示単位と列幅、ボードの表示対象は同じ選択処理を使うが、保持する値は異なる（試行の work-views.js の segment 呼出し）。一方、二値切替は解除条件が違う。仮説を採用や画面利用の実績に変換しない。K017・K018は未具体化のまま。
- 初版 26d7001a の独立レビューで、出力できない場合も閲覧可能な選択件数と実行ボタンを一行で扱っていたため分割。改訂版 9e9e0c62 で両方が同じパターンを参照し、権限条件を別々に評価できることを再確認。独立レビュー、文書監査（51）、不足影響監査（53）の対象内で指摘残なし。
- UTF-8のCSVを読み直し、18列・架空例8行、空欄なし。対象のMarkdown内の相対参照98箇所のファイル存在と追加アンカー、工程図の選定後の分岐、差分の空白を確認。製品の定義・試行・ビルド・正式規則は今回変更せず、製品操作試験と全体Checkerは再実行していない。

以下は分離前の発行時点の記録。旧配置、コマンド、件数は当時の結果であり現行の手順ではない。

## 選定後の共通設計 ds.2・SCR-000021 第1版（2026-12-23）

基点 cc117ab05（着手時差分なし）。[選定記録](../../../../04_UI/02_Visual_Design.html#trials)の G4 と各定義の最終承認を分離。以下は発行時の確認で、後掲の旧試行・過去の観察値は各時点の記録。

| 対象 | 再現と観察 | 限界 |
|---|---|---|
| UI-000021 | CH-000004 の利用目的・組・UX内の場面キーで照合。40目的・48組・92場面、重複・欠落・孤立なし。[第8章](../../../../04_UI/Definitions/UI-000021/ui_definition.md#coverage)の9領域と個別設計9候補を維持 | 画面数ではない。K008・K009 等の限定経路、G1〜G3・G5 は未通過。CLI の2定義は対象外 |
| 独立生成 | Node 24.19.0、Design_System で npm ci → npm run typecheck → npm run build → npm test（4件）。build:system と build:screens も個別実行。2回生成した8ファイルは同一。相対参照は15 HTML・336件を実体と照合 | 選定記録や他画面へ生成しない。生成物は閲覧用、編集は各定義の型・TSX・CSS |
| 単独移送 | 依存フォルダと生成物を除いた Design_System だけで依存を復元、型検査・build:system・試験3件成功。別途同階層の Assets と生成済み共通設計だけで、部品4・組み合わせ5・配色の計10入口×6テーマを直接起動 | フォントは製品用に原本と許諾を同梱。外枠は閲覧資産。設計一覧から統合入口への移動には02が必要 |
| 移植試験 | [コピー範囲](workbench-gap.md)を用い、04_UI や実サービスを持たない一時ホストで独自の入力モデルから一覧を表示。React／React DOM 19.3.0、TS 7.0.2、Vite 8.3.1 の型検査・生成・直接起動成功 | 本体未変更。表示とイベント境界の検証であり、実Git処理や障害回復の検証ではない |
| 統合閲覧 | 02・Assets・Design_System・Definitions 内の UI-000021 と SCR-000021 を相対配置のままZIP化し展開。Edge／Chrome 159 ヘッドレスの file 起動。組立比較で D と画面見本に同じ Default・標準・幅と倍率（Fit 0.638889）、9参照を確認 | 旧試行は版の記録。復元用の複製なし。Dの共通枠は比較元だけ、見本は作業ツリーと履歴の再利用範囲。架空データは同じ条件区分で内容・総件数は一致しない |
| 操作 | 1440／1200／390 CSS px・6テーマで分割・詳細・狭幅の一覧復帰。多件で上下スクロール900／0、112件選択から render.ts で表示2・対象外110、差分4通り、メニューEsc復帰、下書きの履歴往復と破棄取消、0件・未取得・失敗・権限不足を模擬 | 200%・400% のブラウザ拡大で実効幅は Edge 705／352、Chrome 709／354。スマホは幅の再現。実機、支援技術による読み上げ、全画面の全組み合わせ、別タブでの編集同期は未確認 |
| 既存試験 | document-model のUI検証、checker のUI報告、visual-preview の拡大とサーバーの計25件を前後で確認。Viewerは本フォルダで node viewer-contract.test.cjs を実行 | 旧契約を変更してG1〜G5を通したものではない |

**規則・ひな型の候補。検証時の技術見本・画像・配布用ZIP・旧転送入口は保存対象外。以下は検証時点の記録。** 局所の成立確認を製品全体の承認や工程移行に使わない。

### 発行時の独立確認と再確認

固定対象は cc117ab05 に対する作業ツリーの共通設計・画面・閲覧資産・定義と改定案。最初の独立技術レビュー、文書監査（条件付き）、不足影響監査（不合格）の指摘を一括照合し、各確認者と是正範囲を合意。再確認対象 ds.2-R2 は生成物8件のパス順連結 SHA-256 が `7a4d89d831bc1981c29c0716a48c3318f9eb263672b7887577741aec4836afec`。別配置の再生成でも一致。

| 是正対象 | 再現条件と確認結果 |
|---|---|
| 部分ステージ・変更種別 | 標準の render.ts で基準200／ステージ120／作業80。解除取消は120を保持、確定は80を保持。単純解除は直接、混在2件は消失対象を示す。未追跡→追加→解除→再追加→履歴は模擬処理で ? → A → ? → A → A |
| 入力の保護 | 組立比較と画面定義内の見本で、入力してテーマを変更。取消で Default と下書きが残り、模擬コミット後は確認なしで変更できた。展開後の Edge／Chrome 両方で確認。条件切替時は入力有無だけを通知。分割見本も項目別にメモを保持 |
| 追跡 | 9定義で親内の構成キー35件に重複なし。画面の9参照に第1版を明記し逆引きへ投影。一時コピーの CMP-000001 参照だけを第2版とすると build:screens が不一致で停止 |
| 独立確認 | 技術レビュー2件、51文書監査2件、53不足影響監査4件（重複あり）は是正後の再確認で解消。51・53は今回の設計と直接波及の範囲で合格。正式規則・準拠表明を変更しないため52は実施せず。全体の工程通過ではない |

### 検査差分

全体検査はリポジトリ直下で `node 40_Develop/checker/bin/checker.ts --root . --json`。着手時はエラー1,364・警告2。UI更新時は同数でも、05_SPEC の UI/SPEC 対応表が照合する定義集合の実値が 8cb44df8… → 95114cbb… に変化。基点の展開物で旧値を確認し、この1値だけを検査出力上で旧値に戻すと初回配列の照合値と一致した。既存の記録値 b9fb0510… は以前から不一致であり、対応関係の再審査なしに更新しない。

旧アクセス記録の起動条件をリンク先と分けて記載し、リンク不備1件を解消。是正後はエラー1,363・警告2。既存の旧UI構造、仕様・アーキテクチャ・品質等の検査不一致と実装・試験の未登録警告は未解消。改定案を正式化した結果ではない。閲覧用ZIPに変更記録へのリンクも含める場合は、04_UI の兄弟位置に CHG-000083 の ui-review を相対配置する。配置後に前述の336参照を再確認した。

## Workbench D・操作と一覧パネル（trial.27・検証当時は未選定）

[Viewer](../../../../04_UI/02_Visual_Design.html#trials) → D案の部品比較 → 切替／行と変更種別／絞り込みと外枠。実画面は単体表示のD・標準・Default。[一覧の指針](../../../../04_UI/Design_System/Products/Workbench/Guidelines/usage.html#buttons)と[現行契約との差](workbench-gap.md)を参照。再現条件をここに残し、中間画像は配布しない。

|確認対象|観測結果|
|---|---|
|行とトグル|作業ツリーの src/preview/render.ts。旧Mは本文色→ホバーで水色→選択で白。修正後は4状態でMはアンバー・700、名前とパスは各々同色・500／400を維持。選択線は行だけ。通常とホバーで計画の階層・日程、トピック、会議、ファイル、リポジトリ・ワークスペース・ユーザー管理、設定の代表行も色・太さが一致。タブ・ボードカード・ノードは対象外。|
|選択と差分|本体・矢印をEnterで別々に操作。Escで矢印へ復帰。オフの一括操作と0件の矢印は無効。複数選択の前後で主操作位置・見出し高は同一。作業ツリー・変更レビュー・履歴で左右比較×折り返し4通り、ファイル本文の折り返しを確認。多件112選択の4通りで上下位置160／300 px、下書きを保持。差分位置は一列510→左右424→一列510 px。破棄確認を維持。|
|検索範囲|計画の4表示・トピック／宿題・会議・ファイルは外、ソース管理5表示は一覧内。会議とトピックで逆順→0件→解除後も逆順。履歴の作成者 Mio と中央 render を独立に解除。作業ツリーは全10件選択→new.tsだけを検索してステージ。非表示9件を操作せず、未追跡→追加→解除で未追跡。|
|接合|旧版は本文上角と見出しが別。親の外周と1 CSS pxの見出し下線に統一。1440／1200の分割と一覧全幅で階層・日程・依存関係の見出し下端と本文上端の差0 px。1200で一覧内幅540→363 px、検索なし・TSK-000184・不一致を確認。日付軸と本文の横差は移動後も1 px以内。依存関係の開閉・拡大後、ノード選択で縦位置16→16 px。ボードは列単位。会議・トピック・ファイル・ソース管理・管理・設定は同じ接合不良を確認せず。|

独立レビューと影響監査で検出した2点を修正。模擬競合 merge-1.ts だけ修正済みで merge-2.ts を検索すると一括操作は無効。両方を修正済みにして同じ条件で実行すると merge-1.ts は競合一覧に残る。トピックと会議は Workbench、ファイルは md で検索→詳細全幅→390 px→一覧へ、各検索欄と値の復帰を確認。部品一覧はViewer内で34行のボタン比較と追加見本を同じ入口から表示。

オフラインのEdge 159（1440×900／1200×900／390×844の幅指定）、Chrome 159（200%）。6テーマは1440の計画4表示・作業ツリーと部品見本、他幅の計画はDefaultとDeep Lagoon。部品の文字と4背景をテーマ色から合成した概算では、Clear Skyのパスが最小3.97→4.63対1。背景画像の全画素、全条件の直積、実機、実リポジトリでの処理は未確認。Git状態や入力はすべて模擬。

## Workbench D・新規作成と追加（trial.26・未選定）

[Viewer](../../../../04_UI/02_Visual_Design.html#trials) の部品比較は全34行。先頭13行の新規作成・追加・登録は画面と[同じ定義](../../../../04_UI/Definitions/UI-000021/Trials/Assets/Scripts/button-controls.js)を使用。[使い分け](../../../../04_UI/Design_System/Products/Workbench/Guidelines/usage.html#buttons)を更新。trial.25で補助だった詳細内の追加も主操作とし、選択メニュー・拡大・ステージは対象外。

- Edge 159・オフライン。標準、Defaultで各入口を確認。目標 OBJ-000023、トピック TOPIC-000038、宿題 TOPIC-000050 / #01、AI設定でタスク・記録・報告・分類の追加を操作。1440×900、1200×900と390×844（後二者Deep Lagoon）、Chrome 159の200%で4ボタンとも高さ34px、ページ横超過なし。部品比較で6テーマそれぞれ13種の通常色・文字色・太さ・高さが一致。
- 閲覧のみでは上記4画面の追加入口なし。オフライン例では新規作成とタスク追加が無効で、タスク追加の理由表示を維持。実機・読み上げ・実データ保存は未検証。

## Workbench D・ボタンの横断比較（trial.25・未選定）

[Viewer](../../../../04_UI/02_Visual_Design.html#trials) の「D案の部品比較」または[操作見本](../../../../04_UI/Definitions/UI-000021/Trials/D/buttons.html)。[使い分けの候補](../../../../04_UI/Design_System/Products/Workbench/Guidelines/usage.html#buttons)は未採番。実例と状態の表は製品CSSでの疑似状態、下段は模擬操作。独立した製品への共通適用は未確認。

| 観点 | 修正・確認結果 |
|---|---|
| 強弱 | ステージ・解除と除外パターン追加は主操作、破棄は赤枠。設定の破棄も合わせた。記録・報告・分類の追加は判断や保存を補佐するため別扱い。ログインは広い単独操作。 |
| 二値切替 | 後続指示優先。チェックなし、固定ラベルと選択色・細枠。標準の未ステージ10件 → 複数選択 → 選択操作 → 全選択 → renderで絞る → 選択解除。表示2件だけ解除し非表示8件は処理対象外。単一選択に戻すときは現在行優先で1件にする。 |
| 実測 | オフラインのローカルHTML。Edge 159、1440×900（6テーマ）・1200×900と390×844（Deep Lagoon）、Chrome 159の200%（Deep Lagoon）。複数選択前後の未ステージ見出しはPC・拡大47px、390幅84pxで変化なし。ステージの座標差・見出しとページの横超過は0px。Escで矢印に復帰。作業ツリー・変更レビュー・コミット履歴で左右と折り返しの4通り、複数差分、ステージ即時操作、コミット下書きのタブ間保持を確認。 |
| 関連 | 02で比較4枠と部品27行を確認。既存Viewer契約試験成功。階層・日程で親を閉じても選択と一覧上端（250・257px）は不変。390幅で計画と作業から実行モニター経由でTSK-000223へ移動しブラウザ履歴でTSK-000184へ復帰。実行中例の変更レビューは通知ファイル1件。 |
| 横断レビュー | 単一選択で絞り込み後に別の行を選ぶと、見えない選択が混ざる指摘を是正。Edgeで検索解除後は新しい1件・複数選択OFF、明示的な複数選択なら非表示分を保持。切替の左線なし。多件112件で上300・下160pxと入力を保持、差分は510→424→510px。OBJ-000021を選んで親を閉じても案内なし。 |
| 限界 | 幅は模擬。実機・読み上げ・全条件直積、実Git、部分ステージの保全は未検証。[下流との差](workbench-gap.md)を参照。行の対応は模擬差分内の行順であり実ファイルの差分解析ではない。部品レビュー後に実画面の情報量で主操作を再評価する。 |

## Workbench D・共通操作とソース管理（trial.24・未選定）

[Viewer](../../../../04_UI/02_Visual_Design.html#trials) → 単体表示 → D。標準データ、Default、1440×900を起点にする。旧版・画像は恒久複製しない。以下は模擬データによるローカルHTMLの確認であり、業務処理の試験ではない。

| 場所 | 移動先と例外 |
|---|---|
| 全ページ | 遷移元リンク・管理専用の退出を廃止。参照は本文、通常移動は共通ナビゲーション。Web版の直前・直後はブラウザ履歴、狭幅の「一覧へ」は所属一覧。編集キャンセル、文書内の前後移動、依存図の標準表示、分割復帰は対象内の操作。 |
| サマリー・計画と作業・トピック・宿題・会議・ファイル・管理・ソース管理 | PCは更新、開閉、別タブ。サイズ変更は詳細内。全幅時は共通ひな型の全幅→一覧の例と異なり、ページ側に開閉ボタンを作らず位置だけ保つ。計画は「計画」、単一面は開閉なし。未認可時は実行可能なナビゲーションを優先。試作条件はViewer、テーマは製品でも変更可能。 |
| ソース管理 | 状態照会は更新、共通祖先の差分は変更レビュー、規則管理は除外パターン。作業ツリー限定の変更操作と、フェッチ・プル・子の取得は別。全展開・折り畳みはファイルツリー、選択した差分、規則グループ単位。 |
| 共通部品化候補 | ツールチップの見た目と表示位置、アイコンの操作領域、強調ボタンの文字色、行・カード全体のホバー、選択中の重ね色を共通化。末尾の「…」は登録解除、ワークスペース削除・再試行、子の版切替の3か所4表記を検出（棚卸しのみ）。 |

**実測（オフライン・自動操作）**：Edge 159、1440/1200×900、390×844相当。Chrome 159の200%は709×401 CSS px。実機スマホではない。

- PC 17表示を分割→一覧→分割→全幅→分割。右端3操作の左座標は1440で1302/1344/1386、1200で1062/1104/1146、上端61px。作業ツリー上下のスクロール120/205pxは復帰後も同値。階層、日程、ボード、ステージ行でホバーの描画変化を確認。
- サイドバーと判断待ちから TSK-000184、会議とサイドバーからトピックへ進み見出し位置を比較。MTG-000013（本文173px）→ TOPIC-000037 の宿題 #03 → 戻る → 進むで復元。狭幅の一覧復帰とブラウザ履歴を区別。議事録入力は移動中止で保持、破棄で一度移動。コミット入力は保持。管理4画面を直接開き通常・権限制限・切断と離脱、権限変更後のユーザー一覧非表示を確認。Viewer内で戻る・進む、製品別タブは会議から履歴1件。
- 5タブは1440で6テーマ、1200・390・拡大はDeep Lagoon。複数差分・折返し・左右比較、Direct・共通祖先なし・0件・取得失敗、規則の追加削除と親除外・不正パス・閲覧のみ、ステージ即時操作、履歴、子の取得・タグ候補、更新とフェッチの区別を確認。実Gitの部分ステージ、完全な規則照合は[差分記録](workbench-gap.md)参照。全組合せでの焦点復元・実機・本番権限は未確認。

## Workbenchの共通操作（trial.23・当時の記録）

[Visual Designの実物と案別履歴](../../../../04_UI/02_Visual_Design.html#trials)で確認する。案比較 → Dの単体表示 → Work → 枠の「試作設定」。同じ画面のまま設定を開閉する。試行の旧版・確認用画像は保存せず、以下の条件で再表示する。正式な共通部品化・採用は別判断。

| 操作 | 現在の位置と引継ぎ |
|---|---|
| 条件・更新・復旧・初期化 | A〜Dのプレビュー枠。試作が提供した条件だけを表示。比較・テーマ・データセットは上部。製品内の外観変更は残す。更新の模擬、回答適用失敗、枠の初期化は一度だけ。 |
| サマリー | 更新、計画を閉じる／表示、別タブの順。計画側で最大化／分割復帰。要約・計画の欠測と宿題なしは枠、通常・多件は上部。狭幅は縦積みと上部からの移動。 |
| 計画と作業 | 詳細「その他」は撤去。状態分布は枠、実行中はデータセット、選択への移動は依存関係または非表示の理由に隣接。更新はページ右上、失敗時は理由の横からも再取得。 |
| 管理・ログイン・障害 | Dの枠。利用環境・管理権限・時刻・本人確認結果・設定・通信先・ソースなど。共通URLの開始はログイン前から指定可。登録・認証は模擬のみ。 |
| 別タブ | 閲覧枠からは登録された条件の識別子のみ。倍率・Pan・幅・操作履歴・入力・ログイン状態は送らない。「直近の事前登録」「前回と同じ本人」は枠内の履歴が必要なので理由を示し別タブを無効化。製品の別タブは現在の作業位置を複製する別操作。 |

### 寸法と復帰

Windows、Edge 159、file:、標準、Default、幅1440／1200、高さ900。数値はCSS px。左端56のバーを除き左右・下20。幅は等分時の1440／1200の順。見出し高・右上ボタン幅×高さ・上端を記録。

| Dの画面 | 主間隔：前→後 | 片幅：前→後 | ヘッダー・操作・上端：前→後 |
|---|---|---|---|
| サマリー、階層・日程・ボード・依存関係 | 20→20 | 662／542のまま | 60・36×34・61 → 60・34×34・61 |
| トピック、宿題、会議、ファイル、ソース管理（作業ツリー・子）、リポジトリ・ワークスペース管理 | 14→20 | 665／545 → 662／542 | 46・38×34・54 → 60・34×34・61 |
| ソース管理の履歴 | 14→20 | 3列を維持。変更後313・366・625／255・299・510 | 46・38×34・54 → 60・34×34・61 |
| 設定・ユーザー管理 | 20→20 | 662／542のまま | 50・34×34・56 → 60・34×34・61 |

ボタン間8。右端を外周から20に置くため、開閉／別タブの左端は1440幅で1344／1386、1200幅で1104／1146。本文の標準は左右16。表、描画面、差分は端まで利用し、操作領域を二重に囲まない。

### 確認結果と限界

- PC両幅の16表示で、分割 → 一覧 → 分割 → 全幅 → 分割 → 全幅 → 一覧 → 分割を操作。ページは「閉じる／表示」、右側は「最大化／分割に戻す」。ボタンの位置、表示枚数、フォーカス復帰を確認。履歴は一覧時も履歴・ファイルを残す。単一画面やスマホに分割操作を足さない。
- Edge 159で[共通契約試験](../../../../40_Develop/design-system-builder/tests/system/official/viewing.system.test.ts)を実行。Edge・Chrome 159のオフライン自動操作で案比較・テーマ比較の一枠だけをオフライン→復旧し、更新の模擬が別タブURLに残らないこと、閲覧のみの別タブを開き元の枠だけ標準に戻せること、ログイン条件、設定取消とフォーカスを確認。
- Edgeで倍率200%・Pan、分布1,000件と単体利用の別タブ条件、製品からの依存関係OBJ-000021複製、選択位置への再移動、絞り込み対象外、更新成功・通信断・回答適用失敗からの再取得を確認。目標の編集で最大化・閉じる・再表示と更新取消後に入力維持。管理権限なし、開発者のログイン・ログアウト、A〜D直接起動のDefaultを確認。
- 1200幅の代表5表示（サマリー、依存関係、トピック、作業ツリー、設定）は全6テーマで共通操作座標が一致。Edgeの390×844でサマリーの判断待ち展開→宿題移動と計画の分割比復帰を各テーマで確認（分割はPC）。390幅およびChromeのブラウザ拡大200%（実効709×401）で上記16表示にページ横溢れなし。
- 独立確認後の再測定：Edgeでサマリーから「閲覧のみ」「オフライン」「状態不明」を製品の別タブへ複製し、元の条件だけを戻しても維持。管理・設定は権限や下書きを複製しない独立した初期例。目標編集時は枠の設定変更を止め、枠の初期化と画面変更の確認を取り消しても入力・元の選択が残った。
- AI選択の実行担当を既定値に戻して未保存1件を作成。枠の「未設定」への変更は再読込を伴うため止める。再読込を伴わない「保存時に競合」（Edge）と「保存結果不明」（Chrome）は適用でき、保存操作後も未保存1件と理由が残った。
- 実機タッチ、全条件の直積、各編集フォームの全出口・全スクロール位置、実サービスでの権限変更と保存結果は未確認。試作はヘッドレスブラウザの模擬操作で、実データ・実Gitは変更しない。以前の版の検証値と混ぜない。

## Workbenchの再照合（trial.22）

[案比較と選定記録](../../../../04_UI/02_Visual_Design.html#trials)が正本。実物はA〜D各1入口。比較条件とモニターを更新した4案の版属性をtrial.22とし、構成の基準はA＝6、B＝8、C＝10、D＝21。旧版の起動先を登録しない。単体表示での新旧確認には作業前の一時コピーを使い、画像・旧資材は納品物に含めない。

Windows、Edge 159のヘッドレス表示、ローカルHTML。サーバー接続・本体の実行なし。以下は観測範囲であり、人による初見評価ではない。

| 確認先 | 結果 |
|---|---|
| [Viewer契約試験](../../../../40_Develop/design-system-builder/tests/system/official/viewing.system.test.ts) | 23画面×7条件。全280枠中161実物・119画面無し。業務5条件で案別の時点・期限の補正を廃止し、判断・宿題・計測・計画・所属・実行一覧とトピックを照合。管理2条件は業務非表示。共通資材のひな型一致、最新履歴と版属性も検査 |
| 実操作と可視範囲 | 標準はWorkから変更と復帰、多件はSummaryの初期表示、大規模はモニターから同一作業を開く。可視文字は画面内のテキスト矩形の左寄り中央に他要素がないものを連結し空白除去後に題名と照合。全文可読や発見率の保証ではない。1440×900と390×844相当で多件・大規模を確認 |
| D・Workの標準 | 1440×900、1200×900、分割・一覧全幅で4表示の内容開始は上端から211px。分割の右詳細は165px。1440分割でボードは変更前251px。列移動は335px／275px。先頭・末尾で片側無効、1440全幅で両方非表示 |
| 名称列と開閉 | 分割で小・中・大は1440で254／313／372px、1200で207／255／303px。日付と本文の開始差0px。日・週、全期間、今日、前後移動、階層⇔日程の個別開閉と一括操作を確認。依存関係は独立 |
| 件数と位置 | 標準44/44、ボード目標7/7、タスク34/34→判断待ち2/34→該当なし0/34。1200でTSK-000185を維持し日程の横559px、ボードの横275px、依存関係の縦148px・120%を往復前後で照合 |
| 狭幅・拡大 | 390で4表示からTSK-000184の詳細へ移り一覧復帰。6テーマで大規模の日程1,046件、ボード1,034件と判断待ち3件。ブラウザ200%（幅705px）で標準4表示の横溢れなし。実機・タッチ・支援技術と全条件での全操作は未確認 |
| 実行モニター | 1440・390で波形と旗の件数を並べ、見出しは別のモニター記号。Dの6テーマで実行中6・判断待ち2を照合。表示は閲覧可能なリポジトリ内の模擬集計で、作業領域個別の状態とは異なる |

### 独立確認での是正

- 独立レビュー：ボード内でカードを選び、別列を見てから階層へ往復したときの再移動を修正。離脱時の選択も記憶。大規模の1200pxでTSK-000185を選択し、横位置0と各列の縦位置（150、0、0、150、0px）を往復前後で照合。
- 文書監査：旧資料への案内と起動モードを修正。作業前と現行のViewerとも初期は案比較、単体表示 → D → Workで標準の階層に到達。
- 不足影響監査：通知タスクの履歴差を是正。標準・実行中の全案でT-192（TSK-000192）は01要再確認、02完了（初期展開）。変更bea9403は01からたどり02には変更を補作しない。
- 追加確認：モニターの案内はテーマ選択と同じ表示規則。1440・390で背景色、文字色、罫線、余白、キーボード表示と展開時の非表示を照合。個別の数字に別の案内は設けない。

## 前回までの試行表示の確認（trial.21時点）

Windows・Edge 159（ヘッドレス、通信なし、file:）。確認時の版は実物の属性の観測値。trial.21から各案の最新版だけを表示する。案ごとの変更履歴は単体末尾、比較根拠と選定は案比較の下。trial.18は一時コピーの版属性を確認したが、長期保全・完全復元は未確認。代用品は登録しない。

| 以前の入口 | 現行の案 | 実物の版 | 画面数 × 共通データセット |
|---|---|---|---:|
| A | A/index.html | trial.6 | 4 × 7 |
| 旧B・進行表・並列作業 | B/index.html | trial.8 | 5 × 7 |
| 旧C・関係地図・焦点移動・判断の書架 | C/index.html | trial.10 | 5 × 7 |
| D・設定／共有環境を含む操作試作 | D/index.html | trial.21 | 9 × 7 |

設定・ユーザー管理・プロフィール・ログインはD案内の操作で確認する。Viewer の固定条件や画面数を増やしていない。[一巡の操作検証と限界](access-review.md)。

- [試行比較](../../../../04_UI/02_Visual_Design.html) は1対象4案。過去の別名11件は案の現行入口への転送のみ。旧条件が現在も成立する保証はなく、過去の観測を再現したとは扱わない。一時チェック画像は一時領域だけに出力。第15回は当時の観察記録のみ。旧版・比較画像は保存対象外。
- [候補の契約試験](../../../../40_Develop/design-system-builder/tests/system/official/viewing.system.test.ts) を実行。汎用例1案、実例4案・6テーマ、メモリ上の追加例5案・7テーマと同一案の更新で操作項目・順序が不変。候補0、独自項目、重複UI-ID、既定テーマの変更、版リスト、壊れた参照を区別。単体の本文、比較枠からの条件継承、2枠・原寸・水平位置の復元、初期化、ひな型とのCSS・JS一致を確認。
- テーマ比較はD・Summary・多件で6枠、RoadmapはDのみ、TopicはA、Action Items・MeetingsはA〜Cで「画面無し」。Dの無効テーマ案内、明示色から初期化後のURLとDefaultを確認。外枠に製品テーマを適用しない。
- DのGraphで「先行・後続をたどる」はTSK-000184と合流元を含む5件。未所属見出しの選択と開閉は独立し、ObjectiveまたはTask・実行制御を表示。単発実行の模擬受付、表示切替、390px相当での詳細表示を確認。
- [共通データの再現条件](../../../../04_UI/02_Visual_Design.html#trials)で、A〜Dの23画面×7条件を直接起動。業務5条件では対象行・時点・所属・状態分布・計測・工数進捗・判断・宿題・コミット・実行モニターを照合。Dだけ判断・宿題の基準を12/23 11時、公開判断をTOPIC-000038、差分共有の期限を12/22と明示して照合。A〜Cの旧表記・観測時点を維持。B・Cの公開判断との件数比較は対象外。Viewerの280枠で実物161件と画面無し119件、別タブの参照先、ひな型の長い名称を確認。
- 管理2条件では業務内容を表示せず、Dのリポジトリ管理で本人確認後の登録3件／0件と切替不可を確認。1440px・390px相当で初回登録→閲覧権限なし→ユーザー管理→初期化を試行。A〜Cは理由の案内まで。実際のアクセス制御の検証ではない。
- 多件の判断8件・対応12件、大規模の別計画1,000件とv1.8の30件、計測前のT-185実行中とOBJ-023の実行待ちを区別した。1440pxと390px相当で各案のWorkからL-1000を選択（以上はA〜Cの表記、Dでは順にTSK-000185・OBJ-000023・TSK-101000）。DのWork複製は発行URLを同じブラウザで再度開いて5条件を確認。初期化はViewer全体なら標準、個別試作内なら指定データでやり直す。
- 実機・他ブラウザ・人の操作評価、正式規則・本体への反映は対象外。

### D案の話題・宿題・会議と空の一覧（trial.16）

- 独立レビュー・文書監査・不足影響監査で、確認状況が宿題完了に隠れること、絞り込み後の詳細消失、引き継ぎ参照の欠落、複数宿題・参加者・登録候補の範囲、確認内容と試験前後差の記載を指摘。最新報告ごとの確認表示、操作後の詳細保持、参照ガード、話題内一覧への移動、候補の整合と文書補正を実施。正式化・準拠・本体の承認とは分ける。
- Edge 159・file:・通信なし。3画面 × 6テーマ × 1440×900／1200×900／390×844 の54条件でテーマと本文表示、主要領域の横溢れなしを確認。幅はブラウザ上で模擬。別にブラウザ200%（705×402 CSS px）で詳細本文167pxを確保し、各見出しから目的位置へ移動。実機・読み上げ・人間の理解度は未確認。
- 多件・設計検索・12月で会議から #02 を開き Yuki が確認。会議へ復帰した左右位置は各124→124px。話題にも反映、#01 は12/18のまま。完了は別操作。390pxでも会議→報告確認→戻る。別タブは検索語・画面・テーマを継承（異なる高さで一覧位置119px）。Summary の依頼分から同じ報告に到達。
- Mio は確認不可、#03 を報告。Yuki は過去の未確認を識別。履歴不明・権限不足、確認直前の版変更、結果不明後の再照会を模擬。未確認のまま会議単独保存、議事録訂正と旧版確認、話題の2件目の宿題追加を実行。部分成功からの再開・実サーバーでの重複拒否は[試験計画](topic-meeting-gap.md)。
- 検索語 zzzzzzz で管理2画面、ファイルツリー、変更一覧・履歴・サブモジュール、Work の4表示、話題・宿題・会議を確認。空表示は各一覧の高さ内で中央揃え。Direct の変更なしは検索不一致と別表示。
- Node 24.19.0。document-model の topic-meeting-record／operations／repository、crdd-server の adapter、workbench-ui の presentation（各 tests/integration/topic-meeting-*.contract.test.ts）。通常権限でリンク作成が拒否されたため、権限を確認し再実行。変更前後とも37件成功。全体 Checker は前後ともエラー1,363・警告2、指摘配列一致。既存不整合があり全体合格ではない。合成例は既存ひな型に見出しと表の一部を追加し、隔離した一時保存先で両文書の作成→全文一致→改訂2更新→全文一致を確認。会議は recorded・未処置0。新しい記録型の構文・権限検査、実記録の移行、外部AIの実接続は未実施。

### D案の管理・ファイル・変更レビュー（trial.15）

対象は[第10回の操作試作](../../../../04_UI/02_Visual_Design.html#trials)と[現行との差](workbench-gap.md#管理filesと変更のレビュー)。Windows・Edge 159ヘッドレス、file:、模擬操作。実データ、APIやGitへの更新なし。画像は確認時だけ一時領域に出力。

| 観点 | 観測した結果 |
|---|---|
| 管理 | Atlas使用中にOrbitの登録詳細を選んでもAtlasのまま。解除確認で小文字のorbitは不可、取消で復帰。Directは削除操作なし、Mainへ改名後も種別付きで管理の直下。モニターの表示名もMain。実行中のdocs-revは削除不可、停止中の調査メモは完全一致で削除。作成したIsolationを使用中に削除すると未選択。 |
| Files | 実文書で99_Roadmap/02_Changes.mdのCHG-000083参照、UC-000023のREQ-000011・021分析と変更記録の明示アンカーを照合。試作は同じ相対パスの模擬抜粋。変更記録と重複見出しへ移動、戻る・進む、差分から同じ分離環境の原文に復帰。1440×900で本文463pxを差分往復と別タブに引き継ぎ、片方だけを先頭へ戻せた。リンク切れと読取不可は別表示。 |
| 手元・履歴 | 標準は上下に同名パス。下3件を選んで上9件のCommitを展開、Stage後の再確認を経て模擬確定。多件は上105、下112。1440×900で各一覧296px、片方を閉じて592px。下600pxの位置を入力展開後も維持。履歴10件中3件で一部と右上詳細を閉じ、入力欄なし。標準の通知はsrc/notify/label.ts、計測はsrc/diff/timing.ts、実行中は通知1件のみ。共通分とD固有の拡張を分けて照合。 |
| 版と失敗 | v2.4.1への変更後も親c42a91e、子b7f9ae2。Push結果不明→照会後も未確認・再送不可、Pull拒否→照会→再試行、Merge方向交換→競合24件で上下段に各178px。別途Pullの2件で再取得→Stage→完了。読取専用でPush非表示。 |
| 幅・操作 | Deep Lagoonの1440／1200×900・390×844で4領域と履歴・子一覧の初期表示を確認。390で差分から下段500pxに復帰。1200でFilesと変更一覧を6テーマで表示。200%拡大（705×402、倍率2）で一覧に切替、上下は各49pxと狭い。下矢印のファイル選択を確認。スマホ実機・全組合せ・全操作のキーボード完遂は未確認。 |

**HTMLの技術検証**　ブラウザ内の模擬HTTP応答では実際の02から相対CSS・JS・JPEG・WOFF2を取得し、フォント読込と4枠の生成を確認。実サーバーの試験ではない。別途、スクリプトだけ許可した隔離枠は内部描画を確認できず、権限継承・別タブ・外部通信遮断を含め成立未確認。現行のファイル取得はJSONのみ。任意のHTMLは実行せず原文に戻す。将来は作業領域・版を固定した認可付き資産取得、別オリジン、通信・親操作・新規タブの制約と別タブでの再認可が必要。file:のViewer直接起動とは別判定。

**制約**　図は例示した直列の図のみ、差分・履歴・タグ解決・競合・外部修正・連携・送受信は例示データ。別タブはEdgeの同一ファイルの一時受渡しに依存し、再読込や別ブラウザを保証しない。別WorkspaceでのWorkやSummary本体は比較範囲外。人間レビュー、正式な上流是正、実装判断は未了。

**検査範囲**　Viewer契約試験は変更前後とも合格。全体Checkerは作業途中の測定でエラー1,365件・警告2件。Graphの既存2リンクを通常の相対パスと起動条件に分けた後、エラー1,363件・警告2件で不合格。残る指摘は分析・仕様・品質・構成等で、今回の変更パスへの指摘なし。着手前の全体値は未取得で、新規の未追跡資産までGit基準の検査で網羅したとは扱わない。

以下は変更前の検証記録。

## 操作環境の候補と試行の移管

[現行の分析とベース設計](../../../../04_UI/01_User_Interface.md#environments)は候補。新体系による製品設計と、正式規則・検査・後続工程の切替は別の判断。

| 確認 | 結果と限界 |
|---|---|
| 上流入力 | 承認された7種768件と分析パス・対象リンクの集合が一致。UXの経路指定を段階別に展開し、索引287場面と照合。UCの組・主体・方式・対象操作を確認し、情報型からの3,170関係を項目・用途・操作・条件込みで照合。無指定や対象外から経路を増やしていない |
| 操作環境 | 画面92、単体3、運用21の計116場面を3定義に一度ずつ対応。各定義の情報型・関連性と当該経路の集合を照合。旧分析は同番号で結論を継承せず履歴化 |
| 試行 | Windows・Chrome 159.0.8154.112、オフライン直接起動。移管・資産改名後に3案の操作、場面・版・テーマ・単体・倍率、旧入口の転送を再確認。移管前の1440幅・390幅・差分・6テーマの画像と一致。実機、Edge、全操作条件の実証、人の選定は未了 |
| ブランド | Git上の2画像は改名前と同じ内容。公開経路は不変。通常管理2構成、CLI起動3構成、内部パス拒否の6試験成功 |
| 既存検査 | 新体系直置きで全体Checkerは18件から1,365件へ。UC・IA件数不足2件は解消。旧分析書式・チェックリスト1,318件、定義書式・版・チェックリスト23件、対応・台帳2件、仕様との版照合1件、基本設計5件が増加。旧検査を緩めず新体系での検査と分離。正式な受入・移行は未成立 |

## UI工程への先行移管｜trial.8・未選定

[UIの閲覧入口](../../../../04_UI/02_Visual_Design.html)と共通資材（`04_UI/Assets/Viewer/`）、[試行と比較記録](../../../../04_UI/02_Visual_Design.html#trials)を移管。この時点では採番前。リンクは後続の操作環境別の配置を指す。

- Windows・Chrome 159.0.8154.112、オフライン直接起動。移管前後で3案比較（1440幅・390幅の模擬表示）、差分、6テーマ比較の画像4組がそれぞれ一致。案・版・場面の切替、非対応時の表示と復帰、旧入口からの転送、説明への往復を確認。Edge・実機は今回未確認。
- 移管対象とレビュー資料、UI台帳、変更記録の案内部分の相対参照を大小文字込みで照合。全体Checkerの指摘は移管前後で同一（既存エラー16・警告2）。新体系の受入検査や設計の採用判断は含まない。

## 移管前の試行の統合閲覧｜2026-12-22

[現行の操作比較](../../../../04_UI/02_Visual_Design.html)は未選定。下記の旧検証と分ける。製品の採否・旧契約の移行・全体品質の証明ではない。

| 確認対象 | 結果 |
|---|---|
| Windows・Chrome 159.0.8154.112、直接起動・オフライン | 1440幅で3案を操作し、作業への切替、T-184・差分の初期表示と同じファイル名を確認。場面、全6テーマ、2枠、版、単体の切替、旧版の非対応枠と静止例を確認。trial.7の単発T-203とtrial.8のT-184を分離。単体のA・差分をtrial.6で保持し、非対応表示からtrial.8で復帰 |
| 表示条件 | 390幅の模擬表示、1440幅の50%と内部幅720の区別、任意83%・初期化を確認。実機・全組合せ・初見評価は未確認 |
| 配布 | ひな型23ファイル・4,400,268バイト、技術見本24ファイル・4,411,679バイト（容量はZIP）。別パス展開で内容一致、Board → 試行 → Board → Docs を確認。閲覧資材4ファイルは両者と試行で同一。レビュー領域のHTML相対参照331件の存在を確認 |
| 既存検査 | UI文書モデル・報告と配信・倍率の契約試験25件成功。全体Checkerは変更前22件から比較記録のリンク4件が解消し18件（エラー16・警告2）。既存の構成・品質・UI／仕様連携等の残件は今回の対象外 |
| 未確認 | Edge 159.0.4402.72は自動確認の開始前に終了。前版の結果を転用しない。試行索引の自動生成・正式検査、全履歴の資材復元は未実施 |

## G3の再検討｜方向確認と製品選定を分ける

正式規則には有力な視覚方向と実表示を比べる原則がある。一方、従来の候補はBの変更を局所原因に絞り、Cの起点が違っても全体の移動・表現を問わなかった。試行でも共通枠と一つの遅延調査を先に固定し、固定欄と案件ノートの便益だけで代替案として扱った。

第2回の進行表・関係地図は一機能として追加でき、その外側の仕事を比較できなかった。代表場面の先決めも一因の可能性がある。今回の[第3回](../../../../04_UI/02_Visual_Design.html#trials)では領域をまたぐ操作体系と表現原則を先に導出し、別の仕事でも差が残るかを見直した。探索と原因検証を分ける。実操作前のBは仮説であり、初期表示だけで改善と判定しない。全観点の変更・全組合せ・別環境の強制は費用に対して独立性を保証しないため求めない。初期試作だけの記録でG3通過を表示した場合や、旧版の操作結果を流用した場合は差し戻す。新たな工程・台帳・検査実装は設けない。

## 何が変わるか

対象は [現行規則](../../../../25_UI.md) とその利用先。正式化時は旧版からの参照、移行先、未対応を照合してから切り替える。現行の可読性・コントラスト・拡大・操作対象・キーボード・支援技術・動きの軽減・内容増加の基準は緩和しない。

|現行の入口・検査|候補での所有者・保持する証拠|切替時の反証試験|
|---|---|---|
|UC・IAの分析、旧01とUI定義|承認版の7種別Analysis、条件を参照する各定義 → 01。旧UIの意味と新しい操作環境の対応は移行判断後|主体・操作・組・方式・区分・段階の一つを落として検出。未決、対象外の理由なし、範囲外も検出|
|旧02領域・03操作状態・04視覚、Details/01_UI_Detail.md、G1|UIの10章と個別定義、共通設計。全候補の入口・正常／分岐／失敗／回復／復帰を確認。長い履歴の検索・順・継続・分割・遅延表示、取得上限と部分失敗等のSPEC引渡しを維持|抜けた候補や無制限描画を代表画面一枚で合格にしない|
|G2 Hero選定、G3 同じHeroの複数表示|G2は共通課題の仮置きと人の確認。G3は全体構想の同等性・独立性・視覚探索を照合し代表場面を再選定。人が偏り・反証を確認。Heroは一場面。異なる実表示2案以上を下限に、A/B/Cの仮説・利害と同条件の証拠を残す|同じ構成の色替え、模擬未申告、異なる開始状態、一案だけを検出・差戻し|
|G4 人間判断、G5 別画面への展開と昇格|選定版・理由・再探索条件は比較記録。統合版は再選定。別場面での成立と部品の採否・共用実績を区別|AI推奨だけ、未検証の統合、単一利用＝共通性実証を拒否|
|Details/Areas/.../screen.md、部品・部分、Details/Visual/visual_baseline.md・Hero見本|個別画面は仕様＋見本の単一HTML、コマンドはMarkdown、独立部品・パターンは共通HTML、局所構造は親内キー。02は実画面から参照を集める。共通設計は逆参照なし|旧リンク、親子・版・根拠欠落、二重定義、未採用案混入、参照切れ、見本と説明の不一致|
|旧05、後続工程・品質保証|存廃は保留。操作・結果・制限・例外・復帰の対応と検証義務を維持。01には対応の正本から投影|見本や選定だけでReady、承認、移行にしない|

[旧チェック表](../../../../template/04_UI/Details/01_UI_Detail.md)は移行確認まで保持する。G1の証拠はUI定義、G2〜4は02の比較・選定記録、G5の実施結果は個別・共通定義に置き、UI第10章で各段階を判定し01へ投影。G5未測定はOPENで、詳細完了・通常引渡し不可。

正式化前の変更先（40_Develop配下）。今回は正式な検査を変更しない。

- document-model/src/ui/validation.ts:282–292、338–339 の固定チェック文言と解析器、現行ひな型・記入済みチェック欄・契約試験を同じ単位で移す。旧版用の検査まで削除しない。
- checker/src/repository/ui.ts:94・180・208・326・349 の探索・分析網羅・台帳照合と spec.ts:468 の旧画面参照を改める。生成時は承認範囲＋定義から上流別に逆引き、対象外等は分析の処置から01へ。02では採用一覧の投影差と、比較・選定記録の正本および変更履歴が再生成で失われていないことを別々に検査する。意味・成立性・人の決定は監査で照合する。
- HTMLの構造・参照・相対配置・キーとトークンを正式検査へ追加する。試行案、採用対象、ひな型と架空例を区別する。今回の見本は手作りの小規模投影で、正式索引生成器ではない。

## 閲覧画面と同梱資材

実画面の比較は同じChromeで変更前と改訂案を撮影。見本では先頭の実物の上端がPCでBoard 419→236、Docs 290→224、狭幅でBoard 623→397、Docs 693→410 CSS px。外枠の重複見出しを除き、説明は狭幅で実物の後へ移した。

|配布物|旧ZIP → 今回（バイト）|増分|
|---|---:|---:|
|汎用ひな型|33,878 → 4,391,421|4,357,543|
|技術見本|24,773 → 4,403,202|4,378,429|

- [Google Fonts 配布元](https://github.com/google/fonts/tree/main/ofl/notosansjp)の Noto Sans JP 2.004-H2。可変TTF 9,589,900バイトをFontTools 4.69.1で分割・文字削減せずWOFF2に変換。4,349,896バイト。再読込して文字対応16,732、グリフ順17,936、ウェイト軸100〜900の一致を確認。髙・﨑・𠮷を含む。汉语・한국어・🚀などの収録は前提にしない。全言語・異体字の網羅ではない。
- 各ZIPに[フォントと著作権・OFL全文](../../../../04_UI/Definitions/UI-000024/Assets/Fonts/Noto_Sans_JP/OFL.txt)を同梱。圧縮データ部はフォント4,351,150、OFL 1,959バイト。追加の分割・サブセット比較は未実施。新たな製品名を都度選別せず、日英同一書体を1本で配る案を推奨。
- 見本だけに[CRDD公式400px原本](../../../../04_UI/Definitions/UI-000024/Assets/Logos/crdd-small.jpg)を同梱。縦横比を保ち36px／狭幅29px。候補名のPNGではない。[商標条件](../../../../TRADEMARK.md)と当時の同梱案内を参照。別製品への転用は前提にしない。[Workbench基準](../../../../04_UI/Details/Visual/workbench-hero/visual-baseline.md)の512px原本指定は変更なし。

## 見本の確認手順と結果

G2・G3ひな型更新後のZIPは直前比484バイト増。23ファイルの内容を作業元と照合。以下は閲覧版の検証記録であり、今回の再試験ではない。

対象：閲覧ひな型と架空例 demo.3。Windows、Node 24.19.0、Chrome 159.0.8154.112・Edge 159.0.4402.72（ヘッドレス）。当時のZIPを別パス（空白あり）に展開し、ブラウザのネットワークをオフラインにして file:// で直接起動。ローカルファイル保護の緩和なし。模擬データのみ。両ブラウザで両ZIPの初期表示・比較切替を確認し、以下の詳細操作はChromeで確認した。

- 1440×900／390×844相当：Board・Docs・全テーマ比較のページ横溢れなし。新規プロファイルで日本語見出し、英字タイトル、選択欄の描画フォントは両ブラウザとも Noto Sans JP Thin（ブラウザのファミリー報告名、カスタム書体。外枠は400〜700指定）。実機ではない。
- 見本の複製で画像・フォント欠落と長い日英混在対象名を試した。破損画像なし、省略名の展開可、端末の Noto Sans JP（非カスタム）。見本上端は同位置。端末側にもNotoがない場合、読み込み途中の瞬間的な変位は未測定。
- 見本のBoardとDocsでキーボードから倍率変更、Pan、矢印64px、Esc、DocsからTab・Enterで単体へ。通常とブラウザ200%で確認。月浦を選択してDarkに変更しても外枠の背景は変わらず、別タブのURLに選択を保持。全テーマ4枠の初期選択は月浦。一枠だけ灯島に変えてもDocsへの復帰時は月浦、Resetで汐見岬に戻る。見本内の別画面への遷移は外枠の定義先を変更しない。

|確認手順・期待|実測・判定|
|---|---|
|汎用ひな型だけを展開|画面・部品・パターンを表示。画面の開閉操作と状態切替、未知のテーマから既定への復帰を確認。合格|
|両ZIPでBoardを操作|画面・共通設計、機能領域・画面別の切替、密度の変更、200%でドラッグ、解除、全体表示、検索0件と初期化を確認。合格|
|全テーマを同時比較|ひな型はLight / Night / Sand / Slateの空状態、架空例はWhite / Dark / Clay / Irisの欠測。各4枠で内部幅720px・同一状態・異なる背景色を確認。合格|
|02の一覧で表示を切替、IDで絞る|4見本がDarkへ。SCR-900002で1件。初期化で戻る。合格|
|共通設計と Assets だけを別配置。実画面なしで開く|目次・基礎・指針・テーマ・ボタン・一覧と詳細を直接表示。1440幅でページ横溢れなし。合格|
|SCR-900001の説明と見本で1440×900を50%にし月浦を選択|見かけ720×450、描画幅1440、位置ずれなく選択。描画幅720指定は内部幅720。150%で移動し横位置108px、100%復帰。合格|
|テーマ比較・初期化・別タブ|WhiteとDarkを横並び。初期化後の再指定で実クリックから別タブへ。Darkと長文を保持。合格|
|単体表示で月浦→記録→一覧|地点、Dark、長文、欠測を継承、再読込でURL条件を再現。枠・再帰なし。URL外の一時操作や移動量は永続化しない。合格|
|狭幅・長文・欠測・フォーカス|390×844相当で4対象にページ横溢れなし、最初のTabに3pxの輪郭。無効時の強調を修正し、White・Dark × 標準・輪郭の4条件で破線・ホバー強調なし・クリックで確定しないことと、通常の確定を再確認。代表条件で合格|
|ブラウザ倍率200%を別に確認|既定倍率を変えた専用プロファイルで内幅1514→757、画素比1→2。02・Docs・全テーマ比較でページ横溢れなし。合格|

利用者によるEdgeの別配置・BoardとDocsの描画確認は前版の記録。全操作や今回の版の確認とはしない。今回未確認：Edgeの詳細操作、他ブラウザ、実機、全画面キー、読み上げ、全状態・全倍率の組合せ、実利用者の初見と好み。埋込み不能時は説明・単体リンクのみで、一覧・比較の合格にはしない。対象ブラウザの保証・製品選定には追加確認が必要。

[補助検証](../../../../06_Architecture/Details/visual-preview/01_Architecture.md)の startVisualPreview は指定ルートをローカル配信、verifyBrowserZoom は対象文書を配信してブラウザ倍率を測定、verifyLocalWebApplicationVisual は稼働中のローカルWeb用。旧Visualの既定パスに依存せず単体表示に限る。配信の frame-ancestors 'none' と connect-src 'none' を維持する。今回はHTTP経由の見本測定なし。

## 検査と判断

- 再実行した既存契約試験（正式実装は今回も変更なし）：文書モデルUI単体・Checker UI報告・visual-previewの倍率と配信、計25/25成功。新形式の正式受入は未実装。
- 見本の局所検査：見本24ファイル・ひな型23ファイルで展開後の内容一致、双方の閲覧用CSS・JSの同一性とひな型HTMLの参照先を検査。架空例9 HTMLの版・見出し、親内ID、定義パス、相対参照96件、CSS変数参照21種、宣言ブロック内の重複、共通側からの実画面参照を点検。意味の検証や正式な構文解析の代替ではない。
- 全体Checkerの基準はエラー16・警告2（基本設計、品質、UI・SPECの網羅、実装・試験登録）。今回も16件・2件、レビュー領域の指摘なし。ZIP内の相対参照はひな型52件・見本97件で大小文字も一致。
- ①時点の判断は、規則・ひな型の方向と静的見本をレビューし、製品試行に進むか。[レビュー後の製品試行](../../../../04_UI/02_Visual_Design.html#trials)の結果は別に扱う。正式化には移行対応、正式検査と旧05の扱いが別に必要。製品の選定・リリース範囲・外部利用は未承認。

## 視覚基準の検査を切り替える条件

**旧2件は残す。** [共通視覚基準](../../../../04_UI/Details/Visual/visual_baseline.md)は旧契約とその未確認事項、[Workbench視覚基準](../../../../04_UI/Details/Visual/workbench-hero/visual-baseline.md)は旧製品の適用範囲・判断・当時の検証をたどるために必要。新しい設計値や選定結果はここへ二重記入しない。今回は正式規則、配布ひな型、文書モデル、Checker、既存試験を変更していない。

### 現行の検査で分かること

| 対象 | 実際の検査と限界 |
|---|---|
| [探索と検査](../../../../40_Develop/checker/src/repository/ui.ts) | 公式モードかつUI台帳ありの場合、[共通基準ひな型](../../../../template/04_UI/Details/Visual/visual_baseline.md)と[部品ひな型](../../../../template/04_UI/Details/Components/CMP-XXXXXX/component.md)は必須。製品側は固定位置の共通基準と Details/Components/CMP-XXXXXX/component.md（実番号）が存在するときに確認する。未作成や深い子を一律の欠落にはしない。Workbench固有版はこの読取りの対象外。診断が出ないことは廃止可能の根拠にならない。 |
| [文書の読取り](../../../../40_Develop/document-model/src/ui/parse.ts)・[検査項目](../../../../40_Develop/document-model/src/ui/validation.ts) | 共通26項目、部品8項目の固定文言・並びと記入形式を確認。旧部品の先頭は複数画面・領域の反復を求めるが、実際の利用数や実測の正しさを検査しているわけではない。代表画面選定から展開までの判断は[詳細ひな型](../../../../template/04_UI/Details/01_UI_Detail.md)にもある。 |
| 契約試験 | [文書モデル](../../../../40_Develop/document-model/tests/unit/ui/validation.contract.test.ts)は未評価と評価済み、部分読取りと診断を区別。[統合試験](../../../../40_Develop/checker/tests/integration/crdd-check.contract.test.ts)は通常本文の一度の読取り・不在・対象外・祖先のリンクをたどらない境界、[報告試験](../../../../40_Develop/checker/tests/unit/report/ui.contract.test.ts)は診断コードの対応を扱う。今回はこれらを読んで照合し、統合試験全体の再実行はしていない。 |

### 新体系の判定例と局所検証

Windows、Node.js 24.19.0で専用試験11件が成立。原本は読み取りのみとし、反例はメモリ上の複製で一条件ずつ変更した。以下は検査方法の確認で、製品の実測や新しい正式検査の合格ではない。

| 入力 | 確認結果・再確認方法 |
|---|---|
| 旧ひな型2件と旧共通基準、部品の記入例 | 現行の文書モデルにひな型と記入済みを別々に渡して受理。ひな型を記入済みとして渡すと不備。評価欄を1項目ずつ除いた34例も全て検出。 |
| [改定ひな型](template/04_UI/Definitions/UI-XXXXXX/ui_definition.md)・[操作環境3件](../../../../04_UI/01_User_Interface.md#environments) | G1〜G5はすべて未完了（OPEN）。G3行の欠落、G4だけの合格への変化を検出。[比較記録](template/04_UI/02_Visual_Design.html#trials)の代表場面再選定・条件別測定・人の選定・展開、[部品](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md)・[パターン](template/04_UI/Definitions/CMP-XXXXXX/component_definition.md)の責務・例外・適用限界・確認欄も照合。 |
| [共通設計案 ds.1](../../../../04_UI/Design_System/Products/Workbench/Guidelines/index.html)と文字の設計値 | 入口・使用指針・文字設計の版、節と局所キー、未確認表示、公式画像の参照と代替名、文字7段階を確認。各HTMLの欠落・版違い・確認欄消失・キー重複・試行への逆参照、補助文字の9px化、本文の指定消失、製品用CSSへの書体登録混入を検出。 |
| 設計・試行・評価の情報を取り出したと仮定した合成例 | 旧26＋8項目に対応する検査単位の欠落・重複を各34例で検出。部品・パターンとも独立理由のある単一利用を登録でき、製品採用には別の判断を要求。共通利用は同じ利用先の重複や旧版混入を拒否し、同版の独立した2利用先で確認した例は受理。未完了は記録できるが通常引き渡し不可。ほか23反例で、案が一つ、比較条件不一致、旧版・別テーマ・別表示条件の結果流用、画像だけ、実ブラウザ200%を狭幅で代替、400%の欠落、境界一致点の欠落、技術的不適合の合格扱い、人の判断なし、同じ場面だけでの展開完了等を検出。 |

### 正式切替までの残件

1. [現行規則](../../../../25_UI.md)の反復・代表画面の条件と[改定案](25_UI.md)の差を人が判断する。反復の確認は独立登録から共通利用の主張へ移し、採用とは別に、各利用先の責務・意味・独立性と適用限界を照合する。代表場面は全体構想から選び直し、別場面への展開後に再評価する。
2. 旧34項目と詳細のG1〜G5を、対象版ごとにUI定義・試行・共通設計・個別設計・検証結果へ対応付ける。合成例で扱った判断を実際のMarkdown・HTMLから読み取る正式な経路は未実装。実物から適用条件、版・テーマ・状態、測定値、例外、決定者、未確認の担当・影響・戻り条件まで再構成し、対象外と欠落を区別できることを確認する。
3. ひな型・読取り・検査・報告・契約試験を同じ対象版で切り替える。旧版も検査でき、誤った版の混在・欠落・重複・未評価の合格を実ファイルから報告まで検出し、読取り境界と本文を含めない診断を保つ。旧参照元からの逆引き・当時版の復元と切戻しを確認してから廃止を再判断する。
