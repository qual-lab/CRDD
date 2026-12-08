/**
 * 作業領域の編集・事前確認の試験器を外部AIなしで検証する。
 * @packageDocumentation
 * @responsibility 有限代役と公開HTTPで診断・原失敗・回収の相関を検証する。
 * @trace ERB-IT-021
 * @level IT
 * @scope Docker比較、公開HTTP搬送、一次失敗と終了観測。
 * @boundary 合成inventory／有限Owner→正式試験Source。実Provider成功の根拠ではない。
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import {
  getRepository,
  readRepositorySnapshot,
} from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { isSupportedNodeVersion } from "../../src/cli/node-version.ts";
import { observeWorkspaceVerificationSource } from "../support/verification-source.ts";
import { selectWorkspaceTrialRoles } from "../support/workspace-attempt-evidence.ts";
import { bindWorkspaceVerificationCancellation } from "../support/workspace-attempt-run.ts";

const codexExecutorRoles = selectWorkspaceTrialRoles("codex");
const workUuidPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;

/** 回復のために残された合成領域に、採番されたTaskが一つだけあることを確かめる。 */
function readPreservedFixtureTask(root: string) {
  const tasks = path.join(root, ".crdd", "works", "tasks");
  assert.equal(fs.realpathSync.native(tasks), tasks);
  const entries = fs.readdirSync(tasks, { withFileTypes: true });
  assert.equal(entries.length, 1);
  const entry = entries[0];
  assert.ok(entry);
  assert.ok(entry.isFile() && entry.name.endsWith(".json"));
  const taskId = entry.name.slice(0, -5);
  assert.match(taskId, workUuidPattern);
  const task = JSON.parse(
    fs.readFileSync(path.join(tasks, entry.name), "utf8"),
  );
  assert.equal(task.id, taskId);
  assert.equal(task.title, "作業領域の合成試験");
  return task;
}

/** 別チェックアウトの改訂を現在の検証実装の改訂として扱わない。 @trace ERB-IT-021 */
test("作業領域の検証は実装と同じチェックアウトの改訂だけを観測する", (t) => {
  const foreign = createRepositoryTestDirectory("verification-source-");
  t.after(foreign.cleanup);
  execFileSync("git", ["init", "--quiet", foreign.path], {
    windowsHide: true,
    stdio: "pipe",
  });
  const other = getRepository(foreign.path);
  assert.equal(other.status, "completed", JSON.stringify(other));
  assert.equal(observeWorkspaceVerificationSource(other.capability), null);

  const own = getRepository(path.resolve(import.meta.dirname, "../../../.."));
  assert.equal(own.status, "completed");
  const expected = readRepositorySnapshot(own.capability);
  assert.ok(expected);
  const observed = observeWorkspaceVerificationSource(own.capability);
  assert.ok(observed);
  assert.equal(observed.crddCommit, expected.revisionIdentity);
  assert.equal(observed.crddTree, expected.snapshotIdentity);
});

/** 手動入口を現行の試行と終了証跡へ接続する。 @trace ERB-IT-021 */
test("Workspaceの手動診断は分割の試行と終了証跡だけを使う", () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /\brunWorkspaceTrialAttempt\(/u);
  assert.match(source, /\bverifySettledWorkspaceTrial\(/u);
  const summary = fs.readFileSync(
    new URL("../system/manual/verify-workspace-summary.ts", import.meta.url),
    "utf8",
  );
  assert.match(summary, /\binstallWorkAttemptBoundaryObservation\(/u);
  assert.match(summary, /\bboundary\.matches\b/u);
});

/**
 * UIを起動せず公開Package API・実Git・Domain保存の事前確認を結合する。
 * @trace ERB-IT-021
 * @precondition Repository-local tests親と固定Node。Docker観測は合成、AI開始は禁止。
 * @stimulus 専用子で正式Toolのpreflightを一回実行する。
 * @observation 両方式の変更、独立作業領域のGit登録、通常コミット・二親Merge・回収と子終了。
 * @oracle 両方式成功・Source不変・全清掃Gate成立。HTTP／実AI／実Dockerを呼ばない。
 * @cleanup Gate成立済みの引渡しFileと空親だけを範囲確認後に削除する。
 * @boundary 正式Tool→Coordinator／Domain／Version Control。
 */
test("WorkspaceのPackage直結事前確認はHTTPなしで実GitとDomainまで完了する", () => {
  const repository = path.resolve(import.meta.dirname, "../../../..");
  const output = execFileSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fileURLToPath(
        new URL("../fixtures/workspace-package-preflight.ts", import.meta.url),
      ),
    ],
    {
      cwd: repository,
      encoding: "utf8",
      windowsHide: true,
      timeout: 180_000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const report = JSON.parse(output.trim().split(/\r?\n/u).at(-1) ?? "null");
  assert.equal(report.preflightOnly, true);
  assert.equal(report.fixtureRootsRemoved, true);
  assert.equal(report.sourceUnchanged, true);
  assert.equal(report.resources.status, "verified");
  assert.deepEqual(
    report.results.map((r: { mode: string }) => r.mode),
    ["direct", "isolated"],
  );
  for (const result of report.results) {
    for (const key of [
      "limitedProbePassed",
      "runtimeClean",
      "workspaceClean",
      "closeConfirmed",
    ])
      assert.equal(result[key], true);
    assert.equal(result.httpTiming, undefined);
    assert.equal(
      result.isolatedWorktreeVerified,
      result.mode === "isolated" ? true : undefined,
    );
    assert.equal(result.mergeOperationId, undefined);
    assert.match(result.preflightAttempt?.taskId, workUuidPattern);
    assert.deepEqual(result.preflightAttempt, {
      taskId: result.preflightAttempt?.taskId,
      attemptId: result.preflightAttempt?.attemptId,
      workspaceId: result.mode === "direct" ? "direct" : result.workspaceId,
      outcome: "cancelled",
    });
    assert.match(result.preflightAttempt.attemptId, workUuidPattern);
    if (result.mode === "isolated") {
      assert.match(result.mergeTargetHead, /^[a-f0-9]{40}$/u);
      assert.notEqual(result.mergeTargetHead, result.base);
    }
  }
  const root = report.trialRoot;
  assert.equal(path.dirname(root), path.join(repository, ".crdd", "tests"));
  assert.ok(path.basename(root).startsWith("workspace-ai-"));
  assert.equal(fs.realpathSync.native(root), root);
  assert.equal(fs.lstatSync(root).isSymbolicLink(), false);
  assert.deepEqual(fs.readdirSync(root), ["preflight"]);
  const parent = path.join(root, "preflight");
  assert.equal(fs.lstatSync(parent).isSymbolicLink(), false);
  assert.deepEqual(fs.readdirSync(parent), ["result.json"]);
  const resultFile = path.join(parent, "result.json");
  const stat = fs.lstatSync(resultFile);
  assert.equal(stat.isFile(), true);
  assert.equal(stat.isSymbolicLink(), false);
  assert.equal(stat.nlink, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(resultFile, "utf8")), report);
  fs.unlinkSync(resultFile);
  fs.rmdirSync(parent);
  fs.rmdirSync(root);
  assert.equal(fs.existsSync(root), false);
});

/** 通常の手動入口を有限Docker・Providerへつなぎ、実Git・分割保存・全段階回収を確認する。 @trace ERB-IT-021 */
for (const scenario of ["codex", "claude", "principal-lost"] as const) {
  const principalLost = scenario === "principal-lost";
  const editor = scenario === "claude" ? "claude" : "codex";
  const reviewer = editor === "claude" ? "codex" : "claude";
  test(
    principalLost
      ? "Workspaceの通常手動検証はTask登録後に本人が変わると試行を受け付けない"
      : `Workspaceの通常手動検証は分割保存の試行と回収を照合する: ${editor} → ${reviewer}`,
    (t) => {
      const repository = path.resolve(import.meta.dirname, "../../../..");
      const home = createRepositoryTestDirectory("workspace-trial-home-");
      t.after(home.cleanup);
      for (const provider of ["codex", "claude"])
        fs.mkdirSync(
          path.join(home.path, "Qual-Lab", "CRDD", "ProviderHomes", provider),
          {
            recursive: true,
          },
        );
      const child = spawnSync(
        process.execPath,
        [
          "--experimental-test-module-mocks",
          fileURLToPath(
            new URL(
              "../fixtures/workspace-package-preflight.ts",
              import.meta.url,
            ),
          ),
          principalLost
            ? "--principal-lost-after-create"
            : editor === "claude"
              ? "--split-surrogate-claude-executor"
              : "--split-surrogate",
        ],
        {
          cwd: repository,
          encoding: "utf8",
          windowsHide: true,
          timeout: 180_000,
          env: {
            ...Object.fromEntries(
              Object.entries(process.env).filter(([key]) =>
                /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
                  key,
                ),
              ),
            ),
            LOCALAPPDATA: home.path,
          },
        },
      );
      assert.ifError(child.error);
      assert.equal(child.signal, null);
      assert.equal(
        child.status,
        principalLost ? 2 : 0,
        `${child.stdout}\n${child.stderr}`,
      );
      const report = JSON.parse(
        child.stdout.trim().split(/\r?\n/u).at(-1) ?? "null",
      );
      assert.equal(report.preflightOnly, false);
      assert.equal(report.executorProvider, editor);
      assert.equal(report.reviewerProvider, reviewer);
      assert.equal(report.sourceUnchanged, true);
      assert.equal(report.rawProviderOutputReported, false);
      const root = report.trialRoot;
      assert.equal(path.dirname(root), path.join(repository, ".crdd", "tests"));
      assert.match(path.basename(root), /^workspace-ai-[a-z0-9]+$/iu);
      assert.equal(fs.realpathSync.native(root), root);
      const parent = path.join(root, "edit");
      assert.equal(fs.realpathSync.native(parent), parent);
      if (principalLost) {
        assert.equal(report.fixtureRootsRemoved, false);
        assert.equal(report.results.length, 1);
        assert.equal(
          report.results[0].primaryFailure,
          "trial_principal_changed",
        );
        assert.equal(report.results[0].failureStep, "admit_split_attempt");
        assert.equal(report.results[0].splitAttempt, undefined);
        const direct = path.join(parent, "direct");
        assert.equal(fs.realpathSync.native(direct), direct);
        const task = readPreservedFixtureTask(direct);
        assert.deepEqual(task.attempts, []);
        const visit = (file: string) => {
          const stat = fs.lstatSync(file);
          assert.equal(stat.isSymbolicLink(), false);
          if (stat.isDirectory())
            for (const name of fs.readdirSync(file))
              visit(path.join(file, name));
        };
        visit(root);
        fs.rmSync(root, { recursive: true });
        return;
      }
      assert.equal(report.fixtureRootsRemoved, true);
      assert.equal(report.resources.status, "verified");
      assert.deepEqual(
        report.results.map((r: { mode: string }) => r.mode),
        ["direct", "isolated"],
      );
      for (const result of report.results) {
        assert.equal(result.attemptStatus, "terminal");
        assert.equal(result.attemptOutcome, "completed");
        assert.equal(result.completion.stageCount, 2);
        assert.deepEqual(
          result.completion.settlements.map(
            ({
              taskRole,
              provider,
            }: {
              taskRole: string;
              provider: string;
            }) => [taskRole, provider],
          ),
          [
            ["executor", editor],
            ["reviewer", reviewer],
          ],
        );
        assert.deepEqual(result.completion.review, {
          decision: "approved",
          findingCount: 0,
          roundCount: 0,
        });
        assert.equal(result.runtimeClean, true);
        assert.equal(result.requestId, undefined);
        assert.equal(result.mergeOperationId, undefined);
      }
      assert.deepEqual(fs.readdirSync(parent), ["result.json"]);
      const resultFile = path.join(parent, "result.json");
      assert.equal(fs.lstatSync(resultFile).isFile(), true);
      fs.unlinkSync(resultFile);
      fs.rmdirSync(parent);
      fs.rmdirSync(root);
    },
  );
}

/** 保存されても応答が不明なら、次の処置へ進まず試験先と相関情報を保全する。 @trace ERB-IT-021 */
for (const fault of ["create", "cancel", "workspace"] as const) {
  test(`Workspace事前確認は${fault === "create" ? "Task登録" : fault === "cancel" ? "取消" : "作業領域登録"}の応答が不明なら検証先を保持する`, () => {
    const repository = path.resolve(import.meta.dirname, "../../../..");
    const child = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        fileURLToPath(
          new URL(
            "../fixtures/workspace-package-preflight.ts",
            import.meta.url,
          ),
        ),
        `--lose-${fault}-response`,
      ],
      {
        cwd: repository,
        encoding: "utf8",
        windowsHide: true,
        timeout: 180_000,
      },
    );
    assert.ifError(child.error);
    assert.equal(child.signal, null);
    assert.equal(child.status, 2, child.stderr);
    assert.doesNotMatch(child.stderr, /AssertionError/u);
    const report = JSON.parse(
      child.stdout.trim().split(/\r?\n/u).at(-1) ?? "null",
    );
    const root = report.trialRoot;
    assert.equal(path.dirname(root), path.join(repository, ".crdd", "tests"));
    assert.match(path.basename(root), /^workspace-ai-[a-zA-Z0-9]+$/u);
    assert.equal(fs.realpathSync.native(root), root);
    assert.equal(fs.lstatSync(root).isDirectory(), true);
    const noLinks = (file: string) => {
      const entry = fs.lstatSync(file);
      assert.equal(entry.isSymbolicLink(), false);
      if (entry.isDirectory())
        for (const name of fs.readdirSync(file)) noLinks(path.join(file, name));
    };
    noLinks(root);
    try {
      assert.equal(report.sourceUnchanged, true);
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(report.fixtureRemovalGates, undefined);
      if (fault === "workspace") {
        assert.equal(report.results.length, 2);
        const result = report.results[1];
        assert.equal(result.mode, "isolated");
        assert.equal(result.primaryFailure, "workspace_create_failed");
        assert.equal(result.failureStep, "create_workspace");
        assert.equal(result.runtimeClean, false);
        assert.deepEqual(result.workspaceRecovery, {
          operation: "create",
          workspaceId: result.workspaceId,
          recoveryId: `work-write.${"b".repeat(64)}`,
        });
        assert.match(result.workspaceId, /^[a-f0-9-]{36}$/u);
        const workspace = path.join(
          root,
          "preflight",
          "isolated",
          ".crdd",
          "workspaces",
          result.workspaceId,
        );
        assert.equal(fs.realpathSync.native(workspace), workspace);
        assert.equal(
          fs.lstatSync(path.join(workspace, "workspace.json")).isFile(),
          true,
        );
        assert.equal(
          fs.readFileSync(
            path.join(workspace, "worktree", "source.txt"),
            "utf8",
          ),
          "BASE\n",
        );
        assert.equal(
          fs.readFileSync(
            path.join(root, "preflight", "isolated", "source.txt"),
            "utf8",
          ),
          "BASE\n",
        );
        return;
      }
      assert.equal(report.results.length, 1);
      const result = report.results[0];
      assert.equal(result.mode, "direct");
      assert.equal(result.runtimeClean, false);
      assert.equal(
        result.primaryFailure,
        fault === "create"
          ? "preflight_attempt_unconfirmed"
          : "preflight_cancel_unconfirmed",
      );
      assert.equal(result.failureStep, "verify_preflight_attempt");
      const trial = path.join(root, "preflight", "direct");
      const task = readPreservedFixtureTask(trial);
      if (fault === "create") {
        assert.deepEqual(task.attempts, []);
        assert.equal(result.preflightAttempt, undefined);
        assert.equal(result.recoveryId, `work-write.${"a".repeat(64)}`);
      } else {
        assert.equal(task.id, result.preflightAttempt.taskId);
        assert.equal(task.attempts.length, 1);
        assert.equal(task.attempts[0].id, result.preflightAttempt.attemptId);
        assert.equal(task.attempts[0].state, "terminal");
        assert.equal(task.attempts[0].outcome, "cancelled");
        assert.equal(result.preflightAttempt.outcome, undefined);
      }
      assert.equal(
        fs.readFileSync(path.join(trial, "source.txt"), "utf8"),
        "BASE\n",
      );
      assert.equal(
        fs.existsSync(path.join(root, "preflight", "isolated")),
        false,
      );
    } finally {
      // 起動を禁止した合成子だけが作成し、上で場所・実体を確かめた領域を試験側で片付ける。
      assert.equal(fs.realpathSync.native(root), root);
      noLinks(root);
      fs.rmSync(root, { recursive: true });
    }
  });
}

import {
  assessVerificationDockerInventory,
  isVerificationWorkspaceRead,
  projectVerificationTransportFailure,
  type VerificationDockerInventory,
} from "../support/ai-verification-http.ts";
import {
  verifyWorkspaceEditPaths,
  verifyWorkspaceOutputBytes,
} from "../support/workspace-output-verification.ts";

/** 分割試行の実行期限・元結果の記録を検証する。 @trace ERB-IT-021 */
test("手動検証は同じ試行へ期限を伝え、終了未確認や期限超過で照合に進まない", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf('      step = "run_split_attempt";');
  const end = source.indexOf('      step = "verify_split_completion";', begin);
  assert.ok(begin >= 0 && end > begin);
  const body = stripTypeScriptTypes(
    `(async () => { ${source.slice(begin, end)} })()`,
  );
  for (const variant of [
    { status: "terminal", outcome: "completed", expired: false, error: null },
    {
      status: "terminal",
      outcome: "failed",
      expired: false,
      error: "trial_attempt_failed",
    },
    {
      status: "terminal",
      outcome: "cancelled",
      expired: true,
      error: "trial_attempt_failed",
    },
    {
      status: "terminal",
      outcome: "completed",
      expired: true,
      error: "edit_timed_out",
    },
    {
      status: "terminal",
      outcome: "cancelled",
      expired: false,
      terminalSignal: true,
      error: "workspace_verification_cancelled",
    },
    {
      status: "unconfirmed",
      outcome: null,
      expired: false,
      terminalSignal: true,
      error: "trial_attempt_not_terminal",
    },
    {
      status: "paused",
      outcome: null,
      expired: false,
      error: "trial_attempt_not_terminal",
    },
    {
      status: "blocked",
      outcome: null,
      expired: false,
      error: "trial_attempt_not_terminal",
    },
    {
      status: "unconfirmed",
      outcome: null,
      expired: false,
      error: "trial_attempt_not_terminal",
    },
  ] as const) {
    const evidence: Record<string, unknown> = {};
    const deadline = new AbortController();
    const terminal = new AbortController();
    const signalled = "terminalSignal" in variant;
    const pair = { taskId: "t", attemptId: "a", workspaceId: "direct" };
    const access = {};
    const confirm = () => true;
    const calls: string[] = [];
    let timed: (() => void) | undefined;
    const execution = runInNewContext(body, {
      assert,
      evidence,
      deadline,
      signal: terminal.signal,
      AbortSignal,
      assertActive: () =>
        assert.ok(!terminal.signal.aborted, "workspace_verification_cancelled"),
      pair,
      split: access,
      confirmPrincipal: confirm,
      step: undefined,
      deadlineTimer: null,
      directDiagnostic: false,
      setTimeout: (callback: () => void, ms: number) => {
        assert.equal(ms, 20 * 60_000);
        calls.push("deadline-installed");
        timed = callback;
        return 1;
      },
      clearTimeout: (timer: number) => {
        assert.equal(timer, 1);
        calls.push("deadline-cleared");
      },
      runWorkspaceTrialAttempt: async (
        actualAccess: object,
        actualPair: object,
        signal: AbortSignal,
        principal: () => boolean,
      ) => {
        calls.push("start-and-wait");
        assert.equal(actualAccess, access);
        assert.equal(actualPair, pair);
        assert.equal(signal.aborted, false);
        assert.equal(principal, confirm);
        assert.ok(timed);
        if (variant.expired) timed();
        if (signalled) terminal.abort();
        await Promise.resolve();
        assert.equal(signal.aborted, variant.expired || signalled);
        calls.push("result");
        return variant.status === "terminal"
          ? {
              status: variant.status,
              attempt: { ...pair, outcome: variant.outcome },
            }
          : {
              status: variant.status,
              ...(variant.status === "unconfirmed" && {
                recoveryId: "same-recovery",
              }),
            };
      },
    }) as Promise<unknown>;
    if (variant.error)
      await assert.rejects(
        execution,
        (error: { message: string }) =>
          error.message.split("\n")[0] === variant.error,
      );
    else await execution;
    assert.deepEqual(calls, [
      "deadline-installed",
      "start-and-wait",
      "result",
      "deadline-cleared",
    ]);
    assert.equal(evidence.attemptStatus, variant.status);
    assert.equal(evidence.attemptOutcome, variant.outcome ?? undefined);
    assert.equal(
      evidence.recoveryId,
      variant.status === "unconfirmed" ? "same-recovery" : undefined,
    );
    assert.equal(deadline.signal.aborted, variant.expired);
  }
});

/** 最初の終了証跡が不明なら、元の終端結果と同じ回復参照を残して止まる。 @trace ERB-IT-021 */
test("終了後の初回照合が不明なら元の試行と回復参照を保持し変更確認へ進まない", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf("  const workspaceId = randomUUID();");
  const end = source.indexOf("\n  return evidence;", begin);
  assert.ok(begin >= 0 && end > begin);
  const body = stripTypeScriptTypes(
    `(async () => { ${source.slice(begin, end)}\nreturn evidence; })()`,
  );
  for (const fault of [
    "unknown-with-reference",
    "unknown-without-reference",
    "exception",
  ]) {
    const fixtureRoot = path.resolve("fixture");
    const principalId = "fixture-principal";
    const authority = {
      root: fixtureRoot,
      principalId,
      authorizeWorkRead: () => true,
      authorizeWorkWrite: () => true,
    };
    const pair = {
      taskId: "fixture-task",
      attemptId: "fixture-attempt",
      workspaceId: "direct",
    };
    const calls: string[] = [];
    const { signal } = new AbortController();
    const report = await (runInNewContext(body, {
      assert,
      path,
      AbortController,
      AbortSignal,
      signal,
      assertActive: () => assert.equal(signal.aborted, false),
      Error,
      root: fixtureRoot,
      base: "base",
      preflight: false,
      directDiagnostic: false,
      mode: "direct",
      roles: codexExecutorRoles,
      verified: { capability: {} },
      fixtureEmail: "fixture@example.invalid",
      createLocalPrincipalId: () => principalId,
      readLocalGitPrincipal: () => principalId,
      resolveLocalWorkAccess: () => authority,
      permitted: () => true,
      randomUUID: () => "unused-isolation-id",
      hash: () => "baseline-index",
      fs: {
        readFileSync: (file: string) => {
          assert.equal(file, path.join(fixtureRoot, ".git", "index"));
          return Buffer.from("index");
        },
      },
      setTimeout: () => 1,
      clearTimeout: (timer: number) => assert.equal(timer, 1),
      queueVerificationAttempt: async () => {
        calls.push("admit");
        return {
          status: "queued",
          taskId: pair.taskId,
          attemptId: pair.attemptId,
        };
      },
      runWorkspaceTrialAttempt: async (
        _access: unknown,
        target: typeof pair,
      ) => {
        calls.push("wait");
        assert.equal(target.taskId, pair.taskId);
        assert.equal(target.attemptId, pair.attemptId);
        assert.equal(target.workspaceId, pair.workspaceId);
        return {
          status: "terminal",
          attempt: { ...pair, outcome: "completed" },
        };
      },
      trialDefinition: () => ({}),
      verifySettledWorkspaceTrial: (
        _repository: unknown,
        _access: unknown,
        target: typeof pair,
      ) => {
        calls.push("settlement");
        assert.equal(target.attemptId, pair.attemptId);
        if (fault === "exception")
          throw new Error("SYNTHETIC_FREE_FORM_NOT_A_CODE");
        return {
          status: "unconfirmed",
          ...(fault === "unknown-with-reference" && {
            recoveryId: "same-recovery",
          }),
        };
      },
      readRegisteredWorkspace: () =>
        assert.fail("workspace_changes_after_unknown_forbidden"),
      git: () => assert.fail("git_after_unknown_forbidden"),
    }) as Promise<Record<string, unknown>>);
    assert.deepEqual(calls, ["admit", "wait", "settlement"]);
    assert.equal(report.attemptStatus, "terminal");
    assert.equal(report.attemptOutcome, "completed");
    assert.equal(JSON.stringify(report.splitAttempt), JSON.stringify(pair));
    assert.equal(
      report.recoveryId,
      fault === "unknown-with-reference" ? "same-recovery" : undefined,
    );
    assert.equal(report.failureStep, "verify_split_completion");
    assert.equal(
      report.primaryFailure,
      fault === "exception"
        ? "workspace_verification_exception"
        : "trial_completion_unconfirmed",
    );
    assert.doesNotMatch(
      JSON.stringify(report),
      /SYNTHETIC_FREE_FORM_NOT_A_CODE/u,
    );
    assert.equal(report.completion, undefined);
    assert.equal(report.runtimeClean, false);
    assert.equal(report.closeConfirmed, false);
    assert.equal(report.limitedProbePassed, false);
  }
});

// 旧セッションの期限／結果／回復の契約は、上の分割試行の期限・初回終了照合と
// workspace-attempt-run.contract.test.ts の同一試行・取消・再発行なしで検証する。

/**
 * 通信例外は許可済み分類だけを保持する。
 * @trace ERB-IT-021
 * @precondition 合成例外のみ。外部接続なし。
 * @stimulus 既知／未知code、自由なmessage・cause。
 * @observation 投影JSON。
 * @oracle URL・秘密本文・未知codeを出力しない。
 * @cleanup N/A: 同期判定。
 * @responsibility 通信例外は許可済み分類だけを保持する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("通信診断は未知codeと自由な例外本文を保存しない", () => {
  assert.equal(
    projectVerificationTransportFailure(new Error("synthetic-secret")),
    null,
  );
  const result = projectVerificationTransportFailure(
    new Error("workbench_verification_transport_failed", {
      cause: {
        failureClass: "headers_unobserved",
        timedOut: false,
        transportCode: "synthetic-secret",
        url: "synthetic-secret",
      },
    }),
  );
  assert.equal(result?.transportCode, null);
  assert.equal(result?.failureClass, "headers_unobserved");
  assert.equal(result?.timedOut, false);
  assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
});

/**
 * 有界HTTPの実本文で期限発火と清掃中断を区別する。
 * @trace ERB-IT-021
 * @precondition fetch・Timer・Readerは有限代役。外部通信なし。
 * @stimulus 接続拒否、期限超過、本文切断、本文上限、Reader回収失敗。
 * @observation 固定診断とReader解放。
 * @oracle 期限発火だけtimedOut=true、本文の清掃abortはfalse。
 * @cleanup Timer解除とReaderのcancel／releaseLockを観測する。
 * @responsibility 有界HTTPの実本文で期限発火と清掃中断を区別する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("HTTP試験器は期限超過と本文清掃のabortを区別する", async () => {
  const source = fs.readFileSync(
    new URL("../support/ai-verification-http.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("export async function requestBounded(");
  const end = source.indexOf("\n/**", start);
  assert.ok(start > 0 && end > start);
  const body = stripTypeScriptTypes(
    source.slice(start, end).replace("export async", "async"),
  );
  const scenarios = [
    "refused",
    "timeout",
    "read-failed",
    "body-limit",
    "reader-cleanup-failed",
  ];
  for (const { route, scenario } of [
    "/api/repositories/fixture/workspaces?limit=20",
    "/api/repositories/fixture/tasks/task.fixture/attempts/latest",
    "/api/session",
    "/api/repositories/fixture/workspaces/",
  ].flatMap((route) => scenarios.map((scenario) => ({ route, scenario })))) {
    let expire!: () => void;
    let releases = 0;
    let cancels = 0;
    let clears = 0;
    let fetches = 0;
    let aborts = 0;
    const invoke = runInNewContext(`${body}\nrequestBounded`, {
      Error,
      URL,
      AbortController,
      Buffer,
      Object,
      isVerificationWorkspaceRead,
      setTimeout: (callback: () => void, ms: number) => {
        if (ms === (isVerificationWorkspaceRead(route) ? 60_000 : 15_000))
          expire = callback;
        return 1;
      },
      clearTimeout: () => {
        clears++;
      },
      fetch: async (_url: URL, options: { signal: AbortSignal }) => {
        fetches++;
        options.signal.addEventListener(
          "abort",
          () => {
            aborts++;
          },
          { once: true },
        );
        if (scenario === "timeout") expire();
        if (["refused", "timeout"].includes(scenario))
          throw new TypeError("synthetic-secret", {
            cause: Object.assign(new Error("synthetic-secret"), {
              code: "ECONNREFUSED",
            }),
          });
        return {
          body: {
            getReader: () => ({
              read: async () => {
                if (scenario === "body-limit")
                  return { done: false, value: Buffer.alloc(1024 * 1024 + 1) };
                throw new Error("synthetic-secret");
              },
              cancel: async () => {
                cancels++;
                if (scenario === "reader-cleanup-failed")
                  throw new Error("synthetic-secret");
              },
              releaseLock: () => {
                releases++;
              },
            }),
          },
        };
      },
    }) as (url: string, route: string) => Promise<unknown>;
    let error: unknown;
    try {
      await invoke("http://synthetic.invalid", route);
    } catch (caught) {
      error = caught;
    }
    const diagnostic = projectVerificationTransportFailure(error);
    assert.ok(diagnostic, scenario);
    assert.equal(diagnostic.timedOut, scenario === "timeout", scenario);
    assert.equal(
      diagnostic.reason,
      ["refused", "timeout"].includes(scenario)
        ? "workbench_verification_transport_failed"
        : scenario === "reader-cleanup-failed"
          ? "workbench_verification_reader_cleanup_unknown"
          : "workbench_verification_response_incomplete",
    );
    assert.equal(releases, ["refused", "timeout"].includes(scenario) ? 0 : 1);
    assert.equal(cancels, releases);
    assert.equal(fetches, 1);
    assert.equal(aborts, 1);
    assert.ok(clears > 0);
    assert.equal(
      JSON.stringify(diagnostic).includes("synthetic-secret"),
      false,
    );
  }
});

/**
 * 合成編集試験も明示された一回の用途以外を受け付けない。
 * @trace ERB-IT-021
 * @precondition 実AI・Dockerを起動しない不正引数だけを与える。
 * @stimulus 同意なし・追加引数・未知用途。
 * @observation 実CLIの終了値。
 * @oracle 64で外部Effect前に停止する。
 * @cleanup 子Processの終了を待つ。試験Rootは作成されない。
 * @responsibility 合成編集試験も明示された一回の用途以外を受け付けない。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Workspace実AI試験CLIは同意なしと未知引数を起動前に拒否する", () => {
  const entry = fileURLToPath(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
  );
  for (const args of [
    [],
    ["--unknown"],
    ["--external-send-confirmed", "--retry"],
    ["--start-claude-executor"],
    ["--external-send-confirmed-claude-executor", "--external-send-confirmed"],
  ]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, [entry, ...args], {
          stdio: "pipe",
          windowsHide: true,
          timeout: 15_000,
        }),
      (error: unknown) =>
        error !== null &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 64,
    );
  }
});

/**
 * 試験器のRoot検査と清掃失敗を実main本文で反証する。
 * @trace ERB-IT-021
 * @precondition Filesystem・Providerは有限代役であり実Effectなし。
 * @stimulus 親のlink、自己生成物削除EPERM、正常終了。
 * @observation 作成件数、元Task結果、保存した清掃失敗、終了値。
 * @oracle linkは書込み0、削除失敗は元結果を保持してexit2。
 * @cleanup N/A: 実資源を作らない。
 * @responsibility 試験器のRoot検査と清掃失敗を実main本文で反証する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Workspace試験mainは作成前のRoot検査と元結果を失わない清掃を行う", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("async function main()"),
    source.lastIndexOf("export const verificationResult"),
  );
  for (const scenario of [
    "unsupported-node",
    "signal-registration-fails",
    "signal-before-work",
    "signal-during-attempt",
    "signal-during-cleanup",
    "signal-during-release",
    "signal-release-unconfirmed",
    "success",
    "direct-diagnostic",
    "cleanup-fails",
    "task-failed-clean",
    "linked-parent",
    "source-before-unavailable",
    "source-changed",
    "source-commit-changed",
    "source-tree-changed",
    "source-identity-changed",
    "source-unknown",
    "storage-blocked",
    "unexpected-mode",
    "duplicate-mode",
    "fresh-realpath-mismatch",
    "fresh-root-link",
    "fresh-parent-create-fails",
  ]) {
    let writes = 0;
    let freshRoots = 0;
    let verifyCalls = 0;
    let deletions = 0;
    let consoleReport = "";
    let sourceReads = 0;
    let repositoryChecks = 0;
    let dockerChecks = 0;
    const stderr: string[] = [];
    const saved: string[] = [];
    const signals = new EventEmitter();
    let pendingTerminalSignal = false;
    const processState = {
      argv: [
        "node",
        "probe",
        scenario === "direct-diagnostic"
          ? "--external-send-confirmed-direct-diagnostic"
          : "--preflight",
      ],
      versions: {
        node: scenario === "unsupported-node" ? "24.11.9" : "24.12.0",
      },
      cwd: () => path.resolve("fixture"),
      exitCode: 0,
      stderr: { write: (message: string) => stderr.push(message) },
      on: (signal: string, handler: () => void) => {
        signals.on(signal, handler);
        if (signal === "SIGTERM" && scenario === "signal-registration-fails")
          throw Error("synthetic_signal_registration_failure");
      },
      removeListener: (signal: string, handler: () => void) => {
        if (signal === "SIGINT" && scenario === "signal-during-release")
          signals.emit(signal);
        signals.removeListener(signal, handler);
        if (signal === "SIGINT" && scenario === "signal-release-unconfirmed")
          throw Error("synthetic_signal_release_failure");
      },
    };
    const execution = runInNewContext(
      stripTypeScriptTypes(`${body}\nmain();`),
      {
        assert,
        path,
        isSupportedNodeVersion,
        bindWorkspaceVerificationCancellation,
        waitForWorkTimer: async (phase: unknown) => {
          assert.equal(phase, "next_turn");
          if (!pendingTerminalSignal) return;
          pendingTerminalSignal = false;
          signals.emit("SIGINT");
        },
        Error,
        selectWorkspaceTrialRoles,
        observeWorkspaceVerificationSource: () => {
          sourceReads++;
          if (scenario === "source-before-unavailable") return null;
          if (sourceReads > 1 && scenario === "source-unknown")
            throw new Error("synthetic_observation_unknown");
          return {
            scope: "crdd-server/development-source-snapshot/v1",
            sourceSha256:
              sourceReads > 1 && scenario === "source-changed"
                ? "different"
                : "same",
            sourceIdentitySha256:
              sourceReads > 1 && scenario === "source-identity-changed"
                ? "different-identity"
                : "identity",
            crddCommit:
              sourceReads > 1 && scenario === "source-commit-changed"
                ? "different-commit"
                : "source-commit",
            crddTree:
              sourceReads > 1 && scenario === "source-tree-changed"
                ? "different-tree"
                : "source-tree",
          };
        },
        process: processState,
        getRepository: () => {
          repositoryChecks++;
          return { status: "completed", capability: {} };
        },
        resolveVerifiedRepositoryRoot: () => processState.cwd(),
        resolveRepositoryRuntimeDataPaths: () => ({
          tests: path.join(processState.cwd(), ".crdd", "tests"),
        }),
        observeRepositoryRuntimeDataArea: () => ({
          status: scenario === "linked-parent" ? "blocked" : "ready",
        }),
        observeVerificationDockerInventory: () => {
          dockerChecks++;
          if (scenario === "signal-before-work" && dockerChecks === 1)
            signals.emit("SIGINT");
          return { containers: [], networks: [] };
        },
        assessVerificationDockerInventory: () => ({ status: "verified" }),
        assessFixtureRemoval: () => ({
          eligible: scenario !== "storage-blocked",
          reason: "synthetic",
        }),
        verify: async (
          _parent: string,
          mode: string,
          _preflight: boolean,
          _directDiagnostic: boolean,
          _roles: unknown,
          signal: AbortSignal,
        ) => {
          verifyCalls++;
          if (scenario === "signal-during-attempt") {
            let cancellationCount = 0;
            signal.addEventListener("abort", () => cancellationCount++);
            signals.emit("SIGINT");
            signals.emit("SIGTERM");
            await Promise.resolve();
            assert.equal(signal.aborted, true);
            assert.equal(cancellationCount, 1);
            return {
              mode,
              limitedProbePassed: false,
              recoveryId: "same-attempt",
            };
          }
          return {
            mode:
              scenario === "unexpected-mode"
                ? "../escape"
                : scenario === "duplicate-mode"
                  ? "direct"
                  : mode,
            limitedProbePassed: scenario !== "task-failed-clean",
            runtimeClean: true,
            workspaceClean: true,
            closeConfirmed: true,
            task: { primaryFailure: null },
          };
        },
        fs: {
          mkdtempSync: (prefix: string) => {
            assert.equal(
              prefix,
              path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-"),
            );
            freshRoots++;
            writes++;
            return `${prefix}fresh-${freshRoots}`;
          },
          lstatSync: () => ({
            isDirectory: () => true,
            isSymbolicLink: () =>
              ["linked-parent", "fresh-root-link"].includes(scenario),
          }),
          realpathSync: {
            native: (value: string) =>
              scenario === "fresh-realpath-mismatch"
                ? `${value}-different`
                : value,
          },
          existsSync: () => false,
          mkdirSync: () => {
            if (scenario === "fresh-parent-create-fails")
              throw new Error("synthetic_mkdir_failure");
            writes++;
          },
          rmSync: (value: string) => {
            deletions++;
            if (scenario === "signal-during-cleanup" && deletions === 1)
              pendingTerminalSignal = true;
            if (scenario === "cleanup-fails" && value.endsWith("direct"))
              throw new Error("EPERM");
          },
          writeFileSync: (_file: string, value: string) => {
            writes++;
            saved.push(value);
          },
        },
        console: {
          log: (value: string) => {
            consoleReport = value;
          },
        },
      },
    );
    if (scenario === "unsupported-node") {
      assert.equal(await execution, undefined);
      assert.equal(processState.exitCode, 2);
      assert.deepEqual(stderr, [
        "workspace_verification_node_version_unsupported\n",
      ]);
      assert.deepEqual(
        [
          repositoryChecks,
          sourceReads,
          dockerChecks,
          writes,
          verifyCalls,
          deletions,
        ],
        [0, 0, 0, 0, 0, 0],
      );
    } else if (scenario === "signal-registration-fails") {
      assert.equal(await execution, undefined);
      assert.equal(processState.exitCode, 2);
      assert.deepEqual(stderr, [
        "workspace_verification_cancellation_binding_failed\n",
      ]);
      assert.deepEqual(
        [repositoryChecks, sourceReads, dockerChecks, writes],
        [0, 0, 0, 0],
      );
    } else if (scenario === "signal-before-work") {
      await assert.rejects(execution, /workspace_verification_cancelled/u);
      assert.equal(verifyCalls, 0);
      assert.equal(writes, 0);
    } else if (scenario === "signal-during-attempt") {
      await execution;
      assert.equal(processState.exitCode, 2);
      const report = JSON.parse(saved.at(-1) ?? "null");
      assert.equal(report.cancellationRequested, true);
      assert.equal(report.results[0]?.recoveryId, "same-attempt");
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(verifyCalls, 1);
      assert.equal(deletions, 0);
    } else if (scenario === "signal-during-cleanup") {
      await execution;
      assert.equal(processState.exitCode, 2);
      const report = JSON.parse(saved.at(-1) ?? "null");
      assert.equal(report.cancellationRequested, true);
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(verifyCalls, 2);
      assert.equal(deletions, 1);
    } else if (
      scenario === "signal-during-release" ||
      scenario === "signal-release-unconfirmed"
    ) {
      await execution;
      const report = JSON.parse(saved.at(-1) ?? "null");
      assert.equal(processState.exitCode, 2);
      assert.equal(verifyCalls, 2);
      assert.equal(
        report.cancellationRequested,
        scenario === "signal-during-release" ? true : undefined,
      );
      assert.equal(
        report.signalListenerCleanupUnconfirmed,
        scenario === "signal-release-unconfirmed" ? true : undefined,
      );
    } else if (scenario === "linked-parent") {
      await assert.rejects(execution, /verification_parent_invalid/u);
      assert.equal(writes, 0);
      assert.equal(freshRoots, 0);
    } else if (scenario === "source-before-unavailable") {
      await assert.rejects(execution, /verification_source_unobserved/u);
      assert.equal(sourceReads, 1);
      assert.equal(writes, 0);
      assert.equal(freshRoots, 0);
      assert.equal(verifyCalls, 0);
    } else if (scenario.startsWith("fresh-")) {
      await execution;
      const report = JSON.parse(consoleReport);
      assert.equal(freshRoots, 1);
      assert.equal(verifyCalls, 0);
      assert.equal(deletions, 0);
      assert.equal(saved.length, 0);
      assert.equal(
        report.trialRoot,
        path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-fresh-1"),
      );
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(report.preflightFailure, "verification_root_unconfirmed");
      assert.equal(processState.exitCode, 2);
    } else {
      await execution;
      const report = JSON.parse(saved.at(-1) ?? "null");
      assert.equal(freshRoots, 1);
      assert.equal(
        report.trialRoot,
        path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-fresh-1"),
      );
      assert.equal(
        report.results.length,
        scenario === "task-failed-clean" || scenario === "direct-diagnostic"
          ? 1
          : 2,
      );
      assert.equal(report.results[0].task.primaryFailure, null);
      assert.equal(
        report.fixtureRootsRemoved,
        ![
          "cleanup-fails",
          "storage-blocked",
          "task-failed-clean",
          "unexpected-mode",
          "duplicate-mode",
        ].includes(scenario),
      );
      assert.equal(sourceReads, 2);
      assert.equal(report.crddCommit, "source-commit");
      assert.equal(report.crddTree, "source-tree");
      assert.equal(report.sourceUnchanged, !scenario.startsWith("source-"));
      assert.equal(
        processState.exitCode,
        scenario === "success" || scenario === "direct-diagnostic" ? 0 : 2,
      );
      if (scenario === "direct-diagnostic") {
        assert.equal(verifyCalls, 1);
        assert.equal(report.results[0].mode, "direct");
        assert.equal(report.instrumentedDiagnostic, true);
        assert.equal(report.fullE2eVerified, false);
      }
      if (scenario === "cleanup-fails")
        assert.deepEqual(report.fixtureCleanupFailures, [
          "direct_fixture_removal_failed",
        ]);
    }
    assert.equal(signals.listenerCount("SIGINT"), 0, scenario);
    assert.equal(signals.listenerCount("SIGTERM"), 0, scenario);
  }
});

/** 分割保存の清掃は試行・回復の確定と同じGit実体を前提とする。 @trace ERB-IT-021 */
test("分割保存の検証は元の試行・作業領域・回復を照合できなければ清掃を認めない", () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("function assessFixtureRemoval("),
    source.indexOf("async function main()"),
  );
  const parent = path.resolve("synthetic-split-preflight");
  const root = path.join(parent, "direct");
  const area = path.join(root, ".crdd");
  const config = path.join(area, "config");
  const workspaces = path.join(area, "workspaces");
  const locks = path.join(area, "lock");
  const direct = path.join(workspaces, "direct");
  const works = path.join(area, "works");
  const recovery = path.join(area, "recovery");
  const gitArea = path.join(root, ".git");
  const content = new Map([
    ["source.txt", "DIRECT_OK\n"],
    ["dirty.txt", "EXISTING_DIRTY\n"],
    ["staged.txt", "EXISTING_STAGE\n"],
    ["unselected.txt", "EXISTING_UNTRACKED\n"],
  ]);
  for (const preflightOnly of [true, false])
    for (const condition of [
      "closed",
      "pending",
      "queued",
      "recovery",
      "late-recovery",
      "recovery-root-unconfirmed",
      "recovery-records-unconfirmed",
      "unknown",
      "config-directory",
      "merge",
      "link",
      "nested-link",
      "root-alias",
      "unknown-mode",
      "worktree-remaining",
      "git-ref-remaining",
      "lock-held",
      "baseline-content-changed",
      "staged-path-changed",
      "git-unknown",
      "branch-advanced",
      ...(preflightOnly
        ? []
        : [
            "wrong-attempt",
            "wrong-workspace",
            "wrong-principal",
            "settlement-unknown",
            "settlement-unknown-no-ref",
            "changed-terminal-proof",
            "configuration-changed",
            "foreign-task",
            "failed",
            "activity-pending",
          ]),
    ] as const) {
      const pair = {
        taskId: "00000000-0000-4000-8000-000000000015",
        attemptId: "fixture-attempt",
        workspaceId: "direct",
      };
      const completion = {
        status: "settled",
        ...pair,
        outcome: condition === "failed" ? "failed" : "completed",
      };
      const trialCoordinatorConfig = "fixture coordinator config";
      const activity = path.join(area, "execution-intelligence");
      const directories = new Map<string, string[]>([
        [root, [".crdd", ".git", ...content.keys()]],
        [
          area,
          [
            "config",
            "lock",
            "recovery",
            "works",
            "workspaces",
            ...(condition === "unknown" ? ["unregistered-fixture"] : []),
            ...(!preflightOnly ? ["execution-intelligence"] : []),
          ],
        ],
        [
          config,
          [
            "ai-selection.json",
            ...(!preflightOnly ? ["coordinator.json"] : []),
            "external-send-policy.json",
            "repository-manifest.json",
          ],
        ],
        [
          direct,
          [
            "queue.json",
            ...(condition === "pending" ? ["queue.json.pending"] : []),
          ],
        ],
        [workspaces, ["direct"]],
        [works, ["decisions", "format.json", "objectives", "tasks"]],
        ...["decisions", "objectives", "tasks"].map(
          (name): [string, string[]] => [
            path.join(works, name),
            !preflightOnly && name === "tasks"
              ? [
                  `${pair.taskId}.json`,
                  ...(condition === "foreign-task" ? ["foreign.json"] : []),
                ]
              : [],
          ],
        ),
        ...(!preflightOnly
          ? [
              [
                activity,
                condition === "activity-pending"
                  ? ["history.pending.jsonl"]
                  : ["history.jsonl"],
              ] as [string, string[]],
            ]
          : []),
        [locks, condition === "lock-held" ? ["workspace.dispatch.lock"] : []],
        [recovery, condition === "recovery" ? ["work-write.fixture.json"] : []],
        [gitArea, condition === "merge" ? ["MERGE_HEAD"] : []],
      ]);
      if (condition === "config-directory") {
        directories.set(path.join(config, "ai-selection.json"), ["unexpected"]);
      }
      const recoveryAccess = Object.freeze({});
      const gate = runInNewContext(
        stripTypeScriptTypes(`
        const fs = { ...fixtureFs, readdirSync: (...args) => [...fixtureFs.readdirSync(...args)] };
        ${body}
        assessFixtureRemoval(parent, mode, evidence, roles);
      `),
        {
          assert,
          path,
          parent,
          mode: condition === "unknown-mode" ? "../escape" : "direct",
          roles: codexExecutorRoles,
          evidence: {
            mode: "direct",
            preflightOnly,
            base: "fixture-base",
            attemptOutcome: condition === "failed" ? "failed" : "completed",
            splitAttempt:
              condition === "wrong-workspace"
                ? { ...pair, workspaceId: "other" }
                : pair,
            completion,
          },
          trialCoordinatorConfig,
          fixtureEmail: "test@example.invalid",
          createLocalPrincipalId: () => "fixture-principal",
          resolveLocalWorkAccess: () => ({
            root,
            principalId:
              condition === "wrong-principal" ? "other" : "fixture-principal",
            authorizeWorkRead: () => true,
          }),
          trialDefinition: (expected: string) => {
            assert.equal(expected, "DIRECT_OK\n");
            return "fixture-definition";
          },
          verifySettledWorkspaceTrial: (
            _cap: unknown,
            _access: unknown,
            target: typeof pair,
            definition: string,
          ) => {
            assert.equal(target, pair);
            assert.equal(definition, "fixture-definition");
            assert.deepEqual(directories.get(recovery), []);
            if (condition === "settlement-unknown")
              return {
                status: "unconfirmed",
                recoveryId: "same-original-recovery",
              };
            if (condition === "settlement-unknown-no-ref")
              return { status: "unconfirmed" };
            if (condition === "wrong-attempt")
              return { ...completion, attemptId: "other" };
            if (condition === "changed-terminal-proof")
              return { ...completion, launchGeneration: "other-generation" };
            return completion;
          },
          getRepository: () => ({ status: "completed", capability: {} }),
          resolveRepositoryRuntimeDataPaths: () => ({
            config,
            workspaces,
            locks,
          }),
          prepareFixtureRecovery: () =>
            condition === "recovery-root-unconfirmed" ? null : recoveryAccess,
          observeWorkMaintenanceStorage: (access: unknown) => {
            assert.equal(access, recoveryAccess);
            return condition === "recovery-records-unconfirmed"
              ? "unknown"
              : "work";
          },
          fixtureFs: {
            lstatSync: (file: string) => ({
              isSymbolicLink: () =>
                (condition === "link" && file === direct) ||
                (condition === "nested-link" &&
                  file === path.join(direct, "queue.json")),
              isDirectory: () => directories.has(file),
              isFile: () => !directories.has(file),
            }),
            readdirSync: (directory: string) => {
              const files = directories.get(directory);
              assert.ok(files);
              return [...files];
            },
            readFileSync: (file: string) =>
              file === path.join(direct, "queue.json")
                ? condition === "queued"
                  ? '[{"taskId":"fixture","attemptId":"fixture"}]\n'
                  : "[]\n"
                : path.basename(file) === "coordinator.json"
                  ? condition === "configuration-changed"
                    ? "other config"
                    : trialCoordinatorConfig
                  : condition === "baseline-content-changed" &&
                      path.basename(file) === "dirty.txt"
                    ? "unexpected content"
                    : content.get(path.basename(file)),
            realpathSync: {
              native: (file: string) =>
                condition === "root-alias" && file === root
                  ? path.join(parent, "another")
                  : file,
            },
          },
          git: (_root: string, command: string[]) => {
            switch (command[0]) {
              case "worktree":
                return condition === "worktree-remaining"
                  ? `worktree ${root}\nworktree remaining`
                  : `worktree ${root}`;
              case "for-each-ref":
                return condition === "git-ref-remaining"
                  ? "refs/heads/crdd/workspace/remaining"
                  : "";
              case "rev-parse":
                if (condition === "git-unknown") throw Error("git_unobserved");
                return condition === "branch-advanced"
                  ? "other-head"
                  : "fixture-base";
              case "diff":
                if (condition === "late-recovery")
                  directories.set(recovery, ["work-write.fixture.json"]);
                return condition === "staged-path-changed"
                  ? "another.txt"
                  : "staged.txt";
              default:
                return assert.fail("unexpected_git_command");
            }
          },
        },
      );
      assert.equal(gate.eligible, condition === "closed", condition);
      assert.equal(
        gate.terminalVerified,
        !preflightOnly && (condition === "closed" || condition === "failed")
          ? true
          : undefined,
        condition,
      );
      assert.equal(
        gate.recoveryId,
        condition === "settlement-unknown"
          ? "same-original-recovery"
          : undefined,
        condition,
      );
    }
});

/**
 * 実inventory Readerは欠測を拒否しIPAMとOptions差を比較へ搬送する。
 * @trace ERB-IT-021
 * @precondition Docker CLI出力だけを有限代役に置き換える。
 * @stimulus 正常inspect、IPAM／Options差、欠測・不正JSON・取得失敗を与える。
 * @observation 実Readerの戻り値とConfiguration Hash。
 * @oracle 不完全観測を空配列へ畳まず、意味上の構成差をHashへ反映する。
 * @cleanup N/A: Docker CLIを実行しない。
 * @responsibility 不完全観測を空配列へ畳まず、意味上の構成差をHashへ反映する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Isolationの清掃は実試行とマージ先の確定したGit結果を照合する", () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const body = stripTypeScriptTypes(
    source.slice(
      source.indexOf("function assessFixtureRemoval("),
      source.indexOf("async function main()"),
    ),
  );
  const parent = path.resolve("synthetic-isolation");
  const root = path.join(parent, "isolated");
  const area = path.join(root, ".crdd");
  const config = path.join(area, "config");
  const locks = path.join(area, "lock");
  const workspaces = path.join(area, "workspaces");
  const direct = path.join(workspaces, "direct");
  const works = path.join(area, "works");
  const queue = path.join(direct, "queue.json");
  const recovery = path.join(area, "recovery");
  const fixed = {
    taskId: "00000000-0000-4000-8000-000000000016",
    attemptId: "fixture-attempt",
    workspaceId: "fixture-workspace",
  };
  const proof = {
    status: "settled",
    ...fixed,
    outcome: "completed",
    launchGeneration: "fixture-launch",
  };
  for (const scenario of [
    "closed",
    "merge-head-differs",
    "merge-parents-differ",
    "merge-tree-differs",
    "git-dirty",
    "isolation-still-registered",
    "foreign-recovery",
    "proof-unavailable-after-git",
    "result-replaced-after-git",
  ] as const) {
    const dirs = new Map<string, string[]>([
      [root, [".git", ".crdd"]],
      [path.join(root, ".git"), []],
      [area, ["config", "lock", "recovery", "works", "workspaces"]],
      [
        config,
        [
          "ai-selection.json",
          "coordinator.json",
          "external-send-policy.json",
          "repository-manifest.json",
        ],
      ],
      [locks, []],
      [
        recovery,
        scenario === "foreign-recovery" ? ["work-write.foreign.json"] : [],
      ],
      [works, ["decisions", "format.json", "objectives", "tasks"]],
      [path.join(works, "decisions"), []],
      [path.join(works, "objectives"), []],
      [path.join(works, "tasks"), [`${fixed.taskId}.json`]],
      [
        workspaces,
        [
          "direct",
          ...(scenario === "isolation-still-registered"
            ? [fixed.workspaceId]
            : []),
        ],
      ],
      [direct, ["queue.json"]],
      [path.join(workspaces, fixed.workspaceId), []],
    ]);
    let checkedGit = false;
    let settlementReads = 0;
    const gate = runInNewContext(
      `const fs = { ...fixtureFs, readdirSync: (...args) => [...fixtureFs.readdirSync(...args)] };\n${body}\nassessFixtureRemoval(parent, "isolated", evidence, roles);`,
      {
        assert,
        path,
        parent,
        roles: codexExecutorRoles,
        evidence: {
          mode: "isolated",
          base: "base",
          mergeCommit: "merged",
          mergeTargetHead: "target",
          sourceCommit: "source",
          workspaceId: fixed.workspaceId,
          splitAttempt: fixed,
          attemptOutcome: "completed",
          completion: proof,
        },
        getRepository: () => ({ status: "completed", capability: {} }),
        resolveRepositoryRuntimeDataPaths: () => ({
          config,
          locks,
          workspaces,
        }),
        prepareFixtureRecovery: () => ({}),
        observeWorkMaintenanceStorage: () => "work",
        trialCoordinatorConfig: "fixture-config",
        fixtureEmail: "fixture@example.invalid",
        createLocalPrincipalId: () => "fixture-principal",
        resolveLocalWorkAccess: () => ({
          root,
          principalId: "fixture-principal",
          authorizeWorkRead: () => true,
        }),
        trialDefinition: () => ({}),
        verifySettledWorkspaceTrial: (
          _root: unknown,
          _access: unknown,
          pair: unknown,
        ) => {
          settlementReads++;
          assert.equal(pair, fixed);
          assert.equal(checkedGit, true);
          assert.deepEqual(dirs.get(recovery), []);
          if (scenario === "proof-unavailable-after-git")
            return {
              status: "unconfirmed",
              recoveryId: "same-isolation-recovery",
            };
          if (scenario === "result-replaced-after-git")
            return { ...proof, launchGeneration: "another-launch" };
          return proof;
        },
        fixtureFs: {
          realpathSync: { native: (name: string) => name },
          lstatSync: (name: string) => ({
            isSymbolicLink: () => false,
            isDirectory: () => dirs.has(name),
            isFile: () => !dirs.has(name),
          }),
          readdirSync: (name: string) => {
            const found = dirs.get(name);
            assert.ok(found);
            return [...found];
          },
          readFileSync: (name: string) =>
            name === queue ? "[]\n" : "fixture-config",
        },
        git: (_root: string, args: string[]) => {
          switch (args[0]) {
            case "worktree":
              return `worktree ${root}`;
            case "for-each-ref":
              return "";
            case "status":
              return scenario === "git-dirty" ? " M accidental" : "";
            case "rev-list":
              return scenario === "merge-parents-differ"
                ? "merged wrong-origin source"
                : "merged target source";
            case "rev-parse":
              if (args[1] === "HEAD")
                return scenario === "merge-head-differs" ? "another" : "merged";
              if (args[1] === "source^{tree}") checkedGit = true;
              return scenario === "merge-tree-differs" &&
                args[1] === "source^{tree}"
                ? "another-tree"
                : "tree";
            default:
              return assert.fail("unexpected Git command");
          }
        },
      },
    );
    assert.equal(gate.eligible, scenario === "closed", scenario);
    assert.equal(
      gate.recoveryId,
      scenario === "proof-unavailable-after-git"
        ? "same-isolation-recovery"
        : undefined,
      scenario,
    );
    if (scenario === "closed") {
      assert.equal(settlementReads, 1);
      assert.equal(gate.terminalVerified, true);
    } else {
      assert.equal(gate.terminalVerified, undefined);
    }
  }
});

/** inventoryの欠測を誤って成功にしないことを確認する。 @trace ERB-IT-021 */
test("実inventory Readerは欠測を拒否しIPAMとOptions差を比較へ搬送する", () => {
  const source = fs.readFileSync(
    new URL("../support/ai-verification-http.ts", import.meta.url),
    "utf8",
  );
  const body = source
    .slice(
      source.indexOf("const digest ="),
      source.indexOf("/**\n * 標準Network"),
    )
    .replaceAll("export function", "function");
  assert.ok(body.includes("function validInventory"));
  /**
   * 構成Hashを比較する独立した合成Docker観測を作る。
   * @responsibility 各反例の前に正常な値を新規生成する。
   * @trace ERB-IT-021
   * @precondition 固定ID関数を使用する。
   * @stimulus 正常Containerと標準Networkを構築する。
   * @observation 独立した合成Object。
   * @oracle 反例間で変異を共有しない。
   * @cleanup N/A: Process内値のみ。
   * @boundary 合成観測から実Reader。
   */
  const raw = () => ({
    containers: [
      {
        Id: id(10),
        Name: "/existing",
        Image: id(20),
        State: { Status: "exited" },
        Config: { User: "1000", WorkingDir: "/work", Cmd: [], Entrypoint: [] },
        HostConfig: {},
        Mounts: [],
      },
    ],
    networks: base.networks.map((n) => ({
      Id: n.id,
      Name: n.name,
      Driver: n.driver,
      Scope: n.scope,
      Internal: false,
      EnableIPv4: true,
      EnableIPv6: false,
      Options: n.defaultBridge
        ? { "com.docker.network.bridge.default_bridge": "true" }
        : {},
      IPAM: { Driver: "default", Config: [], Options: null },
      Labels: null,
      Containers: {},
      Attachable: false,
      Ingress: false,
      ConfigOnly: false,
      ConfigFrom: {},
    })),
  });
  /**
   * 有限CLI出力を実inventory Reader本文へ渡す。
   * @responsibility 取得失敗と構成欠測を観測結果へ搬送する。
   * @trace ERB-IT-021
   * @precondition 合成inventoryと閉じた故障値を指定する。
   * @stimulus VMのCLI代役から一覧とinspect結果を返す。
   * @observation Reader結果又は不明。
   * @oracle 後続assertで差をHashへ反映し欠測を拒否する。
   * @cleanup N/A: VM内で完結し実CLIは発行しない。
   * @boundary 取得代役と本番相当Reader本文。
   */
  const run = (data: ReturnType<typeof raw>, fault = "") =>
    runInNewContext(
      stripTypeScriptTypes(`${body}\nobserveVerificationDockerInventory();`),
      {
        createHash,
        execFileSync: (
          _command: string,
          args: string[],
          options: { maxBuffer: number; timeout: number },
        ) => {
          assert.equal(options.maxBuffer, 1024 * 1024);
          assert.equal(options.timeout, 20_000);
          if (fault === "failure")
            throw new Error("synthetic_capacity_or_transport_failure");
          if (args[0] === "ps")
            return data.containers.map((item) => item.Id).join("\n");
          if (args[0] === "network" && args[1] === "ls")
            return data.networks.map((n) => n.Id).join("\n");
          if (fault === "json") return "{";
          return JSON.stringify(
            args[0] === "container" ? data.containers : data.networks,
          );
        },
      },
    );
  const baseline = run(raw());
  assert.ok(baseline);
  const many = raw();
  const container = many.containers[0];
  const network = many.networks[3];
  assert.ok(container && network);
  many.containers = Array.from({ length: 257 }, (_, index) => ({
    ...container,
    Id: id(1000 + index),
    Name: `/container-${index}`,
  }));
  many.networks = [
    ...many.networks.slice(0, 3),
    ...Array.from({ length: 257 }, (_, index) => ({
      ...network,
      Id: id(2000 + index),
      Name: `network-${index}`,
    })),
  ];
  const all = run(many);
  assert.equal(all?.containers.length, 257);
  assert.equal(all?.networks.length, 260);
  assert.equal(
    assessVerificationDockerInventory(all, all, true).status,
    "verified",
  );
  const changed = raw();
  const bridge = changed.networks[0];
  assert.ok(bridge);
  bridge.IPAM.Driver = "changed";
  assert.notEqual(
    run(changed)?.networks[0]?.configurationHash,
    baseline.networks[0]?.configurationHash,
  );
  bridge.IPAM.Driver = "default";
  Object.assign(bridge.Options, { mtu: "1400" });
  assert.notEqual(
    run(changed)?.networks[0]?.configurationHash,
    baseline.networks[0]?.configurationHash,
  );
  assert.equal(run(raw(), "failure"), null);
  assert.equal(run(raw(), "json"), null);
  for (const [section, fields] of [
    ["container", ["Config", "State", "HostConfig", "Mounts"]],
    ["config", ["User", "WorkingDir", "Cmd", "Entrypoint"]],
    [
      "network",
      [
        "Internal",
        "EnableIPv4",
        "EnableIPv6",
        "IPAM",
        "Containers",
        "Options",
        "Labels",
        "Attachable",
        "Ingress",
        "ConfigOnly",
        "ConfigFrom",
      ],
    ],
    ["ipam", ["Driver", "Config", "Options"]],
  ] as const) {
    for (const field of fields) {
      for (const invalid of [undefined, 42]) {
        const fixture = raw();
        const target =
          section === "container"
            ? fixture.containers[0]
            : section === "config"
              ? fixture.containers[0]?.Config
              : section === "ipam"
                ? fixture.networks[0]?.IPAM
                : fixture.networks[0];
        assert.ok(target);
        if (invalid === undefined) Reflect.deleteProperty(target, field);
        else Reflect.set(target, field, invalid);
        assert.equal(run(fixture), null, `${section}.${field}:${invalid}`);
      }
    }
  }
  for (const field of [
    "IPAM",
    "Containers",
    "Options",
    "Labels",
    "ConfigFrom",
  ]) {
    const fixture = raw();
    assert.ok(fixture.networks[0]);
    Reflect.set(fixture.networks[0], field, []);
    assert.equal(run(fixture), null, field);
  }
  const nullable = raw();
  assert.ok(nullable.containers[0]);
  assert.ok(nullable.networks[0]);
  Object.assign(nullable.containers[0].Config, {
    Cmd: null,
    Entrypoint: null,
  });
  Object.assign(nullable.networks[0].IPAM, { Config: null, Options: null });
  assert.ok(run(nullable));
  Reflect.deleteProperty(bridge, "IPAM");
  assert.equal(run(changed), null);
});

/**
 * 比較反例用の非秘密Docker IDを作る。
 * @responsibility 固定整数から64桁の合成IDを構築する。
 * @trace ERB-IT-021
 * @precondition 試験内の非負整数を使う。
 * @stimulus 16進表現を固定長へ埋める。
 * @observation ID文字列。
 * @oracle 正常IDと構成差を実Dockerなしで区別する。
 * @cleanup N/A: 値変換だけ。
 * @boundary 合成Docker inventory入力。
 */
const id = (n: number) => n.toString(16).padStart(64, "0");
type MutableInventory = {
  containers: [Record<string, unknown>, ...Record<string, unknown>[]];
  networks: [
    Record<string, unknown>,
    Record<string, unknown>,
    Record<string, unknown>,
    Record<string, unknown>,
  ];
};
const base: VerificationDockerInventory = {
  containers: [
    {
      id: id(10),
      name: "/existing",
      image: id(20),
      state: "exited",
      configurationHash: id(30),
    },
  ],
  networks: [
    {
      id: id(1),
      name: "bridge",
      driver: "bridge",
      scope: "local",
      defaultBridge: true,
      configurationHash: id(31),
    },
    {
      id: id(2),
      name: "host",
      driver: "host",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(32),
    },
    {
      id: id(3),
      name: "none",
      driver: "null",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(33),
    },
    {
      id: id(4),
      name: "user",
      driver: "bridge",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(34),
    },
  ],
};

/**
 * Docker比較は標準ID差を区別し不明・構成差・利用者資源差を拒否する。
 * @trace ERB-IT-021
 * @precondition 合成の既存Containerと標準／利用者Networkを用意する。
 * @stimulus ID世代差・属性差・欠測・重複・未回収を与える。
 * @observation 比較status、理由、専用診断と追加／消失ID。
 * @oracle 標準ID差だけを構成不変と分け、他の不明・変更を成功にしない。
 * @cleanup N/A: 値だけの比較。
 * @responsibility 標準ID差だけを構成不変と分け、他の不明・変更を成功にしない。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Docker比較は標準ID差を区別し不明・構成差・利用者資源差を拒否する", () => {
  assert.equal(
    assessVerificationDockerInventory(base, base, true).status,
    "verified",
  );
  const changed = structuredClone(base);
  const bridge = changed.networks[0];
  assert.ok(bridge);
  (bridge as { id: string }).id = id(101);
  const allowed = assessVerificationDockerInventory(base, changed, true);
  assert.equal(allowed.status, "verified");
  assert.equal(allowed.standardNetworkIdentityChanged, true);
  assert.equal(allowed.reason, "standard_network_identity_changed");
  assert.deepEqual(allowed.addedNetworks, [id(101)]);
  assert.deepEqual(allowed.removedNetworks, [id(1)]);
  assert.equal(
    assessVerificationDockerInventory(base, changed, false).status,
    "blocked",
  );
  for (const change of [
    (v: MutableInventory) => {
      v.networks[0].configurationHash = id(99);
    },
    (v: MutableInventory) => {
      v.networks[3].id = id(99);
    },
    (v: MutableInventory) => {
      v.containers[0].state = "running";
    },
    (v: MutableInventory) => {
      v.containers.push({
        ...v.containers[0],
        id: id(99),
        name: "/unexpected",
      });
    },
    (v: MutableInventory) => {
      v.networks.push({ ...v.networks[3], id: id(99), name: "unexpected" });
    },
  ]) {
    const value = structuredClone(base);
    change(value as unknown as MutableInventory);
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "blocked",
    );
  }
  for (const change of [
    (v: MutableInventory) => {
      v.networks[0].defaultBridge = false;
    },
    (v: MutableInventory) => {
      v.networks[1].driver = "bridge";
    },
    (v: MutableInventory) => {
      v.networks[2].scope = "swarm";
    },
    (v: MutableInventory) => {
      v.networks.push({ ...v.networks[0] });
    },
    (v: MutableInventory) => {
      v.networks.splice(0, 1);
    },
    (v: MutableInventory) => {
      v.containers[0].configurationHash = null;
    },
  ]) {
    const value = structuredClone(base);
    change(value as unknown as MutableInventory);
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "unknown",
    );
  }
  for (const value of [
    null,
    {},
    { containers: [], networks: [] },
    { containers: null, networks: base.networks },
  ]) {
    assert.equal(
      assessVerificationDockerInventory(value, base, true).status,
      "unknown",
    );
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "unknown",
    );
  }
});

/**
 * 正常な実Byteだけを受理する。
 * @responsibility UTF-8の長さとHashを本文なしで返すことを確認する。
 * @trace ERB-IT-021
 * @precondition 合成の日本語一行と末尾LF。
 * @stimulus 同じ実Byteを検査する。
 * @observation 長さ、Hash、返却fieldを確認する。
 * @oracle 固定Byteから導いた二値だけを返す。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("成果の実Byte・長さ・SHA-256を一致確認する", () => {
  const bytes = Buffer.from("合成成果\n");
  assert.deepEqual(
    verifyWorkspaceOutputBytes(
      bytes,
      "合成成果\n",
      ["source.txt"],
      "source.txt",
    ),
    {
      byteLength: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  );
});

/**
 * 改行・文字コード・本文の差を正規化せず拒否する。
 * @responsibility Reviewer approvedだけでは実Byte一致にならないことを反証する。
 * @trace ERB-IT-021
 * @precondition 合成の固定一行。
 * @stimulus CRLF、改行不足・過剰、別本文、不正UTF-8、BOMを渡す。
 * @observation 固定拒否理由。
 * @oracle 全てByte不一致。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("改行とUTF-8の差を成功へ丸めない", () => {
  for (const bytes of [
    Buffer.from("OK\r\n"),
    Buffer.from("OK"),
    Buffer.from("OK\n\n"),
    Buffer.from("BASE\n"),
    Buffer.from([0xff, 0x0a]),
    Buffer.from("\ufeffOK\n"),
  ])
    assert.throws(
      () =>
        verifyWorkspaceOutputBytes(bytes, "OK\n", ["source.txt"], "source.txt"),
      /workspace_output_bytes_mismatch/u,
    );
});

/**
 * 未観測・余計な変更・別Pathを拒否する。
 * @responsibility 本文だけ一致する不完全な成果を成功にしない。
 * @trace ERB-IT-021
 * @precondition 正常本文。
 * @stimulus 未観測、空、追加Path、重複Pathを渡す。
 * @observation 固定拒否理由。
 * @oracle 全て変更範囲不一致。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("本文一致でも変更Pathが不明又は過剰なら拒否する", () => {
  for (const paths of [
    null,
    [],
    ["other.txt"],
    ["source.txt", "other.txt"],
    ["source.txt", "source.txt"],
  ])
    assert.throws(
      () =>
        verifyWorkspaceOutputBytes(
          Buffer.from("OK\n"),
          "OK\n",
          paths,
          "source.txt",
        ),
      /workspace_output_changed_paths_mismatch/u,
    );
});

/** @trace ERB-IT-021 元からある差分を許容する範囲と新しく許可した変更を区別する。 */
test("Workspaceの変更一覧は既存の差分を保ち、追加の編集・ステージ・未追跡を拒否する", () => {
  const direct = {
    workingPaths: ["source.txt", "dirty.txt"],
    stagedPaths: ["staged.txt"],
    untrackedPaths: ["unselected.txt"],
  };
  const isolated = {
    workingPaths: ["source.txt"],
    stagedPaths: [],
    untrackedPaths: [],
  };
  assert.deepEqual(verifyWorkspaceEditPaths("direct", direct), ["source.txt"]);
  assert.deepEqual(verifyWorkspaceEditPaths("isolated", isolated), [
    "source.txt",
  ]);
  for (const changes of [
    { ...direct, workingPaths: ["source.txt"] },
    { ...direct, workingPaths: ["dirty.txt", "source.txt", "other.txt"] },
    { ...direct, stagedPaths: ["source.txt", "staged.txt"] },
    { ...direct, untrackedPaths: ["unselected.txt", "other.txt"] },
  ])
    assert.throws(
      () => verifyWorkspaceEditPaths("direct", changes),
      /workspace_change_observation_mismatch/u,
    );
});
