/**
 * 手動検証の清掃で観測と処置が分岐する場面を再現する。
 * @responsibility 今回作成した領域に故障を限定し、結果の確定後に同じ領域だけを清掃する。
 * @trace ERB-IT-021
 * @level IT
 * @scope Direct・Isolationの清掃、取消、保存先の読取り不能、成果照合の失敗。
 * @boundary 試験子が排他的に作った領域と位置を固定する。清掃可否を観測できない場合は保持する。
 */
import assert from "node:assert/strict";
import fs, { type BigIntStats } from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { selectWorkspaceTrialRoles } from "../support/workspace-attempt-evidence.ts";

export type WorkspaceCleanupFault =
  | "signal-during-cleanup"
  | "removal-unobservable"
  | "cleanup-fails"
  | "storage-blocked"
  | "task-failed-clean";

type Mode = "direct" | "isolated";
type AssessFixtureRemoval =
  typeof import("../system/manual/verify-workspace-ai.ts").assessFixtureRemoval;

const setupDirectories = new Set([
  ".git/info",
  ".crdd",
  ".crdd/config",
  ".crdd/lock",
  ".crdd/recovery",
  ".crdd/history",
  ".crdd/works",
  ".crdd/works/decisions",
  ".crdd/works/objectives",
  ".crdd/works/tasks",
  ".crdd/workspaces",
  ".crdd/workspaces/direct.pending",
  "04_UI/Definitions/UI-000024/Assets/Logos",
]);

/** 再観測を、前に捕捉した同じ通常ディレクトリに結び付ける。 */
function observeDirectory(directory: string, expected?: BigIntStats) {
  const current = fs.lstatSync(directory, { bigint: true });
  assert.ok(current.isDirectory() && !current.isSymbolicLink());
  assert.equal(fs.realpathSync.native(directory), directory);
  if (expected) {
    assert.equal(current.dev, expected.dev);
    assert.equal(current.ino, expected.ino);
    assert.equal(current.birthtimeNs, expected.birthtimeNs);
  }
  return current;
}

/**
 * 検証器が使う認可・実行・観測はそのまま通し、該当する一箇所の故障だけを差し込む。
 * @boundary この試験子だけのNode代役。試験Rootの作成と確定後の清掃は呼出し範囲を検査する。
 * @cleanup 検証結果を観測した後、既存判定が許可した同じ実体だけを除去する。
 */
export async function installWorkspaceCleanupObservation(
  fault: WorkspaceCleanupFault,
) {
  const owned = createRepositoryTestDirectory("workspace-ai-cleanup-");
  const root = owned.path;
  const parent = path.join(root, "preflight");
  const direct = path.join(parent, "direct");
  const isolated = path.join(parent, "isolated");
  const rootIdentity = observeDirectory(root);
  const base = path.dirname(root);
  const baseIdentity = observeDirectory(base);
  const children = new Map<Mode, BigIntStats>();
  const removals: Mode[] = [];
  const unexpected: string[] = [];
  const signals = (["SIGINT", "SIGTERM"] as const).map((signal) =>
    process.listeners(signal),
  );
  let parentIdentity: BigIntStats | undefined;
  let allocations = 0;
  let issued = 0;
  let inspectingCleanup = false;
  const { mkdirSync, rmSync, readdirSync } = fs;

  const checkParents = () => {
    observeDirectory(base, baseIdentity);
    observeDirectory(root, rootIdentity);
    assert.ok(parentIdentity);
    observeDirectory(parent, parentIdentity);
  };
  const checkChild = (mode: Mode) => {
    checkParents();
    const expected = children.get(mode);
    assert.ok(expected);
    observeDirectory(path.join(parent, mode), expected);
  };
  const rejectUnexpected = (operation: string): never => {
    unexpected.push(operation);
    return assert.fail(operation);
  };
  const insideOwnedRoot = (value: unknown) => {
    if (typeof value !== "string" || path.resolve(value) !== value)
      return false;
    const relative = path.relative(root, value);
    return (
      relative !== "" &&
      relative.split(path.sep)[0] !== ".." &&
      !path.isAbsolute(relative)
    );
  };
  const checkSetupParent = (directory: string, mode: Mode) => {
    checkChild(mode);
    const modeRoot = path.join(parent, mode);
    let cursor = modeRoot;
    for (const segment of path.relative(modeRoot, directory).split(path.sep)) {
      cursor = path.join(cursor, segment);
      try {
        fs.lstatSync(cursor);
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        )
          return;
        throw error;
      }
      observeDirectory(cursor);
    }
  };
  mock.method(fs, "mkdtempSync", (prefix: string) => {
    if (prefix !== path.join(base, "workspace-ai-") || allocations !== 0)
      return rejectUnexpected("cleanup_allocation_unexpected");
    observeDirectory(base, baseIdentity);
    observeDirectory(root, rootIdentity);
    allocations++;
    return root;
  });
  mock.method(fs, "mkdirSync", (...args: Parameters<typeof mkdirSync>) => {
    const [directory] = args;
    if (
      !insideOwnedRoot(directory) ||
      typeof directory !== "string" ||
      inspectingCleanup
    )
      return rejectUnexpected("cleanup_mkdir_unexpected");
    if (directory === parent) {
      observeDirectory(base, baseIdentity);
      observeDirectory(root, rootIdentity);
      assert.equal(parentIdentity, undefined);
    } else if (directory === direct || directory === isolated) {
      checkParents();
      assert.equal(
        children.has(directory === direct ? "direct" : "isolated"),
        false,
      );
    } else {
      const mode = directory.startsWith(`${direct}${path.sep}`)
        ? "direct"
        : "isolated";
      const target = path
        .relative(path.join(parent, mode), directory)
        .split(path.sep)
        .join("/");
      if (
        !setupDirectories.has(target) &&
        !(
          mode === "isolated" &&
          /^\.crdd\/workspaces\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\/worktree)?$/u.test(
            target,
          )
        )
      )
        return rejectUnexpected(`cleanup_setup_unexpected:${target}`);
      checkSetupParent(directory, mode);
    }
    const result = mkdirSync(...args);
    if (directory === parent) {
      assert.equal(parentIdentity, undefined);
      parentIdentity = observeDirectory(parent);
    } else if (directory === direct || directory === isolated) {
      checkParents();
      const mode = directory === direct ? "direct" : "isolated";
      assert.equal(children.has(mode), false);
      children.set(mode, observeDirectory(directory));
    }
    return result;
  });
  mock.method(fs, "rmSync", (...args: Parameters<typeof rmSync>) => {
    const [candidate, options] = args;
    if (!insideOwnedRoot(candidate) || typeof candidate !== "string")
      return rejectUnexpected("cleanup_remove_unexpected");
    if (candidate !== direct && candidate !== isolated) {
      if (inspectingCleanup || options !== undefined)
        return rejectUnexpected("cleanup_nested_remove_unexpected");
      const lockParent = path.dirname(candidate);
      const mode =
        lockParent === path.join(direct, ".crdd", "lock")
          ? "direct"
          : "isolated";
      if (
        lockParent !== path.join(parent, mode, ".crdd", "lock") ||
        !/^(?:configuration-model\.ai-selection|execution-model\.[a-z0-9.-]+)\.lock$/u.test(
          path.basename(candidate),
        )
      )
        return rejectUnexpected("cleanup_lock_identity_unexpected");
      checkSetupParent(lockParent, mode);
      const stat = fs.lstatSync(candidate);
      assert.ok(stat.isFile() && stat.nlink === 1);
      assert.equal(fs.realpathSync.native(candidate), candidate);
      return rmSync(...args);
    }
    const mode = candidate === direct ? "direct" : "isolated";
    if (
      !inspectingCleanup ||
      !options?.force ||
      !options.recursive ||
      removals.includes(mode)
    )
      return rejectUnexpected("root_removal_unexpected");
    checkChild(mode);
    removals.push(mode);
    if (mode === "direct" && fault === "cleanup-fails") {
      issued++;
      throw Object.assign(new Error("synthetic_cleanup_access_denied"), {
        code: "EPERM",
      });
    }
    rmSync(...args);
    assert.throws(() => fs.lstatSync(candidate), { code: "ENOENT" });
    if (mode === "isolated" && fault === "removal-unobservable") {
      // 削除後の最終確認だけを拒否する。削除前の実体確認は代役化しない。
      const { lstatSync } = fs;
      mock.method(fs, "lstatSync", (...input: unknown[]) => {
        if (input[0] === isolated && issued === 0) {
          issued++;
          throw Object.assign(new Error("synthetic_unobservable"), {
            code: "EACCES",
          });
        }
        return Reflect.apply(lstatSync, fs, input);
      });
    }
    if (mode === "direct" && fault === "signal-during-cleanup") {
      assert.equal(process.emit("SIGINT", "SIGINT"), true);
      issued++;
    }
  });
  if (fault === "storage-blocked") {
    const works = path.join(direct, ".crdd", "works");
    mock.method(
      fs,
      "readdirSync",
      (...args: Parameters<typeof readdirSync>) => {
        if (inspectingCleanup && args[0] === works) {
          checkChild("direct");
          issued++;
          throw Object.assign(new Error("synthetic_storage_read_unconfirmed"), {
            code: "EACCES",
          });
        }
        return Reflect.apply(readdirSync, fs, args);
      },
    );
  }
  if (fault === "task-failed-clean") {
    const url = new URL(
      "../support/workspace-output-verification.ts",
      import.meta.url,
    );
    const output: typeof import("../support/workspace-output-verification.ts") =
      await import(url.href);
    mock.module(url.href, {
      namedExports: {
        ...output,
        verifyWorkspaceOutputBytes(
          ...args: Parameters<typeof output.verifyWorkspaceOutputBytes>
        ) {
          const [actual, expected, changedPaths, expectedPath] = args;
          checkChild("direct");
          assert.equal(issued, 0);
          assert.equal(inspectingCleanup, false);
          assert.equal(expected, "DIRECT_OK\n");
          const observation = output.verifyWorkspaceOutputBytes(...args);
          const changed = Buffer.concat([actual, Buffer.from("!")]);
          assert.equal(observation.byteLength + 1, changed.length);
          issued++;
          return output.verifyWorkspaceOutputBytes(
            changed,
            expected,
            changedPaths,
            expectedPath,
          );
        },
      },
    });
  }
  return {
    observeCleanup() {
      assert.equal(inspectingCleanup, false);
      checkParents();
      inspectingCleanup = true;
    },
    confirmAndClean(
      report: Record<string, unknown>,
      assessFixtureRemoval: AssessFixtureRemoval,
    ) {
      assert.ok(inspectingCleanup);
      assert.equal(allocations, 1);
      assert.equal(issued, 1);
      assert.deepEqual(unexpected, []);
      assert.equal(report.trialRoot, root);
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(report.resultWriteFailure, undefined);
      assert.equal(report.preflightFailure, undefined);
      assert.ok(Array.isArray(report.results));
      const faultInTask = fault === "task-failed-clean";
      assert.deepEqual(
        [...children.keys()],
        faultInTask ? ["direct"] : ["direct", "isolated"],
      );
      assert.deepEqual(
        removals,
        fault === "signal-during-cleanup"
          ? ["direct"]
          : fault === "cleanup-fails" || fault === "removal-unobservable"
            ? ["direct", "isolated"]
            : fault === "storage-blocked"
              ? ["isolated"]
              : [],
      );
      const removed = fault === "signal-during-cleanup" ? "direct" : "isolated";
      const retained = removed === "direct" ? "isolated" : "direct";
      assert.throws(() => fs.lstatSync(path.join(parent, removed)), {
        code: "ENOENT",
      });
      if (fault === "removal-unobservable")
        assert.throws(() => fs.lstatSync(direct), { code: "ENOENT" });
      else checkChild(retained);
      const resultFile = path.join(parent, "result.json");
      const resultStat = fs.lstatSync(resultFile);
      assert.ok(resultStat.isFile() && resultStat.nlink === 1);
      assert.equal(fs.realpathSync.native(resultFile), resultFile);
      assert.deepEqual(JSON.parse(fs.readFileSync(resultFile, "utf8")), report);
      assert.deepEqual(
        report.fixtureCleanupFailures,
        fault === "signal-during-cleanup"
          ? ["isolated_fixture_removal_failed"]
          : faultInTask || fault === "removal-unobservable"
            ? ["fixture_root_or_removal_unconfirmed"]
            : ["direct_fixture_removal_failed"],
      );
      assert.deepEqual(
        (["SIGINT", "SIGTERM"] as const).map((signal) =>
          process.listeners(signal),
        ),
        signals,
      );
      // 失敗の観測を終えてから、同じ領域に回収すべき資源がないと再確認する。
      inspectingCleanup = false;
      assert.equal(process.exitCode, 2);
      if (fault === "removal-unobservable") {
        assert.deepEqual(readdirSync(parent), ["result.json"]);
        return;
      }
      const evidence = report.results.find(
        (result) => result.mode === retained,
      );
      assert.ok(evidence);
      const gate = assessFixtureRemoval(
        parent,
        retained,
        evidence,
        selectWorkspaceTrialRoles("codex"),
      );
      assert.equal(
        gate.eligible,
        true,
        "fixture_retention_remains_unconfirmed",
      );
      checkChild(retained);
      rmSync(path.join(parent, retained), { recursive: true, force: false });
      assert.throws(() => fs.lstatSync(path.join(parent, retained)), {
        code: "ENOENT",
      });
      assert.deepEqual(readdirSync(parent), ["result.json"]);
    },
  };
}
