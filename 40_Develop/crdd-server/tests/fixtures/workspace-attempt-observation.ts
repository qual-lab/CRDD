/**
 * 手動検証器の受付と待機・初回終了照合を、実AI・Dockerなしで対照する。
 * @responsibility 正式な手動入口・分割保存を使い、実行の結果と終了の観測だけを代役から渡す。
 * @trace ERB-IT-021
 * @level IT
 * @scope 合成Repository・Gitと保存・既存の取消配線。外部通信・Docker起動は許可しない。
 * @boundary 確認不能なら手動入口が残した元の試行を観測し、試験が所有する合成Rootだけを回収する。
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { devNull } from "node:os";
import path from "node:path";
import { mock } from "node:test";
import { resolveVerifiedRepositoryRoot } from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const cases = [
  {
    name: "failed",
    status: "terminal",
    outcome: "failed",
    failure: "trial_attempt_failed",
  },
  {
    name: "timed-out-cancelled",
    status: "terminal",
    outcome: "cancelled",
    trigger: "deadline",
    failure: "trial_attempt_failed",
  },
  {
    name: "timed-out-completed",
    status: "terminal",
    outcome: "completed",
    trigger: "deadline",
    failure: "edit_timed_out",
  },
  {
    name: "signal-cancelled",
    status: "terminal",
    outcome: "cancelled",
    trigger: "signal",
    failure: "workspace_verification_cancelled",
  },
  {
    name: "signal-unconfirmed",
    status: "unconfirmed",
    trigger: "signal",
    failure: "trial_attempt_not_terminal",
  },
  { name: "paused", status: "paused", failure: "trial_attempt_not_terminal" },
  { name: "blocked", status: "blocked", failure: "trial_attempt_not_terminal" },
  {
    name: "unconfirmed",
    status: "unconfirmed",
    failure: "trial_attempt_not_terminal",
  },
  {
    name: "settlement-with-reference",
    status: "terminal",
    outcome: "completed",
    settlement: "with-reference",
    failure: "trial_completion_unconfirmed",
  },
  {
    name: "settlement-without-reference",
    status: "terminal",
    outcome: "completed",
    settlement: "without-reference",
    failure: "trial_completion_unconfirmed",
  },
  {
    name: "settlement-exception",
    status: "terminal",
    outcome: "completed",
    settlement: "exception",
    failure: "workspace_verification_exception",
  },
] as const;

const marker = "SYNTHETIC_FREE_FORM_NOT_A_CODE";
const recoveryId = `work-write.${"a".repeat(64)}`;
const deadlineMilliseconds = 20 * 60_000;
type TrialTarget = Readonly<{
  taskId: string;
  attemptId: string;
  workspaceId: string;
}>;
type ObservedAccess = Parameters<
  typeof import("../support/workspace-attempt-run.ts").runWorkspaceTrialAttempt
>[0];
type Scenario = (typeof cases)[number];

const attemptsUrl = new URL("../../src/service/attempt.ts", import.meta.url)
  .href;
const trialUrl = new URL("../support/workspace-attempt-run.ts", import.meta.url)
  .href;
const evidenceUrl = new URL(
  "../support/workspace-attempt-evidence.ts",
  import.meta.url,
).href;
const sourceUrl = new URL("../support/verification-source.ts", import.meta.url)
  .href;
const observationUrl = new URL(
  "../support/ai-verification-http.ts",
  import.meta.url,
).href;
const [
  attempts,
  trial,
  evidence,
  source,
  observation,
  workspaces,
  gitService,
  coordinator,
] = await Promise.all([
  import("../../src/service/attempt.ts"),
  import("../support/workspace-attempt-run.ts"),
  import("../support/workspace-attempt-evidence.ts"),
  import("../support/verification-source.ts"),
  import("../support/ai-verification-http.ts"),
  import("../../src/service/workspace.ts"),
  import("../../src/service/git.ts"),
  import("@qual-lab/crdd-coordinator"),
]);

let active:
  | {
      scenario: Scenario;
      owned: ReturnType<typeof createRepositoryTestDirectory>;
      events: string[];
      target?: TrialTarget;
      access?: ObservedAccess;
      directIdentity?: Readonly<{
        dev: bigint;
        ino: bigint;
        birthtimeNs: bigint;
      }>;
      fireDeadline?: () => void;
      started?: boolean;
      forbidden: string[];
    }
  | undefined;
const current = () => active ?? assert.fail("fixture_scenario_not_active");
const forbidden = (boundary: string): never => {
  current().forbidden.push(boundary);
  throw Error("fixture_effect_forbidden");
};

const windowsGitPaths = [
  process.env.ProgramW6432,
  process.env.ProgramFiles,
  process.env["ProgramFiles(x86)"],
].flatMap((directory) =>
  directory && path.win32.isAbsolute(directory)
    ? [path.win32.resolve(directory, "Git", "cmd", "git.exe")]
    : [],
);
const windowsGit = windowsGitPaths.find((candidate) => {
  try {
    return (
      fs.realpathSync.native(candidate).toLowerCase() ===
        candidate.toLowerCase() && fs.statSync(candidate).isFile()
    );
  } catch {
    return false;
  }
});
const gitExecutable =
  process.platform === "win32"
    ? windowsGit
    : ["/usr/bin/git", "/usr/local/bin/git"].find((candidate) => {
        try {
          return (
            fs.realpathSync.native(candidate) === candidate &&
            fs.statSync(candidate).isFile()
          );
        } catch {
          return false;
        }
      });

// Nodeの下位入口も閉じ、上位の代役へ到達しなくても実Docker・Providerを起動しない。
const { execFileSync, spawnSync } = childProcess;
const assertGit = (command: string, args: unknown) => {
  if (
    command !== "git" &&
    (!gitExecutable || command.toLowerCase() !== gitExecutable.toLowerCase())
  )
    return forbidden("process");
  if (!gitExecutable) return forbidden("git-not-observed");
  if (!Array.isArray(args) || !args.every((arg) => typeof arg === "string"))
    return forbidden("git-arguments");
  const root = path.join(current().owned.path, "edit", "direct");
  const explicitRoots: string[] = [];
  const allowedConfig = new Set([
    "commit.gpgSign=false",
    "core.autocrlf=false",
    "core.bare=false",
    "core.fsmonitor=false",
    `core.hooksPath=${process.platform === "win32" ? "NUL" : devNull}`,
    "merge.autoStash=false",
  ]);
  let at = 0;
  while (at < args.length) {
    const value = args[at] ?? forbidden("git-arguments");
    if (value === "-C") {
      explicitRoots.push(args[at + 1] ?? forbidden("git-arguments"));
      at += 2;
    } else if (value.startsWith("--work-tree=")) {
      explicitRoots.push(value.slice("--work-tree=".length));
      at++;
    } else if (value.startsWith("--git-dir=")) {
      if (value !== `--git-dir=${path.join(root, ".git")}`)
        return forbidden("git-directory");
      at++;
    } else if (value === "-c") {
      if (!allowedConfig.has(args[at + 1] ?? ""))
        return forbidden("git-configuration");
      at += 2;
    } else if (
      [
        "--no-pager",
        "--no-optional-locks",
        "--literal-pathspecs",
        "--no-replace-objects",
      ].includes(value)
    ) {
      at++;
    } else break;
  }
  if (
    explicitRoots.length !== 1 ||
    explicitRoots[0] !== root ||
    fs.realpathSync.native(root) !== root
  )
    return forbidden("git-boundary");
  const operation = args[at] ?? "";
  if (
    ![
      "init",
      "config",
      "add",
      "commit",
      "rev-parse",
      "check-ignore",
      "ls-files",
      "ls-tree",
    ].includes(operation)
  )
    return forbidden(
      `git-operation:${/^[a-z-]+$/u.test(operation) ? operation : "other"}`,
    );
  const tail = JSON.stringify(args.slice(at + 1));
  switch (operation) {
    case "init":
      if (tail !== '["--initial-branch=main","--template="]')
        return forbidden("git-init-options");
      break;
    case "config":
      if (
        tail !== '["user.name","Workspace Verification"]' &&
        tail !== '["user.email","test@example.invalid"]' &&
        tail !==
          JSON.stringify([
            "--includes",
            "--null",
            "--get-regexp",
            "^user\\.(name|email)$",
          ])
      )
        return forbidden("git-config-options");
      break;
    case "add":
      if (
        ![
          '["."]',
          '["--force",".crdd/config/repository-manifest.json"]',
          '["staged.txt"]',
        ].includes(tail)
      )
        return forbidden("git-add-options");
      break;
    case "commit":
      if (tail !== '["-m","Synthetic workspace base"]')
        return forbidden("git-commit-options");
      break;
  }
  return gitExecutable;
};
/** 手元の合成Git設定だけを使い、手元のグローバル設定や通信の有効化を引き継がない。 */
function localGitOptions<T extends { env?: NodeJS.ProcessEnv | undefined }>(
  options: T | undefined,
) {
  return {
    ...options,
    shell: false,
    cwd: path.join(current().owned.path, "edit", "direct"),
    env: {
      ...Object.fromEntries(
        Object.entries(options?.env ?? process.env).filter(([key]) =>
          /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp|lang|lc_all|language)$/iu.test(
            key,
          ),
        ),
      ),
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: path.join(current().owned.path, "empty-git-config"),
      GIT_ALLOW_PROTOCOL: "",
      GIT_TERMINAL_PROMPT: "0",
    },
  };
}
mock.method(
  childProcess,
  "execFileSync",
  (...args: Parameters<typeof execFileSync>) => {
    const [command, values, options] = args;
    return execFileSync(
      assertGit(command, values),
      values,
      localGitOptions(options),
    );
  },
);
mock.method(childProcess, "execFile", () =>
  forbidden("unexpected-async-process"),
);
mock.method(childProcess, "spawn", () => forbidden("unexpected-async-process"));
mock.method(
  childProcess,
  "spawnSync",
  (...args: Parameters<typeof spawnSync>) => {
    const [command, values, options] = args;
    return spawnSync(
      assertGit(command, values),
      values,
      localGitOptions(options),
    );
  },
);
mock.method(childProcess, "exec", () => forbidden("shell"));
mock.method(childProcess, "execSync", () => forbidden("shell"));
mock.method(childProcess, "fork", () => forbidden("unexpected-child-process"));
syncBuiltinESMExports();
mock.method(globalThis, "fetch", () => forbidden("http"));

const realRemove = fs.rmSync;
mock.method(fs, "rmSync", (...args: Parameters<typeof fs.rmSync>) => {
  if (active) {
    const [candidate, options] = args;
    const parents = [
      active.owned.path,
      path.join(active.owned.path, "edit"),
      path.join(active.owned.path, "edit", "direct"),
      path.join(active.owned.path, "edit", "direct", ".crdd"),
      path.join(active.owned.path, "edit", "direct", ".crdd", "lock"),
    ];
    // 実受付に必要な短期ロックの解放だけを通す。試験先の再帰削除は発行させない。
    if (
      typeof candidate !== "string" ||
      options !== undefined ||
      path.dirname(candidate) !== parents.at(-1) ||
      !/^(?:configuration-model\.ai-selection|execution-model\.[a-z0-9.-]+)\.lock$/u.test(
        path.basename(candidate),
      )
    )
      return forbidden("fixture-removal-boundary");
    for (const directory of parents) {
      const stat = fs.lstatSync(directory);
      if (
        !stat.isDirectory() ||
        stat.isSymbolicLink() ||
        fs.realpathSync.native(directory) !== directory
      )
        return forbidden("fixture-removal-directory");
    }
    const stat = fs.lstatSync(candidate);
    if (
      !stat.isFile() ||
      stat.isSymbolicLink() ||
      stat.nlink !== 1 ||
      fs.realpathSync.native(candidate) !== candidate
    )
      return forbidden("fixture-removal-file");
  }
  return realRemove(...args);
});

// 作成実体を試験側で保持し、手動入口は正しい親・prefixで一度だけ受け取る。
const realMkdtemp = fs.mkdtempSync;
mock.method(fs, "mkdtempSync", (prefix: string) => {
  if (!active) return realMkdtemp(prefix);
  const fixture = current();
  assert.equal(
    prefix,
    path.join(path.dirname(fixture.owned.path), "workspace-ai-"),
  );
  assert.equal(fixture.started, undefined);
  fixture.started = true;
  return fixture.owned.path;
});
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
const deadlineTimer = Symbol("fixture-deadline");
mock.method(
  globalThis,
  "setTimeout",
  (...args: Parameters<typeof setTimeout>) => {
    const [callback, delay] = args;
    if (delay !== deadlineMilliseconds) return realSetTimeout(...args);
    const fixture = current();
    assert.equal(fixture.fireDeadline, undefined);
    fixture.events.push("deadline-installed");
    fixture.fireDeadline = callback;
    return deadlineTimer;
  },
);
mock.method(
  globalThis,
  "clearTimeout",
  (id: ReturnType<typeof setTimeout> | typeof deadlineTimer) => {
    if (id !== deadlineTimer) return realClearTimeout(id);
    const fixture = current();
    assert.ok(fixture.fireDeadline);
    delete fixture.fireDeadline;
    fixture.events.push("deadline-cleared");
  },
);

mock.module(import.meta.resolve("@qual-lab/crdd-coordinator"), {
  namedExports: {
    ...coordinator,
    evaluateWorkspaceHead: () => forbidden("attempt-launch"),
  },
});
mock.module(attemptsUrl, {
  namedExports: {
    ...attempts,
    executeWorkAttemptOperation: async (
      ...args: Parameters<typeof attempts.executeWorkAttemptOperation>
    ) => {
      const fixture = current();
      if (args[1].kind !== "admit") return forbidden("attempt-operation");
      const result = await attempts.executeWorkAttemptOperation(...args);
      assert.equal(result.status, "queued");
      assert.equal(fixture.target, undefined);
      fixture.target = {
        taskId: result.taskId,
        attemptId: result.attemptId,
        workspaceId: args[1].input.workspaceId,
      };
      fixture.access = args[0];
      const stat = fs.lstatSync(args[0].root.directory, { bigint: true });
      assert.ok(stat.isDirectory() && !stat.isSymbolicLink());
      fixture.directIdentity = {
        dev: stat.dev,
        ino: stat.ino,
        birthtimeNs: stat.birthtimeNs,
      };
      fixture.events.push("admit");
      return result;
    },
  },
});
mock.module(trialUrl, {
  namedExports: {
    ...trial,
    runWorkspaceTrialAttempt: async (
      ...args: Parameters<typeof trial.runWorkspaceTrialAttempt>
    ) => {
      const fixture = current();
      const { scenario } = fixture;
      const [access, target, signal, confirmPrincipal] = args;
      assert.strictEqual(access, fixture.access);
      assert.deepEqual(target, fixture.target);
      assert.equal(signal.aborted, false);
      assert.equal(confirmPrincipal(), true);
      assert.ok(fixture.fireDeadline);
      fixture.events.push("start-and-wait");
      const trigger = "trigger" in scenario ? scenario.trigger : null;
      if (trigger === "deadline") fixture.fireDeadline();
      if (trigger === "signal") {
        let abortCount = 0;
        signal.addEventListener("abort", () => abortCount++);
        process.emit("SIGINT", "SIGINT");
        process.emit("SIGTERM", "SIGTERM");
        assert.equal(abortCount, 1);
      }
      await Promise.resolve();
      assert.equal(signal.aborted, trigger !== null);
      assert.equal(confirmPrincipal(), true);
      fixture.events.push("result");
      return scenario.status === "terminal"
        ? {
            status: "terminal",
            attempt: { ...target, outcome: scenario.outcome },
          }
        : {
            status: scenario.status,
            ...(scenario.status === "unconfirmed" && { recoveryId }),
          };
    },
  },
});
mock.module(evidenceUrl, {
  namedExports: {
    ...evidence,
    verifySettledWorkspaceTrial: (
      ...args: Parameters<typeof evidence.verifySettledWorkspaceTrial>
    ) => {
      const fixture = current();
      const { scenario } = fixture;
      const [repository, authority, pair, definition, outcome, roles] = args;
      assert.equal(fixture.fireDeadline, undefined);
      assert.ok(fixture.access);
      assert.equal(
        resolveVerifiedRepositoryRoot(repository),
        path.join(fixture.owned.path, "edit", "direct"),
      );
      assert.deepEqual(authority, {
        root: fixture.access.root,
        principalId: fixture.access.principalId,
        revalidate: fixture.access.authorizeWorkRead,
      });
      assert.deepEqual(pair, fixture.target);
      assert.deepEqual(definition.allowedPaths, ["source.txt"]);
      assert.equal(outcome, "completed");
      assert.equal(roles.executor.provider, "codex");
      fixture.events.push("settlement");
      if (!("settlement" in scenario))
        return forbidden("unexpected-settlement");
      if (scenario.settlement === "exception") throw Error(marker);
      return {
        status: "unconfirmed",
        ...(scenario.settlement === "with-reference" && { recoveryId }),
      };
    },
  },
});
mock.module(new URL("../../src/service/workspace.ts", import.meta.url).href, {
  namedExports: {
    ...workspaces,
    executeWorkspaceRegistrationMutation: () => forbidden("workspace-write"),
    readRegisteredWorkspace: () => forbidden("workspace-read"),
  },
});
mock.module(new URL("../../src/service/git.ts", import.meta.url).href, {
  namedExports: {
    ...gitService,
    executeWorkspaceGitOperation: () => forbidden("workspace-git"),
  },
});
mock.module(sourceUrl, {
  namedExports: {
    ...source,
    // ソース観測の実境界は既存のHost試験が所有する。ここでは同一観測だけを渡す。
    observeWorkspaceVerificationSource: () => ({
      scope: "crdd-server/development-source-snapshot",
      crddCommit: "1".repeat(40),
      crddTree: "2".repeat(40),
      sourceSha256: "3".repeat(64),
      sourceIdentitySha256: "4".repeat(64),
    }),
  },
});
mock.module(observationUrl, {
  namedExports: {
    ...observation,
    observeVerificationDockerInventory: () => ({
      containers: [],
      networks: ["bridge", "host", "none"].map((name, index) => ({
        id: String(index + 1).repeat(64),
        name,
        driver: name === "none" ? "null" : name,
        scope: "local",
        defaultBridge: name === "bridge",
        configurationHash: "a".repeat(64),
      })),
    }),
  },
});

const { runWorkspaceVerification } = await import(
  "../system/manual/verify-workspace-ai.ts"
);
const summaries: { name: string; stage: string }[] = [];
const signalListeners = (["SIGINT", "SIGTERM"] as const).map((signal) =>
  process.listenerCount(signal),
);
for (const scenario of cases) {
  // 手動入口外の作成には本物のmkdtempを使い、同じ実体限定の回収操作を得る。
  const owned = createRepositoryTestDirectory("workspace-ai-observation-");
  fs.writeFileSync(path.join(owned.path, "empty-git-config"), "", {
    flag: "wx",
  });
  active = { scenario, owned, events: [], forbidden: [] };
  process.argv.splice(2, process.argv.length - 2, "--external-send-confirmed");
  const report = await runWorkspaceVerification();
  assert.deepEqual(active.forbidden, [], scenario.name);
  assert.equal(process.exitCode, 2, scenario.name);
  assert.equal(report?.trialRoot, owned.path);
  assert.equal(report.fixtureRootsRemoved, false);
  assert.equal(report.sourceUnchanged, true);
  assert.equal(
    report.cancellationRequested,
    "trigger" in scenario && scenario.trigger === "signal" ? true : undefined,
  );
  assert.equal(report.rawProviderOutputReported, false);
  assert.ok(Array.isArray(report.results));
  assert.equal(report.results.length, 1, scenario.name);
  const [result] = report.results;
  assert.equal(result.mode, "direct");
  const stage =
    "settlement" in scenario ? "verify_split_completion" : "run_split_attempt";
  assert.equal(result.failureStep, stage, scenario.name);
  assert.equal(result.primaryFailure, scenario.failure, scenario.name);
  assert.equal(result.attemptStatus, scenario.status);
  assert.equal(
    result.attemptOutcome,
    "outcome" in scenario ? scenario.outcome : undefined,
  );
  assert.equal(
    result.timedOut,
    "trigger" in scenario && scenario.trigger === "deadline" ? true : undefined,
  );
  assert.deepEqual(result.splitAttempt, active.target);
  assert.equal(
    result.recoveryId,
    scenario.status === "unconfirmed" ||
      ("settlement" in scenario && scenario.settlement === "with-reference")
      ? recoveryId
      : undefined,
  );
  assert.equal(result.completion, undefined);
  assert.equal(result.runtimeClean, false);
  assert.equal(result.closeConfirmed, false);
  assert.equal(result.limitedProbePassed, false);
  assert.doesNotMatch(JSON.stringify(report), new RegExp(marker, "u"));
  assert.deepEqual(
    active.events,
    [
      "admit",
      "deadline-installed",
      "start-and-wait",
      "result",
      "deadline-cleared",
      ...("settlement" in scenario ? ["settlement"] : []),
    ],
    scenario.name,
  );
  assert.deepEqual(
    (["SIGINT", "SIGTERM"] as const).map((signal) =>
      process.listenerCount(signal),
    ),
    signalListeners,
  );
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(path.join(owned.path, "edit", "result.json"), "utf8"),
    ),
    report,
  );
  assert.ok(active.access && active.target);
  assert.equal(
    active.access.root.directory,
    path.join(owned.path, "edit", "direct"),
  );
  const identity = fs.lstatSync(active.access.root.directory, { bigint: true });
  assert.ok(identity.isDirectory() && !identity.isSymbolicLink());
  assert.deepEqual(
    { dev: identity.dev, ino: identity.ino, birthtimeNs: identity.birthtimeNs },
    active.directIdentity,
  );
  assert.deepEqual(
    await attempts.executeWorkAttemptOperation(active.access, {
      kind: "read",
      ...active.target,
    }),
    {
      status: "available",
      value: { ...active.target, state: "accepted" },
    },
  );
  assert.deepEqual(fs.readdirSync(path.join(owned.path, "edit")).sort(), [
    "direct",
    "result.json",
  ]);
  const checkOwnedTree = (entry: string) => {
    const identity = fs.lstatSync(entry);
    assert.ok(
      !identity.isSymbolicLink() &&
        (identity.isDirectory() || identity.isFile()),
    );
    if (identity.isDirectory())
      for (const name of fs.readdirSync(entry))
        checkOwnedTree(path.join(entry, name));
  };
  checkOwnedTree(owned.path);
  // 片付けを止めたのは合成結果だけ。現物の起動は禁止しており、残ったのは自己所有の合成保存。
  // 上の各照合に失敗した場合は包括的な削除を行わず、失敗した試験Rootを保全する。
  assert.deepEqual(active.forbidden, [], scenario.name);
  active = undefined;
  owned.cleanup();
  process.exitCode = 0;
  summaries.push({ name: scenario.name, stage });
}
console.log(JSON.stringify({ scenarios: summaries }));
