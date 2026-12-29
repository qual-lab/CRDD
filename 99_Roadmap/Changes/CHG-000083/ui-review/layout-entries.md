# 部品の公開入口の統一と、標準の配置の再編

- 関連する変更: [CHG-000083](../change.md)
- 前の変更: [定義書の一本化と、表示の計算の集約](definition-documents.md)
- 後の変更: [スタイル初期値の一本化と、配置で決めた属性の公開](initial-values.md)
- 状態: 設計候補。
  人のレビュー待ちで、工程規則の正式承認とは別に扱う。

## 目的

一つの部品が公開する入口を一つにし、標準の配置・操作・状態の保持を共通の部品が受け持つ。
画面は、標準の形を選び、中身と必要な差だけを書く。

## 7つの入口の移行

| 旧入口 | 移行先 | 保証するもの |
|---|---|---|
| Tabs の TabPanel | 新しい部品 [Tab Panel](../../../../04_UI/Definitions/CMP-000095/component_definition.md)（CMP-000095） | 離れた Tabs と本文の対応、焦点、読み上げ |
| Tabs の Anchor | 新しい部品 [Section Navigation](../../../../04_UI/Definitions/CMP-000096/component_definition.md)（CMP-000096） | 本文の中の節の移動、現在位置、手で送った後の追従 |
| List の ListMultiSelection | 新しい部品 [Multi Selection Control](../../../../04_UI/Definitions/CMP-000097/component_definition.md)（CMP-000097） | 複数選択の開始と終了、全選択、解除、操作の可否 |
| Text の TextCount | 新しい部品 [Count](../../../../04_UI/Definitions/CMP-000098/component_definition.md)（CMP-000098） | 件数の書式、表示と選択の意味、変化の通知 |
| Main Content の Single Pane | [Frame](../../../../04_UI/Definitions/CMP-000091/component_definition.md) の標準の構成 | 全幅、幅の制限、中央寄せ |
| Main Content の Split Pane | [Split View](../../../../04_UI/Definitions/CMP-000092/component_definition.md) | 左右の2領域、一方だけの表示、配分の復元 |
| Main Content の Three Pane | Split View | 3領域、一部だけの表示、中央の最小の幅、組み合わせごとの復元 |

追加の入口を書く `entries` と、配置で入口を選ぶ `entry` は、型・検査・利用関係・描画・見本の分岐ごとなくした。
別名の台帳は作っていない。

## 誰が値を持つか

| 値 | 持つ側 |
|---|---|
| Tabs の選択、選択の実体、件数 | 利用側 |
| 節の移動の現在位置 | Section Navigation |
| 領域の最初の配分・最小の長さ・見せ方 | 利用側が `regions` に書く |
| 利用者が動かした希望の配分 | Split View。`sizes` を渡した間は利用側 |
| 幅・最小の長さ・開閉で補正した表示の値 | どこにも覚えず、毎回計算する |
| 境界の実寸、ドラッグ、焦点 | 描画 |
| どの幅を狭いとするか | 利用側 |

## 公開契約の差

| 部品 | 差 |
|---|---|
| Frame | `Visibility`・`WidthWeight`・`HeightWeight` を加えた。Hidden は場所だけを残し、Collapsed は場所も空ける。どちらも中身の実体を保ち、操作と読み上げから外す |
| Split View | 領域の数を2に限る指定をやめ、`regions`・`direction`・`adjustable`・`narrow`・`sizes`・`reset` を加えた。旧 `ratio`・`min`・`max`・`folded` はなくした |
| Main Content | Variant を Base 一つにした。必須の `title` と、`views`・`actions`・`filter`・`panel`・本文を受ける。見出しは Page Header、枠は Container の Base を中に持つ |
| Tab Panel | `id`・`value` の組を、一組の `panel` にした |

画面の作業ツリーでは、上下の境界の読み上げ名が「ステージ済みの高さ」から「ステージ済みの変更の高さ」に変わる。
境界の名前を、直前の領域の名前から作るようにしたためである。

## 利用関係の増減

採用の記録との差は、Standard で69件から87件、Workbench で73件から94件に増えた。
採用の記録は変えていないため、部品を分けた分がそのまま差として出る。

| 向き | 増えた差 |
|---|---|
| なくなった利用 | List → Split Button、Filter Bar → Text、Main Content → Button・Tabs・Splitter、ソース管理の画面 → Page Header |
| 新しい利用 | 新しい4部品 → Frame・Text・Split Button、Split View → Button・Tabs・Tab Panel、Main Content → Container・Page Header・Tab Panel、Filter Bar → Count、ソース管理の画面 → Multi Selection Control・Count |

Main Content の Frame は、継承から中への配置に変わった。

## Tokenの増減

論理Token（部品・Variant・部位・属性・状態の組）は、Standard で24,968から26,855、Workbench で31,985から34,286に増えた。
Workbench の内訳は、なくなった829と、新しい3,130である。

| 主な増加 | 理由 |
|---|---|
| Split View 377、Multi Selection Control 380、Main Content の Base 376 | 中に置く部品の公開属性を、部品ごとの ID で受ける |
| 実行モニター252、Section Navigation 116、Tab Panel 65、Count 55 | 置く部品が増えた |
| Frame を継承する部品ごとに3 | 見せ方と、残りを分ける比 |

| 主な減少 | 理由 |
|---|---|
| Three Pane 325、Split Pane 324、Single Pane 40 | Variant をなくした |
| Tabs の Anchor 110 | 新しい部品へ移した |

描画に出るCSSの変数は6、宣言は2だけ増えた。
使われない論理Tokenは、描画へ出さない既存の処理による。

## 生成の注意

「確かめたい点」は79件から100件に増えた。
止める問題ではなく、判断の材料として示すものである。
この変更の前に0件だった型検査・静的検査は、0件のままである。

## 検証

| 確かめたこと | 結果 |
|---|---|
| 画面本体の要素の位置・大きさ・色（6テーマ、幅1440・880・390・320、5表示） | 120組。上下の境界の読み上げ名の違いを除いて一致 |
| 横のはみ出し | 0件 |
| 指示の合格条件（配分、復元、全幅、開閉、狭い幅、Esc、矢印、Home、End） | 29項目成功、失敗0件 |
| 配分の計算（幅1,200で34対28対38、600で34対40対26、戻すと元どおり） | 結合試験で成功 |
| 着手時の閲覧ページ | 193ページがすべて残り、4部品×2製品の8ページが増えた |

再現は、ビルダーのフォルダーで次を実行する。

```powershell
npm run check
```

```powershell
npm run test:run
```

```powershell
npm run build
```

## 未確認

- Safari・Firefox、実機のタッチ、読み上げソフト。
- 試行の記録（Trials）には、旧 `main_content.html#split-pane` への参照が残る。
  記録は書き換えない。
