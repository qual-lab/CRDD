/**
 * 編集試験のPackage直結・実Git・Domain保存を外部実行なしで確認する。
 * @packageDocumentation
 * @responsibility Docker観測だけを合成化し、AI開始を禁止して既存事前確認を駆動する。
 * @trace ERB-IT-021
 * @boundary 試験専用子Process→Coordinator／Domain／Version Control。HTTPなし。
 * @security Provider資格・外部AI・実Dockerへ接続しない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { mock } from "node:test";
import { resolveVerifiedRepositoryRoot } from "@qual-lab/crdd-version-control";
import { installWorkAttemptIsolationFixture } from "../support/work-attempt-isolation.ts";
import type { WorkspaceCleanupFault } from "./workspace-cleanup-observation.ts";

const loseCancelResponse = process.argv[2] === "--lose-cancel-response";
const loseCreateResponse = process.argv[2] === "--lose-create-response";
const loseWorkspaceResponse = process.argv[2] === "--lose-workspace-response";
const principalLost = process.argv[2] === "--principal-lost-after-create";
const claudeExecutor = process.argv[2] === "--split-surrogate-claude-executor";
const directDiagnostic =
  process.argv[2] === "--split-surrogate-direct-diagnostic";
const sourceFaults = new Map<
  string,
  "sourceSha256" | "sourceIdentitySha256" | "crddCommit" | "crddTree" | null
>([
  ["--source-content-changed", "sourceSha256"],
  ["--source-commit-changed", "crddCommit"],
  ["--source-tree-changed", "crddTree"],
  ["--source-identity-changed", "sourceIdentitySha256"],
  ["--source-unconfirmed", null],
]);
const sourceFault = sourceFaults.get(process.argv[2] ?? "");
const cleanupFaults = new Map<string, WorkspaceCleanupFault>([
  ["--signal-during-cleanup", "signal-during-cleanup"],
  ["--removal-unobservable", "removal-unobservable"],
  ["--cleanup-fails", "cleanup-fails"],
  ["--storage-blocked", "storage-blocked"],
  ["--task-failed-clean", "task-failed-clean"],
]);
const cleanupFault = cleanupFaults.get(process.argv[2] ?? "");
const signalDuringRelease = process.argv[2] === "--signal-during-release";
const signalReleaseUnconfirmed =
  process.argv[2] === "--signal-release-unconfirmed";
const splitSurrogate =
  process.argv[2] === "--split-surrogate" ||
  claudeExecutor ||
  principalLost ||
  directDiagnostic;
const editor = claudeExecutor ? "claude" : "codex";
const reviewer = claudeExecutor ? "codex" : "claude";
const tests = path.resolve(import.meta.dirname, "../../../../.crdd-tmp/tests");
let httpRequests = 0;
const rejectHttp = () => {
  httpRequests++;
  return assert.fail("fixture_http_forbidden");
};
mock.method(globalThis, "fetch", rejectHttp);
for (const protocol of [http, https]) {
  mock.method(protocol, "request", rejectHttp);
  mock.method(protocol, "get", rejectHttp);
}
syncBuiltinESMExports();
const isolation = splitSurrogate
  ? await installWorkAttemptIsolationFixture({
      invalidReview: () => false,
      editedPaths: ["source.txt"],
      waitForStage: async ({ workspace, role, provider }) => {
        const [trial, kind, mode, ...rest] = path
          .relative(tests, workspace)
          .split(path.sep);
        assert.match(trial ?? "", /^workspace-ai-[a-z0-9]+$/iu);
        assert.equal(kind, "edit");
        if (mode === "direct") assert.deepEqual(rest, []);
        else {
          assert.equal(mode, "isolated");
          assert.equal(rest.length, 4);
          assert.deepEqual(rest.slice(0, 2), [".crdd", "workspaces"]);
          assert.match(rest[2] ?? "", /^[a-f0-9-]{36}$/u);
          assert.equal(rest[3], "worktree");
        }
        assert.equal(fs.realpathSync.native(workspace), workspace);
        const target = path.join(workspace, "source.txt");
        const entry = fs.lstatSync(target);
        assert.ok(entry.isFile() && entry.nlink === 1);
        const text = mode === "direct" ? "DIRECT_OK\n" : "ISOLATED_OK\n";
        if (role === "editor") {
          assert.equal(provider, editor);
          assert.equal(fs.readFileSync(target, "utf8"), "BASE\n");
          fs.writeFileSync(target, text);
        } else {
          assert.equal(provider, reviewer);
          assert.equal(fs.readFileSync(target, "utf8"), text);
        }
      },
    })
  : null;
if (splitSurrogate) {
  const home = process.env.LOCALAPPDATA;
  assert.ok(home && path.dirname(home) === tests);
  assert.match(path.basename(home), /^workspace-trial-home-[a-z0-9]+$/iu);
  assert.equal(fs.realpathSync.native(home), home);
}
const coordinatorUrl = new URL(
  import.meta.resolve("@qual-lab/crdd-coordinator"),
);
const coordinator: typeof import("@qual-lab/crdd-coordinator") = await import(
  coordinatorUrl.href
);
const attemptCalls: string[] = [];
const workspaceCalls: unknown[] = [];
await mock.module(coordinatorUrl.href, {
  namedExports: {
    ...coordinator,
    createRepositoryWorkDefinition:
      loseCancelResponse || loseCreateResponse || principalLost
        ? (
            ...args: Parameters<
              typeof coordinator.createRepositoryWorkDefinition
            >
          ) => {
            attemptCalls.push("create");
            const result = coordinator.createRepositoryWorkDefinition(...args);
            if (principalLost) {
              assert.equal(result.status, "created");
              const {
                root: { directory },
              } = args[0] as { root: { directory: string } };
              const [trial, kind, mode, ...extra] = path
                .relative(tests, directory)
                .split(path.sep);
              assert.match(trial ?? "", /^workspace-ai-[a-z0-9]+$/iu);
              assert.equal(kind, "edit");
              assert.equal(mode, "direct");
              assert.deepEqual(extra, []);
              assert.equal(fs.realpathSync.native(directory), directory);
              execFileSync(
                "git",
                [
                  "-C",
                  directory,
                  "config",
                  "user.email",
                  "other@example.invalid",
                ],
                {
                  stdio: "ignore",
                  windowsHide: true,
                },
              );
            }
            if (!loseCreateResponse) return result;
            assert.equal(result.status, "created");
            return {
              status: "unconfirmed",
              recoveryId: `work-write.${"a".repeat(64)}`,
            } as const;
          }
        : coordinator.createRepositoryWorkDefinition,
    evaluateWorkspaceHead:
      splitSurrogate && !principalLost
        ? coordinator.evaluateWorkspaceHead
        : () => assert.fail("task_launch_forbidden"),
  },
});
const attemptsUrl = new URL("../../src/service/attempt.ts", import.meta.url);
const attempts: typeof import("../../src/service/attempt.ts") = await import(
  attemptsUrl.href
);
if (loseCancelResponse || loseCreateResponse || principalLost)
  await mock.module(attemptsUrl.href, {
    namedExports: {
      ...attempts,
      executeWorkAttemptOperation: async (
        ...args: Parameters<typeof attempts.executeWorkAttemptOperation>
      ) => {
        attemptCalls.push(args[1].kind);
        const result = await attempts.executeWorkAttemptOperation(...args);
        if (args[1].kind !== "cancel") return result;
        assert.equal(result.status, "cancelled");
        return { status: "unconfirmed" } as const;
      },
    },
  });
const workspaceUrl = new URL("../../src/service/workspace.ts", import.meta.url);
const workspace: typeof import("../../src/service/workspace.ts") = await import(
  workspaceUrl.href
);
await mock.module(workspaceUrl.href, {
  namedExports: {
    ...workspace,
    executeWorkspaceRegistrationMutation: (
      ...args: Parameters<typeof workspace.executeWorkspaceRegistrationMutation>
    ) => {
      const operation = args[3] as { kind: string };
      workspaceCalls.push(operation.kind);
      const result = workspace.executeWorkspaceRegistrationMutation(...args);
      if (loseWorkspaceResponse && operation.kind === "create") {
        assert.equal(result.status, "created");
        return {
          status: "unconfirmed",
          reason: "workspace_unavailable",
          workspaceId: result.workspaceId,
          recoveryId: `work-write.${"b".repeat(64)}`,
        } as const;
      }
      return result;
    },
    readRegisteredWorkspace: (
      ...args: Parameters<typeof workspace.readRegisteredWorkspace>
    ) => {
      workspaceCalls.push(
        args[3] === "direct" ? "direct-changes" : "isolated-changes",
      );
      return workspace.readRegisteredWorkspace(...args);
    },
  },
});
// 作業領域どうしの取り込みは、Serverの作業領域のGit操作へ一度だけ配送する。
const workspaceGitUrl = new URL("../../src/service/git.ts", import.meta.url);
const workspaceGit: typeof import("../../src/service/git.ts") = await import(
  workspaceGitUrl.href
);
await mock.module(workspaceGitUrl.href, {
  namedExports: {
    ...workspaceGit,
    executeWorkspaceGitOperation: (
      ...args: Parameters<typeof workspaceGit.executeWorkspaceGitOperation>
    ) => {
      workspaceCalls.push(args[3].kind);
      return workspaceGit.executeWorkspaceGitOperation(...args);
    },
  },
});
const inventoryUrl = new URL(
  "../support/ai-verification-http.ts",
  import.meta.url,
);
const inventory = await import(inventoryUrl.href);
let inventoryCalls = 0;
const cleanupObservation = cleanupFault
  ? await (
      await import("./workspace-cleanup-observation.ts")
    ).installWorkspaceCleanupObservation(cleanupFault)
  : undefined;
await mock.module(inventoryUrl.href, {
  namedExports: {
    ...inventory,
    observeVerificationDockerInventory: () => {
      inventoryCalls++;
      if (inventoryCalls === 2) cleanupObservation?.observeCleanup();
      return {
        containers: [],
        networks: ["bridge", "host", "none"].map((name, index) => ({
          id: String(index + 1).repeat(64),
          name,
          driver: name === "none" ? "null" : name,
          scope: "local",
          defaultBridge: name === "bridge",
          configurationHash: "a".repeat(64),
        })),
      };
    },
  },
});
let sourceChecks = 0;
let sourceFaultsIssued = 0;
let initialVersion:
  | Readonly<{ crddCommit: string; crddTree: string }>
  | undefined;
if (sourceFault !== undefined) {
  const sourceUrl = new URL(
    "../support/verification-source.ts",
    import.meta.url,
  );
  const source: typeof import("../support/verification-source.ts") =
    await import(sourceUrl.href);
  mock.module(sourceUrl.href, {
    namedExports: {
      ...source,
      observeWorkspaceVerificationSource: (
        ...args: Parameters<typeof source.observeWorkspaceVerificationSource>
      ) => {
        const current = source.observeWorkspaceVerificationSource(...args);
        assert.ok(current);
        assert.equal(resolveVerifiedRepositoryRoot(args[0]), process.cwd());
        sourceChecks++;
        if (sourceChecks === 1) {
          initialVersion = {
            crddCommit: current.crddCommit,
            crddTree: current.crddTree,
          };
          return current;
        }
        assert.equal(sourceChecks, 2);
        if (sourceFault === null) {
          sourceFaultsIssued++;
          throw new Error("synthetic_source_unconfirmed");
        }
        assert.match(current[sourceFault], /^[0-9a-f]+$/u);
        const observed = current[sourceFault];
        const changed = {
          ...current,
          [sourceFault]: `${observed[0] === "a" ? "b" : "a"}${observed.slice(1)}`,
        };
        assert.notEqual(changed[sourceFault], current[sourceFault]);
        sourceFaultsIssued++;
        return changed;
      },
    },
  });
}
const signalRegistrations = new Map<"SIGINT" | "SIGTERM", () => void>();
let signalFaultsIssued = 0;
if (signalDuringRelease || signalReleaseUnconfirmed) {
  const on = process.on.bind(process);
  const removeListener = process.removeListener.bind(process);
  mock.method(process, "on", (event: string, listener: () => void) => {
    if (event === "SIGINT" || event === "SIGTERM") {
      assert.equal(signalRegistrations.has(event), false);
      signalRegistrations.set(event, listener);
    }
    return on(event, listener);
  });
  mock.method(
    process,
    "removeListener",
    (event: string, listener: () => void) => {
      if (event === "SIGINT" && signalRegistrations.get(event) === listener) {
        signalFaultsIssued++;
        if (signalDuringRelease) listener();
        removeListener(event, listener);
        if (signalReleaseUnconfirmed)
          throw new Error("synthetic_signal_release_unconfirmed");
        return process;
      }
      return removeListener(event, listener);
    },
  );
}
process.argv.splice(
  2,
  process.argv.length - 2,
  directDiagnostic
    ? "--external-send-confirmed-direct-diagnostic"
    : claudeExecutor
      ? "--external-send-confirmed-claude-executor"
      : splitSurrogate
        ? "--external-send-confirmed"
        : "--preflight",
);
const { assessFixtureRemoval, runWorkspaceVerification } = await import(
  "../system/manual/verify-workspace-ai.ts"
);
const report = await runWorkspaceVerification();
assert.equal(inventoryCalls, 2);
assert.equal(httpRequests, 0);
if (cleanupObservation) {
  assert.ok(report);
  cleanupObservation.confirmAndClean(report, assessFixtureRemoval);
}
if (sourceFault !== undefined) {
  assert.equal(sourceChecks, 2);
  assert.equal(sourceFaultsIssued, 1);
  assert.ok(initialVersion);
  assert.equal(report?.crddCommit, initialVersion.crddCommit);
  assert.equal(report?.crddTree, initialVersion.crddTree);
}
if (signalDuringRelease || signalReleaseUnconfirmed) {
  assert.equal(signalFaultsIssued, 1);
  assert.deepEqual([...signalRegistrations.keys()], ["SIGINT", "SIGTERM"]);
  for (const [event, listener] of signalRegistrations)
    assert.equal(process.listeners(event).includes(listener), false);
}
if (isolation && !principalLost) {
  const stages = [`editor:${editor}`, `reviewer:${reviewer}`];
  assert.deepEqual(
    isolation.stages,
    directDiagnostic ? stages : [...stages, ...stages],
  );
  assert.deepEqual(
    isolation.priorResourceCounts,
    directDiagnostic ? [0, 0] : [0, 0, 0, 0],
  );
  assert.equal(isolation.remaining(), 0);
}
if (principalLost) {
  assert.equal(process.exitCode, 2);
  assert.deepEqual(attemptCalls, ["create"]);
  assert.deepEqual(workspaceCalls, []);
  assert.deepEqual(isolation?.stages, []);
  assert.equal(isolation?.remaining(), 0);
} else if (loseWorkspaceResponse) {
  assert.equal(process.exitCode, 2);
  assert.deepEqual(workspaceCalls, ["direct-changes", "create"]);
} else if (loseCancelResponse || loseCreateResponse) {
  assert.equal(process.exitCode, 2);
  assert.deepEqual(
    attemptCalls,
    loseCreateResponse ? ["create"] : ["create", "admit", "read", "cancel"],
  );
  assert.deepEqual(workspaceCalls, []);
} else {
  assert.equal(
    process.exitCode,
    sourceFault !== undefined ||
      signalDuringRelease ||
      signalReleaseUnconfirmed ||
      cleanupFault
      ? 2
      : 0,
  );
  assert.deepEqual(
    workspaceCalls,
    directDiagnostic || cleanupFault === "task-failed-clean"
      ? ["direct-changes"]
      : ["direct-changes", "create", "isolated-changes", "merge", "delete"],
  );
}
