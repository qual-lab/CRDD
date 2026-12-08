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
import path from "node:path";
import { mock } from "node:test";
import { installWorkAttemptIsolationFixture } from "../../../coordinator/tests/support/work-attempt-isolation.ts";

const loseCancelResponse = process.argv[2] === "--lose-cancel-response";
const loseCreateResponse = process.argv[2] === "--lose-create-response";
const loseWorkspaceResponse = process.argv[2] === "--lose-workspace-response";
const principalLost = process.argv[2] === "--principal-lost-after-create";
const claudeExecutor = process.argv[2] === "--split-surrogate-claude-executor";
const splitSurrogate =
  process.argv[2] === "--split-surrogate" || claudeExecutor || principalLost;
const editor = claudeExecutor ? "claude" : "codex";
const reviewer = claudeExecutor ? "codex" : "claude";
const tests = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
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
  mock.method(globalThis, "fetch", () =>
    assert.fail("fixture_fetch_forbidden"),
  );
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
    startWorkspaceWorkAttempt:
      splitSurrogate && !principalLost
        ? coordinator.startWorkspaceWorkAttempt
        : () => assert.fail("task_launch_forbidden"),
  },
});
const attemptsUrl = new URL(
  "../../src/service/attempt-operation.ts",
  import.meta.url,
);
const attempts: typeof import("../../src/service/attempt-operation.ts") =
  await import(attemptsUrl.href);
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
const workspace = await import(workspaceUrl.href);
await mock.module(workspaceUrl.href, {
  namedExports: {
    ...workspace,
    executeWorkspaceRegistrationMutation: (...args: unknown[]) => {
      const operation = args[2] as { kind: string };
      workspaceCalls.push(operation.kind);
      const result: ReturnType<
        typeof workspace.executeWorkspaceRegistrationMutation
      > = Reflect.apply(
        workspace.executeWorkspaceRegistrationMutation,
        undefined,
        args,
      );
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
        args[2] === "direct" ? "direct-changes" : "isolated-changes",
      );
      return workspace.readRegisteredWorkspace(...args);
    },
  },
});
const inventoryUrl = new URL(
  "../support/ai-verification-http.ts",
  import.meta.url,
);
const inventory = await import(inventoryUrl.href);
let inventoryCalls = 0;
await mock.module(inventoryUrl.href, {
  namedExports: {
    ...inventory,
    observeVerificationDockerInventory: () => {
      inventoryCalls++;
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
process.argv.splice(
  2,
  process.argv.length - 2,
  claudeExecutor
    ? "--external-send-confirmed-claude-executor"
    : splitSurrogate
      ? "--external-send-confirmed"
      : "--preflight",
);
await import("../system/manual/verify-workspace-ai.ts");
assert.equal(inventoryCalls, 2);
if (isolation && !principalLost) {
  assert.deepEqual(isolation.stages, [
    `editor:${editor}`,
    `reviewer:${reviewer}`,
    `editor:${editor}`,
    `reviewer:${reviewer}`,
  ]);
  assert.deepEqual(isolation.priorResourceCounts, [0, 0, 0, 0]);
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
  assert.equal(process.exitCode, 0);
  assert.deepEqual(workspaceCalls, [
    "direct-changes",
    "create",
    "isolated-changes",
    "merge",
    "delete",
  ]);
}
