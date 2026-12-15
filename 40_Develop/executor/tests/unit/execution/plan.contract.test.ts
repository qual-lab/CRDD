/**
 * 共通Execution PlanのDocker技術構成断面を検証する。
 *
 * @packageDocumentation
 * @responsibility 子・Gitの保護Mountと入力拒否をExecutorの本番計画構築で反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope Executorが構築する隔離要求の技術構成断面。Docker argvの生成はDocker Isolationの試験が所有する。
 * @boundary N/A: 純粋計画だけ。Process、Docker、Provider Effectは発行しない。
 */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createExecutor } from "../../../src/index.ts";
import { prepareAttempt } from "../../../src/lifecycle/attempt.ts";
import type { AttemptRequest } from "../../../src/lifecycle/types.ts";
import { attemptPlan, attemptTarget } from "../../fixtures/attempt-plan.ts";

/** 子Mountの入力は相対パスとGit実体型だけで、両役のWorkspaceから安全に導く。 @trace ERB-UT-023 */
test("子とGitの保護Mountを通常Taskの固定計画だけに加える", () => {
  const tmp = path.resolve("synthetic-not-accessed", "tmp");
  const workspace = path.resolve("synthetic-not-accessed", "workspace");
  const fixture = attemptPlan();
  const task = {
    kind: "attempt",
    purpose: "task",
    taskRole: "executor",
    input: "合成のTask",
    taskWorkload: {
      readPathCount: 1,
      allowedPathCount: 1,
      acceptanceCriterionCount: 1,
      remediationFindingCount: 0,
    },
    additionalHosts: [],
    selection: fixture.executionSelection,
    target: {
      ...attemptTarget(fixture, workspace, tmp),
      providerHomeSourcePath: path.resolve("synthetic-not-accessed", "home"),
      workspaceProtection: { gitKind: "directory" },
      workspaceSubmodules: [{ relativePath: "vendor/child", gitKind: "file" }],
    },
  } as const satisfies AttemptRequest;
  const plan = (input: AttemptRequest) =>
    prepareAttempt({ randomBytes: (size) => Buffer.alloc(size, 1) }, input, {
      tmp,
    });
  for (const taskRole of ["executor", "reviewer"] as const) {
    const result = plan({
      ...task,
      taskRole,
      target: {
        ...task.target,
        ...(taskRole === "reviewer" && { reviewerMasks: [] }),
      },
    });
    assert.ok(result);
    const provider = result.isolationRequest.resources.find(
      (resource) =>
        resource.kind === "container" && resource.key === "create_provider",
    );
    assert.ok(provider?.kind === "container");
    assert.deepEqual(
      provider.mounts.filter(
        ({ target }) =>
          target === "/work" || target.startsWith("/work/vendor/"),
      ),
      [
        {
          source: workspace,
          target: "/work",
          readOnly: taskRole === "reviewer",
        },
        {
          source: path.join(workspace, "vendor", "child"),
          target: "/work/vendor/child",
          readOnly: true,
        },
        // 子の`.git`がファイルなら、そのファイル自身を読取り専用で重ねる。
        {
          source: path.join(workspace, "vendor", "child", ".git"),
          target: "/work/vendor/child/.git",
          readOnly: true,
        },
      ],
    );
  }
  // 書込み可能な実行役は、子Mountの有無によらず`.git`・`.crdd`の保護を必須とする。
  const {
    workspaceProtection: _omitted,
    workspaceSubmodules: _children,
    ...unprotected
  } = task.target;
  assert.equal(plan({ ...task, target: unprotected }), null);
  // 公開Factoryも同じ規則で、保護のない書込み実行役を構築しない。読取り専用の確認役は従来どおり。
  const options = {
    paths: { tmp },
    settings: Object.freeze({
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\test",
    }),
  };
  const random = { randomBytes: (size: number) => Buffer.alloc(size, 1) };
  if (process.platform === "win32") {
    assert.equal(
      createExecutor({ ...task, target: unprotected }, options, random),
      null,
    );
    assert.notEqual(createExecutor(task, options, random), null);
    assert.notEqual(
      createExecutor(
        {
          ...task,
          taskRole: "reviewer",
          target: { ...task.target, reviewerMasks: [] },
        },
        options,
        random,
      ),
      null,
    );
  }
  for (const child of [
    { relativePath: "../cannot-mount", gitKind: "file" },
    { relativePath: "vendor/.crdd", gitKind: "directory" },
    { relativePath: "vendor/child", gitKind: "socket" },
    { relativePath: "vendor/child", gitKind: "file", source: "untrusted" },
  ]) {
    const invalid = {
      ...task,
      target: { ...task.target, workspaceSubmodules: [child] },
    };
    assert.equal(plan(invalid as AttemptRequest), null);
  }
});
