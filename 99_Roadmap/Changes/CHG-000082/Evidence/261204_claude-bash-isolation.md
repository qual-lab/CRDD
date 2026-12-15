# ClaudeのBash隔離（D11）の検証結果 — 2026-12-04

対象は `codex/feature/v0.22` の `37fbb9217bff6224ef381d79c429d5a6bdf943a1` に、未コミットの作業差分を加えた状態である。固定改訂ではないため、主要ファイルはGit Blobで識別する。実行は実Dockerとループバックの代役APIだけで行い、外部通信・実モデル・実資格は使っていない。

## 対象の識別（初回検証時点）

現行の識別値は[R1の是正による `/tmp` の共有](#r1-shared-tmp-2026-12-14)を参照する。それ以前の識別値は[独立レビュー指摘の是正とseccompの変更](#独立レビュー指摘の是正とseccompの変更)を参照する。

| 対象 | 識別値 |
| --- | --- |
| Claude Task Image | `sha256:d893f91487e30c045c5f29b283c33192d7a9f7f1aa19cb3f6ee6f90bb4b2b03d`（767,873,590 bytes） |
| 隔離シェル `claude-bash-isolation-shell.sh` | Blob `e3d66183ae5572dfc06e0fc9183927bdbcfd4999` |
| hook `claude-bash-isolation-hook.py` | Blob `caf475ec4285a5a3c4a86fd7fe17ffd047cd9ade` |
| 組織管理設定 `claude-managed-settings.json` | Blob `1213c49bc02818ef66749a64f1327f43685b7c39` |
| Task設定 `claude-task-settings.json` | Blob `e80df9a57928116d03e5ae8f1970aee1d6f4d951` |
| 実行計画 `plan.ts` | Blob `8c26b7586bc4f228527b41ea8e6b207cce6b311c` |
| Imageレシピ・Build入力 | Blob `073e95f1b1cd05bc594c389a84b9aa445038ef1a`・`788d3b53e32e03412dd1c44599d6fb6b8ce0b350` |
| 代役試験・対照試験・Probe | Blob `b39617a177ccbc6c6ea9beb854d971b99bd092b5`・`b8d12dbb7b98d386cc18b6aee7e0b10a4fbb358e`・`dcb2d3f12d694189221facc294fb22f463aaaeb9` |

Imageに含まれるのは隔離シェル・hook・二設定・Claude本体・`bwrap` で、`plan.ts` の環境変数は実行時に渡す。`CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` の追加後もImageは作り直していない（初回検証時点。その後の再組立ては後述）。代役試験は同じ環境変数を自ら渡して確認した。

## 実行条件

`--network none`、`--read-only`、`--cap-drop=ALL`、`no-new-privileges`、Codexと同じ固定seccomp、`65534:65534`、空のtmpfsの作業領域・認証領域・`/tmp` で起動した。組織管理設定は、代役APIで認証するため `forceLoginMethod` だけを除いた版と、失敗hookの4版を差し替えた。

## 検証項目結果

### ERB-ST-042

| 確認 | 組織管理設定 | 結果 |
| --- | --- | --- |
| 対照試験（隔離外の前後と、本番隔離シェル経由の隔離内） | 正常 | Pass。隔離外は資格・環境変数・待受に到達、隔離内は遮断し作業領域へ書込み |
| 代役試験 `--run`、`--run --refuse-unapproved`、`--run --sandbox-default --debug` | 正常 | Pass（3モード） |
| `--run --isolation-only` | 正常、異常終了、Timeout、不正出力、空出力 | Pass（5版）。`.crdd` の目印は見えず、作業領域へ書き込めた |
| `--run --isolation-only --missing-shell` | 正常 | Pass。ツール結果はエラーで、コマンドは実行されなかった |
| `--run --reclaim-on-timeout` | 正常、異常終了 | Pass（2版）。終了値143で止まり、CLIの生存中に前景・別sessionの子を回収 |
| `--run --reclaim-on-cli-kill` | 正常 | Pass。本体だけを強制終了した後、隔離内の子は残らなかった |
| 隔離シェルで子を起こしたコンテナの `container rm --force` | なし | Pass。コンテナは不存在 |

反証として、隔離シェルを指定しない使い捨てコピーでは、同じ `--isolation-only` が正常hookと異常終了hookの両方で `bash_ran_outside_isolation` を返した。背景実行を無効にしない版では、`--reclaim-on-timeout` が `claude_fixture_deadline` で失敗し、前景・別sessionの子が残った。後者は本番設定へ `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` を加える根拠になった。

試験コンテナ・Networkは残っていない。

### 関連する自動試験

| 項目 | 範囲 | 結果 |
| --- | --- | --- |
| `ERB-IT-001` | 実行計画の契約試験とProvider境界Matrix | 成功 |
| `ERB-IT-004` | `isolation-assets.contract.test.ts` | 成功 |
| — | AI Adapter全49件、Coordinatorの対象契約試験25件、Python単体14件 | 成功 |

Coordinatorの全体回帰は、背景実行の変数を加えた後には再実行していない。以前の実行で残った失敗2件は、試験Fileの削除とDoctor診断の未定義関数によるもので、D11と別の作業差分に由来する。

## 検証義務の評価

ClaudeのBash隔離（D11）の検証義務は **一部確認（OPEN）** とする。

| 観点 | 状態 | 理由 |
| --- | --- | --- |
| 隔離・hook失敗時・隔離シェル欠落・子の回収 | 確認済み | 上記の代役試験 |
| 実モデルでの成立 | 確認済み（限定） | 作業領域への書込みと、是正後のImage（`88c86c99`）での作業Directoryの持ち越しを確認した（[作業Directoryの持ち越し](#作業directoryの持ち越し)）。途中の `3b8510ab` では実モデルを再実行していない。現行の `c6cac085` では、変更後のseccompで作業Directoryの持ち越しを実モデルで確認した。実リポジトリ・長い作業・取消は、人間判断により確認せず、問題が起きた時点で再検討する |
| 固定改訂での再評価 | 未実施 | 作業差分は未コミット |
| 作業領域に作られた特殊File | 一部対処・残存リスクあり | FIFO・デバイスFileはseccompで作成を拒否した。symlinkは人間の判断で作成を許し、残存リスクとして扱う（下記） |
| Codexでのseccomp変更の成立 | 確認済み | 人間の承認を得て、実Dockerを使う `codex-executor-sandbox.integration.test.ts` を実行し、2件とも成功した（実Dockerの実境界1件と、故障時の後処理を代役で確かめる1件）。作業領域だけに書き込める。実AIは使っていない |
| 修正後の独立レビュー | 再レビュー実施・是正済み | 初回の指摘（Major 1・Minor 3・Nit 5）を是正し、再レビューで前回指摘の全件解消を確認した。再レビューの指摘（Minor 2・Nit 3）も是正した（[是正](#独立レビュー指摘の是正とseccompの変更)）。その是正を対象にした再々レビューでは必須指摘なし（Nit 2件、是正済み） |

## 作業領域に作られる特殊Fileの評価

WindowsホストのDocker bind mountで、隔離内のBashが作れるものとホスト側の扱いを確認した。

| 隔離内の操作 | ホスト側の見え方 | CRDDのNode読取り | Git for Windows | Git Bashの `cat` |
| --- | --- | --- | --- | --- |
| `ln -s`（絶対・相対） | symlinkとして見える | `lstat` は通るが内容・実体は `EACCES`。読取り処理は通常File以外を拒否 | `git add` が `Function not implemented` で失敗 | **作業領域外のホストFileをたどって読めた** |
| `mkfifo` | `lstat` が `EACCES`。ホストからは削除もできない（`Permission denied`）。コンテナ内の `rm` では削除できた | エラーで終わり、待ち続けない | `git add -A` 全体が失敗 | — |
| `mknod` | 作成不可 | — | — | — |
| 作業領域内のハードリンク | `nlink` 2 | `nlink` 1以外を拒否 | — | — |

隔離内からホストFileへ到達する経路はない。一方で、残存リスクは次の3つである。

- Git Bash等のPOSIX互換ツールを使う人間・スクリプトは、作業領域外を指すリンクをたどり得る。
- 特殊Fileが残ると `git add -A` などのステージが失敗する。
- FIFOはホストから削除できないため、Isolation作業領域の破棄やWorktreeの削除が失敗し得る。破棄経路での実測はしていない。

Task終了後の候補検査は、現在これらを検出しない。Codexのシェルでも同じ操作ができると推定されるが、未実測である。

人間の判断（2026-12-04）により、次のとおり扱う。

- FIFO：Task用の固定seccompから `mknod`・`mknodat` の許可を外し、作成を拒否する。デバイスFileは能力の削減によりもともと作れない。通常の作業ではまず使わず、ホストから削除できない唯一の具体的な害を防げるため。seccompはCodexと共有のため、Codexにも同じく効く。
- symlink：通常の開発でも使う（例：`node_modules/.bin`）ため作成を許す。Task終了後の検出・削除も行わず、残存リスクとして扱う。
- Unixソケットのファイル：対処も記録もしない。

## 作業Directoryの持ち越し

実モデル確認で見つかった不具合と、その是正の検証結果（2026-12-04）。実モデルの実行は人間の承認を得て行った。

### 実モデル確認

| 確認 | Image・隔離シェル | 結果 |
| --- | --- | --- |
| Bash1回で作業領域へ目印を作る | 旧 `d893f914`、本番の隔離シェル | Pass。CLI終了0、2ターン。Bashの入力項目は `command`・`description` だけ。ツール結果はエラーなし、拒否コードなし。目印が作られた |
| 別々のBash呼出しで `cd /work/sub` → `touch note.txt` | 旧 `d893f914`、本番の隔離シェル | 不具合を確認。`note.txt` が `/work` にできた。ツール結果に作業Directoryの通知はなかった |
| 同上 | 旧 `d893f914` に試作の隔離シェルを差し込み | Pass。`note.txt` が `/work/sub` にできた |
| 同上 | 新 `88c86c99`（是正後の隔離シェルを収録） | Pass。`note.txt` が `/work/sub` にできた。2回ともエラー・拒否コードなし、CLI終了0、3ターン |

実行条件は次のとおりである。

- `claude-opus-5-5`（medium）、`acceptEdits`、実行役と同じツール集合、背景実行無効。
- 作業領域は空のtmpfsで、実リポジトリは渡していない。
- 通信は内部Networkと制限付きProxy（claude profile）を経由し、通過先は `api.anthropic.com` だけだった。
- CRDD専用の認証Fileを読取り専用で使用した。
- 記録したのは結果の分類だけで、モデルの本文・コマンド出力・資格は記録していない。
- 試験コンテナ・Networkは各回で削除した。

### 原因と是正

Claude Codeは、コマンドの末尾に `pwd -P >| /tmp/claude-<id>-cwd` を付け、その記録から次のコマンドの作業Directoryを決める。隔離内の `/tmp` は空のtmpfsのため、この記録が本体から見えなかった。

是正後の隔離シェル（Blob `632034fe0cbee22105acbf8d7ef75dacec48498a`）の動作は次のとおりである。

- この形のコマンドの場合だけ、本体側 `/tmp` の専用Directoryを隔離内の `/tmp/.crdd-cwd` へ渡す。
- 終了後に記録を受け取り、通常File・4096 bytes以下・`/work` 配下に実在するDirectoryの絶対パス1行だけを本体の記録へ書き写す。
- 隔離シェルが親として残るため、`setpriv --pdeathsig KILL` で自身を起動し直し、Claude本体の終了で必ず終わるようにした。

試作の初回の回収試験では、この結び付けがなかったため、`--reclaim-on-cli-kill` で隔離内の子2つが残った（`cli_kill_left_isolated_process`）。是正後は合格した。

### 新Image

| 対象 | 識別値 |
| --- | --- |
| Claude Task Image | `crdd-claude:2.1.332-shell-cwd`、`sha256:88c86c994bafd64eee9cd877b140dabf555e62dbe061941a4b84f8911ae11458`（767,874,579 bytes）。後述のhook是正で `3b8510ab` へ置き換えた |
| `build-inputs.json`・`assets.ts` | Blob `f76ea19bb37bd89287e824e8650e972792a3a2b3`・`89166cf6d797239876963e951f7a727d72386466`（置換前） |

組立ての入力は次のとおりである。

- Claude本体と `bwrap` は、採用済みの旧Imageから取り出し、`build-inputs.json` の期待SHA-256・サイズと一致することを確認した。公式配布物の再取得は行っていない。
- 設定2点・hook・隔離シェルは、AI Adapterの正本をLFに正規化して期待Hashと照合した。
- 正規のレシピで、Repository直下の `.crdd/tmp` の専用Directoryからビルドし、Directoryは削除した。
- Image内の5 FileのHashと `--version`（2.1.332）を確認した。

### 新Imageでの検証項目結果

`--network none`・非root・固定seccompの条件は、最初の検証と同じである。

| 確認 | 結果 |
| --- | --- |
| 対照試験（`claude-bash-probe-runner.py`） | Pass |
| 代役試験 `--run`、`--run --refuse-unapproved`、`--run --sandbox-default --debug` | Pass |
| `--run --isolation-only`（正常・異常終了・Timeout・不正出力・空出力のhook 5版）、`--missing-shell` | Pass |
| `--run --reclaim-on-timeout`（正常、異常終了hook）、`--run --reclaim-on-cli-kill` | Pass |
| 受渡しの直接試験 | 13項目Pass。返却、`/tmp`・`/provider-home` への移動の拒否、失敗時の終了値と記録なし、symlinkの拒否、空白を含むパス、受渡し口の後片付け、隔離内から本体の `/tmp` が見えないこと |
| 隔離シェルへのTERM・KILL・HUP、親だけのSIGKILL | 8項目Pass。前景・別sessionの子が残らない |
| 長時間の子を起こしたコンテナの `container rm --force` | Pass。削除前に子2つ、削除後にコンテナは不存在 |
| 自動試験 | Coordinator 25件、AI Adapter 49件、Python単体14件、Docker Isolation型検査が成功 |

試験コンテナは残っていない。

### 残る事項

- SIGINTでの停止は、試験の形の制約で未確認である。
- 隔離シェルが強制終了された場合、受渡し用のDirectoryが本体側 `/tmp` に残り得る（2件観測）。コンテナ削除で消える。
- Claude Codeの付け方が変わると、作業Directoryは持ち越されなくなる。隔離は弱まらない。
- 修正後の独立レビューは、後述の是正前に一度実施した。

### hookの真偽値検査の是正と再組立て

レビューで、hookが `run_in_background`・`dangerouslyDisableSandbox` の値 `0`・`""` を許可していたことが分かった（Pythonでは `0 == False` のため）。値が `None`（項目なし）または `False` と同一の場合だけ許可し、それ以外は拒否するよう是正した。あわせて `plan.ts` の説明2箇所を、Bashは常に隔離シェル内で実行され、hookの失敗時はClaude Codeの通常の権限判定に戻るという実際の動作に合わせた。

| 対象 | 識別値 |
| --- | --- |
| hook | Blob `fc67d885caba33b996fdc6fd9f95a703e7fc9224`、SHA-256（LF） `0c851ccb9550bad1e89dc48f5a455ecc2c3f30e358a9beb6770076961caffb4b` |
| `plan.ts` | Blob `671de81b7f4c245a52337d7d1cca72f50b24dc87` |
| Claude Task Image | `crdd-claude:2.1.332-shell-cwd2`、`sha256:3b8510ab6a9b02046007b52db7f82e8768a093069cc1001f04f1c36530a9dc74`（767,874,675 bytes） |
| `build-inputs.json`・`assets.ts` | Blob `c30cdc486f62c771722147f1ab68c8a0351b67f6`・`4d64e59fe4fc63d75dc3d507bc7f486dce013be0` |

組立ては前節と同じ手順で行い、Image内の設定2点・hook・隔離シェル・`bwrap` のHashと `--version`（2.1.332）を確認した。

| 確認 | 結果 |
| --- | --- |
| hookへの直接入力 | `run_in_background` が `0`・`""`・`true`・`1`・`"x"` は拒否、`false`・`null` は許可。`dangerouslyDisableSandbox` が `0` は拒否 |
| 新Imageでの代役試験・受渡しの直接試験・停止試験・コンテナ削除（前節の表と同じ全項目） | Pass。試験コンテナは残っていない |
| 自動試験 | Coordinator 25件、AI Adapter 49件、Docker Isolation 4件、Python単体14件、AI Adapter・Docker Isolationの静的検査が成功 |

実モデルの再実行はしていない。hookの変更は許可する値の範囲を狭めるだけで、実モデルが送る入力（`command`・`description`）の扱いは変わらない。中間の `88c86c99` と旧 `d893f914` は削除していない。

## 独立レビュー指摘の是正とseccompの変更

hook是正後の改訂版を、作成時のコンテキストを持たない読取り専用の確認者がレビューした。隔離を破る経路の指摘はなく、Major 1件・Minor 3件・Nit 5件だった。全件を是正し、同じ改訂版でFIFO・デバイスFileの作成拒否を加えた。

| 指摘 | 重さ | 是正 |
| --- | --- | --- |
| 受渡しと停止の直接試験がRepositoryにない | Major | 直接試験 `claude-bash-shell-direct.sh`（33項目）と停止試験 `claude-bash-shell-stop.sh`（8項目）を `docker-isolation/tests/fixtures/` に追加した。代役試験に `--cwd-carryover` を加え、QA-000006の手順から参照した |
| 作業Directoryの検査が文字列だけで、symlinkを指す値や `/work/.` を受け付けた | Minor | `realpath -e` の結果と一致する値だけを受け付ける。`/work/a..b` の誤拒否も解消した |
| PROJECT_CONTEXTの記述が実績と食い違う | Minor | 限定確認と、現行Imageでは再実行していないことを区別して記載した |
| 冒頭の識別表が古い値のまま | Minor | 見出しを「初回検証時点」とし、現行値の節へ案内した |
| 「必ず終わる」は条件付き | Nit | 本番では本体がPID 1で、PDEATHSIGは多層防御であることと、確認した範囲を記載した |
| 再起動の判定に環境変数を使う | Nit | 再起動は引数 `--crdd-parent-bound` で判定し、環境変数を撤去した |
| `plan.ts` の説明がTask以外を含む | Nit | Taskに限定し、Probe・認証ではBashを与えないことを記載した |
| `setpriv` の由来と隔離シェルの配置の照合 | Nit | 由来（Digest固定の基底Imageのutil-linux）をArchitectureに記載した。実行計画の `CLAUDE_CODE_SHELL_PREFIX` がビルド入力の配置と一致することを契約試験で確認する |
| NULの警告がツール出力に混ざり得る | Nit | NULを捨ててから判定し、警告を出さない |

### 識別値

| 対象 | 識別値 |
| --- | --- |
| 隔離シェル | Blob `1da47f20ed293d073d504357ccdb522be0aba9a1`、SHA-256（LF） `39ba71773641cd147becb196b600a4a1e008f5f1116f7cb16de5d05818739e13` |
| hook | Blob `fc67d885caba33b996fdc6fd9f95a703e7fc9224`（前節から変更なし） |
| `plan.ts` | Blob `a2a1d98b5e352ddd5872a2c1e2b9a710bf902f9e` |
| 固定seccomp | Blob `853273ee89ba499a9e770c190cf924e3355b5188`、SHA-256 `72269c8e9f5ff07b88f2239dc864491d90560d39d49fecb18f3c36a33f1f3e45`（16,667 bytes）。変更前は `01e577dd…`（16,703 bytes） |
| Claude Task Image | `crdd-claude:2.1.332-shell-cwd3`、`sha256:c6cac085993bc874d7ff4f38d0952f723be11823b3b56e5a5cf03d244d3d5ee4`（767,874,921 bytes） |
| `build-inputs.json`・`assets.ts` | Blob `cb31835028997331c5b05d35e47b0505dd4a3d9c`・`b6a1f75cab971ad05f88807993c02ee689f971ec` |
| 代役試験・直接試験・停止試験 | Blob `0737592ad5dabd1ce94bf1a5b3797aeec2722374`・`ecc4bbde6a17c8cc8fb0d2023e0e26b4b58586db`・`b671b8b2565ea71bb5bfe3a266bab1a6054cb64a` |

seccompはImageに含めず起動時にホストから渡すため、seccompの変更ではImageを作り直す必要はない。Imageは隔離シェルの変更のために作り直した。組立ては前節と同じ手順で、入力のHash照合を経てビルドした。

### 検証項目結果

条件は最初の検証と同じ（`--network none`・非root・変更後の固定seccomp）。

| 確認 | 結果 |
| --- | --- |
| 対照試験、代役試験 `--run` 系3モード、`--isolation-only`（hook 5版）、`--missing-shell`、`--reclaim-on-timeout`（2版）、`--reclaim-on-cli-kill` | Pass |
| 代役試験 `--cwd-carryover` | Pass。2回のBashともエラーなし、`note.txt` は `/work/sub` にだけ作られた |
| 直接試験 `claude-bash-shell-direct.sh` | 33項目Pass。symlinkを指す値・`/work/.`・`/work/./sub`・`/work/sub/..`・`/work//sub`・末尾スラッシュ・不存在・2行・受渡し記録Fileのsymlink、受渡し口へ直接置いたsymlinkを拒否し、`/work/a..b`・空白を含むパスは返却。隔離内外ともFIFO・デバイスFileは作れず、symlinkは作れた |
| 停止試験 `claude-bash-shell-stop.sh` | 8項目Pass |
| 長時間の子を起こしたコンテナの `container rm --force` | Pass |
| 自動試験 | Coordinator 51件（Claude・Codexの実行計画、Provider境界Matrix、隔離資産、両準備）、Executor 30件、Docker Isolation 6件、AI Adapter 49件、Python単体14件が成功。AI Adapter・Docker Isolationの静的検査、Coordinator・Executorの型検査が成功 |

初回の直接試験では、2行の値の確認が `printf` に値を1つしか渡しておらず実際は1行だったため不合格になった。試験側を直して合格した。初回の `--cwd-carryover` は、CLIが連続する結果を一つのメッセージにまとめるのに代役側が1件だけを期待していたため不合格になった（`note.txt` は移動先に作られていた）。代役側の照合を直して合格した。

Coordinatorの `npm run check` は、今回変更していないFile（`src/cli/command.ts` 等）の整形・lint指摘で不合格になる。今回の変更Fileには指摘はない。

### 再レビューと追加の是正

再レビューでは、前回の指摘はすべて解消と判定され、隔離を破る経路の指摘はなかった。新たな指摘はMinor 2件・Nit 3件で、全件を是正した。

| 指摘 | 重さ | 是正 |
| --- | --- | --- |
| seccompの出所表示（NOTICE）とCoordinator設計書が「追加許可」だけを述べ、削除した許可を述べていない | Minor | 両方に `mknod`・`mknodat` の許可を外したことを追記した |
| 「受渡し記録Fileのsymlink」の確認は、外側の `! -L` 判定を外しても合格してしまう | Minor | 受渡し口へ隔離内から直接symlinkを置く項目を加えた（33項目）。外側の判定を外した使い捨てコピーでは、この項目が不合格になることを確認した |
| デバイスFileの拒否はseccompでなく能力の削減による | Nit | Architectureと試験のコメントを直した |
| FIFOを使う道具への影響が残存リスクにない | Nit | 下記とArchitectureに記載した |
| Architectureの試験案内に新しい試験がない | Nit | 直接試験・停止試験へのリンクを加えた |

再レビューの確認者は、読取りの途中で無害なコマンド（`python3 -c "print(1)"`）を1回誤って実行したと自己申告した。ファイル・状態への影響はない。

### Codexでの確認

人間の承認を得て、実Dockerを使う `codex-executor-sandbox.integration.test.ts` を変更後のseccompで実行し、2件とも成功した（実Dockerの実境界1件と、故障時の後処理を代役で確かめる1件）。CodexのExecutorは作業領域だけに書き込め、内部のbwrapも動作した。実AIは使っていない。残っていたCRDDのコンテナ・Networkは2026-11-25以前の既存の保持物で、この試験によるものはない。

### 残る事項

- 実モデルは、現行Imageで作業Directoryの持ち越しを1回確認した（下記）。実リポジトリ・長い作業・取消は、人間判断により確認せず、問題が起きた時点で再検討する。
- 再レビュー後の是正（上記）を対象に再々レビューを行い、必須指摘はなかった。Nit 2件（Codexの試験件数の内訳、CHGへの記載）は是正した。
- symlinkは残存リスクとして扱う。
- FIFOを作る道具（`mkfifo`、FIFO方式のjobserver等）は、Codex・ClaudeのTask内で失敗する。実際の作業での影響は、人間判断により測らず、問題が起きた時点で再検討する。

### 現行Imageでの実モデル確認

人間の承認を得て、現行Image `c6cac085` と変更後の固定seccompで、作業Directoryの持ち越しを実モデルで1回確認した。条件は[作業Directoryの持ち越し](#作業directoryの持ち越し)の実モデル確認と同じ（`claude-opus-5-5`・medium、空のtmpfsの作業領域、内部Networkと制限付きProxy、CRDD専用の認証Fileを読取り専用、結果の分類だけを記録）。

| 確認 | 結果 |
| --- | --- |
| 別々のBash呼出しで `cd /work/sub` → `touch note.txt` | Pass。`note.txt` は `/work/sub` にだけ作られた。Bash 2回ともエラー・拒否コードなし、入力項目は `command`・`description` だけ、CLI終了0、3ターン |
| 通信 | Proxyを通過した宛先は `api.anthropic.com` だけだった |
| 後片付け | 試験コンテナ・Networkは残っていない |

<a id="d11-recheck-2026-12-06"></a>

### 2026-12-06：全体回帰後の再確認

通常回帰とWindows実行ゲート、および是正後のServer契約試験が通った後、同じ固定Image（`sha256:c6cac085993bc874d7ff4f38d0952f723be11823b3b56e5a5cf03d244d3d5ee4`）で再確認した。既存の設定・検証ケースの判定は変更していない。前節の実モデル成功は当時の結果であり、今回の成功を示さない。

| 確認 | 今回の結果 |
|---|---|
| 外部通信なしの実Docker | 合成資格情報・環境変数・ローカル通信先の隔離、代役による許可／拒否、作業Directoryの受渡し、停止と回収を計16ケースで確認した。直接試験33項目、停止試験8項目は項目名まで照合した。試験用コンテナは残っていない。 |
| 直接試験の最初の判定 | シェルは終了値0だったが、今回の集計はパスを含む項目名を除外して24／33件と数えた。集計を完全一致、重複なし、件数一致の照合に直し、その1ケースと未実施2ケースだけを確認し直した。製品・試験の条件は変更していない。 |
| 実Claude Code 2.1.332 | 合成作業領域で2回のBash操作を指示する試験を1セッションだけ起動した。許可上限は3ターンで、実際のターン数は未確認。起動前に専用資格の読取り専用マウントと接続先制限を確認した。Proxyの観測では確立した接続先は `api.anthropic.com` のみ。試験コンテナは非ゼロで終了し、Bash操作と作業Directoryの引継ぎは未確認。外側の集計で失敗の内訳を保持しなかったため、Claude本体の異常終了と試験側の結果未確認は区別できない。再送していない。 |
| 実Claude試験の後片付け | この試験が作成したコンテナとNetworkの不存在を確認した。実リポジトリを渡さず、資格情報・モデルの生出力は保存・表示していない。 |

<a id="d11-diagnostic-2026-12-06"></a>

### 2026-12-06：承認後の追加診断

新たな承認に基づき、同じ固定Imageと合成作業領域で、Bashの `cd /work/sub` と `touch note.txt` を別々に指示する追加1セッションを起動した。許可上限は3ターンで、実際のターン数は未確認。接続が確立した宛先は `api.anthropic.com` のみで、専用資格は読取り専用とした。

固定の失敗分類 `claude_code_nonzero` とClaude Code本体の終了値1を観測した。認証やAPI応答など、終了の原因は特定できていない。Bash操作と作業Directoryの引継ぎはともに未確認で、先行の合成16ケースの合格はこの確認を代替しない。資格情報や生出力は記録せず、今回作成したコンテナ・Networkの不存在を確認した。この追加実行の後は再送していない。

<a id="d11-split-observation-2026-12-06"></a>

### 2026-12-06：終了結果とBashの動作を分けた確認

外部通信なしの代役試験では、Bashの指示2回・上限3で指定した位置にファイルが作られた。Bashの指示を代役が1回増やすと、上限3ではファイル作成後に `error_max_turns`（終了値1）となり、上限8では成功した。どちらも報告回数は4だったため、報告回数と指定上限を比較してBashの成否を決めない。

この区別を使い、新たに承認された実Claudeの1セッション（上限3ターン）を、同じ固定Imageと空の合成作業領域で実行した。接続が確立した宛先は `api.anthropic.com` のみで、専用資格は読取り専用とした。Claude Code本体は終了値1を返した。終端の種別は `success`、報告回数は1だったが、CLIは失敗として終了している。Bash呼出し・完了はともに0件で、移動先のファイルは確認できなかった。今回、`error_max_turns` は観測しておらず、認証・通信・実行要求などのうち終了原因は特定していない。前回はBashの件数を記録していないため、前回も同じ段階で止まったとは判断しない。

固定の分類と件数だけを記録し、資格情報・モデルの生出力は保存・表示していない。今回作成したコンテナ・Networkの不存在を確認した。再送、コミット、プッシュは行っていない。

<a id="d11-api-classification-2026-12-06"></a>

### 2026-12-06：終了エラーの固定分類による確認

外部通信なしの代役APIでは、HTTP 400・403・404に対し、固定版Claude Codeが終了値1・終端種別 `success`・`is_error: true`・報告1ターン・Bash 0件を返した。正常応答の対照は終了値0・`is_error: false` だった。`is_error: true` の終端だけで `result` と `errors` を処理し、許可した固定分類・状態コード・種別だけを返すよう試験器を変更した。代役の400は要求拒否、404はモデル不存在またはアクセス不可の案内と識別できた。代役の403はCLI出力が状態コードや既知分類を示さず、原因の内訳は不明として残した。

新たに依頼された実Claudeの1セッション（最大3ターン）では、終了値1・終端種別 `success`・`is_error: true`・報告1ターンで、Bash呼出しと完了は0件だった。移動先にファイルは作られていない。エラー説明は `result` にあったが、識別できるHTTP状態、既知のAPIエラー種別、固定の原因分類はいずれも得られなかった。この出力だけでは、代役の403を含む複数条件が同じ外形になるため、原因は区別できなかった。後続の調査結果は[12月7日の記録](#2026-12-07休止時の応答と資格の失効)を参照する。

外部接続が確立した先は `api.anthropic.com` のみ。資格値・モデルの生出力は残さず、今回作成したコンテナ・Network・一時試験スクリプトの不存在を確認した。再送、コミット、プッシュは行っていない。

通信なしで専用資格の期限欄だけを確認したところ、失敗の調査時点で期限切れだった。正式な非対話の状態確認はローカルのログイン情報を確認済みとしたが、APIでの有効性は示さない。利用者による再ログインの後、期限が将来へ更新されたことを確認した。この時点で診断結果は再分類せず、再認証後のD11専用の実モデル確認も行っていない。

固定CLIの明示失敗が `success` ラベルの `result` に出た場合に、従来の製品分類では一般の非ゼロ終了となることを合成入力で再現した。非ゼロ終了と `is_error: true` が揃う場合だけ既存の失敗理由へ分類するよう是正する。通常回答、未知の理由、公開コード、認証や隔離の実行条件は変更しない。

<a id="2026-12-07休止時の応答と資格の失効"></a>

### 2026-12-07：休止時の応答と資格の失効

実機確認担当からの申し送り。休止中のDocker Desktopは `HEAD /_ping`、`GET /version`、`GET /info` に `apicache` から応答し、VMを起こさなかった。一覧・作成・ネットワークの要求ではログに `idle -> busy` が出た。復帰に19.7秒かかった回では、最初のコンテナ作成の10秒期限が先に切れ、後から作成された未起動のコンテナが1件残った。期限切れでCRDD自身が停止した子の終了Signalを、元コマンドの応答にしないよう別担当が是正した。変更前に反例2件の失敗を確認し、変更後の隔離パッケージは337件中332件成功、5件スキップ、失敗0、書式・型・Lintも成功したとの報告を受領した。

[12月6日の固定分類試験](#d11-api-classification-2026-12-06)で実Claudeを起動した追加1セッションの失敗原因は、読取り専用で渡した専用資格の期限切れだった。CLIが更新を書き戻せず、最初のAPI応答で止まった。これに対し資格を書込み可能な製品と同じ経路へ渡す `verify:provider` では、Claude（`d11claude022025`）とCodex（`d11codex005416`）で、更新後の編集・回収・終端保存が完了した。これは編集Task一段の確認で、D11のBashの隔離と別々のBash呼出し間の作業ディレクトリ引継ぎを、この2件で再検証したものではない。資格値・時刻・生ログは記録しない。

人間の判断により、D11専用試験は資格の読取り専用マウントを維持する。別承認後の手動確認では、実Claudeを起動する直前に `expiresAt` と現在時刻を照合し、値は表示・保存しない。期限が切れている場合や確認できない場合は起動せず、必要に応じて専用資格を再認証する。専用スクリプトはリポジトリで管理しておらず、期限確認用のコードは追加しない。

人間の承認のもとで古いProvider Homeロックを2回片付け、残った未起動コンテナ1件を削除した。保持中の `.crdd/tests/executor-real-claude-d11prod003632`、`.crdd/tests/executor-real-claude-d11claude005147`、`.crdd/tests/executor-real-claude-d11claude021146` は既存の7日間の見直し期限に従い、今回の変更では触らない。変更後に休止させて行うCoordinator経由の実機再試験と、D11の実モデル再試験は別承認まで行わない。

<a id="r1-shared-tmp-2026-12-14"></a>

### 2026-12-14：R1の是正による `/tmp` の共有（案A）

[R1](../change.md#r1-direct-codex-tmp)の是正で、利用者の判断（案A）により、隔離シェルは `/tmp` を空のtmpfsで覆わず、本体と同じ操作の一時領域を渡す。作業Directoryの記録は、実行前に同名の記録を消し、終了後に同じ条件（通常File・4096 bytes以下・`/work` 配下の正規化済みの実体パス）で検査して、条件を満たす値だけを同じDirectoryの一時Fileから置き換えて残す。専用の受渡しDirectoryは撤去した。

新しい隔離シェル（LF正規化後のSHA-256 `e02f9cd9…`）で、旧Image `sha256:c6cac085…` から取り出した `claude`（`a2df1f41…`、402,325,736 bytes）と `bwrap`（`3a81c19a…`、513,520 bytes）を `build-inputs.json` と照合し、`.crdd-tmp` 配下の専用ディレクトリから `--pull=false --network=none` でImageを作り直した。新Digestは `sha256:e7f545542781ae10b7700e9222fb937300852d3e926dc4f9319ee0aa968cfcfc`（767,874,996 bytes）。Image内の6ファイルのHashと `--version`（2.1.332）を確認した。旧Imageは削除していない。

| 確認（`--network none`・非root・固定seccomp） | 結果 |
| --- | --- |
| 直接試験 `claude-bash-shell-direct.sh`（39項目に更新） | 新Imageで39項目Pass。旧シェルでは共有・前の記録の消去の3項目が不合格（対照） |
| 直接試験をDirectの配置（`/tmp` の実体を `repo/.crdd-tmp/tmp/<操作ID>`、`.git`・`.crdd` を読取り専用で覆う） | 39項目Pass |
| 停止試験 `claude-bash-shell-stop.sh` | 8項目Pass、記録の一時Fileの残存0 |
| 対照試験、代役試験の `--run` 系3モード・`--debug`、`--isolation-only`（hook 5版）、`--missing-shell`、`--reclaim-on-timeout`（2版）、`--reclaim-on-cli-kill`、`--cwd-carryover` | すべてPass |

残存リスクとして、コマンドはAI CLIが `/tmp` に置く作業Fileと、並行する別のBash呼出しの作業Directoryの記録を読み書きできる。認証情報・Provider Homeは `/tmp` に置かない。実AIでの再確認は行っていない。
