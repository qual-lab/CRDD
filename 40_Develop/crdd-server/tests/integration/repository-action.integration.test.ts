/**
 * 選択RepositoryのGit操作を実HTTPと自己生成Gitで検証する。
 * @packageDocumentation
 * @responsibility 選択Root、一回処置、現在認可、通常公開と結果不明を相関する。
 * @trace RFD-IT-014
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @level IT
 * @scope 自己生成AM・二Repository・local bare Remoteだけを使用する。
 * @boundary Browser操作は別試験。Git開始後の通信切断を観測し、Process tree取消は主張しない。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import { ServerResponse } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { Worker } from "node:worker_threads";
import {
  getRepository,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "@qual-lab/crdd-version-control";
import { startWorkbench } from "../../src/app.ts";
import { readRegisteredWorkspace } from "../../src/service/workspace.ts";
import { observeLocalWorkAccess } from "../../src/session/access.ts";
import {
  readyLocalWorkAccess,
  workspaceSecrets,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";

/**
 * Directの一覧・差分も登録済みの作業領域と同じ読取り経路を使う。
 * 保存先の準備前でも読め、Manifestがない場合とRepositoryの置換後は公開しない。
 * @trace RFD-IT-014
 */
test("Directの一覧・差分は保存先の準備前も共通の読取り経路で同じRepository実体だけを公開する", async (t) => {
  const fixture = createRepositoryTestDirectory("workbench-files-root-");
  t.after(fixture.cleanup);
  for (const manifest of [true, false]) {
    const parent = path.join(fixture.path, manifest ? "manifest" : "context");
    fs.mkdirSync(parent);
    for (const name of ["initial", "replacement"]) {
      const root = path.join(parent, name);
      fs.mkdirSync(root);
      const git = (...args: string[]) =>
        childProcess.execFileSync("git", ["-C", root, ...args], {
          env: fixtureGitEnv(root, args),
          stdio: "pipe",
          windowsHide: true,
        });
      git("init", "--quiet", "--template=");
      git("config", "user.email", "fixture@example.invalid");
      fs.writeFileSync(path.join(root, "change.txt"), "previous\n");
      git("add", "change.txt");
      git(
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "commit",
        "--quiet",
        "-m",
        "fixture",
      );
      fs.writeFileSync(path.join(root, "change.txt"), "current\n");
      if (manifest) {
        const config = path.join(root, ".crdd", "config");
        fs.mkdirSync(config, { recursive: true });
        fs.writeFileSync(
          path.join(config, "repository-manifest.json"),
          JSON.stringify({
            projectId: "project.fixture",
            repositoryId: "repository.fixture",
            repositoryRole: "development",
          }),
        );
      } else {
        fs.writeFileSync(
          path.join(root, "PROJECT_CONTEXT.md"),
          "# Project Context\n\nProject ID: project.fixture\nRepository ID: repository.fixture\nRepository Role: development\n" +
            [
              "今どうなっているか",
              "何が危ない、または止まっているか",
              "今、人間が決めることは何か",
              "なぜこの状態・判断になったか",
              "次に何をすべきか",
            ]
              .map(
                (title, index) =>
                  `\n## ${index + 1}. ${title}\n\n### 結論\n\n合成の作業ツリー試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
              )
              .join(""),
        );
      }
    }
    const root = path.join(parent, "initial");
    const alternate = path.join(parent, "replacement");
    const parked = path.join(parent, "parked");
    const repository = getRepository(root);
    assert.equal(repository.status, "completed");
    if (repository.status !== "completed")
      throw new Error("fixture_repository_invalid");
    const access = readyLocalWorkAccess(
      repository.capability,
      "repository.fixture",
    );
    if (!manifest) {
      // Manifestがなければ、Directも含めて作業領域を読まない。
      assert.equal(access, null);
      continue;
    }
    assert.ok(access);
    {
      // 壊れたManifestは未作成と区別し、判断できない（HTTPでは503）として読まない。
      const file = path.join(
        root,
        ".crdd",
        "config",
        "repository-manifest.json",
      );
      const saved = fs.readFileSync(file);
      fs.writeFileSync(file, "{");
      try {
        assert.equal(
          readyLocalWorkAccess(repository.capability, "repository.fixture"),
          null,
        );
        assert.equal(
          observeLocalWorkAccess(repository.capability, "repository.fixture")
            .status,
          "unavailable",
        );
      } finally {
        fs.writeFileSync(file, saved);
      }
    }
    const read = (request: Parameters<typeof readRegisteredWorkspace>[4]) =>
      readRegisteredWorkspace(
        workspaceSecrets,
        access,
        "repository.fixture",
        "direct",
        request,
      );
    for (const [request, kind] of [
      [{ kind: "tree", directory: "" }, "tree"],
      [{ kind: "diff", comparison: "staging", path: "change.txt" }, "diff"],
    ] as const) {
      const result = read(request);
      assert.equal(result.status, "available", kind);
      if (result.status === "available")
        assert.equal((result.value as { kind?: string }).kind, kind);
      // 保存先を作らずに読む。
      assert.equal(
        fs.existsSync(path.join(root, ".crdd", "workspaces")),
        false,
      );
      fs.renameSync(root, parked);
      fs.renameSync(alternate, root);
      try {
        assert.notEqual(read(request).status, "available");
      } finally {
        fs.renameSync(root, alternate);
        fs.renameSync(parked, root);
      }
    }
  }
});

/**
 * 当該Git切断試験のWorker通知と終了を有限時間で結合する。
 * @responsibility 無通知終了・異常・期限切れを待機残存にしない。
 * @trace EST-IT-010
 * @precondition この試験が生成したWorkerへ作成直後に接続する。
 * @stimulus 通知、終了、異常または親側の15秒期限。
 * @observation 最初の通知と正常終了を同じWorkerで確認する。
 * @oracle 通知なし・非0終了・異常・期限切れは固定Errorで拒否する。
 * @cleanup 全終了経路でTimerとListenerを解除し、呼出し側がWorkerをterminateする。
 * @boundary 試験専用Workerだけ。製品の取消保証は追加しない。
 */
function observeGitClientWorker(worker: Worker): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let notified = false;
    let observation: unknown;
    /**
     * Git通知WorkerのTimerと三種Listenerを解除する。
     * @responsibility Git通知WorkerのTimerと三種Listenerを解除する。
     * @trace EST-IT-010
     * @precondition 所有するGit通知WorkerとPromiseが接続されている。
     * @stimulus 期限Timerを解除し同じcallbackをoffする。
     * @observation message・error・exit購読の解除。
     * @oracle 正常・失敗の両経路で同じcleanupへ到達する。
     * @cleanup この関数がTimer/Listener、呼出し元がWorker terminateを所有する。
     * @boundary 試験Workerの監視資源だけ。製品取消ではない。
     */
    const cleanup = () => {
      clearTimeout(deadline);
      worker.off("message", onMessage);
      worker.off("error", onError);
      worker.off("exit", onExit);
    };
    /**
     * 所有Worker観測失敗を固定ErrorでPromise拒否へ結合する。
     * @responsibility 所有Worker観測失敗を固定ErrorでPromise拒否へ結合する。
     * @trace EST-IT-010
     * @precondition 所有するGit通知WorkerとPromiseが接続されている。
     * @stimulus 監視を解除して固定Errorでrejectする。
     * @observation 固定理由と待機終了。
     * @oracle 期限切れ・無通知・異常を正常観測へ変換しない。
     * @cleanup reject前に全監視を外しWorkerは呼出し元でjoinする。
     * @boundary Worker試験の待機境界。外部本文はErrorへ転記しない。
     */
    const fail = () => {
      cleanup();
      reject(new Error("owned_git_client_worker_failed"));
    };
    /**
     * 同じGit通知Workerの最初の通知値を保持する。
     * @responsibility 同じGit通知Workerの最初の通知値を保持する。
     * @trace EST-IT-010
     * @precondition 所有するGit通知WorkerとPromiseが接続されている。
     * @stimulus messageでnotifiedとobservationを記録する。
     * @observation 通知有無と通知本文。
     * @oracle exit0だけで未通知の観測を成功としない。
     * @cleanup 終了時にmessage Listenerを解除する。
     * @boundary Worker messageは試験観測値でありGit完了証拠と単独同一視しない。
     */
    const onMessage = (value: unknown) => {
      notified = true;
      observation = value;
    };
    /**
     * Git通知Workerのerrorを既存失敗処理へ渡す。
     * @responsibility Git通知Workerのerrorを既存失敗処理へ渡す。
     * @trace EST-IT-010
     * @precondition 所有するGit通知WorkerとPromiseが接続されている。
     * @stimulus error通知でfailを一回呼ぶ。
     * @observation Promiseの固定拒否。
     * @oracle raw Error本文を返さず監視失敗として終了する。
     * @cleanup failがTimerとListenerを外し呼出し元がWorkerを閉じる。
     * @boundary 試験Workerのerror通知。Gitの再要求はしない。
     */
    const onError = () => fail();
    /**
     * 通知済み正常exitだけをGit切断観測の完了とする。
     * @responsibility 通知済み正常exitだけをGit切断観測の完了とする。
     * @trace EST-IT-010
     * @precondition 所有するGit通知WorkerとPromiseが接続されている。
     * @stimulus exit codeと通知済みflagを共同検査する。
     * @observation resolveされたobservationまたは固定拒否。
     * @oracle 通知なし・非0終了はfail、それ以外だけresolveする。
     * @cleanup 分岐を問わずTimerとListenerを解除する。
     * @boundary 同じWorkerのmessage/exit結合。Process tree取消は主張しない。
     */
    const onExit = (code: number) => {
      if (!notified || code !== 0) return fail();
      cleanup();
      resolve(observation);
    };
    const deadline = setTimeout(fail, 15000);
    worker.once("message", onMessage);
    worker.once("error", onError);
    worker.once("exit", onExit);
  });
}

/**
 * 許可先だけへStage・Commit・確認済み通常Pushを配送する。
 * @responsibility 閉入力、別Root、現在Targetと処置後認可故障を反証する。
 * @trace RFD-IT-014
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @precondition 現在Repository配下の自己生成Rootだけを作成する。
 * @stimulus 単体の四操作、不正入力・確認不足・Target差、注入したProcess失敗。
 * @observation 実GitのIndex／HEAD／local Remote、変更多数、要求専用結果と固定拒否。
 * @oracle 指定先だけが一度変更され、不明・拒否を成功へ畳まない。
 * @cleanup Server終了後、exact所有fixtureの不存在を確認する。
 * @boundary 注入Process失敗を実timeoutやProcess tree清掃の根拠にしない。
 */
test("単体Repository操作は起動Rootと現在Targetへ一度だけ配送する", async (t) => {
  const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
    import.meta.dirname,
  );
  const testRoot = path.join(repositoryRoot, ".crdd-tmp", "tests");
  const area = createRepositoryTestDirectory("workbench-repository-action-");
  const fixture = area.path;
  assert.equal(path.dirname(fixture), testRoot);
  let closeServer: (() => Promise<void>) | undefined;
  t.after(async () => {
    await closeServer?.();
    area.cleanup();
  });
  const originalSpawn = childProcess.spawnSync;
  const roots = [path.join(fixture, "a"), path.join(fixture, "b")];
  const remote = path.join(fixture, "remote.git");
  /**
   * 自己生成Gitだけを準備・再観測する。
   * @responsibility 所有Rootの固定Git引数を同期実行し、正常終了を確認する。
   * @trace RFD-IT-014
   * @precondition Rootはこの試験が作成したfixtureの内側。
   * @stimulus 準備、設定または現在Index／Revisionを読み取る。
   * @observation 正常終了Statusと試験内で比較するstdout。
   * @oracle 非0終了を準備成功や正常観測にしない。
   * @cleanup Gitの同期終了後にfixture全体をt.afterで清掃する。
   * @boundary 自己生成Gitと試験用local Remote。
   */
  const run = (root: string, args: readonly string[]): string => {
    const result = originalSpawn("git", args, {
      env: fixtureGitEnv(root, args),
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      shell: false,
      timeout: 30000,
    });
    assert.equal(result.status, 0, "owned_git_command_completed");
    return result.stdout.trim();
  };
  for (const [index, root] of roots.entries()) {
    fs.mkdirSync(root);
    run(fixture, ["init", "--quiet", "--initial-branch=main", root]);
    run(root, ["config", "user.name", "Fixture"]);
    run(root, ["config", "user.email", "fixture@example.invalid"]);
    run(root, ["config", "commit.gpgsign", "false"]);
    const hooks = path.join(fixture, `hooks-${index}`);
    fs.mkdirSync(hooks);
    run(root, ["config", "core.hooksPath", hooks]);
    fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n");
    fs.writeFileSync(path.join(root, "work.txt"), "seed\n");
    const repositoryId = `repo.${index}`;
    fs.writeFileSync(
      path.join(root, "PROJECT_CONTEXT.md"),
      `# Project Context\n\nProject ID: project.fixture\nRepository ID: ${repositoryId}\nRepository Role: development\n` +
        [
          "今どうなっているか",
          "何が危ない、または止まっているか",
          "今、人間が決めることは何か",
          "なぜこの状態・判断になったか",
          "次に何をすべきか",
        ]
          .map(
            (heading, i) =>
              `\n## ${i + 1}. ${heading}\n\n### 結論\n\n試験用。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
          )
          .join(""),
    );
    run(root, ["add", "--", ".gitignore", "work.txt", "PROJECT_CONTEXT.md"]);
    run(root, ["commit", "--quiet", "--message", "seed"]);
    fs.mkdirSync(path.join(root, ".crdd", "config"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".crdd", "config", "repository-manifest.json"),
      JSON.stringify({
        projectId: "project.fixture",
        repositoryId,
        repositoryRole: "development",
      }),
    );
  }
  const a = roots[0],
    b = roots[1];
  assert.ok(a && b);
  run(fixture, ["init", "--bare", "--quiet", remote]);
  run(b, ["remote", "add", "origin", remote]);
  run(b, ["push", "--quiet", "--set-upstream", "origin", "main"]);
  const originalHeadA = run(a, ["rev-parse", "HEAD"]);
  const oldHeadB = run(b, ["rev-parse", "HEAD"]);
  fs.writeFileSync(path.join(a, "work.txt"), "a-only\n");
  fs.writeFileSync(path.join(b, "work.txt"), "b-only\n");
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: b,
  });
  closeServer = handle.close;
  let mutationCalls = 0,
    injectProcessFailure = false;
  let replaceDestinationAtPush: string | null = null;
  let submittingMarker: string | null = null;
  const manifestFile = path.join(
    b,
    ".crdd",
    "config",
    "repository-manifest.json",
  );
  let invalidateManifestAfterStage = false;
  const spy = t.mock.method(
    childProcess,
    "spawnSync",
    (
      command: string,
      args: readonly string[],
      options: childProcess.SpawnSyncOptions,
    ) => {
      let commandIndex = 0;
      while (commandIndex < args.length) {
        const argument = args[commandIndex] ?? "";
        if (argument === "-c") commandIndex += 2;
        else if (
          [
            "--no-pager",
            "--no-optional-locks",
            "--literal-pathspecs",
            "--no-replace-objects",
          ].includes(argument) ||
          argument.startsWith("--git-dir=") ||
          argument.startsWith("--work-tree=")
        )
          commandIndex++;
        else break;
      }
      const mutation =
        typeof command === "string" &&
        /^git(?:\.exe)?$/iu.test(path.basename(command)) &&
        ["add", "reset", "commit", "push"].includes(args[commandIndex] ?? "") &&
        roots.includes(String(options.cwd));
      if (mutation) mutationCalls++;
      if (
        mutation &&
        args[commandIndex] === "push" &&
        replaceDestinationAtPush
      ) {
        const replacement = replaceDestinationAtPush;
        replaceDestinationAtPush = null;
        // 確かめた送信先は、一回の起動だけの名前でGitの設定として渡る（順序は問わない）。
        assert.ok(
          Object.entries(options.env ?? {}).some(
            ([key, value]) =>
              key.startsWith("GIT_CONFIG_VALUE_") &&
              String(value).startsWith("crdd-confirmed://"),
          ),
        );
        run(b, ["remote", "set-url", "origin", replacement]);
        run(b, [
          "config",
          `url.${replacement}.pushInsteadOf`,
          "crdd-confirmed://",
        ]);
        run(b, ["config", `url.${replacement}.insteadOf`, remote]);
      }
      if (mutation && args[commandIndex] === "commit" && submittingMarker) {
        // 試験専用の配送観測点。Process開始・Effect成立を意味しない。
        fs.writeFileSync(submittingMarker, "submitting");
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
      }
      if (mutation && injectProcessFailure)
        return {
          pid: 0,
          output: [],
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          status: null,
          signal: null,
          error: new Error("injected_process_failure"),
        };
      const result = originalSpawn(command, args, options);
      if (
        mutation &&
        args[commandIndex] === "add" &&
        result.status === 0 &&
        invalidateManifestAfterStage
      ) {
        invalidateManifestAfterStage = false;
        // Gitと実行枠の処置が戻った後、RESTの公開前にだけ認可を失わせる。
        setTimeout(() => fs.writeFileSync(manifestFile, "invalid fixture"), 0);
      }
      return result;
    },
  );
  syncBuiltinESMExports();
  try {
    const model = (await (
      await fetch(`${handle.baseUrl}/api/session`)
    ).json()) as { actionToken: string };
    assert.equal(typeof model.actionToken, "string");
    /**
     * 操作別のHTTP入力を固定試験対象へ構成する。
     * @responsibility 通常はrepo.1を指定し、負例のfieldだけ明示変更する。
     * @trace EST-IT-002
     * @precondition 本番Serverから非秘密Action Tokenを取得済み。
     * @stimulus 操作名と試験fieldをForm化する。
     * @observation 実搬送するURLSearchParams。
     * @oracle 追加fieldや別対象を暗黙に補完しない。
     * @cleanup N/A: 要求局所値だけを作る。
     * @boundary 閉Form検査の入力。
     */
    const form = (operation: string, fields: Record<string, string>) =>
      new URLSearchParams({
        actionToken: model.actionToken,
        repositoryId: "repo.1",
        operation,
        ...fields,
      });
    /**
     * 同Origin操作を試験用Serverへ一回搬送する。
     * @responsibility 単体のAction TokenをHeaderへ渡し、応答を再送しない。
     * @trace RFD-IT-014
     * @trace EST-IT-010
     * @precondition 所有Listenerが稼働している。
     * @stimulus 一件のFormと負例Headerを送る。
     * @observation 実HTTP状態と要求専用結果。
     * @oracle 結果の判断は呼出し元の状態／Effect相関assertが行う。
     * @cleanup 応答消費後、Serverはt.afterで終了する。
     * @boundary 同Hostの実HTTP入力・結果搬送。
     */
    const send = (
      body: URLSearchParams,
      headers: Record<string, string> = {},
    ) => {
      const operation = body.get("operation");
      const base = `${handle.baseUrl}/api/repositories/${body.get("repositoryId")}`;
      const url =
        operation === "create_commit"
          ? `${base}/workspaces/direct/commits`
          : operation === "push_commit"
            ? `${base}/workspaces/direct/push`
            : operation === "unprepare"
              ? `${base}/workspaces/direct/staging?${new URLSearchParams({ path: body.get("path") ?? "" })}`
              : `${base}/workspaces/direct/staging`;
      const metadata = new Set(["operation", "actionToken", "repositoryId"]);
      const fields = [...body]
        .filter(([name]) => !metadata.has(name))
        .map(
          ([name, value]) =>
            `${JSON.stringify(name)}:${JSON.stringify(name === "humanConfirmed" ? value === "true" : value)}`,
        );
      return fetch(url, {
        method: operation === "unprepare" ? "DELETE" : "POST",
        headers: {
          origin: handle.baseUrl,
          "content-type": "application/json",
          "x-crdd-action-token": body.get("actionToken") ?? "",
          ...headers,
        },
        ...(operation === "unprepare" ? {} : { body: `{${fields.join(",")}}` }),
      });
    };
    for (const bad of [
      form("prepare", { path: "../outside" }),
      form("prepare", { path: "--all" }),
      form("prepare", { path: "work.txt", force: "true" }),
    ]) {
      const invalid = await send(bad);
      assert.equal(invalid.status, 400);
      assert.deepEqual(await invalid.json(), { error: "invalid_request" });
    }
    // 未登録の対象への書込みは、権限のない書込みと同じく404で存在を開示しない。
    for (const repositoryId of ["repo.unknown", "repo.0"])
      assert.equal(
        (await send(form("prepare", { path: "work.txt", repositoryId })))
          .status,
        404,
      );
    const duplicate = form("prepare", { path: "work.txt" });
    duplicate.append("path", "work.txt");
    assert.equal((await send(duplicate)).status, 400);
    assert.equal(
      (
        await send(form("prepare", { path: "work.txt" }), {
          origin: "https://example.invalid",
        })
      ).status,
      403,
    );
    {
      // 単体の書込みも読取りと同じ前提で、Manifestがなければ理由付きで拒否する。
      const manifestFile = path.join(
        b,
        ".crdd",
        "config",
        "repository-manifest.json",
      );
      const saved = fs.readFileSync(manifestFile);
      fs.rmSync(manifestFile);
      // 取得・プル・子の追加・切替え・取得も同じ前提で、本文を読む前に拒否する（何も通信しない）。
      const gitWrite = (resource: string, body: object, method = "POST") =>
        fetch(
          `${handle.baseUrl}/api/repositories/repo.1/workspaces/direct/${resource}`,
          {
            method,
            headers: {
              origin: handle.baseUrl,
              "content-type": "application/json",
              "x-crdd-action-token": model.actionToken,
            },
            body: JSON.stringify(body),
          },
        );
      const gitWrites = [
        ["fetch", {}],
        ["pull", { revisionIdentity: "a".repeat(40) }],
        [
          "submodules",
          {
            path: "deps/lib",
            url: "https://github.com/example/lib",
            revision: "main",
          },
        ],
        ["submodules?path=deps%2Flib", { revision: "main" }, "PATCH"],
        ["submodules/fetch", { path: "deps/lib" }],
      ] as const;
      try {
        const denied = await send(form("prepare", { path: "work.txt" }));
        assert.equal(denied.status, 403);
        assert.deepEqual(await denied.json(), {
          error: "repository_manifest_missing",
        });
        for (const [resource, body, method] of gitWrites) {
          const rejected = await gitWrite(resource, body, method);
          assert.equal(rejected.status, 403, resource);
          assert.deepEqual(await rejected.json(), {
            error: "repository_manifest_missing",
          });
        }
      } finally {
        fs.writeFileSync(manifestFile, saved);
      }
      // 壊れたManifestは判断できないとして503で返し、書き込まない。
      fs.writeFileSync(manifestFile, "{");
      try {
        const unknown = await send(form("prepare", { path: "work.txt" }));
        assert.equal(unknown.status, 503);
        assert.deepEqual(await unknown.json(), {
          error: "workspace_unavailable",
        });
        for (const [resource, body] of [
          ["fetch", {}],
          ["ignore", { pattern: "/fixture.txt" }],
        ] as const) {
          const refused = await gitWrite(resource, body);
          assert.equal(refused.status, 503, resource);
          assert.deepEqual(await refused.json(), {
            error: "workspace_unavailable",
          });
        }
      } finally {
        fs.writeFileSync(manifestFile, saved);
      }
      // リポジトリのGitメールがなければ理由付きで拒否する。
      // 実行環境のglobal設定のメールを読まないよう、この確認の間だけHOMEを空のディレクトリへ向ける。
      const email = run(b, ["config", "--local", "user.email"]);
      const home = path.join(fixture, "empty-home");
      fs.mkdirSync(home);
      const savedHome = {
        HOME: process.env.HOME,
        USERPROFILE: process.env.USERPROFILE,
        XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
      };
      run(b, ["config", "--local", "--unset", "user.email"]);
      process.env.HOME = home;
      process.env.USERPROFILE = home;
      process.env.XDG_CONFIG_HOME = home;
      try {
        const noEmail = await send(form("prepare", { path: "work.txt" }));
        assert.equal(noEmail.status, 403);
        assert.deepEqual(await noEmail.json(), {
          error: "git_principal_unavailable",
        });
        for (const [resource, body, method] of gitWrites) {
          const rejected = await gitWrite(resource, body, method);
          assert.equal(rejected.status, 403, resource);
          assert.deepEqual(await rejected.json(), {
            error: "git_principal_unavailable",
          });
        }
      } finally {
        for (const [key, value] of Object.entries(savedHome))
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        run(b, ["config", "--local", "user.email", email]);
      }
    }
    assert.equal(mutationCalls, 0);
    const indexBeforeFilter = fs.readFileSync(path.join(b, ".git", "index"));
    run(b, ["config", "filter.synthetic.clean", "git --version"]);
    fs.writeFileSync(
      path.join(b, ".gitattributes"),
      "*.txt filter=synthetic\n",
    );
    const filterResponse = await send(form("prepare", { path: "work.txt" }));
    assert.equal(filterResponse.status, 503);
    const { error: filterError, details: filterResult } =
      await filterResponse.json();
    assert.equal(filterError, "repository_action_outcome_unconfirmed");
    assert.equal(filterResult.reason, "prepare_external_filter_unavailable");
    assert.equal(filterResult.effectIssued, false);
    assert.equal(mutationCalls, 0);
    assert.deepEqual(
      fs.readFileSync(path.join(b, ".git", "index")),
      indexBeforeFilter,
    );
    run(b, ["config", "--unset", "filter.synthetic.clean"]);
    fs.unlinkSync(path.join(b, ".gitattributes"));
    let response = await send(form("prepare", { path: "work.txt" }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reason, "prepare_completed");
    assert.equal(run(b, ["diff", "--cached", "--name-only"]), "work.txt");
    assert.equal(run(a, ["diff", "--cached", "--name-only"]), "");
    response = await send(form("unprepare", { path: "work.txt" }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reason, "unprepare_completed");
    assert.equal(run(b, ["diff", "--cached", "--name-only"]), "");
    await (await send(form("prepare", { path: "work.txt" }))).arrayBuffer();
    response = await send(form("create_commit", { message: "b-only" }));
    assert.equal(response.status, 201);
    const committed = await response.json();
    assert.equal(committed.reason, "revision_created");
    assert.equal(committed.revisionIdentity, run(b, ["rev-parse", "HEAD"]));
    assert.equal(run(a, ["rev-parse", "HEAD"]), originalHeadA);
    assert.notEqual(committed.revisionIdentity, oldHeadB);
    const beforePush = mutationCalls;
    const status = await fetch(
      `${handle.baseUrl}/api/repositories/repo.1/workspaces/direct/status`,
    );
    const { destinationIdentity } = (await status.json()).publicationTarget;
    for (const fields of [
      {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity: committed.revisionIdentity,
        humanConfirmed: "false",
      },
      {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity: oldHeadB,
        humanConfirmed: "true",
      },
      {
        destination: remote,
        destinationIdentity,
        branch: "main",
        revisionIdentity: committed.revisionIdentity,
        humanConfirmed: "true",
      },
    ])
      assert.equal(
        (await send(form("push_commit", fields))).status,
        fields.humanConfirmed === "false"
          ? 400
          : fields.revisionIdentity === oldHeadB
            ? 409
            : 403,
      );
    assert.equal(mutationCalls, beforePush);
    run(b, ["config", "branch.main.merge", "refs/heads/changed"]);
    response = await send(
      form("push_commit", {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity: committed.revisionIdentity,
        humanConfirmed: "true",
      }),
    );
    assert.equal(response.status, 403);
    assert.equal(mutationCalls, beforePush);
    run(b, ["config", "branch.main.merge", "refs/heads/main"]);
    const replacementRemote = path.join(fixture, "not-confirmed.git");
    run(fixture, ["init", "--bare", "--quiet", replacementRemote]);
    replaceDestinationAtPush = replacementRemote;
    response = await send(
      form("push_commit", {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity: committed.revisionIdentity,
        humanConfirmed: "true",
      }),
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reason, "publication_confirmed");
    assert.equal(
      run(replacementRemote, [
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads",
      ]),
      "",
    );
    run(b, ["remote", "set-url", "origin", remote]);
    run(b, ["config", "--unset", `url.${replacementRemote}.pushInsteadOf`]);
    run(b, ["config", "--unset", `url.${replacementRemote}.insteadOf`]);
    assert.equal(
      run(remote, ["rev-parse", "refs/heads/main"]),
      committed.revisionIdentity,
    );
    assert.equal(mutationCalls, beforePush + 1);
    response = await send(form("create_commit", { message: "empty" }));
    assert.equal(response.status, 422);
    const { error: blockedError, details: blocked } = await response.json();
    assert.equal(blockedError, "repository_action_rejected");
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.effectIssued, true);
    injectProcessFailure = true;
    response = await send(form("unprepare", { path: "work.txt" }));
    assert.equal(response.status, 503);
    const { error: unknownError, details: unknown } = await response.json();
    assert.equal(unknownError, "repository_action_outcome_unconfirmed");
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.reason, "repository_effect_unknown");
    injectProcessFailure = false;
    const manifestBefore = fs.readFileSync(manifestFile);
    const beforeDeniedPublication = mutationCalls;
    fs.writeFileSync(path.join(b, "work.txt"), "staged-but-not-disclosed\n");
    invalidateManifestAfterStage = true;
    response = await send(form("prepare", { path: "work.txt" }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "repository_action_outcome_unconfirmed",
    });
    assert.equal(mutationCalls, beforeDeniedPublication + 1);
    assert.equal(run(b, ["show", ":work.txt"]), "staged-but-not-disclosed");
    fs.writeFileSync(manifestFile, manifestBefore);
    fs.writeFileSync(path.join(b, "work.txt"), "pending-before-client-cut\n");
    assert.equal(
      (await send(form("prepare", { path: "work.txt" }))).status,
      200,
    );
    assert.equal(run(b, ["diff", "--cached", "--name-only"]), "work.txt");
    const marker = path.join(fixture, "commit-started");
    const hookMarker = path.join(fixture, "unexpected-commit-hook");
    const hookCode = `require("node:fs").writeFileSync(${JSON.stringify(hookMarker)},"called");`;
    fs.writeFileSync(
      path.join(fixture, "hooks-1", "pre-commit"),
      `#!/bin/sh\n${JSON.stringify(process.execPath.replaceAll("\\", "/"))} -e '${hookCode.replaceAll("'", "'\\''")}'\n`,
    );
    fs.chmodSync(path.join(fixture, "hooks-1", "pre-commit"), 0o700);
    submittingMarker = marker;
    const beforeCutHead = run(b, ["rev-parse", "HEAD"]),
      beforeCutCalls = mutationCalls;
    let cutResponse: ServerResponse | null = null,
      responseClosed = false,
      successBodies = 0;
    const originalAssign = ServerResponse.prototype.assignSocket,
      originalEnd = ServerResponse.prototype.end;
    const assignSpy = t.mock.method(
      ServerResponse.prototype,
      "assignSocket",
      function (
        this: ServerResponse,
        socket: Parameters<typeof originalAssign>[0],
      ) {
        cutResponse = this;
        this.once("close", () => {
          responseClosed = true;
        });
        return originalAssign.call(this, socket);
      },
    );
    const endSpy = t.mock.method(
      ServerResponse.prototype,
      "end",
      function (this: ServerResponse, ...args: Parameters<typeof originalEnd>) {
        if (
          this === cutResponse &&
          this.statusCode === 201 &&
          args[0] !== undefined
        )
          successBodies++;
        return originalEnd.apply(this, args);
      },
    );
    const worker = new Worker(
      `
      const {parentPort,workerData}=require('node:worker_threads');
      const fs=require('node:fs'),http=require('node:http');
      const request=http.request(workerData.url,{method:'POST',headers:workerData.headers});
      let sent=false,done=false;
      /**
       * Git Client Workerの切断観測を一度だけ親へ通知する。
       * @responsibility Git Client Workerの切断観測を一度だけ親へ通知する。
       * @trace RFD-IT-014
       * @precondition Worker内でHTTP要求と観測Timerを所有している。
       * @stimulus doneを確認しTimer解除・HTTP破棄後に観測をpostする。
       * @observation marker観測とclientDestroyed、parentPort終了。
       * @oracle 二重通知せずHTTP要求破棄と親通知を同じ試行へ結合する。
       * @cleanup poll/deadlineを解除しrequestとparentPortを閉じる。
       * @boundary 試験用Worker内のHTTP Client。Server側Git終了とは区別する。
       */
      const finish=(observed)=>{if(done)return;done=true;clearInterval(poll);clearTimeout(deadline);request.destroy();parentPort.postMessage({markerObserved:observed,clientDestroyed:request.destroyed});parentPort.close();};
      request.on('error',()=>{});request.on('finish',()=>{sent=true;});
      const poll=setInterval(()=>{if(sent&&fs.existsSync(workerData.marker))finish(true);},5);
      const deadline=setTimeout(()=>finish(false),10000);
      request.end(workerData.body);
    `,
      {
        eval: true,
        workerData: {
          url: `${handle.baseUrl}/api/repositories/repo.1/workspaces/direct/commits`,
          marker,
          body: JSON.stringify({ message: "closed-client-commit" }),
          headers: {
            origin: handle.baseUrl,
            "content-type": "application/json",
            "x-crdd-action-token": model.actionToken,
          },
        },
      },
    );
    try {
      const observation = await observeGitClientWorker(worker);
      assert.deepEqual(observation, {
        markerObserved: true,
        clientDestroyed: true,
      });
      await handle.close();
      assert.equal(responseClosed, true);
      assert.equal(successBodies, 0);
      assert.equal(mutationCalls, beforeCutCalls + 1);
      assert.notEqual(run(b, ["rev-parse", "HEAD"]), beforeCutHead);
      assert.equal(fs.existsSync(hookMarker), false);
    } finally {
      submittingMarker = null;
      await worker.terminate();
      assignSpy.mock.restore();
      endSpy.mock.restore();
    }
  } finally {
    spy.mock.restore();
    syncBuiltinESMExports();
    await handle.close();
  }
});

/**
 * 通知前に壊れた試験Workerが有限時間で解放されることを確認する。
 * @responsibility Git切断試験自身の無通知終了を反証する。
 * @trace EST-IT-010
 * @precondition Repository操作・Server・Filesystemを使用しない自己生成Workerだけ。
 * @stimulus 起動直後throwと通知前exitを各一回実行する。
 * @observation 固定拒否、Listener解除、Worker終了を確認する。
 * @oracle 待機が残らず、正常観測へ変換されない。
 * @cleanup 各Workerをfinallyでterminateする。生成Fileはない。
 * @boundary 試験待機だけ。製品故障やProcess tree保証へ一般化しない。
 */
test("Git切断試験のWorker異常と無通知終了は待機を残さない", async () => {
  for (const code of ["throw new Error('fixture')", "process.exit(0)"]) {
    const worker = new Worker(code, { eval: true });
    try {
      await assert.rejects(observeGitClientWorker(worker), {
        message: "owned_git_client_worker_failed",
      });
      assert.equal(worker.listenerCount("message"), 0);
      assert.equal(worker.listenerCount("error"), 0);
      assert.equal(worker.listenerCount("exit"), 0);
    } finally {
      await worker.terminate();
    }
    assert.equal(worker.threadId, -1);
  }
});
