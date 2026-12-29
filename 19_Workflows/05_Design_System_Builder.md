# Design System Builderで視覚設計を生成する

状態: 現行の操作手順
担当責任者: Qual-Lab
最終更新日: 2026-12-29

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
  画面の定義を消した後や、所属を変えた後は、付けずに全体を作り直す。
- 失敗すると終了値1で停止し、対象のIDと原因を示す。
  前回の出力は残る。
- `04_UI/Design_System/`は生成物だけを置く場所である。
  手で変更せず、定義を直して作り直す。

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

## 利用関係を確かめる

使う部品と使われる先は、定義から毎回作る。
現在の関係は、閲覧画面の「構成と利用関係」か、上の`describe`で確かめる。
部品を変えるときは、`reaches`が示す影響先を確かめ、理由・影響・確認結果をCHGに残す。
過去の定義との差はGit、版は各定義書の改訂履歴で確かめる。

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

1. 影響先を`describe`で確かめ、同じ役割の部品がないことを確かめる。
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

## 実際の定義で見る

| 確かめたいこと | 見る場所 |
|---|---|
| 枠を受け継ぎ、別の部品を複数置く。初期値と、その場で決めて公開しない値の違い | 閲覧画面の「デザインシステムの構造」（置いた部品の初期値と、その場で決める値）、`04_UI/Definitions/CMP-000008/definition.ts` |
| 製品のUIが画面を置き、要求を中継する。離れる確認への同意と、実際の移動を分ける | 閲覧画面の「画面構成」（画面をアプリケーションに置く）、`04_UI/Definitions/UI-000021/definition.ts` |
| 共通のデータを、複数の部品の見本が指す | `04_UI/Definitions/UI-000024/Samples/sample.json`の`data.plan`と、それを指す`CMP-000050`・`CMP-000053`の見本 |
| 一つの画面の中で、最初の値と応答後の値を共有する | `04_UI/Definitions/SCR-000021/Samples/sample.json`の`data` |
