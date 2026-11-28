# 最小ユーザー識別とRoleでRemote CROSの利用範囲を分ける

成果物種別: Discovery分析
探索ID: `EXP-000036`
状態: 要求採用
主な情報源・根拠: Remote CROSの利用境界、Credential発行と管理画面に関する人間理解の確認
判断する人: Qual-Lab
記録の性質: v0.22再Discoveryの判断履歴と2026-10-09〜11の途中見直し
下流の主要CHG: [CHG-000082 現在の途中見直し](../../../99_Roadmap/Changes/CHG-000082/change.md)
元の導入CHG: [CHG-000081 履歴](../../../99_Roadmap/Changes/CHG-000081/change.md)

> 現在の採用は、安定ユーザーID・管理者用表示名・Role・Credential紐付けに限定した最小管理である。一般的なアカウント管理へ拡張しない。

> 用語注記：当時の名称「CROS」は、現在の共有Serverを指す。

## 初回Host設定の採用判断 — 2026-10-11

人間は、Hostの明示初期化で管理用表示名を入力し、最初のadministratorユーザーをUUIDで作成し、そのユーザーの鍵を一度だけ表示する最小構成を採用した。通常Host回復は既存ユーザーの鍵交換2操作のままとし、初期化を回復の抜け道に使わない。一般的なアカウント管理やMCPへの鍵公開は追加しない。

未初期化確定時の初回設定と、既存状態・途中状態・観測不能を区別する。初回設定でRepository登録・公開設定・内容アクセスを暗黙付与しない。途中の既知事実は保持し、秘密再表示・自動再初期化を行わない。これは[当時の初回CROS設定](https://github.com/qual-lab/CRDD/blob/cdbca1106e486009ddfe3d551b2f62b26f18d230/01_Discovery/Definitions/REQ-000041/requirement.md#初回cros設定)の判断である。現行の初回設定と回復は[REQ-000041](../../Definitions/REQ-000041/requirement.md#hostでの初回設定と回復)を参照する。

以下の「初回方式は変更しない」「Bootstrap結合は後工程」の記述は各時点の判断履歴である。旧方式でも通常Host交換を初期化に置き換える意味ではなかった。

## 鍵交換の現在判断 — 2026-10-10

人間は、回復時に変更するのは鍵だけとし、通常リセット・管理者回復・全資格リセットを別の3処理にする必要性を確認した。AIは、管理者全員を一律失効する必然性が薄いことを説明し、「指定ユーザーの鍵交換」と「全員の鍵を無効化し、指定管理者の鍵を再発行」の2操作を提案した。人間はこの方針を採用した。通常管理とHost回復は認可・入口を分け、鍵交換の処理を共通にする。

| 対象・条件 | 現在の採用と結果 |
|---|---|
| 指定ユーザー | 既存userIdへ結び、対象ユーザーの旧有効資格すべてを失効して新資格を一度発行。他ユーザーの資格は維持 |
| 全員 | 全旧有効資格を失効し、指定した既存administratorへ新資格を一度発行。その管理者が他ユーザーへ再発行・再配布 |
| 通常管理／Host | 通常の鍵操作は現行administrator専用。Hostはログイン済みローカル操作者を信頼し、追加認証なしで明示確認を行う。同じ2交換操作を使う |
| 保持するもの | ユーザーID・表示名・Role・詳細権限・Repository登録・Product Data。回復専用ユーザーや追加権限を作らない |
| 停止条件 | 対象不明、既存管理者不存在、ユーザー・Role・権限設定破損、現在状態の確認不能では処置前停止 |
| 処置後の失敗 | 既知の失効範囲と発行結果不明を同じRecoveryに保持。rollbackやSecret再表示、開始済み取消完了を推定しない |

以前のAdministrator Recoveryによる管理者全員の一律失効、Full Access ResetによるRole初期化、特別Bootstrap再発行は現在方式として採用しない。鍵交換は認可設定破損の修復ではない。初回Server設定の方式はこの判断で変更しない。失効対象を限定する方が不要な再配布を避けられ、全漏洩時だけ全員交換を選べる。短所は全員交換後に他利用者の再設定が必要なこと、認可設定破損には別判断が必要なことである。

以下の2026-10-09判断のうち、最小ユーザー識別は維持する。回復方式と未決Bootstrap結合は今回の判断へ置き換える。要求正本は[REQ-000041](../../Definitions/REQ-000041/requirement.md)。Source・保存Schema・秘密Store・歴史Evidenceは未変更で、下流伝播と実装検証は別に必要である。

### 鍵管理の固定と公開入口の見直し — 2026-10-10

AIは6管理群の個別設定とadministratorだけへの初期許可を提案し、人間は一度承認した。その後、administratorの資格発行権限をOFFにする例外への追加ガードをAIが提案した。人間は、その設定自体が通常不要で、鍵の発行を管理者以外へ許可する意図はないと説明した。鍵の発行・失効・交換はadministrator専用の固定操作とし、RoleのON／OFF設定へ含めない判断に変更した。可変な鍵操作権限、発行権限を保護する追加設定ガードは採用しない。残る4管理群の可変性はこの判断で確定しない。

人間はHostへログイン済みのローカル操作者を信頼し、回復CLIに専用資格、追加認証、承認コードまたはOS管理者昇格を追加しないとした。既存ユーザー単位のOS管理RootとPath検証は維持し、任意Rootや別OSユーザーの状態への操作許可へ拡張しない。対象・影響の事前表示と明示確認は維持する。Host入口は鍵交換2操作に限定する。

鍵の発行・独立失効・交換は、秘密を返すか否かにかかわらずMCPへ公開しない。通常管理は同一Process Workbenchから内部能力を呼び、Host回復はローカル対話CLIを使う。MCPへのTool登録・Schema・dispatchを作らない。Source・保存Schema・秘密Store・過去Evidenceは未変更であり、UX以降の既存レビューは今回判断の成立根拠に流用しない。

## 最小ユーザー識別の採用判断 — 2026-10-09（回復方式は上記で更新）

CHG-000082第二段階のAccess Management再編に際し、人間は、ユーザーIDとCredentialを分け、Roleに詳細権限を持たせ、Credentialをリセットできる構造を提示した。続いて「誰向けのIDか分かるユーザーネームだけを持たせ、管理者が登録・変更し、Workbenchで認証ユーザーを見せるために使う。これ以上は拡充しない」と範囲を限定した。AIがUUID・表示専用名・Role・Credential紐付けの最小構成を返し、人間が継続を指示して採用した。

```text
Credential
    ↓
userId（UUID）── username（管理者用・Workbench表示用）
    ↓                 認証・権限判定には使用しない
Role
    ↓
Role詳細権限
    ↓
Exposureと実アクセスを満たす許可範囲
```

| 判断 | 現在の処置と理由 |
|---|---|
| Role別共有Credentialだけの運用 | 以前の採用。誰向けに発行したかを識別できず、ユーザーIDを保持したリセットの意図を満たさないため変更する |
| 最小ユーザー識別 | 採用。`userId`はUUIDで安定させ、管理者が表示名とRoleを設定する。リセットでID・Roleを保ち、旧Credentialを拒否する |
| 詳細権限のOwner | Roleに置く。Credentialやユーザーごとの追加権限を増やさず、次の認可で現行Role設定を使う |
| 一般的なアカウント管理 | 不採用。メール、Password、本人確認、自己登録・自己編集、申請、SSO／IdP、個人行動監査製品は現在の目的を超える |
| 保持する意図 | 軽量運用、Repository単体のCredential不要、管理能力から内容アクセスを推定しないこと、Secret保護、Host限定緊急Recovery、Product Data保持 |

現在の要求正本は[REQ-000041](../../Definitions/REQ-000041/requirement.md)。UUID版、表示名の構文・一意性、保存Schema、旧Credentialの移行／再発行、Bootstrapとユーザーの結合、詳細権限の語彙は後工程で決める。表示名は自然人の本人確認ではなく、同名や改名からIdentity・Authorityを推定しない。リセットだけで開始済み操作の取消を成立扱いしない。

この更新は要求の採用変更であり、UX／IA／UI／SPEC／詳細設計／Architecture／Quality、Source、保存Schemaと移行は未追従である。全工程の完成や既存Credentialの変更を意味しない。

## 以前の採用判断の記録

以下は途中見直し前の判断履歴であり、現在の認可仕様ではない。当時の「User管理なし」「Role別共有Credential」およびRole表記は履歴として保持する。現行仕様は上記の採用判断とREQ-000041を参照する。

> 当時の方針: CROSへ人間のアカウント管理を持ち込まない。Roleに紐づく共有Credentialを、安全に配布・保存・失効できる最小構造にする。

## 事前入力の理解確認

AIは当初、Credentialごとに接続主体を作り、接続申請をAdministratorが承認する方式を提案した。人間は、それでは実質的なユーザー登録となり、v0.22には重すぎると指摘した。

対話を通して、現在の意図を次のように確認した。

```text
AdministratorがRoleに紐づくCredentialを発行
        ↓
適切な利用者へBearer Secretを渡す
        ↓
利用者がWorkbench／MCPへ一度登録
        ↓
次回から保存済みCredentialで自動接続
```

管理するのはRoleとCredentialだけであり、User、Principal、接続申請、利用者承認、氏名、メールアドレスおよび人間との対応付けは管理しない。

## 本当の問題

Remote CROSでは、接続できることだけではManagement情報やSystem管理機能を誰へ開示してよいか決まらない。一方、これを解くためにUser Account、個人別Credential、部署、役職または承認Workflowを作ると、CROSがIAM製品になり、導入と管理が重くなる。

必要なのは本人確認ではなく、v0.22で必要な三つの利用範囲を、小さな運用で分離することである。

## Repository単体利用との境界

RoleとCredentialは、共有CROSへRemote接続するときだけ必要とする。利用者がアクセス可能なRepositoryをCloneまたはCheckoutし、そのRepository内でCodex、Claude Code、CLIその他のローカルToolを使う場合、CROS Credential、CROS RoleまたはCROS Serverへの登録を要求しない。

```text
Repository単体利用
  └ Filesystem／Gitの既存Accessで利用
     CROS Credentialなし

Shared／Remote CROS利用
  └ CROS CredentialからRoleを解決
     許可されたRepository Contextだけを投影
```

Repository内のファイルは、Repositoryへアクセスできる時点で閲覧可能である。CROS RoleをRepository内ファイルの暗号化、細粒度ACLまたは閲覧防止へ読み替えない。ManagementとDevelopmentの情報境界が必要な場合はRepositoryを分離し、CROSはRemote Federation時にその既存境界を越えない。

| Role | 主な利用範囲 |
|---|---|
| `Administrator` | Role、Credential、Repository登録その他のCROS System管理。Project内容は自動的に付与しない |
| `Management` | ManagementとDevelopmentのProject Context。見積、体制、契約等を含むManagement Repositoryを参照できる |
| `Developer` | DevelopmentのProject Context。日常的な開発利用の既定Role |

## 採用したCredential方式

Roleごとに一つ以上の共有Credentialを発行できる。Credentialは一つのRoleにだけ紐づき、RoleはServer側で解決する。Bearer文字列へRoleを自己申告させない。

```text
Credential
├ Credential ID
├ Role ID
├ Secret Digest
├ Active / Revoked
├ 発行日時
└ 任意の有効期限
```

利用者へ渡すのはCredential IDと十分に長いランダムなBearer Secretである。Serverは生のSecretを保存せず、受信Secretから計算したDigestを保存済みDigestと定数時間で比較する。Hash値そのものをBearerとして渡さない。

Credentialは発行時に一度だけ表示し、WorkbenchはOS Credential Store、MCP Consumerは接続先が提供する秘密値管理へ保存する。Repository、`.crdd`、Project Context、通常設定、Promptまたは会話履歴へ保存・表示しない。

Role変更や漏洩時は、新Credentialを発行し、利用側の切替後に旧Credentialを失効する。同じRoleへ新旧Credentialを一時的に発行できるため、停止せずローテーションできる。

## Access Recovery

通常の失効・再発行だけでは、すべてのAdministrator Credentialを失った場合、Role設定を誤って管理不能にした場合、またはCredential全体の漏洩が疑われる場合に復旧できない。そのため、Remote認証へ依存しないServerローカル限定のAccess Recoveryを持つ。

| 復旧段階 | 使用場面 | 処置 | 維持するもの |
|---|---|---|---|
| Administrator Recovery | 有効なAdministrator Credentialを失った | 既存Administrator Credentialを失効し、一度限りのBootstrap Administrator Credentialを再発行する | Role定義、通常Credential、Repository登録、Project Context |
| Full Access Reset | Role設定破損、広範な漏洩または認可状態を信頼できない | 全Credentialを失効し、標準三Roleを安全な既定値へ戻し、一度限りのBootstrap Administrator Credentialを再発行する | Repository内容、Project Context、CHG、Evidenceその他のProduct Data |

Access RecoveryはServer Host上の対話CLIからだけ開始し、Remote MCP、通常Workbenchまたは既存Credentialから実行しない。実行前に対象、失効するCredential数、戻すRole設定および保持するRepository Dataを表示し、OS上の管理Authorityを持つ人間の明示確認を必要とする。

復旧処理はServerの認可状態を排他的に更新し、途中失敗を成功へ畳まない。復旧Identity、開始理由、対象範囲、完了状態および再入場方法を秘密値なしで耐久記録へ残す。新しいBootstrap Secretは対話端末へ一度だけ表示し、通常Administrator Credentialを再発行した後に失効する。

## 管理入口

管理能力のOwnerはCROSであり、CLIとWorkbenchは同じ管理能力を利用する。CLIは初期化、Bootstrapおよび回復、Workbenchは通常のRole／Credential管理を担う。通常MCPへ管理Toolを混在させず、秘密値をChat Agentへ返さない。

```text
cros server init
        ↓
Bootstrap Administrator Credentialを一度だけ発行
        ↓
通常のRoleとCredentialを準備
        ↓
Bootstrap Credentialを失効
```

管理不能時は次の経路で戻す。

```text
Server Hostの管理者
        ↓ local interactive CLI
Access Recoveryの範囲を選択
        ↓ 明示確認
対象Credentialを失効／Roleを必要な範囲で復元
        ↓
Bootstrap Administrator Credentialを一度だけ再発行
        ↓
通常Credentialを再構築してBootstrapを失効
```

通常利用者にはAdministratorからEndpointとRoleに対応するCredentialを別経路で渡す。CROS内に申請・承認・ユーザー登録Workflowは作らない。

## 比較した代替

| 方式 | 利点 | 採用しない理由 |
|---|---|---|
| User Accountと個人別Credential | 個人単位の失効・監査ができる | CROSがUser管理と本人確認を所有し、v0.22の管理負担が大きい |
| 接続ごとのPrincipal | Client単位に分離できる | Userではない別IdentityとGrant管理が増え、現在の三分類には過剰 |
| CredentialへWorkspace Grantを個別設定 | 将来の組合せに柔軟 | Credentialごとの設定と管理画面が複雑になり、Role別共有運用の意図に合わない |
| Role別共有Credential | Userを持たず、三つの利用範囲を小さく分離できる | 個人監査ができず、漏洩時は共有者へ再配布が必要 |

Role別共有Credentialの短所は受容する。利用者単位の追跡、個別失効、外部IdP連携が必要になった場合は、v0.22のCredentialをUser Accountへ暗黙変換せず別Discoveryを行う。

## 既存要求への影響

[REQ-000011](../../Definitions/REQ-000011/requirement.md)が採用した`Credential → Workspace Grant → Repository Exposure`のうち、Credentialへ利用範囲を個別設定する部分は現在判断と一致しない。接続認証、Repositoryの実アクセス、部分可視および非開示は維持し、利用範囲の選択は`Credential → Role → Repository Role`へ置き換える。

この変更を[REQ-000041](../../Definitions/REQ-000041/requirement.md)として採用する。既存要求を黙って書き換えず、下流工程ではREQ-000041を現在の認可方式として優先する。

## 現在地と次への引き渡し

Remote接続で誰を管理するか、Credentialをどう発行・保持・照合・失効・回復するか、および三Roleの利用範囲は確認できた。次は、RepositoryがどのRole向けかを宣言する方法、同一Project Federationでの非開示、およびRole別Credentialを使うRemote MCPの失敗・再取得体験をUX以降で具体化する。

User登録、接続申請、個人追跡またはCredentialごとの任意Grantが必要になった場合は、本探索へ機能を足さず別Discoveryへ戻す。

### 鍵の有効期限の採用判断 — 2026-10-11

人間は、鍵を「期限なし、明示的な失効・交換まで有効」とする方針を採用した。有効期限を設定すると期限後に再発行・配布が必要になる代替と、期限なしでは漏れた鍵も明示失効まで有効になるリスクを示したうえで、期限なしを選択した。要求の正本は[REQ-000041](../../Definitions/REQ-000041/requirement.md)。現在認可、administrator専用の鍵操作、MCPへの鍵操作非公開は変更しない。採用判断から保存・発行・公開接続の実装成立を推定しない。

## Checklist

- [x] 情報源と、情報源から確認できる範囲を示した。
- [x] 事前入力からAIが意味を再構成した場合、AIの事前理解、人間の修正および確認後の現在理解を区別した。
- [x] 現在案を変え得る有力な代替または反証を人間と突き合わせるか、該当する案がない理由を示した。
- [x] 人間理解の確認と、要求・方針の採用判断を分けた。
- [x] 人間が抽象的な問題や要求を言語化できることを前提にせず、具体的な出来事、行動、迷い、回避策または比較から問題仮説を引き出した。
- N/A: 発言の少なさ、回答不能または沈黙は観測されず、管理負担と必要な三利用範囲を明示確認できたため — 発言の少なさ、回答不能または沈黙を、同意、問題不存在または要求採用へ読み替えていない。
- [x] 確認できた事実と、そこから導いた解釈・仮説を区別した。
- [x] 解決策ではなく、本質的な問題を説明した。
- [x] 技術名称を除いても、誰が何に困っているか理解できる。
- [x] 影響を受ける人または判断する人を特定した。
- [x] どのような変化を期待するか説明した。
- [x] 原因と解決に関する仮説を、事実として扱っていない。
- [x] 未確認事項と不確実性を明示した。
- [x] 人間による確認または判断が必要かを評価した。
- [x] 情報不足をAIの推測だけで補っていない。
- [x] 失敗、リスク、制約および対象外を評価した。
- [x] 採用、不採用、保留を区別した。
- [x] 次工程が保持すべき問題、変化および条件を示した。
- [x] 情報不足時にDiscoveryへ戻す条件を示した。
- [x] 因果、比較または時系列を図示する必要性を判定し、作成または理由付きN/Aとして処置した。
- N/A: 補足分析を使用していないため — 補足分析へ必須情報を退避していない。
