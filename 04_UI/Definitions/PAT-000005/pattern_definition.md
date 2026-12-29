# PAT-000005 複数ファイルの差分

成果物種別: パターン定義

- PAT ID: `PAT-000005`
- 定義版: 4
- 状態: 廃止・移行済み
- 後継: CMP-000073

現行参照：[Diff Viewer](../CMP-000073/component_definition.md)。以下は分割・統合前の履歴。
- 描画部品: CMP-000006
- 素材キー: expand-all collapse-all
- 技術キー: `Patterns/DiffViewing`
- 対象資産版: `ds.4`
- 旧版の操作見本は上記の後継へ統合。

## 目的と採否

比較の区分で同じパスを分け、変更単位の移動と行の対応を保つ。

対象を選択し、ファイル単位で開閉。対応行を同じ段で描き、左右比較と折り返しを独立に切り替える。既存の目的を維持し、組み合わせる部品と担当範囲を明示。[UI定義](../UI-000021/ui_definition.md#coverage)のD案 trial.27 を根拠とし、全体方針の選定と個別契約の採用を区別する。構成・操作条件・状態と型は上記の実寸見本で確認する。

## 構成部品

- [CMP-000004](../CMP-000004/component_definition.md) 第1版
- [CMP-000007](../CMP-000007/component_definition.md) 第2版
- [CMP-000006](../CMP-000006/component_definition.md) 第2版
- [CMP-000018](../CMP-000018/component_definition.md) 第1版

- [CMP-000012](../CMP-000012/component_definition.md) 第1版

## 共通利用と検証

ソース管理の画面から直接利用。別画面での共通性、支援技術、実サービスは未評価。[利用関係](../../02_Visual_Design.html#UI-000021~usage)・[確認結果と移行表](../../../99_Roadmap/Changes/CHG-000083/ui-review/review-results.md#split)。

## 変更履歴

第4版　前後の行番号とファイル・変更間の移動を加え、比較区分別に開閉を保持。

第3版　変更行は背景と記号で区別し、本文色を維持する。

第2版　目的とIDを保ち構成部品の参照を分離。第1版は移行表を参照。
