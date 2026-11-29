/**
 * coordinator:integration:repository-workspace-runtimeの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:repository-workspace-runtimeが所有する検証責務を実行する。
 * @trace RFD-IT-013
 * @trace PRL-IT-013
 * @level IT
 * @scope repository、workspace、runtime
 * @boundary RFD-IT-013=Direct Boundary: Host所有→借用Tree→Git固定・Reviewer投影
 */

import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { deflateSync } from "node:zlib";
import type { RepositoryWorktreeResult } from "@qual-lab/crdd-execution-model";
import {
  createWorktree,
  getRepository,
  readRepositoryEntries,
  readFile,
} from "@qual-lab/crdd-version-control";
import {
  closeVerificationWorkspace,
  prepareVerificationWorkspace,
  readVerificationWorkspaceOutput,
} from "../../../coordinator/tests/support/workspace-task-fixture.ts";
import { runTestSingleTaskAttempt } from "../../../coordinator/tests/support/task-requests.ts";
import {
  bindRepositoryOperation,
  cleanupOwnedOperationDirectories,
  createOwnedMountCapability,
  createOwnedOperationContextCapability,
  createOwnedOperationDirectories,
  createOwnedOperationManagementCapability,
  inspectBorrowedExecutionTarget,
  isExecutionRelativePath,
  bindExecutionWorkspace as materializeReceivedTarget,
  projectBorrowedExecutionResult,
  prepareReviewerWorkspace,
  readBorrowedExecutionBinding,
  readExecutionFile,
  readOwnedReviewerWorkspace,
  verifyOwnedOperationManagementMountBinding,
} from "../../../coordinator/src/lifecycle/host.ts";
import { verifyProviderOperationMount } from "../../../coordinator/src/lifecycle/selection.ts";
import {
  workspaceWorktreeResult,
  workspaceWorktreeTarget,
} from "../../src/service/workspace.ts";

/**
 * 検証Toolが作成・成果確認・終了を所有し、Coordinatorへ管理を渡さない。
 * @responsibility 実Gitの借用対象と自己生成物の回収条件を照合する。
 * @trace RFD-IT-013
 * @precondition Repository-localの合成Gitと固定Base。
 * @stimulus Toolの正式関数で作成・編集・実Byte観測・未確認終了拒否・確認後終了。
 * @observation Git登録、実File、本文Hash、所有Rootのdirty。
 * @oracle Task回収不明では保持し、確認後に専用WorktreeとBranchだけを除去する。
 * @cleanup このCaseが作成したRepository-local Rootだけを回収する。
 * @boundary 実Git／Filesystem。Provider・Docker・認証は使用しない。
 */
test("検証ToolのWorktreeは実Byteを読み取消終了不明では保持し確定後だけ閉じる", (t) => {
  const parent = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, "verification-worktree-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(root)), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  /**
   * 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @responsibility 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @trace RFD-IT-013
   * @precondition 検証済みfixture Rootと固定argv。
   * @stimulus hooks・署名・親GIT環境を無効にして有限時間でGitを呼ぶ。
   * @observation 終了値とstdout、実HEAD・Index。
   * @oracle 正常終了だけ返し本体Gitへ要求を配送しない。
   * @cleanup Caseのfinallyで借用Treeと自己生成Rootを確認後に回収する。
   * @boundary 通信なし実Git。ProviderやDockerは使用しない。
   */
  const git = (args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        `core.hooksPath=${os.devNull}`,
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([k]) => !/^GIT_/iu.test(k)),
          ),
          GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : os.devNull,
          GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : os.devNull,
        },
      },
    ).trim();
  // 一覧は親Repository内のscopeも読めるが、操作Rootはexact検証を要求する。
  assert.equal(getRepository(root).status, "blocked");
  git(["init", "--initial-branch=main", "--template="]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\nignored/\n");
  fs.mkdirSync(path.join(root, "ignored"));
  fs.writeFileSync(path.join(root, "ignored", "tracked.txt"), "tracked\n");
  fs.writeFileSync(path.join(root, "ignored", "untracked.txt"), "private\n");
  fs.writeFileSync(path.join(root, "deleted.txt"), "deleted\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(["add", "source.txt", ".gitignore", "deleted.txt"]);
  git(["add", "-f", "ignored/tracked.txt"]);
  git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "base",
  ]);
  const base = git(["rev-parse", "HEAD"]);
  // Gitの列挙対象だけを読み、無視された内部状態には触れない。
  const index = fs.readFileSync(path.join(root, ".git", "index"));
  fs.mkdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, ".crdd", "state.json"), "private");
  fs.writeFileSync(path.join(root, "source.txt"), "dirty\n");
  fs.writeFileSync(path.join(root, "untracked.txt"), "new\n");
  fs.unlinkSync(path.join(root, "deleted.txt"));
  const firstObservation = readRepositoryEntries(root);
  assert.equal(firstObservation.status, "completed");
  const first = firstObservation.entries;
  const rootCapability = getRepository(root);
  assert.equal(rootCapability.status, "completed");
  assert.ok(rootCapability.capability);
  const deleted = readFile(rootCapability.capability, { path: "deleted.txt" });
  assert.equal(deleted.content, null);
  assert.deepEqual(deleted.selection, {
    path: "deleted.txt",
    blobId: null,
    mode: null,
  });
  assert.ok(
    first.some((entry) => entry.relativePath === "ignored/tracked.txt"),
  );
  assert.equal(
    first.some((entry) => entry.relativePath === "ignored/untracked.txt"),
    false,
  );
  assert.equal(
    first.some((entry) => entry.relativePath === "deleted.txt"),
    true,
  );
  assert.equal(
    first.some((entry) => entry.relativePath.startsWith(".git/")),
    false,
  );
  assert.equal(
    first.some((entry) => entry.relativePath.startsWith(".crdd/")),
    false,
  );
  assert.ok(first.some((entry) => entry.relativePath === "untracked.txt"));
  const read = readExecutionFile(path.join(root, "source.txt"));
  assert.equal(read.content.toString(), "dirty\n");
  assert.equal(read.byteLength, 6);
  fs.rmSync(path.join(root, "untracked.txt"));
  assert.equal(
    readRepositoryEntries(root).entries.some(
      (entry) => entry.relativePath === "untracked.txt",
    ),
    false,
  );
  assert.equal(isExecutionRelativePath("../outside"), false);
  assert.equal(isExecutionRelativePath(".git/index"), false);
  assert.equal(git(["rev-parse", "HEAD"]), base);
  assert.deepEqual(fs.readFileSync(path.join(root, ".git", "index")), index);
  fs.unlinkSync(path.join(root, ".crdd", "state.json"));
  fs.rmdirSync(path.join(root, ".crdd"));
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");

  fs.writeFileSync(path.join(root, "source.txt"), "human dirty\n");
  const prepared = prepareVerificationWorkspace(root, base);
  assert.equal(prepared.prepared, true);
  const target = prepared.target;
  assert.equal(
    fs.readFileSync(path.join(target.executionTree, "source.txt"), "utf8"),
    "base\n",
  );
  const bytes = Buffer.from("result\n");
  fs.writeFileSync(path.join(target.executionTree, "source.txt"), bytes);
  const result = {
    status: "completed",
    cleanupConfirmed: true,
    manualRecoveryRequired: false,
    canonicalRepositoryChanged: false,
    processRestartRequired: false,
    hostRecoveryId: null,
    dockerRecoveryId: null,
    dockerRecoveryIds: [],
    candidateRecoveryId: null,
    candidateStoreRecoveryId: null,
    workspaceResult: {
      workspaceId: target.workspaceId,
      changedPaths: ["source.txt"],
      workspaceDeletionIssued: false,
      canonicalRepositoryChanged: false,
    },
  };
  const observed = readVerificationWorkspaceOutput(
    target,
    "source.txt",
    result,
  );
  assert.equal(observed.workspaceId, target.workspaceId);
  assert.equal(
    observed.sha256,
    createHash("sha256").update(bytes).digest("hex"),
  );
  assert.equal(observed.byteLength, bytes.length);
  assert.deepEqual(Buffer.from(observed.contentBase64, "base64"), bytes);
  assert.deepEqual(
    closeVerificationWorkspace(target, { ...result, cleanupConfirmed: false }),
    { status: "retained", cleanupConfirmed: false },
  );
  for (const invalid of [
    { ...result, status: "running" },
    { ...result, processTerminationObserved: false },
    { ...result, canonicalRepositoryChanged: true },
    { ...result, processRestartRequired: true },
    { ...result, manualRecoveryRequired: true },
    { ...result, hostRecoveryId: "host.pending" },
    { ...result, dockerRecoveryId: "docker.pending" },
    { ...result, dockerRecoveryIds: ["docker.pending"] },
    { ...result, candidateRecoveryId: "candidate.pending" },
    { ...result, candidateStoreRecoveryId: "store.pending" },
    { ...result, workspaceResult: null },
    {
      ...result,
      workspaceResult: { ...result.workspaceResult, workspaceId: randomUUID() },
    },
    {
      ...result,
      workspaceResult: {
        ...result.workspaceResult,
        workspaceDeletionIssued: true,
      },
    },
  ]) {
    assert.deepEqual(closeVerificationWorkspace(target, invalid), {
      status: "retained",
      cleanupConfirmed: false,
    });
    assert.equal(fs.existsSync(target.executionTree), true);
    assert.equal(
      git(["worktree", "list", "--porcelain"])
        .split("\n")
        .filter((l) => l.startsWith("worktree ")).length,
      2,
    );
  }
  assert.equal(fs.existsSync(target.executionTree), true);
  assert.deepEqual(closeVerificationWorkspace(target, result), {
    status: "discarded",
    cleanupConfirmed: true,
  });
  assert.equal(fs.existsSync(target.executionTree), false);
  assert.equal(
    git(["worktree", "list", "--porcelain"])
      .split("\n")
      .filter((l) => l.startsWith("worktree ")).length,
    1,
  );
  assert.equal(git(["branch", "--list", "crdd/workspace/*"]), "");
  assert.equal(
    fs.readFileSync(path.join(root, "source.txt"), "utf8"),
    "human dirty\n",
  );
  assert.equal(git(["rev-parse", "HEAD"]), base);
});

/**
 * DirectとIsolatedの実Treeを複製せず借用する。
 * @responsibility dirty基準、保護領域除外、清掃と寿命分離を確認する。
 * @trace RFD-IT-013
 * @trace PRL-IT-013
 * @precondition Repository-localの自己生成Gitと元Operation。
 * @stimulus 二Taskで同Treeの一つの追跡ファイルを編集し、capture／verify後に一時物だけ回収する。
 * @observation 変更Path、開始基準、元Tree・Git・内部状態。
 * @oracle 既存dirtyは今回変更でなく、Tree／Branchを保持する。
 * @cleanup 自己生成Repositoryと既存Operationを回収する。
 * @boundary 実Git／FS。Provider・Docker・Bundle保存は使わない。
 */
test("借用Workspaceは開始時dirtyを保持し二Task後も同Treeを残す", async (t) => {
  const parent = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
  const root = fs.mkdtempSync(path.join(parent, "borrowed-workspace-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  /**
   * 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @responsibility 自己生成Workspace試験だけへ中立環境のGit要求を発行する。
   * @trace RFD-IT-013
   * @trace PRL-IT-013
   * @precondition 検証済みfixture Rootと固定argv。
   * @stimulus hooks・署名・親GIT環境を無効にして有限時間でGitを呼ぶ。
   * @observation 終了値とstdout、実HEAD・Index。
   * @oracle 正常終了だけ返し本体Gitへ要求を配送しない。
   * @cleanup Caseのfinallyで借用Treeと自己生成Rootを確認後に回収する。
   * @boundary 通信なし実Git。ProviderやDockerは使用しない。
   */
  const git = (args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        `core.hooksPath=${os.devNull}`,
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
          ),
          GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : os.devNull,
          GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : os.devNull,
        },
      },
    ).trim();
  git(["init", "--initial-branch=main", "--template="]);
  fs.mkdirSync(path.join(root, ".git", "info"));
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
  git(["config", "user.name", "Borrowed Test"]);
  git(["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n.env\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(["add", "."]);
  git(["commit", "-m", "base"]);
  const base = git(["rev-parse", "HEAD"]);
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const uuid = randomUUID();
  assert.equal(
    createWorktree(verified.capability, {
      ...workspaceWorktreeTarget(uuid),
      baseCommit: base,
    }).status,
    "completed",
  );
  fs.writeFileSync(path.join(root, "source.txt"), "shared dirty\n");
  for (const workspaceId of [null, uuid]) {
    const tree = workspaceId
      ? path.join(root, ".crdd", "workspaces", uuid, "worktree")
      : root;
    if (workspaceId)
      fs.writeFileSync(path.join(tree, "source.txt"), "prior task\n");
    const target = {
      workspaceId,
      ownerRepositoryRoot: root,
      executionTree: tree,
      baseCommit: workspaceId ? base : null,
      head: workspaceId ? base : null,
    };
    assert.ok(inspectBorrowedExecutionTarget(root, target));
    assert.ok(
      inspectBorrowedExecutionTarget(root, {
        ...target,
        workspaceId: "upper-correlation-only",
      }),
    );
    assert.equal(
      inspectBorrowedExecutionTarget(root, { ...target, head: "f".repeat(40) }),
      null,
    );
    assert.equal(
      inspectBorrowedExecutionTarget(root, {
        ...target,
        ownerRepositoryRoot: `${tree}-other`,
      }),
      null,
    );
    if (workspaceId) {
      assert.equal(
        inspectBorrowedExecutionTarget(root, { ...target, head: null }),
        null,
      );
      const ownerRef = path.join(root, ".git", "refs", "heads", "main");
      const ownerHead = fs.readFileSync(ownerRef);
      fs.unlinkSync(ownerRef);
      try {
        assert.ok(inspectBorrowedExecutionTarget(root, target));
        // 実行先は指定フォルダとして扱い、HEADのCommit実在を条件にしない。
        assert.ok(
          inspectBorrowedExecutionTarget(root, {
            ...target,
            workspaceId: null,
            executionTree: root,
            baseCommit: null,
            head: null,
          }),
        );
      } finally {
        fs.writeFileSync(ownerRef, ownerHead);
      }
    }
    let receivedTarget: unknown;
    const adapted = await runTestSingleTaskAttempt(
      {
        startTask: (_request, owner, _id, _observer, _consumer, selected) => {
          assert.equal(owner, root);
          receivedTarget = selected;
          return {
            status: "started",
            controlCapability: {},
            completion: Promise.resolve({
              status: "completed",
              reason: "coordinator_task_workspace_review_completed",
              cleanupConfirmed: true,
              manualRecoveryRequired: false,
              processRestartRequired: false,
              candidateId: null,
              hostRecoveryId: null,
              candidateRecoveryId: null,
              candidateStoreRecoveryId: null,
              dockerRecoveryIds: [],
              canonicalRepositoryChanged: workspaceId === null ? null : false,
              workspaceResult: {
                workspaceId,
                changedPaths: null,
                canonicalRepositoryChanged: workspaceId === null ? null : false,
                changeAttribution: "unattributed",
                workspaceDeletionIssued: false,
              },
            }),
          };
        },
        cancelTask: () => ({}),
      },
      {
        attemptId: "attempt-workspace",
        operationId: "operation-workspace",
        authorityBindingId: "authority-workspace",
        repositoryRevision: base,
        taskRequest: {},
        repositoryRoot: root,
        workspaceTarget: target,
        cancellationSignal: new AbortController().signal,
      },
    );
    assert.equal(adapted.status, "completed");
    assert.deepEqual(receivedTarget, target);
    assert.notEqual(receivedTarget, target);
    assert.ok(Object.isFrozen(receivedTarget));
    const internal = path.join(tree, ".crdd");
    fs.mkdirSync(internal, { recursive: true });
    fs.writeFileSync(path.join(internal, "state.json"), "not an input\n");
    fs.writeFileSync(path.join(tree, ".env"), "synthetic-development-value\n");
    const gitFile = workspaceId
      ? path.join(tree, ".git")
      : path.join(tree, ".git", "HEAD");
    const beforeGit = fs.readFileSync(gitFile);
    for (let turn = 0; turn < 2; turn++) {
      const current = operation(root, false);
      try {
        const borrowed = bindExecutionSnapshot(
          current.bound.repositoryBindingCapability,
          current.managementCapability,
          current.mountCapability,
          ["source.txt"],
          target,
        );
        assert.ok(borrowed?.status === "materialized");
        if (borrowed?.status !== "materialized") return;
        const deliver = async (
          observation: ReturnType<typeof projectBorrowedExecutionResult>,
          failed = false,
        ) => {
          const delivered = await runTestSingleTaskAttempt(
            {
              startTask: () => ({
                status: "started",
                controlCapability: {},
                completion: Promise.resolve({
                  status: failed ? "blocked" : "completed",
                  reason: failed
                    ? "coordinator_task_candidate_verification_failed"
                    : "coordinator_task_workspace_review_completed",
                  cleanupConfirmed: !failed,
                  manualRecoveryRequired: failed,
                  processRestartRequired: failed,
                  candidateId: null,
                  hostRecoveryId: null,
                  candidateRecoveryId: null,
                  candidateStoreRecoveryId: null,
                  dockerRecoveryIds: failed
                    ? [
                        "docker-task." +
                          "1".repeat(64) +
                          "." +
                          "2".repeat(64) +
                          "." +
                          "3".repeat(64),
                      ]
                    : [],
                  canonicalRepositoryChanged:
                    observation.canonicalRepositoryChanged,
                  workspaceResult: observation,
                }),
              }),
              cancelTask: () => ({}),
            },
            {
              attemptId: "attempt-observation",
              operationId: "operation-observation",
              authorityBindingId: "authority-observation",
              repositoryRevision: base,
              taskRequest: {},
              repositoryRoot: root,
              workspaceTarget: target,
              cancellationSignal: new AbortController().signal,
            },
          );
          assert.equal(delivered.status, failed ? "blocked" : "completed");
          if (failed) {
            assert.equal(
              delivered.reason,
              "coordinator_task_candidate_verification_failed",
            );
            assert.equal(delivered.cleanupConfirmed, false);
            assert.equal(delivered.manualRecoveryRequired, true);
            assert.equal(delivered.processRestartRequired, true);
            assert.deepEqual(delivered.recoveryIds, [
              "docker-task." +
                "1".repeat(64) +
                "." +
                "2".repeat(64) +
                "." +
                "3".repeat(64),
            ]);
          }
          assert.deepEqual(delivered.workspaceResult, observation);
          return observation;
        };
        assert.equal(
          (await deliver(projectBorrowedExecutionResult(target))).changedPaths,
          null,
        );
        assert.equal(
          readBorrowedExecutionBinding(current.managementCapability)?.target
            .executionTree,
          tree,
        );
        const providerBinding = verifyProviderOperationMount(
          current.managementCapability,
          current.mountCapability,
        );
        assert.equal(providerBinding.mounts.workspace, tree);
        assert.ok("workspaceProtection" in providerBinding);
        fs.writeFileSync(path.join(tree, "source.txt"), `turn-${turn}\n`);
        fs.writeFileSync(path.join(internal, "state.json"), `state-${turn}\n`);
        const observation = projectBorrowedExecutionResult(target);
        const delivered = await deliver(observation);
        assert.equal(delivered.changedPaths, null);
        assert.equal(
          delivered.canonicalRepositoryChanged,
          workspaceId === null ? null : false,
        );
        if (workspaceId === null && turn === 0)
          assert.equal((await deliver(observation, true)).changedPaths, null);
      } finally {
        cleanupOwnedOperationDirectories(current.owned);
      }
      assert.equal(
        fs.readFileSync(path.join(tree, "source.txt"), "utf8"),
        `turn-${turn}\n`,
      );
      assert.deepEqual(fs.readFileSync(gitFile), beforeGit);
    }
    if (workspaceId)
      assert.equal(
        git(["rev-parse", `refs/heads/crdd/workspace/${uuid}`]),
        base,
      );
  }
});

/**
 * writeObjectのTest準備責務を実行する。
 *
 * @responsibility writeObjectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus writeObjectを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function writeObject(
  commonDirectory: string,
  objectType: string,
  bytes: Buffer,
) {
  const framed = Buffer.concat([
    Buffer.from(`${objectType} ${bytes.byteLength}\0`),
    bytes,
  ]);
  const objectId = createHash("sha1").update(framed).digest("hex");
  const target = path.join(
    commonDirectory,
    "objects",
    objectId.slice(0, 2),
    objectId.slice(2),
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, deflateSync(framed));
  return objectId;
}

/**
 * treeEntryのTest準備責務を実行する。
 *
 * @responsibility treeEntryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus treeEntryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function treeEntry(mode: string, name: string, objectId: string) {
  return Buffer.concat([
    Buffer.from(`${mode} ${name}\0`),
    Buffer.from(objectId, "hex"),
  ]);
}

/**
 * repositoryのTest準備責務を実行する。
 *
 * @responsibility repositoryがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus repositoryを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function repository(t: TestContext) {
  const root = fs.mkdtempSync(
    path.resolve(
      import.meta.dirname,
      "../../../../.crdd/tests/crdd-workspace-repository-",
    ),
  );
  const cleanupOperations: Array<() => void> = [];
  const rootIdentity = fs.lstatSync(root, { bigint: true });
  const commonDirectory = path.join(root, ".git");
  fs.mkdirSync(path.join(commonDirectory, "info"), { recursive: true });
  fs.writeFileSync(path.join(commonDirectory, "info", "exclude"), ".crdd/\n");
  fs.mkdirSync(path.join(commonDirectory, "refs", "heads"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(commonDirectory, "HEAD"),
    "ref: refs/heads/main\n",
  );
  fs.writeFileSync(
    path.join(commonDirectory, "config"),
    "[core]\n\trepositoryformatversion = 0\n\tbare = false\n[user]\n\tname = Fixture\n\temail = fixture@example.invalid\n",
  );
  const readmeId = writeObject(commonDirectory, "blob", Buffer.from("base\n"));
  const sourceId = writeObject(
    commonDirectory,
    "blob",
    Buffer.from("export const value = 1;\n"),
  );
  const sourceTreeId = writeObject(
    commonDirectory,
    "tree",
    treeEntry("100644", "index.ts", sourceId),
  );
  const rootTreeId = writeObject(
    commonDirectory,
    "tree",
    Buffer.concat([
      treeEntry("100644", "README.md", readmeId),
      treeEntry("40000", "src", sourceTreeId),
    ]),
  );
  const commitId = writeObject(
    commonDirectory,
    "commit",
    Buffer.from(
      `tree ${rootTreeId}\nauthor Fixture <fixture@example.invalid> 0 +0000\ncommitter Fixture <fixture@example.invalid> 0 +0000\n\nfixture\n`,
    ),
  );
  fs.writeFileSync(
    path.join(commonDirectory, "refs", "heads", "main"),
    `${commitId}\n`,
  );
  t.after(() => {
    const failures: unknown[] = [];
    for (const cleanup of [...cleanupOperations].reverse()) {
      try {
        cleanup();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "fixture_host_cleanup_unconfirmed");
    const currentIdentity = fs.lstatSync(root, { bigint: true });
    assert.equal(currentIdentity.isDirectory(), true);
    assert.equal(currentIdentity.isSymbolicLink(), false);
    assert.equal(currentIdentity.dev, rootIdentity.dev);
    assert.equal(currentIdentity.ino, rootIdentity.ino);
    assert.equal(currentIdentity.birthtimeNs, rootIdentity.birthtimeNs);
    assert.equal(fs.realpathSync.native(root), root);
    fs.rmSync(root, { recursive: true, force: true });
  });
  return Object.freeze({ root, commonDirectory, commitId, cleanupOperations });
}

/**
 * snapshotRepositoryFilesのTest準備責務を実行する。
 *
 * @responsibility snapshotRepositoryFilesがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus snapshotRepositoryFilesを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function snapshotRepositoryFiles(root: string) {
  return fs
    .readdirSync(root, { recursive: true, encoding: "utf8" })
    .sort()
    .filter(
      (relativePath) =>
        relativePath !== ".crdd" &&
        !relativePath.startsWith(`.crdd${path.sep}`) &&
        !relativePath.startsWith(path.join(".git", "objects") + path.sep) &&
        !relativePath.startsWith(
          path.join(".git", "refs", "heads", "crdd", "operation") + path.sep,
        ) &&
        !relativePath.startsWith(
          path.join(".git", "logs", "refs", "heads", "crdd", "operation") +
            path.sep,
        ) &&
        fs.lstatSync(path.join(root, relativePath)).isFile(),
    )
    .map((relativePath) => ({
      relativePath,
      sha256: createHash("sha256")
        .update(fs.readFileSync(path.join(root, relativePath)))
        .digest("hex"),
    }));
}

/** 借用済みTreeのReviewer準備にはGit一覧を要求しない。 @trace RFD-IT-013 */
test("Reviewerの準備はGitを起動せず借用済みWorkspaceだけを使う", (t) => {
  const runtime = operation(repository(t));
  const binding = runtime.bound.repositoryBindingCapability;
  assert.equal(
    bindExecutionSnapshot(
      binding,
      runtime.managementCapability,
      runtime.mountCapability,
    )?.status,
    "materialized",
  );
  const original = childProcess.spawnSync;
  const calls: string[] = [];
  const git = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof original>) => {
      if (/^git(?:\.exe)?$/iu.test(path.basename(String(args[0]))))
        calls.push(String(args[0]));
      return original(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    const prepared = prepareReviewerWorkspace(
      binding,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    assert.equal(prepared?.workspaceReview, true);
    assert.deepEqual(calls, []);
  } finally {
    git.mock.restore();
    syncBuiltinESMExports();
  }
});

const fixtureTargets = new WeakMap<
  object,
  NonNullable<ReturnType<typeof inspectBorrowedExecutionTarget>>
>();

/**
 * 上位役の試験fixtureが解決した対象を実行境界へ渡す。
 * @responsibility 旧複製を復活させず、読取り範囲・拒否例を同じ実Treeで検査する。
 * @trace RFD-IT-013
 * @precondition 自己生成の実Git Worktreeをfixtureが所有する。
 * @stimulus 対象と読取りPathを本番の借用入口へ渡す。
 * @observation 借用結果又は拒否。
 * @oracle 呼出し元が変更範囲・安全境界を照合する。
 * @cleanup Worktreeを含む自己生成Rootを試験終了時に回収する。
 * @boundary 上位fixtureとCoordinator。製品にWorkspace解決を追加しない。
 */
function bindExecutionSnapshot(
  binding: unknown,
  management: unknown,
  mount: unknown,
  readPaths?: unknown,
  target?: unknown,
) {
  return materializeReceivedTarget(
    binding,
    management,
    mount,
    readPaths,
    target ??
      (binding && typeof binding === "object"
        ? fixtureTargets.get(binding)
        : undefined),
  );
}

/**
 * operationのTest準備責務を実行する。
 *
 * @responsibility operationがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RFD-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus operationを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
function operation(
  fixture: string | ReturnType<typeof repository>,
  automaticCleanup = true,
) {
  const repositoryRoot = typeof fixture === "string" ? fixture : fixture.root;
  const verified = getRepository(repositoryRoot);
  assert.equal(verified.status, "completed");
  assert.ok(verified.capability);
  const owned = createOwnedOperationDirectories({
    root: verified.capability,
    purpose: "task",
    recordingCurrent: () => true,
  });
  if (automaticCleanup) {
    assert.notEqual(typeof fixture, "string");
    if (typeof fixture !== "string")
      fixture.cleanupOperations.push(() => {
        cleanupOwnedOperationDirectories(owned);
        assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
      });
  }
  const contextCapability = createOwnedOperationContextCapability(owned);
  const mountCapability = createOwnedMountCapability(owned);
  const managementCapability = createOwnedOperationManagementCapability(
    contextCapability,
    mountCapability,
  );
  const bound = bindRepositoryOperation(managementCapability, repositoryRoot);
  assert.ok(bound);
  let workspace = verifyOwnedOperationManagementMountBinding(
    managementCapability,
    mountCapability,
  ).mounts.workspace;
  if (automaticCleanup) {
    const root = getRepository(repositoryRoot);
    assert.equal(root.status, "completed");
    if (root.status !== "completed") throw new Error("fixture_root_missing");
    const workspaceId = randomUUID();
    const base = fs
      .readFileSync(path.join(repositoryRoot, ".git/refs/heads/main"), "utf8")
      .trim();
    const created = createWorktree(root.capability, {
      ...workspaceWorktreeTarget(workspaceId),
      baseCommit: base,
    });
    assert.equal(created.status, "completed", JSON.stringify(created));
    workspace = path.join(
      repositoryRoot,
      ".crdd/workspaces",
      workspaceId,
      "worktree",
    );
    fixtureTargets.set(bound.repositoryBindingCapability, {
      workspaceId,
      ownerRepositoryRoot: repositoryRoot,
      executionTree: workspace,
      baseCommit: base,
      head: base,
    });
  }
  return Object.freeze({
    owned,
    mountCapability,
    managementCapability,
    bound,
    workspace,
  });
}

/** 大きいファイルがある借用Treeを本文コピーなしで引き渡す。 @trace RFD-IT-013 */
test("1MiB超のFileも本文を複製せず借用済みWorkspaceでレビューする", (t) => {
  const source = repository(t);
  const runtime = operation(source);
  const beforeFiles = snapshotRepositoryFiles(source.root);
  const materialized = bindExecutionSnapshot(
    runtime.bound.repositoryBindingCapability,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  assert.equal(materialized?.status, "materialized");
  const relative = "src/large.txt";
  const content = "a".repeat(1024 * 1024 + 1);
  fs.writeFileSync(path.join(runtime.workspace, relative), content);
  const { projection: projectionDirectory } =
    verifyOwnedOperationManagementMountBinding(
      runtime.managementCapability,
      runtime.mountCapability,
    ).mounts;
  const projectionBefore = fs.readdirSync(projectionDirectory).sort();
  const projection = prepareReviewerWorkspace(
    runtime.bound.repositoryBindingCapability,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  assert.ok(projection?.workspaceReview);
  assert.deepEqual(projection.files, []);
  assert.equal(projection.totalBytes, 0);
  assert.deepEqual(
    fs.readdirSync(projectionDirectory).sort(),
    projectionBefore,
  );
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projection.candidateSnapshotId,
  );
  assert.equal(owned?.directory, runtime.workspace);
  assert.equal(
    fs.readFileSync(path.join(runtime.workspace, relative), "utf8"),
    content,
  );
  assert.deepEqual(snapshotRepositoryFiles(source.root), beforeFiles);
});

/** 実行の個別入力にない通常ファイルも選択済みTree内のレビュー対象になる。 @trace RFD-IT-013 */
test("Reviewerの対象は実行の個別入力ではなく選択済みWorkspace全体", (t) => {
  const source = repository(t);
  const runtime = operation(source);
  const binding = runtime.bound.repositoryBindingCapability;
  const before = snapshotRepositoryFiles(source.root);
  assert.equal(
    bindExecutionSnapshot(
      binding,
      runtime.managementCapability,
      runtime.mountCapability,
      ["src/"],
    )?.status,
    "materialized",
  );
  fs.writeFileSync(path.join(runtime.workspace, "notes.txt"), "review context");
  fs.writeFileSync(path.join(runtime.workspace, "src", "index.ts"), "inside");
  const projection = prepareReviewerWorkspace(
    binding,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  assert.ok(projection?.workspaceReview);
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projection.candidateSnapshotId,
  );
  assert.ok(owned);
  assert.equal(owned.directory, runtime.workspace);
  assert.equal(
    fs.readFileSync(path.join(owned.directory, "notes.txt"), "utf8"),
    "review context",
  );
  assert.ok(
    !owned.masks.some(({ relativePath }) => relativePath === "notes.txt"),
  );
  assert.deepEqual(snapshotRepositoryFiles(source.root), before);
});

for (const [scenario, label] of [
  ["depth", "70段・全Path長1024byte超"],
  ["file_size", "単一File64MiB超"],
  ["junction", "junction entry"],
] as const) {
  /**
   * 大きい正常値は候補化し、junctionは拒否して元Repositoryを保持する。
   *
   * @responsibility 容量・深さとLink境界を混同せず、借用対象を変更・清掃しない。
   * @trace RFD-IT-013
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus 深い長Path、旧64MiB超の実File、junctionを個別に構築する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
   */
  test(`実行後workspaceの${label}は構造条件だけで判定し元Repositoryを保持する`, (t) => {
    if (scenario === "junction" && process.platform !== "win32") {
      t.skip("Windows junction boundary only");
      return;
    }
    const source = repository(t);
    const runtime = operation(source);
    const beforeFiles = snapshotRepositoryFiles(source.root);
    const materialized = bindExecutionSnapshot(
      runtime.bound.repositoryBindingCapability,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    assert.equal(materialized?.status, "materialized");
    const workspaceIdentity = fs.lstatSync(runtime.workspace, { bigint: true });
    const linkPath = path.join(runtime.workspace, "src", "linked");
    let linkCreated = false;
    try {
      if (scenario === "depth") {
        let directory = runtime.workspace;
        for (let depth = 0; depth < 70; depth += 1) {
          directory = path.join(
            directory,
            `depth-${String(depth).padStart(3, "0")}-segment`,
          );
          fs.mkdirSync(directory);
        }
        const relativePath = path
          .relative(runtime.workspace, path.join(directory, "deep.txt"))
          .split(path.sep)
          .join("/");
        assert.ok(Buffer.byteLength(relativePath) > 1024);
        assert.equal(isExecutionRelativePath(relativePath), true);
        fs.writeFileSync(path.join(directory, "deep.txt"), "deep\n");
      } else if (scenario === "file_size") {
        const oversizedFile = path.join(runtime.workspace, "src", "large.bin");
        const descriptor = fs.openSync(oversizedFile, "wx");
        try {
          fs.ftruncateSync(descriptor, 64 * 1024 * 1024 + 1);
        } finally {
          fs.closeSync(descriptor);
        }
        assert.equal(fs.statSync(oversizedFile).size, 64 * 1024 * 1024 + 1);
        const read = readExecutionFile(oversizedFile);
        assert.equal(read.content.length, 64 * 1024 * 1024 + 1);
        assert.equal(
          read.sha256,
          createHash("sha256").update(read.content).digest("hex"),
        );
      } else {
        const target = path.join(runtime.workspace, "src");
        fs.symlinkSync(target, linkPath, "junction");
        linkCreated = true;
        assert.equal(fs.lstatSync(linkPath).isSymbolicLink(), true);
      }
      const captured = prepareReviewerWorkspace(
        runtime.bound.repositoryBindingCapability,
        runtime.managementCapability,
        runtime.mountCapability,
      );
      assert.equal(
        captured?.status ?? null,
        scenario === "junction" ? null : "projected",
      );
      assert.deepEqual(snapshotRepositoryFiles(source.root), beforeFiles);
      const currentIdentity = fs.lstatSync(runtime.workspace, { bigint: true });
      assert.equal(currentIdentity.dev, workspaceIdentity.dev);
      assert.equal(currentIdentity.ino, workspaceIdentity.ino);
      assert.equal(currentIdentity.birthtimeNs, workspaceIdentity.birthtimeNs);
    } finally {
      if (linkCreated) {
        assert.equal(fs.lstatSync(linkPath).isSymbolicLink(), true);
        fs.unlinkSync(linkPath);
      }
    }
  });
}

/**
 * 偽Capabilityと動的allowed pathをFilesystem Effectへ昇格しないを検証する。
 *
 * @responsibility 偽Capabilityと動的allowed pathをFilesystem Effectへ昇格しないの合否判定を所有する。
 * @trace RFD-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 偽Capabilityと動的allowed pathをFilesystem Effectへ昇格しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RFD-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
test("偽Capabilityと動的allowed pathをFilesystem Effectへ昇格しない", (t) => {
  const source = repository(t);
  const runtime = operation(source);
  const ownedWorkspace = verifyOwnedOperationManagementMountBinding(
    runtime.managementCapability,
    runtime.mountCapability,
  ).mounts.workspace;
  const before = fs.readdirSync(ownedWorkspace);
  for (const target of [undefined, {}]) {
    assert.equal(
      materializeReceivedTarget(
        runtime.bound.repositoryBindingCapability,
        runtime.managementCapability,
        runtime.mountCapability,
        undefined,
        target,
      ),
      null,
    );
    assert.deepEqual(fs.readdirSync(ownedWorkspace), before);
  }
  assert.equal(
    bindExecutionSnapshot(
      {},
      runtime.managementCapability,
      runtime.mountCapability,
    ),
    null,
  );
  const materialized = bindExecutionSnapshot(
    runtime.bound.repositoryBindingCapability,
    runtime.managementCapability,
    runtime.mountCapability,
  );
  if (materialized?.status !== "materialized") {
    assert.fail("workspace must materialize");
  }
  const dynamicAllowedPaths = new Proxy([], {
    getOwnPropertyDescriptor() {
      throw new Error("must not execute");
    },
  });
  assert.equal(
    bindExecutionSnapshot(
      runtime.bound.repositoryBindingCapability,
      runtime.managementCapability,
      runtime.mountCapability,
      dynamicAllowedPaths,
    ),
    null,
  );
});

/** 借用Treeの機密はコピーせずパスを遮蔽し、機密を含む名前は拒否する。 @trace RFD-IT-013 */
test("Reviewerは機密ファイル・ディレクトリを覆い、機密値を含む名前は拒否する", (t) => {
  for (const scenario of [
    "path",
    "directory",
    "secret-name",
    "content",
  ] as const) {
    const source = repository(t);
    const runtime = operation(source);
    const materialized = bindExecutionSnapshot(
      runtime.bound.repositoryBindingCapability,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    assert.equal(materialized?.status, "materialized");
    const relativePath =
      scenario === "path"
        ? ".env"
        : scenario === "directory"
          ? "src/.env.local"
          : scenario === "secret-name"
            ? "src/session_token=abcdefghijklmnopqrstuvwx"
            : "src/index.ts";
    const target = path.join(runtime.workspace, relativePath);
    if (scenario === "directory") {
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, "private.txt"), "ordinary\n");
    } else {
      fs.writeFileSync(
        target,
        scenario === "content"
          ? "OPENAI_API_KEY=synthetic-fixture-value\n"
          : "ordinary\n",
      );
    }
    const projection = prepareReviewerWorkspace(
      runtime.bound.repositoryBindingCapability,
      runtime.managementCapability,
      runtime.mountCapability,
    );
    if (scenario === "secret-name") {
      assert.equal(projection, null);
    } else {
      assert.ok(projection?.workspaceReview);
      assert.deepEqual(projection.files, []);
      assert.equal(
        projection.withheldFileCount,
        scenario === "content" ? 1 : 0,
      );
      const owned = readOwnedReviewerWorkspace(
        runtime.managementCapability,
        projection.candidateSnapshotId,
      );
      assert.ok(owned);
      assert.ok(
        owned.masks.some(
          (mask) =>
            mask.relativePath === relativePath &&
            mask.kind === (scenario === "directory" ? "directory" : "file"),
        ),
      );
    }
    assert.ok(fs.existsSync(target));
  }
});

/** 遮蔽と作業ツリーの相関を確認し、再準備後に旧根拠で開かない。 @trace RFD-IT-013 */
test("ReviewerのWorkspaceは候補に結び付き再準備後に旧候補では開けない", (t) => {
  const source = repository(t);
  const runtime = operation(source);
  const materialized = bindExecutionSnapshot(
    runtime.bound.repositoryBindingCapability,
    runtime.managementCapability,
    runtime.mountCapability,
    ["README.md"],
  );
  assert.equal(materialized?.status, "materialized");
  const target = path.join(runtime.workspace, "README.md");
  fs.writeFileSync(target, "candidate\n");
  const prepare = () =>
    prepareReviewerWorkspace(
      runtime.bound.repositoryBindingCapability,
      runtime.managementCapability,
      runtime.mountCapability,
    );
  const projected = prepare();
  assert.ok(projected?.workspaceReview);
  const owned = readOwnedReviewerWorkspace(
    runtime.managementCapability,
    projected.candidateSnapshotId,
  );
  assert.equal(owned?.directory, runtime.workspace);
  assert.equal(
    readOwnedReviewerWorkspace({}, projected.candidateSnapshotId),
    null,
  );
  fs.writeFileSync(target, "replaced\n");
  const next = prepare();
  assert.ok(next?.workspaceReview);
  assert.notEqual(next.candidateSnapshotId, projected.candidateSnapshotId);
  assert.deepEqual(next.files, []);
  assert.equal(fs.readFileSync(target, "utf8"), "replaced\n");
  assert.equal(
    readOwnedReviewerWorkspace(
      runtime.managementCapability,
      projected.candidateSnapshotId,
    ),
    null,
  );
});

/**
 * 親削除後の読取り失敗を存在確認済みへ補完しない。
 * @responsibility 技術回収成立と上位親Directoryの観測不明を分離する。
 * @trace RFD-IT-013
 * @precondition 今回作成した空のWorkspace親。
 * @stimulus 実rmdir後の親lstatだけEIO。
 * @observation 回収段階・保存投影・実体不存在。
 * @oracle WorktreeとBranchの成立を維持し親だけnull、全体blocked。
 * @cleanup 差替え解除後、今回Rootだけ回収する。
 * @boundary 非AIの局所Filesystem試験。
 */
test("Workspace親の削除後観測不明は未確認のまま保存へ返す", (t) => {
  const parent = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
  const root = fs.mkdtempSync(
    path.join(parent, "workspace-parent-observation-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fixtureGit(root, ["init", "--initial-branch=main", "--template="]);
  const id = randomUUID();
  const target = workspaceWorktreeTarget(id);
  const directory = path.join(root, ".crdd", "workspaces", id);
  fs.mkdirSync(directory, { recursive: true });
  const original = fs.lstatSync;
  Reflect.set(fs, "lstatSync", ((file, ...args) => {
    if (String(file) === directory && !fs.existsSync(directory))
      throw Object.assign(new Error("synthetic"), { code: "EIO" });
    return Reflect.apply(original, fs, [file, ...args]);
  }) as typeof fs.lstatSync);
  let result: RepositoryWorktreeResult;
  try {
    result = workspaceWorktreeResult(
      root,
      id,
      {
        status: "completed",
        reason: "worktree_operation_completed",
        relativePath: target.relativePath,
        branch: target.branch,
        expectedCommit: "a".repeat(40),
        effectIssued: true,
        worktreeRemoved: true,
        branchRemoved: true,
        parentDirectoryRetained: true,
        observation: {
          registered: false,
          directoryPresent: false,
          branchHead: null,
          head: null,
          locked: false,
          prunable: false,
          dirty: null,
        },
      },
      true,
    );
  } finally {
    Reflect.set(fs, "lstatSync", original);
  }
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "worktree_parent_cleanup_unconfirmed");
  assert.equal(result.workspaceDirectoryRetained, null);
  assert.equal(result.worktreeRemoved, true);
  assert.equal(result.branchRemoved, true);
  assert.throws(() => fs.lstatSync(directory), { code: "ENOENT" });
});

/**
 * 自己生成fixtureへ準備用Gitを発行する。
 * @responsibility 実験の対照とCommit操作を製品入口から区別する。
 * @trace RFD-IT-029
 * @precondition rootは本試験所有領域。
 * @stimulus 明示したGit引数。
 * @observation stdoutと終了値。
 * @oracle 正常終了だけを返す。
 * @cleanup fixture終了時にまとめて回収。
 * @boundary 実Git、外部通信なし。
 */
function fixtureGit(root: string, args: string[], hooks = false) {
  const empty = process.platform === "win32" ? "NUL" : os.devNull;
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "commit.gpgSign=false",
      ...(!hooks ? ["-c", `core.hooksPath=${empty}`] : []),
      ...args,
    ],
    {
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
        ),
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_SYSTEM: empty,
        GIT_TERMINAL_PROMPT: "0",
      },
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    },
  ).trim();
}
