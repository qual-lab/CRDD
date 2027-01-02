# Design System Builderで視覚設計を生成する

状態: 現行の操作手順
担当責任者: Qual-Lab
最終更新日: 2027-01-02

部品・ブランド・画面の定義（`04_UI/Definitions/`）から、値・描画・閲覧画面を`04_UI/Design_System/`へ生成する手順を示す。
定義の書き方と責務の範囲は[設計書](../06_Architecture/Details/design-system-builder/01_Architecture.md)を正本とする。
この手順は、道具の操作だけを示す。
設計の規定・ひな型・定義の採否は、[CHG-000083](../99_Roadmap/Changes/CHG-000083/change.md)で人が判断する。

## 準備

生成する場合だけ、依存を導入する。
生成済みの画面を見るだけなら、導入は不要である。

CRDDのリポジトリでは次を実行する。

```powershell
npm --prefix 40_Develop/design-system-builder ci --omit=dev --install-links=false
```

CRDDを取り込んだリポジトリでは次を実行する。

```powershell
npm --prefix 00_CRDD/40_Develop/design-system-builder ci --omit=dev --install-links=false
```

## 生成

| 場所 | 命令 |
|---|---|
| CRDDのリポジトリ | `node template/tools/crdd-design-system-builder.ts build` |
| 取り込んだリポジトリ | `node 00_CRDD/template/tools/crdd-design-system-builder.ts build` |

- 起動した場所のリポジトリを対象にする。
  別の場所から実行する場合は`--root <対象>`を付ける。
- 一つの製品だけを作り直す場合は`--ui <UI-ID>`を付ける。
  共通の閲覧画面も、いまのBuilderで作り直す。
  画面の定義を消した後や、所属を変えた後、Builder を更新した後は、付けずに全体を作り直す。
- 失敗すると終了値1で停止し、対象のIDと原因、前回の出力がどうなったかを示す。
- 子プロセスの終わりを確かめられないときは、作業領域を消さずに所在と理由を示す。
  動いているかは「残った作業領域を調べる」の命令で確かめる。
- 「メモリの上限に達した」と出たら、環境変数 `NODE_OPTIONS` に `--max-old-space-size=<MB>` を指定して上限を増やす。
  指定しないときの上限は2,048MBである。
- 「描画の束と二重に取り込む」と出たら、示されたファイルを画面の側から直接読み込んでいる。
  部品か、公開の入口（`@crdd/design/…`）からの参照に直す。
- 同じ出力先を別の生成が先に更新していたら、差し替えずに止まる。
  もう一度実行する。
- Ctrl+Cで中止すると、子プロセスの終わりを待って後始末し、終了値130で終わる。
- `04_UI/Design_System/`は生成物だけを置く場所である。
  手で変更せず、定義を直して作り直す。

### 前回の出力を戻す

差し替えの途中で止まり、`04_UI/Design_System/`がなくなることがある。
次の生成は始まる前に止まり、退避した旧版の場所を示す。

1. ほかの生成が動いていないことを確かめる。
2. 示された`Design_System.previous-…`（複数あれば、最も新しいと示されたもの）の名前を、`Design_System`に戻す。
3. もう一度、生成する。

旧版が要らなければ、退避したフォルダーを消してから生成する。

`04_UI/Design_System/`があるのに`Design_System.previous-…`も残っているのは、差し替えた後に消せなかった旧版である。
生成は成立しているため、公開先の中身を確かめてから消してよい。

### 残った作業領域を調べる

強制終了などで残った領域を、使用中・回収可能・復旧用・不明に分けて一覧にする。
一覧を示すだけで、削除はしない。
旧版は、既定の出力先の隣だけを見る。`--out`で別の場所へ生成したときは、その隣を自分で確かめる。

```powershell
npm --prefix 40_Develop/design-system-builder run areas
```

消してよいのは、回収可能と、中身を確かめて不要と分かった不明だけである。
使用中は消さない。
復旧用は、前の節に従って戻すか、不要と確かめるまで消さない。

## 閲覧

`04_UI/02_Visual_Design.html`をブラウザーで開く。
通信とNode.jsは要らない。
`04_UI/02_Visual_Design.html`と`04_UI/Design_System/`を同じ配置で写せば、別の場所でも閲覧できる。

`file:`を開けない環境では、[Visual Previewの設計書](../06_Architecture/Details/visual-preview/01_Architecture.md)が示すlocalhostの配信を使う。

## 部品の構造を問い合わせる

画面を生成せずに、部品の構造・公開属性・値・参照の経路をJSONで得る。

```powershell
node template/tools/crdd-design-system-builder.ts describe --ui UI-000021 Button.Primary
```

IDを渡すと、公開入力・構成・使う部品・使われる先と、画面までの経路、変えたときの影響先を得る。
計算は実行せず、識別子だけを返す。
どちらも描画と見本を読まないため、見本を書く前の部品にも使える。

```powershell
node template/tools/crdd-design-system-builder.ts describe --ui UI-000021 UDC-000006
```

`describe`は、いまの構造、解決後の値、継承と参照の経路、ブランド・テーマ・条件による差、影響先を確かめる道具である。
定義言語でできること、値の書き方、適用例は答えない。
それらは、次の節の場所で確かめる。

<a id="find-existing-means"></a>

## 既存の表現手段を探す

新しい部品や独自の実装を作る前、機能が足りないと判断する前に、知りたいことに合う場所だけを読む。
いつ探し、何を選ぶかは、UI工程の規則に従う。
CRDDを取り込んだリポジトリでは、`40_Develop/`・`06_Architecture/`・`template/tools/`の前に`00_CRDD/`を付ける。
共通の部品と値が`00_CRDD/04_UI/Definitions/`にある場合は、そちらも探す。

| 知りたいこと | 見る場所 |
|---|---|
| 使える部品・Variant・ブランド・テーマの名前 | `describe --ui <UI-ID>`（部品もIDも付けない） |
| 部品の目的、責務、使い分け、保証 | `04_UI/Definitions/<ID>/component_definition.md` |
| Variant、属性、構成の実際の書き方 | 同じフォルダーの`definition.ts` |
| 適用例、状態、組み合わせ | 同じフォルダーの`Samples/sample.json`と、閲覧画面 |
| 既にある共通の値と、テーマごとの色 | 共通のUIの`Tokens/semantic-base.tokens.json`と`Brands/<ブランド>/Themes/`、製品のUIの`Tokens/`と`Brands/`（ある場合）。重なる順は設計書の[値の優先順位](../06_Architecture/Details/design-system-builder/01_Architecture.md#値の優先順位) |
| 属性の意味、選べる値、利用側が`appearance`で渡せる値の形（0・なし・単位） | `40_Develop/design-system-builder/src/contracts/style-properties.ts`の属性の一覧と`inputRules` |
| 定義の`styles`に書ける値（直接の値、参照、式）。置いた部品の初期値も同じ | 同じファイルの`literal`・`declared`と、設計書の[初期値と配置で決める値](../06_Architecture/Details/design-system-builder/01_Architecture.md#初期値と配置で決める値) |
| 値の型ごとの書き方 | 同じフォルダーの`token-types.ts` |
| 色の参照と式 | 同じフォルダーの`color.ts` |
| 属性の継承、初期値、公開の範囲 | 同じフォルダーの`attributes.ts`と、設計書の[初期値と配置で決める値](../06_Architecture/Details/design-system-builder/01_Architecture.md#初期値と配置で決める値) |
| 利用側が渡す`appearance`の検証と、状態別の値の選び方 | 同じフォルダーの`evaluate.ts` |
| 入力の型の書き方、ほかの部品の型の参照 | 同じフォルダーの`shape.ts` |
| 最小の描画要素の役割、公開入力、通知 | 同じフォルダーの`built-in.ts` |
| 配置、差し込み、条件、繰り返し | 同じフォルダーの`composition.ts`と、設計書の[構成](../06_Architecture/Details/design-system-builder/01_Architecture.md#構成) |
| 値・見た目・配置・処理・通知の書き分け | 同じフォルダーの`authoring.ts`と、設計書の[5つの概念](../06_Architecture/Details/design-system-builder/01_Architecture.md#5つの概念) |
| 契約だけで決まらない描き方 | `40_Develop/design-system-builder/src/renderers/web/` |

属性や機能の名前が分かったら、実際に使っている定義を探す。
次は、`WidthBasis`を使う定義を探す例である。

```powershell
git grep -n "WidthBasis" -- "04_UI/Definitions/*/definition.ts"
```

CRDDをサブモジュールで取り込んだ場合、上の命令はその中を探さない。
共通の部品の定義は、次で探す。

```powershell
git -C 00_CRDD grep -n "WidthBasis" -- "04_UI/Definitions/*/definition.ts"
```

生成が止まったときや、指定が効かないときは、次の順で確かめる。

1. 示された所有者と場所で、名前、書く場所、値の形を契約と照らす。
2. `describe`に部品のVariantを渡し、`attributes`で、利用側へ公開しているかを見る。
   `uses`の`assigned`にある経路は、部品がその場で決めるため、利用側から直には変えられない。
   その場合は、`definition.ts`で何から決めているかを見て、元の公開入力か、別の公開属性で変えられないかを確かめる。
3. 同じ属性を使う定義と見本を見る。
4. それでも決まらなければ、`.crdd-tmp/tmp/`の下に作業用のフォルダーを作り、最小の定義で生成して確かめる。
   その中の`04_UI/Definitions/`に、共通のUIと、それに所属する部品をまとめて写す。
   共通のUIの見本と案内も部品を使うため、一部だけを写すと止まる。
   製品固有の部品を確かめるときは、共通のUIを継承する最小の製品のUIと、その部品、それが使う製品固有の部品を足す。
   必要なファイルは、設計書の[定義側の契約](../06_Architecture/Details/design-system-builder/01_Architecture.md#定義側の契約最小の構成)に示す。
   `build --root <作業用のフォルダー>`で生成し、確かめた後にフォルダーを消す。
   所属先、継承元、使う部品、リンク先がないという誤りは、まず写し漏れを疑う。

`describe`の「部品・Variant がない」は、その名前がないことだけを示す。
機能がないことの根拠にしない。

## 利用関係を確かめる

使う部品と使われる先は、定義から毎回作る。
現在の関係は、閲覧画面の「構成と利用関係」か、上の`describe`で確かめる。
部品を変えるときは、`reaches`が示す影響先を確かめ、理由・影響・確認結果をCHGに残す。
過去の定義との差はGit、版は各定義書の改訂履歴で確かめる。

## 画面遷移と確認・通知を確かめる

閲覧画面の「Screen Design」で、UIの「画面遷移と確認・通知」を開く。
図と一覧は`definition.ts`から毎回作る。
図だけを直すことはできない。

| 見る所 | 分かること |
|---|---|
| 表示幅の切替 | 広い幅と狭い幅で違う段と、一段戻る操作 |
| 場面を選ぶ | その場面から出る移動、操作、条件と、実際の見本 |
| 移動の区分 | 定義から確定したもの、条件による候補、続きを外が決めるもの |
| 未解決 | 着く先の定義がない入口と、定義だけでは決まらない経路。場所と理由が付く。「追いきれない」とあれば、その画面の図は一部である |
| 確認・通知の一覧 | 種類ごとの文、使う部品、応答、見せる場所、順と時間 |

画面ごとの抽出の時間、調べた状態の数、打ち切った理由は、次で表にできる。
画面を足したときや、生成が遅くなったときに、どの画面が原因かを調べるのに使う。

```powershell
npm --prefix 40_Develop/design-system-builder run flow -- UI-000021
```

確認・通知を足すときは、出す画面の`definition.ts`の`messages`へ書き、定義書にK番号と出す理由を書く。
書き方は[設計書](../06_Architecture/Details/design-system-builder/01_Architecture.md#確認と通知message)に従う。

## 定義を足す

| 足すもの | 作業 |
|---|---|
| 共通部品（CMP）・製品固有の部品（UDC）・画面（SCR） | IDのフォルダーに、定義書・`definition.ts`・`Samples/sample.json`を置く。Builderと一覧は変えない |
| ブランド・テーマ | 所有するUIの`Brands/<ブランド>/`へ足す |
| 製品 | 新しいUIのフォルダーに`definition.ts`を置き、受け継ぐUIを`inherits`に書く |
| 試行 | 所有するUIの`Trials/`へ置き、`trials.json`へ登録する |

共通のUIは、受け継ぐ製品のUI・部品・画面を参照できない。
誤りは、参照した場所と参照先を示して停止する。

部品と画面を足して確かめるまでの順は次のとおり。

1. [既存の表現手段](#find-existing-means)を探し、影響先を`describe`で確かめる。
2. 同じ種類のフォルダーを写し、IDと技術キーを付ける。
   写すファイルは、[定義側の契約](../06_Architecture/Details/design-system-builder/01_Architecture.md#定義側の契約最小の構成)が示すものだけである。
3. 新しい文は、所有するUIの`Strings/strings.json`へ先に足す。
4. `definition.ts`と`Samples/sample.json`を書く。
   応答例の書き方は[見本](../06_Architecture/Details/design-system-builder/01_Architecture.md#見本)に従う。
5. `build`を実行する。
   止まったときは、示された所有者と場所を直す。
   続ける注意が出たときは、理由を確かめる。
6. CRDDのリポジトリでは、定義と見本の型も確かめる。

   ```powershell
   npm --prefix 40_Develop/design-system-builder run check
   ```

7. 閲覧画面で部品のページか画面のページを開き、応答条件・テーマ・表示幅を替えて操作する。
   画面は、「画面だけ」と、製品に置いた表示の両方を確かめる。
   「見本の対象外」が出た操作は、見本に例がないことを示す。
   確かめる必要があるときだけ、応答例を足す。

## 製品へ組み込む描画を作る

製品のフロントエンドが読み込む描画（UI-lib）は、出力先を指定して作る。

```powershell
node template/tools/crdd-design-system-builder.ts library --root . --ui UI-000021 --out <出力先>
```

- 出力先は、生成したものだけを置くフォルダーにする。
  製品が書いたファイルや手で変えた生成物があれば、名前を挙げて止まる。
- 中身は[設計書](../06_Architecture/Details/design-system-builder/01_Architecture.md#ui-library)に示す。

<a id="run-tests"></a>

## 試験を実行する

CRDDのリポジトリでBuilderを変えたときに使う。
必要な範囲を選び、最後に「Builder全体」と「製品全体」を、順に1回ずつ通す。

| 区分 | 使うとき | 実行 |
|---|---|---|
| 単体 | 書いている途中の確認 | `npm --prefix 40_Develop/design-system-builder run test:unit` |
| 結合 | 定義・値・構成のつながりを確かめる | `npm --prefix 40_Develop/design-system-builder run test:integration` |
| システム | 生成と、実際のブラウザーでの操作・描画を確かめる | `npm --prefix 40_Develop/design-system-builder run test:system` |
| 網羅 | 全ページ・全テーマ・全幅を通す | `npm --prefix 40_Develop/design-system-builder run test:sweep` |
| Builder全体 | 上の4区分をまとめて通す | `npm --prefix 40_Develop/design-system-builder run test:run` |
| 製品の部品・画面 | 部品・テーマ・画面の定義と表示、UI-libを確かめる | `npm --prefix 40_Develop/workbench-ui run test:design:ui` |
| 製品の画面をまたぐ操作 | 離れる確認、画面の移動、遷移図を確かめる | `npm --prefix 40_Develop/workbench-ui run test:design:journeys` |
| 製品の網羅 | 全配色を通す | `npm --prefix 40_Develop/workbench-ui run test:design:sweep` |
| 製品全体 | 上の3区分をまとめて通す | `npm --prefix 40_Develop/workbench-ui run test:design` |

一つのファイルだけなら、Builderのフォルダーで `node scripts/test.ts tests/system/fill.system.test.ts` のように選ぶ。
Builderの`npm test`は、型・書式・lintの検査の後にBuilder全体を通す。
`workbench-ui`の`npm test`は、製品の設計の試験を含まない。

- 同時に動かせる実行は一つである。
  別の実行があるときは、始めずに終わる。
  終わるのを待ってから、もう一度動かす。
- 「残っているもの」が出たときは失敗である。
  示されたプロセスと領域を確かめる。
- 「残りを確かめられない」と出たときも失敗である。
  プロセスの一覧を取れなかったので、残っていないとは言えない。
  `npm run areas` で確かめ直す。
- 始めるときと終わるときに、強制終了した生成・問い合わせ・型検査が残した「回収可能」の領域も消す。
  中を調べたいときは、先に写しておく。
  退避した旧版と、使用中・不明の領域は消さない。
- 同時の上限は、[設計書](../06_Architecture/Details/design-system-builder/01_Architecture.md#test-limits)に示す。
  メモリーの少ない機器では、`DSB_CHILDREN`・`DSB_PRODUCTS`・`DSB_BROWSERS` を小さくする。

## 実際の定義で見る

| 確かめたいこと | 見る場所 |
|---|---|
| 枠を受け継ぎ、別の部品を複数置く。初期値と、その場で決めて公開しない値の違い | 閲覧画面の「デザインシステムの構造」（置いた部品の初期値と、その場で決める値）、`04_UI/Definitions/CMP-000008/definition.ts` |
| 製品のUIが画面を置き、要求を中継する。離れる確認への同意と、実際の移動を分ける | 閲覧画面の「画面構成」（画面をアプリケーションに置く）、`04_UI/Definitions/UI-000021/definition.ts` |
| 共通のデータを、複数の部品の見本が指す | `04_UI/Definitions/UI-000024/Samples/sample.json`の`data.plan`と、それを指す`CMP-000050`・`CMP-000053`の見本 |
| 一つの画面の中で、最初の値と応答後の値を共有する | `04_UI/Definitions/SCR-000021/Samples/sample.json`の`data` |
