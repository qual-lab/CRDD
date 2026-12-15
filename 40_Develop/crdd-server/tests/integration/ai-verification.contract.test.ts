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
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { AiHistoryAttempt } from "@qual-lab/crdd-coordinator";
import { createLocalPrincipalId } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  readRepositorySnapshot,
} from "@qual-lab/crdd-version-control";
import {
  assessVerificationDockerInventory,
  observeVerificationDockerInventory,
  projectVerificationTransportFailure,
  requestBounded,
  type VerificationDockerInventory,
} from "../support/ai-verification-http.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { observeWorkspaceVerificationSource } from "../support/verification-source.ts";
import {
  projectWorkspaceTrialClaudeUsage,
  selectWorkspaceTrialRoles,
} from "../support/workspace-attempt-evidence.ts";
import {
  verifyWorkspaceEditPaths,
  verifyWorkspaceOutputBytes,
} from "../support/workspace-output-verification.ts";

const codexExecutorRoles = selectWorkspaceTrialRoles("codex");
const workUuidPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;

/** 終了証跡と一致する段からだけ、Claudeが報告した値と欠測を取り出す。 @trace ERB-IT-021 */
test("手動検証の使用量は確定した同じ試行・段の報告値だけを搬送する", () => {
  const target = { taskId: "task-a", attemptId: "attempt-a" };
  const completed = {
    ...target,
    objectiveId: null,
    startedAt: "2026-12-14T00:00:00.000Z",
    endedAt: "2026-12-14T00:01:00.000Z",
    status: "completed",
  } as const;
  const claude: AiHistoryAttempt["stages"][number] = {
    ...completed,
    stageId: "attempt-a.reviewer.0",
    role: "reviewer",
    round: 0,
    provider: "claude",
    model: "claude-test-model",
    reasoningEffort: null,
    elapsedMs: 3000,
    failureCategory: null,
    inputTokens: 0,
    outputTokens: 24,
    cacheReadTokens: null,
    cacheWriteTokens: 5,
    providerDurationMs: 1000,
    cost: { amount: 0.02, unit: "USD", source: "reported", kind: "currency" },
  };
  const codex: AiHistoryAttempt["stages"][number] = {
    ...claude,
    stageId: "attempt-a.executor.0",
    role: "executor",
    provider: "codex",
    outputTokens: 666,
  };
  const settlements = [
    { taskRole: "executor", round: 0, provider: "codex" },
    { taskRole: "reviewer", round: 0, provider: "claude" },
  ] as const;
  const observe = (history: AiHistoryAttempt | null) =>
    projectWorkspaceTrialClaudeUsage(history, target, settlements);

  assert.deepEqual(observe({ ...completed, stages: [codex, claude] }), {
    status: "reported",
    stages: [
      {
        role: "reviewer",
        round: 0,
        inputTokens: 0,
        outputTokens: 24,
        cacheReadTokens: null,
        cacheWriteTokens: 5,
        providerDurationMs: 1000,
        reportedCostUsd: 0.02,
      },
    ],
  });
  const missing = {
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    providerDurationMs: null,
  };
  for (const cost of [
    null,
    { amount: 0.02, unit: "USD", source: "estimated", kind: "currency" },
    { amount: 3, unit: "CRD", source: "reported", kind: "credit" },
  ] as const)
    assert.deepEqual(
      observe({
        ...completed,
        stages: [{ ...claude, ...missing, cost }, codex],
      }),
      {
        status: "not_reported",
        stages: [
          { role: "reviewer", round: 0, ...missing, reportedCostUsd: null },
        ],
      },
    );
  for (const history of [
    null,
    { ...completed, taskId: "different", stages: [codex, claude] },
    { ...completed, status: "open", endedAt: null, stages: [codex, claude] },
    { ...completed, stages: [codex] },
    { ...completed, stages: [claude, claude] },
    { ...completed, stages: [codex, { ...claude, attemptId: "different" }] },
    { ...completed, stages: [codex, { ...claude, stageId: "different" }] },
    { ...completed, stages: [codex, { ...claude, provider: "codex" }] },
    {
      ...completed,
      stages: [codex, { ...claude, status: "open", endedAt: null }],
    },
  ] satisfies readonly (AiHistoryAttempt | null)[])
    assert.deepEqual(observe(history), { status: "unconfirmed" });
});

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
test("Host Process: 作業領域の検証は実装と同じチェックアウトの改訂だけを観測する", (t) => {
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
for (const fault of [
  null,
  "source-content-changed",
  "source-commit-changed",
  "source-tree-changed",
  "source-identity-changed",
  "source-unconfirmed",
  "signal-during-release",
  "signal-release-unconfirmed",
  "signal-during-cleanup",
  "removal-unobservable",
  "cleanup-fails",
  "storage-blocked",
  "task-failed-clean",
] as const) {
  const faultInTask = fault === "task-failed-clean";
  const cleanupFailure =
    fault === "signal-during-cleanup"
      ? ["isolated_fixture_removal_failed"]
      : fault === "cleanup-fails" || fault === "storage-blocked"
        ? ["direct_fixture_removal_failed"]
        : faultInTask || fault === "removal-unobservable"
          ? ["fixture_root_or_removal_unconfirmed"]
          : [];
  test(
    fault === null
      ? "Host Process: WorkspaceのPackage直結事前確認はHTTPなしで実GitとDomainまで完了する"
      : cleanupFailure.length > 0
        ? `Host Process: Workspaceの事前確認は試行の結果を保ち清掃未確認を報告する (${fault})`
        : `Host Process: Workspaceの事前確認は報告時の異常でも両試行の終了結果を保つ (${fault})`,
    () => {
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
          ...(fault === null ? [] : [`--${fault}`]),
        ],
        {
          cwd: repository,
          encoding: "utf8",
          windowsHide: true,
          timeout: 180_000,
          stdio: ["ignore", "pipe", "pipe"],
          ...(fault === null
            ? {}
            : {
                env: Object.fromEntries(
                  Object.entries(process.env).filter(([key]) =>
                    /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
                      key,
                    ),
                  ),
                ),
              }),
        },
      );
      assert.equal(child.error, undefined);
      assert.equal(child.signal, null);
      assert.equal(child.status, fault === null ? 0 : 2, child.stderr);
      assert.doesNotMatch(child.stderr, /(?:AssertionError|ERR_ASSERTION)/u);
      const report = JSON.parse(
        child.stdout.trim().split(/\r?\n/u).at(-1) ?? "null",
      );
      assert.equal(report.preflightOnly, true);
      assert.equal(report.fixtureRootsRemoved, cleanupFailure.length === 0);
      assert.equal(
        report.sourceUnchanged,
        fault?.startsWith("source-") !== true,
      );
      assert.equal(
        report.cancellationRequested,
        fault === "signal-during-release" || fault === "signal-during-cleanup"
          ? true
          : undefined,
      );
      assert.equal(
        report.signalListenerCleanupUnconfirmed,
        fault === "signal-release-unconfirmed" ? true : undefined,
      );
      assert.equal(report.fullE2eVerified, false);
      assert.deepEqual(report.fixtureCleanupFailures, cleanupFailure);
      assert.equal(report.resources.status, "verified");
      assert.deepEqual(
        report.results.map((r: { mode: string }) => r.mode),
        faultInTask ? ["direct"] : ["direct", "isolated"],
      );
      for (const result of report.results) {
        for (const key of ["runtimeClean", "workspaceClean", "closeConfirmed"])
          assert.equal(result[key], true);
        assert.equal(result.limitedProbePassed, !faultInTask);
        assert.equal(
          result.primaryFailure,
          faultInTask ? "workspace_output_bytes_mismatch" : undefined,
        );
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
      if (cleanupFailure.length > 0) {
        assert.deepEqual(
          report.fixtureRemovalGates,
          faultInTask
            ? undefined
            : fault === "signal-during-cleanup"
              ? [
                  {
                    mode: "direct",
                    eligible: true,
                    reason: "fixture_closed_and_unreferenced",
                  },
                ]
              : [
                  fault === "storage-blocked"
                    ? {
                        mode: "direct",
                        eligible: false,
                        reason: "fixture_cleanup_unconfirmed",
                      }
                    : {
                        mode: "direct",
                        eligible: true,
                        reason: "fixture_closed_and_unreferenced",
                      },
                  {
                    mode: "isolated",
                    eligible: true,
                    reason: "fixture_closed_and_unreferenced",
                  },
                ],
        );
      }
      const root = report.trialRoot;
      assert.equal(
        path.dirname(root),
        path.join(repository, ".crdd-tmp", "tests"),
      );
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
    },
  );
}

/** 通常の手動入口を有限Docker・Providerへつなぎ、実Git・分割保存・全段階回収を確認する。 @trace ERB-IT-021 */
for (const scenario of [
  "codex",
  "claude",
  "principal-lost",
  "direct-diagnostic",
] as const) {
  const principalLost = scenario === "principal-lost";
  const directDiagnostic = scenario === "direct-diagnostic";
  const editor = scenario === "claude" ? "claude" : "codex";
  const reviewer = editor === "claude" ? "codex" : "claude";
  test(
    principalLost
      ? "Host Process: Workspaceの通常手動検証はTask登録後に本人が変わると試行を受け付けない"
      : directDiagnostic
        ? "Host Process: Workspaceの手動診断はDirectだけを検証し、全方式の成功を報告しない"
        : `Host Process: Workspaceの通常手動検証は分割保存の試行と回収を照合する: ${editor} → ${reviewer}`,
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
            : directDiagnostic
              ? "--split-surrogate-direct-diagnostic"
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
      assert.equal(report.fullE2eVerified, false);
      assert.equal(
        report.instrumentedDiagnostic,
        directDiagnostic ? true : undefined,
      );
      const root = report.trialRoot;
      assert.equal(
        path.dirname(root),
        path.join(repository, ".crdd-tmp", "tests"),
      );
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
        directDiagnostic ? ["direct"] : ["direct", "isolated"],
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
      const resultFileStat = fs.lstatSync(resultFile);
      assert.ok(resultFileStat.isFile() && resultFileStat.nlink === 1);
      assert.deepEqual(JSON.parse(fs.readFileSync(resultFile, "utf8")), report);
      fs.unlinkSync(resultFile);
      fs.rmdirSync(parent);
      fs.rmdirSync(root);
      assert.equal(fs.existsSync(root), false);
    },
  );
}

/** 保存されても応答が不明なら、次の処置へ進まず試験先と相関情報を保全する。 @trace ERB-IT-021 */
for (const fault of ["create", "cancel", "workspace"] as const) {
  test(`Host Process: Workspace事前確認は${fault === "create" ? "Task登録" : fault === "cancel" ? "取消" : "作業領域登録"}の応答が不明なら検証先を保持する`, () => {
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
    assert.equal(
      path.dirname(root),
      path.join(repository, ".crdd-tmp", "tests"),
    );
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

/**
 * 手動検証の同じ試行に期限と取消を伝え、終了を確かめられなければ次へ進まない。
 * @trace ERB-IT-021
 * @scope 期限・端末取消・未確認終端・初回照合の11条件。実AI・実Dockerは使わない。
 * @boundary 実手動入口から分割保存の受付まで。実行結果と終了証跡のみ代役。
 */
test("Host Process: 手動検証は期限・取消・終了照合を元の試行と結び、未確認なら止まる", () => {
  const root = path.resolve(import.meta.dirname, "../../../..");
  const output = execFileSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fileURLToPath(
        new URL(
          "../fixtures/workspace-attempt-observation.ts",
          import.meta.url,
        ),
      ),
    ],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      timeout: 120_000,
      stdio: ["ignore", "pipe", "pipe"],
      env: Object.fromEntries(
        Object.entries(process.env).filter(([key]) =>
          /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
            key,
          ),
        ),
      ),
    },
  );
  const summary = JSON.parse(output.trim().split(/\r?\n/u).at(-1) ?? "null");
  assert.deepEqual(summary.scenarios, [
    ...[
      "failed",
      "timed-out-cancelled",
      "timed-out-completed",
      "signal-cancelled",
      "signal-unconfirmed",
      "paused",
      "blocked",
      "unconfirmed",
    ].map((name) => ({ name, stage: "run_split_attempt" })),
    ...[
      "settlement-with-reference",
      "settlement-without-reference",
      "settlement-exception",
    ].map((name) => ({ name, stage: "verify_split_completion" })),
  ]);
});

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
 * @stimulus 1MiBの正常本文、接続拒否、期限超過、本文切断、上限超過、Readerの回収拒否・期限超過・解放失敗。
 * @observation 固定診断とReader解放。
 * @oracle 期限発火だけtimedOut=true、本文の清掃abortはfalse。
 * @cleanup Timer解除とReaderのcancel／releaseLockを観測し、置換したNode関数は各ケースで復元する。
 * @responsibility 有界HTTPの実本文で期限発火と清掃中断を区別する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("HTTP試験器は期限超過と本文清掃のabortを区別する", async () => {
  const scenarios = [
    "success",
    "refused",
    "timeout",
    "read-failed",
    "body-limit",
    "reader-cleanup-failed",
    "reader-cleanup-timeout",
    "reader-release-failed",
  ] as const;
  const routes = [
    { route: "/api/repositories/fixture/workspaces?limit=20", timeout: 60_000 },
    {
      route: "/api/repositories/fixture/tasks/task.fixture/attempts/latest",
      timeout: 15_000,
    },
    { route: "/api/session", timeout: 15_000 },
    { route: "/api/repositories/fixture/workspaces/", timeout: 15_000 },
  ];
  for (const { route, timeout: expectedTimeout, scenario } of routes.flatMap(
    (entry) => scenarios.map((scenario) => ({ ...entry, scenario })),
  )) {
    const base = "http://127.0.0.1:1";
    const timers = new Map<number, { delay: number; run: () => void }>();
    const timerDelays: number[] = [];
    const fetches: Array<{ url: string; method: string; redirect: string }> =
      [];
    const observations: string[] = [];
    const originalTimer = globalThis.setTimeout;
    const originalClear = globalThis.clearTimeout;
    const originalFetch = globalThis.fetch;
    let sequence = 0;
    let bodyReads = 0;
    let requestFinished = false;
    let requestCompletion: Promise<unknown> | undefined;
    let reportCancel!: () => void;
    const cancelStarted = new Promise<void>((resolve) => {
      reportCancel = resolve;
    });
    let releaseCancel!: () => void;
    const cancelCompletion = new Promise<void>((resolve) => {
      releaseCancel = resolve;
    });
    let guard: ReturnType<typeof setTimeout> | undefined;
    const guardFailure = new Promise<never>((_, reject) => {
      guard = originalTimer(
        () => reject(Error(`verification_reader_unsettled:${scenario}`)),
        2_000,
      );
    });
    const expire = (delay: number) => {
      const matching = [...timers.entries()].filter(
        ([, timer]) => timer.delay === delay,
      );
      assert.equal(matching.length, 1, `${scenario}:${delay}`);
      const [timerId, timer] =
        matching[0] ?? assert.fail("fixture_timer_missing");
      timers.delete(timerId);
      timer.run();
    };
    try {
      globalThis.setTimeout = ((callback: () => void, delay: number) => {
        const id = ++sequence;
        timerDelays.push(delay);
        timers.set(id, { delay, run: callback });
        return id;
      }) as unknown as typeof setTimeout;
      globalThis.clearTimeout = (id) => {
        if (typeof id === "number") timers.delete(id);
      };
      globalThis.fetch = async (url, options) => {
        fetches.push({
          url: String(url),
          method: options?.method ?? "",
          redirect: options?.redirect ?? "",
        });
        options?.signal?.addEventListener(
          "abort",
          () => observations.push("abort"),
          { once: true },
        );
        if (scenario === "timeout") expire(expectedTimeout);
        if (scenario === "timeout" || scenario === "refused") {
          throw new TypeError("synthetic-secret", {
            cause: Object.assign(new Error("synthetic-secret"), {
              code: "ECONNREFUSED",
            }),
          });
        }
        const response = {
          status: 200,
          headers: new Headers({ location: "/api/session" }),
          body: {
            getReader: () => ({
              read: async () => {
                bodyReads++;
                if (scenario === "success")
                  return bodyReads === 1
                    ? { done: false, value: Buffer.alloc(1024 * 1024, 0x78) }
                    : { done: true };
                if (scenario === "body-limit")
                  return { done: false, value: Buffer.alloc(1024 * 1024 + 1) };
                throw new Error("synthetic-secret");
              },
              cancel: async () => {
                observations.push("cancel");
                reportCancel();
                if (scenario === "reader-cleanup-failed")
                  throw new Error("synthetic-secret");
                if (scenario === "reader-cleanup-timeout")
                  await cancelCompletion;
              },
              releaseLock: () => {
                observations.push("release");
                if (scenario === "reader-release-failed")
                  throw new Error("synthetic-secret");
              },
            }),
          },
        };
        return response as unknown as Response;
      };
      const result = requestBounded(base, route)
        .then(
          (response) => ({ status: "read" as const, response }),
          (error: unknown) => ({ status: "rejected" as const, error }),
        )
        .finally(() => {
          requestFinished = true;
        });
      requestCompletion = result;
      if (scenario === "reader-cleanup-timeout") {
        await Promise.race([
          cancelStarted,
          result.then(() => assert.fail("fixture_cancel_not_waited")),
          guardFailure,
        ]);
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(
          requestFinished,
          false,
          "fixture_completed_before_cleanup_deadline",
        );
        assert.deepEqual(observations, ["abort", "cancel"]);
        assert.deepEqual(
          [...timers.values()].map(({ delay }) => delay),
          [expectedTimeout, 1_000],
        );
        expire(1_000);
      }
      const actual = await Promise.race([result, guardFailure]);
      const transportFailure = scenario === "timeout" || scenario === "refused";
      assert.deepEqual(fetches, [
        { url: `${base}${route}`, method: "GET", redirect: "manual" },
      ]);
      assert.deepEqual(
        timerDelays,
        transportFailure || scenario === "success"
          ? [expectedTimeout]
          : [expectedTimeout, 1_000],
        scenario,
      );
      assert.equal(timers.size, 0, scenario);
      assert.deepEqual(
        observations,
        transportFailure
          ? ["abort"]
          : scenario === "success"
            ? ["release", "abort"]
            : ["abort", "cancel", "release"],
        scenario,
      );
      assert.equal(
        bodyReads,
        scenario === "success" ? 2 : transportFailure ? 0 : 1,
      );
      if (scenario === "success") {
        assert.equal(actual.status, "read");
        assert.equal(actual.response.status, 200);
        assert.equal(actual.response.location, "/api/session");
        assert.equal(actual.response.body, "x".repeat(1024 * 1024));
      } else {
        assert.equal(actual.status, "rejected");
        const diagnostic = projectVerificationTransportFailure(actual.error);
        assert.ok(diagnostic, scenario);
        assert.equal(diagnostic.timedOut, scenario === "timeout", scenario);
        assert.equal(
          diagnostic.reason,
          transportFailure
            ? "workbench_verification_transport_failed"
            : scenario === "read-failed" || scenario === "body-limit"
              ? "workbench_verification_response_incomplete"
              : "workbench_verification_reader_cleanup_unknown",
          scenario,
        );
        assert.equal(
          diagnostic.failureClass,
          transportFailure
            ? "headers_unobserved"
            : scenario === "body-limit"
              ? "body_limit"
              : "read_failed",
        );
        assert.equal(
          diagnostic.transportCode,
          transportFailure ? "ECONNREFUSED" : null,
        );
        assert.equal(
          JSON.stringify(diagnostic).includes("synthetic-secret"),
          false,
        );
      }
    } finally {
      releaseCancel();
      originalClear(guard);
      let joinGuard: ReturnType<typeof setTimeout> | undefined;
      try {
        if (requestCompletion && !requestFinished) {
          await Promise.race([
            requestCompletion,
            new Promise<never>((_, reject) => {
              joinGuard = originalTimer(
                () => reject(Error("verification_reader_cleanup_unjoined")),
                2_000,
              );
            }),
          ]);
        }
      } finally {
        originalClear(joinGuard);
        globalThis.fetch = originalFetch;
        globalThis.setTimeout = originalTimer;
        globalThis.clearTimeout = originalClear;
      }
    }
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
test("Host Process: Workspace実AI試験CLIは同意なしと未知引数を起動前に拒否する", () => {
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
 * 手動検証の入口で条件を満たせない場合は試行を始めない。
 * @trace ERB-IT-021
 * @precondition 専用の子Nodeと有限の観測代役。
 * @stimulus Node版・取消・保存先・ソースの各反例。
 * @observation 観測順、終了値と診断、端末Signalの監視。
 * @oracle 試行と清掃を発行せず、登録した監視を解除する。
 * @cleanup N/A: 実資源を作らない。
 * @responsibility 正式な入口の開始前拒否を検証する。
 * @boundary 手動検証器と有限の観測代役。実AI・実Dockerなし。
 */
test("Host Process: 手動検証は作業前の観測や取消に失敗したら作業せずに止まる", () => {
  const root = path.resolve(import.meta.dirname, "../../../..");
  const output = execFileSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fileURLToPath(
        new URL("../fixtures/workspace-preflight-refusal.ts", import.meta.url),
      ),
    ],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      timeout: 30_000,
      stdio: ["ignore", "pipe", "pipe"],
      env: Object.fromEntries(
        Object.entries(process.env).filter(([key]) =>
          /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
            key,
          ),
        ),
      ),
    },
  );
  assert.deepEqual(JSON.parse(output), [
    "unsupported-node",
    "signal-registration-fails",
    "signal-before-work",
    "linked-parent",
    "source-before-unavailable",
    "fresh-realpath-mismatch",
    "fresh-root-link",
    "fresh-parent-create-fails",
  ]);
});

type FixtureRemovalObservations = Readonly<{
  fixtureFs: Readonly<{
    lstatSync: (file: string) => unknown;
    readdirSync: (directory: string) => string[];
    readFileSync: (file: string) => string | undefined;
    realpathSync: Readonly<{ native: (file: string) => string }>;
  }>;
  git: (root: string, args: string[]) => string;
  getRepository: (root: string) => unknown;
  resolveRepositoryRuntimeDataPaths: (capability: unknown) => unknown;
  prepareRepositoryRecovery: (capability: unknown) => unknown;
  observeWorkMaintenanceStorage: (access: unknown) => string;
  readyLocalWorkAccess: (capability: unknown, repositoryId: string) => unknown;
  verifySettledWorkspaceTrial: (...args: unknown[]) => unknown;
}>;

/**
 * 清掃の現物観測だけを代役化し、正式検証器の判定を読み込む。
 * @trace ERB-IT-021
 * @effect 判定内のFilesystemとGitは代役。Toolのmainは呼ばず、通信も書込みも発行しない。
 * @cleanup Module mockの寿命は各testに限定し、一回の判定が終わるたびに入力を解放する。
 */
async function loadFixtureRemovalAssessment(
  t: test.TestContext,
  mode: "direct" | "isolated",
) {
  const entry = new URL(
    "../system/manual/verify-workspace-ai.ts",
    import.meta.url,
  );
  // 推移依存は代役を入れる前に読み、今回だけの観測が別の試験へ漏れないようにする。
  await import(entry.href);
  const [versionControl, executionModel, environment, area, attemptEvidence] =
    await Promise.all([
      import("@qual-lab/crdd-version-control"),
      import("@qual-lab/crdd-execution-model"),
      import("../support/repository-environment.ts"),
      import("../support/verification-area.ts"),
      import("../support/workspace-attempt-evidence.ts"),
    ]);
  let active: FixtureRemovalObservations | undefined;
  let observationAssertion: assert.AssertionError | undefined;
  const observe = <T>(read: (input: FixtureRemovalObservations) => T) => {
    try {
      return read(active ?? assert.fail("fixture_observation_not_bound"));
    } catch (error) {
      // 判定内のcatchは観測失敗を保全へ畳む。代役の契約違反まで成功扱いにしない。
      if (error instanceof assert.AssertionError)
        observationAssertion ??= error;
      throw error;
    }
  };
  const readers = {
    lstatSync: (file: string) =>
      observe((input) => input.fixtureFs.lstatSync(file)),
    readdirSync: (directory: string) =>
      observe((input) => input.fixtureFs.readdirSync(directory)),
    readFileSync: (file: string) =>
      observe((input) => input.fixtureFs.readFileSync(file)),
    realpathSync: {
      native: (file: string) =>
        observe((input) => input.fixtureFs.realpathSync.native(file)),
    },
  };
  const observedFs = new Proxy(readers, {
    get(target, key, receiver) {
      if (active && !Object.hasOwn(target, key))
        return observe(() =>
          assert.fail(`fixture_filesystem_operation_forbidden:${String(key)}`),
        );
      return Reflect.get(target, key, receiver);
    },
  });
  t.mock.module("node:fs", { defaultExport: observedFs });
  t.mock.module("node:child_process", {
    namedExports: {
      execFileSync: (command: string, args: string[]) =>
        observe((input) => {
          assert.equal(command, "git");
          assert.deepEqual(args.slice(0, 3), ["-C", args[1], "-c"]);
          assert.ok(args[1] && path.isAbsolute(args[1]));
          assert.match(args[3] ?? "", /^core\.hooksPath=/u);
          assert.equal(args[4], "-c");
          assert.equal(args[5], "commit.gpgSign=false");
          assert.equal(args[6], "-c");
          assert.equal(args[7], "core.autocrlf=false");
          return input.git(args[1], args.slice(8));
        }),
    },
  });
  t.mock.module("@qual-lab/crdd-version-control", {
    namedExports: {
      ...versionControl,
      getRepository: (root: string) =>
        observe((input) => input.getRepository(root)),
    },
  });
  t.mock.module("@qual-lab/crdd-execution-model", {
    namedExports: {
      ...executionModel,
      observeWorkMaintenanceStorage: (access: unknown) =>
        observe((input) => input.observeWorkMaintenanceStorage(access)),
    },
  });
  t.mock.module(
    new URL("../support/repository-environment.ts", import.meta.url).href,
    {
      namedExports: {
        ...environment,
        prepareRepositoryRecovery: (capability: unknown) =>
          observe((input) => input.prepareRepositoryRecovery(capability)),
        readyLocalWorkAccess: (capability: unknown, repositoryId: string) =>
          observe((input) =>
            input.readyLocalWorkAccess(capability, repositoryId),
          ),
      },
    },
  );
  t.mock.module(
    new URL("../support/verification-area.ts", import.meta.url).href,
    {
      namedExports: {
        ...area,
        resolveRepositoryRuntimeDataPaths: (capability: unknown) =>
          observe((input) =>
            input.resolveRepositoryRuntimeDataPaths(capability),
          ),
      },
    },
  );
  t.mock.module(
    new URL("../support/workspace-attempt-evidence.ts", import.meta.url).href,
    {
      namedExports: {
        ...attemptEvidence,
        verifySettledWorkspaceTrial: (...args: unknown[]) =>
          observe((input) => input.verifySettledWorkspaceTrial(...args)),
      },
    },
  );
  entry.searchParams.set("fixture", mode);
  const {
    assessFixtureRemoval,
  }: typeof import("../system/manual/verify-workspace-ai.ts") = await import(
    entry.href
  );
  return (
    parent: string,
    candidate: string,
    evidence: Record<string, unknown>,
    observations: FixtureRemovalObservations,
  ) => {
    active = observations;
    observationAssertion = undefined;
    try {
      // 不正なmodeが実行時にも拒否されることを検証する。
      const result = assessFixtureRemoval(
        parent,
        candidate as "direct" | "isolated",
        evidence,
        codexExecutorRoles,
      );
      if (observationAssertion) throw observationAssertion;
      return result;
    } finally {
      active = undefined;
    }
  };
}

/** 読込みは実行指示ではない。承認引数のないCLI拒否も読み込み時には発生しない。 @trace ERB-IT-021 */
test("Workspaceの手動検証器は読み込むだけではCLIを実行しない", async () => {
  const originalExitCode = process.exitCode;
  try {
    const verification = await import(
      "../system/manual/verify-workspace-ai.ts"
    );
    assert.equal(typeof verification.runWorkspaceVerification, "function");
    assert.equal(typeof verification.assessFixtureRemoval, "function");
    assert.equal(process.exitCode, originalExitCode);
  } finally {
    process.exitCode = originalExitCode;
  }
});

/** 分割保存の清掃は試行・回復の確定と同じGit実体を前提とする。 @trace ERB-IT-021 */
test("分割保存の検証は元の試行・作業領域・回復を照合できなければ清掃を認めない", async (t) => {
  const assess = await loadFixtureRemovalAssessment(t, "direct");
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
      "mismatched-mode-evidence",
      "worktree-remaining",
      "git-ref-remaining",
      "lock-held",
      "baseline-content-changed",
      "staged-path-changed",
      "git-unknown",
      "branch-advanced",
      "history-pending",
      ...(preflightOnly
        ? []
        : [
            "wrong-attempt",
            "wrong-workspace",
            "wrong-principal",
            "read-authority-lost",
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
      const trialCoordinatorConfig =
        '{"historyRetentionDays":30,"independentReviewRoundLimit":1,"technicalRecordRetentionDays":14}';
      const activity = path.join(area, "execution-intelligence");
      const operations = path.join(area, "history");
      const directories = new Map<string, string[]>([
        [root, [".crdd", ".git", ...content.keys()]],
        [
          area,
          [
            "config",
            "history",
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
        [works, ["decisions", "objectives", "tasks"]],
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
                // AI実行記録はUTC日付ごとのFile。日付File以外（途中書込み等）は保全する。
                condition === "activity-pending"
                  ? ["history.pending.jsonl"]
                  : ["2026-12-13.jsonl"],
              ] as [string, string[]],
            ]
          : []),
        // 操作の履歴は日付ごとのFile。日付File以外は保全する。
        [
          operations,
          condition === "history-pending"
            ? ["history.pending.jsonl"]
            : ["2026-12-13.jsonl"],
        ],
        [locks, condition === "lock-held" ? ["workspace.dispatch.lock"] : []],
        [recovery, condition === "recovery" ? ["work-write.fixture.json"] : []],
        [gitArea, condition === "merge" ? ["MERGE_HEAD"] : []],
      ]);
      if (condition === "config-directory") {
        directories.set(path.join(config, "ai-selection.json"), ["unexpected"]);
      }
      const capability = Object.freeze({});
      const recoveryAccess = Object.freeze({});
      const access = {
        root: { directory: root },
        principalId:
          condition === "wrong-principal"
            ? "other"
            : createLocalPrincipalId("test@example.invalid"),
        authorizeWorkRead: () => condition !== "read-authority-lost",
      };
      const gate = assess(
        parent,
        condition === "unknown-mode" ? "../escape" : "direct",
        {
          mode:
            condition === "mismatched-mode-evidence" ? "isolated" : "direct",
          preflightOnly,
          base: "fixture-base",
          attemptOutcome: condition === "failed" ? "failed" : "completed",
          splitAttempt:
            condition === "wrong-workspace"
              ? { ...pair, workspaceId: "other" }
              : pair,
          completion,
        },
        {
          readyLocalWorkAccess: (observed, id) => {
            assert.equal(observed, capability);
            assert.equal(id, "repository.workspace-direct");
            return access;
          },
          verifySettledWorkspaceTrial: (
            observed,
            reader,
            target,
            definition,
          ) => {
            assert.equal(observed, capability);
            assert.deepEqual(reader, {
              root: access.root,
              principalId: access.principalId,
              revalidate: access.authorizeWorkRead,
            });
            assert.equal(target, pair);
            assert.ok(
              definition &&
                typeof definition === "object" &&
                "instruction" in definition,
            );
            assert.match(String(definition.instruction), /"DIRECT_OK\\n"/u);
            // 終了証跡の検証側は、説明できない余分な回復記録を確定にしない。
            if (
              !access.authorizeWorkRead() ||
              directories.get(recovery)?.length !== 0
            )
              return { status: "unconfirmed" };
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
          getRepository: (candidate) => {
            assert.equal(candidate, root);
            return { status: "completed", capability };
          },
          resolveRepositoryRuntimeDataPaths: (observed) => {
            assert.equal(observed, capability);
            return { config, workspaces, locks };
          },
          prepareRepositoryRecovery: (observed) => {
            assert.equal(observed, capability);
            return condition === "recovery-root-unconfirmed"
              ? null
              : recoveryAccess;
          },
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
          git: (candidate, command) => {
            assert.equal(candidate, root);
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
 * Isolationの清掃判定はGitの取り込み結果と元の試行の終了証跡を照合する。
 * @trace ERB-IT-021
 * @precondition 自己生成した観測だけを使用し、実際のファイルは操作しない。
 * @stimulus マージ先・取り込み内容・資源の残存・終端再照合を変える。
 * @observation 清掃の可否、終了確定、元の回復参照。
 * @oracle Gitと終了証跡の両方が一致した場合だけ処置を許す。
 * @cleanup 判定の観測代役を終了時に外す。
 * @responsibility Gitの変化と元の試行の変化を取り違えず、確認不能な試験先を保全する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Isolationの清掃は実試行とマージ先の確定したGit結果を照合する", async (t) => {
  const assess = await loadFixtureRemovalAssessment(t, "isolated");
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
      [area, ["config", "history", "lock", "recovery", "works", "workspaces"]],
      [path.join(area, "history"), ["2026-12-13.jsonl"]],
      [
        config,
        ["ai-selection.json", "coordinator.json", "repository-manifest.json"],
      ],
      [locks, []],
      [
        recovery,
        scenario === "foreign-recovery" ? ["work-write.foreign.json"] : [],
      ],
      [works, ["decisions", "objectives", "tasks"]],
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
    const capability = Object.freeze({});
    const recoveryAccess = Object.freeze({});
    const access = {
      root: { directory: root },
      principalId: createLocalPrincipalId("test@example.invalid"),
      authorizeWorkRead: () => true,
    };
    const gate = assess(
      parent,
      "isolated",
      {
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
      {
        getRepository: (candidate) => {
          assert.equal(candidate, root);
          return { status: "completed", capability };
        },
        resolveRepositoryRuntimeDataPaths: (observed) => {
          assert.equal(observed, capability);
          return { config, locks, workspaces };
        },
        prepareRepositoryRecovery: (observed) => {
          assert.equal(observed, capability);
          return recoveryAccess;
        },
        observeWorkMaintenanceStorage: (observed) => {
          assert.equal(observed, recoveryAccess);
          return "work";
        },
        readyLocalWorkAccess: (observed, id) => {
          assert.equal(observed, capability);
          assert.equal(id, "repository.workspace-isolated");
          return access;
        },
        verifySettledWorkspaceTrial: (observed, reader, pair, definition) => {
          settlementReads++;
          assert.equal(observed, capability);
          assert.deepEqual(reader, {
            root: access.root,
            principalId: access.principalId,
            revalidate: access.authorizeWorkRead,
          });
          assert.equal(pair, fixed);
          assert.ok(
            definition &&
              typeof definition === "object" &&
              "instruction" in definition,
          );
          assert.match(String(definition.instruction), /"ISOLATED_OK\\n"/u);
          assert.equal(checkedGit, true);
          // 判定の入力は、回復記録が残った場合の確認不能という観測結果。
          if (dirs.get(recovery)?.length !== 0)
            return { status: "unconfirmed" };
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
            name === queue
              ? "[]\n"
              : '{"historyRetentionDays":30,"independentReviewRoundLimit":1,"technicalRecordRetentionDays":14}',
        },
        git: (candidate, args) => {
          assert.equal(candidate, root);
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
   * Dockerを起動せず、現行の一覧観測に合成したCLI出力を渡す。
   * @responsibility 取得失敗と構成欠測を観測結果へ搬送する。
   * @trace ERB-IT-021
   * @precondition 合成inventoryと閉じた故障値を指定する。
   * @stimulus 固定された四つの読取り要求にだけ一覧・inspect結果を返す。
   * @observation Reader結果又は不明。
   * @oracle 後続assertで差をHashへ反映し欠測を拒否する。
   * @cleanup 置換したNodeの実行関数を毎回復元する。子Processは作らない。
   * @boundary NodeのCLI代役と現行inventory Reader。
   */
  const run = (
    data: ReturnType<typeof raw>,
    fault?: "failure" | "json" | "identity",
  ) => {
    const containerIds = data.containers.map((item) => item.Id);
    const networkIds = data.networks.map((item) => item.Id);
    const commands = [
      ["ps", "-aq", "--no-trunc"],
      ["network", "ls", "-q", "--no-trunc"],
      ["container", "inspect", ...containerIds],
      ["network", "inspect", ...networkIds],
    ];
    const output = [
      containerIds.join("\n"),
      networkIds.join("\n"),
      fault === "json"
        ? "{"
        : JSON.stringify(
            fault === "identity"
              ? data.containers.map((item) => ({ ...item, Id: id(99) }))
              : data.containers,
          ),
      JSON.stringify(data.networks),
    ];
    const calls: Array<{
      command: string;
      args: readonly string[];
      options: unknown;
    }> = [];
    const originalExec = childProcess.execFileSync;
    const originalSpawn = childProcess.spawn;
    let unexpectedLaunches = 0;
    try {
      childProcess.execFileSync = ((
        command: string,
        args: readonly string[],
        options: unknown,
      ) => {
        const at = calls.length;
        calls.push({ command, args, options });
        const value = output[at];
        if (fault === "failure" || value === undefined) {
          throw new Error("synthetic_capacity_or_transport_failure");
        }
        return value;
      }) as typeof execFileSync;
      childProcess.spawn = () => {
        unexpectedLaunches++;
        throw Error("inventory_async_process_forbidden_in_fixture");
      };
      syncBuiltinESMExports();
      const inventory = observeVerificationDockerInventory();
      assert.equal(unexpectedLaunches, 0);
      assert.ok(calls.length > 0 && calls.length <= commands.length);
      for (const [index, call] of calls.entries()) {
        assert.deepEqual(call, {
          command: "docker",
          args: commands[index],
          options: {
            encoding: "utf8",
            windowsHide: true,
            timeout: 20_000,
            maxBuffer: 1024 * 1024,
            stdio: ["ignore", "pipe", "pipe"],
          },
        });
      }
      if (inventory !== null) assert.equal(calls.length, commands.length);
      if (fault !== undefined)
        assert.equal(calls.length, fault === "failure" ? 1 : 3);
      return inventory;
    } finally {
      childProcess.execFileSync = originalExec;
      childProcess.spawn = originalSpawn;
      syncBuiltinESMExports();
    }
  };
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
  const baselineBridge = baseline.networks.find(
    ({ name }) => name === "bridge",
  );
  assert.ok(bridge && baselineBridge);
  const verifyNetworkDrift = () => {
    const observed = run(changed);
    const variant = observed?.networks.find(({ name }) => name === "bridge");
    assert.ok(variant);
    assert.equal(variant.id, baselineBridge.id);
    assert.notEqual(
      variant.configurationHash,
      baselineBridge.configurationHash,
    );
    const comparison = assessVerificationDockerInventory(
      baseline,
      observed,
      true,
    );
    assert.equal(comparison.status, "blocked");
    assert.equal(comparison.reason, "standard_network_configuration_changed");
    assert.equal(comparison.standardNetworkIdentityChanged, false);
  };
  bridge.IPAM.Driver = "changed";
  verifyNetworkDrift();
  bridge.IPAM.Driver = "default";
  assert.deepEqual(run(changed), baseline);
  Object.assign(bridge.Options, { mtu: "1400" });
  verifyNetworkDrift();
  assert.equal(run(raw(), "failure"), null);
  assert.equal(run(raw(), "json"), null);
  assert.equal(run(raw(), "identity"), null);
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
  const unobserved = run(changed);
  assert.equal(unobserved, null);
  assert.deepEqual(
    assessVerificationDockerInventory(baseline, unobserved, true),
    {
      status: "unknown",
      reason: "docker_inventory_unobserved",
      standardNetworkIdentityChanged: false,
    },
  );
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

/**
 * 新しい子ごとに公開入口の読込み順と有限の完了結果を固定する。
 * @responsibility 失敗経路の手動検証器が、実Providerの起動前に呼出し元・役割・Provider・起動上限を限定して違反を拒否し、各レビューの所見で分類と受入条件番号を照合することを確かめる。
 * @trace ERB-IT-021
 * @boundary 実Provider、Docker、Coordinator内部への参照を使わない。
 */
test("Host Process: 失敗経路は起動前に呼出し元を限定し各レビューの受入条件と分類を照合する", () => {
  for (const scenario of [
    "reviews",
    "executor-preloaded",
    "coordinator-preloaded",
    "unexpected-caller",
    "unbound",
  ]) {
    const child = spawnSync(
      process.execPath,
      [
        fileURLToPath(
          new URL(
            "../fixtures/workspace-failure-observation.ts",
            import.meta.url,
          ),
        ),
        scenario,
      ],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    assert.equal(child.error, undefined);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stdout.trim(), scenario);
  }
});
