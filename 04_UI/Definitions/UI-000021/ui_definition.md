# UI-000021 Workbench

成果物種別: UI定義

- UI ID: `UI-000021`
- 状態: D案を正式採用（G4）。本定義の個別設計は候補。
- 設計の根拠: [CH-000004](../../Analysis/CH-000004/ui_analysis.md) ／ [承認版と範囲](../../01_User_Interface.md#environments)
- 試行と選定: [D案「計画と作業を統合」trial.27](../../02_Visual_Design.html#trials)
- 判断記録: 全体構成・操作・表現はtrial.27を継承。個別仕様、上流との差、工程移行の可否は下記で分ける。

## 操作環境の目的と提供範囲

案件・作業先を起点に、人が状況を読み、根拠を照合し、判断・操作の結果を確かめる。管理機能を含む。外部AIとの会話、規則の適用自体、汎用編集、機械連携、ホストの起動・停止は本環境の提供範囲に含めない。

| 経路・区分 | 引き受ける場面 | 境界の根拠 |
|---|---|---|
| CH-000004 | 40目的・92場面。下記の操作・主体に限定 | [CH-000004](../../Analysis/CH-000004/ui_analysis.md) の統合・分割判断 |

## 利用者と利用条件

対象はWorkbench Web。ポインター・キーボード・タッチ、広幅の複数列と狭幅の一画面移動を設計する。D案は静的試作、共通設計とソース管理の見本は別のWeb参照実装。本体への移植・接続は未実施。ブラウザでの確認条件は第10章を参照。

本人が閲覧できる範囲を基準にする。一般利用者は自身の仕事、組織管理者は管理対象、ホスト運用者は利用者資格がある場合にその本人の範囲だけを確認する。兼任しても権限を合算しない。初回招待・管理不能時の申請、事前指定承認、後任本人の確認には業務一覧を経由しない入口を用意する。管理者の交代は現に管理できる人で判定。通常の最後の一人の解除を止め、緊急時は不在を許す。最後の承認者の離脱とは別に扱う。

招待と管理不能時の処置は現行条件。試作の事前登録で置換しない。管理者だけの場合と登録先がない場合を分け、権限失効時には過去の表示を復元しない。

## 機能領域の構成

| キー | 領域 | 中心となる対象 | まとまりと境界 |
|---|---|---|---|
| K001 | 対象と現況 | 案件・リポジトリ・作業先 | 管理元／基点を選び、時点と不足を伴う現況・案件比較から根拠へ。比較対象を切り替えても実行は継続。 |
| K002 | 構想と計画 | ロードマップ・期限・残件 | 未採用候補と計画を区別。過去の基準と現時点を同じ軸で比較し、期限変更は別に確認。 |
| K003 | 合意と追跡 | 会議・論点・宿題 | 候補と元発言を対にし、当時の合意と現在の宿題を照合。報告への確認と削除は明示操作。 |
| K004 | 委任と判断 | 委任範囲・判断事項・節目 | 範囲、許可、選択肢と影響を照合し、項目ごとに回答。役別の終了と独立検証を分ける。 |
| K005 | 作業と結果 | 目標・依頼・作業・試行 | 未所属の作業にも到達。停止理由、受入条件別の実績と残存から回復を選び、切断時は元の依頼を照会。 |
| K006 | 変更と共有 | 作業領域・差分・送信先 | 手元の比較元を切り替え、確定した履歴だけを共有先と照合。 |
| K007 | 利用開始と管理 | 本人・招待・権限・登録先・役別構成 | 招待、役割変更、交代と緊急失効を分離。後任不在時の限定入口を通常管理から独立させる。 |
| K008 | 本人の選択 | 利用目的・訂正依頼・送信 | 本人の選択と実際の反映を分け、外部に渡す相手と範囲を確認。 |
| K009 | 利用可否と引渡し | 影響を受ける仕事・移行と廃止 | 本人と管理範囲を分けて影響を照会。運用者への停止指示や自動移送は含まない。 |

## 操作環境の全体構成

共通枠：リポジトリと作業領域（Workspace）の選択・各管理入口、Direct／Isolationの種別、外観、実行モニター、機能の帯（Function Bar）、プロフィール。モニターは同一リポジトリの許可範囲でPCは吹き出し、スマホは専用画面。限定入口では許可前の案件を隠す。試作条件は閲覧枠のみ。

画面全体は原則としてスクロールさせない。一覧・詳細・差分など、内容があふれる領域ごとに独立してスクロールする。スクロールバーは動く範囲の内側だけに表示し、固定した見出し・操作ボタン・比較元にはかけない。上下に分けた一覧もそれぞれ独立させる。長い一覧は絞り込みを用意し、長い差分では比較元を固定する。狭幅では一覧と詳細を切り替え、戻ったときに選択と閲覧位置を復元する。

<a id="common-frame"></a>
**共通枠の部品（候補）**　共通枠は[UI-000021 の定義](definition.ts)（`CrddWorkbench`）自身の構成で、各画面をその中へ置く。
組み込む側（ホスト）は、ブランド・リポジトリ・作業領域・本人・実行の一覧と、置く画面の対象（ソース管理なら `sourceModel`）を渡し、機能の遷移・実行先の表示・別表示の要求を引き受ける。
未保存の確認は、置いた画面が公開した処理（`unsaved`・`confirmLeave`）へ頼む。
この部品は[共通枠の方式](../CMP-000093/component_definition.md)の Workbench の Variant を選び、各バーの中身を渡して完成させる。
Title Bar・Function Bar・ロゴ・狭い幅の機能メニューの組立は Application が持ち、この定義は中身だけを決める。
どの機能でどの画面を置くかはこの定義が決める（`current` が `git` のとき SCR-000021）。
画面は、この定義の ID・場所・機能の値を知らない。
責務の分担は 2026-12-26 と 2026-12-28 の利用者の指示による（[経緯](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#workbench-frame)、内容は未承認）。

| 共通の状態・操作 | この定義が持つこと | 画面との接続 |
|---|---|---|
| 現在地 | current から機能名・現在地の表示・主領域の名前を決める | 組み込む側が current を渡す。画面は current を持たない |
| リポジトリ・作業領域 | 候補・選択・管理への入口・種別（Direct／Isolation）を持ち、変更を行う | 画面は配置で渡る `workspace` を読み、変更の成立後に表示を始め直す |
| 外観 | 組み込む側が渡したブランドと最初の外観、候補、切替、ブランドの適用範囲 | 画面は外観を持たない。URL から読むのは見本だけ |
| 狭い幅 | 共通の判定を持ち、Application と画面に同じ値を渡す | 画面は配置で渡る `narrow` を読み、同じ判定を別に持たない |
| 実行モニター | 状態・権限に応じた表示・開く操作。実行の一覧は組み込む側から受け、画面のモデルに依存しない | 画面は関与しない |
| 機能・管理・本人の入口 | 一覧と現在地を一つの正本から作る。未接続の行き先は見本で通知だけにする | 画面は配置で渡る `notice` を、自分の状態行に示す |
| 共通の通知 | 画面を離れた後に届く知らせを、[Message Area](../CMP-000099/component_definition.md) で一件ずつ見せる。いまの作業領域の知らせだけを見せる | 知らせの中身は画面が書く（[SCR-000021 の K013](../SCR-000021/screen_definition.md)）。届いた結果からどれを選ぶかは、組み込む側が決める |
| 別タブ | 現在の外観を添えて、組み込む側へ別の表示を求める | 画面は `detach` で固有の条件（表示中の表示）を渡す。開き方は組み込む側が決め、開いた後は独立する |
| 未保存の離脱 | 作業領域の変更・機能の遷移・実行モニターからの遷移の前に、置いた画面へ確認を求め、答えが出るまで変更を待たせる。続行では一度だけ変え、取消では変更だけを捨てる。続行しても行き先へ移れなかったときは、理由を知らせ、元の画面の入力・編集中の状態・選択・検証の結果を残す。別のタブで開く操作は元の画面を残すため、確認しない | 画面は `unsaved`・`confirmLeave` を公開し、答えを `decideLeave` で返す。答えた時点では入力を消さず、画面が外れたとき、または作業領域が替わったときに消える。取消では対象・入力・選択を保つ。ページを離れる前の確認は、組み込む側が別に行う |

画面へ渡す値と通知は[定義](definition.ts)の画面の配置に、未保存の確認の約束は `interfaces` の `LeaveGuard` に書く。
ソース管理から外の操作・参照を開く頼み（`openSource`）では、この定義は未保存の確認を出さない。
開き方を決めるのは組み込む側で、どちらにするかはまだ決めていない。

| 開き方 | 組み込む側がすること |
|---|---|
| 別の窓・別のタブで開き、元の画面が残る | 確認せずに開く |
| 元の画面を外して移る | 移る前に `unsaved` で確かめ、あれば確認を一度だけ出す。取り止めたら、開かなかった理由を返す |

画面を切り替えても、この定義が持つ状態（外観・作業領域）は残る。
外した画面の状態は破棄し、戻ると最初から始める。
どちらの状態も、別のタブや閲覧画面の別の見本へは漏れない。

[既存の視覚基準](../../Details/Visual/workbench-hero/visual-baseline.md)は、従来の画面設計とサーバー設計が指定する範囲で参照する。左の移動、中央の作業、右の根拠を分ける構成はD案の基本。判断待ち・危険・欠測は入口で示し、根拠を併読できない幅では対象と閲覧位置を保って切り替える。

~~~text
Workbench
  K001 対象と現況 → 案件選択・現況・比較
  K002 構想と計画 → 計画の流れ・候補詳細・期限見直し
  K003 合意と追跡 → 会議記録・論点詳細・宿題照会
  K004 委任と判断 → 判断一覧・回答・節目の評価
  K005 作業と結果 → 作業一覧・試行詳細・結果照会
  K006 変更と共有 → 手元の変更・履歴比較・送信確認
  K007 利用開始と管理 → 招待・管理一覧・変更確認・再確立
  K008 本人の選択 → 利用状況・依頼履歴・送信前確認
  K009 利用可否と引渡し → 稼働影響・移行照合・廃止前確認
~~~

## ナビゲーションと操作の流れ

~~~text
通常入口 → K001 → K002／K005 → K006 → 元の案件・位置
K003 ⇄ K005 ⇄ K004（判断待ち・根拠へ）
限定入口 → K007 → 権限を再照合 → 許された領域
本人入口 → K008／K009 → 処置の反映を確認
切断・対象消失 → 対象を再照会 → 同じ版なら復帰／変更時は差を確認
~~~

入口から直行した対象に架空の経由先を付けない。関係先は参照する理由で示し、実際に訪れた順とは分ける。PCでは必要なときに別タブで対象・版を照合し、元のタブの選択や実行を変えない。狭幅では一覧と詳細を往復する。 経路でヘッダーを変えない。共通ナビゲーションとブラウザ履歴、狭幅の一段戻る操作を分ける。

## 共通の操作と表現

受理、実行、結果受領を区別。位置・選択・下書きは対象と版の組で扱う。更新で対象が消えたら別件を選ばず、送信直前に確認対象が変われば再確認する。待機は静かに、異常や人の判断待ちは文字と操作先で残す。権限の失効時は内容を隠す。画面そのものを取得できない時の案内は事前に渡す。 更新・詳細開閉・別タブはページ側、全幅と分割復帰は詳細側。消失前に対象と残る範囲を示す。

全幅時はページ側の開閉位置を空ける。履歴によって操作を追加しない。ブラウザ履歴は直前の表示、狭幅の一段戻る操作は所属先の一覧に戻す。絞り込みは通常パネル外、列を独立して探すソース管理は列内、本文検索は本文側。選択数と表示件数を分け、非表示分を一括対象に含めない。固定見出しを除いた一覧と詳細が独立してスクロールし、再描画時に同じ対象の位置と焦点を保つ。

<a id="elements"></a>
## デザインシステムの適用と差分

既存の[視覚・アクセシビリティ方針](../../04_Visual_and_Accessibility_Direction.md)を比較元に、公式アイコン・日本語書体、主要操作のWCAG 2.2 AA、焦点復帰・拡大・キーボード・色以外の識別を設計基準とする。6テーマと部品はds.6で検証し、採用版試行の参照値は保持。共通候補は対象切替、時点付き要約、一覧詳細、差分、再確認。製品での採否と複数場面への適合は別途確認し、閲覧用の書体・配色とは分ける。 基準版：[UI工程の入力](../../01_User_Interface.md#environments)。

- [共通設計案](../../Design_System/Products/Workbench/Guidelines/index.html)を照合先とする。AIの解釈・依頼先・生成時点と、人が確認する正式記録・権限・実行前の対象版を区別する。公式画像は[共通原本](../UI-000024/Assets/Logos/crdd.jpg)を使い、表示寸法と書体は[文字設計案](../../Design_System/Products/Workbench/Tokens/semantic.html#scale)・適用先で再評価する。
選定原本は cc117ab05 の trial.27（参照素材を含む）。通常表示は既定ブランド／Default、標準データ、1440×900・等分。後続の共通化は別判断で、[再構成と差分](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#ds6)に領域別の比較範囲、原因と未組立を残す。提供元を切り替えられるのは共通設計と対応する個別見本で、既存試行は固定する。

[完成画面](../../Design_System/Products/Workbench/Guidelines/concept.html)の対象選択・機能移動・判断領域をK010の共通枠として抽出した。[領域と構成の対応](../../Design_System/Products/Workbench/Guidelines/map.html)から、現況と計画は独立、仕事は選択連動、変更は複数選択と差分を組み合わせる。領域に対して表示・入力・取消・復帰を照合し、部品の種類と一時状態を分離する。素材は用途で選び、色・寸法は[役割と割当](../../Design_System/Products/Workbench/Tokens/index.html)を経由。共通値、テーマ差、入力方法の条件を分け、組立後は選定版と同条件で照合する。例外は対象画面に残す。

選定版全域の[適用候補](../../02_Visual_Design.html#trial-UI-000021~inventory)を次のように判定した。実際の組立は[画面からの利用関係](../../02_Visual_Design.html#UI-000021~usage)の範囲のみ。

|処置|設計判断・適用差（ds.6）|
|---|---|
|既存利用|主操作と補助操作は設計差、無効・選択は状態。行は文字の意味を保ち背景と線で選択を示す。サマリーは独立した左右の分割だけ。選択で右が変わる一覧詳細とは区別する。|
|拡張|一括操作のメニューと対象切替で一時表示の閉じ方・焦点復帰を共有する。未保存入力の保護と、既存変更を失う操作の確認を別に扱う。|
|新設|[共通枠](../CMP-000093/component_definition.md)の中で本人の表示、対象選択、内容の一時表示を分離。表示条件の即時一択と、入力の一択、独立選択、日時、節内移動は確定時点・保持対象が異なる。[日程](../CMP-000053/component_definition.md)は時間軸と表示区間を連動させ、期間表示は独立に扱う。|
|操作中の補足|[ツールチップ](../CMP-000090/component_definition.md)は遅延表示・画面端補正・終了までを担う。操作を受けるメニュー、結果の通知、読み上げ名とは別。タッチでも必要な情報は本文や明示的な開示に残す。|
|操作中の状態|焦点・スクロールバーは基礎設計、ドラッグ中は分割部品、背景遮蔽と復帰は対話部品。入力エラー・無効理由・長文の全文開示は対象の近くに置く。空・処理中・失敗は状態表示、消える結果通知の時間と再確認方法は個別設計で要検証。|
|親管理・保留|説明・エラーの関連付けは入力側。区切り・図柄の違いで採番しない。階層列と単純ツリーのキー操作、依存経路、文書・コードの読み方は固有制約が残るため第8章で保持。|

**適用先からの照合（trial.27）**　[役割・部位・状態別の比較](../../Design_System/Products/Workbench/Tokens/semantic.html)は共通部品と方式の描画分だけ。外枠と焦点は一度だけ描く。組込時も状態保持と押下は別に判定し、意味色と文字の強さを損なわない。

| 適用箇所 | 共通化と固有責務 |
|---|---|
| 共通枠・サマリー | Application は Title Bar・Function Bar・主領域の配置だけを持ち、各バーは別の面。Select の対象切替は Plain、機能の入口は Icon Button の Navigation で現在地を示し、狭幅では同じ機能群を Title Bar のメニューから選ぶ。実行モニターは Popover、狭幅の専用表示と集計権限は個別。左右の独立した状況・計画に選択連動を持ち込まない。 |
| 計画と作業 | 階層の展開と選択を分離。階層は Tree Grid、日程は Timeline と Timeline Bar・Timeline Marker（行は Tree Item の Timeline、中身は Work Tree Item）。ボードは Board・Board Column と Work Card の組合せで、列への集約と移動規則を固有に保持。依存の配置・配線・合流・倍率は Dependency と Dependency Node、目標ごとのまとまりの見出しは Work Dependency Item（Tree Item の Base の中）、依存の判定は画面固有。通常行の選択線を適用しない。 |
| トピック・宿題・会議・ファイル | 絞り込み、複数行入力、未保存保護は共通。会議の回次・元議題への復帰は個別。ファイルは開閉と一覧行を使用できるが、遅延読み込み・パスの選択・ツリーのキー移動と本文内検索は個別。 |
| 変更の確認 | 作業ツリー上下と履歴中央は表示集合ごとに List の複数選択へ。連続差分は Diff Viewer。変更レビューは読取専用、子のタグと除外の再包含は個別。状態記号の意味は画面が決める。 |
| 管理・認証 | 設定の一択、確認、日時、連携の補足は共通。登録解除時の対象名、JSONの二段階の保存、本人確認、期限切れやアクセス拒否後の再試行は個別。 |

**選定版からの抽出**　[役割別の再照合](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#extraction)では、共通枠の上部と側面、通常文字と強調文字、行と差分ブロックを別の適用先として扱う。値の一致だけでは部品の同等性を判定しない。[全候補と旧IDの処置](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-map)を照合し、65部品・6配置方式を発行（内容未承認）。うち CMP-000042 は Icon Button の Navigation へ統合して廃止し、その後、Tooltip を重ね表示の方式 PAT-000014 へ移して CMP-000033 を廃止し、List Item を使う Custom 部品 CMP-000077〜079 を発行した。その後、CMP-000057 Graph Edge を Dependency（CMP-000055）の部位へ統合して廃止し、CMP-000080 Legend Item と Custom の部品 CMP-000081・082 を発行した。
その後、Layout の再編で CMP-000004・062・065 を Container（CMP-000061）・Scroll Bar（CMP-000083）へ統合して廃止し、CMP-000083・084 を発行した。
Workbench だけで使う部品は、その後 UDC-000001〜007 へ移した。
現在の公開は、Standard の69部品と Workbench の7部品である。
配置方式の区分はやめ、部品へ統合した。
単一面・二分割・三分割は内容の選択とは別に扱う。

## 個別設計の構成と導出

ソース管理のみ画面ID発行済み（内容は候補）。他は未採番。キーはこの定義内でのみ使う。

| キー | 領域 | 個別設計の候補 | 維持する範囲・分割理由 |
|---|---|---|---|
| K010 | K001 | 案件選択・現況・比較 | 閲覧用の比較集合と変更先の一件を分け、比較列と時点を保持 |
| K011 | K002 | 計画の流れ・候補詳細・期限見直し | 目的から残量へ展開し、変更中も旧期限を残す。担当・期間で絞る |
| K012 | K003 | 会議記録・論点詳細・宿題照会 | 会議の位置と報告番号を保持。依頼者の確認は閲覧と分け、削除は影響を別に提示 |
| K013 | K004 | 判断一覧・回答・節目の評価 | 未回答だけを辿れる。複数の回答単位を一つの同意にしない |
| K014 | K005 | 作業一覧・試行詳細・結果照会 | 試行履歴と目標を別階層にし、同じ作業を重複集計しない。再試行は照会と分離 |
| K015 | K006 | 手元の変更・履歴比較・送信確認 | 同名ファイルはパスと版で選択。履歴と動く差分を区別し、送信前に宛先を再確認 |
| K016 | K007 | 招待・管理一覧・変更確認・再確立 | 本人の再確認前に一覧を開示しない。後任申請・承認・引受は主体を切り替え、承認者に通常権限を付けない |
| K017 | K008 | 利用状況・依頼履歴・送信前確認 | 用途を保ち、送信や撤回で既に渡った内容が消えると見せない |
| K018 | K009 | 稼働影響・移行照合・廃止前確認 | 移行元と先の残務を並べ、閉鎖後も読める確認先を先に渡す |

<a id="coverage"></a>

**D案と各候補の対応**　下表の主キーは作業の起点。参照先も同じ仕事に関わる。タブ・表示状態は画面の発行単位にしない。共通設計は表示・操作の契約、各画面は対象・取得時点・権限・結果を所有する。

| 主：領域 → 個別候補 | 目的・対象条件 | 画面と見方／参照先 | 共通化する部分／画面固有の残件 |
|---|---|---|---|
| K001 → K010 | 使用先を選び今の判断を知る | 共通枠・サマリー。現況、AI要約と根拠、判断待ち（K013）、宿題（K012）を左、計画・進捗（K011）を右に保持 | 切替・状態・分割。実績なしを0とせず、重みや履歴がなければ未算出。案件横断比較は未具体化 |
| K002 → K011 | 計画と実績、所属を照合 | 「計画と作業」の日程・階層とサマリー。K014と同一対象 | 日付軸・開閉。候補採否、期限再設定、版とマイルストーンの関係は未確定 |
| K003 → K012 | トピックから依頼・宿題・報告・元議題を往復 | トピック（一覧／宿題）と会議（議題／議事録／前回宿題）。K010へ反映 | 絞り込みと編集保護。AIの整理と人の記録・報告確認・完了は別。候補振り分けは復活させない |
| K004 → K013 | 継続判断・受入。根拠と適用結果を区別 | 判断待ちから「計画と作業」の右詳細へ。K014の試行・証拠を照合 | 注意・確認。回答保存と実行制御は別。権限と適用失敗後の実挙動は未確認 |
| K005 → K014 | マイルストーン／目標／タスク／試行から仕事を探す | 「計画と作業」階層・日程・ボード・依存関係で選択と条件を共有。未所属・単発も保持。計画はK011、判断はK013 | 一覧詳細・選択復元。依存と関連、同一作業の集計、実行取消・回復は業務側 |
| K006 → K015 | 選択先の資料と版を読む | ファイル（ツリー、コード、Markdown）。K014の証拠と変更資料を参照 | ツリーと本文内検索。読取専用。変更専用画面、編集、文書索引は対象外 |
| K006 → K015 | 変更を確認し確定・共有する | [SCR-000021 ソース管理](../SCR-000021/screen_definition.md)：作業ツリー／変更レビュー／コミット履歴／サブモジュール／除外パターン。K010で作業先を指定 | 列内検索・複数選択・差分・下書き保護。比較元はDirectとの共通祖先、追跡先は設定値。部分変更の消失防止、送信は実接続前に検証 |
| K007 → K016 | 登録先と作業先を管理 | リポジトリ管理・作業領域管理。K010の選択と連動 | 登録、Isolation追加、表示名変更を区別。解除と削除は権限・対象名・実ファイルへの影響を個別に照合 |
| K007 → K016 | 本人・利用者と設定を管理 | ログイン、設定（AI選択の作業分類と個別指定）、ユーザー管理、プロフィール。K013の委任とは別 | 入力保護と差分。事前登録と既存利用者、停止、Gitホスト連携を分離。共通URL・Gmail／Google Workspace・初回7日は旧招待契約との差。限定回復は未再現 |
| K008 → K017 | 本人の選択・訂正・送信 | 未具体化。K016のプロフィールで代替しない | 宛先と範囲の確認。失効後の有効性は未確認 |
| K009 → K018 | 移行・廃止と引渡し | 未具体化。K016の登録解除とは別 | 影響一覧・残務と照会先。運用者の停止指示は範囲外 |

**要素からの引継ぎ**　K012 会議の登録では[独立選択](../CMP-000025/component_definition.md)を前回宿題に適用する。ラベルとキーで同じ一件だけを反転。持越し可否・候補と登録時の確定は会議側。K015 の変更行には追加せず、選択モードと表示対象を使う。K011／K014 は対象を共有しても日程の粒度・列幅、ボードの単位、階層の開閉、依存図の位置は別に保持する。K015 の文書位置・読取範囲、K016 の解除対象と再認証条件も画面側で具体化する。

<a id="main-content"></a>
### 主領域の方式と狭い幅の方法（候補）

各画面の主領域は[Main Content / Base](../CMP-000094/component_definition.md)から派生した方式を使い、狭い幅の見せ方は[レスポンシブ設計](../../Design_System/Products/Workbench/Guidelines/responsive.html)の3つの方法から選ぶ。
切替の幅（Breakpoint）は各画面が内容の最小幅から決める。
trial.27 で観察した切替の幅は観察の記録であり、値として引き継がない。

| 画面 | 主領域の方式 | 狭い幅の方法 | trial.27 との差 |
|---|---|---|---|
| サマリー | Main Content と Split View（状況・計画） | Stack と Section Navigation で節へ移る | 差なし |
| 計画と作業・トピック・会議・ファイル・管理 | Main Content と Split View（一覧・詳細） | DrillDown | 差なし |
| ソース管理（作業ツリー・変更レビュー・サブモジュール・除外パターン） | Main Content と Split View | DrillDown | 差なし |
| ソース管理（コミット履歴） | Main Content と Split View（履歴・変更・差分） | DrillDown で二段を進み戻る（履歴→変更→差分） | trial.27 は Tabs（履歴・変更・差分）で切り替える。SCR では差として記録し、見本は変えない |
| 設定 | Main Content と一つの領域 | 見せ方を変えない | 差なし |

### 領域の組み立てと追加候補の判断

|対応する場面|流用する範囲と固有の責務|独立させる条件・残る確認|
|---|---|---|
|K010 共通枠・サマリー|上部は対象選択と実行状況、側面は機能移動。状況と計画は[分割](../CMP-000092/component_definition.md)だけを共有し、判断の選択で計画を置換しない|狭幅での節移動後の独立した位置復帰に別の操作順が必要なら並列閲覧の方式を再検討|
|K011・K014 階層／K015 ファイル|開閉と行選択は既存部品。列を持つ仕事と、部分読込の単純な木を混同しない|展開範囲・親子移動・焦点復帰を比較。横方向の列移動と見出しの読み上げが必要な表形式は別契約|
|K011・K014 ボード・依存関係、K013 判断|列・ノードの名称、状態、件数を共用。依存・合流と回答の適用は画面側|列別の閲覧位置、親の開閉と合流の一意性、倍率を保つ選択を独立検証してから列・ノードと操作方式を分ける|
|K015 文書と変更|目次とアンカー復帰は文書内。折返しは二値切替。行番号・構文と[差分の連続閲覧](../CMP-000073/component_definition.md)の変更種別・区間は別。複数選択は一覧内に限定|見出しの開閉だけで復帰や行対応を維持できなければ見出し・コード領域を再分解。実証済みの範囲は画面の利用記録まで|
|K012 トピック・会議、K016 設定・管理|[下書き保護](../../Design_System/Products/Workbench/Guidelines/usage.html#actions)は消失直前だけ。対象確認の[配置](../CMP-000088/component_definition.md)と判断条件は分ける|長文の取消と入力エラーは入力・焦点を維持。権限喪失後の再開、削除対象名・適用範囲は実契約で再検証|
|K017・K018|試行に該当場面なし|他の管理操作から代替判定しない|

## 他の操作環境との接続

初回設定・本人回復と障害診断は運用CLIへ渡す。環境と照会先だけを引き継ぎ、業務情報や権限を渡さない。会議記録の機械連携では同じ記録の版を照合。宿題への進捗記入は成果物へ戻し、画面の確認操作で代替しない。閉鎖後の照会には先渡しした記録を使う。 関連する環境：[単体ツールCLI](../UI-000022/ui_definition.md)、[導入・運用・保守CLI](../UI-000023/ui_definition.md)。 CLIへの復帰・権限変更後の照合は未実証。

## 検証意図と下流への引き渡し

[組立後の継承確認](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#ds6)はソース管理と代表部品が対象。未組立の画面は個別設計時に担当者が同じ条件で再照合する。

候補の照合用。上流の条件を緩めない。状態の定義は情報設計、振る舞いは仕様、採用・移行は人の判断に残す。

画面展開時には[共通設計の再確認条件](../../../99_Roadmap/Changes/CHG-000083/ui-review/25_UI.md#element-analysis)に沿い、対象版・テーマ・書体・実寸、長文・大量件数、閲覧制限・無効操作、キーボードと読み上げ、タッチ、狭幅・実際の切替境界の前後、ブラウザ200%・400%を確認する。旧版の実測は引き継がない。

| 領域 | 確かめる反例 | 詳細で決めること |
|---|---|---|
| K001 | 許可された登録先と今回使う範囲を対照。登録やログイン成功だけでは内容へのアクセスを示さない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K002 | 残量と現在の期日を同時に読む。見直し候補から確定変更を分け、比較基準がなければ予測を出さない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K003 | 消す記録と残す関連作業を事前に確認。元の版が変われば破棄せず、一覧から消えただけでは削除を確定しない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K004 | 役ごとの成果と独立確認を対にして欠けた担当を示す。全員の終了を全体の受入と混同しない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K005 | 切断前の依頼を特定し受付・結果受領を別表示。接続回復で依頼を再送しない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K006 | ローカルで確定した履歴と送信先・到達点を対にして確認。送信結果が不明なら共有先を再照会し再送を既定にしない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K007 | 通常の最終管理者解除を止め、承認者不在のリスクも確認。資格終了と残務の引受を別に追い、緊急失効と混ぜない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K008 | 送信直前の宛先・内容と許可を照合し、変更時は選び直す。過去の送信成功を今回の許可にしない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |
| K009 | 閉鎖前に履歴・残務の引受先と未了を確認。閉鎖後は先渡しの記録から確認し、停止や物理削除で廃止済みとしない。 | 焦点復帰・狭幅の配置・操作制限。実測は未了 |

[選定後の照合・確認環境](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#d27-elements)を参照。縮小・狭幅・拡大は異なる条件。実機、読み上げ、ネイティブ実装、実認可の証拠に代えない。移植担当は元ID・定義版と資産版、移植先、模擬処理の除外、値通知・確定・復帰の接続差を照合する。暦・改行は適応可。選択数や消失範囲が変われば再設計。UI担当は階層・文書・依存図の入力方法決定時とK017・K018の具体化時に再分析し、それまでは横断再利用や該当範囲の引渡しを保留する。

### 試行と展開の判定

採用したD案では、サマリーで判断待ちと宿題を分け、計画と実績を照合する。「計画と作業」は階層・日程・ボード・依存関係で選択対象を共有する。個別の機能・権限・データ契約は、採用案と現行仕様の差を確認してから確定する。

| 段階 | 判定 | 根拠と次の確認 |
|---|---|---|
| G1 全体構成 | OPEN | 40目的・92場面と領域の対応は一致。限定入口・本人選択・移行の具体化と境界確認が残る |
| G2 共通の評価課題 | OPEN | 判断待ちのない日、単発作業から長い差分に戻る場合、管理不能時の入口も比較する。代表性は未承認 |
| G3 実表示比較 | OPEN | [比較記録](../../02_Visual_Design.html#trials)の観察はtrial.22。trial.27の実操作評価・代表性の確認を代替しない |
| G4 人の選定 | 採用 | [D案（trial.27）の選定記録](../../02_Visual_Design.html#trials)。未確認事項を合格とは扱わない。 |
| G5 展開 | OPEN | [K015／SCR-000021の組立検証](../SCR-000021/screen_definition.md)に限定。全画面・実サービス・通常引き渡しは未評価 |

選定がG1〜G3の通過より先行したため、改定案の通常順序とは異なる。今回の共通設計・画面は検証候補であり、選定を前工程の合格や全画面の発行根拠にしない。SCR-000021だけは人による個別指示で先行発行。

### 操作条件と根拠

組の提供条件はUC、段階間の引き継ぎはUX、情報の用途・項目と適用条件は[情報利用索引](../../../03_IA/01_Information_Architecture.md#情報利用索引)の同じ組で照合する。情報の参照は全面表示の指定ではない。

| 領域 | 仕事・組 | 利用段階 | 主体・方式 | 対象操作 |
|---|---|---|---|---|
| K002 | [UC-000006](../../Analysis/UC-000006/ui_analysis.md) 組B | [UX-000103](../../Analysis/UX-000103/ui_analysis.md)/K001 | 計画担当者／指定なし | 見直し時期を迎えた構想と判断状況を探す |
| K002 | [UC-000006](../../Analysis/UC-000006/ui_analysis.md) 組B | [UX-000103](../../Analysis/UX-000103/ui_analysis.md)/K002 | 計画担当者／指定なし | 見直し時期を迎えた構想と判断状況を探す |
| K002 | [UC-000024](../../Analysis/UC-000024/ui_analysis.md) 組B | [UX-000110](../../Analysis/UX-000110/ui_analysis.md)/K001 | 計画担当者／指定なし | 未完了の仕事をまとめて探し、次の扱いを選ぶ |
| K002 | [UC-000024](../../Analysis/UC-000024/ui_analysis.md) 組B | [UX-000110](../../Analysis/UX-000110/ui_analysis.md)/K002 | 計画担当者／指定なし | 未完了の仕事をまとめて探し、次の扱いを選ぶ |
| K002 | [UC-000024](../../Analysis/UC-000024/ui_analysis.md) 組B | [UX-000110](../../Analysis/UX-000110/ui_analysis.md)/K003 | 計画担当者／指定なし | 未完了の仕事をまとめて探し、次の扱いを選ぶ |
| K006 | [UC-000027](../../Analysis/UC-000027/ui_analysis.md) 組A | [UX-000107](../../Analysis/UX-000107/ui_analysis.md)/K002 | 人／画面 | ブランチと差分を確認する |
| K006 | [UC-000027](../../Analysis/UC-000027/ui_analysis.md) 組A | [UX-000107](../../Analysis/UX-000107/ui_analysis.md)/K003 | 人／画面 | ブランチと差分を確認する |
| K006 | [UC-000027](../../Analysis/UC-000027/ui_analysis.md) 組A | [UX-000107](../../Analysis/UX-000107/ui_analysis.md)/K004 | 人／画面 | ブランチと差分を確認する |
| K006 | [UC-000027](../../Analysis/UC-000027/ui_analysis.md) 組A | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K004 | 人／画面 | ブランチと差分を確認する |
| K003 | [UC-000028](../../Analysis/UC-000028/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K001 | 人／画面 | 会議記録・論点の登録、編集、削除、一覧、取得 |
| K003 | [UC-000028](../../Analysis/UC-000028/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K005 | 人／画面 | 会議記録・論点の登録、編集、削除、一覧、取得 |
| K003 | [UC-000028](../../Analysis/UC-000028/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K009 | 人／画面 | 会議記録・論点の登録、編集、削除、一覧、取得 |
| K003 | [UC-000028](../../Analysis/UC-000028/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K010 | 人／画面 | 会議記録・論点の登録、編集、削除、一覧、取得 |
| K003 | [UC-000028](../../Analysis/UC-000028/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K011 | 人／画面 | 会議記録・論点の登録、編集、削除、一覧、取得 |
| K006 | [UC-000029](../../Analysis/UC-000029/ui_analysis.md) 組A | [UX-000107](../../Analysis/UX-000107/ui_analysis.md)/K006 | 人／画面 | 確定した変更を送信する |
| K001 | [UC-000030](../../Analysis/UC-000030/ui_analysis.md) 組A・B | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K001 | 人／画面 | 案件の現況を把握する |
| K001 | [UC-000030](../../Analysis/UC-000030/ui_analysis.md) 組A・B | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K002 | 人／画面 | 案件の現況を把握する |
| K001 | [UC-000030](../../Analysis/UC-000030/ui_analysis.md) 組A・B | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K003 | 人／画面 | 案件の現況を把握する |
| K001 | [UC-000030](../../Analysis/UC-000030/ui_analysis.md) 組A・B | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K005 | 人／画面 | 案件の現況を把握する |
| K001 | [UC-000031](../../Analysis/UC-000031/ui_analysis.md) 組A | [UX-000108](../../Analysis/UX-000108/ui_analysis.md)/K006 | 作業を依頼する人／指定なし | 案件に属する作業先と基点を選ぶ |
| K001 | [UC-000031](../../Analysis/UC-000031/ui_analysis.md) 組A | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K002 | 作業を依頼する人／指定なし | 案件に属する作業先と基点を選ぶ |
| K002 | [UC-000032](../../Analysis/UC-000032/ui_analysis.md) 組A | [UX-000109](../../Analysis/UX-000109/ui_analysis.md)/K001 | 計画担当者／指定なし | 版と作業を区別して期限を設定・変更する |
| K002 | [UC-000032](../../Analysis/UC-000032/ui_analysis.md) 組A | [UX-000109](../../Analysis/UX-000109/ui_analysis.md)/K002 | 計画担当者／指定なし | 版と作業を区別して期限を設定・変更する |
| K002 | [UC-000033](../../Analysis/UC-000033/ui_analysis.md) 組A | [UX-000109](../../Analysis/UX-000109/ui_analysis.md)/K002 | 日程の判断者／指定なし | 残作業と期限を比べて見直す範囲を選ぶ |
| K002 | [UC-000033](../../Analysis/UC-000033/ui_analysis.md) 組A | [UX-000109](../../Analysis/UX-000109/ui_analysis.md)/K003 | 日程の判断者／指定なし | 残作業と期限を比べて見直す範囲を選ぶ |
| K003 | [UC-000034](../../Analysis/UC-000034/ui_analysis.md) 組B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K002 | 会議の参加者／指定なし | 決定候補の採否と行き先を選び、反映を確認する |
| K003 | [UC-000034](../../Analysis/UC-000034/ui_analysis.md) 組B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K003 | 会議の参加者／指定なし | 決定候補の採否と行き先を選び、反映を確認する |
| K003 | [UC-000034](../../Analysis/UC-000034/ui_analysis.md) 組B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K011 | 会議の参加者／指定なし | 決定候補の採否と行き先を選び、反映を確認する |
| K003 | [UC-000035](../../Analysis/UC-000035/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K001 | 人／画面 | 会議記録・論点の登録、編集、一覧、取得 |
| K003 | [UC-000035](../../Analysis/UC-000035/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K005 | 人／画面 | 会議記録・論点の登録、編集、一覧、取得 |
| K003 | [UC-000035](../../Analysis/UC-000035/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K009 | 人／画面 | 会議記録・論点の登録、編集、一覧、取得 |
| K003 | [UC-000036](../../Analysis/UC-000036/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K007 | 人／画面 | 会議記録の一覧、取得 |
| K003 | [UC-000037](../../Analysis/UC-000037/ui_analysis.md) 組B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K008 | 宿題の担当者／指定なし | 引き受けた宿題を選び、報告と確認状況を確かめる |
| K003 | [UC-000037](../../Analysis/UC-000037/ui_analysis.md) 組B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K011 | 宿題の担当者／指定なし | 引き受けた宿題を選び、報告と確認状況を確かめる |
| K003 | [UC-000037](../../Analysis/UC-000037/ui_analysis.md) 組C | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K008 | 宿題の依頼者／指定なし | 報告と結び付いた作業の進み具合と停止理由を見る |
| K003 | [UC-000037](../../Analysis/UC-000037/ui_analysis.md) 組D | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K008 | 宿題の依頼者／指定なし | 対象の報告を指定し、確認した内容を記録する |
| K003 | [UC-000038](../../Analysis/UC-000038/ui_analysis.md) 組A・B | [UX-000111](../../Analysis/UX-000111/ui_analysis.md)/K010 | 人／画面 | 会議記録・論点の削除 |
| K001 | [UC-000039](../../Analysis/UC-000039/ui_analysis.md) 組A | [UX-000112](../../Analysis/UX-000112/ui_analysis.md)/K001 | 複数案件の管理者／指定なし | 複数案件を一覧で比べ、根拠を調べる先を選ぶ |
| K001 | [UC-000039](../../Analysis/UC-000039/ui_analysis.md) 組A | [UX-000112](../../Analysis/UX-000112/ui_analysis.md)/K002 | 複数案件の管理者／指定なし | 複数案件を一覧で比べ、根拠を調べる先を選ぶ |
| K001 | [UC-000039](../../Analysis/UC-000039/ui_analysis.md) 組A | [UX-000112](../../Analysis/UX-000112/ui_analysis.md)/K003 | 複数案件の管理者／指定なし | 複数案件を一覧で比べ、根拠を調べる先を選ぶ |
| K004 | [UC-000041](../../Analysis/UC-000041/ui_analysis.md) 組B | [UX-000113](../../Analysis/UX-000113/ui_analysis.md)/K002 | 委任者／指定なし | 実行可能な範囲を照合し、続行の可否を確認する |
| K004 | [UC-000041](../../Analysis/UC-000041/ui_analysis.md) 組B | [UX-000113](../../Analysis/UX-000113/ui_analysis.md)/K005 | 委任者／指定なし | 実行可能な範囲を照合し、続行の可否を確認する |
| K004 | [UC-000042](../../Analysis/UC-000042/ui_analysis.md) 組A | [UX-000113](../../Analysis/UX-000113/ui_analysis.md)/K003 | 決定権限者／指定なし | 重大な影響を確認し、判断事項ごとに回答する |
| K004 | [UC-000042](../../Analysis/UC-000042/ui_analysis.md) 組A | [UX-000113](../../Analysis/UX-000113/ui_analysis.md)/K004 | 決定権限者／指定なし | 重大な影響を確認し、判断事項ごとに回答する |
| K004 | [UC-000042](../../Analysis/UC-000042/ui_analysis.md) 組A | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K008 | 決定権限者／指定なし | 重大な影響を確認し、判断事項ごとに回答する |
| K004 | [UC-000043](../../Analysis/UC-000043/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K001 | 依頼者／指定なし | 節目ごとに依頼範囲と実績を比較する |
| K004 | [UC-000043](../../Analysis/UC-000043/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K007 | 依頼者／指定なし | 節目ごとに依頼範囲と実績を比較する |
| K004 | [UC-000045](../../Analysis/UC-000045/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K004 | 分担を任せる人／指定なし | 役別の進行と独立確認の結果を比べて全体の完了を判断する |
| K004 | [UC-000045](../../Analysis/UC-000045/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K006 | 分担を任せる人／指定なし | 役別の進行と独立確認の結果を比べて全体の完了を判断する |
| K004 | [UC-000045](../../Analysis/UC-000045/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K007 | 分担を任せる人／指定なし | 役別の進行と独立確認の結果を比べて全体の完了を判断する |
| K004 | [UC-000045](../../Analysis/UC-000045/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K009 | 分担を任せる人／指定なし | 役別の進行と独立確認の結果を比べて全体の完了を判断する |
| K005 | [UC-000046](../../Analysis/UC-000046/ui_analysis.md) 組A | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K005 | 進行を追う人／指定なし | 依頼を一覧し、停止理由と判断の要否を確認する |
| K005 | [UC-000046](../../Analysis/UC-000046/ui_analysis.md) 組A | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K008 | 進行を追う人／指定なし | 依頼を一覧し、停止理由と判断の要否を確認する |
| K005 | [UC-000046](../../Analysis/UC-000046/ui_analysis.md) 組A | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K011 | 進行を追う人／指定なし | 依頼を一覧し、停止理由と判断の要否を確認する |
| K005 | [UC-000047](../../Analysis/UC-000047/ui_analysis.md) 組C | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K007 | 完了を判断する人／指定なし | 受入条件ごとに完了報告と実績を照合する |
| K005 | [UC-000048](../../Analysis/UC-000048/ui_analysis.md) 組B | [UX-000114](../../Analysis/UX-000114/ui_analysis.md)/K009 | 再開を決める人／指定なし | 残る作用を確認し、再試行か回復かを選ぶ |
| K005 | [UC-000048](../../Analysis/UC-000048/ui_analysis.md) 組B | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K009 | 再開を決める人／指定なし | 残る作用を確認し、再試行か回復かを選ぶ |
| K005 | [UC-000048](../../Analysis/UC-000048/ui_analysis.md) 組B | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K014 | 再開を決める人／指定なし | 残る作用を確認し、再試行か回復かを選ぶ |
| K005 | [UC-000049](../../Analysis/UC-000049/ui_analysis.md) 組C・D | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K007 | 人／画面 | 共有先で切断した依頼を照会する |
| K005 | [UC-000049](../../Analysis/UC-000049/ui_analysis.md) 組C・D | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K008 | 人／画面 | 共有先で切断した依頼を照会する |
| K001 | [UC-000050](../../Analysis/UC-000050/ui_analysis.md) 組A・B | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K001 | 人／画面 | 許可対象を確認して利用する |
| K001 | [UC-000050](../../Analysis/UC-000050/ui_analysis.md) 組A・B | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K002 | 人／画面 | 許可対象を確認して利用する |
| K001 | [UC-000050](../../Analysis/UC-000050/ui_analysis.md) 組A・B | [UX-000115](../../Analysis/UX-000115/ui_analysis.md)/K003 | 人／画面 | 許可対象を確認して利用する |
| K007 | [UC-000052](../../Analysis/UC-000052/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K004 | 管理者・管理担当／画面 | 権限に応じて一覧を読み、利用者・役割・登録先を変更する |
| K007 | [UC-000052](../../Analysis/UC-000052/ui_analysis.md) 組B | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K004 | 管理者／指定なし | 任意の承認者指定を記録・変更・解除する |
| K007 | [UC-000054](../../Analysis/UC-000054/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K007 | 招待された本人／外部ログイン | 共有画面で招待と本人を照合する |
| K007 | [UC-000057](../../Analysis/UC-000057/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K003 | 管理者・管理担当／指定なし | 共有環境で役別のAIを選び、有効な構成を確認する |
| K007 | [UC-000057](../../Analysis/UC-000057/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K004 | 管理者・管理担当／指定なし | 共有環境で役別のAIを選び、有効な構成を確認する |
| K007 | [UC-000057](../../Analysis/UC-000057/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K006 | 管理者・管理担当／指定なし | 共有環境で役別のAIを選び、有効な構成を確認する |
| K009 | [UC-000059](../../Analysis/UC-000059/ui_analysis.md) 組A | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K008 | 障害の調査者／指定なし | 画面が使えるときに停止の影響を受ける仕事を確認する |
| K008 | [UC-000064](../../Analysis/UC-000064/ui_analysis.md) 組A | [UX-000120](../../Analysis/UX-000120/ui_analysis.md)/K001 | 本人／指定なし | 自分のデータとAIの利用範囲を確認する |
| K008 | [UC-000064](../../Analysis/UC-000064/ui_analysis.md) 組A | [UX-000120](../../Analysis/UX-000120/ui_analysis.md)/K002 | 本人／指定なし | 自分のデータとAIの利用範囲を確認する |
| K008 | [UC-000064](../../Analysis/UC-000064/ui_analysis.md) 組A | [UX-000121](../../Analysis/UX-000121/ui_analysis.md)/K002 | 本人／指定なし | 自分のデータとAIの利用範囲を確認する |
| K008 | [UC-000065](../../Analysis/UC-000065/ui_analysis.md) 組A | [UX-000120](../../Analysis/UX-000120/ui_analysis.md)/K003 | 本人／指定なし | 自分の情報の訂正・削除を依頼する |
| K008 | [UC-000066](../../Analysis/UC-000066/ui_analysis.md) 組A | [UX-000120](../../Analysis/UX-000120/ui_analysis.md)/K004 | 本人／指定なし | 利用許可を変更・撤回し、未反映の範囲を確かめる |
| K008 | [UC-000066](../../Analysis/UC-000066/ui_analysis.md) 組A | [UX-000120](../../Analysis/UX-000120/ui_analysis.md)/K005 | 本人／指定なし | 利用許可を変更・撤回し、未反映の範囲を確かめる |
| K008 | [UC-000067](../../Analysis/UC-000067/ui_analysis.md) 組B | [UX-000121](../../Analysis/UX-000121/ui_analysis.md)/K003 | 外部送信を判断する人／指定なし | 送信先と情報を確認し、許可と結果を照合する |
| K008 | [UC-000067](../../Analysis/UC-000067/ui_analysis.md) 組B | [UX-000121](../../Analysis/UX-000121/ui_analysis.md)/K004 | 外部送信を判断する人／指定なし | 送信先と情報を確認し、許可と結果を照合する |
| K008 | [UC-000067](../../Analysis/UC-000067/ui_analysis.md) 組B | [UX-000121](../../Analysis/UX-000121/ui_analysis.md)/K007 | 外部送信を判断する人／指定なし | 送信先と情報を確認し、許可と結果を照合する |
| K009 | [UC-000075](../../Analysis/UC-000075/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K016 | CRDD管理者／指定なし | 管理範囲で使えるサービスと自分の仕事の可否を調べる |
| K009 | [UC-000075](../../Analysis/UC-000075/ui_analysis.md) 組C | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K016 | 一般利用者／指定なし | 自分が使えるサービスと仕事の実行可否を調べる |
| K009 | [UC-000075](../../Analysis/UC-000075/ui_analysis.md) 組D | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K016 | 利用者資格のあるホスト運用者／指定なし | 利用者として自分の仕事の実行可否を調べる |
| K009 | [UC-000076](../../Analysis/UC-000076/ui_analysis.md) 組B | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K017 | CRDD管理者／指定なし | 管理を許された範囲の停止影響を確かめる |
| K009 | [UC-000076](../../Analysis/UC-000076/ui_analysis.md) 組C | [UX-000117](../../Analysis/UX-000117/ui_analysis.md)/K017 | 一般利用者／指定なし | 自分の仕事への停止影響を確かめる |
| K007 | [UC-000077](../../Analysis/UC-000077/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K008 | 管理者／指定なし | 管理を継続できる人に引き継ぐ |
| K007 | [UC-000078](../../Analysis/UC-000078/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K009 | 正当に失効を指示できる人／指定なし | 緊急失効の反映を確かめる |
| K007 | [UC-000079](../../Analysis/UC-000079/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K010 | 後任候補／指定なし | 管理不能時に再確立を申請する |
| K007 | [UC-000079](../../Analysis/UC-000079/ui_analysis.md) 組B | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K011 | 事前指定された承認者／指定なし | 別人への再確立の可否を決める |
| K007 | [UC-000079](../../Analysis/UC-000079/ui_analysis.md) 組C | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K012 | 承認対象の後任者／指定なし | 承認後の本人確認と管理可否を確かめる |
| K007 | [UC-000080](../../Analysis/UC-000080/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K013 | 管理者／指定なし | 一人の利用を終え、残務を引き継ぐ |
| K009 | [UC-000081](../../Analysis/UC-000081/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K014 | 移行元・先の各管理者／指定なし | 移行先で利用を再開できる範囲を決める |
| K009 | [UC-000082](../../Analysis/UC-000082/ui_analysis.md) 組A | [UX-000116](../../Analysis/UX-000116/ui_analysis.md)/K015 | 管理者／指定なし | 廃止前に利用終了と引き渡しを確認する |

<details>
<summary>この環境で照合した情報と制約（分析への索引）</summary>

情報型：[IA-000007](../../Analysis/IA-000007/ui_analysis.md)、[IA-000032](../../Analysis/IA-000032/ui_analysis.md)、[IA-000038](../../Analysis/IA-000038/ui_analysis.md)、[IA-000039](../../Analysis/IA-000039/ui_analysis.md)、[IA-000040](../../Analysis/IA-000040/ui_analysis.md)、[IA-000089](../../Analysis/IA-000089/ui_analysis.md)、[IA-000091](../../Analysis/IA-000091/ui_analysis.md)、[IA-000113](../../Analysis/IA-000113/ui_analysis.md)、[IA-000114](../../Analysis/IA-000114/ui_analysis.md)、[IA-000115](../../Analysis/IA-000115/ui_analysis.md)、[IA-000116](../../Analysis/IA-000116/ui_analysis.md)、[IA-000117](../../Analysis/IA-000117/ui_analysis.md)、[IA-000118](../../Analysis/IA-000118/ui_analysis.md)、[IA-000119](../../Analysis/IA-000119/ui_analysis.md)、[IA-000120](../../Analysis/IA-000120/ui_analysis.md)、[IA-000121](../../Analysis/IA-000121/ui_analysis.md)、[IA-000122](../../Analysis/IA-000122/ui_analysis.md)、[IA-000123](../../Analysis/IA-000123/ui_analysis.md)、[IA-000127](../../Analysis/IA-000127/ui_analysis.md)、[IA-000128](../../Analysis/IA-000128/ui_analysis.md)、[IA-000129](../../Analysis/IA-000129/ui_analysis.md)、[IA-000130](../../Analysis/IA-000130/ui_analysis.md)、[IA-000131](../../Analysis/IA-000131/ui_analysis.md)、[IA-000133](../../Analysis/IA-000133/ui_analysis.md)、[IA-000136](../../Analysis/IA-000136/ui_analysis.md)、[IA-010001](../../Analysis/IA-010001/ui_analysis.md)、[IA-010003](../../Analysis/IA-010003/ui_analysis.md)、[IA-010004](../../Analysis/IA-010004/ui_analysis.md)、[IA-010006](../../Analysis/IA-010006/ui_analysis.md)、[IA-010009](../../Analysis/IA-010009/ui_analysis.md)、[IA-010010](../../Analysis/IA-010010/ui_analysis.md)、[IA-010015](../../Analysis/IA-010015/ui_analysis.md)、[IA-010023](../../Analysis/IA-010023/ui_analysis.md)、[IA-010033](../../Analysis/IA-010033/ui_analysis.md)、[IA-010034](../../Analysis/IA-010034/ui_analysis.md)、[IA-010045](../../Analysis/IA-010045/ui_analysis.md)、[IA-010046](../../Analysis/IA-010046/ui_analysis.md)、[IA-010047](../../Analysis/IA-010047/ui_analysis.md)、[IA-010048](../../Analysis/IA-010048/ui_analysis.md)、[IA-010049](../../Analysis/IA-010049/ui_analysis.md)、[IA-010050](../../Analysis/IA-010050/ui_analysis.md)、[IA-010052](../../Analysis/IA-010052/ui_analysis.md)、[IA-010053](../../Analysis/IA-010053/ui_analysis.md)、[IA-010054](../../Analysis/IA-010054/ui_analysis.md)、[IA-010055](../../Analysis/IA-010055/ui_analysis.md)、[IA-010056](../../Analysis/IA-010056/ui_analysis.md)、[IA-010058](../../Analysis/IA-010058/ui_analysis.md)、[IA-010060](../../Analysis/IA-010060/ui_analysis.md)、[IA-010061](../../Analysis/IA-010061/ui_analysis.md)、[IA-010129](../../Analysis/IA-010129/ui_analysis.md)、[IA-010158](../../Analysis/IA-010158/ui_analysis.md)、[IA-010179](../../Analysis/IA-010179/ui_analysis.md)、[IA-010180](../../Analysis/IA-010180/ui_analysis.md)、[IA-010181](../../Analysis/IA-010181/ui_analysis.md)、[IA-010182](../../Analysis/IA-010182/ui_analysis.md)、[IA-010183](../../Analysis/IA-010183/ui_analysis.md)、[IA-010184](../../Analysis/IA-010184/ui_analysis.md)、[IA-010187](../../Analysis/IA-010187/ui_analysis.md)、[IA-010188](../../Analysis/IA-010188/ui_analysis.md)、[IA-010189](../../Analysis/IA-010189/ui_analysis.md)、[IA-010190](../../Analysis/IA-010190/ui_analysis.md)、[IA-010191](../../Analysis/IA-010191/ui_analysis.md)、[IA-010199](../../Analysis/IA-010199/ui_analysis.md)、[IA-010200](../../Analysis/IA-010200/ui_analysis.md)、[IA-010201](../../Analysis/IA-010201/ui_analysis.md)、[IA-010202](../../Analysis/IA-010202/ui_analysis.md)、[IA-010203](../../Analysis/IA-010203/ui_analysis.md)、[IA-010204](../../Analysis/IA-010204/ui_analysis.md)、[IA-020001](../../Analysis/IA-020001/ui_analysis.md)、[IA-020003](../../Analysis/IA-020003/ui_analysis.md)、[IA-020004](../../Analysis/IA-020004/ui_analysis.md)、[IA-020005](../../Analysis/IA-020005/ui_analysis.md)、[IA-020006](../../Analysis/IA-020006/ui_analysis.md)、[IA-020007](../../Analysis/IA-020007/ui_analysis.md)、[IA-020008](../../Analysis/IA-020008/ui_analysis.md)、[IA-020009](../../Analysis/IA-020009/ui_analysis.md)、[IA-020010](../../Analysis/IA-020010/ui_analysis.md)、[IA-020011](../../Analysis/IA-020011/ui_analysis.md)、[IA-020012](../../Analysis/IA-020012/ui_analysis.md)、[IA-020013](../../Analysis/IA-020013/ui_analysis.md)、[IA-020014](../../Analysis/IA-020014/ui_analysis.md)、[IA-020015](../../Analysis/IA-020015/ui_analysis.md)、[IA-020016](../../Analysis/IA-020016/ui_analysis.md)、[IA-020018](../../Analysis/IA-020018/ui_analysis.md)、[IA-020020](../../Analysis/IA-020020/ui_analysis.md)、[IA-020021](../../Analysis/IA-020021/ui_analysis.md)、[IA-020022](../../Analysis/IA-020022/ui_analysis.md)、[IA-020023](../../Analysis/IA-020023/ui_analysis.md)、[IA-020024](../../Analysis/IA-020024/ui_analysis.md)、[IA-020025](../../Analysis/IA-020025/ui_analysis.md)、[IA-020026](../../Analysis/IA-020026/ui_analysis.md)、[IA-020027](../../Analysis/IA-020027/ui_analysis.md)、[IA-020028](../../Analysis/IA-020028/ui_analysis.md)、[IA-020029](../../Analysis/IA-020029/ui_analysis.md)、[IA-020030](../../Analysis/IA-020030/ui_analysis.md)、[IA-020032](../../Analysis/IA-020032/ui_analysis.md)、[IA-020033](../../Analysis/IA-020033/ui_analysis.md)、[IA-020034](../../Analysis/IA-020034/ui_analysis.md)、[IA-020035](../../Analysis/IA-020035/ui_analysis.md)、[IA-020036](../../Analysis/IA-020036/ui_analysis.md)、[IA-020037](../../Analysis/IA-020037/ui_analysis.md)、[IA-020038](../../Analysis/IA-020038/ui_analysis.md)、[IA-020039](../../Analysis/IA-020039/ui_analysis.md)、[IA-020040](../../Analysis/IA-020040/ui_analysis.md)、[IA-020041](../../Analysis/IA-020041/ui_analysis.md)、[IA-020042](../../Analysis/IA-020042/ui_analysis.md)、[IA-020043](../../Analysis/IA-020043/ui_analysis.md)、[IA-020044](../../Analysis/IA-020044/ui_analysis.md)、[IA-020045](../../Analysis/IA-020045/ui_analysis.md)、[IA-020046](../../Analysis/IA-020046/ui_analysis.md)、[IA-020047](../../Analysis/IA-020047/ui_analysis.md)、[IA-020048](../../Analysis/IA-020048/ui_analysis.md)、[IA-020049](../../Analysis/IA-020049/ui_analysis.md)、[IA-020050](../../Analysis/IA-020050/ui_analysis.md)、[IA-020051](../../Analysis/IA-020051/ui_analysis.md)、[IA-020052](../../Analysis/IA-020052/ui_analysis.md)、[IA-020053](../../Analysis/IA-020053/ui_analysis.md)、[IA-020054](../../Analysis/IA-020054/ui_analysis.md)、[IA-020055](../../Analysis/IA-020055/ui_analysis.md)、[IA-020056](../../Analysis/IA-020056/ui_analysis.md)、[IA-020057](../../Analysis/IA-020057/ui_analysis.md)、[IA-020058](../../Analysis/IA-020058/ui_analysis.md)、[IA-020059](../../Analysis/IA-020059/ui_analysis.md)、[IA-020060](../../Analysis/IA-020060/ui_analysis.md)、[IA-020061](../../Analysis/IA-020061/ui_analysis.md)、[IA-020062](../../Analysis/IA-020062/ui_analysis.md)、[IA-020063](../../Analysis/IA-020063/ui_analysis.md)、[IA-020064](../../Analysis/IA-020064/ui_analysis.md)、[IA-020065](../../Analysis/IA-020065/ui_analysis.md)、[IA-020066](../../Analysis/IA-020066/ui_analysis.md)、[IA-020067](../../Analysis/IA-020067/ui_analysis.md)、[IA-020068](../../Analysis/IA-020068/ui_analysis.md)、[IA-020069](../../Analysis/IA-020069/ui_analysis.md)、[IA-020070](../../Analysis/IA-020070/ui_analysis.md)、[IA-020071](../../Analysis/IA-020071/ui_analysis.md)、[IA-020072](../../Analysis/IA-020072/ui_analysis.md)、[IA-020073](../../Analysis/IA-020073/ui_analysis.md)、[IA-020074](../../Analysis/IA-020074/ui_analysis.md)、[IA-020075](../../Analysis/IA-020075/ui_analysis.md)、[IA-020076](../../Analysis/IA-020076/ui_analysis.md)、[IA-020077](../../Analysis/IA-020077/ui_analysis.md)、[IA-020078](../../Analysis/IA-020078/ui_analysis.md)、[IA-020079](../../Analysis/IA-020079/ui_analysis.md)、[IA-020080](../../Analysis/IA-020080/ui_analysis.md)、[IA-020081](../../Analysis/IA-020081/ui_analysis.md)、[IA-020083](../../Analysis/IA-020083/ui_analysis.md)、[IA-020084](../../Analysis/IA-020084/ui_analysis.md)、[IA-020085](../../Analysis/IA-020085/ui_analysis.md)、[IA-020086](../../Analysis/IA-020086/ui_analysis.md)、[IA-020087](../../Analysis/IA-020087/ui_analysis.md)、[IA-020088](../../Analysis/IA-020088/ui_analysis.md)、[IA-020089](../../Analysis/IA-020089/ui_analysis.md)、[IA-020090](../../Analysis/IA-020090/ui_analysis.md)、[IA-020092](../../Analysis/IA-020092/ui_analysis.md)、[IA-020093](../../Analysis/IA-020093/ui_analysis.md)、[IA-020094](../../Analysis/IA-020094/ui_analysis.md)、[IA-020095](../../Analysis/IA-020095/ui_analysis.md)、[IA-020096](../../Analysis/IA-020096/ui_analysis.md)、[IA-020097](../../Analysis/IA-020097/ui_analysis.md)、[IA-020108](../../Analysis/IA-020108/ui_analysis.md)、[IA-020110](../../Analysis/IA-020110/ui_analysis.md)、[IA-020111](../../Analysis/IA-020111/ui_analysis.md)、[IA-020112](../../Analysis/IA-020112/ui_analysis.md)、[IA-020113](../../Analysis/IA-020113/ui_analysis.md)、[IA-020114](../../Analysis/IA-020114/ui_analysis.md)、[IA-020115](../../Analysis/IA-020115/ui_analysis.md)、[IA-020116](../../Analysis/IA-020116/ui_analysis.md)、[IA-020117](../../Analysis/IA-020117/ui_analysis.md)、[IA-020118](../../Analysis/IA-020118/ui_analysis.md)、[IA-020119](../../Analysis/IA-020119/ui_analysis.md)、[IA-020120](../../Analysis/IA-020120/ui_analysis.md)、[IA-020121](../../Analysis/IA-020121/ui_analysis.md)、[IA-020122](../../Analysis/IA-020122/ui_analysis.md)、[IA-020123](../../Analysis/IA-020123/ui_analysis.md)、[IA-020124](../../Analysis/IA-020124/ui_analysis.md)、[IA-020125](../../Analysis/IA-020125/ui_analysis.md)、[IA-020126](../../Analysis/IA-020126/ui_analysis.md)、[IA-020127](../../Analysis/IA-020127/ui_analysis.md)、[IA-020128](../../Analysis/IA-020128/ui_analysis.md)、[IA-020129](../../Analysis/IA-020129/ui_analysis.md)、[IA-020130](../../Analysis/IA-020130/ui_analysis.md)、[IA-020131](../../Analysis/IA-020131/ui_analysis.md)、[IA-020132](../../Analysis/IA-020132/ui_analysis.md)、[IA-020133](../../Analysis/IA-020133/ui_analysis.md)、[IA-020134](../../Analysis/IA-020134/ui_analysis.md)、[IA-020136](../../Analysis/IA-020136/ui_analysis.md)、[IA-020137](../../Analysis/IA-020137/ui_analysis.md)、[IA-020138](../../Analysis/IA-020138/ui_analysis.md)、[IA-020139](../../Analysis/IA-020139/ui_analysis.md)、[IA-020161](../../Analysis/IA-020161/ui_analysis.md)、[IA-020163](../../Analysis/IA-020163/ui_analysis.md)、[IA-020164](../../Analysis/IA-020164/ui_analysis.md)、[IA-020165](../../Analysis/IA-020165/ui_analysis.md)、[IA-020166](../../Analysis/IA-020166/ui_analysis.md)、[IA-020167](../../Analysis/IA-020167/ui_analysis.md)、[IA-020168](../../Analysis/IA-020168/ui_analysis.md)、[IA-020169](../../Analysis/IA-020169/ui_analysis.md)、[IA-020170](../../Analysis/IA-020170/ui_analysis.md)

状態：[LIF-020001](../../Analysis/LIF-020001/ui_analysis.md)、[LIF-020012](../../Analysis/LIF-020012/ui_analysis.md)、[LIF-000006](../../Analysis/LIF-000006/ui_analysis.md)、[LIF-020014](../../Analysis/LIF-020014/ui_analysis.md)、[LIF-000007](../../Analysis/LIF-000007/ui_analysis.md)、[LIF-020010](../../Analysis/LIF-020010/ui_analysis.md)、[LIF-020002](../../Analysis/LIF-020002/ui_analysis.md)、[LIF-020009](../../Analysis/LIF-020009/ui_analysis.md)、[LIF-020006](../../Analysis/LIF-020006/ui_analysis.md)、[LIF-020005](../../Analysis/LIF-020005/ui_analysis.md)、[LIF-020011](../../Analysis/LIF-020011/ui_analysis.md)、[LIF-000003](../../Analysis/LIF-000003/ui_analysis.md)、[LIF-020016](../../Analysis/LIF-020016/ui_analysis.md)、[LIF-020018](../../Analysis/LIF-020018/ui_analysis.md)、[LIF-020015](../../Analysis/LIF-020015/ui_analysis.md)、[LIF-020003](../../Analysis/LIF-020003/ui_analysis.md)、[LIF-020017](../../Analysis/LIF-020017/ui_analysis.md)

関連性：[REL-000003](../../Analysis/REL-000003/ui_analysis.md)、[REL-000006](../../Analysis/REL-000006/ui_analysis.md)、[REL-020001](../../Analysis/REL-020001/ui_analysis.md)、[REL-020002](../../Analysis/REL-020002/ui_analysis.md)、[REL-020003](../../Analysis/REL-020003/ui_analysis.md)、[REL-020005](../../Analysis/REL-020005/ui_analysis.md)、[REL-020006](../../Analysis/REL-020006/ui_analysis.md)、[REL-020007](../../Analysis/REL-020007/ui_analysis.md)、[REL-020008](../../Analysis/REL-020008/ui_analysis.md)、[REL-020009](../../Analysis/REL-020009/ui_analysis.md)、[REL-020010](../../Analysis/REL-020010/ui_analysis.md)、[REL-020011](../../Analysis/REL-020011/ui_analysis.md)、[REL-020012](../../Analysis/REL-020012/ui_analysis.md)、[REL-020013](../../Analysis/REL-020013/ui_analysis.md)、[REL-020014](../../Analysis/REL-020014/ui_analysis.md)、[REL-020015](../../Analysis/REL-020015/ui_analysis.md)、[REL-020016](../../Analysis/REL-020016/ui_analysis.md)、[REL-020017](../../Analysis/REL-020017/ui_analysis.md)、[REL-020018](../../Analysis/REL-020018/ui_analysis.md)、[REL-020019](../../Analysis/REL-020019/ui_analysis.md)、[REL-020020](../../Analysis/REL-020020/ui_analysis.md)、[REL-020021](../../Analysis/REL-020021/ui_analysis.md)、[REL-020024](../../Analysis/REL-020024/ui_analysis.md)、[REL-020028](../../Analysis/REL-020028/ui_analysis.md)、[REL-020029](../../Analysis/REL-020029/ui_analysis.md)、[REL-020030](../../Analysis/REL-020030/ui_analysis.md)、[REL-020036](../../Analysis/REL-020036/ui_analysis.md)、[REL-020037](../../Analysis/REL-020037/ui_analysis.md)

横断確認：[MAP-000001](../../Analysis/MAP-000001/ui_analysis.md)、[MAP-000002](../../Analysis/MAP-000002/ui_analysis.md)、[MAP-000003](../../Analysis/MAP-000003/ui_analysis.md)、[MAP-000004](../../Analysis/MAP-000004/ui_analysis.md)

</details>

## Checklist

- [x] 選定版の画面・領域・要素を横断し、既存設計の不足、重複候補と未具体化を区別して第7・8・10章に反映した

- [x] 入口・失敗・復帰・件数増加と操作条件を候補に対応付けた
- [x] 全体比較と人による選定を経て各章を再照合した
- [ ] 別場面で共通化と例外を検証し、詳細設計への引き渡し範囲を確認した
