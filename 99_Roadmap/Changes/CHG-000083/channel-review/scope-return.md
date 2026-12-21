# 利用経路を再確認した16組

[前回の照合](scope-review.md)で経路を特定できなかった13件の関連性を、同じ段階にあるUCではなく、誰が何のために操作するかで見直した。[この是正を含む版の採用と通常移行](../change.md#usage-review)をQual-Labが承認した。

| 関連性 | 照合した元の段階・UC | 判定 | 何をどこで扱うか |
|---|---|---|---|
| [REL-000004](../../../../03_IA/Definitions/REL-000004/rel_definition.md) | [UX-000102/K003](../../../../02_UX/Definitions/UX-000102/ux_definition.md#k003)・[UC-000004](../../../../02_UX/Definitions/UC-000004/uc_definition.md) | IA過剰 | 課題の当事者がAIの理解を訂正するのはK002。K003で採用案と元の問題を比べるのはUC-000005。 |
| [REL-020002](../../../../03_IA/Definitions/REL-020002/rel_definition.md) | [UX-000108/K005](../../../../02_UX/Definitions/UX-000108/ux_definition.md#k005)・[UC-000030](../../../../02_UX/Definitions/UC-000030/uc_definition.md) | UX不足 | 会議が属する案件に限り、当時の決定と現在の情報を時点・版で照合。現況の方が古ければ保留。 |
| [REL-020003](../../../../03_IA/Definitions/REL-020003/rel_definition.md) | [UX-000111/K004](../../../../02_UX/Definitions/UX-000111/ux_definition.md#k004)・[UC-000036](../../../../02_UX/Definitions/UC-000036/uc_definition.md) | IA過剰 | K004はUC-000034の決定と根拠の紐付け。記録を変更せずに振り返るのはK007。 |
| [REL-020006](../../../../03_IA/Definitions/REL-020006/rel_definition.md) | [UX-000111/K008](../../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)・[UC-000037](../../../../02_UX/Definitions/UC-000037/uc_definition.md) | UX不足 | 依頼者が宿題に明示された作業を読める場合に限る。停止理由と報告を比べるだけで、確認の記入・受入にはしない。 |
| [REL-020007](../../../../03_IA/Definitions/REL-020007/rel_definition.md) | [UX-000111/K008](../../../../02_UX/Definitions/UX-000111/ux_definition.md#k008)・[UC-000037](../../../../02_UX/Definitions/UC-000037/uc_definition.md) | 対応不足 | 担当者は期限・宿題・関連作業を日程の判断者に渡す。節目への影響はUX-000109のUC-000033で判断し、期限の変更はUC-000032に分ける。 |
| [REL-020009](../../../../03_IA/Definitions/REL-020009/rel_definition.md) | [UX-000106/K004](../../../../02_UX/Definitions/UX-000106/ux_definition.md#k004)・[UC-000013](../../../../02_UX/Definitions/UC-000013/uc_definition.md) | UX不足 | 見送り時の根拠と変わった前提を同じ問いの判断者へ返す場合のみ。差し戻しで再採用とはしない。 |
| [REL-020011](../../../../03_IA/Definitions/REL-020011/rel_definition.md) | [UX-000113/K002](../../../../02_UX/Definitions/UX-000113/ux_definition.md#k002)・[UC-000042](../../../../02_UX/Definitions/UC-000042/uc_definition.md) | 対応不足 | 人に判断が残る理由の照会ではなく、委任者がUC-000041で続行できる範囲を確かめる。 |
| [REL-020012](../../../../03_IA/Definitions/REL-020012/rel_definition.md) | [UX-000108/K003](../../../../02_UX/Definitions/UX-000108/ux_definition.md#k003)・[UC-000030](../../../../02_UX/Definitions/UC-000030/uc_definition.md) | UX不足 | 運営担当が同じ案件と時点の残件から停止理由と判断待ちを確かめる。記録不足と停止は別。 |
| [REL-020016](../../../../03_IA/Definitions/REL-020016/rel_definition.md) | [UX-000114/K001](../../../../02_UX/Definitions/UX-000114/ux_definition.md#k001)・[UC-000040](../../../../02_UX/Definitions/UC-000040/uc_definition.md) | IA過剰 | 委任範囲は前提。対象作業の照合はUC-000043と分担後のUC-000045が担う。 |
| [REL-020018](../../../../03_IA/Definitions/REL-020018/rel_definition.md) | [UX-000107/K006](../../../../02_UX/Definitions/UX-000107/ux_definition.md#k006)・[UC-000026](../../../../02_UX/Definitions/UC-000026/uc_definition.md) | IA過剰 | 手元だけで完結する作業には送信の事実がない。送信結果を調べるのはUC-000029。 |
| [REL-020018](../../../../03_IA/Definitions/REL-020018/rel_definition.md) | [UX-000107/K006](../../../../02_UX/Definitions/UX-000107/ux_definition.md#k006)・[UC-000028](../../../../02_UX/Definitions/UC-000028/uc_definition.md) | IA過剰 | 入口を替えても対象を保つ条件は残すが、会議の三入口を送信操作へ広げない。送信はUC-000029。 |
| [REL-020019](../../../../03_IA/Definitions/REL-020019/rel_definition.md) | [UX-000115/K008](../../../../02_UX/Definitions/UX-000115/ux_definition.md#k008)・[UC-000050](../../../../02_UX/Definitions/UC-000050/uc_definition.md) | IA過剰 | 本人と現在の利用資格は照会の前提。同じ依頼の受付を確認する操作はUC-000049。 |
| [REL-020020](../../../../03_IA/Definitions/REL-020020/rel_definition.md) | [UX-000114/K007](../../../../02_UX/Definitions/UX-000114/ux_definition.md#k007)・[UC-000031](../../../../02_UX/Definitions/UC-000031/uc_definition.md) | 対応不足 | 会話で戻り先と受領版を照らす範囲だけ。基点の一致は完了条件の成立ではなく、受入評価はUC-000047。 |
| [REL-020020](../../../../03_IA/Definitions/REL-020020/rel_definition.md) | [UX-000114/K007](../../../../02_UX/Definitions/UX-000114/ux_definition.md#k007)・[UC-000044](../../../../02_UX/Definitions/UC-000044/uc_definition.md) | UX不足 | 元の会話で依頼・試行と届いた版を照会する場合。結果を受け取っても自動では採用しない。 |
| [REL-020020](../../../../03_IA/Definitions/REL-020020/rel_definition.md) | [UX-000115/K009](../../../../02_UX/Definitions/UX-000115/ux_definition.md#k009)・[UC-000049](../../../../02_UX/Definitions/UC-000049/uc_definition.md) | IA過剰 | 切断前の依頼へ戻る照会はK008。結果を見て再試行か回復か決めるK009はUC-000048。 |
| [REL-020026](../../../../03_IA/Definitions/REL-020026/rel_definition.md) | [UX-000118/K003](../../../../02_UX/Definitions/UX-000118/ux_definition.md#k003)・[UC-000062](../../../../02_UX/Definitions/UC-000062/uc_definition.md) | UX不足 | 記録元が保存操作と観測元・時点を照合し、競合した既存記録を照会する。再実行・再保存とは別。 |

## 差し戻しの範囲

- UXの接点不足6組。既存操作を必要な段階に戻し、案件では停止根拠を読む前のK002も含める。保存結果は通常の照会と競合時の再照会を区別する。提供方式の追加はない。
- うち宿題は、担当者の報告、依頼者の閲覧（組C）、確認の追記（組D）を区別する。報告の受け渡しを完結するための二操作で、宿題の採否という新しい目的は追加しない。REL-020006は組Cのみ。組DはIA-020073への追記であり、確認の根拠は報告ごとに残す。専用画面を選ぶのはUX案で、要求による指定ではない。
- IA過剰7組は必要な前提・引き継ぎを残し、操作の二重計上をやめた。対応不足3組は既存操作に結び直した。製品の提供範囲外と判断した組はない。
- [情報利用索引](../../../../03_IA/01_Information_Architecture.md#情報利用索引)も承認した改訂版の投影。従来の250場面と追加14場面（案件9、宿題2、判断の差し戻し・会話の結果照会・保存の競合照会各1）を照合する。操作種別や用途から、権限・API・全面表示の義務を導かない。
