# 5つの基本概念によるUI定義の再構成

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [Tokenと構成定義の整理](token-and-composition.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認とは別に扱う。

起動側・差し込み先・固有入力の指定（`by`・`gives`・`offers`・`attach`・`passes`）は、後の変更で廃止した。
現在の書き方は[公開Interfaceの自動生成とSlotの整理](public-interface-and-slots.md)にある。
共通枠の `frame` と、画面による採用も[その後の変更](builder-checks-and-composition.md)で廃止し、UIが画面を置く形へ改めた。

## 目的

CMP・UDC・UI共通枠・SCRの `definition.ts` を、同じ5つの概念で読み書きできるようにする。
部品を一度定義すれば、描画、Token、公開Props、利用関係、Viewerの説明が、その定義から作られるようにする。
名称だけを変えて二重管理を残すことはしない。

## 変更前の計測

変更前の作業ツリーを `.crdd-tmp/tmp/dsd/base` に固定した。

| 対象 | 値 |
|---|---|
| Tokenの実値 | Standard 1,563、Workbench 1,671 |
| 論理属性 | Standard 7,446、Workbench 8,627 |
| 評価組（1テーマ） | Standard 632、Workbench 826。基準未達は0 |
| 利用関係 | 組169。構成157、継承7、共有8。共通枠12、画面24 |
| Builderの試験 | 313件成功 |

## 5つの概念

| 概念 | 持つもの | 持たないもの |
|---|---|---|
| `properties` | 公開入力、差し込み先、内部の状態、算出値 | 外観。`appearance` は `styles` から作る |
| `styles` | Variantごとの継承、Token、上書き、状態・条件による値 | 置く部品、入力、操作 |
| `composition` | 根、子の配置、条件、反復、差し込み、接続、配置ごとの上書き | 計算、状態の更新 |
| `methods` | 選択・表示の変更、確認の判断、外部への要求 | DOM・焦点・履歴の処理 |
| `events` | 公開コールバックの引数、戻り値、省略の可否、意味 | 内部の操作 |

不要な概念は書かない。
識別、契約の説明、型、検査の根拠は補足情報として残す。

実例は次の定義にある。

| 種類 | 定義 |
|---|---|
| CMP | [Markdown Viewer](../../../../04_UI/Definitions/CMP-000074/definition.ts) |
| UDC | [UDC-000002](../../../../04_UI/Definitions/UDC-000002/definition.ts) |
| 共通枠 | [CrddWorkbench](../../../../04_UI/Definitions/UI-000021/definition.ts) |
| SCR | [ソース管理](../../../../04_UI/Definitions/SCR-000021/definition.ts) |

## 旧項目との対応

| 旧項目 | 新しい書き場所 | 処置 |
|---|---|---|
| `variants` | `styles` のキー | 導出。手書きの一覧は廃止 |
| `inherits` | `styles.<Variant>.extends` | 継承元は一度だけ書く |
| `attributes` | `styles.<Variant>.tokens` | Variantの指定はキーが持つ。複数のVariantで同じ値はキーを並べて一度だけ書く |
| `sizing` | `styles.<Variant>.sizes` | 共通寸法を変える・受けない理由。導出できないため明示する |
| `selects` | `styles.<Variant>.select` | 入力で選ぶ標準値の候補。導出できないため明示する |
| `inputs`（値・差し込み先） | `properties` | 移動 |
| `inputs`（イベント） | `events` | 移動。名前と戻り値は変えない |
| `computed`・`values` | `properties.<名前>.get` | 統合 |
| `behavior` | `properties` の `state`・`get` と `methods`。置いた部品への依頼は、その部品の公開Methods | 廃止。`takes`・`gives` の二重記述をなくす |
| `uses` | `composition` の配置場所 | 廃止。`of`・`set`・`omit`・理由を配置が持つ |
| `composition.base` | 名前のない根の配置 | 廃止 |
| `shares` | Web実装の `import` | 廃止。検査と表示は `import` から行う |
| `entries` | `entries` の中を `properties`・`events`・`methods` に分ける | ほかの公開入口。導出できないため残す |
| `layout`・`contrast`・`format`・`passes` | 補足情報 | 導出できないため残す（`passes` は後の変更で廃止） |
| `drawing` | `composition.drawing` | 手書き描画の理由。部位の一覧は `composition.parts` に置き、照合を続ける |
| 型名 `flag` | `boolean` | 改名。TypeScriptの名前と揃える |

Builderの内部では、5つの概念を一つの正規形へ直してから、検査・解決・生成を行う。
正規形は定義に書けない。

## 状態と算出値

- `state: true` の項目は、部品を置いた場所ごとに独立した値を持つ。
  公開Propsには出さない。
- 初期値は `default` か `initial` で決め、最初の一度だけ使う。
  対象が替わったときに戻す状態は `resets` に入力名を書く。
- 更新関数は `set` に名前を続けた名前で、Methodsだけに渡す。
- Methodsは、呼ばれたときに確定している最新の値を読む。
  同じ処理の中で状態を変えても、変えた値は次の表示から読める。
  前の値から決める更新は、更新関数へ関数を渡す。
- `resets` に書いた入力が替わるのと同じ更新で状態へ値を入れたときは、初期値を優先する。
  替わる前の対象に対する値を、替わった後の対象へ持ち込まないためである。
- `afterUpdate` の処理は、同時に求めた変更の表示が確定した後に一度だけ働く。
  その前に部品が外れたら行わない。
- `get` は読み取り専用で、副作用を持たない。
  ほかの算出値から読む算出値は、型を書く。
  循環と未定義の参照は検査と実行時の両方で知らせる。
  任意のTypeScript関数の依存を完全に解析できるとは扱わない。
- WebではReactが状態を持つ。

## 継承と配置

- `extends` はスタイルだけを受け継ぐ。
  入力、構成、Methods、Eventsは受け継がない。
- 部品の利用は `composition` の配置場所にだけ書く。
  配置の名前がTokenのパスになる。
- 名前のない根の配置は、置いた部品の属性をこの部品自身のパスへ開く。
  自身の属性と重なるときは、上書きせずに両方の候補を示して止める。
- 名前のある根の配置（Diff ViewerのPanelなど）は、そのまま残す。

旧 `inherits` の15件は、すべて照合した。

| 部品 | 件数 | 移行先 |
|---|---:|---|
| Identifier | 2 | `styles` の `extends`（Text） |
| Badge | 4 | 同上（Text） |
| Image | 2 | 同上（Frame） |
| Divider | 2 | 同上（Frame） |
| Container の Base | 1 | 同上（Frame） |
| Container の Card・Panel | 2 | 同上（自身の Base） |
| Split View | 1 | 同上（Frame） |
| Changed File Item | 1 | List Itemを名前のない根に置く |

継承していなかった部品にも暗黙に加わっていた共通の寸法は、`styles` の扱いに明記した。

## 部品どうしの三つの参照

| 種類 | 意味 | 検査の元 |
|---|---|---|
| 配置 | 部品を構成に置く | `composition` |
| スタイル参照 | 標準の見た目を受け継ぐ | `styles` の `extends` |
| 実装の共用 | Webの関数や実装を使う | `import` |

利用数と採用版は、三つを区別して数える。

旧 `shares` の10件は、手書きの一覧をなくし、実装と定義の `import` から同じ関係を求める。

| 旧 `shares` | 今の求め方 |
|---|---|
| 部品8件（Timeline Bar→Timeline Marker、Link→Text、Menu Item→Button、Tree Grid→Tree、Timeline→Tree、Diff Viewer→Code Viewer、Split View→Splitter、Main Content→Splitter） | `Web/` の `import` |
| ソース管理→List | 定義の `import`（選択の計算）。List は画面にも置いている |
| ソース管理→Main Content | 不要になった。専用の動作をなくし、置いた部品への入力と処理だけで動く |

| 利用関係（Workbench） | 変更前 | 変更後 |
|---|---:|---:|
| 組 | 169 | 169 |
| 配置 | 157 | 158 |
| スタイル参照 | 7 | 6 |
| 実装の共用 | 8 | 8 |
| 共通枠 | 12 | 12 |
| 画面 | 24 | 24 |

配置と参照の増減1は、Changed File Item が List Item を参照から配置へ変えた分である。
採用の記録（`adopted.json`）は変えていない。
現在の利用関係との差は、検査では出ていない。

## 公開パスの変更

| 部品 | 変更 | 影響 |
|---|---|---|
| ZoomControl | `StepButton` を `Shrink`・`Enlarge` に、`Icon` を `ShrinkIcon`・`EnlargeIcon`・`FitIcon` に分ける | 一方の上書きが他方へ漏れなくなる。標準値は同じ |
| ExecutionMonitor | 二度以上置く部位を、狭い幅とPC、用途ごとに分ける（下の表） | 一か所の上書きが他へ漏れなくなる。これまで上書きできなかった狭い幅の部位も指定できる。標準値は同じ |
| WorkTreeItem | `Identifier` のうち親の番号を `Prefix` に分ける | 親の番号だけを変えられる。標準値は同じ |
| ChangedFileItem | List Itemを名前のない根に置く。描かない `Chevron` は理由付きで公開から外す | 公開パスは113件のまま、増減0。背景・焦点などは値を複製するのをやめ、List ItemのTokenを参照する |

ZoomControlを置くDependencyでは、`Zoom/…` の下が同じ対応で変わる。

ExecutionMonitorの旧部位は、次のとおり分けた。
名前が `Narrow` で始まる部位は狭い幅、それ以外はPCの表示である。

| 旧部位 | 新しい部位 |
|---|---|
| `Icon` | `StatusIcon`・`RunningIcon`・`WaitingIcon`・`TitleIcon`・`CloseIcon`・`RepositoryIcon`、`NarrowStatusIcon`・`NarrowRunningIcon`・`NarrowWaitingIcon`・`NarrowRepositoryIcon`・`NarrowElapsedIcon`・`BackIcon` |
| `Identifier` | `TaskId`・`AttemptId`、`NarrowTaskId`・`NarrowAttemptId` |
| `State` | `Loading`・`Failure`・`Denied`・`Empty`・`PlaceEmpty`、それぞれの先頭に `Narrow` を付けた5件 |
| `TotalLabel` | `RunTotalLabel`・`WaitTotalLabel`、`NarrowRunTotalLabel`・`NarrowWaitTotalLabel` |
| `TotalValue` | `RunTotalValue`・`WaitTotalValue`、`NarrowRunTotalValue`・`NarrowWaitTotalValue` |

`Tooltip`・`Row`・`List`・`Note` などの残りの部位は、旧名がPCの表示を指し、狭い幅は `Narrow` を付けた部位へ分けた。

変更前後の数は次のとおりである（Workbench）。

| 対象 | 変更前 | 変更後 | 内訳 |
|---|---:|---:|---|
| 論理Token（条件ごとの行） | 9,370 | 10,178 | 次の3行 |
| 　削除 | — | 171 | ExecutionMonitor 81、ZoomControl 45、Dependency 45 |
| 　追加 | — | 979 | ExecutionMonitor 744、ZoomControl 98、Dependency 98、WorkTreeItem 39 |
| 　参照の種類の変更 | — | 50 | ChangedFileItem |
| 値を持つToken | 1,671 | 1,664 | 減った18は、List Itemを参照するようになったChangedFileItemの17と、分けた `TotalValue` の太さ1。増えた11はExecutionMonitorの分けた部位 |
| 論理属性 | 8,627 | 9,408 | 配置ごとに分けた分だけ増えた |
| Tokenの実値の照合 | — | 違い0 | 6テーマの10,026件。分けた部位は分けた先と、参照に変えた部位は参照先と照合した |

Standardは、論理属性が7,446から7,542へ増え、実値1,563件は数も値も変わらない。

リリース前のため、旧パスの別名は置かない。

## Rendererに残すもの

定義には、描画先の型・要素・測定・履歴・描画の時機を書かない。
次の処理は、公開の契約からRendererが行う。

| 処理 | 持つ場所 |
|---|---|
| 選択欄と名前を結ぶ識別子 | Selectの描画 |
| 位置・表示範囲・比率の測定と復元 | Frame・Container・Dependency・Image Viewer・Markdown Viewer・Three Paneの描画と、画面ごとの保管 |
| 戻る操作で閉じる表示の履歴 | Dialogの描画と、Builderの `back.ts` |
| 要素の参照、焦点の移動、表示が確定した後の実行 | 生成した描画と、Builderの `places.ts`・`behave.ts` |
| 表示条件の監視、組み込む側の値の受け渡し | 生成した描画と、Builderの `hosting.tsx` |
| ページを離れる前の確認（`beforeunload`）、別の表示、URL | 組み込む側。見本では `Samples/host.tsx` |

動作の専用Hook4件（`useZoomControl`・`useExecutionMonitor`・`useCrddWorkbench`・`useSourceControl`）は、参照がなくなったため削除した。
`useSplitPane` は見本だけが使う別の関数として残る。

## UIとSPECの境界

UIとSPECは共通のUX・IAから別々に定義し、多対多で結ぶ。
UIのイベントからBHVを自動で発行しない。

| 事項 | 担当 |
|---|---|
| 表示、選択、入力の保持、確認の見せ方 | UI |
| 操作の成立条件、権限、版の照合、結果の分類 | SPECのDefinition |
| 状態遷移、競合、再試行、回復 | BHVのDetail |
| ブラウザーの処理 | Web |
| 模擬の判定・取得・結果 | Samples |

ソース管理の画面について、境界を次のとおり置く。

| 操作 | UIが持つもの | SPEC側で決めるもの |
|---|---|---|
| 検索・複数選択 | 絞り込み、隠れた選択を対象から外す表示 | なし |
| ステージ・解除・破棄 | 対象の一覧、失う内容の確認 | 権限、競合、部分的な失敗の扱い |
| コミット | 下書き、ステージ全体が対象である表示、対象が変わったときの再確認 | 確認した版との照合、結果の分類 |
| 履歴・差分 | 段の切替、差分ごとの位置の保持 | 取得の範囲と失敗の分類 |
| 除外パターン | 入力、一覧、判定結果の表示 | 規則の検査と判定 |
| サブモジュール | 選択、版の選択、結果の表示 | 取得・切替の可否と結果 |

### 操作要求とSPEC・BHVの対応

UIの操作要求（`execute`・`open`・`inquire`）は、担当を次のとおり分ける。
要求の名前はUIの候補で、BHVの識別子ではない。

| UIの要求 | 渡すもの | SPECで決めること | BHVで決めること |
|---|---|---|---|
| `refresh` | なし | 取得の範囲、時点と欠測の示し方 | 取得中の重複、失敗後の再取得 |
| `stage`・`unstage` | 見えている選択のパス | 権限、対象にできる種別、部分的なステージの扱い | 途中で対象が変わったとき、一部だけ失敗したとき |
| `discard` | 確認で示したパス | 元に戻せない範囲、権限 | 確認の後に内容が変わったとき |
| `commit` | コミットメッセージ、下書きの元にした対象の版（変わっていたときは、確認で示した版） | 版の照合、対象がステージ済みの全体であること | 版の不一致、結果が分からないとき |
| `exclude`・`include` | パターン | 追加・削除できる規則、標準の規則の保護 | 同時の変更 |
| `switch`・`fetch` | 子の名前、版 | 変更中・未取得・除外の子の扱い | 取得と切替の途中の失敗 |
| `inquire` | パターンかパス | 判定の規則 | なし |
| `open` | 行き先 | 行き先と権限 | なし |

### 結果をbooleanで表せないとき（暫定案）

今の要求は、反映できたかだけを `boolean` で返す。
失敗の理由と、結果が分からない場合を区別できない。
SPECが結果の分類を決めるまで、画面は `false` をすべて「反映できませんでした」と示し、入力と選択を残す。

決まった後の候補は、`{kind: 'done' | 'conflict' | 'denied' | 'failed' | 'unknown', text?}` のような、分類と表示文の組である。

| 影響する呼び出し元 | 必要な変更 |
|---|---|
| `dispatch`・`addRule`・`alignChild`・`switchChild`・`fetchChild`・`confirmLosing`（SCR-000021） | 判定を `kind` に替え、`conflict` では再確認へ、`unknown` では照会へつなぐ |
| 見本の `respond` | 状態だけでなく、結果の分類も返す |
| 通信を伴う実装 | 結果が後から届くため、要求中の表示と二重の要求を防ぐ状態が要る |

どれも正式には決めていない。
今回は型も画面の動作も変えていない。

`SPEC-000031` と `BHV-000031` は再編前の範囲を対象とするため、参考の照合だけに使った。

## 子の公開Methodsと `web: true` の廃止

2026-12-27の追補で、`web: true` による「Webからの供給」を廃止する。
当初の案はWebからの値の供給を認めていた。
上の各節は、廃止した後の内容である。

### 公開Methods

- `methods` は内部用とし、`public: true` を書いたものだけを、置いた側から呼べる。
- 固有に描く部品（`drawing`）の公開Methodは、名前・引数・戻り値・意味・失敗の条件だけを書く。
  Webの描画は、同じ名前の処理を `ref` で渡す。
  対応は生成した型検査で確かめ、欠落と型の違いを部品名付きで止める。
- 構成を持つ定義の公開Methodは、本体（`run`）が必須である。
  本体のない内部用Methodは、どの定義でも誤りとして止める。

### 親からの呼び出し

- Methodsの一つ目の引数に、`children` を渡す。
  `children.<配置名>` は、その配置のインスタンスの公開Methodだけを持つ。
  型は、置いた部品の公開契約から作る。
- 入力の差し込み先 `children` は、Methodsへ渡さない。
  状態・算出値・処理・渡された値に、`children` と `afterUpdate` の名前は付けられない。
- 必ず置かれる配置だけが、省略できない型になる。
  条件・差し込み先の中にある配置は `undefined` を含み、呼ぶ側が未配置を扱う。
- 反復した配置は `children.Row(キー…)` で引く。
  キーは、囲む反復の外側から順に渡す。
- 外れた配置は参照から消える。
  同じ名前の別の配置が後から付いた場合も、古い参照の解除で消えない。
- 表示を変えた後に移す焦点は、`afterUpdate(() => …)` に書く。
  表示が確定した後に一度だけ実行し、その前に画面が外れたら実行しない。
- 中継だけの処理は書かず、構成から `call('LogDiff.move','change',1)` で直接つなぐ。
  この接続は構成のデータとしてJSONへ残る。
  書いた引数だけを渡し、起きた操作の値は足さない。
  反復した配置へは使えない。

未配置・対象なし・実装漏れは、次のとおり区別する。

| 場合 | 結果 |
|---|---|
| 条件により未配置 | 参照が `undefined`。`call` は何もしない |
| 対象の行などがない | 公開Methodの戻り値（`false` など） |
| 存在しない配置、非公開・未知のMethod、引数の違い | 構成の検査か型検査で、所有者と配置名を示して止まる |
| 描画に実装がない | 型検査で、部品名とMethod名を示して止まる |

任意のTypeScript関数の内部は、完全には解析しない。
`children.<配置名>.<Method>` の形で書いた呼び出しは構成の検査で、それ以外は型検査で確かめる。

### 共通枠・組み込む側・本文

| 書き方 | 意味 |
|---|---|
| `by: 'Host'`（共通枠の `properties`・`events`） | 組み込む側が一度だけ渡す値と、組み込む側への要求。画面は渡せない |
| `condition: 'Narrow'`（`properties`） | UIの定義が決める表示条件に当たるか。画面ごとの閾値は持たない |
| 差し込み先の `gives` | 中身へ渡す値と、中身から受ける通知 |
| 差し込み先の `offers` | 中身が任意で提供できる公開Method |
| 構成の `{slot, id, gives}` | 差し込む中身の配置。`children.<id>` で `offers` を呼ぶ |

- 画面は、共通枠の `gives` を値と通知として読める。
  画面の定義へ同じ入力を複製しない。
- 画面の公開Methodは、共通枠の `offers` と名前と型が一致しなければ止める。
  一部だけの提供も止める。
  一つも提供しない本文は「対応していない」とし、「未保存なし」とは区別する。

### 位置・比率・戻る操作

- 位置と比率は、`memoryId`（保持する単位の名前）だけを定義に書く。
  保管場所は、画面ごとに描画が持つ。
  `memory` と `ratioMemory` の入力は廃止する。
- 開いたときの焦点は、配置に `initialFocus` を書く。
- Dialogは `closeOnBack` で「戻る操作でも閉じる」を選ぶ。
  履歴へ積む印はDialogの描画だけが扱い、履歴の他の情報は残す。

| 操作 | 結果 |
|---|---|
| 戻る | 閉じる。前の画面へは移らない |
| 閉じる操作・Esc | 積んだ履歴を一つ戻し、閉じる。通知は一度だけ |
| 進む | 閉じた表示を開き直す（従来どおり） |
| 行の選択・幅の変更 | 閉じて、自分の印だけを外す。履歴は戻さない |
| 続けて閉じる | 二度目は無視する |

### 検査で確かめる範囲

| 誤り | 見つかる場所 | 示すもの |
|---|---|---|
| 存在しない配置、公開していない・知らない処理、反復した配置への直接の接続、引数の数と型（`call`、`children.<配置名>.<処理>`） | 生成の前の構成の検査 | 所有者、配置名、処理名 |
| 公開の処理の本体がない（構成を持つ定義） | 生成の前 | 所有者、処理名 |
| 画面が共通枠の `offers` を一部だけ、または違う型で公開する | 生成の前 | 画面、処理名 |
| 未配置を確かめない呼び出し、戻り値の型の違い | 型検査 | ファイルと位置 |
| 固有の描画が処理を渡していない、一つ足りない、型が違う | 型検査 | 部品名と処理名 |

描画の実装漏れは、生成のコマンドだけでは止まらない。
型検査（`npm run check`）と、正式な定義を対象にした試験で止まる。
値を組み立ててから呼ぶような自由な書き方は、型検査だけで確かめる。

### 公開Methodsの一覧

戻り値を書いていない処理は、何も返さない。

| 部品 | 処理 |
|---|---|
| Button・Icon Button・Frame・Container | `focus()` |
| List | `focus(行の番号?)`。移せたかを返す |
| Accordion | `get()`（開いているIDの一覧を返す）・`set(ID…)`・`expandAll()`・`collapseAll()` |
| Diff Viewer | `focus()`・`expandAll()`・`collapseAll()`・`move(単位, 向き)` |
| Markdown Viewer | `jump(見出し)`（移せたかを返す）・`find(向き)`・`position()`（位置を返す）・`restore(位置)` |
| Image Viewer・Dependency | `zoomTo(%)`・`step(向き)`・`fit()`・`actual()`・`view()`（表示範囲を返す）・`restore(表示範囲)` |
| Dialog | `close()` |
| 共通枠（CrddWorkbench） | `unsaved()`（未保存があるかを返す）。組み込む側が、ページを離れる前の確認に使う |
| ソース管理（SCR-000021） | `unsaved()`・`confirmLeave()`。共通枠が使う |

呼び出しの例は次のとおりである。

```ts
// 構成から直接つなぐ（ソース管理の差分の操作）
onClick: call('LogDiff.move', 'change', 1)
// 処理から頼む。行がなければ false が返り、別の行へは移らない
children.CommittedList?.focus(at)
// 表示が変わった後に一覧へ移る（除外パターンの追加）
afterUpdate(() => children.RuleList?.focus())
// 共通枠から本文へ頼む
if (!children.Content?.unsaved()) proceed(move)
```

### 旧項目37件の移行

`web: true` は、正式な定義・ひな型・見本・生成のどこにも残っていない。
旧い書き方は、移した先を示して止まる。
確認の欄は、次の略号で示す。

- A：正式な画面の処理の試験（`source-control.integration.test.ts`）
- B：架空の部品だけを使う実ブラウザーの試験（`methods-browser.system.test.ts`）
- C：正式な出力の実ブラウザーの試験（`viewing.system.test.ts`）
- D：旧版と新版へ同じ操作を行い、文字・値・焦点・位置・読み上げの属性を比べる確認
- E：生成と型検査の試験（`methods.system.test.ts` ほか）

| # | 旧項目 | 移行先 | 確認 |
|---:|---|---|---|
| 1 | ZoomControl `id` | Selectの `showLabel: false`。識別子はSelectの描画が作る。Form Fieldと結ぶ `id` はそのまま | D |
| 2 | ExecutionMonitor `closer` | 配置の `initialFocus`。狭い幅は `BackButton`、PCは `CloseButton`。見本の固定表示では移さない | B・D |
| 3 | `enterHistory` | Dialogの `closeOnBack` | B・D |
| 4 | `leaveHistory` | `call('Dialog.close')`。戻る・Esc・閉じるを一つの終了に通し、通知は一度だけ | B・D |
| 5 | `clearHistory` | `transfer` と、`expanded` の `resets: ['narrow']`。閉じたときに、描画が自分の印だけを外す | B・D |
| 6 | Workbench `narrow` | `condition: 'Narrow'` | D |
| 7 | `brand` | `by: 'Host'` の入力 | D |
| 8 | `initialTheme` | `by: 'Host'` の入力。選んだ外観は `chosenTheme` に分けた | D |
| 9 | `themes` | `brand.themes` を読む算出値 | D |
| 10 | `repository` | `by: 'Host'` の入力 | D |
| 11 | `workspaces` | `by: 'Host'` の入力 | D |
| 12 | `initialWorkspace` | `by: 'Host'` の入力。選んだ領域は `chosenSpace`、モニターの並びは `monitored` に分けた | D |
| 13 | `initials` | `by: 'Host'` の入力 | D |
| 14 | `source` | `by: 'Host'` の入力。モニターへ渡す | D |
| 15 | `monitorNote` | `by: 'Host'` の入力 | D |
| 16 | `content` | 差し込み先 `children`。渡す値は `gives` に書き、受け渡しは生成する | B・D |
| 17 | `unsaved` | 差し込み先の `offers.unsaved`。提供しない本文は「対応していない」として扱い、一部だけの提供は止める | A・B・E |
| 18 | `askScreen` | `children.Content.confirmLeave()`。答えは `decideLeave` で受ける | A・B |
| 19 | `moveTo` | `by: 'Host'` の要求。移らなかった理由を返す | D |
| 20 | `openTarget` | `by: 'Host'` の要求。移らなかった理由を返す | D |
| 21 | ソース管理 `phone` | 共通枠が渡す `narrow` | D |
| 22 | `main` | 共通枠の `workspace` から求める算出値 | D |
| 23 | `view` | `display` と `narrow` から求める算出値 | A・D |
| 24 | `detail` | `display` から求める算出値 | D |
| 25 | `handles` | `children.<配置名>`。手書きの参照はすべてなくした | A・E |
| 26 | `positions` | 配置ごとの `memoryId`。差分ではコミットのIDを含める | C・D |
| 27 | `widths` | Three Paneの `memoryId` | D |
| 28 | `showPane` | `display` を変える `switchPane`・`switchView` | A・D |
| 29 | `focusPane` | 同名の処理。元の操作がなければ、切替のボタンへ移す | D |
| 30 | `focusStep` | 同名の処理。前にいた行、選択中の行、本文の順に頼む | D |
| 31 | `focusFile` | `focusRow` からListの `focus(番号)`。行がなければ何もしない | D |
| 32 | `focusRules` | `afterUpdate` の中の `RuleList.focus()` | A・D |
| 33 | `expandDiff` | `call('〈表示〉Diff.expandAll')` | D |
| 34 | `collapseDiff` | `call('〈表示〉Diff.collapseAll')` | D |
| 35 | `moveDiff` | `call('〈表示〉Diff.move', 単位, 向き)`。型の変換をなくした | D・E |
| 36 | `detach` | 共通枠が渡す通知 `detach`。外観を足して組み込む側へ頼む | D |
| 37 | `continueLeaving` | 共通枠が渡す通知 `decideLeave`。待っている変更は共通枠だけが持つ | A・B |

### 離脱の確認

1. 共通枠は、移る先を `pending` に一つだけ持ち、本文へ確認を頼む。
2. 本文が確認を提供しないとき、または未保存がないときは、そのまま移る。
   一部だけを提供する本文は生成で止まるため、「未保存なし」とは取り違えない。
3. 本文は、失う内容を示して利用者に確かめ、続行か取消だけを答える。
4. 続行では `pending` を空にしてから一度だけ移る。
   取消では `pending` だけを捨て、入力と選択を残す。
5. 確認の表示中に別の移動を求めると、最後に求めた移動先に替わる。
   答えの後に届いた二度目の答えと、機能が変わった後の答えは何もしない。

履歴の状態を `null` で上書きしていた処理はなくした。
自分が積んだ印（`designLayers`）だけを足し引きし、ほかの処理の状態は残す。

## 公開契約の差分

論理Tokenの差は「公開パスの変更」に示した。
部品の入力と操作の差は次のとおりで、これ以外は変えていない。

| 対象 | 変更 | 理由 |
|---|---|---|
| Select | `showLabel` を追加 | 識別子の有無で名前の表示が変わっていたため |
| Dialog | `open`・`closeOnBack`・`reopen` と、処理 `close` を追加 | 戻る操作の履歴を部品が受け持つため |
| Frame・Container・Accordion・Dependency・Diff Viewer・Markdown Viewer・Image Viewer・List | `memory`・`scrollRef`・`handle`・`control` を廃止し、`memoryId` と公開Methodsへ | 参照や保管場所を利用側へ見せないため |
| Three Pane | `ratioMemory` を `memoryId` へ、`panel` を `panels` へ | 同上。領域は名前で結び、要素のIDは描画が作る |
| Main Content | `panel.id` を `panel.name` へ | 同上 |
| 共通枠 | ホストの値と要求を `CrddWorkbenchHostScope` で一度だけ受ける。本文は、共通枠が渡す値を受ける | 専用の Context と Hook をなくすため |
| ソース管理 | 要求に `exclude`・`include`・`switch`・`fetch` を追加 | 画面の中の模擬処理を見本へ移したため |

表示、既定値、キーボードと読み上げの扱いは変えていない。
Markdown Viewerは、`memoryId` を渡さない間、部品を表示している間だけ位置を覚える。

## なくした二重管理

- `behavior` の `takes`・`gives` と、専用Hookの引数・戻り値の型。
- `inherits`・`uses` と、`composition` の配置。
- 手書きの `shares` と、実装の `import`。
- 本文への手書きの参照（`handles`）と、配置の名前。
- 除外パターンの行番号の計算（画面と見本）。

## 検証

2026-12-27に、作業ツリーの現在の版で確かめた。
変更前は `.crdd-tmp/tmp/dsd/base` に固定した版である。

| 確認 | 範囲 | 結果 |
|---|---|---|
| 整形・型検査・静的検査 | Builderと定義 | 成功 |
| Builderの試験 | 単体45、結合212、システム103（実ブラウザーを含む） | 360件すべて成功 |
| 再生成 | 同じ定義から2回 | 出力のハッシュが一致 |
| 表示の新旧比較（Workbench） | 91画面、6テーマ、幅1440・880・390・320 | 寸法・計算後のスタイルの違い0 |
| 表示の新旧比較（Standard） | 同じ6テーマと4つの幅 | 違い0 |
| 粗いポインターの新旧比較 | Workbench、6テーマ、幅390・320 | 違い0 |
| 操作の新旧比較 | ソース管理と共通枠、幅1440・880・390。実行できた145回 | 文字・入力値・焦点・スクロール・状態の属性・タブと領域の対応の違い0 |
| Tokenの実値 | 6テーマ | 違い0。基準未達0 |
| 利用関係 | 2製品 | 採用の記録との差なし |
| Checker | リポジトリ全体 | 1,365件。変更前と同じ件数で、この変更による増加は0 |
| 独立レビュー | 実装と文書の2観点 | 必須1、重要8、軽微19を是正または理由を付けて維持。再レビューで必須・重要の残り0 |

表示の比較の後に行ったレビューの是正では、生成したCSSとTokenのファイルが1件も変わらないことを確かめた。
そのうえで、標準のテーマの幅1440・390を再び比べた。

操作の新旧比較は187回を用意し、42回は対象が見つからないか無効のため、新旧とも実行していない。
多くは、広い幅の手順を幅880で使った分と、共通枠の機能メニューからの切替である。
機能メニューを押す操作は新旧で比べておらず、移動の処理だけを共通枠の結合試験で確かめた。

### 再現の手順

`40_Develop/design-system-builder` で実行する。

```
npm run check
npm run test:run
node bin/design-system-builder.ts build --root ../..
node bin/design-system-builder.ts relations --root ../.. --ui UI-000021
node bin/design-system-builder.ts describe --root ../.. --ui UI-000021 SCR-000021
```

Checkerは、リポジトリの直下で `node 40_Develop/checker/bin/checker.ts --json --summary` を実行する。
新旧の比較の道具と変更前の版は一時の場所にあり、リポジトリには残らない。
消した後は、同じ比較を再現できない。

### 確認していないこと

- 実機のタッチ操作と、読み上げソフトでの読み上げ。
  粗いポインターの確認は、ブラウザーの再現による。
- 実際のリポジトリ、権限、通信を伴う動作。
- ブラウザーは一種類だけで確かめた。

### 変更前からの不具合

次は変更前からあり、今回は直していない。

- Checkerの1,365件。
- 部品一覧の画面の、狭い幅での49pxのはみ出し。
- 実行モニターからの遷移が、未保存の確認を通らない。

## 残件と判断が必要な点

| 事項 | 決める人・時期 | 今の扱い |
|---|---|---|
| 5つの概念と公開Methodsの書き方の採用 | 人のレビュー | 設計候補 |
| ZoomControl・ExecutionMonitorなどの公開パスの変更 | 人のレビュー | 別名は置かない |
| 結果を `boolean` で返す要求の分類 | SPEC・BHVの作成時 | 暫定案だけを示し、型は変えていない |
| 権限、版の照合、競合、サブモジュールの扱い | SPEC・BHVの作成時 | 画面は要求と結果の見せ方だけを持つ |
| 実行モニターからの遷移で未保存を確認するか | SPEC・BHVの作成時 | 変更前の動きを保つ |

`children` を別の名前で受ける書き方は、使う配置を追えないため、すべての配置を呼ぶものとして扱う。
呼び出せない配置が同じ構成にあると、生成が止まる。
