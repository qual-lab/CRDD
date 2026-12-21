# Discovery

承認者: Qual-Lab
再探索13件の[採用・UX移行の承認（2026-12-21、Qual-Lab）](../99_Roadmap/Changes/CHG-000083/channel-review/decisions.md#approval)
工程規則: [21_Discovery.md](../21_Discovery.md)

```text
個別の課題と仮説
    ↓ 困りごとごとにまとめ、誰がどの場面で何に困り、本当の問題は何かを理解する
探索記録（Analysis/EXP-*） ⇄ ドメイン理解（現在の仕事・役割・関係）
    ↓ 利用者の仕事をどこまで解決するか（範囲と、どの案でも守る条件）を決める
要求定義（Definitions/REQ-*）
    ├─→ UX                      採用・移行を承認した範囲を正式に渡す
    └─→ Quality Analysis / REQ   要求の検証義務・検証意図を確認する伴走分析
```

---

## 成果物一覧

| 成果物 | 説明 |
|---|---|
| [探索台帳](#current-discovery-map) | 誰が、どの場面で何に困り、何を解くべきか |
| [ドメイン理解](02_Domain_Understanding.md) | 利用者の現在の仕事と、そこで区別する役割・概念・関係 |
| [要求台帳](#requirement-register) | どこまで解決し、どの案でも何を守るか |
| [将来候補一覧](99_Product_Candidates.md) | まだ要求に採用していない候補と、保持する理由 |

<a id="current-discovery-map"></a>

---

## 探索台帳

| 探索ID | タイトル | 状態 |
|---|---|---|
| [EXP-000001](Analysis/EXP-000001/exploration.md) | 一度捨てた案と理由を、AIの次のセッションへ引き継げない | 完了 |
| [EXP-000002](Analysis/EXP-000002/exploration.md) | AIから求められる判断を、そろった材料で一度で決めたい | 完了 |
| [EXP-000003](Analysis/EXP-000003/exploration.md) | 伝えたとおりに作れても、それで困りごとが減るのか判断できない | 完了 |
| [EXP-000004](Analysis/EXP-000004/exploration.md) | 作るものが決まっても、利用者と場面ごとに必要なことが分からない | 完了 |
| [EXP-000005](Analysis/EXP-000005/exploration.md) | 体験が決まっても、どこに何を置くかを決められない | 完了 |
| [EXP-000006](Analysis/EXP-000006/exploration.md) | 要求が決まっても、操作した後の動きを実装の前に決めきれない | 完了 |
| [EXP-000007](Analysis/EXP-000007/exploration.md) | 文書がそろっても、工程の間で何を受け取り、何を戻すかが分からない | 完了 |
| [EXP-000008](Analysis/EXP-000008/exploration.md) | 履歴は残っているのに、一つの変更やリリースで、何を変え何を確かめたかをたどれない | 完了 |
| [EXP-000009](Analysis/EXP-000009/exploration.md) | AIの成果物の不備を、確認で潰しきれない | 完了 |
| [EXP-000010](Analysis/EXP-000010/exploration.md) | 人が文書を読んでも、何が言いたいのか読み取れない | 完了 |
| [EXP-000011](Analysis/EXP-000011/exploration.md) | 同じ規則がいくつもの場所に書き写され、どれに従えばよいかが分かれる | 完了 |
| [EXP-000012](Analysis/EXP-000012/exploration.md) | 小さな変更でも、重い記録や確認を省けない | 完了 |
| [EXP-000013](Analysis/EXP-000013/exploration.md) | CRDDや依存するものの新しい版を、ツールの版合わせや影響の確認なしには取り込めない | 完了 |
| [EXP-000014](Analysis/EXP-000014/exploration.md) | 画面の見た目を文章だけで決めていて、実装との食い違いに気付けない | 完了 |
| [EXP-000015](Analysis/EXP-000015/exploration.md) | 次の作業で、AIに今有効な手順を使わせられない | 完了 |
| [EXP-000016](Analysis/EXP-000016/exploration.md) | AIの「完了」の報告を信じられない | 完了 |
| [EXP-000017](Analysis/EXP-000017/exploration.md) | 後回しにした作業や将来の構想を、後で拾い上げられない | 完了 |
| [EXP-000018](Analysis/EXP-000018/exploration.md) | CRDDを公開しても、外の人から問題や提案を受け取れない | 完了 |
| [EXP-000019](Analysis/EXP-000019/exploration.md) | レビューと是正の往復を、少ない回数で終わらせられない | 完了 |
| [EXP-000020](Analysis/EXP-000020/exploration.md) | 今どこまで進み、何が止まっているかを、同じ尺度で示せず、複数のプロジェクトも見渡せない | 完了 |
| [EXP-000021](Analysis/EXP-000021/exploration.md) | AIが有力な案を自分から出せず、人が補い続ける | 完了 |
| [EXP-000022](Analysis/EXP-000022/exploration.md) | 試験が上流で決めたことから作られておらず、何を確かめたかが分からない | 完了 |
| [EXP-000023](Analysis/EXP-000023/exploration.md) | 機械的に見つけられる不備まで、人やAIが確かめなければならない | 完了 |
| [EXP-000024](Analysis/EXP-000024/exploration.md) | 製品に溜まった情報を外へ伝え、その反応を製品の改善に活かしたい | 完了 |
| [EXP-000025](Analysis/EXP-000025/exploration.md) | AIに外部の検索やAIを使わせると、機密情報をどこまで送ってよいか分からない | 完了 |
| [EXP-000026](Analysis/EXP-000026/exploration.md) | AIが外から取ってきた情報を、どこまで信じてよいか分からない | 完了 |
| [EXP-000027](Analysis/EXP-000027/exploration.md) | 複数のAIに、実装とレビューを一つの流れで分担させたい | 完了 |
| [EXP-000028](Analysis/EXP-000028/exploration.md) | 単発のタスクではなく、大きな単位でAIに仕事を任せたい | 完了 |
| [EXP-000029](Analysis/EXP-000029/exploration.md) | チャットAIとの壁打ちの内容を、コーディングエージェントへ直接渡したい | 完了 |
| [EXP-000030](Analysis/EXP-000030/exploration.md) | AIの作業のどこに時間や費用がかかったのか分からない | 完了 |
| [EXP-000031](Analysis/EXP-000031/exploration.md) | 会議の決定・宿題・論点を、会議をまたいでまとめられない | 完了 |
| [EXP-000032](Analysis/EXP-000032/exploration.md) | プロジェクトの確認とGitの操作を、別々のツールを行き来せずに一か所でしたい | 完了 |
| [EXP-000033](Analysis/EXP-000033/exploration.md) | 同じプロジェクトの中で、情報のクリアランスによって見せる範囲を分けたい | 完了 |
| [EXP-000034](Analysis/EXP-000034/exploration.md) | 版や作業に期限がないと、間に合うかどうかを判断できない | 完了 |
| [EXP-000035](Analysis/EXP-000035/exploration.md) | 共有の仕事場をいつ使えて、いつ安全に閉じられるか知りたい | 完了 |
| [EXP-000036](Analysis/EXP-000036/exploration.md) | 管理者が交代しても、共有環境を管理できる人を失いたくない | 完了 |
| [EXP-000037](Analysis/EXP-000037/exploration.md) | 利用を終えた人の資格と残った仕事を取り違えたくない | 完了 |
| [EXP-000038](Analysis/EXP-000038/exploration.md) | 共有先を切り替えた後も同じ仕事を続けたい | 完了 |
| [EXP-000039](Analysis/EXP-000039/exploration.md) | 共有をやめた後に誰も管理しない仕事を残したくない | 完了 |

<a id="requirement-register"></a>

---

## 要求台帳

| 要求ID | タイトル | 状態 | 探索ID |
|---|---|---|---|
| [REQ-000001](Definitions/REQ-000001/requirement.md) | 一度捨てた案と理由を含めた判断の経緯を、次のセッションのAIが踏まえられる | 採用 | [EXP-000001](Analysis/EXP-000001/exploration.md) |
| [REQ-000002](Definitions/REQ-000002/requirement.md) | AIが勝手に決めてはいけないことが、作業の前に分かる | 採用 | [EXP-000002](Analysis/EXP-000002/exploration.md) |
| [REQ-000003](Definitions/REQ-000003/requirement.md) | AIから求められる判断を、そろった材料で一度で決められる | 採用 | [EXP-000002](Analysis/EXP-000002/exploration.md) |
| [REQ-000004](Definitions/REQ-000004/requirement.md) | 作る前に、解くべき問題を確かめ、解き方の方針を選べる | 採用 | [EXP-000003](Analysis/EXP-000003/exploration.md) |
| [REQ-000005](Definitions/REQ-000005/requirement.md) | 作ったものが、その困りごとを解いたかを判断できる | 採用 | [EXP-000003](Analysis/EXP-000003/exploration.md) |
| [REQ-000006](Definitions/REQ-000006/requirement.md) | 利用者と場面ごとに、目指す体験を決めてから作れる | 採用 | [EXP-000004](Analysis/EXP-000004/exploration.md) |
| [REQ-000007](Definitions/REQ-000007/requirement.md) | 情報の単位と関係から、画面のどこに何を置くかを決められる | 採用 | [EXP-000005](Analysis/EXP-000005/exploration.md) |
| [REQ-000008](Definitions/REQ-000008/requirement.md) | ボタンを押した後に何が起きるか（失敗・取消を含む）を、作る前に決められる | 採用 | [EXP-000006](Analysis/EXP-000006/exploration.md) |
| [REQ-000009](Definitions/REQ-000009/requirement.md) | 前の工程から次の工程へ、意図と根拠を落とさずに渡せる | 採用 | [EXP-000007](Analysis/EXP-000007/exploration.md) |
| [REQ-000010](Definitions/REQ-000010/requirement.md) | 次の工程へ進む前に、人が成果物を確かめて承認できる | 採用 | [EXP-000007](Analysis/EXP-000007/exploration.md) |
| [REQ-000011](Definitions/REQ-000011/requirement.md) | 一つの変更の経緯を、記録を読み比べずに一続きにたどれる | 採用 | [EXP-000008](Analysis/EXP-000008/exploration.md) |
| [REQ-000012](Definitions/REQ-000012/requirement.md) | 作った担当（AI）とは別の確認者に、成果物を確かめさせられる | 採用 | [EXP-000009](Analysis/EXP-000009/exploration.md) |
| [REQ-000013](Definitions/REQ-000013/requirement.md) | 英語や専門用語に邪魔されず、自分の言語で読める | 採用 | [EXP-000010](Analysis/EXP-000010/exploration.md) |
| [REQ-000014](Definitions/REQ-000014/requirement.md) | どのAIを使っても、同じ規則で動かせる | 採用 | [EXP-000011](Analysis/EXP-000011/exploration.md) |
| [REQ-000015](Definitions/REQ-000015/requirement.md) | 変更の種類と大きさに応じて、通る経路と記録・確認の重さを選べる | 採用 | [EXP-000012](Analysis/EXP-000012/exploration.md) |
| [REQ-000016](Definitions/REQ-000016/requirement.md) | CRDDや依存するものの新しい版を、使う側への影響を確かめてから取り込める | 採用 | [EXP-000013](Analysis/EXP-000013/exploration.md) |
| [REQ-000017](Definitions/REQ-000017/requirement.md) | 画面の見た目を、実装の前に確かめて決め、実装と照らし合わせられる | 採用 | [EXP-000014](Analysis/EXP-000014/exploration.md) |
| [REQ-000018](Definitions/REQ-000018/requirement.md) | 同じ規則がいくつもの文書に書かれず、どれに従えばよいか迷わない | 採用 | [EXP-000011](Analysis/EXP-000011/exploration.md) |
| [REQ-000019](Definitions/REQ-000019/requirement.md) | データやAIをどう扱っているかを利用者が分かり、同意や設定を選べる | 採用 | [EXP-000005](Analysis/EXP-000005/exploration.md) |
| [REQ-000020](Definitions/REQ-000020/requirement.md) | 次の作業で、AIが今有効な手順を使える | 採用 | [EXP-000015](Analysis/EXP-000015/exploration.md) |
| [REQ-000021](Definitions/REQ-000021/requirement.md) | リリースごとに、変えたことと確かめたことをたどれる | 採用 | [EXP-000008](Analysis/EXP-000008/exploration.md) |
| [REQ-000022](Definitions/REQ-000022/requirement.md) | AIの「完了」の報告を、条件がすべて満たされた結果として信じられる | 採用 | [EXP-000016](Analysis/EXP-000016/exploration.md) |
| [REQ-000023](Definitions/REQ-000023/requirement.md) | 後回しにした作業や案を、後で拾い上げて完了まで追える | 採用 | [EXP-000017](Analysis/EXP-000017/exploration.md) |
| [REQ-000024](Definitions/REQ-000024/requirement.md) | 下流の工程で分かったことを、影響する上流の文書へ戻せる | 採用 | [EXP-000007](Analysis/EXP-000007/exploration.md) |
| [REQ-000025](Definitions/REQ-000025/requirement.md) | 外の利用者から、問題の報告や提案を受け取り、結果を返せる | 採用 | [EXP-000018](Analysis/EXP-000018/exploration.md) |
| [REQ-000026](Definitions/REQ-000026/requirement.md) | 規則や経緯が増えても、要点を短い時間で読み取れる | 採用 | [EXP-000010](Analysis/EXP-000010/exploration.md) |
| [REQ-000027](Definitions/REQ-000027/requirement.md) | 全部の規則を読まなくても、小さな問題から始められる | 採用 | [EXP-000010](Analysis/EXP-000010/exploration.md) |
| [REQ-000028](Definitions/REQ-000028/requirement.md) | レビューと是正の往復を、少ない回数で終わらせられる | 採用 | [EXP-000019](Analysis/EXP-000019/exploration.md) |
| [REQ-000029](Definitions/REQ-000029/requirement.md) | 進み具合と止まっているものを、同じ尺度で、どの入口からでも確かめられる | 採用 | [EXP-000020](Analysis/EXP-000020/exploration.md) |
| [REQ-000030](Definitions/REQ-000030/requirement.md) | 各工程の今の決定と未解決の点を、詳細を読む前に確かめられる | 採用 | [EXP-000007](Analysis/EXP-000007/exploration.md) |
| [REQ-000031](Definitions/REQ-000031/requirement.md) | 成果物を、その分野の専門の観点で確かめられる | 採用 | [EXP-000009](Analysis/EXP-000009/exploration.md) |
| [REQ-000032](Definitions/REQ-000032/requirement.md) | 何を確かめ、何を確かめていないかと、品質の今の状態が分かる | 採用 | [EXP-000022](Analysis/EXP-000022/exploration.md) |
| [REQ-000033](Definitions/REQ-000033/requirement.md) | 取り込んだCRDDの版に合うツールを、そのまま使える | 採用 | [EXP-000013](Analysis/EXP-000013/exploration.md) |
| [REQ-000034](Definitions/REQ-000034/requirement.md) | 変更ごとに、予定した確認と実際に行った確認が分かる | 採用 | [EXP-000012](Analysis/EXP-000012/exploration.md) |
| [REQ-000035](Definitions/REQ-000035/requirement.md) | 機械的に判定できる不備を、レビューの前に機械で見つけられる | 採用 | [EXP-000023](Analysis/EXP-000023/exploration.md) |
| [REQ-000036](Definitions/REQ-000036/requirement.md) | 外へ出す内容を、根拠とつなげたまま、強めずに出せる | 採用 | [EXP-000024](Analysis/EXP-000024/exploration.md) |
| [REQ-000037](Definitions/REQ-000037/requirement.md) | 公開後の反応を、次の探索に活かせる | 採用 | [EXP-000024](Analysis/EXP-000024/exploration.md) |
| [REQ-000038](Definitions/REQ-000038/requirement.md) | 外へ出す表現とプロダクトの見た目を、そろえられる | 採用 | [EXP-000024](Analysis/EXP-000024/exploration.md) |
| [REQ-000039](Definitions/REQ-000039/requirement.md) | 専門の判断を含む成果物を、有力な案と比べた理由と残る不確かさを添えて受け取れる | 採用 | [EXP-000021](Analysis/EXP-000021/exploration.md) |
| [REQ-000040](Definitions/REQ-000040/requirement.md) | AIに外部を使わせても、送る情報を許可した範囲にとどめられる | 採用 | [EXP-000025](Analysis/EXP-000025/exploration.md) |
| [REQ-000041](Definitions/REQ-000041/requirement.md) | 外から取ってきた情報を、確かめるまで事実や決定と区別して扱える | 採用 | [EXP-000026](Analysis/EXP-000026/exploration.md) |
| [REQ-000042](Definitions/REQ-000042/requirement.md) | 承認した目標の範囲では、承認を求められずに作業が続く | 採用 | [EXP-000002](Analysis/EXP-000002/exploration.md) |
| [REQ-000043](Definitions/REQ-000043/requirement.md) | 長期の構想の中で、今どこにいて次に何を見直すかが分かる | 採用 | [EXP-000017](Analysis/EXP-000017/exploration.md) |
| [REQ-000044](Definitions/REQ-000044/requirement.md) | 一つのタスクの中で役割を分け、複数のAIに分担させられる | 採用 | [EXP-000027](Analysis/EXP-000027/exploration.md) |
| [REQ-000045](Definitions/REQ-000045/requirement.md) | 複数のAIに任せた作業の範囲・結果・片付けを追える | 採用 | [EXP-000027](Analysis/EXP-000027/exploration.md) |
| [REQ-000046](Definitions/REQ-000046/requirement.md) | 壊れていることに、最後のE2Eより前に気付ける | 採用 | [EXP-000022](Analysis/EXP-000022/exploration.md) |
| [REQ-000047](Definitions/REQ-000047/requirement.md) | 会話やメモから作った文書でも、確かめた事実と未確定の点を見分けて読める | 採用 | [EXP-000010](Analysis/EXP-000010/exploration.md) |
| [REQ-000048](Definitions/REQ-000048/requirement.md) | 目標を渡し、節目まで複数のタスクとしてAIに進めてもらえる | 採用 | [EXP-000028](Analysis/EXP-000028/exploration.md) |
| [REQ-000049](Definitions/REQ-000049/requirement.md) | チャットAIとの壁打ちから、そのままリポジトリを読み書きし、コーディングエージェントへ作業を渡せる | 採用 | [EXP-000029](Analysis/EXP-000029/exploration.md) |
| [REQ-000050](Definitions/REQ-000050/requirement.md) | AIの作業の時間・費用・結果を、後で比べられる | 採用 | [EXP-000030](Analysis/EXP-000030/exploration.md) |
| [REQ-000051](Definitions/REQ-000051/requirement.md) | 共有の使い方が止まっても、一人での作業は続けられる | 採用 | [EXP-000029](Analysis/EXP-000029/exploration.md) |
| [REQ-000052](Definitions/REQ-000052/requirement.md) | 画面・MCP・HTTP APIのどこから操作しても、同じ意味と結果になる | 採用 | [EXP-000029](Analysis/EXP-000029/exploration.md) |
| [REQ-000053](Definitions/REQ-000053/requirement.md) | 会議をまたいで、論点・宿題・決定の今の状態と次のアクションを追える | 採用 | [EXP-000031](Analysis/EXP-000031/exploration.md) |
| [REQ-000054](Definitions/REQ-000054/requirement.md) | 複数のプロジェクトを見渡し、元の情報へたどれる | 採用 | [EXP-000020](Analysis/EXP-000020/exploration.md) |
| [REQ-000055](Definitions/REQ-000055/requirement.md) | プロジェクトの情報と作業ツリーを、行き来せずに一か所で扱える | 採用 | [EXP-000032](Analysis/EXP-000032/exploration.md) |
| [REQ-000056](Definitions/REQ-000056/requirement.md) | 複数のリポジトリを、一つのプロジェクトとして扱える | 採用 | [EXP-000033](Analysis/EXP-000033/exploration.md) |
| [REQ-000057](Definitions/REQ-000057/requirement.md) | 同じプロジェクトの中でも、人と権限に応じて見せる範囲を分けられる | 採用 | [EXP-000033](Analysis/EXP-000033/exploration.md) |
| [REQ-000058](Definitions/REQ-000058/requirement.md) | 版や作業に期限を設定し、日程の危うさを判断できる | 採用 | [EXP-000034](Analysis/EXP-000034/exploration.md) |
| [REQ-000059](Definitions/REQ-000059/requirement.md) | 設定済みの共有環境を起動し、利用を始めてよいか判断できる | 採用 | [EXP-000035](Analysis/EXP-000035/exploration.md) |
| [REQ-000060](Definitions/REQ-000060/requirement.md) | 共有環境を変えずに、いま何が使えるかを自分の立場で確かめられる | 採用 | [EXP-000035](Analysis/EXP-000035/exploration.md) |
| [REQ-000061](Definitions/REQ-000061/requirement.md) | 仕事への影響を見て共有環境を安全に停止し、残る処置を確認できる | 採用 | [EXP-000035](Analysis/EXP-000035/exploration.md) |
| [REQ-000062](Definitions/REQ-000062/requirement.md) | 管理者の交代や緊急失効の後も、正当な管理を続けられる | 採用 | [EXP-000036](Analysis/EXP-000036/exploration.md) |
| [REQ-000063](Definitions/REQ-000063/requirement.md) | 共有環境で一人の利用を終え、残った仕事を引き継げる | 採用 | [EXP-000037](Analysis/EXP-000037/exploration.md) |
| [REQ-000064](Definitions/REQ-000064/requirement.md) | 共有環境の移行後に、引き継げた範囲と利用再開の可否を判断できる | 採用 | [EXP-000038](Analysis/EXP-000038/exploration.md) |
| [REQ-000065](Definitions/REQ-000065/requirement.md) | 共有環境の利用を終了し、残る責任の引き渡しを確認できる | 採用 | [EXP-000039](Analysis/EXP-000039/exploration.md) |

---

## Checklist

- [x] 探索記録と要求定義を、台帳から一意にたどれる
- [x] 探索と要求の状態を決めた値で書き、実装・検証・リリースの状態を書いていない
- [x] 対象範囲の探索と要求を網羅したと、承認者が判断した
- [x] AIが人の話から組み立て直した探索について、人に確かめた結果を探索記録または変更記録に残した
- [x] 要求集合に、抜け、矛盾、組み合わせると実現できないものがなく、品質の観点（品質戦略の品質観点プロファイル。まだなければISO/IEC 25010の特性）で見て、品質上の懸念を要求の成立条件と検証意図に入れた
- [x] 台帳が、探索記録と要求定義の本文の写しになっていない
